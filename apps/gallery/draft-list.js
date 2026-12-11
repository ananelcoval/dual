
// ==================================================
// DUAL. — Gallery Draft List
// Version 1.2.0
// ==================================================

import galleryDrafts from "./drafts.js";

import {
  createElement,
  createIcon
} from "../../ui/dom.js";

export const GALLERY_DRAFT_LIST_VERSION = "1.2.0";


// ==================================================
// Presentation utilities
// ==================================================

function text(tag, className, value) {

  return createElement(tag, {
    className,
    text: value
  });

}

function formatBytes(bytes) {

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

function formatDate(value) {

  const date = new Date(value);

  if (!Number.isFinite(date.getTime())) {

    return "Дата неизвестна";

  }

  return new Intl.DateTimeFormat("ru-RU", {

    day: "numeric",

    month: "long",

    year: "numeric",

    hour: "2-digit",

    minute: "2-digit"

  }).format(date);

}

function button({

  label,

  icon = null,

  className = "gallery-secondary-button",

  onClick

}) {

  const control = createElement("button", {

    className,

    attributes: {

      type: "button",

      title: label,

      "aria-label": label

    }

  });

  if (icon) {

    control.append(

      createIcon(icon, { size: 17 })

    );

  }

  control.append(

    text("span", "gallery-button-label", label)

  );

  control.addEventListener("click", onClick);

  return control;

}


// ==================================================
// Draft presentation
// ==================================================

function resolveFolderName(
  data,
  profileId,
  folderId
) {

  if (!folderId) {

    return "Без папки";

  }

  const folder = data.getFolder(

    folderId,

    profileId

  );

  if (!folder || folder.state !== "active") {

    return "Папка недоступна";

  }

  const path = data.getBreadcrumbs(

    folderId,

    profileId

  );

  return path.length

    ? path.map(item => item.name).join(" / ")

    : folder.name;

}

function visibilityName(value) {

  return {

    public: "Публичное",

    private: "Приватное"

  }[value] || "По настройкам папки";

}


// ==================================================
// Draft list screen
// ==================================================

export async function renderDraftListScreen(context) {

  const {

    profileId,

    data,

    signal

  } = context;

  let disposed = false;

  let visible = context.isVisible();

  let busy = false;

  let generation = 0;

  let records = [];

  let loading = false;

  let lastError = null;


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

      !busy &&

      !loading

    );

  }


  // ================================================
  // Screen structure
  // ================================================

  const root = createElement("section", {

    className: "gallery-screen gallery-drafts-screen"

  });

  const heading = createElement("div", {

    className: "gallery-screen-heading-row"

  });

  const back = button({

    label: "Назад",

    icon: "arrow-left",

    className: "gallery-back-button",

    onClick: () => {

      if (canInteract()) {

        context.goBack();

      }

    }

  });

  const add = button({

    label: "Новый импорт",

    icon: "plus",

    className: "gallery-signature-button",

    onClick: () => {

      if (canInteract()) {

        context.navigate("import");

      }

    }

  });

  heading.append(

    back,

    text(

      "h1",

      "gallery-screen-title",

      "Черновики"

    ),

    add

  );

  root.append(heading);

  const description = text(

    "p",

    "gallery-empty-description",

    "Незавершённые импорты, сохранённые на этом устройстве."

  );

  root.append(description);


  // ================================================
  // Collection summary
  // ================================================

  const summary = createElement("div", {

    className: "gallery-toolbar gallery-drafts-summary"

  });

  const count = text(

    "span",

    "gallery-toolbar-count",

    ""

  );

  count.setAttribute("aria-live", "polite");

  const refresh = button({

    label: "Обновить",

    icon: "refresh",

    className: "gallery-secondary-button",

    onClick: () => {

      if (canInteract()) {

        void load();

      }

    }

  });

  summary.append(count, refresh);

  root.append(summary);

  const status = text(

    "p",

    "gallery-field-description",

    ""

  );

  status.setAttribute("role", "status");

  status.setAttribute("aria-live", "polite");

  status.hidden = true;

  root.append(status);

  const list = createElement("div", {

    className: "gallery-draft-list"

  });

  root.append(list);


  // ================================================
  // Busy state
  // ================================================

  function synchronizeControls() {

    if (!isCurrent()) return;

    const disabled = busy || loading;

    root.setAttribute(

      "aria-busy",

      String(disabled)

    );

    for (const control of root.querySelectorAll(

      "button, input"

    )) {

      control.disabled = disabled;

    }

  }

  function setStatus(message = "") {

    if (!isCurrent()) return;

    status.textContent = message;

    status.hidden = !message;

  }


  // ================================================
  // Continue existing import
  // ================================================

  function openDraft(draft) {

    if (!canInteract()) return;

    if (draft.batch) {

      context.navigate(

        "uploading",

        { batchId: draft.id }

      );

      return;

    }

    context.navigate(

      "import",

      { draftId: draft.id }

    );

  }


  // ================================================
  // Explicit deletion
  // ================================================

  async function removeDraft(draft) {

    if (!canInteract()) return;

    const confirmed = window.confirm(

      `Удалить черновик «${draft.name}»?\n\n` +

      `Фотографий: ${draft.fileCount}.\n` +

      "Это действие нельзя отменить."

    );

    if (!confirmed) return;

    busy = true;

    synchronizeControls();

    setStatus("Удаление черновика…");

    try {

      await galleryDrafts.removeDraft(

        draft.id,

        {

          profileId,

          expectedRevision: draft.revision,

          confirmed: true

        }

      );

      if (!isCurrent()) return;

      records = records.filter(

        item => item.id !== draft.id

      );

      renderList();

      setStatus("");

      context.showFeedback(

        "Черновик удалён."

      );

    } catch (error) {

      if (!isCurrent()) return;

      context.reportError(error);

      if (

        error.code ===

          "DRAFT_REVISION_CONFLICT" ||

        error.code === "DRAFT_NOT_FOUND"

      ) {

        await load();

      } else {

        setStatus(

          error.message ||

          "Не удалось удалить черновик."

        );

      }

    } finally {

      busy = false;

      synchronizeControls();

    }

  }


  // ================================================
  // Temporary draft previews
  // ================================================

  const previewURLs = new Set();

  let previewGeneration = 0;

  let previewController = new AbortController();

  function releasePreviews() {

    previewGeneration++;

    previewController.abort();

    previewController = new AbortController();

    for (const url of previewURLs) {

      URL.revokeObjectURL(url);

    }

    previewURLs.clear();

  }

  async function loadPreviews(draft, target) {

    const expected = previewGeneration;

    const previewSignal = previewController.signal;

    function isPreviewCurrent() {

      return (

        isCurrent() &&

        !previewSignal.aborted &&

        expected === previewGeneration

      );

    }

    try {

      const result = await galleryDrafts.getDraftPreviews(

        draft.id,

        {

          profileId,

          limit: 3,

          expectedRevision: draft.revision,

          signal: previewSignal

        }

      );

      if (!isPreviewCurrent()) return;

      const available = result.items.filter(

        item => item.available &&

          item.blob instanceof Blob

      );

      if (!available.length) return;

      const fragment =

        document.createDocumentFragment();

      const createdURLs = [];

      try {

        for (const [index, item] of available.entries()) {

          const url = URL.createObjectURL(item.blob);

          createdURLs.push(url);

          previewURLs.add(url);

          const frame = createElement("span", {

            className: "gallery-draft-preview-frame"

          });

          frame.dataset.position = String(index);

          const image = createElement("img", {

            attributes: {

              alt: "",

              loading: "lazy",

              decoding: "async",

              draggable: "false"

            }

          });

          image.addEventListener("error", () => {

            URL.revokeObjectURL(url);

            previewURLs.delete(url);

            frame.remove();

            if (

              isPreviewCurrent() &&

              !target.querySelector(

                ".gallery-draft-preview-frame"

              )

            ) {

              target.dataset.previewCount = "0";

              target.replaceChildren(

                createIcon("file", { size: 25 })

              );

            }

          }, { once: true });

          image.src = url;

          frame.append(image);

          fragment.append(frame);

        }

        if (!isPreviewCurrent()) {

          for (const url of createdURLs) {

            URL.revokeObjectURL(url);

            previewURLs.delete(url);

          }

          return;

        }

        target.dataset.previewCount =

          String(available.length);

        target.replaceChildren(fragment);

      } catch (error) {

        for (const url of createdURLs) {

          URL.revokeObjectURL(url);

          previewURLs.delete(url);

        }

        throw error;

      }

    } catch (error) {

      if (

        !isPreviewCurrent() ||

        error?.name === "AbortError"

      ) return;

      // Preview failure must never prevent
      // access to the saved draft.

      target.dataset.previewCount = "0";

      target.replaceChildren(

        createIcon("file", { size: 25 })

      );

    }

  }


  // ================================================
  // Inline draft renaming
  // ================================================

  async function renameDraft(draft, name) {

    if (!canInteract()) return;

    busy = true;

    synchronizeControls();

    setStatus("Сохранение названия…");

    try {

      const updated = await galleryDrafts.updateDraft(

        draft.id,

        { name },

        {

          profileId,

          expectedRevision: draft.revision

        }

      );

      if (!isCurrent()) return;

      records = records.map(item =>

        item.id === updated.id

          ? updated

          : item

      );

      records.sort((a, b) =>

        b.updatedAt.localeCompare(a.updatedAt)

      );

      renderList();

      setStatus("");

      context.showFeedback("Название сохранено.");

    } catch (error) {

      if (!isCurrent()) return;

      context.reportError(error);

      if (

        error.code === "DRAFT_REVISION_CONFLICT" ||

        error.code === "DRAFT_NOT_FOUND"

      ) {

        await load();

      } else {

        setStatus(

          error.message ||

          "Не удалось сохранить название."

        );

      }

    } finally {

      busy = false;

      synchronizeControls();

    }

  }
  // ================================================
  // Draft card
  // ================================================

  function createDraftCard(draft) {

    const card = createElement("article", {

      className: "gallery-draft-card"

    });

    card.dataset.draftId = draft.id;

    const symbol = createElement("div", {

      className:

        "gallery-draft-symbol gallery-draft-previews",

      attributes: {

        "aria-hidden": "true"

      }

    });

    symbol.append(

      createIcon("file", { size: 25 })

    );

    if (draft.fileCount > 0) {

      void loadPreviews(draft, symbol);

    }

    const information = createElement("div", {

      className: "gallery-draft-information"

    });

    const title = createElement("button", {

      className:

        "gallery-draft-name gallery-inline-name",

      text: draft.name,

      attributes: {

        type: "button",

        title: draft.name,

        "aria-label":

          draft.batch

            ? `Открыть операцию ${draft.name}`

            : `Переименовать ${draft.name}`

      }

    });

    title.addEventListener("click", () => {

      if (!canInteract()) return;
      
      if (draft.batch) {

        openDraft(draft);

        return;

      }
      
      const input = createElement("input", {

        className:

          "gallery-input gallery-draft-name-input",

        attributes: {

          type: "text",

          maxlength: "180",

          autocomplete: "off",

          "aria-label": "Название черновика"

        }

      });

      input.value = draft.name;

      let finished = false;

      function finish(cancelled = false) {

        if (finished) return;

        finished = true;

        if (!isCurrent()) return;

        const value = input.value.trim();

        input.replaceWith(title);

        if (cancelled || value === draft.name) {

          if (cancelled) {

            title.focus({

              preventScroll: true

            });

          }

          return;

        }

        if (!value || value.length > 180) {

          setStatus("Некорректное название.");

          return;

        }

        if (!canInteract()) return;

        void renameDraft(draft, value);

      }

      input.addEventListener("keydown", event => {

        if (event.isComposing) return;

        if (event.key === "Enter") {

          event.preventDefault();

          event.stopPropagation();

          finish();

        }

        if (event.key === "Escape") {

          event.preventDefault();

          event.stopPropagation();

          finish(true);

        }

      });

      input.addEventListener("blur", () => {

        finish();

      });

      title.replaceWith(input);

      input.focus({

        preventScroll: true

      });

      input.select();

    });

    const destination = resolveFolderName(

      data,

      profileId,

      draft.folderId

    );

    const details = text(

      "p",

      "gallery-draft-details",

      `${draft.fileCount} фото · ` +

      formatBytes(draft.totalBytes) +

      (draft.batch ? " · В очереди обработки" : "")

    );

    const folder = text(

      "p",

      "gallery-field-description",

      destination + " · " +

      visibilityName(draft.visibility)

    );

    const updated = text(

      "p",

      "gallery-draft-date",

      formatDate(draft.updatedAt)

    );

    information.append(

      title,

      details,

      folder,

      updated

    );

    const actions = createElement("div", {

      className: "gallery-draft-actions"

    });


    actions.append(

      button({

        label: draft.batch

          ? "Открыть очередь"

          : "Продолжить",

        className: "gallery-primary-button",

        onClick: () => openDraft(draft)

      })

    );

    if (!draft.batch) {

      actions.append(

        button({

          label: "Удалить черновик",

          icon: "trash",

          className:

            "gallery-icon-button gallery-draft-delete",

          onClick: () => {

            void removeDraft(draft);

          }

        })

      );

    }

    card.append(

      symbol,

      information,

      actions

    );

    return card;

  }


  // ================================================
  // Empty state
  // ================================================

  function createEmptyState() {

    const empty = createElement("div", {

      className: "gallery-empty-state"

    });

    const symbol = createElement("span", {

      className: "gallery-empty-icon"

    });

    symbol.append(

      createIcon("file", { size: 27 })

    );

    empty.append(

      symbol,

      text(

        "h2",

        "gallery-empty-title",

        "Нет черновиков"

      ),

      text(

        "p",

        "gallery-empty-description",

        "Незавершённые импорты будут сохраняться здесь."

      ),

      button({

        label: "Добавить фотографии",

        icon: "plus",

        className: "gallery-signature-button",

        onClick: () => {

          if (canInteract()) {

            context.navigate("import");

          }

        }

      })

    );

    return empty;

  }


  // ================================================
  // Render current collection
  // ================================================

  function renderList() {

    if (!isCurrent()) return;

    releasePreviews();

    const totalBytes = records.reduce(

      (sum, item) => sum + item.totalBytes,

      0

    );

    count.textContent =

      `Черновиков: ${records.length} · ` +

      formatBytes(totalBytes);

    if (lastError) {

      list.replaceChildren();

      synchronizeControls();

      return;

    }

    const fragment =

      document.createDocumentFragment();

    if (!records.length) {

      fragment.append(createEmptyState());

    } else {

      for (const draft of records) {

        fragment.append(createDraftCard(draft));

      }

    }

    list.replaceChildren(fragment);

    synchronizeControls();

  }


  // ================================================
  // Load metadata only
  // ================================================

  async function load() {

    if (!isCurrent()) return;

    const expected = ++generation;

    loading = true;

    lastError = null;

    synchronizeControls();

    setStatus("Загрузка черновиков…");

    try {

      const result = await galleryDrafts.listDrafts({

        profileId,

        signal

      });

      if (

        !isCurrent() ||

        expected !== generation

      ) return;

      records = result.filter(

        item =>

          item.profileId === profileId &&

          !item.batch?.sourcesReleasedAt

      );

      renderList();

      setStatus("");

    } catch (error) {

      if (

        !isCurrent() ||

        expected !== generation ||

        error?.name === "AbortError"

      ) return;

      lastError =

        error.message ||

        "Не удалось загрузить черновики.";

      renderList();

      setStatus(lastError);

      context.reportError(error);

    } finally {

      if (

        isCurrent() &&

        expected === generation

      ) {

        loading = false;

        synchronizeControls();

      }

    }

  }


  // ================================================
  // Visibility lifecycle
  // ================================================

  function onVisibilityChange(nextVisible) {

    const previous = visible;

    visible = nextVisible === true;

    if (

      visible &&

      !previous &&

      !busy &&

      !loading &&

      isCurrent()

    ) {

      void load();

    }

  }


  // ================================================
  // Cleanup
  // ================================================

  function destroy() {

    if (disposed) return;

    disposed = true;

    generation++;

    records = [];

    releasePreviews();

    signal.removeEventListener(

      "abort",

      destroy

    );

  }

  signal.addEventListener(

    "abort",

    destroy,

    { once: true }

  );

  try {

    await load();

    if (!isCurrent()) {

      throw new DOMException(

        "Экран черновиков закрыт.",

        "AbortError"

      );

    }

  } catch (error) {

    destroy();

    throw error;

  }


  // ================================================
  // Public screen interface
  // ================================================

  return Object.freeze({

    element: root,

    destroy,

    onVisibilityChange,

    getDiagnostics: () => ({

      version: GALLERY_DRAFT_LIST_VERSION,

      profileId,

      count: records.length,

      loading,

      busy,

      disposed,

      lastError,

      capabilities: {

        metadataOnlyListing: true,

        selectivePreviews: true,

        inlineRenaming: true,

        profileIsolation: true,

        draftRecovery: true,

        confirmedDeletion: true,

        revisionChecks: true,

        automaticDeletion: false,

        automaticPublication: false

      }

    })

  });

}

export default renderDraftListScreen;
