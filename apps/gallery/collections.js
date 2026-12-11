
// ==================================================
// DUAL. — Gallery Collections
// Version 1.0.0
// ==================================================

import {
  createElement,
  createIcon
} from "../../ui/dom.js";

export const GALLERY_COLLECTIONS_VERSION = "1.0.0";

const PAGE_SIZE = 60;

const ROUTE_TITLES = Object.freeze({
  all: "Все изображения",
  favorites: "Избранное",
  unfiled: "Без папки"
});

const EMPTY_LABELS = Object.freeze({
  all: "В медиатеке пока нет изображений.",
  favorites: "Здесь будут избранные фотографии.",
  unfiled: "Все фотографии распределены по папкам.",
  folder: "В этой папке пока нет фотографий."
});


// ==================================================
// Utilities
// ==================================================

function text(tag, className, value) {
  return createElement(tag, {
    className,
    text: value
  });
}

function button(
  label,
  icon,
  action,
  className = "gallery-secondary-button"
) {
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
      createIcon(icon, { size: 16 })
    );
  }

  control.append(
    text(
      "span",
      "gallery-button-label",
      label
    )
  );

  control.addEventListener("click", action);

  return control;
}

function formatBytes(value) {
  if (!Number.isFinite(value)) return "—";

  if (value < 1024) {
    return `${value} Б`;
  }

  if (value < 1024 * 1024) {
    return `${(value / 1024).toFixed(1)} КБ`;
  }

  return `${(
    value / (1024 * 1024)
  ).toFixed(2)} МБ`;
}

function formatDate(value) {
  const date = new Date(value);

  if (!Number.isFinite(date.getTime())) {
    return "—";
  }

  return date.toLocaleDateString("ru-RU");
}

function imageStatus(image) {
  if (image.missing) {
    return "Недоступно";
  }

  return {
    published: image.visibility === "public"
      ? "Опубликовано"
      : "Приватное",

    queued: "Подготовлено",

    uploading: "Загрузка",

    verifying: "Проверка",

    uncertain: "Требуется проверка",

    failed: "Ошибка публикации",

    local: "Локальное"

  }[image.status] || "Недоступно";
}


// ==================================================
// Collection controller
// ==================================================

export function createMediaCollection(
  context,
  {
    embedded = false
  } = {}
) {
  const {
    profileId,
    media,
    data,
    settings,
    navigation,
    signal
  } = context;

  const route = navigation.route;

  const folderId =
    route === "folder"
      ? navigation.parameters.folderId
      : route === "unfiled"
        ? null
        : undefined;

  const appearance =
    settings.getSection(
      "appearance",
      profileId
    );

  let preferences =
    route === "folder"

      ? settings.getFolderView(
          folderId,
          profileId
        )

      : {
          view: appearance.view,
          columns: appearance.photoColumns,
          showNames: appearance.showNames,
          rowSize: appearance.rowSize
        };

  let checkerboard = appearance.checkerboard;

  let disposed = false;
  let visible = context.isVisible();

  let loading = false;
  let busy = false;

  let items = [];
  let total = 0;
  let hasMore = false;

  let generation = 0;
  let observer = null;
  let resizeObserver = null;

  let menu = null;
  let copyDialog = null;

  const resources = new Map();
  const cards = new Map();

  const pending = new Map();

  let previewController =
    new AbortController();

  let previewQueue = [];
  let runningPreviews = 0;

  let unsubscribe = null;

  const root = createElement("section", {
    className: embedded
      ? "gallery-collection"

      : "gallery-screen gallery-collection-screen"
  });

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

  function orderedIds() {
    return items.map(image => image.id);
  }

  function selectedIds() {
    const available = new Set(
      orderedIds()
    );

    return context.getState()
      .selection.ids.filter(
        id => available.has(id)
      );
  }


// ==================================================
// Heading
// ==================================================

  if (!embedded) {
    const heading = createElement("div", {
      className: "gallery-screen-heading-row"
    });

    heading.append(
      button(
        "Назад",
        "arrow-left",
        () => context.goBack(),
        "gallery-back-button"
      ),

      text(
        "h1",
        "gallery-screen-title",
        ROUTE_TITLES[route] || "Изображения"
      ),

      button(
        "Добавить фото",
        "plus",
        () => context.navigate("import"),
        "gallery-signature-button"
      )
    );

    root.append(heading);
  }


// ==================================================
// Toolbar
// ==================================================

  const toolbar = createElement("div", {
    className: "gallery-collection-toolbar"
  });

  const count = text(
    "span",
    "gallery-toolbar-count",
    "Загрузка…"
  );

  count.setAttribute("aria-live", "polite");

  const viewControls = createElement("div", {
    className: "gallery-toolbar-group"
  });

  const gridButton = button(
    "Сетка",
    "gallery",
    () => changePreference("view", "grid"),
    "gallery-icon-button"
  );

  const listButton = button(
    "Список",
    "list",
    () => changePreference("view", "list"),
    "gallery-icon-button"
  );

  const columns = createElement("select", {
    className:
      "gallery-select gallery-collection-columns",

    attributes: {
      "aria-label": "Количество колонок"
    }
  });

  for (const number of [4, 5, 6, 7, 8]) {
    const option = text(
      "option",
      "",
      `${number} кол.`
    );

    option.value = String(number);

    columns.append(option);
  }

  columns.addEventListener("change", () => {
    void changePreference(
      "columns",
      Number(columns.value)
    );
  });

  const namesButton = button(
    "Названия",
    null,
    () => changePreference(
      "showNames",
      !preferences.showNames
    ),
    "gallery-text-button"
  );

  viewControls.append(
    gridButton,
    listButton,
    columns,
    namesButton
  );

  toolbar.append(
    count,
    viewControls
  );


// ==================================================
// Selection toolbar
// ==================================================

  const selectionToolbar = createElement("div", {
    className: "gallery-collection-selection"
  });

  const selectionCount = text(
    "span",
    "gallery-toolbar-count",
    ""
  );

  const selectAllButton = button(
    "Выбрать показанные",
    null,

    () => {
      if (!canInteract()) return;

      context.replaceSelection(
        orderedIds()
      );
    },

    "gallery-text-button"
  );

  const clearButton = button(
    "Снять выделение",
    null,

    () => {
      if (!canInteract()) return;

      context.clearSelection();
    },

    "gallery-text-button"
  );

  const favoriteButton = button(
    "В избранное",
    "star",

    () => {
      const ids = selectedIds();

      if (!ids.length) return;

      const allFavorite = items.filter(
        image => ids.includes(image.id)
      ).every(
        image => image.favorite
      );

      void changeFavorite(
        ids,
        !allFavorite
      );
    }
  );

  const copyButton = button(
    "Копировать",
    "copy",
    () => copyImages(selectedIds()),
    "gallery-primary-button"
  );

  selectionToolbar.append(
    selectionCount,

    selectAllButton,

    clearButton,

    favoriteButton,

    copyButton
  );

  const status = text(
    "p",
    "gallery-import-message",
    ""
  );

  status.hidden = true;
  status.setAttribute("role", "status");

  const grid = createElement("div", {
    className: "gallery-photo-collection",

    attributes: {
      role: "group",
      "aria-label": "Фотографии"
    }
  });

  const empty = createElement("div", {
    className: "gallery-empty-state"
  });

  empty.append(
    text(
      "h2",
      "gallery-empty-title",
      "Пока нет изображений"
    ),

    text(
      "p",
      "gallery-empty-description",
      EMPTY_LABELS[route] ||
        EMPTY_LABELS.all
    )
  );

  empty.hidden = true;

  const moreButton = button(
    "Показать ещё",
    null,

    () => {
      void loadPage();
    }
  );

  moreButton.classList.add(
    "gallery-collection-more"
  );

  moreButton.hidden = true;

  root.append(
    toolbar,
    selectionToolbar,
    status,
    grid,
    empty,
    moreButton
  );


// ==================================================
// Presentation
// ==================================================

  function setStatus(message = "") {
    if (!isCurrent()) return;

    status.textContent = message;
    status.hidden = !message;
  }

  function applyPreferences() {
    root.dataset.view =
      preferences.view;

    root.dataset.showNames =
      String(preferences.showNames);

    root.dataset.rowSize =
      preferences.rowSize || "standard";

    root.dataset.checkerboard =
      String(checkerboard);

    gridButton.setAttribute(
      "aria-pressed",
      String(preferences.view === "grid")
    );

    listButton.setAttribute(
      "aria-pressed",
      String(preferences.view === "list")
    );

    namesButton.setAttribute(
      "aria-pressed",
      String(preferences.showNames)
    );

    columns.value =
      String(preferences.columns);

    columns.hidden =
      preferences.view !== "grid";

    updateColumns();
  }

  function updateColumns() {
    const width = grid.clientWidth;

    const requested =
      Number(preferences.columns) || 6;

    const available = width
      ? Math.max(
          1,
          Math.floor((width + 10) / 92)
        )
      : requested;

    grid.style.setProperty(
      "--gallery-photo-columns",
      String(
        Math.min(requested, available)
      )
    );
  }

  async function changePreference(key, value) {
    if (!canInteract()) return;

    busy = true;

    const previous = {
      ...preferences
    };

    preferences = {
      ...preferences,
      [key]: value
    };

    applyPreferences();

    try {
      if (
        route === "folder" &&
        settings.getSection(
          "general",
          profileId
        ).rememberFolderView
      ) {
        await settings.setFolderView(
          folderId,

          { [key]: value },

          profileId
        );

      } else {
        const settingKey =
          key === "columns"
            ? "photoColumns"
            : key;

        await settings.updateSection(
          "appearance",

          { [settingKey]: value },

          { profileId }
        );
      }

    } catch (error) {
      if (isCurrent()) {
        preferences = previous;

        applyPreferences();

        context.reportError(error);
      }

    } finally {
      busy = false;

      synchronizeSelection();
    }
  }


// ==================================================
// Selection synchronization
// ==================================================

  function synchronizeSelection() {
    if (!isCurrent()) return;

    const ids = new Set(
      selectedIds()
    );

    for (const [id, card] of cards) {
      const selected = ids.has(id);

      card.dataset.selected =
        String(selected);

      card.querySelector(
        ".gallery-photo-main"
      )?.setAttribute(
        "aria-pressed",
        String(selected)
      );

      card.querySelector(
        ".gallery-photo-check"
      )?.setAttribute(
        "aria-pressed",
        String(selected)
      );
    }

    selectionCount.textContent =
      `Выбрано: ${ids.size}`;

    selectAllButton.disabled =
      busy ||
      !items.length ||
      ids.size === items.length;

    clearButton.hidden =
      ids.size === 0;

    favoriteButton.hidden =
      ids.size === 0;

    copyButton.hidden =
      ids.size === 0;

    const selected = items.filter(
      image => ids.has(image.id)
    );

    const allFavorite =
      selected.length > 0 &&
      selected.every(
        image => image.favorite
      );

    favoriteButton.querySelector(
      ".gallery-button-label"
    ).textContent = allFavorite
      ? "Убрать из избранного"
      : "В избранное";

    favoriteButton.disabled = busy;

    copyButton.disabled =
      busy ||
      !selected.length ||
      selected.some(
        image => !image.publicLinkAvailable
      );
  }

  function selectImage(image, event) {
    if (!canInteract()) return;

    context.selectMedia(
      image.id,

      {
        orderedIds: orderedIds(),

        additive:
          event.metaKey ||
          event.ctrlKey,

        range: event.shiftKey
      }
    );

    context.setActiveMedia(image.id);

    synchronizeSelection();
  }

  function openImage(image) {
    if (!canInteract()) return;

    context.setActiveMedia(image.id);

    context.navigate(
      "viewer",

      {
        mediaId: image.id,

        ...(route === "folder"
          ? { folderId }
          : {}),

        source: route
      }
    );
  }

  async function changeFavorite(ids, value) {
    if (
      !canInteract() ||
      !ids.length
    ) return;

    busy = true;

    synchronizeSelection();

    try {
      await data.setFavorite(
        ids,

        value,

        profileId
      );

      if (isCurrent()) {
        context.showFeedback(
          value
            ? "Добавлено в избранное."
            : "Убрано из избранного."
        );
      }

    } catch (error) {
      context.reportError(error);

    } finally {
      busy = false;

      synchronizeSelection();
    }
  }


// ==================================================
// Lazy image acquisition
// ==================================================

  function releasePreview(id) {
    const resource = resources.get(id);

    if (!resource) return;

    resources.delete(id);

    resource.release();
  }

  function resetPreviews() {
    generation++;

    observer?.disconnect();

    observer = null;

    previewController.abort();

    previewController =
      new AbortController();

    previewQueue = [];

    pending.clear();

    for (const id of [...resources.keys()]) {
      releasePreview(id);
    }

    for (const card of cards.values()) {
      const surface = card.querySelector(
        ".gallery-photo-surface"
      );

      surface?.replaceChildren(
        createIcon("gallery", { size: 22 })
      );
    }
  }

  async function loadPreview(task) {
    const {
      image,
      surface,
      expected,
      localSignal
    } = task;

    let resource = null;

    try {
      if (
        !isCurrent() ||
        !visible ||
        expected !== generation ||
        localSignal.aborted
      ) return;

      resource = await media.acquireImage(
        image.id,

        {
          profileId,

          variant: "preview",

          preferLocal: true,

          allowRemote: true,

          signal: localSignal
        }
      );

      if (
        !isCurrent() ||
        !visible ||
        expected !== generation ||
        localSignal.aborted
      ) {
        resource?.release();

        return;
      }

      if (!resource) {
        throw new Error(
          "Изображение недоступно."
        );
      }

      releasePreview(image.id);

      resources.set(
        image.id,
        resource
      );

      const preview = createElement("img", {
        attributes: {
          alt: image.name,
          loading: "lazy",
          decoding: "async",
          draggable: "false"
        }
      });

      preview.addEventListener(
        "error",

        () => {
          if (
            resources.get(image.id) === resource
          ) {
            releasePreview(image.id);
          }

          if (
            isCurrent() &&
            expected === generation
          ) {
            surface.replaceChildren(
              text(
                "span",
                "gallery-field-description",
                "Нет предпросмотра"
              )
            );
          }
        },

        { once: true }
      );

      preview.src = resource.url;

      surface.replaceChildren(preview);

    } catch {
      if (resource) {
        if (
          resources.get(image.id) === resource
        ) {
          releasePreview(image.id);

        } else {
          resource.release();
        }
      }

      if (
        isCurrent() &&
        expected === generation &&
        !localSignal.aborted
      ) {
        surface.replaceChildren(
          text(
            "span",
            "gallery-field-description",
            "Нет предпросмотра"
          )
        );
      }
    }
  }

  function drainPreviewQueue() {
    while (
      isCurrent() &&
      visible &&
      runningPreviews < 3 &&
      previewQueue.length
    ) {
      const task = previewQueue.shift();

      if (
        task.expected !== generation ||
        task.localSignal.aborted
      ) {
        continue;
      }

      runningPreviews++;

      void loadPreview(task).finally(() => {
        runningPreviews--;

        if (
          pending.get(task.image.id) === task
        ) {
          pending.delete(task.image.id);
        }

        drainPreviewQueue();
      });
    }
  }

  function queuePreview(image, surface) {
    if (
      !isCurrent() ||
      !visible ||
      image.missing ||
      pending.has(image.id) ||
      resources.has(image.id)
    ) return;

    const task = {
      image,

      surface,

      expected: generation,

      localSignal: previewController.signal
    };

    pending.set(
      image.id,
      task
    );

    previewQueue.push(task);

    drainPreviewQueue();
  }

  function observePreview(image, surface) {
    if (!visible || image.missing) return;

    if (
      typeof IntersectionObserver === "undefined"
    ) {
      queuePreview(image, surface);

      return;
    }

    if (!observer) {
      observer = new IntersectionObserver(
        entries => {
          for (const entry of entries) {
            if (!entry.isIntersecting) continue;

            const target = entry.target;

            observer?.unobserve(target);

            const item = items.find(
              image =>
                image.id === target.dataset.mediaId
            );

            if (item) {
              queuePreview(item, target);
            }
          }
        },

        {
          root: null,

          rootMargin: "100px"
        }
      );
    }

    surface.dataset.mediaId = image.id;

    observer.observe(surface);
  }

  function observeAllPreviews() {
    for (const image of items) {
      const surface = cards.get(
        image.id
      )?.querySelector(
        ".gallery-photo-surface"
      );

      if (surface) {
        observePreview(
          image,
          surface
        );
      }
    }
  }


// ==================================================
// Image cards
// ==================================================

  function createPhotoCard(image) {
    const card = createElement("article", {
      className: "gallery-photo-card"
    });

    card.dataset.mediaId = image.id;

    const main = createElement("button", {
      className: "gallery-photo-main",

      attributes: {
        type: "button",
        title: image.name,
        "aria-label": image.name,
        "aria-pressed": "false"
      }
    });

    const surface = createElement("span", {
      className: "gallery-photo-surface"
    });

    surface.append(
      createIcon(
        "gallery",
        { size: 22 }
      )
    );

    const details = createElement("span", {
      className: "gallery-photo-details"
    });

    details.append(
      text(
        "span",
        "gallery-photo-name",
        image.name
      ),

      text(
        "span",
        "gallery-photo-metadata",
        [
          image.format,

          formatBytes(
            image.processed?.size ??
            image.original?.size
          ),

          formatDate(image.createdAt)
        ].filter(Boolean).join(" · ")
      ),

      text(
        "span",
        "gallery-photo-status",
        imageStatus(image)
      )
    );

    main.append(
      surface,
      details
    );

    main.addEventListener(
      "click",

      event => selectImage(
        image,
        event
      )
    );

    main.addEventListener(
      "dblclick",

      () => openImage(image)
    );

    main.addEventListener(
      "keydown",

      event => {
        if (event.key !== "Enter") return;

        event.preventDefault();

        openImage(image);
      }
    );

    const check = button(
      "Выделить фотографию",
      "check",

      () => {
        if (!canInteract()) return;

        context.selectMedia(
          image.id,

          { additive: true }
        );

        synchronizeSelection();
      },

      "gallery-photo-check"
    );

    const favorite = button(
      image.favorite
        ? "Убрать из избранного"
        : "Добавить в избранное",

      "star",

      () => {
        void changeFavorite(
          [image.id],
          !image.favorite
        );
      },

      "gallery-photo-favorite"
    );

    favorite.dataset.favorite =
      String(image.favorite);

    favorite.setAttribute(
      "aria-pressed",
      String(image.favorite)
    );

    const options = button(
      "Действия",
      "more-horizontal",

      event => {
        const bounds =
          event.currentTarget
            .getBoundingClientRect();

        openMenu(
          image,
          bounds.left,
          bounds.bottom
        );
      },

      "gallery-photo-options"
    );

    card.addEventListener(
      "contextmenu",

      event => {
        event.preventDefault();

        openMenu(
          image,
          event.clientX,
          event.clientY
        );
      }
    );

    card.append(
      main,
      check,
      favorite,
      options
    );

    cards.set(
      image.id,
      card
    );

    return card;
  }


// ==================================================
// Context menu
// ==================================================

  function closeMenu() {
    if (!menu) return;

    const previous = menu;

    menu = null;

    document.removeEventListener(
      "pointerdown",
      previous.outside,
      true
    );

    document.removeEventListener(
      "keydown",
      previous.keyboard,
      true
    );

    previous.element.remove();
  }

  function openMenu(image, x, y) {
    if (!canInteract()) return;

    closeMenu();

    const host = root.closest(
      ".gallery-app"
    );

    if (!host) return;

    const panel = createElement("div", {
      className: "gallery-context-menu",

      attributes: {
        role: "menu",
        "aria-label": image.name
      }
    });

    const actions = [
      [
        "Открыть",
        "gallery",
        () => openImage(image)
      ],

      [
        image.favorite
          ? "Убрать из избранного"
          : "В избранное",

        "star",

        () => changeFavorite(
          [image.id],
          !image.favorite
        )
      ],

      [
        "Копировать ссылку",
        "copy",
        () => copyImages([image.id])
      ]
    ];

    for (const [label, icon, action] of actions) {
      const control = button(
        label,

        icon,

        () => {
          closeMenu();

          void action();
        },

        "gallery-context-item"
      );

      control.setAttribute(
        "role",
        "menuitem"
      );

      if (
        icon === "copy" &&
        !image.publicLinkAvailable
      ) {
        control.disabled = true;
      }

      panel.append(control);
    }

    host.append(panel);

    const bounds =
      host.getBoundingClientRect();

    const size =
      panel.getBoundingClientRect();

    panel.style.left = `${Math.max(
      4,

      Math.min(
        x - bounds.left,
        bounds.width - size.width - 4
      )
    )}px`;

    panel.style.top = `${Math.max(
      4,

      Math.min(
        y - bounds.top,
        bounds.height - size.height - 4
      )
    )}px`;

    function outside(event) {
      if (!panel.contains(event.target)) {
        closeMenu();
      }
    }

    function keyboard(event) {
      if (event.key === "Escape") {
        event.preventDefault();

        event.stopPropagation();

        closeMenu();

        cards.get(image.id)
          ?.querySelector(".gallery-photo-main")
          ?.focus();

        return;
      }

      if (
        !["ArrowDown", "ArrowUp"]
          .includes(event.key)
      ) return;

      const controls = [
        ...panel.querySelectorAll(
          "button:not(:disabled)"
        )
      ];

      if (!controls.length) return;

      event.preventDefault();

      const index = controls.indexOf(
        document.activeElement
      );

      const step =
        event.key === "ArrowDown" ? 1 : -1;

      controls[
        (index + step + controls.length) %
        controls.length
      ]?.focus();
    }

    menu = {
      element: panel,
      outside,
      keyboard
    };

    document.addEventListener(
      "pointerdown",
      outside,
      true
    );

    document.addEventListener(
      "keydown",
      keyboard,
      true
    );

    panel.querySelector(
      "button:not(:disabled)"
    )?.focus();
  }


// ==================================================
// Verified link copying
// ==================================================

  function closeCopyDialog() {
    if (!copyDialog) return;

    const dialog = copyDialog;

    copyDialog = null;

    if (dialog.open) {
      dialog.close();
    }

    dialog.remove();
  }

  function showCopyFallback(content) {
    closeCopyDialog();

    const dialog = createElement("dialog", {
      className: "gallery-comparison-dialog"
    });

    const header = createElement("div", {
      className: "gallery-dialog-header"
    });

    header.append(
      text(
        "h2",
        "gallery-dialog-title",
        "Ссылки"
      ),

      button(
        "Закрыть",
        null,
        closeCopyDialog
      )
    );

    const contentHost = createElement("div", {
      className: "gallery-dialog-body"
    });

    const output = createElement("textarea", {
      className: "gallery-textarea",

      attributes: {
        readonly: "",
        "aria-label": "Скопированные ссылки"
      }
    });

    output.value = content;

    contentHost.append(
      text(
        "p",
        "gallery-field-description",
        "Скопируйте подготовленные ссылки вручную."
      ),

      output
    );

    dialog.append(
      header,
      contentHost
    );

    dialog.addEventListener(
      "cancel",

      event => {
        event.preventDefault();

        closeCopyDialog();
      }
    );

    root.append(dialog);

    copyDialog = dialog;

    dialog.showModal();

    output.focus();
    output.select();
  }

  function copyImages(ids) {
    if (!canInteract() || !ids.length) return;

    const selected = items.filter(
      image => ids.includes(image.id)
    );

    if (
      selected.length !== ids.length ||
      selected.some(
        image => !image.publicLinkAvailable
      )
    ) {
      setStatus(
        "Доступны только подтверждённые публичные ссылки."
      );

      return;
    }

    busy = true;

    synchronizeSelection();

    const contentPromise =
      media.buildCopyContent(
        ids,

        {
          profileId,
          signal
        }
      );

    let clipboardPromise = null;

    try {
      if (
        typeof ClipboardItem !== "undefined" &&
        navigator.clipboard?.write
      ) {
        const content = contentPromise.then(
          result => {
            if (
              !result.complete ||
              !result.text ||
              !isCurrent() ||
              !context.isVisible()
            ) {
              throw new Error(
                "Копирование недоступно."
              );
            }

            return new Blob(
              [result.text],

              { type: "text/plain" }
            );
          }
        );

        clipboardPromise =
          navigator.clipboard.write([
            new ClipboardItem({
              "text/plain": content
            })
          ]);

        clipboardPromise.catch(() => {});
      }

    } catch {
      clipboardPromise = null;
    }

    void (async () => {
      try {
        const result = await contentPromise;

        if (
          !isCurrent() ||
          !context.isVisible()
        ) return;

        if (
          !result.complete ||
          !result.text
        ) {
          throw new Error(
            "Не все ссылки подтверждены."
          );
        }

        try {
          if (clipboardPromise) {
            await clipboardPromise;

          } else {
            await navigator.clipboard.writeText(
              result.text
            );
          }

          context.showFeedback(
            `Скопировано: ${ids.length}`
          );

        } catch {
          if (
            isCurrent() &&
            context.isVisible()
          ) {
            showCopyFallback(result.text);
          }
        }

      } catch (error) {
        context.reportError(error);

      } finally {
        busy = false;

        synchronizeSelection();
      }
    })();
  }


// ==================================================
// Metadata pagination
// ==================================================

  function updateSummary() {
    count.textContent =
      `Изображений: ${total}` +

      (
        items.length < total

          ? ` · Показано ${items.length}`

          : ""
      );

    empty.hidden =
      loading ||
      items.length > 0;

    moreButton.hidden =
      !hasMore;

    moreButton.disabled =
      loading;

    synchronizeSelection();
  }

  async function loadPage() {
    if (
      !isCurrent() ||
      loading
    ) return;

    loading = true;

    setStatus("");

    moreButton.disabled = true;

    try {
      const result = await media.listImages({
        profileId,

        ...(folderId !== undefined
          ? { folderId }
          : {}),

        favoritesOnly:
          route === "favorites",

        offset: items.length,

        limit: PAGE_SIZE,

        signal
      });

      if (!isCurrent()) return;

      const known = new Set(
        orderedIds()
      );

      const fragment =
        document.createDocumentFragment();

      for (const image of result.items) {
        if (known.has(image.id)) continue;

        known.add(image.id);

        items.push(image);

        fragment.append(
          createPhotoCard(image)
        );
      }

      total = result.total;

      hasMore =
        result.hasMore &&
        result.items.length > 0;

      grid.append(fragment);

      observeAllPreviews();

    } catch (error) {
      if (isCurrent()) {
        setStatus(
          error?.message ||
          "Не удалось получить фотографии."
        );
      }

    } finally {
      loading = false;

      if (isCurrent()) {
        updateSummary();

        updateColumns();
      }
    }
  }


// ==================================================
// Keyboard shortcuts
// ==================================================

  function handleKeyboard(event) {
    if (!canInteract()) return;

    if (
      event.target instanceof HTMLElement &&
      (
        event.target.matches(
          "input, textarea, select"
        ) ||
        event.target.isContentEditable
      )
    ) return;

    if (
      (event.metaKey || event.ctrlKey) &&
      event.key.toLowerCase() === "a"
    ) {
      event.preventDefault();

      event.stopPropagation();

      context.replaceSelection(
        orderedIds()
      );
    }

    if (
      (event.metaKey || event.ctrlKey) &&
      event.key.toLowerCase() === "c" &&
      selectedIds().length
    ) {
      event.preventDefault();

      event.stopPropagation();

      copyImages(selectedIds());
    }
  }


// ==================================================
// Lifecycle
// ==================================================

  function onVisibilityChange(nextVisible) {
    visible = nextVisible === true;

    if (!visible) {
      closeMenu();

      closeCopyDialog();

      resetPreviews();

      return;
    }

    observeAllPreviews();

    updateColumns();
  }

  function destroy() {
    if (disposed) return;

    disposed = true;

    closeMenu();

    closeCopyDialog();

    resetPreviews();

    resizeObserver?.disconnect();

    unsubscribe?.();

    signal.removeEventListener(
      "abort",
      destroy
    );

    root.removeEventListener(
      "keydown",
      handleKeyboard
    );

    cards.clear();

    items = [];
  }

  root.addEventListener(
    "keydown",
    handleKeyboard
  );

  signal.addEventListener(
    "abort",
    destroy,
    { once: true }
  );

  unsubscribe = context.subscribeState(
    event => {
      if (
        event.reason === "selection-changed"
      ) {
        synchronizeSelection();
      }
    }
  );

  if (
    typeof ResizeObserver !== "undefined"
  ) {
    resizeObserver =
      new ResizeObserver(updateColumns);

    resizeObserver.observe(grid);
  }

  applyPreferences();

  synchronizeSelection();

  const ready = loadPage();

  return Object.freeze({
    element: root,

    ready,

    destroy,

    onVisibilityChange,

    getDiagnostics: () => ({
      version: GALLERY_COLLECTIONS_VERSION,

      route,

      profileId,

      folderId: folderId ?? null,

      total,

      loaded: items.length,

      selected: selectedIds().length,

      resources: resources.size,

      loading,

      pendingPreviews: pending.size,

      runningPreviews,

      view: preferences.view,

      columns: preferences.columns,

      disposed
    })
  });
}


// ==================================================
// Standalone collection screen
// ==================================================

export async function renderCollectionScreen(
  context
) {
  const controller =
    createMediaCollection(context);

  try {
    await controller.ready;

    if (context.signal.aborted) {
      throw new DOMException(
        "Раздел закрыт.",
        "AbortError"
      );
    }

    return controller;

  } catch (error) {
    controller.destroy();

    throw error;
  }
}

export default renderCollectionScreen;
