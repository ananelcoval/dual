
// ==================================================
// DUAL. — Gallery Collections
// Version 2.0.0
// ==================================================

import {
  createElement,
  createIcon
} from "../../ui/dom.js";

import {
  SORT_OPTIONS,
  GROUP_OPTIONS,
  COLUMN_OPTIONS,
  ROW_HEIGHTS,
  normalizePresentation,
  normalizeFilters,
  getColumnValue,
  getOrderedSelection
} from "./query.js";

import {
  createMediaActions,
  createMediaActionButton
} from "./media-actions.js";

export const GALLERY_COLLECTIONS_VERSION = "2.0.0";

const PAGE_SIZE = 60;
const PREVIEW_CONCURRENCY = 3;

const ROUTE_TITLES = Object.freeze({
  all: "Все изображения",
  favorites: "Избранное",
  unfiled: "Без папки",
  search: "Результаты поиска",
  archive: "Архив"
});

const EMPTY_LABELS = Object.freeze({
  all: "В медиатеке пока нет изображений.",
  favorites: "Здесь будут избранные фотографии.",
  unfiled: "Все фотографии распределены по папкам.",
  folder: "В этой папке пока нет фотографий.",
  search: "По заданным условиям ничего не найдено.",
  archive: "В архиве пока нет изображений."
});


// ==================================================
// 01. SHARED UTILITIES
// ==================================================

function text(tag, className, value) {

  return createElement(tag, {
    className,
    text: String(value ?? "")
  });

}

function button(
  label,
  icon,
  action,
  className = "gallery-secondary-button"
) {

  return createMediaActionButton({
    label,
    icon,
    className,
    onClick: action
  });

}

function editableTarget(target) {

  return target instanceof HTMLElement &&
    (
      target.matches("input, textarea, select") ||
      target.isContentEditable
    );

}

function createSelect(options, value, onChange) {

  const select = createElement("select", {
    className: "gallery-select"
  });

  for (const option of options) {

    const node = text(
      "option",
      "",
      option.label
    );

    node.value = String(option.id);
    select.append(node);

  }

  select.value = String(value);

  select.addEventListener("change", () => {
    onChange(select.value);
  });

  return select;

}

function createField(label, control) {

  const field = createElement("label", {
    className: "gallery-field"
  });

  field.append(
    text("span", "gallery-field-label", label),
    control
  );

  return field;

}


// ==================================================
// 02. COLLECTION CONTROLLER
// ==================================================

export function createMediaCollection(
  context,
  {
    embedded = false,
    query: initialQuery = "",
    filters: initialFilters = {},
    includeDescendants = false,
    extraActions = null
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

  const archived = route === "archive";

  const folderId =
    route === "unfiled"
      ? null
      : navigation.parameters.folderId;

  let query = String(initialQuery);
  let filters = normalizeFilters(initialFilters);

  function readPreferences() {

    const appearance = settings.getSection(
      "appearance",
      profileId
    );

    const local =
      route === "folder" && folderId
        ? settings.getFolderView(folderId, profileId)
        : {
            ...appearance,
            columns: appearance.photoColumns
          };

    if (archived) {

      local.view = settings.getSection(
        "management",
        profileId
      ).archiveView;

    }

    return normalizePresentation(local);

  }

  let preferences = readPreferences();

  let checkerboard = settings.getSection(
    "appearance",
    profileId
  ).checkerboard;

  let disposed = false;
  let visible = context.isVisible();
  let loading = false;
  let savingPreferences = false;

  let collection = {
    items: [],
    ids: [],
    groups: [],
    total: 0,
    warnings: []
  };

  let displayed = PAGE_SIZE;
  let generation = 0;
  let queryController = null;

  let previewGeneration = 0;
  let previewController = new AbortController();

  let previewQueue = [];
  let runningPreviews = 0;

  let previewObserver = null;
  let resizeObserver = null;

  let presentationMenu = null;
  let quickLookState = null;
  let marquee = null;
  let suppressClick = false;

  let preferenceQueue = Promise.resolve();

  const resources = new Map();
  const pending = new Map();
  const nodes = new Map();
  const itemIndex = new Map();

  const root = createElement("section", {
    className: embedded
      ? "gallery-collection gallery-browsing"
      : "gallery-screen gallery-collection-screen gallery-browsing",
    attributes: {
      tabindex: "0",
      "aria-label": ROUTE_TITLES[route] || "Изображения"
    }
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
      !actions.isBusy()
    );

  }

  function orderedIds() {
    return collection.ids;
  }

  function selectedIds() {

    return getOrderedSelection(
      orderedIds(),
      context.getState().selection.ids
    );

  }

  function getImage(id) {
    return itemIndex.get(id) ?? null;
  }

  function reportError(error) {

    if (
      isCurrent() &&
      error?.name !== "AbortError"
    ) {
      context.reportError(error);
    }

  }


// ==================================================
// 03. SCREEN HEADER
// ==================================================

  if (!embedded) {

    const heading = createElement("header", {
      className: "gallery-screen-heading-row gallery-browsing-heading"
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
      )

    );

    if (!archived && route !== "search") {

      heading.append(

        button(
          "Добавить фото",
          "plus",
          () => context.navigate("import"),
          "gallery-signature-button"
        )

      );

    }

    root.append(heading);

  }


// ==================================================
// 04. TOOLBAR
// ==================================================

  const toolbar = createElement("div", {
    className: "gallery-browse-toolbar"
  });

  const count = text(
    "span",
    "gallery-toolbar-count",
    "Загрузка…"
  );

  count.setAttribute("aria-live", "polite");

  const presentationButton = button(

    "Представление",
    "sliders",
    () => togglePresentationMenu(),
    "gallery-icon-button gallery-presentation-button"

  );

  presentationButton.setAttribute(
    "aria-expanded",
    "false"
  );

  presentationButton.setAttribute(
    "aria-haspopup",
    "dialog"
  );

  toolbar.append(count, presentationButton);

  const status = text(
    "p",
    "gallery-browse-status",
    ""
  );

  status.hidden = true;
  status.setAttribute("role", "status");

  const surface = createElement("div", {
    className: "gallery-browse-surface"
  });

  const empty = createElement("div", {
    className: "gallery-empty-state"
  });

  empty.append(

    text(
      "h2",
      "gallery-empty-title",
      "Нет изображений"
    ),

    text(
      "p",
      "gallery-empty-description",
      EMPTY_LABELS[route] || EMPTY_LABELS.all
    )

  );

  empty.hidden = true;

  const moreButton = button(

    "Показать ещё",
    null,
    () => showMore(),
    "gallery-secondary-button gallery-browse-more"

  );

  moreButton.hidden = true;

  root.append(
    toolbar,
    status,
    surface,
    empty,
    moreButton
  );


// ==================================================
// 05. SELECTION TOOLBAR
// ==================================================

  const selectionToolbar = createElement("div", {

    className: "gallery-browse-selection",

    attributes: {
      role: "toolbar",
      "aria-label": "Действия с выделенными фотографиями"
    }

  });

  const selectionCount = text(
    "span",
    "gallery-selection-count",
    ""
  );

  const selectAllButton = button(

    "Выделить всё",
    "check",
    () => {

      if (!canInteract()) return;

      context.replaceSelection(orderedIds());
      synchronizeSelection();

    },
    "gallery-text-button"

  );

  const favoriteButton = button(

    "В избранное",
    "star",
    () => void actions.setFavorite(selectedIds()),
    "gallery-icon-button"

  );

  const copyButton = button(

    "Копировать",
    "copy",
    () => void actions.copyImages(selectedIds()),
    "gallery-primary-button"

  );

  const copyOptions = button(

    "Формат копирования",
    "chevron-down",
    event => {

      const bounds =
        event.currentTarget.getBoundingClientRect();

      actions.openCopyMenu(
        selectedIds(),
        bounds.left,
        bounds.top
      );

    },
    "gallery-icon-button"

  );

  const clearButton = button(

    "Снять выделение",
    "close",
    () => {

      context.clearSelection();
      synchronizeSelection();

    },
    "gallery-icon-button"

  );

  selectionToolbar.append(
    selectionCount,
    selectAllButton,
    favoriteButton,
    copyButton,
    copyOptions,
    clearButton
  );

  selectionToolbar.hidden = true;

  root.append(selectionToolbar);


// ==================================================
// 06. SHARED ACTIONS
// ==================================================

  const actions = createMediaActions(context, {

    root,

    getOrderedIds: orderedIds,

    getImages: () => collection.items,

    onOpen: id => openViewer(id),

    onQuickLook: id => void openQuickLook(id),

    onShowInfo: id => openViewer(id, {
      info: true
    }),

    onChanged: () => {
      void reload({ preserveLimit: true });
    },

    onBusyChange: () => {
      synchronizeSelection();
    },

    extraActions

  });

  function openViewer(id, { info = false } = {}) {

    if (!canInteract() || !getImage(id)) {
      return false;
    }

    closePresentationMenu();

    context.setActiveMedia(id);

    context.setInfoPanelOpen(info);

    // The application controller stores this
    // snapshot before opening the Viewer.

    context.setViewerCollection?.({

      ids: [...orderedIds()],

      source: route,

      folderId: folderId ?? null,

      query,

      filters: structuredClone(filters),

      presentation: structuredClone(preferences),

      includeDescendants,

      archived,

      selectedIds: selectedIds(),

      info

    });

    context.navigate("viewer", {

      mediaId: id,

      source: route,

      ...(folderId ? { folderId } : {})

    });

    return true;

  }


// ==================================================
// 07. PRESENTATION PREFERENCES
// ==================================================

  function applyPreferences() {

    root.dataset.view = preferences.view;

    root.dataset.showNames =
      String(preferences.showNames);

    root.dataset.rowSize =
      preferences.rowSize;

    root.dataset.checkerboard =
      String(checkerboard);

    surface.style.setProperty(

      "--gallery-list-row-height",

      `${ROW_HEIGHTS[preferences.rowSize]}px`

    );

    updateColumns();

  }

  function updateColumns() {

    const width = surface.clientWidth;

    const available = width > 0

      ? Math.max(
          1,
          Math.floor((width + 12) / 92)
        )

      : preferences.columns;

    surface.style.setProperty(

      "--gallery-photo-columns",

      String(
        Math.min(
          preferences.columns,
          available
        )
      )

    );

  }

  function persistPreference(key, value) {

    savingPreferences = true;

    const operation = async () => {

      if (!isCurrent()) return;

      const remember = settings.getSection(
        "general",
        profileId
      ).rememberFolderView;

      if (key === "checkerboard") {

        await settings.updateSection(

          "appearance",

          { checkerboard: value },

          { profileId }

        );

      } else if (
        archived &&
        key === "view"
      ) {

        await settings.updateSection(

          "management",

          { archiveView: value },

          { profileId }

        );

      } else if (
        route === "folder" &&
        folderId &&
        remember
      ) {

        await settings.setFolderView(

          folderId,

          { [key]: value },

          profileId

        );

      } else {

        const settingKey = key === "columns"
          ? "photoColumns"
          : key;

        await settings.updateSection(

          "appearance",

          { [settingKey]: value },

          { profileId }

        );

      }

    };

    const task = preferenceQueue
      .catch(() => {})
      .then(operation);

    preferenceQueue = task;

    void task.catch(error => {

      if (!isCurrent()) return;

      preferences = readPreferences();

      checkerboard = settings.getSection(
        "appearance",
        profileId
      ).checkerboard;

      applyPreferences();

      void reload({ preserveLimit: true });

      reportError(error);

    }).finally(() => {

      if (preferenceQueue === task) {

        savingPreferences = false;

      }

    });

    return task;

  }

  function changePreference(key, value) {

    if (!canInteract()) return;

    if (key === "checkerboard") {

      checkerboard = value === true;

    } else {

      preferences = normalizePresentation({

        ...preferences,

        [key]: value

      });

    }

    applyPreferences();

    if ([
      "sortBy",
      "sortDirection",
      "groupBy"
    ].includes(key)) {

      void reload({ preserveLimit: true });

    } else {

      renderItems();

    }

    void persistPreference(key, value);

  }


// ==================================================
// 08. PRESENTATION MENU
// ==================================================

  function closePresentationMenu({

    restoreFocus = false

  } = {}) {

    if (!presentationMenu) return;

    const previous = presentationMenu;

    presentationMenu = null;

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

    presentationButton.setAttribute(
      "aria-expanded",
      "false"
    );

    if (
      restoreFocus &&
      presentationButton.isConnected
    ) {

      presentationButton.focus({
        preventScroll: true
      });

    }

  }

  function openPresentationMenu() {

    if (!canInteract()) return;

    closePresentationMenu();
    actions.closeMenu();

    const host = root.closest(".gallery-app")
      || root;

    const panel = createElement("div", {

      className:
        "gallery-presentation-menu",

      attributes: {

        role: "dialog",

        "aria-label": "Представление изображений"

      }

    });

    panel.append(

      text(
        "h3",
        "gallery-presentation-title",
        "Представление"
      )

    );

    function addSelect(label, key, options) {

      panel.append(

        createField(

          label,

          createSelect(

            options,

            preferences[key],

            value => changePreference(key, value)

          )

        )

      );

    }

    function addCheckbox(label, checked, callback) {

      const field = createElement("label", {
        className: "gallery-checkbox"
      });

      const input = createElement("input", {
        attributes: { type: "checkbox" }
      });

      input.checked = checked;

      input.addEventListener("change", () => {
        callback(input.checked);
      });

      field.append(
        input,
        text("span", "", label)
      );

      panel.append(field);

      return input;

    }

    const views = createElement("div", {
      className: "gallery-presentation-views"
    });

    for (const [id, label, icon] of [

      ["grid", "Сетка", "gallery"],

      ["list", "Список", "list"]

    ]) {

      const control = createMediaActionButton({

        label,

        icon,

        pressed: preferences.view === id,

        className: "gallery-secondary-button",

        onClick: () => {

          changePreference("view", id);

          openPresentationMenu();

        }

      });

      views.append(control);

    }

    panel.append(views);

    addSelect(
      "Сортировка",
      "sortBy",
      SORT_OPTIONS
    );

    addSelect(
      "Порядок",
      "sortDirection",
      [

        { id: "asc", label: "По возрастанию" },

        { id: "desc", label: "По убыванию" }

      ]
    );

    addSelect(
      "Группировка",
      "groupBy",
      GROUP_OPTIONS
    );

    if (preferences.view === "grid") {

      const columns = createSelect(

        [4, 5, 6, 7, 8].map(number => ({

          id: number,

          label: String(number)

        })),

        preferences.columns,

        value => changePreference(
          "columns",
          Number(value)
        )

      );

      panel.append(
        createField("Колонки", columns)
      );

      addCheckbox(
        "Показывать названия",
        preferences.showNames,
        value => changePreference(
          "showNames",
          value
        )
      );

    } else {

      addSelect(
        "Высота строки",
        "rowSize",
        [

          { id: "compact", label: "Компактная" },

          { id: "standard", label: "Стандартная" },

          { id: "large", label: "Большая" }

        ]
      );

      panel.append(

        text(
          "h4",
          "gallery-presentation-subtitle",
          "Колонки таблицы"
        )

      );

      for (const column of COLUMN_OPTIONS) {

        const input = addCheckbox(

          column.label,

          preferences.listColumns.includes(
            column.id
          ),

          checked => {

            const columns = [
              ...preferences.listColumns
            ];

            const next = checked

              ? [...columns, column.id]

              : columns.filter(
                  id => id !== column.id
                );

            changePreference(
              "listColumns",
              next
            );

          }

        );

        input.disabled = column.required === true;

      }

    }

    addCheckbox(

      "Сетка прозрачности",

      checkerboard,

      value => changePreference(
        "checkerboard",
        value
      )

    );

    host.append(panel);

    const anchor =
      presentationButton.getBoundingClientRect();

    const bounds =
      host.getBoundingClientRect();

    const size =
      panel.getBoundingClientRect();

    panel.style.left = `${Math.max(

      6,

      Math.min(

        anchor.right - bounds.left - size.width,

        bounds.width - size.width - 6

      )

    )}px`;

    panel.style.top = `${Math.max(

      6,

      Math.min(

        anchor.bottom - bounds.top + 6,

        bounds.height - size.height - 6

      )

    )}px`;

    function outside(event) {

      if (

        !panel.contains(event.target) &&

        !presentationButton.contains(event.target)

      ) {

        closePresentationMenu();

      }

    }

    function keyboard(event) {

      if (event.key !== "Escape") return;

      event.preventDefault();
      event.stopPropagation();

      closePresentationMenu({
        restoreFocus: true
      });

    }

    presentationMenu = {
      element: panel,
      outside,
      keyboard
    };

    presentationButton.setAttribute(
      "aria-expanded",
      "true"
    );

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

  }

  function togglePresentationMenu() {

    if (presentationMenu) {

      closePresentationMenu();

    } else {

      openPresentationMenu();

    }

  }


// ==================================================
// 09. SELECTION
// ==================================================

  function synchronizeSelection() {

    if (!isCurrent()) return;

    const ids = new Set(selectedIds());

    for (const [id, node] of nodes) {

      const selected = ids.has(id);

      node.dataset.selected =
        String(selected);

      node.setAttribute(
        "aria-selected",
        String(selected)
      );

      node.querySelector(
        ".gallery-photo-main"
      )?.setAttribute(
        "aria-pressed",
        String(selected)
      );

      node.querySelector(
        ".gallery-browse-check"
      )?.setAttribute(
        "aria-pressed",
        String(selected)
      );

    }

    selectionToolbar.hidden =
      ids.size === 0;

    selectionCount.textContent =
      `Выбрано: ${ids.size}`;

    selectAllButton.disabled =
      ids.size === collection.total;

    const selected = [...ids]
      .map(getImage)
      .filter(Boolean);

    const allFavorite =
      selected.length > 0 &&
      selected.every(image => image.favorite);

    favoriteButton.hidden = archived;

    favoriteButton.setAttribute(
      "aria-pressed",
      String(allFavorite)
    );

    favoriteButton.title = allFavorite

      ? "Убрать из избранного"

      : "В избранное";

    favoriteButton.setAttribute(
      "aria-label",
      favoriteButton.title
    );

    favoriteButton.disabled =
      actions.isBusy();

    copyButton.disabled =
      actions.isBusy() ||
      !actions.canCopy([...ids]);

    copyOptions.disabled =
      copyButton.disabled;

  }

  function selectImage(id, event = {}) {

    if (!canInteract()) return;

    if (suppressClick) {

      suppressClick = false;

      return;

    }

    context.selectMedia(id, {

      orderedIds: orderedIds(),

      additive:
        event.metaKey ||
        event.ctrlKey ||
        false,

      range: event.shiftKey || false

    });

    context.setActiveMedia(id);

    synchronizeSelection();

  }

  function toggleImage(id) {

    if (!canInteract()) return;

    context.selectMedia(id, {
      orderedIds: orderedIds(),
      additive: true
    });

    context.setActiveMedia(id);

    synchronizeSelection();

  }


// ==================================================
// 10. LAZY IMAGE RESOURCES
// ==================================================

  function releasePreview(id) {

    const resource = resources.get(id);

    if (!resource) return;

    resources.delete(id);

    resource.release();

  }

  function resetPreviews() {

    previewGeneration++;

    previewObserver?.disconnect();

    previewObserver = null;

    previewController.abort();

    previewController = new AbortController();

    previewQueue = [];

    pending.clear();

    for (const id of [...resources.keys()]) {

      releasePreview(id);

    }

    for (const node of nodes.values()) {

      const target = node.querySelector(
        ".gallery-browse-preview"
      );

      target?.replaceChildren(
        createIcon("gallery", { size: 18 })
      );

    }

  }

  async function loadPreview(task) {

    const {
      image,
      target,
      expected,
      localSignal
    } = task;

    let resource = null;

    function valid() {

      return (

        isCurrent() &&

        visible &&

        expected === previewGeneration &&

        !localSignal.aborted

      );

    }

    try {

      if (!valid()) return;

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

      if (!valid()) {

        resource?.release();

        return;

      }

      if (!resource) {

        throw new Error(
          "Предпросмотр недоступен."
        );

      }

      releasePreview(image.id);

      resources.set(image.id, resource);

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

          if (valid()) {

            target.replaceChildren(

              text(
                "span",
                "gallery-browse-preview-error",
                "Нет предпросмотра"
              )

            );

          }

        },

        { once: true }

      );

      preview.src = resource.url;

      target.replaceChildren(preview);

    } catch (error) {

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
        valid() &&
        error?.name !== "AbortError"
      ) {

        target.replaceChildren(

          text(
            "span",
            "gallery-browse-preview-error",
            "Нет предпросмотра"
          )

        );

      }

    }

  }

  function drainPreviews() {

    while (

      isCurrent() &&

      visible &&

      runningPreviews < PREVIEW_CONCURRENCY &&

      previewQueue.length

    ) {

      const task = previewQueue.shift();

      if (

        task.expected !== previewGeneration ||

        task.localSignal.aborted

      ) continue;

      runningPreviews++;

      void loadPreview(task).finally(() => {

        runningPreviews--;

        if (
          pending.get(task.image.id) === task
        ) {

          pending.delete(task.image.id);

        }

        drainPreviews();

      });

    }

  }

  function queuePreview(image, target) {

    if (

      !isCurrent() ||

      !visible ||

      image.missing ||

      pending.has(image.id) ||

      resources.has(image.id)

    ) return;

    const task = {

      image,

      target,

      expected: previewGeneration,

      localSignal: previewController.signal

    };

    pending.set(image.id, task);

    previewQueue.push(task);

    drainPreviews();

  }

  function observePreview(image, target) {

    if (!visible || image.missing) return;

    if (
      typeof IntersectionObserver !== "function"
    ) {

      queuePreview(image, target);

      return;

    }

    if (!previewObserver) {

      previewObserver = new IntersectionObserver(

        entries => {

          for (const entry of entries) {

            if (!entry.isIntersecting) continue;

            const node = entry.target;

            previewObserver?.unobserve(node);

            const image = getImage(
              node.dataset.mediaId
            );

            if (image) {

              queuePreview(image, node);

            }

          }

        },

        { rootMargin: "100px" }

      );

    }

    target.dataset.mediaId = image.id;

    previewObserver.observe(target);

  }

  function observeAllPreviews() {

    for (const [id, node] of nodes) {

      const image = getImage(id);

      const preview = node.querySelector(
        ".gallery-browse-preview"
      );

      if (image && preview) {

        observePreview(image, preview);

      }

    }

  }


// ==================================================
// 11. IMAGE PRESENTATION
// ==================================================

  function createPreview(image) {

    const preview = createElement("span", {

      className: "gallery-browse-preview",

      dataset: {
        mediaId: image.id
      }

    });

    preview.append(
      createIcon("gallery", { size: 18 })
    );

    if (image.missing) {

      preview.dataset.missing = "true";

    }

    return preview;

  }

  function createCheck(image) {

    return button(

      "Выделить фотографию",

      "check",

      event => {

        event.stopPropagation();

        toggleImage(image.id);

      },

      "gallery-browse-check"

    );

  }

  function bindItem(node, image) {

    node.dataset.mediaId = image.id;

    node.dataset.selected = "false";

    node.setAttribute("aria-selected", "false");

    node.addEventListener(

      "contextmenu",

      event => {

        event.preventDefault();

        event.stopPropagation();

        closePresentationMenu();

        actions.openContextMenu({

          mediaId: image.id,

          x: event.clientX,

          y: event.clientY

        });

      }

    );

    nodes.set(image.id, node);

  }

  function createGridItem(image) {

    const node = createElement("article", {

      className: "gallery-browse-item",

      attributes: {
        role: "option"
      }

    });

    const main = createElement("button", {

      className: "gallery-photo-main gallery-browse-image-button",

      attributes: {

        type: "button",

        title: image.name,

        "aria-label": image.name

      }

    });

    main.append(createPreview(image));

    if (preferences.showNames) {

      main.append(

        text(

          "span",

          "gallery-browse-image-name",

          image.name

        )

      );

    }

    main.addEventListener(
      "click",
      event => selectImage(image.id, event)
    );

    main.addEventListener(
      "dblclick",
      () => openViewer(image.id)
    );

    main.addEventListener(
      "keydown",
      event => {

        if (event.key !== "Enter") return;

        event.preventDefault();

        openViewer(image.id);

      }
    );

    node.append(
      main,
      createCheck(image)
    );

    if (image.favorite) {

      const favorite = createElement("span", {

        className: "gallery-browse-favorite-mark",

        attributes: {
          title: "В избранном"
        }

      });

      favorite.append(
        createIcon("star", { size: 12 })
      );

      node.append(favorite);

    }

    bindItem(node, image);

    return node;

  }


// ==================================================
// 12. LIST PRESENTATION
// ==================================================

  function createListRow(image) {

    const row = createElement("tr", {

      className: "gallery-browse-row",

      attributes: {
        tabindex: "0"
      }

    });

    for (const id of preferences.listColumns) {

      const cell = createElement("td", {

        className: `gallery-list-cell gallery-list-cell-${id}`

      });

      if (id === "thumbnail") {

        cell.append(

          createPreview(image),

          createCheck(image)

        );

      } else {

        const value = getColumnValue(image, id);

        cell.textContent = value;

        cell.title = value;

      }

      row.append(cell);

    }

    row.addEventListener(
      "click",
      event => selectImage(image.id, event)
    );

    row.addEventListener(
      "dblclick",
      () => openViewer(image.id)
    );

    row.addEventListener(
      "keydown",
      event => {

        if (event.key !== "Enter") return;

        event.preventDefault();

        openViewer(image.id);

      }
    );

    bindItem(row, image);

    return row;

  }

  function resizeColumn(event, columnId) {

    if (
      !canInteract() ||
      event.button !== 0
    ) return;

    event.preventDefault();

    event.stopPropagation();

    const handle = event.currentTarget;

    const startX = event.clientX;

    const original =
      preferences.columnWidths[columnId];

    const minimum =
      columnId === "thumbnail" ? 44 : 65;

    let width = original;

    handle.setPointerCapture(event.pointerId);

    function update(nextWidth) {

      width = Math.max(

        minimum,

        Math.min(700, Math.round(nextWidth))

      );

      for (const col of surface.querySelectorAll(

        "col[data-column-id]"

      )) {

        if (
          col.dataset.columnId === columnId
        ) {

          col.style.width = `${width}px`;

        }

      }

    }

    function move(next) {

      update(
        original + next.clientX - startX
      );

    }

    function finish(next) {

      handle.removeEventListener(
        "pointermove",
        move
      );

      handle.removeEventListener(
        "pointerup",
        finish
      );

      handle.removeEventListener(
        "pointercancel",
        finish
      );

      handle.removeEventListener(
        "lostpointercapture",
        finish
      );

      if (handle.hasPointerCapture(event.pointerId)) {

        handle.releasePointerCapture(
          event.pointerId
        );

      }

      if (next.type !== "pointerup") {

        update(original);

        return;

      }

      preferences = normalizePresentation({

        ...preferences,

        columnWidths: {

          ...preferences.columnWidths,

          [columnId]: width

        }

      });

      void persistPreference(

        "columnWidths",

        preferences.columnWidths

      );

    }

    handle.addEventListener(
      "pointermove",
      move
    );

    handle.addEventListener(
      "pointerup",
      finish
    );

    handle.addEventListener(
      "pointercancel",
      finish
    );

    handle.addEventListener(
      "lostpointercapture",
      finish
    );

  }

  function reorderColumn(sourceId, targetId) {

    if (
      !canInteract() ||
      sourceId === targetId
    ) return;

    const columns = [
      ...preferences.listColumns
    ];

    const from = columns.indexOf(sourceId);
    const to = columns.indexOf(targetId);

    if (from < 0 || to < 0) return;

    columns.splice(from, 1);

    columns.splice(to, 0, sourceId);

    changePreference(
      "listColumns",
      columns
    );

  }

  function createTable(images) {

    const wrapper = createElement("div", {
      className: "gallery-list-scroll"
    });

    const table = createElement("table", {

      className: "gallery-browse-table",

      attributes: {
        "aria-label": "Список изображений"
      }

    });

    const colgroup =
      document.createElement("colgroup");

    const thead =
      document.createElement("thead");

    const headerRow =
      document.createElement("tr");

    for (const id of preferences.listColumns) {

      const definition = COLUMN_OPTIONS.find(
        column => column.id === id
      );

      if (!definition) continue;

      const col = document.createElement("col");

      col.dataset.columnId = id;

      col.style.width =
        `${preferences.columnWidths[id]}px`;

      colgroup.append(col);

      const th = createElement("th", {

        className: "gallery-list-header",

        attributes: {
          scope: "col"
        }

      });

      const sortable = SORT_OPTIONS.some(
        option => option.id === id
      );

      if (sortable) {

        const sort = button(

          definition.label,

          preferences.sortBy === id

            ? preferences.sortDirection === "asc"
              ? "chevron-up"
              : "chevron-down"

            : null,

          () => {

            if (preferences.sortBy === id) {

              changePreference(

                "sortDirection",

                preferences.sortDirection === "asc"

                  ? "desc"

                  : "asc"

              );

            } else {

              changePreference("sortBy", id);

            }

          },

          "gallery-list-sort-button"

        );

        th.append(sort);

        th.setAttribute(

          "aria-sort",

          preferences.sortBy !== id

            ? "none"

            : preferences.sortDirection === "asc"

              ? "ascending"

              : "descending"

        );

      } else {

        th.append(
          text("span", "", definition.label)
        );

      }

      const resize = createElement("span", {

        className: "gallery-list-column-resize",

        attributes: {

          role: "separator",

          "aria-orientation": "vertical",

          "aria-label":
            `Ширина колонки ${definition.label}`,

          tabindex: "0"

        }

      });

      resize.addEventListener(
        "pointerdown",
        event => resizeColumn(event, id)
      );

      resize.addEventListener(

        "keydown",

        event => {

          if (![

            "ArrowLeft",
            "ArrowRight"

          ].includes(event.key)) return;

          event.preventDefault();
          event.stopPropagation();

          const next = normalizePresentation({

            ...preferences,

            columnWidths: {

              ...preferences.columnWidths,

              [id]:

                preferences.columnWidths[id] +

                (event.key === "ArrowRight"
                  ? 10
                  : -10)

            }

          });

          changePreference(
            "columnWidths",
            next.columnWidths
          );

        }

      );

      th.append(resize);

      th.draggable = true;

      th.addEventListener(

        "dragstart",

        event => {

          event.dataTransfer.setData(

            "application/x-dual-gallery-column",

            id

          );

          event.dataTransfer.effectAllowed = "move";

        }

      );

      th.addEventListener(

        "dragover",

        event => {

          if (

            event.dataTransfer.types.includes(
              "application/x-dual-gallery-column"
            )

          ) {

            event.preventDefault();

            event.dataTransfer.dropEffect = "move";

          }

        }

      );

      th.addEventListener(

        "drop",

        event => {

          const source = event.dataTransfer.getData(
            "application/x-dual-gallery-column"
          );

          if (!source) return;

          event.preventDefault();

          reorderColumn(source, id);

        }

      );

      headerRow.append(th);

    }

    thead.append(headerRow);

    const tbody =
      document.createElement("tbody");

    for (const image of images) {

      tbody.append(createListRow(image));

    }

    table.append(
      colgroup,
      thead,
      tbody
    );

    wrapper.append(table);

    return wrapper;

  }


// ==================================================
// 13. GROUPED COLLECTION RENDER
// ==================================================

  function updateSummary() {

    count.textContent = loading

      ? "Загрузка…"

      : `Изображений: ${collection.total}`;

    empty.hidden =

      loading ||

      collection.total > 0;

    moreButton.hidden =

      displayed >= collection.total;

    moreButton.disabled = loading;

    surface.setAttribute(
      "aria-busy",
      String(loading)
    );

    synchronizeSelection();

  }

  function renderItems() {

    if (!isCurrent()) return;

    resetPreviews();

    nodes.clear();

    const fragment =
      document.createDocumentFragment();

    let remaining = displayed;

    for (const group of collection.groups) {

      if (remaining <= 0) break;

      const images = group.items.slice(
        0,
        remaining
      );

      remaining -= images.length;

      if (!images.length) continue;

      const section = createElement("section", {
        className: "gallery-browse-group"
      });

      if (group.label) {

        const heading = createElement("header", {
          className: "gallery-browse-group-heading"
        });

        heading.append(

          text(
            "h3",
            "gallery-browse-group-title",
            group.label
          ),

          text(
            "span",
            "gallery-toolbar-count",
            group.count
          )

        );

        section.append(heading);

      }

      if (preferences.view === "list") {

        section.append(createTable(images));

      } else {

        const grid = createElement("div", {

          className: "gallery-browse-grid",

          attributes: {

            role: "listbox",

            "aria-multiselectable": "true",

            "aria-label": group.label || "Фотографии"

          }

        });

        for (const image of images) {

          grid.append(createGridItem(image));

        }

        section.append(grid);

      }

      fragment.append(section);

    }

    surface.replaceChildren(fragment);

    applyPreferences();

    updateSummary();

    observeAllPreviews();

  }

  function showMore() {

    if (!canInteract() || loading) return;

    displayed = Math.min(

      collection.total,

      displayed + PAGE_SIZE

    );

    renderItems();

  }


// ==================================================
// 14. FULL COLLECTION QUERY
// ==================================================

  function setStatus(message = "") {

    status.textContent = message;

    status.hidden = !message;

  }

  async function reload({

    preserveLimit = true

  } = {}) {

    if (!isCurrent()) return null;

    cancelMarquee();

    const expected = ++generation;

    queryController?.abort();

    const controller = new AbortController();

    queryController = controller;

    loading = true;

    setStatus();

    updateSummary();

    try {

      const result = await media.queryCollection({

        profileId,

        ...(folderId !== undefined
          ? { folderId }
          : {}),

        includeDescendants,

        archived,

        favoritesOnly: route === "favorites",

        query,

        filters,

        presentation: preferences,

        signal: controller.signal

      });

      if (

        !isCurrent() ||

        controller.signal.aborted ||

        expected !== generation

      ) return null;

      collection = result;

      itemIndex.clear();

      for (const image of result.items) {

        itemIndex.set(image.id, image);

      }

      if (!preserveLimit) {

        displayed = PAGE_SIZE;

      }

      const selection =
        context.getState().selection.ids;

      const retained =
        getOrderedSelection(
          result.ids,
          selection
        );

      if (

        visible &&

        retained.length !== selection.length

      ) {

        context.replaceSelection(retained);

      }

      if (!result.searchComplete) {

        setStatus(

          "Часть публичных ссылок недоступна для поиска."

        );

      }

      renderItems();

      return result;

    } catch (error) {

      if (

        isCurrent() &&

        expected === generation &&

        error?.name !== "AbortError"

      ) {

        setStatus(

          error?.message ||

          "Не удалось загрузить коллекцию."

        );

        reportError(error);

      }

      return null;

    } finally {

      if (expected === generation) {

        loading = false;

        if (isCurrent()) updateSummary();

      }

    }

  }

  function setQuery(nextQuery, nextFilters = filters) {

    query = String(nextQuery ?? "");

    filters = normalizeFilters(nextFilters);

    return reload({
      preserveLimit: false
    });

  }


// ==================================================
// 15. RECTANGLE SELECTION
// ==================================================

  function cancelMarquee({

    restore = false

  } = {}) {

    if (!marquee) return;

    const state = marquee;

    marquee = null;

    state.element.remove();

    surface.classList.remove(
      "is-marquee-selecting"
    );

    if (

      surface.hasPointerCapture?.(
        state.pointerId
      )

    ) {

      surface.releasePointerCapture(
        state.pointerId
      );

    }

    if (restore && state.moved) {

      context.replaceSelection(state.previous);

    }

  }

  function startMarquee(event) {

    if (

      !canInteract() ||

      event.button !== 0 ||

      event.pointerType === "touch" ||

      actions.hasOpenDialog() ||

      presentationMenu ||

      event.target.closest(

        ".gallery-browse-item, " +

        ".gallery-browse-row, " +

        "button, input, select, a, th"

      )

    ) return;

    const frame = createElement("div", {

      className: "gallery-selection-marquee",

      attributes: {
        "aria-hidden": "true"
      }

    });

    frame.hidden = true;

    root.append(frame);

    marquee = {

      pointerId: event.pointerId,

      x: event.clientX,

      y: event.clientY,

      previous: selectedIds(),

      additive: event.metaKey || event.ctrlKey,

      moved: false,

      element: frame

    };

    suppressClick = false;

    surface.setPointerCapture(
      event.pointerId
    );

    root.focus({ preventScroll: true });

  }

  function moveMarquee(event) {

    const state = marquee;

    if (
      !state ||
      state.pointerId !== event.pointerId
    ) return;

    const distance = Math.hypot(

      event.clientX - state.x,

      event.clientY - state.y

    );

    if (!state.moved && distance < 5) return;

    state.moved = true;

    state.element.hidden = false;

    surface.classList.add(
      "is-marquee-selecting"
    );

    event.preventDefault();

    const left = Math.min(
      state.x,
      event.clientX
    );

    const right = Math.max(
      state.x,
      event.clientX
    );

    const top = Math.min(
      state.y,
      event.clientY
    );

    const bottom = Math.max(
      state.y,
      event.clientY
    );

    const bounds = root.getBoundingClientRect();

    Object.assign(state.element.style, {

      left: `${left - bounds.left}px`,

      top: `${top - bounds.top}px`,

      width: `${right - left}px`,

      height: `${bottom - top}px`

    });

    const hits = [];

    for (const [id, node] of nodes) {

      const rect = node.getBoundingClientRect();

      if (

        rect.right > left &&

        rect.left < right &&

        rect.bottom > top &&

        rect.top < bottom

      ) {

        hits.push(id);

      }

    }

    const selection = state.additive

      ? [...new Set([
          ...state.previous,
          ...hits
        ])]

      : hits;

    context.replaceSelection(

      getOrderedSelection(
        orderedIds(),
        selection
      )

    );

    synchronizeSelection();

  }

  function finishMarquee(event) {

    if (

      !marquee ||

      marquee.pointerId !== event.pointerId

    ) return;

    const moved = marquee.moved;

    const additive = marquee.additive;

    const cancelled =
      event.type !== "pointerup";

    cancelMarquee({
      restore: cancelled
    });

    if (cancelled) return;

    if (!moved && !additive) {

      context.clearSelection();

    }

    if (moved) {

      suppressClick = true;

      setTimeout(() => {

        suppressClick = false;

      }, 0);

    }

    synchronizeSelection();

  }

  surface.addEventListener(
    "pointerdown",
    startMarquee
  );

  surface.addEventListener(
    "pointermove",
    moveMarquee
  );

  surface.addEventListener(
    "pointerup",
    finishMarquee
  );

  surface.addEventListener(
    "pointercancel",
    finishMarquee
  );

  surface.addEventListener(
    "lostpointercapture",
    finishMarquee
  );


// ==================================================
// 16. QUICK LOOK
// ==================================================

  function closeQuickLook({

    restoreFocus = true

  } = {}) {

    if (!quickLookState) return;

    const state = quickLookState;

    quickLookState = null;

    state.controller.abort();

    state.resource?.release();

    if (state.dialog.open) {

      state.dialog.close();

    }

    state.dialog.remove();

    if (

      restoreFocus &&

      state.focus instanceof HTMLElement &&

      state.focus.isConnected

    ) {

      state.focus.focus({
        preventScroll: true
      });

    }

  }

  async function loadQuickLook(id) {

    const state = quickLookState;

    const image = getImage(id);

    if (!state || !image) return;

    state.controller.abort();

    state.resource?.release();

    state.resource = null;

    state.controller = new AbortController();

    state.id = id;

    const request = state.controller;

    state.title.textContent = image.name;

    state.preview.replaceChildren(

      text(
        "span",
        "gallery-browse-status",
        "Загрузка…"
      )

    );

    const position = orderedIds().indexOf(id);

    state.previous.disabled = position <= 0;

    state.next.disabled =

      position >= orderedIds().length - 1;

    try {

      const resource = await media.acquireImage(

        id,

        {

          profileId,

          variant: "preview",

          preferLocal: true,

          allowRemote: true,

          signal: request.signal

        }

      );

      if (

        quickLookState !== state ||

        state.controller !== request ||

        request.signal.aborted ||

        !isCurrent()

      ) {

        resource?.release();

        return;

      }

      if (!resource) {

        throw new Error(
          "Изображение недоступно."
        );

      }

      state.resource = resource;

      const preview = createElement("img", {

        attributes: {

          alt: image.name,

          draggable: "false"

        }

      });

      preview.addEventListener(

        "error",

        () => {

          if (
            quickLookState !== state ||
            state.controller !== request
          ) return;

          resource.release();

          state.resource = null;

          state.preview.replaceChildren(

            text(

              "p",

              "gallery-browse-status",

              "Изображение недоступно."

            )

          );

        },

        { once: true }

      );

      preview.src = resource.url;

      state.preview.replaceChildren(preview);

    } catch (error) {

      if (

        quickLookState === state &&

        state.controller === request &&

        !request.signal.aborted

      ) {

        state.preview.replaceChildren(

          text(

            "p",

            "gallery-browse-status",

            error?.message ||

            "Изображение недоступно."

          )

        );

      }

    }

  }

  function moveQuickLook(step) {

    if (!quickLookState) return;

    const index = orderedIds().indexOf(
      quickLookState.id
    );

    const id = orderedIds()[index + step];

    if (id) {

      void loadQuickLook(id);

    }

  }

  async function openQuickLook(id) {

    if (
      !canInteract() ||
      !getImage(id)
    ) return;

    closeQuickLook();

    const dialog = createElement("dialog", {

      className: "gallery-quick-look",

      attributes: {
        "aria-label": "Быстрый просмотр"
      }

    });

    const title = text(
      "h2",
      "gallery-quick-look-title",
      getImage(id).name
    );

    const header = createElement("header", {
      className: "gallery-quick-look-header"
    });

    header.append(

      title,

      button(

        "Закрыть",

        "close",

        () => closeQuickLook(),

        "gallery-icon-button"

      )

    );

    const preview = createElement("div", {
      className: "gallery-quick-look-preview"
    });

    const footer = createElement("footer", {
      className: "gallery-quick-look-footer"
    });

    const previous = button(

      "Предыдущее",

      "chevron-left",

      () => moveQuickLook(-1),

      "gallery-icon-button"

    );

    const next = button(

      "Следующее",

      "chevron-right",

      () => moveQuickLook(1),

      "gallery-icon-button"

    );

    footer.append(

      previous,

      button(

        "Открыть",

        "gallery",

        () => {

          const current = quickLookState?.id;

          closeQuickLook();

          if (current) openViewer(current);

        }

      ),

      next

    );

    dialog.append(
      header,
      preview,
      footer
    );

    quickLookState = {

      dialog,

      title,

      preview,

      previous,

      next,

      id,

      focus: document.activeElement,

      controller: new AbortController(),

      resource: null

    };

    const host = root.closest(".gallery-app")
      || root;

    host.append(dialog);

    dialog.addEventListener(

      "cancel",

      event => {

        event.preventDefault();

        closeQuickLook();

      }

    );

    dialog.addEventListener(

      "keydown",

      event => {

        event.stopPropagation();

        if (

          event.key === "Escape" ||

          event.code === "Space"

        ) {

          event.preventDefault();

          closeQuickLook();

        } else if (
          event.key === "ArrowLeft"
        ) {

          event.preventDefault();

          moveQuickLook(-1);

        } else if (
          event.key === "ArrowRight"
        ) {

          event.preventDefault();

          moveQuickLook(1);

        }

      }

    );

    try {

      dialog.showModal();

      await loadQuickLook(id);

    } catch (error) {

      closeQuickLook();

      reportError(error);

    }

  }


// ==================================================
// 17. KEYBOARD SHORTCUTS
// ==================================================

  function handleKeyboard(event) {

    if (

      !canInteract() ||

      event.defaultPrevented ||

      editableTarget(event.target) ||

      quickLookState

    ) return;

    if (
      event.key === "Escape" &&
      marquee
    ) {

      event.preventDefault();

      cancelMarquee({
        restore: true
      });

      return;

    }

    if (actions.handleKeyboard(event)) {

      synchronizeSelection();

      return;

    }

    if (

      ![

        "ArrowLeft",

        "ArrowRight",

        "ArrowUp",

        "ArrowDown"

      ].includes(event.key)

    ) return;

    const target = event.target.closest?.(
      "[data-media-id]"
    );

    const activeId =

      target?.dataset.mediaId ||

      context.getState().activeMediaId ||

      selectedIds().at(-1);

    if (!activeId) return;

    const ids = orderedIds();

    const index = ids.indexOf(activeId);

    if (index < 0) return;

    const gridColumns = Number(

      surface.style.getPropertyValue(
        "--gallery-photo-columns"
      )

    ) || preferences.columns;

    const verticalStep =

      preferences.view === "list"

        ? 1

        : gridColumns;

    const steps = {

      ArrowLeft: -1,

      ArrowRight: 1,

      ArrowUp: -verticalStep,

      ArrowDown: verticalStep

    };

    const nextIndex = Math.max(

      0,

      Math.min(

        ids.length - 1,

        index + steps[event.key]

      )

    );

    const id = ids[nextIndex];

    if (!id) return;

    event.preventDefault();

    event.stopPropagation();

    if (nextIndex >= displayed) {

      displayed = Math.min(

        ids.length,

        Math.ceil(

          (nextIndex + 1) / PAGE_SIZE

        ) * PAGE_SIZE

      );

      renderItems();

    }

    selectImage(id, event);

    const node = nodes.get(id);

    const focus = node?.querySelector(
      ".gallery-photo-main"
    ) || node;

    focus?.focus({
      preventScroll: true
    });

    node?.scrollIntoView({
      block: "nearest",
      inline: "nearest"
    });

  }

  root.addEventListener(
    "keydown",
    handleKeyboard
  );


// ==================================================
// 18. VISIBILITY AND CLEANUP
// ==================================================

  function onVisibilityChange(value) {

    visible = value === true;

    actions.onVisibilityChange(visible);

    if (!visible) {

      closePresentationMenu();

      closeQuickLook({
        restoreFocus: false
      });

      cancelMarquee();

      resetPreviews();

      return;

    }

    observeAllPreviews();

    updateColumns();

    synchronizeSelection();

  }

  const unsubscribe = context.subscribeState(

    event => {

      if (
        event.reason === "selection-changed"
      ) {

        synchronizeSelection();

      }

    }

  );

  function destroy() {

    if (disposed) return;

    disposed = true;

    generation++;

    queryController?.abort();

    closePresentationMenu();

    closeQuickLook({
      restoreFocus: false
    });

    cancelMarquee();

    resetPreviews();

    previewController.abort();

    resizeObserver?.disconnect();

    actions.destroy();

    unsubscribe?.();

    signal.removeEventListener(
      "abort",
      destroy
    );

    root.removeEventListener(
      "keydown",
      handleKeyboard
    );

    nodes.clear();

    itemIndex.clear();

    collection = {
      items: [],
      ids: [],
      groups: [],
      total: 0
    };

  }

  signal.addEventListener(

    "abort",

    destroy,

    { once: true }

  );

  if (
    typeof ResizeObserver === "function"
  ) {

    resizeObserver =
      new ResizeObserver(updateColumns);

    resizeObserver.observe(surface);

  }

  applyPreferences();

  const ready = reload({
    preserveLimit: false
  });


// ==================================================
// 19. PUBLIC INTERFACE
// ==================================================

  return Object.freeze({

    element: root,

    ready,

    reload,

    setQuery,

    destroy,

    onVisibilityChange,

    openPresentationMenu,

    closePresentationMenu,

    getCollection: () => collection,

    getOrderedIds: () => [
      ...orderedIds()
    ],

    getPreferences: () =>
      structuredClone(preferences),

    getDiagnostics: () => ({

      version:
        GALLERY_COLLECTIONS_VERSION,

      route,

      profileId,

      folderId: folderId ?? null,

      total: collection.total,

      metadataLoaded:
        collection.items.length,

      rendered: nodes.size,

      selected:
        selectedIds().length,

      groups:
        collection.groups.length,

      resources:
        resources.size,

      pendingPreviews:
        pending.size,

      runningPreviews,

      loading,

      savingPreferences,

      view: preferences.view,

      columns: preferences.columns,

      sortBy: preferences.sortBy,

      sortDirection:
        preferences.sortDirection,

      groupBy: preferences.groupBy,

      listColumns: [
        ...preferences.listColumns
      ],

      presentationMenuOpen:
        Boolean(presentationMenu),

      quickLookOpen:
        Boolean(quickLookState),

      marqueeActive:
        Boolean(marquee),

      actions:
        actions.getDiagnostics(),

      disposed

    })

  });

}


// ==================================================
// 20. STANDALONE COLLECTION SCREEN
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
