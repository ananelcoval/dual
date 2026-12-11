
// ==================================================
// DUAL. — Gallery Uploading / Orbit
// Version 1.1.0
// ==================================================

import galleryDrafts from "./drafts.js";
import galleryData from "./data.js";

import {
  getBatchSummary,
  getBatchRuntime,
  runImportBatch,
  pauseImportBatch,
  decideBatchDuplicate,
  releaseImportSources,
  returnImportToDraft,
  publishImportBatch
} from "./import-batch.js";

import {
  getConnectivityState
} from "../../core/connectivity.js";

import {
  createElement,
  createIcon
} from "../../ui/dom.js";

export const GALLERY_UPLOADING_VERSION = "1.1.0";


// ==================================================
// Shared utilities
// ==================================================

function text(tag, className, value) {
  return createElement(tag, {
    className,
    text: value
  });
}

function button(
  label,
  onClick,
  className = "gallery-secondary-button"
) {
  const control = createElement("button", {
    className,
    text: label,
    attributes: {
      type: "button"
    }
  });

  control.addEventListener("click", onClick);

  return control;
}

function formatBytes(bytes) {
  if (!Number.isFinite(bytes)) return "—";

  if (bytes < 1024) {
    return `${bytes} Б`;
  }

  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} КБ`;
  }

  if (bytes < 1024 * 1024 * 1024) {
    return `${(
      bytes / (1024 * 1024)
    ).toFixed(2)} МБ`;
  }

  return `${(
    bytes / (1024 * 1024 * 1024)
  ).toFixed(2)} ГБ`;
}

function errorLabel(code) {
  return {
    IMAGE_UPLOAD_LIMIT:
      "Превышен допустимый размер результата",

    INVALID_IMAGE_SIZE:
      "Недопустимый размер исходника",

    ORIGINAL_FILE_MISSING:
      "Исходник недоступен",

    ORIGINAL_HASH_MISMATCH:
      "Исходник не прошёл проверку",

    IMPORT_OWNER_CHANGED:
      "Принадлежность папки изменилась",

    INVALID_IMPORT_FOLDER:
      "Папка недоступна",

    GALLERY_IMAGE_ARCHIVED:
      "Изображение находится в архиве",

    UPLOAD_LOCK_BUSY:
      "Движок занят другой операцией",

    BATCH_LOCK_BUSY:
      "Операция выполняется в другой вкладке",

    NO_UPLOAD_STORAGE:
      "Нет подходящего хранилища",

    REMOTE_DEFERRED:
      "Ожидание подключения",

    STORAGE_NOT_CONNECTED:
      "Хранилище не подключено",

    TRANSPARENCY_CONFIRMATION_REQUIRED:
      "Требуется подтверждение прозрачности",

    IMPORT_IDENTITY_CONFLICT:
      "Конфликт идентификатора",

    BATCH_SOURCE_MISSING:
      "Исходник черновика недоступен",

    IMPORT_ROLLBACK_PENDING:
      "Необходимо завершить возврат",

    IMPORT_ROLLBACK_DEPENDENCIES:
      "Изображение используется другой операцией",

    IMPORT_ROLLBACK_REUSED_MEDIA:
      "Операция использует существующие изображения",

    PUBLICATION_ALREADY_REQUESTED:
      "Публикация уже была разрешена",

    BATCH_PUBLICATION_INCOMPLETE:
      "Публикация ещё не завершена"

  }[code] || code || "Неизвестная ошибка";
}

function publicationLabel(image, intent, online) {
  if (!image || image.missing) {
    return "Изображение недоступно";
  }

  if (image.state === "archived") {
    return "В архиве";
  }

  if (image.status === "published") {
    return image.visibility === "public"
      ? "Опубликовано"
      : "Сохранено в хранилище";
  }

  if (image.requiresTransparencyApproval) {
    return "Требуется подтверждение прозрачности";
  }

  if (intent?.status === "paused") {
    return "Публикация приостановлена";
  }

  if (intent?.status === "blocked") {
    return errorLabel(intent.lastError);
  }

  if (intent?.status === "active" && !online) {
    return "Ожидание сети";
  }

  return {
    uploading: "Загрузка",
    verifying: "Проверка результата",
    uncertain: "Проверка сохранения",
    failed: "Ошибка публикации",

    queued: intent?.status === "active"
      ? "В очереди публикации"
      : "Готово к публикации",

    local: "Сохранено локально"

  }[image.status] || "Подготовлено";
}

function processingExplanation(image) {
  const reason = image?.warnings?.find(
    warning =>
      warning.startsWith("PROCESSING_RESULT_")
  );

  const explanation = {
    PROCESSING_RESULT_ORIGINAL_REQUESTED:
      "Выбран режим оригинала.",

    PROCESSING_RESULT_FORMAT_PROTECTED:
      "Исходный формат защищён.",

    PROCESSING_RESULT_ALPHA_PROTECTED:
      "Оригинал сохранён для защиты прозрачности.",

    PROCESSING_RESULT_ALREADY_OPTIMIZED:
      "Изображение уже оптимизировано.",

    PROCESSING_RESULT_QUALITY_PROTECTED:
      "Оригинал сохранён для защиты качества.",

    PROCESSING_RESULT_INSUFFICIENT_SAVING:
      "Не достигнут минимальный порог экономии 10%.",

    PROCESSING_RESULT_OPTIMIZED:
      null

  }[reason];

  if (explanation) return explanation;

  if (
    !reason &&
    image?.optimization?.savedBytes === 0
  ) {
    return "Причина сохранения оригинала не записана.";
  }

  return null;
}

function describeMetadata(metadata) {
  if (!metadata) {
    return "Метаданные недоступны";
  }

  return [
    metadata.mimeType
      ?.replace("image/", "")
      .toUpperCase(),

    Number.isFinite(metadata.width) &&
    Number.isFinite(metadata.height)
      ? `${metadata.width} × ${metadata.height} px`
      : null,

    formatBytes(metadata.size),

    metadata.hasAlpha === true
      ? "Прозрачность"
      : metadata.hasAlpha === false
        ? "Без прозрачности"
        : null

  ].filter(Boolean).join(" · ");
}


// ==================================================
// Orbit — factual progress
// ==================================================

function createOrbit({
  completed,
  total,
  label,
  active
}) {
  const percent = total
    ? Math.max(
        0,
        Math.min(
          100,
          Math.round(completed / total * 100)
        )
      )
    : 0;

  const root = createElement("div", {
    className: "gallery-orbit",
    attributes: {
      role: "progressbar",
      "aria-label": label,
      "aria-valuemin": "0",
      "aria-valuemax": "100",
      "aria-valuenow": String(percent)
    }
  });

  root.dataset.active = String(active);

  const namespace =
    "http://www.w3.org/2000/svg";

  const svg = document.createElementNS(
    namespace,
    "svg"
  );

  svg.setAttribute(
    "viewBox",
    "0 0 128 128"
  );

  svg.setAttribute(
    "aria-hidden",
    "true"
  );

  const circumference = 2 * Math.PI * 52;

  function circle(className) {
    const element = document.createElementNS(
      namespace,
      "circle"
    );

    element.setAttribute("class", className);
    element.setAttribute("cx", "64");
    element.setAttribute("cy", "64");
    element.setAttribute("r", "52");

    return element;
  }

  const track = circle(
    "gallery-orbit-track"
  );

  const progress = circle(
    "gallery-orbit-progress"
  );

  progress.setAttribute(
    "stroke-dasharray",
    String(circumference)
  );

  progress.setAttribute(
    "stroke-dashoffset",
    String(
      circumference * (1 - percent / 100)
    )
  );

  svg.append(track, progress);

  const center = createElement("div", {
    className: "gallery-orbit-center"
  });

  center.append(
    text(
      "span",
      "gallery-orbit-number",
      `${percent}%`
    ),

    text(
      "span",
      "gallery-orbit-count",
      `${completed} / ${total}`
    )
  );

  root.append(svg, center);

  return root;
}


// ==================================================
// Uploading screen
// ==================================================

export async function renderUploadingScreen(
  context
) {
  const {
    profileId,
    media,
    navigation,
    signal
  } = context;

  const selectedId =
    navigation.parameters.batchId ?? null;

  let disposed = false;
  let visible = context.isVisible();
  let loading = false;
  let busy = false;
  let timer = null;

  let records = [];
  let selected = null;

  let images = new Map();
  let intents = new Map();

  let online = false;
  let lastSignature = null;
  let copyFallback = "";
  let autoCopyRunning = false;

  let reviewGeneration = 0;
  let comparisonDialog = null;

  const reviewResources = new Set();

  let previewObserver = null;


  // ================================================
  // Lifecycle guards
  // ================================================

  function isCurrent() {
    return (
      !disposed &&
      !signal.aborted &&
      context.isCurrent()
    );
  }

  function canInteract() {
    return (
      isCurrent() &&
      visible &&
      context.isVisible() &&
      !busy
    );
  }


  // ================================================
  // Screen composition
  // ================================================

  const root = createElement("section", {
    className:
      "gallery-screen gallery-uploading-screen"
  });

  const heading = createElement("div", {
    className: "gallery-screen-heading-row"
  });

  const back = createElement("button", {
    className: "gallery-back-button",

    attributes: {
      type: "button",
      title: "Назад",
      "aria-label": "Назад"
    }
  });

  back.append(
    createIcon(
      "arrow-left",
      { size: 21 }
    )
  );

  back.addEventListener("click", () => {
    if (!canInteract()) return;

    if (selectedId) {
      context.navigate("uploading");
    } else {
      context.goBack();
    }
  });

  heading.append(
    back,

    text(
      "h1",
      "gallery-screen-title",
      "Uploading"
    )
  );

  const status = text(
    "p",
    "gallery-field-description",
    ""
  );

  status.setAttribute("role", "status");
  status.setAttribute("aria-live", "polite");
  status.hidden = true;

  const body = createElement("div", {
    className: "gallery-uploading-body"
  });

  root.append(
    heading,
    status,
    body
  );

  function setStatus(message = "") {
    if (!isCurrent()) return;

    status.textContent = message;
    status.hidden = !message;
  }

  function synchronizeControls() {
    if (!isCurrent()) return;

    root.setAttribute(
      "aria-busy",
      String(busy)
    );

    for (const control of root.querySelectorAll(
      "button"
    )) {
      control.disabled =
        busy ||
        control.dataset.disabled === "true";
    }
  }

  async function perform(operation) {
    if (!canInteract()) return;

    busy = true;

    synchronizeControls();

    try {
      await operation();

    } catch (error) {
      if (isCurrent()) {
        setStatus(
          error?.message ||
          "Не удалось выполнить действие."
        );

        context.reportError(error);
      }

    } finally {
      busy = false;

      if (isCurrent()) {
        synchronizeControls();

        void refreshBatch();
      }
    }
  }


  // ================================================
  // Current operation
  // ================================================

  function getBatchState(record) {
    const batch = record.batch;

    const summary = getBatchSummary(batch);

    const runtime = getBatchRuntime(
      record.id,
      profileId
    );

    const readyImages = summary.mediaIds
      .map(id => images.get(id))
      .filter(Boolean);

    const published = readyImages.filter(
      image => image.status === "published"
    );

    const active = summary.mediaIds.filter(
      id => intents.get(id)?.status === "active"
    );

    const publicationStarted =
      published.length > 0 ||

      summary.mediaIds.some(
        id => intents.has(id)
      ) ||

      readyImages.some(image =>
        [
          "uploading",
          "verifying",
          "uncertain",
          "failed"
        ].includes(image.status)
      );

    const completeRemote =
      summary.mediaIds.length > 0 &&
      published.length === summary.mediaIds.length;

    let title = "Ожидает обработки";

    let description =
      "Исходники сохранены на этом устройстве.";

    if (batch.rollbackStartedAt) {
      title = "Возврат в черновик";

      description =
        "Завершите отмену предыдущей обработки.";

    } else if (runtime.running) {
      title = runtime.stopping
        ? "Приостановка"
        : "Обработка фотографий";

      description =
        runtime.progress?.phase === "staging"
          ? "Сохранение исходника"
          : "Оптимизация и проверка изображения";

    } else if (summary.duplicates) {
      title = "Требуется решение";

      description =
        "Выберите действие для дубликатов.";

    } else if (summary.failed) {
      title = "Обработка требует внимания";

      description =
        "Необработанные исходники сохранены.";

    } else if (summary.complete) {
      if (!summary.mediaIds.length) {
        title = "Обработка завершена";

        description =
          "Нет новых изображений для публикации.";

      } else if (completeRemote) {
        title = "Завершено";

        description =
          batch.visibility === "public"
            ? "Изображения опубликованы."
            : "Изображения сохранены в хранилище.";

      } else if (active.length && !online) {
        title = "Ожидание сети";

        description =
          "Разрешение на публикацию сохранено.";

      } else if (active.length) {
        title = "Публикация";

        description =
          "Загрузка и проверка через Hosting Engine.";

      } else if (publicationStarted) {
        title = "Публикация требует внимания";

        description =
          "Проверьте состояния фотографий.";

      } else {
        title = "Готово к публикации";

        description =
          "Проверьте результат оптимизации.";
      }
    }

    const remoteProgress =
      !batch.rollbackStartedAt &&
      summary.complete &&
      publicationStarted &&
      summary.mediaIds.length > 0;

    return {
      batch,
      summary,
      runtime,
      title,
      description,
      readyImages,
      published,
      active,
      publicationStarted,
      remoteProgress
    };
  }


  // ================================================
  // Operation overview
  // ================================================

  function renderOverview(fragment) {
    fragment.append(
      text(
        "p",
        "gallery-empty-description",
        "Обработка, загрузка и результаты импорта."
      )
    );

    if (!records.length) {
      const empty = createElement("div", {
        className: "gallery-empty-state"
      });

      empty.append(
        text(
          "h2",
          "gallery-empty-title",
          "Очередь пока пуста"
        ),

        text(
          "p",
          "gallery-empty-description",
          "Добавьте фотографии, чтобы начать обработку."
        ),

        button(
          "Добавить фотографии",
          () => {
            if (canInteract()) {
              context.navigate("import");
            }
          },
          "gallery-signature-button"
        )
      );

      fragment.append(empty);

      return;
    }

    const list = createElement("div", {
      className: "gallery-upload-batch-list"
    });

    for (const record of records) {
      const summary = getBatchSummary(
        record.batch
      );

      const runtime = getBatchRuntime(
        record.id,
        profileId
      );

      const card = createElement("button", {
        className: "gallery-upload-batch-card",

        attributes: {
          type: "button"
        }
      });

      const info = createElement("div");

      info.append(
        text(
          "h2",
          "gallery-draft-name",
          record.name
        ),

        text(
          "p",
          "gallery-field-description",
          `${summary.total} фото · ` +
          formatBytes(summary.originalBytes)
        )
      );

      const state =
        record.batch.rollbackStartedAt
          ? "Возврат в черновик"

          : record.batch.sourcesReleasedAt
            ? "Завершено"

            : runtime.running
              ? "Обработка"

              : summary.duplicates || summary.failed
                ? "Требуется внимание"

                : summary.complete
                  ? "Подготовлено"

                  : "Ожидает";

      card.append(
        info,

        text(
          "span",
          "gallery-upload-status",
          state
        ),

        createIcon(
          "chevron-right",
          { size: 17 }
        )
      );

      card.addEventListener("click", () => {
        if (canInteract()) {
          context.navigate(
            "uploading",
            { batchId: record.id }
          );
        }
      });

      list.append(card);
    }

    fragment.append(list);
  }


  // ================================================
  // Import settings summary
  // ================================================

  function createSettingsSummary(batch) {
    const options = batch.overrides;

    const mode = {
      smart: "Оптимальный",
      detail: "Максимальная детализация",
      compact: "Компактный",
      original: "Оригинал"

    }[options.processing.mode] ||
      options.processing.mode;

    const duplicatePolicy = {
      ask: "Спрашивать",
      reuse: "Использовать существующее",
      skip: "Пропускать",
      allow: "Создавать копии"

    }[options.import.duplicatePolicy];

    let folderPath = "Без папки";

    if (batch.folderId) {
      try {
        folderPath = galleryData.getBreadcrumbs(
          batch.folderId,
          profileId
        ).map(
          folder => folder.name
        ).join(" / ");

      } catch {
        folderPath = "Папка недоступна";
      }
    }

    const settings = createElement("div", {
      className: "gallery-upload-settings"
    });

    settings.append(
      text(
        "span",
        "gallery-upload-settings-label",
        "Параметры импорта"
      ),

      text(
        "p",
        "gallery-upload-settings-value",
        [
          mode,

          batch.visibility === "public"
            ? "Публичное"
            : "Приватное",

          options.processing.preserveTransparency
            ? "Сохранение прозрачности"
            : "Прозрачность необязательна"

        ].join(" · ")
      ),

      text(
        "p",
        "gallery-field-description",
        folderPath
      ),

      text(
        "p",
        "gallery-field-description",
        `Дубликаты: ${duplicatePolicy || "—"}`
      )
    );

    return settings;
  }


  // ================================================
  // Review image resources
  // ================================================

  function releaseResource(resource) {
    if (!resource) return;

    reviewResources.delete(resource);

    resource.release();
  }

  function closeComparison({
    restoreFocus = true
  } = {}) {
    if (!comparisonDialog) return;

    const current = comparisonDialog;

    comparisonDialog = null;

    current.controller.abort();

    for (const resource of current.resources) {
      releaseResource(resource);
    }

    current.resources.clear();

    if (current.element.open) {
      current.element.close();
    }

    current.element.remove();

    if (
      restoreFocus &&
      isCurrent() &&
      current.previousFocus?.isConnected
    ) {
      current.previousFocus.focus({
        preventScroll: true
      });
    }
  }

  function releaseReviewResources() {
    reviewGeneration++;

    previewObserver?.disconnect();

    previewObserver = null;

    closeComparison({
      restoreFocus: false
    });

    for (const resource of reviewResources) {
      resource.release();
    }

    reviewResources.clear();
  }

  async function mountReviewImage(
    target,
    id,
    variant,
    name,
    {
      localSignal = signal,
      comparison = null
    } = {}
  ) {
    const generation = reviewGeneration;

    let resource = null;

    function valid() {
      return (
        isCurrent() &&
        !localSignal.aborted &&
        generation === reviewGeneration &&

        (
          !comparison ||
          comparisonDialog === comparison
        )
      );
    }

    function unavailable() {
      if (!valid()) return;

      target.replaceChildren(
        text(
          "span",
          "gallery-field-description",
          "Локальная копия недоступна"
        )
      );
    }

    try {
      if (!valid()) return;

      resource = await media.acquireImage(
        id,

        {
          profileId,

          variant,

          preferLocal: true,

          allowRemote: false,

          signal: localSignal
        }
      );

      if (!valid()) {
        resource?.release();

        return;
      }

      if (
        !resource ||
        resource.variant !== variant
      ) {
        resource?.release();

        unavailable();

        return;
      }

      reviewResources.add(resource);

      comparison?.resources.add(resource);

      const image = createElement("img", {
        attributes: {
          alt: name,

          loading: comparison
            ? "eager"
            : "lazy",

          decoding: "async",

          draggable: "false"
        }
      });

      image.addEventListener(
        "error",
        () => {
          comparison?.resources.delete(
            resource
          );

          releaseResource(resource);

          unavailable();
        },
        { once: true }
      );

      image.src = resource.url;

      target.replaceChildren(image);

    } catch {
      comparison?.resources.delete(
        resource
      );

      releaseResource(resource);

      unavailable();
    }
  }

  function observeThumbnail(
    target,
    image,
    name
  ) {
    const generation = reviewGeneration;

    function load() {
      if (
        !isCurrent() ||
        generation !== reviewGeneration
      ) return;

      void mountReviewImage(
        target,
        image.id,
        "processed",
        name
      );
    }

    if (
      typeof IntersectionObserver === "undefined"
    ) {
      load();

      return;
    }

    if (!previewObserver) {
      previewObserver = new IntersectionObserver(
        entries => {
          for (const entry of entries) {
            if (!entry.isIntersecting) continue;

            const element = entry.target;

            previewObserver?.unobserve(element);

            const handler =
              element.galleryLoadPreview;

            delete element.galleryLoadPreview;

            handler?.();
          }
        },

        {
          root: null,

          rootMargin: "120px"
        }
      );
    }

    target.galleryLoadPreview = load;

    previewObserver.observe(target);
  }


  // ================================================
  // Original / processed comparison
  // ================================================

  function openComparison(image, entry) {
    if (!canInteract()) return;

    closeComparison({
      restoreFocus: false
    });

    const controller = new AbortController();

    const overlay = createElement("dialog", {
      className: "gallery-comparison-dialog",

      attributes: {
        "aria-label": "Сравнение изображений"
      }
    });

    const current = {
      element: overlay,

      controller,

      resources: new Set(),

      previousFocus: document.activeElement
    };

    comparisonDialog = current;

    const header = createElement("div", {
      className: "gallery-dialog-header"
    });

    header.append(
      text(
        "h2",
        "gallery-dialog-title",
        entry.name
      ),

      button(
        "Закрыть",
        () => closeComparison(),
        "gallery-secondary-button"
      )
    );

    const content = createElement("div", {
      className: "gallery-comparison-content"
    });

    const pending = [];

    for (const [label, variant, metadata] of [
      [
        "Оригинал",
        "original",
        image.original
      ],

      [
        "Результат",
        "processed",
        image.processed
      ]
    ]) {
      const panel = createElement("figure", {
        className: "gallery-comparison-panel"
      });

      const preview = createElement("div", {
        className: "gallery-comparison-image"
      });

      preview.append(
        text(
          "span",
          "gallery-field-description",
          "Загрузка предпросмотра…"
        )
      );

      panel.append(
        text(
          "figcaption",
          "gallery-comparison-label",
          label
        ),

        preview,

        text(
          "p",
          "gallery-field-description",
          describeMetadata(metadata)
        )
      );

      content.append(panel);

      pending.push({
        preview,
        variant,
        label
      });
    }

    overlay.append(
      header,
      content
    );

    overlay.addEventListener(
      "cancel",
      event => {
        event.preventDefault();

        closeComparison();
      }
    );

    overlay.addEventListener(
      "close",
      () => {
        if (
          comparisonDialog === current
        ) {
          closeComparison();
        }
      }
    );

    root.append(overlay);

    try {
      overlay.showModal();

      for (const item of pending) {
        void mountReviewImage(
          item.preview,

          image.id,

          item.variant,

          `${entry.name} — ${item.label}`,

          {
            localSignal: controller.signal,

            comparison: current
          }
        );
      }

    } catch (error) {
      closeComparison();

      setStatus(
        "Не удалось открыть сравнение."
      );

      context.reportError(error);
    }
  }


  // ================================================
  // Duplicate actions
  // ================================================

  function duplicateAction(entry, decision) {
    const labels = {
      reuse: "Использовать существующее",
      skip: "Пропустить",
      allow: "Создать отдельную копию"
    };

    return button(
      labels[decision],

      () => {
        if (!canInteract() || !selected) return;

        const batchId = selected.id;

        if (
          !window.confirm(
            `${labels[decision]}: «${entry.name}»?`
          )
        ) return;

        void perform(() =>
          decideBatchDuplicate(
            batchId,

            entry.itemId,

            decision,

            {
              profileId,

              confirmed: true
            }
          )
        );
      }
    );
  }


  // ================================================
  // Photo processing results
  // ================================================

  function createResultRow(entry, state) {
    const row = createElement("article", {
      className: "gallery-upload-result"
    });

    row.dataset.state = entry.state;

    const information = createElement("div", {
      className: "gallery-upload-result-info"
    });

    const image =
      entry.state === "ready"
        ? images.get(entry.resultMediaId)
        : null;

    const intent =
      entry.state === "ready"
        ? intents.get(entry.resultMediaId)
        : null;

    information.append(
      text(
        "h3",
        "gallery-upload-result-name",
        entry.name
      )
    );

    let label = {
      pending:
        state.runtime.currentItemId === entry.itemId
          ? "Обработка"
          : "Ожидает обработки",

      duplicate: "Обнаружен дубликат",

      skipped: "Пропущено",

      error: errorLabel(entry.code),

      ready: publicationLabel(
        image,
        intent,
        online
      )

    }[entry.state];

    if (state.batch.rollbackStartedAt) {
      label = "Возврат в черновик";

    } else if (
      entry.state === "ready" &&

      [
        "DUPLICATE_REUSED",
        "ALREADY_ATTACHED"
      ].includes(entry.code)
    ) {
      label += " · Существующее изображение";
    }

    information.append(
      text(
        "p",
        "gallery-field-description",
        label
      )
    );

    let size = formatBytes(
      entry.originalBytes
    );

    if (image?.processed) {
      size +=
        " → " +
        formatBytes(image.processed.size);
    }

    if (
      Number.isFinite(
        image?.optimization?.savedPercent
      )
    ) {
      const saved =
        image.optimization.savedPercent;

      const savedBytes =
        image.optimization.savedBytes;

      size += savedBytes === 0

        ? " · Без изменений"

        : saved === 0

          ? " · Менее 0,01%"

          : saved > 0

            ? ` · −${saved}%`

            : ` · +${Math.abs(saved)}%`;
    }

    information.append(
      text(
        "p",
        "gallery-upload-result-size",
        size
      )
    );

    if (image?.processed) {
      information.append(
        text(
          "p",
          "gallery-field-description",
          [
            image.format,

            `${image.processed.width} × ` +
              `${image.processed.height} px`,

            image.processed.hasAlpha === true
              ? "Прозрачность"

              : image.processed.hasAlpha === false
                ? "Без прозрачности"
                : "Прозрачность не определена"

          ].filter(Boolean).join(" · ")
        )
      );

      const explanation =
        processingExplanation(image);

      if (explanation) {
        information.append(
          text(
            "p",
            "gallery-field-description",
            explanation
          )
        );
      }
    }

    const actions = createElement("div", {
      className:
        "gallery-upload-result-actions"
    });

    if (
      !state.runtime.running &&
      !state.batch.rollbackStartedAt &&

      (
        entry.state === "duplicate" ||

        (
          entry.state === "error" &&
          entry.choice === "reuse"
        )
      )
    ) {
      if (
        entry.code !== "GALLERY_IMAGE_ARCHIVED"
      ) {
        actions.append(
          duplicateAction(entry, "reuse")
        );
      }

      actions.append(
        duplicateAction(entry, "skip"),

        duplicateAction(entry, "allow")
      );
    }

    if (
      !state.batch.rollbackStartedAt &&
      image &&
      image.state === "active" &&
      image.requiresTransparencyApproval
    ) {
      actions.append(
        button(
          "Подтвердить непрозрачность",

          () => {
            if (!canInteract()) return;

            if (
              !window.confirm(
                `Разрешить загрузку «${entry.name}» ` +
                "без прозрачности?"
              )
            ) return;

            void perform(() =>
              media.approveOpaque(
                image.id,

                {
                  profileId,

                  confirmed: true
                }
              )
            );
          }
        )
      );
    }

    if (
      !state.batch.rollbackStartedAt &&
      image &&
      !image.missing &&
      image.processed
    ) {
      const thumbnail = createElement("div", {
        className: "gallery-upload-thumbnail"
      });

      thumbnail.append(
        createIcon(
          "file",
          { size: 19 }
        )
      );

      row.append(thumbnail);

      observeThumbnail(
        thumbnail,
        image,
        entry.name
      );

      actions.append(
        button(
          "Сравнить",

          () => {
            if (!canInteract()) return;

            openComparison(
              image,
              entry
            );
          },

          "gallery-text-button"
        )
      );
    }

    row.append(information);

    if (actions.childElementCount) {
      row.append(actions);
    }

    return row;
  }


  // ================================================
  // Verified link copying
  // ================================================

  function copyLinks(ids) {
    if (
      !canInteract() ||
      !ids.length ||
      selected?.batch.rollbackStartedAt
    ) return;

    const contentPromise =
      media.buildCopyContent(
        ids,

        {
          profileId,
          signal
        }
      );

    let gestureWrite = null;

    // Start the clipboard request during the
    // actual user gesture, including Safari.

    try {
      if (
        typeof ClipboardItem !== "undefined" &&
        navigator.clipboard?.write
      ) {
        const blobPromise =
          contentPromise.then(result => {
            if (!result.complete || !result.text) {
              throw new Error(
                "Подтверждённые ссылки недоступны."
              );
            }

            if (
              !isCurrent() ||
              !context.isVisible()
            ) {
              throw new Error(
                "Копирование отменено."
              );
            }

            return new Blob(
              [result.text],

              {
                type: "text/plain"
              }
            );
          });

        gestureWrite = navigator.clipboard.write([
          new ClipboardItem({
            "text/plain": blobPromise
          })
        ]);

        gestureWrite.catch(() => {});
      }

    } catch {
      gestureWrite = null;
    }

    void perform(async () => {
      const result = await contentPromise;

      if (
        !result.complete ||
        !result.text
      ) {
        throw new Error(
          "Не все выбранные ссылки подтверждены."
        );
      }

      if (
        !isCurrent() ||
        !context.isVisible()
      ) return;

      try {
        if (gestureWrite) {
          await gestureWrite;

        } else {
          await navigator.clipboard.writeText(
            result.text
          );
        }

        copyFallback = "";

        context.showFeedback(
          "Ссылки скопированы."
        );

      } catch {
        copyFallback = result.text;

        setStatus(
          "Буфер обмена недоступен. " +
          "Ссылки можно скопировать вручную."
        );
      }

      render(true);
    });
  }


  // ================================================
  // Rollback eligibility
  // ================================================

  function canReturnToDraft(state) {
    const {
      batch,
      runtime,
      readyImages,
      summary
    } = state;

    if (
      runtime.running ||
      batch.sourcesReleasedAt ||
      batch.autoCopyAttemptedAt
    ) return false;

    if (batch.rollbackStartedAt) {
      return true;
    }

    if (state.publicationStarted) {
      return false;
    }

    if (
      summary.mediaIds.length !==
      readyImages.length
    ) return false;

    if (
      readyImages.some(image =>
        image.missing ||
        !["local", "queued"].includes(
          image.status
        )
      )
    ) return false;

    const ownedIds = new Set(
      batch.items.map(item => item.mediaId)
    );

    const reusedExternalImage =
      batch.items.some(item =>
        item.resultMediaId &&

        !ownedIds.has(item.resultMediaId) &&

        (
          item.state === "ready" ||

          item.choice === "reuse" ||

          item.code === "DUPLICATE_REUSED"
        )
      );

    return !reusedExternalImage;
  }

  function createRollbackButton(state) {
    return button(
      state.batch.rollbackStartedAt

        ? "Завершить возврат"

        : "Вернуть в черновик",

      () => {
        if (!canInteract() || !selected) return;

        const id = selected.id;

        const message =
          state.batch.rollbackStartedAt

            ? "Завершить возврат коллекции в черновик?"

            : "Вернуть коллекцию в черновик? " +
              "Исходные фотографии, названия " +
              "и параметры сохранятся. " +
              "Результаты неопубликованной " +
              "обработки будут отменены.";

        if (!window.confirm(message)) return;

        void perform(async () => {
          releaseReviewResources();

          await returnImportToDraft(
            id,

            {
              profileId,

              confirmed: true
            }
          );

          if (
            isCurrent() &&
            context.isVisible()
          ) {
            context.navigate(
              "import",
              { draftId: id }
            );
          }
        });
      },

      "gallery-secondary-button gallery-upload-return"
    );
  }


  // ================================================
  // Operation controls
  // ================================================

  function createBatchActions(state) {
    const controls = createElement("div", {
      className: "gallery-upload-actions"
    });

    const {
      batch,
      summary,
      runtime,
      readyImages
    } = state;

    if (batch.rollbackStartedAt) {
      if (canReturnToDraft(state)) {
        controls.append(
          createRollbackButton(state)
        );
      }

      return controls;
    }

    if (canReturnToDraft(state)) {
      controls.append(
        createRollbackButton(state)
      );
    }

    if (runtime.running) {
      const pause = button(
        runtime.stopping

          ? "Приостановка…"

          : "Приостановить обработку",

        () => {
          if (!canInteract() || !selected) return;

          pauseImportBatch(
            selected.id,
            { profileId }
          );

          render(true);
        }
      );

      pause.dataset.disabled =
        String(runtime.stopping);

      controls.append(pause);

    } else if (
      !batch.sourcesReleasedAt &&

      (
        summary.pending ||
        summary.failed
      )
    ) {
      controls.append(
        button(
          summary.failed

            ? "Продолжить и повторить ошибки"

            : "Продолжить обработку",

          () => {
            if (!canInteract() || !selected) return;

            void runImportBatch(
              selected.id,

              {
                profileId,

                retryErrors:
                  summary.failed > 0
              }
            );

            render(true);
          },

          "gallery-primary-button"
        )
      );
    }

    const eligible = readyImages.filter(
      image =>
        image.state === "active" &&

        !image.missing &&

        !image.requiresTransparencyApproval &&

        [
          "queued",
          "failed",
          "uncertain",
          "uploading",
          "verifying"
        ].includes(image.status) &&

        intents.get(image.id)?.status !== "active"

    ).map(image => image.id);

    if (
      !runtime.running &&
      !batch.sourcesReleasedAt &&
      summary.complete &&
      eligible.length
    ) {
      const publicMode =
        batch.visibility === "public";

      controls.append(
        button(
          publicMode

            ? `Опубликовать (${eligible.length})`

            : `Загрузить приватно (${eligible.length})`,

          () => {
            if (!canInteract() || !selected) return;

            const id = selected.id;

            const message = publicMode

              ? `Разрешить публичную загрузку ` +
                `${eligible.length} изображений?`

              : `Разрешить загрузку ` +
                `${eligible.length} изображений ` +
                "в приватное хранилище?";

            if (!window.confirm(message)) return;

            void perform(() =>
              publishImportBatch(
                id,

                eligible,

                {
                  profileId,

                  confirmed: true
                }
              )
            );
          },

          "gallery-primary-button"
        )
      );
    }

    if (state.active.length) {
      controls.append(
        button(
          "Приостановить публикацию",

          () => {
            if (!canInteract()) return;

            void perform(() =>
              media.pausePublications(
                state.active,
                { profileId }
              )
            );
          }
        )
      );
    }

    const available = readyImages.filter(
      image =>
        image.publicLinkAvailable &&
        image.visibility === "public"

    ).map(image => image.id);

    if (available.length) {
      controls.append(
        button(
          `Копировать ссылки (${available.length})`,

          () => copyLinks(available)
        )
      );
    }

    const canReleaseSources =
      summary.complete &&

      !runtime.running &&

      !batch.sourcesReleasedAt &&

      summary.mediaIds.length ===
        state.published.length &&

      readyImages.every(image =>
        image.status === "published" &&

        (
          image.visibility !== "public" ||
          image.publicLinkAvailable
        )
      );

    if (canReleaseSources) {
      controls.append(
        button(
          "Освободить черновик",

          () => {
            if (!canInteract() || !selected) return;

            const id = selected.id;

            const warning = summary.skipped

              ? `\nПропущено фотографий: ` +
                `${summary.skipped}. ` +
                "Они не были перенесены в медиатеку."

              : "";

            if (
              !window.confirm(
                "Удалить временные файлы " +
                "этого черновика? " +
                "Готовые изображения останутся " +
                "в Hosting." +

                warning
              )
            ) return;

            void perform(() =>
              releaseImportSources(
                id,

                {
                  profileId,

                  confirmed: true
                }
              )
            );
          },

          "gallery-text-button"
        )
      );
    }

    return controls;
  }


  // ================================================
  // Operation details
  // ================================================

  function renderDetails(fragment) {
    if (!selected) {
      fragment.append(
        text(
          "p",
          "gallery-empty-description",
          "Операция недоступна в этом пространстве."
        )
      );

      return;
    }

    const state = getBatchState(selected);

    const {
      summary,
      runtime,
      remoteProgress
    } = state;

    const hero = createElement("section", {
      className: "gallery-upload-hero"
    });

    const orbit = createOrbit({
      completed: remoteProgress

        ? state.published.length

        : summary.ready + summary.skipped,

      total: remoteProgress

        ? summary.mediaIds.length

        : summary.total,

      label: remoteProgress

        ? "Публикация"

        : "Подготовка фотографий",

      active:

        !state.batch.rollbackStartedAt &&

        (
          runtime.running ||

          (
            state.active.length > 0 &&
            online
          )
        )
    });

    const info = createElement("div", {
      className: "gallery-upload-hero-info"
    });

    info.append(
      text(
        "p",
        "gallery-upload-operation-name",
        selected.name
      ),

      text(
        "h2",
        "gallery-section-title",
        state.title
      ),

      text(
        "p",
        "gallery-empty-description",
        state.description
      ),

      createSettingsSummary(
        state.batch
      )
    );

    hero.append(
      orbit,
      info
    );

    fragment.append(hero);

    const statistics = createElement("div", {
      className: "gallery-upload-statistics"
    });

    for (const [label, value] of [
      ["Подготовлено", summary.ready],
      ["Ожидает", summary.pending],
      ["Дубликаты", summary.duplicates],
      ["Ошибки", summary.failed],
      ["Пропущено", summary.skipped]
    ]) {
      const item = createElement("div", {
        className: "gallery-upload-statistic"
      });

      item.append(
        text(
          "strong",
          "gallery-upload-statistic-value",
          String(value)
        ),

        text(
          "span",
          "gallery-field-description",
          label
        )
      );

      statistics.append(item);
    }

    fragment.append(
      statistics,

      createBatchActions(state)
    );

    if (
      !state.batch.rollbackStartedAt &&
      !state.batch.sourcesReleasedAt &&
      !runtime.running &&
      !state.publicationStarted &&
      !canReturnToDraft(state)
    ) {
      fragment.append(
        text(
          "p",
          "gallery-field-description",
          "Автоматический возврат недоступен: " +
          "проверьте зависимости и состояние изображений."
        )
      );
    }

    if (runtime.lastError) {
      fragment.append(
        text(
          "p",
          "gallery-import-message",
          runtime.lastError.message
        )
      );
    }

    if (
      copyFallback &&
      !state.batch.rollbackStartedAt
    ) {
      const output = createElement("textarea", {
        className: "gallery-textarea",

        attributes: {
          readonly: "",

          "aria-label":
            "Подтверждённые ссылки для копирования"
        }
      });

      output.value = copyFallback;

      fragment.append(output);
    }

    const list = createElement("div", {
      className: "gallery-upload-result-list"
    });

    for (const item of state.batch.items) {
      list.append(
        createResultRow(
          item,
          state
        )
      );
    }

    fragment.append(
      text(
        "h2",
        "gallery-section-title",
        "Фотографии"
      ),

      list
    );

    if (state.batch.sourcesReleasedAt) {
      fragment.append(
        text(
          "p",
          "gallery-field-description",
          "Временные исходники освобождены. " +
          "Результаты операции сохранены."
        )
      );
    }
  }


  // ================================================
  // Rendering
  // ================================================

  function render(force = false) {
    if (!isCurrent()) return;

    // Never interrupt active visual inspection
    // during ordinary metadata refresh.

    if (comparisonDialog && !force) return;

    const signature = JSON.stringify({
      records,

      online,

      images: [...images.values()],

      intents: [...intents.values()],

      runtimes: records.map(record =>
        getBatchRuntime(
          record.id,
          profileId
        )
      ),

      copyFallback
    });

    if (
      !force &&
      lastSignature === signature
    ) return;

    lastSignature = signature;

    releaseReviewResources();

    const fragment =
      document.createDocumentFragment();

    if (selectedId) {
      renderDetails(fragment);

    } else {
      renderOverview(fragment);
    }

    body.replaceChildren(fragment);

    synchronizeControls();
  }

  function scheduleRefresh() {
    clearTimeout(timer);

    timer = null;

    if (
      !isCurrent() ||
      !visible ||
      !context.isVisible()
    ) return;

    timer = setTimeout(
      () => void refreshBatch(),
      2500
    );
  }


  // ================================================
  // Automatic verified link copying
  // ================================================

  async function attemptAutoCopy() {
    if (
      autoCopyRunning ||
      !selected ||
      !canInteract()
    ) return;

    const record = selected;

    const batch = record.batch;

    const summary = getBatchSummary(batch);

    if (
      batch.rollbackStartedAt ||

      batch.visibility !== "public" ||

      !batch.overrides.import.autoCopyAfterUpload ||

      batch.autoCopyAttemptedAt ||

      !summary.complete ||

      !summary.mediaIds.length ||

      getBatchRuntime(
        record.id,
        profileId
      ).running ||

      !summary.mediaIds.every(
        id => images.get(id)?.publicLinkAvailable
      )
    ) return;

    autoCopyRunning = true;

    try {
      const result =
        await media.buildCopyContent(
          summary.mediaIds,

          {
            profileId,

            signal
          }
        );

      if (
        !result.complete ||
        !result.text ||
        !canInteract()
      ) return;

      await galleryDrafts.claimBatchAutoCopy(
        record.id,

        {
          profileId,

          expectedRevision: record.revision
        }
      );

      if (!canInteract()) return;

      try {
        await navigator.clipboard.writeText(
          result.text
        );

        if (isCurrent()) {
          context.showFeedback(
            "Ссылки скопированы."
          );
        }

      } catch {
        if (isCurrent()) {
          setStatus(
            "Ссылки готовы. Нажмите " +
            "«Копировать ссылки»."
          );
        }
      }

    } catch {
      // Clipboard and revision errors must not
      // affect previously imported media.

    } finally {
      autoCopyRunning = false;
    }
  }


  // ================================================
  // Metadata refresh
  // ================================================

  async function refreshBatch() {
    if (
      !isCurrent() ||
      loading
    ) return;

    loading = true;

    clearTimeout(timer);

    timer = null;

    try {
      const result =
        await galleryDrafts.listDrafts({
          profileId,
          signal
        });

      if (!isCurrent()) return;

      const nextRecords = result.filter(
        record =>
          record.profileId === profileId &&
          record.batch
      );

      const nextSelected = selectedId

        ? nextRecords.find(
            record => record.id === selectedId
          ) ?? null

        : null;

      const nextImages = new Map();

      const nextIntents = new Map();

      if (nextSelected) {
        const summary = getBatchSummary(
          nextSelected.batch
        );

        // A rollback may have already removed
        // some technical media records.

        if (!nextSelected.batch.rollbackStartedAt) {
          for (const id of summary.mediaIds) {
            const image = await media.getImage(
              id,

              {
                profileId,

                signal
              }
            );

            if (!isCurrent()) return;

            if (image) {
              nextImages.set(
                id,
                image
              );
            }
          }

          if (summary.mediaIds.length) {
            const publications =
              await media.getPublicationStates(
                summary.mediaIds,

                {
                  profileId,

                  signal
                }
              );

            for (const intent of publications) {
              nextIntents.set(
                intent.id,
                intent
              );
            }
          }
        }
      }

      if (!isCurrent()) return;

      records = nextRecords;

      selected = nextSelected;

      images = nextImages;

      intents = nextIntents;

      online =
        getConnectivityState()
          .remoteOperationsPermitted === true;

      render();

      void attemptAutoCopy();

    } catch (error) {
      if (
        isCurrent() &&
        error?.name !== "AbortError"
      ) {
        setStatus(
          error?.message ||
          "Не удалось обновить очередь."
        );
      }

    } finally {
      loading = false;

      scheduleRefresh();
    }
  }


  // ================================================
  // Screen lifecycle
  // ================================================

  function onVisibilityChange(nextVisible) {
    visible = nextVisible === true;

    clearTimeout(timer);

    timer = null;

    if (!visible) {
      releaseReviewResources();

      lastSignature = null;

      return;
    }

    if (isCurrent()) {
      void refreshBatch();
    }
  }

  function destroy() {
    if (disposed) return;

    disposed = true;

    clearTimeout(timer);

    timer = null;

    releaseReviewResources();

    signal.removeEventListener(
      "abort",
      destroy
    );

    images.clear();

    intents.clear();

    records = [];

    selected = null;

    copyFallback = "";

    // Persistent batch processing and Hosting
    // publication are independent of this screen.
  }

  signal.addEventListener(
    "abort",
    destroy,
    { once: true }
  );

  try {
    await galleryData.initialize();

    await refreshBatch();

    if (!isCurrent()) {
      throw new DOMException(
        "Экран закрыт.",
        "AbortError"
      );
    }

  } catch (error) {
    destroy();

    throw error;
  }

  return Object.freeze({
    element: root,

    destroy,

    onVisibilityChange,

    refreshBatch,

    getDiagnostics: () => ({
      version: GALLERY_UPLOADING_VERSION,

      profileId,

      selectedId,

      count: records.length,

      loading,

      busy,

      disposed,

      reviewResources:
        reviewResources.size,

      comparisonOpen:
        Boolean(comparisonDialog),

      runtime: selected

        ? getBatchRuntime(
            selected.id,
            profileId
          )

        : null,

      capabilities: {
        rollback: true,

        optimizationReview: true,

        lazyThumbnailLoading: true,

        originalComparison: true,

        guardedPublication: true,

        verifiedLinkCopying: true
      }
    })
  });
}

export default renderUploadingScreen;
