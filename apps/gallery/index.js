// ==================================================
// DUAL. — Gallery Application
// Version 1.5.0
// ==================================================

import galleryData from "./data.js";
import {

  createFolderCard,

  openFolderEditor

} from "./folders.js";
import gallerySettings, {
  GALLERY_POLICIES
} from "./settings.js";
import { createGalleryMedia } from "./media.js";

import renderImportScreen from "./import.js";

import renderDraftListScreen from "./draft-list.js";

import renderUploadingScreen from "./uploading.js";

import renderCollectionScreen, {

  createMediaCollection

} from "./collections.js";

import renderViewerScreen from "./viewer.js";

import renderSearchScreen from "./search.js";

import {
  getActiveProfileId,
  isValidProfile
} from "../../core/profiles.js";

import {
  createElement,
  createIcon,
  createCleanupGroup
} from "../../ui/dom.js";


// ==================================================
// Configuration
// ==================================================

export const GALLERY_VERSION = "1.5.0";

export const GALLERY_APP_ID = "gallery";

export const GALLERY_ROUTES = Object.freeze({

  HOME: "home",

  ALL: "all",

  FAVORITES: "favorites",

  UNFILED: "unfiled",

  FOLDER: "folder",

  VIEWER: "viewer",

  IMPORT: "import",

  UPLOADING: "uploading",

  DRAFTS: "drafts",

  SEARCH: "search",

  ARCHIVE: "archive",

  STORAGE: "storage",

  SETTINGS: "settings"

});

const ROUTE_DEFINITIONS = Object.freeze({

  home: {
    title: "Gallery",
    heading: "Gallery"
  },

  all: {
    title: "Gallery",
    heading: "Все изображения"
  },

  favorites: {
    title: "Gallery",
    heading: "Избранное"
  },

  unfiled: {
    title: "Gallery",
    heading: "Без папки"
  },

  folder: {
    title: "Gallery",
    heading: "Папка"
  },

  viewer: {
    title: "Gallery",
    heading: "Просмотр изображения"
  },

  import: {
    title: "Import",
    heading: "Импорт"
  },

  uploading: {
    title: "Uploading",
    heading: "Очередь загрузки"
  },

  drafts: {
    title: "Import",
    heading: "Черновики импорта"
  },

  search: {
    title: "Search",
    heading: "Поиск"
  },

  archive: {
    title: "Archive",
    heading: "Архив"
  },

  storage: {
    title: "Storage",
    heading: "Хранилища"
  },

  settings: {
    title: "Settings",
    heading: "Настройки"
  }

});

const ROUTE_PARAMETERS = Object.freeze({

  home: ["source"],

  all: ["source"],

  favorites: ["source"],

  unfiled: ["source"],

  folder: ["folderId", "source"],

  viewer: ["mediaId", "folderId", "source"],

  import: ["folderId", "draftId", "source"],

  uploading: ["batchId", "source"],

  drafts: ["source"],

  search: ["query", "folderId", "source"],

  archive: ["folderId", "source"],

  storage: ["storageId", "section", "source"],

  settings: ["section", "source"]

});

const COLLECTION_ROUTES = Object.freeze([

  "all",

  "favorites",

  "unfiled",

  "folder",

  "search",

  "archive"

]);

const RESTORABLE_ROUTES = Object.freeze([

  "home",

  "all",

  "favorites",

  "unfiled",

  "folder",

  "archive"

]);

const NAVIGATION_SECTIONS = Object.freeze([

  {

    id: "library",

    title: "Медиатека",

    items: [

      ["home", "Главная", "home"],

      ["all", "Все изображения", "gallery"],

      ["favorites", "Избранное", "star"],

      ["unfiled", "Без папки", "folder-open"]

    ]

  },

  {

    id: "management",

    title: "Управление",

    items: [

      ["uploading", "Очередь загрузки", "upload"],

      ["drafts", "Черновики импорта", "file"],

      ["archive", "Архив", "archive"],

      ["storage", "Хранилища", "database"]

    ]

  }

]);


// ==================================================
// Errors
// ==================================================

export class GalleryError extends Error {

  constructor(

    message,

    code = "GALLERY_ERROR"

  ) {

    super(message);

    this.name = "GalleryError";

    this.code = code;

  }

}

function fail(message, code) {

  throw new GalleryError(message, code);

}


// ==================================================
// Utilities
// ==================================================

function clone(value) {

  return structuredClone(value);

}

function validateProfile(profileId) {

  if (

    !["ananel", "milena"].includes(profileId) ||

    !isValidProfile(profileId)

  ) {

    fail(

      "Пространство Gallery недоступно.",

      "INVALID_PROFILE"

    );

  }

  return profileId;

}

function validateIdentifier(value) {

  return (

    typeof value === "string" &&

    /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,159}$/
      .test(value)

  );

}

function checkAbort(signal) {

  if (signal?.aborted) {

    throw new DOMException(

      "Операция отменена.",

      "AbortError"

    );

  }

}

function isRecord(value) {

  return Boolean(

    value &&

    typeof value === "object" &&

    !Array.isArray(value)

  );

}

function sameNavigation(a, b) {

  if (!a || !b) return false;

  if (a.route !== b.route) return false;

  const aKeys = Object.keys(a.parameters);

  const bKeys = Object.keys(b.parameters);

  return (

    aKeys.length === bKeys.length &&

    aKeys.every(key =>

      a.parameters[key] === b.parameters[key]

    )

  );

}

function createRouteKey(navigation) {

  return JSON.stringify([

    navigation.route,

    Object.entries(navigation.parameters)

      .filter(([key]) => key !== "source")

      .sort(([a], [b]) => a.localeCompare(b))

  ]);

}

function text(tag, className, value) {

  return createElement(tag, {

    className,

    text: value

  });

}

function makeButton({

  label,

  icon = null,

  className = "",

  title = null,

  onClick = null,

  disabled = false

}) {

  const control = createElement("button", {

    className,

    attributes: {

      type: "button",

      title: title ?? label,

      "aria-label": label

    }

  });

  if (icon) {

    control.append(

      createIcon(icon, { size: 18 })

    );

  }

  if (label) {

    control.append(

      text(

        "span",

        "gallery-button-label",

        label

      )

    );

  }

  control.disabled = disabled;

  if (typeof onClick === "function") {

    control.addEventListener(

      "click",

      onClick

    );

  }

  return control;

}


// ==================================================
// Navigation normalization
// ==================================================

export function normalizeGalleryNavigation(value) {

  if (value == null) {

    return {

      route: "home",

      parameters: {}

    };

  }

  if (

    !isRecord(value) ||

    !Object.hasOwn(

      ROUTE_DEFINITIONS,

      value.route

    )

  ) {

    fail(

      "Неизвестный раздел Gallery.",

      "INVALID_ROUTE"

    );

  }

  const route = value.route;

  const input = value.parameters ?? {};

  if (!isRecord(input)) {

    fail(

      "Некорректные параметры навигации.",

      "INVALID_ROUTE_PARAMETERS"

    );

  }

  const parameters = {};

  for (const key of Object.keys(input)) {

    if (!ROUTE_PARAMETERS[route].includes(key)) {

      fail(

        `Параметр ${key} недоступен для раздела ${route}.`,

        "UNSUPPORTED_ROUTE_PARAMETER"

      );

    }

    const parameter = input[key];

    if (parameter == null) continue;

    if (key.endsWith("Id")) {

      if (!validateIdentifier(parameter)) {

        fail(

          "Некорректный идентификатор объекта.",

          "INVALID_ROUTE_IDENTIFIER"

        );

      }

      parameters[key] = parameter;

    } else {

      if (

        typeof parameter !== "string" ||

        parameter.length > 2000

      ) {

        fail(

          "Некорректный параметр навигации.",

          "INVALID_ROUTE_PARAMETER"

        );

      }

      parameters[key] = parameter;

    }

  }

  if (

    route === "folder" &&

    !parameters.folderId

  ) {

    fail(

      "Не указана папка.",

      "FOLDER_REQUIRED"

    );

  }

  if (

    route === "viewer" &&

    !parameters.mediaId

  ) {

    fail(

      "Не указано изображение.",

      "MEDIA_REQUIRED"

    );

  }

  return {

    route,

    parameters

  };

}


// ==================================================
// Selection controller
// ==================================================

export function createGallerySelection() {

  const selected = new Set();

  let anchor = null;

  let active = null;

  function getState() {

    return {

      ids: [...selected],

      count: selected.size,

      anchor,

      active

    };

  }

  function has(id) {

    return selected.has(id);

  }

  function clear() {

    selected.clear();

    anchor = null;

    active = null;

    return getState();

  }

  function replace(ids) {

    selected.clear();

    for (const id of ids) {

      if (validateIdentifier(id)) {

        selected.add(id);

      }

    }

    anchor = selected.size

      ? [...selected][0]

      : null;

    active = selected.size

      ? [...selected].at(-1)

      : null;

    return getState();

  }

  function toggle(id) {

    if (!validateIdentifier(id)) {

      return getState();

    }

    if (selected.has(id)) {

      selected.delete(id);

    } else {

      selected.add(id);

    }

    anchor = id;

    active = id;

    return getState();

  }

  function selectRange(

    id,

    orderedIds,

    {

      additive = false

    } = {}

  ) {

    const ids = [...new Set(orderedIds)];

    const end = ids.indexOf(id);

    if (end < 0) {

      return getState();

    }

    const start = ids.indexOf(anchor);

    if (start < 0) {

      return replace([id]);

    }

    if (!additive) {

      selected.clear();

    }

    const from = Math.min(start, end);

    const to = Math.max(start, end);

    for (let index = from; index <= to; index++) {

      selected.add(ids[index]);

    }

    active = id;

    return getState();

  }

  function select(

    id,

    {

      orderedIds = [],

      additive = false,

      range = false

    } = {}

  ) {

    if (range) {

      return selectRange(

        id,

        orderedIds,

        { additive }

      );

    }

    return additive

      ? toggle(id)

      : replace([id]);

  }

  function retain(ids) {

    const available = new Set(ids);

    for (const id of selected) {

      if (!available.has(id)) {

        selected.delete(id);

      }

    }

    if (!available.has(anchor)) {

      anchor = null;

    }

    if (!available.has(active)) {

      active = null;

    }

    return getState();

  }

  function restore(snapshot) {

    if (

      !snapshot ||

      !Array.isArray(snapshot.ids)

    ) {

      return clear();

    }

    replace(snapshot.ids);

    anchor =

      validateIdentifier(snapshot.anchor)

        ? snapshot.anchor

        : anchor;

    active =

      validateIdentifier(snapshot.active)

        ? snapshot.active

        : active;

    return getState();

  }

  return Object.freeze({

    getState,

    has,

    clear,

    replace,

    toggle,

    selectRange,

    select,
    
    restore,
    
    retain

  });

}

// ==================================================
// Screen registry
// ==================================================

// Individual screens can be registered later
// without changing the system window controller.
//
// Screen contract:
//
// render(screenContext) => HTMLElement
//
// or:
//
// render(screenContext) => {
//   element: HTMLElement,
//   destroy() {},
//   onVisibilityChange(visible) {}
// }

const screenRenderers = new Map();

export function registerGalleryScreen(

  route,

  renderer

) {

  if (!Object.hasOwn(

    ROUTE_DEFINITIONS,

    route

  )) {

    fail(

      "Неизвестный экран Gallery.",

      "INVALID_SCREEN_ROUTE"

    );

  }

  if (typeof renderer !== "function") {

    fail(

      "Некорректный контроллер экрана.",

      "INVALID_SCREEN_RENDERER"

    );

  }

  if (screenRenderers.has(route)) {

    fail(

      "Экран уже зарегистрирован.",

      "DUPLICATE_SCREEN"

    );

  }

  screenRenderers.set(route, renderer);

  return () => {

    if (screenRenderers.get(route) === renderer) {

      screenRenderers.delete(route);

    }

  };

}

// ==================================================
// Built-in Gallery screens
// ==================================================

registerGalleryScreen(

  GALLERY_ROUTES.IMPORT,

  renderImportScreen

);

registerGalleryScreen(

  GALLERY_ROUTES.DRAFTS,

  renderDraftListScreen

);

registerGalleryScreen(

  GALLERY_ROUTES.UPLOADING,

  renderUploadingScreen

);
for (const route of [

  GALLERY_ROUTES.ALL,

  GALLERY_ROUTES.FAVORITES,

  GALLERY_ROUTES.UNFILED

]) {

  registerGalleryScreen(

    route,

    renderCollectionScreen

  );

}

registerGalleryScreen(

  GALLERY_ROUTES.VIEWER,

  renderViewerScreen

);

registerGalleryScreen(

  GALLERY_ROUTES.SEARCH,

  renderSearchScreen

);

// ==================================================
// Application stylesheet
// ==================================================


let stylesheetPromise = null;

function loadGalleryStyle(filename, marker) {

  const url = new URL(

    filename,

    import.meta.url

  ).href;

  return new Promise((resolve, reject) => {

    let existing = document.querySelector(

      `link[${marker}]`

    );

    if (

      existing &&

      existing.href !== url

    ) {

      existing.remove();

      existing = null;

    }

    if (existing?.sheet) {

      resolve();

      return;

    }

    const link =

      existing ||

      document.createElement("link");

    link.rel = "stylesheet";

    link.href = url;

    link.setAttribute(marker, "true");

    link.addEventListener(

      "load",

      resolve,

      { once: true }

    );

    link.addEventListener(

      "error",

      () => {

        link.remove();

        reject(new GalleryError(

          `Не удалось загрузить оформление Gallery: ${filename}`,

          "STYLESHEET_LOAD_FAILED"

        ));

      },

      { once: true }

    );

    if (!existing) {

      document.head.append(link);

    }

  });

}

function loadStylesheet() {

  if (stylesheetPromise) {

    return stylesheetPromise;

  }

  stylesheetPromise = (async () => {

    await loadGalleryStyle(

      "./styles.css?v=1.7.0",

      "data-dual-gallery-styles"

    );

    await loadGalleryStyle(

      "./browsing.css?v=1.0.0",

      "data-dual-gallery-browsing-styles"

    );

  })().catch(error => {

    stylesheetPromise = null;

    throw error;

  });

  return stylesheetPromise;

}

// ==================================================
// Application controller
// ==================================================

export async function mount(context) {

  if (!isRecord(context)) {

    fail(

      "Не указан контекст Gallery.",

      "CONTEXT_REQUIRED"

    );

  }

  if (

    context.appId !== GALLERY_APP_ID ||

    typeof context.navigate !== "function"

  ) {

    fail(

      "Некорректный контекст приложения.",

      "INVALID_CONTEXT"

    );

  }

  const profileId = validateProfile(

    context.profileId

  );

  checkAbort(context.signal);

  const media = createGalleryMedia({

    activeProfile: () => profileId

  });

  await Promise.all([

    loadStylesheet(),

    media.initialize(profileId)

  ]);

  checkAbort(context.signal);

  const cleanup = createCleanupGroup();

  const selection = createGallerySelection();

  const routeSnapshots = new Map();
  
  const viewerSnapshots = new Map();

  let viewerCollection = null;

  let pendingViewerCollection = null;
  
  let destroyed = false;

  let visible = false;

  let dirty = false;

  let rendering = false;

  let renderQueued = false;

  let renderGeneration = 0;

  let screenController = null;

  let screenAbortController = null;

  let activeNavigation = null;

  let activeMediaId = null;

  let infoPanelOpen = false;

  let searchQuery = "";

  let searchFilters = {};

  let openStackId = null;

  let sidebarScrollTop = 0;

  let startupNavigationResolved = false;

  let startupRoute = null;

  let lastRememberedRouteKey = null;

  const backHistory = [];

  let feedbackTimer = null;

  let navigationBusy = false;

  const screenSubscribers = new Set();


  // ------------------------------------------------
  // Root
  // ------------------------------------------------

  const element = createElement("div", {

    className: "app-layout gallery-app",

    dataset: {

      profileId,

      appId: GALLERY_APP_ID

    }

  });

  const sidebar = createElement("aside", {

    className: "app-sidebar gallery-sidebar",

    attributes: {

      "aria-label": "Навигация Gallery"

    }

  });

  const sidebarHeader = createElement("div", {

    className:

      "app-sidebar-header gallery-sidebar-header"

  });

  const sidebarScroll = createElement("nav", {

    className:

      "app-sidebar-scroll gallery-sidebar-scroll",

    attributes: {

      "aria-label": "Разделы медиатеки"

    }

  });

  const sidebarFooter = createElement("div", {

    className:

      "app-sidebar-footer gallery-sidebar-footer"

  });

  const resizeHandle = createElement("div", {

    className:

      "app-sidebar-resize-handle gallery-sidebar-resize",

    attributes: {

      role: "separator",

      tabindex: "0",

      "aria-label": "Ширина боковой панели",

      "aria-orientation": "vertical",

      "aria-valuemin": String(

        GALLERY_POLICIES.sidebarMinimumWidth

      ),

      "aria-valuemax": String(

        GALLERY_POLICIES.sidebarMaximumWidth

      )

    }

  });

  sidebar.append(

    sidebarHeader,

    sidebarScroll,

    sidebarFooter,

    resizeHandle

  );

  const content = createElement("main", {

    className: "app-content gallery-content",

    attributes: {

      tabindex: "-1",

      "aria-label": "Медиатека"

    }

  });

  const screenHost = createElement("div", {

    className: "gallery-screen-host"

  });

  const feedback = createElement("div", {

    className: "gallery-feedback",

    attributes: {

      role: "status",

      "aria-live": "polite"

    }

  });

  feedback.hidden = true;

  content.append(

    screenHost,

    feedback

  );

  element.append(

    sidebar,

    content

  );


  // ------------------------------------------------
  // Lifecycle guards
  // ------------------------------------------------

  function isAlive() {

    return (

      !destroyed &&

      !context.signal?.aborted

    );

  }

  function canInteract() {

    return (

      isAlive() &&

      visible &&

      getActiveProfileId() === profileId

    );

  }

  function reportError(error) {

    if (!isAlive()) return;

    if (error?.name === "AbortError") return;

    console.error("Gallery:", error);

    showFeedback(

      error?.message ||

      "Не удалось выполнить действие.",

      {

        type: "error",

        persistent: true

      }

    );

  }

  async function perform(operation) {

    if (!canInteract()) return null;

    try {

      return await operation();

    } catch (error) {

      reportError(error);

      return null;

    }

  }


  // =================================================
  // Feedback
  // ==================================================

  function clearFeedback() {

    if (feedbackTimer !== null) {

      clearTimeout(feedbackTimer);

      feedbackTimer = null;

    }

    feedback.hidden = true;

    feedback.replaceChildren();

  }

  function showFeedback(

    message,

    {

      type = "success",

      persistent = false,

      action = null

    } = {}

  ) {

    if (!isAlive()) return;

    clearFeedback();

    feedback.dataset.type = type;

    feedback.append(

      text(

        "span",

        "gallery-feedback-text",

        message

      )

    );

    if (action?.label &&

        typeof action.execute === "function") {

      feedback.append(

        makeButton({

          label: action.label,

          className: "gallery-feedback-action",

          onClick: () => void perform(

            action.execute

          )

        })

      );

    }

    feedback.append(

      makeButton({

        label: "Закрыть",

        icon: "close",

        className: "gallery-feedback-close",

        onClick: clearFeedback

      })

    );

    feedback.hidden = false;

    if (!persistent && !action) {

      feedbackTimer = setTimeout(

        clearFeedback,

        3500

      );

    }

  }


  // =================================================
  // Sidebar width
  // ==================================================

  let sidebarWidth =

    gallerySettings.getNavigation(

      profileId

    ).sidebarWidth;

  let resizeInteraction = null;

  function applySidebarWidth(width) {

    sidebarWidth = Math.max(

      GALLERY_POLICIES.sidebarMinimumWidth,

      Math.min(

        GALLERY_POLICIES.sidebarMaximumWidth,

        Math.round(width)

      )

    );

    element.style.setProperty(

      "--gallery-sidebar-width",

      `${sidebarWidth}px`

    );

    sidebar.style.setProperty(

      "--gallery-sidebar-width",

      `${sidebarWidth}px`

    );

    resizeHandle.setAttribute(

      "aria-valuenow",

      String(sidebarWidth)

    );

    return sidebarWidth;

  }

  function synchronizeSidebarWidth() {

    if (resizeInteraction) return;

    applySidebarWidth(

      gallerySettings.getNavigation(

        profileId

      ).sidebarWidth

    );

  }

  async function saveSidebarWidth() {

    const previous =

      gallerySettings.getNavigation(

        profileId

      ).sidebarWidth;

    try {

      await gallerySettings.setSidebarWidth(

        sidebarWidth,

        profileId

      );

    } catch (error) {

      applySidebarWidth(previous);

      throw error;

    }

  }

  function isCompactNavigation() {

    return Boolean(

      element.closest(

        ".dual-window.is-compact-navigation"

      )

    );

  }

  function finishResize({

    cancelled = false

  } = {}) {

    if (!resizeInteraction) return;

    const previous = resizeInteraction;

    resizeInteraction = null;

    element.closest(".dual-window")

      ?.classList.remove("is-sidebar-resizing");

    if (

      resizeHandle.hasPointerCapture?.(

        previous.pointerId

      )

    ) {

      resizeHandle.releasePointerCapture(

        previous.pointerId

      );

    }

    if (cancelled) {

      applySidebarWidth(previous.startWidth);

      return;

    }

    void perform(saveSidebarWidth);

  }

  function handleResizeStart(event) {

    if (

      !canInteract() ||

      isCompactNavigation() ||

      event.button !== 0 ||

      !event.isPrimary ||

      resizeInteraction

    ) {

      return;

    }

    event.preventDefault();

    event.stopPropagation();

    resizeInteraction = {

      pointerId: event.pointerId,

      startX: event.clientX,

      startWidth: sidebarWidth

    };

    resizeHandle.setPointerCapture(

      event.pointerId

    );

    element.closest(".dual-window")

      ?.classList.add("is-sidebar-resizing");

  }

  function handleResizeMove(event) {

    if (

      !resizeInteraction ||

      event.pointerId !==

        resizeInteraction.pointerId

    ) {

      return;

    }

    applySidebarWidth(

      resizeInteraction.startWidth +

      event.clientX -

      resizeInteraction.startX

    );

  }

  function handleResizeEnd(event) {

    if (

      resizeInteraction &&

      event.pointerId ===

        resizeInteraction.pointerId

    ) {

      finishResize({

        cancelled:

          event.type === "pointercancel" ||

          event.type === "lostpointercapture"

      });

    }

  }

  function handleResizeKeyboard(event) {

    if (!canInteract()) return;

    if (isCompactNavigation()) return;

    let next = sidebarWidth;

    switch (event.key) {

      case "ArrowLeft":

        next -= 10;

        break;

      case "ArrowRight":

        next += 10;

        break;

      case "Home":

        next =

          GALLERY_POLICIES.sidebarMinimumWidth;

        break;

      case "End":

        next =

          GALLERY_POLICIES.sidebarMaximumWidth;

        break;

      default:

        return;

    }

    event.preventDefault();

    applySidebarWidth(next);

    void perform(saveSidebarWidth);

  }

  function handleResizeReset() {

    if (!canInteract()) return;

    applySidebarWidth(

      GALLERY_POLICIES.sidebarDefaultWidth

    );

    void perform(saveSidebarWidth);

  }

  resizeHandle.addEventListener(

    "pointerdown",

    handleResizeStart

  );

  resizeHandle.addEventListener(

    "pointermove",

    handleResizeMove

  );

  resizeHandle.addEventListener(

    "pointerup",

    handleResizeEnd

  );

  resizeHandle.addEventListener(

    "pointercancel",

    handleResizeEnd

  );

  resizeHandle.addEventListener(

    "lostpointercapture",

    handleResizeEnd

  );

  resizeHandle.addEventListener(

    "keydown",

    handleResizeKeyboard

  );

  resizeHandle.addEventListener(

    "dblclick",

    handleResizeReset

  );

  cleanup.add(() => {

    finishResize({ cancelled: true });

    resizeHandle.removeEventListener(

      "pointerdown",

      handleResizeStart

    );

    resizeHandle.removeEventListener(

      "pointermove",

      handleResizeMove

    );

    resizeHandle.removeEventListener(

      "pointerup",

      handleResizeEnd

    );

    resizeHandle.removeEventListener(

      "pointercancel",

      handleResizeEnd

    );

    resizeHandle.removeEventListener(

      "lostpointercapture",

      handleResizeEnd

    );

    resizeHandle.removeEventListener(

      "keydown",

      handleResizeKeyboard

    );

    resizeHandle.removeEventListener(

      "dblclick",

      handleResizeReset

    );

  });

  applySidebarWidth(sidebarWidth);


  // =================================================
  // Navigation
  // ==================================================

  function rememberCurrentScreen() {

    if (!activeNavigation) return;

    const key = createRouteKey(

      activeNavigation

    );
    
    if (

      activeNavigation.route === "viewer" &&

      viewerCollection

    ) {

      const viewerState =

        screenController?.getState?.();

      if (viewerState) {

        viewerCollection = {

          ...viewerCollection,

          info: viewerState.infoOpen === true,

          infoTab:

            viewerState.infoTab ?? "general"

        };

        viewerSnapshots.set(

          key,

          clone(viewerCollection)

        );

      }

    }
    
    routeSnapshots.set(key, {

      scrollTop: content.scrollTop,

      selection: selection.getState(),

      activeMediaId,

      infoPanelOpen,

      openStackId,

      searchQuery,

      searchFilters: clone(searchFilters)

    });

    // Window-session cache only.

    while (routeSnapshots.size > 100) {

      routeSnapshots.delete(

        routeSnapshots.keys().next().value

      );

    }

  }

  function restoreScreenSnapshot(navigation) {

    const snapshot = routeSnapshots.get(

      createRouteKey(navigation)

    );

    if (!snapshot) {

      selection.clear();

      activeMediaId = null;

      infoPanelOpen = false;

      searchQuery =

        navigation.parameters.query ?? "";

      searchFilters = {};

      return null;

    }

    selection.restore(snapshot.selection);

    activeMediaId = snapshot.activeMediaId;

    infoPanelOpen = snapshot.infoPanelOpen;

    openStackId = snapshot.openStackId;

    searchQuery = snapshot.searchQuery;

    searchFilters = clone(snapshot.searchFilters);

    return snapshot;

  }

  function validateDestination(navigation) {

    const { route, parameters } = navigation;

    // A saved draft owns its destination parameters.
    // Restore it even if the previous folder
    // has become unavailable.

    if (

      route === "import" &&

      parameters.draftId

    ) {

      return {

        route,

        parameters: {

          draftId: parameters.draftId

        }

      };

    }

    if (parameters.folderId) {

      const folder = galleryData.getFolder(

        parameters.folderId,

        profileId

      );

      if (

        !folder ||

        (

          route !== "archive" &&

          !(

            route === "viewer" &&

            parameters.source === "archive"

          ) &&

          folder.state !== "active"

        )

      ) {

        return {

          route: "home",

          parameters: {}

        };

      }

    }

    if (route === "viewer") {

      const image = galleryData.getImage(

        parameters.mediaId,

        profileId

      );

      if (!image) {

        return {

          route: "all",

          parameters: {}

        };

      }

    }

    return navigation;

  }

  function navigate(

    route,

    parameters = {},

    {

      rememberHistory = true

    } = {}

  ) {

    if (!canInteract()) return null;

    const requested = normalizeGalleryNavigation({

      route,

      parameters

    });

    const next = validateDestination(requested);

    if (sameNavigation(activeNavigation, next)) {

      return next;

    }

    if (rememberHistory && activeNavigation) {

      backHistory.push(clone(activeNavigation));

      if (backHistory.length > 100) {

        backHistory.shift();

      }

    }

    const result = context.navigate(next);

    if (!result) {

      if (rememberHistory && activeNavigation) {

        backHistory.pop();

      }

      return null;

    }

    return result;

  }

  function goBack() {

    if (!canInteract()) return null;

    const previous = backHistory.pop();

    if (previous) {

      return navigate(

        previous.route,

        previous.parameters,

        { rememberHistory: false }

      );

    }

    if (

      activeNavigation?.route === "folder"

    ) {

      const folder = galleryData.getFolder(

        activeNavigation.parameters.folderId,

        profileId

      );

      if (folder?.parentId) {

        return navigate(

          "folder",

          { folderId: folder.parentId },

          { rememberHistory: false }

        );

      }

    }

    return navigate(

      "home",

      {},

      { rememberHistory: false }

    );

  }

  function persistCurrentRoute() {

    if (

      !activeNavigation ||

      !RESTORABLE_ROUTES.includes(

        activeNavigation.route

      )

    ) {

      return;

    }

    const key = createRouteKey(activeNavigation);

    if (key === lastRememberedRouteKey) {

      return;

    }

    lastRememberedRouteKey = key;

    void gallerySettings.rememberRoute(

      activeNavigation.route,

      activeNavigation.parameters,

      profileId

    ).catch(error => {

      lastRememberedRouteKey = null;

      reportError(error);

    });

  }

  function setWindowTitle() {

    const title =

      ROUTE_DEFINITIONS[

        activeNavigation?.route ?? "home"

      ].title;

    context.setTitle?.(

      title.endsWith(".")

        ? title

        : `${title}.`

    );

  }

  function resolveStartupNavigation() {

    const initial = normalizeGalleryNavigation(

      context.navigation

    );

    if (

      initial.route === "home" &&

      Object.keys(initial.parameters).length === 0

    ) {

      return validateDestination(

        gallerySettings.getStartupRoute(

          profileId

        )

      );

    }

    return validateDestination(initial);

  }


  // =================================================
  // Sidebar
  // ==================================================

  function isRouteActive(route, folderId = null) {

    if (activeNavigation?.route !== route) {

      return false;

    }

    return folderId === null ||

      activeNavigation.parameters.folderId ===

        folderId;

  }

  function createNavigationItem({

    route,

    label,

    icon,

    parameters = {},

    folderId = null,

    color = null

  }) {

    const active = isRouteActive(

      route,

      folderId

    );

    const control = makeButton({

      label,

      icon,

      className: [

        "app-nav-item",

        "gallery-nav-item",

        active ? "is-active" : ""

      ].filter(Boolean).join(" "),

      onClick: () => void perform(

        () => navigate(route, parameters)

      )

    });

    control.dataset.route = route;

    if (folderId !== null) {

      control.dataset.folderId = folderId;

    }

    if (active) {

      control.setAttribute(

        "aria-current",

        "page"

      );

    }

    if (color) {

      control.style.setProperty(

        "--gallery-folder-color",

        color

      );

    }

    return control;

  }

  function createNavigationSection(definition) {

    const section = createElement("section", {

      className: "gallery-nav-section"

    });

    section.append(

      text(

        "h3",

        "gallery-nav-section-heading",

        definition.title

      )

    );

    for (const [route, label, icon] of

      definition.items

    ) {

      section.append(

        createNavigationItem({

          route,

          label,

          icon

        })

      );

    }

    return section;

  }

  function createFolderSection() {

    const navigation =

      gallerySettings.getNavigation(profileId);

    const library = galleryData.getLibrary(

      profileId

    );

    const expanded = new Set(

      navigation.expandedFolderIds

    );

    const byParent = new Map();

    for (const folder of library.folders) {

      if (!byParent.has(folder.parentId)) {

        byParent.set(folder.parentId, []);

      }

      byParent.get(folder.parentId).push(folder);

    }

    const section = createElement("section", {

      className:

        "gallery-nav-section gallery-folder-section"

    });

    const header = createElement("div", {

      className: "gallery-folder-section-header"

    });

    const toggle = makeButton({

      label: "Мои папки",

      icon: navigation.foldersSectionExpanded

        ? "chevron-down"

        : "chevron-right",

      className: "gallery-folder-section-toggle",

      onClick: () => void perform(

        () => gallerySettings

          .setFoldersSectionExpanded(

            !navigation.foldersSectionExpanded,

            profileId

          )

      )

    });

    toggle.setAttribute(

      "aria-expanded",

      String(navigation.foldersSectionExpanded)

    );

    header.append(toggle);

    const addFolder = makeButton({

      label: "Создать папку",

      icon: "plus",

      className: "gallery-folder-add",

      onClick: () => editFolder({

        parentId: null

      })

    });

    header.append(addFolder);

    section.append(header);

    if (!navigation.foldersSectionExpanded) {

      return section;

    }

    const tree = createElement("div", {

      className: "gallery-folder-tree"

    });

    // Iterative traversal avoids recursion limits.

    const pending = [

      ...(byParent.get(null) ?? [])

    ].reverse().map(folder => ({

      folder,

      depth: 0

    }));

    while (pending.length) {

      const { folder, depth } = pending.pop();

      const children =

        byParent.get(folder.id) ?? [];

      const row = createElement("div", {

        className: "gallery-folder-tree-row"

      });

      row.style.setProperty(

        "--gallery-folder-depth",

        String(Math.min(depth, 12))

      );

      if (children.length) {

        const expand = makeButton({

          label: expanded.has(folder.id)

            ? "Свернуть папку"

            : "Раскрыть папку",

          icon: expanded.has(folder.id)

            ? "chevron-down"

            : "chevron-right",

          className: "gallery-folder-expand",

          onClick: () => void perform(

            () => gallerySettings

              .setFolderExpanded(

                folder.id,

                !expanded.has(folder.id),

                profileId

              )

          )

        });

        expand.setAttribute(

          "aria-expanded",

          String(expanded.has(folder.id))

        );

        row.append(expand);

      } else {

        row.append(

          createElement("span", {

            className:

              "gallery-folder-expand-placeholder"

          })

        );

      }

      row.append(

        createNavigationItem({

          route: "folder",

          label: folder.name,

          icon: folder.icon,

          folderId: folder.id,

          color: folder.color,

          parameters: {

            folderId: folder.id

          }

        })

      );

      tree.append(row);

      if (expanded.has(folder.id)) {

        for (const child of [...children].reverse()) {

          pending.push({

            folder: child,

            depth: depth + 1

          });

        }

      }

    }

    if (!library.folders.length) {

      tree.append(

        text(

          "p",

          "gallery-sidebar-empty",

          "Пока нет папок"

        )

      );

    }

    section.append(tree);

    return section;

  }

  function renderSidebar() {

    if (!isAlive()) return;

    sidebarScrollTop = sidebarScroll.scrollTop;

    sidebarHeader.replaceChildren(

      text(

        "h2",

        "gallery-sidebar-title",

        "Gallery"

      )

    );

    sidebarScroll.replaceChildren(

      createNavigationSection(

        NAVIGATION_SECTIONS[0]

      ),

      createFolderSection(),

      createNavigationSection(

        NAVIGATION_SECTIONS[1]

      )

    );

    sidebarFooter.replaceChildren(

      createNavigationItem({

        route: "settings",

        label: "Настройки",

        icon: "settings"

      })

    );

    sidebarScroll.scrollTop = sidebarScrollTop;

  }


  // =================================================
  // Screen state
  // ==================================================

  function getScreenState() {

    return {

      navigation: activeNavigation

        ? clone(activeNavigation)

        : null,

      selection: selection.getState(),

      activeMediaId,

      infoPanelOpen,

      searchQuery,

      searchFilters: clone(searchFilters),

      openStackId

    };

  }

  function subscribeScreenState(callback) {

    if (typeof callback !== "function") {

      throw new TypeError(

        "Screen subscriber must be a function."

      );

    }

    screenSubscribers.add(callback);

    return () => screenSubscribers.delete(

      callback

    );

  }

  function notifyScreenState(reason) {

    const event = {

      reason,

      ...getScreenState()

    };

    for (const callback of

      [...screenSubscribers]

    ) {

      try {

        Promise.resolve(

          callback(clone(event))

        ).catch(reportError);

      } catch (error) {

        reportError(error);

      }

    }

  }

  function selectMedia(id, options = {}) {

    if (!canInteract()) {

      return selection.getState();

    }

    const image = galleryData.getImage(

      id,

      profileId

    );

    if (!image) {

      return selection.getState();

    }

    const orderedIds =

      (options.orderedIds ?? [])

        .filter(mediaId =>

          galleryData.getImage(

            mediaId,

            profileId

          )

        );

    const result = selection.select(id, {

      ...options,

      orderedIds

    });

    notifyScreenState("selection-changed");

    return result;

  }

  function replaceSelection(ids) {

    if (!canInteract()) {

      return selection.getState();

    }

    const validIds = ids.filter(id =>

      galleryData.getImage(id, profileId)

    );

    const result = selection.replace(validIds);

    notifyScreenState("selection-changed");

    return result;

  }

  function clearSelection() {

    if (!canInteract()) return;

    selection.clear();

    notifyScreenState("selection-changed");

  }

  function setActiveMedia(id) {

    if (!canInteract()) return false;

    if (

      id !== null &&

      !galleryData.getImage(id, profileId)

    ) {

      return false;

    }

    activeMediaId = id;

    notifyScreenState("active-media-changed");

    return true;

  }

  function setInfoPanelOpen(open) {

    if (!canInteract()) return;

    infoPanelOpen = open === true;

    notifyScreenState("information-panel-changed");

  }

  function setOpenStack(id) {

    if (!canInteract()) return false;

    if (id !== null) {

      const library = galleryData.getLibrary(

        profileId,

        {

          archived:

            activeNavigation?.route === "archive"

        }

      );

      if (!library.stacks.some(

        stack => stack.id === id

      )) {

        return false;

      }

    }

    openStackId = id;

    notifyScreenState("stack-changed");

    return true;

  }

  function setSearchState({

    query = searchQuery,

    filters = searchFilters

  } = {}) {

    if (!canInteract()) return;

    searchQuery = String(query).slice(0, 2000);

    searchFilters = clone(filters);

    notifyScreenState("search-changed");

  }


  // =================================================
  // Viewer collection context
  // ==================================================

  function setViewerCollection(value) {

    if (

      !canInteract() ||

      !isRecord(value) ||

      !COLLECTION_ROUTES.includes(value.source)

    ) return false;

    const available = new Set([

      ...galleryData.getLibrary(profileId).images,

      ...galleryData.getLibrary(

        profileId,

        { archived: true }

      ).images

    ].map(image => image.id));

    const ids = [

      ...new Set(

        (

          Array.isArray(value.ids)

            ? value.ids

            : []

        ).filter(id =>

          validateIdentifier(id) &&

          available.has(id)

        )

      )

    ];

    if (!ids.length) return false;

    const allowed = new Set(ids);

    pendingViewerCollection = {

      source: value.source,

      profileId,

      ids,

      folderId:

        validateIdentifier(value.folderId)

          ? value.folderId

          : null,

      query:

        String(value.query ?? "").slice(0, 2000),

      filters:

        isRecord(value.filters)

          ? clone(value.filters)

          : {},

      presentation:

        isRecord(value.presentation)

          ? clone(value.presentation)

          : {},

      includeDescendants:

        value.includeDescendants === true,

      archived:

        value.archived === true,

      selectedIds: [

        ...new Set(

          (

            Array.isArray(value.selectedIds)

              ? value.selectedIds

              : []

          ).filter(id => allowed.has(id))

        )

      ],

      info: value.info === true,

      infoTab: "general"

    };

    return true;

  }

  function getViewerCollection() {

    return viewerCollection

      ? clone(viewerCollection)

      : null;

  }

  // =================================================
  // Initial home screen
  // ==================================================

  function renderHomeScreen() {

    const root = createElement("section", {

      className: "gallery-home gallery-screen"

    });

    const hero = createElement("div", {

      className: "gallery-home-hero"

    });

    hero.append(

      text(

        "h1",

        "gallery-home-title",

        "Gallery"

      ),

      text(

        "p",

        "gallery-home-subtitle",

        "Библиотека изображений"

      )

    );

    const search = createElement("form", {

      className: "gallery-home-search",

      attributes: {

        role: "search"

      }

    });

    const input = createElement("input", {

      className: "gallery-home-search-input",

      attributes: {

        type: "search",

        placeholder: "Поиск изображений",

        "aria-label": "Поиск изображений",

        autocomplete: "off"

      }

    });

    search.append(

      createIcon("search", { size: 19 }),

      input

    );

    search.addEventListener(

      "submit",

      event => {

        event.preventDefault();

        const query = input.value.trim();

        navigate("search", { query });

      }

    );

    hero.append(search);

    const actions = createElement("div", {

      className: "gallery-home-actions"

    });

    for (const action of [

      {

        route: "import",

        label: "Добавить",

        icon: "plus"

      },

      {

        route: "all",

        label: "Все фото",

        icon: "gallery"

      },

      {

        route: "favorites",

        label: "Избранное",

        icon: "star"

      }

    ]) {

      const control = createElement("button", {

        className: "gallery-home-action",

        attributes: {

          type: "button"

        }

      });

      const symbol = createElement("span", {

        className: "gallery-home-action-icon"

      });

      symbol.append(

        createIcon(action.icon, { size: 24 })

      );

      control.append(

        symbol,

        text(

          "span",

          "gallery-home-action-label",

          action.label

        )

      );

      control.addEventListener(

        "click",

        () => navigate(action.route)

      );

      actions.append(control);

    }

    hero.append(actions);

    const folders = createElement("section", {

      className: "gallery-home-folders"

    });

    folders.append(

      text(

        "h2",

        "gallery-section-title",

        "Мои папки"

      )

    );

    const items = galleryData.getFolderChildren(

      null,

      profileId

    );

    const preferences =

      gallerySettings.getSection(

        "folders",

        profileId

      );

    const grid = createElement("div", {

      className: "gallery-root-folder-grid"

    });

    grid.style.setProperty(

      "--gallery-folder-columns",

      String(preferences.columns)

    );

    for (const folder of items) {

      grid.append(

        createFolderCard(folder, {

          settings: preferences,

          onOpen: id => navigate(

            "folder",

            { folderId: id }

          ),

          onContextMenu: openFolderContextMenu

        })

      );

    }

    if (!items.length) {

      folders.append(

        text(

          "p",

          "gallery-empty-description",

          "Здесь будут ваши папки."

        )

      );

    }

    folders.append(grid);

    root.append(hero, folders);

    return root;

  }
  // =================================================
  // Folder management
  // ==================================================

  let folderEditor = null;

  let folderContextMenu = null;


  // ------------------------------------------------
  // Folder editor integration
  // ------------------------------------------------

  function showFolderEditor({

    folderId = null,

    parentId = null

  } = {}) {

    if (!canInteract()) return null;

    closeFolderContextMenu();

    return openFolderEditor({

      root: element,

      data: galleryData,

      settings: gallerySettings,

      profileId,

      folderId,

      parentId,

      signal: context.signal,

      onSaved: async folder => {

        if (!isAlive()) return;

        if (folderId === null) {

          try {

            await gallerySettings
              .setFoldersSectionExpanded(

                true,

                profileId

              );

            const parents = galleryData.getBreadcrumbs(

              folder.parentId,

              profileId

            );

            for (const parent of parents) {

              await gallerySettings.setFolderExpanded(

                parent.id,

                true,

                profileId

              );

            }

          } catch (error) {

            reportError(error);

          }

        }

        if (!isAlive()) return;

        scheduleRender();

        showFeedback(

          folderId === null

            ? "Папка создана."

            : "Изменения сохранены."

        );

      },

      onClose: () => {

        folderEditor = null;

      }

    });

  }

  function editFolder(options = {}) {

    return perform(() => {

      folderEditor = showFolderEditor(options);

      return folderEditor;

    });

  }


  // ------------------------------------------------
  // Folder context menu
  // ------------------------------------------------

  function closeFolderContextMenu() {

    if (!folderContextMenu) return;

    const previous = folderContextMenu;

    folderContextMenu = null;

    previous.destroy();

  }

  function openFolderContextMenu(event, folder) {

    if (!canInteract() || folderEditor) return;

    event.preventDefault();

    event.stopPropagation();

    closeFolderContextMenu();

    const menu = createElement("div", {

      className: "gallery-context-menu",

      attributes: {

        role: "menu",

        "aria-label": folder.name

      }

    });

    menu.tabIndex = -1;

    const previousFocus = document.activeElement;

    let disposed = false;

    const actions = [

      {

        label: "Открыть",

        icon: "folder-open",

        execute: () => navigate(

          "folder",

          { folderId: folder.id }

        )

      },

      {

        label: "Создать вложенную папку",

        icon: "folder-plus",

        execute: () => editFolder({

          parentId: folder.id

        })

      },

      {

        label: "Добавить фотографии",

        icon: "image-plus",

        execute: () => navigate(

          "import",

          { folderId: folder.id }

        )

      },

      {

        label: "Название и оформление",

        icon: "palette",

        execute: () => editFolder({

          folderId: folder.id

        })

      }

    ];

    function destroy({

      restoreFocus = false

    } = {}) {

      if (disposed) return;

      disposed = true;

      document.removeEventListener(

        "pointerdown",

        handleOutside,

        true

      );

      document.removeEventListener(

        "keydown",

        handleEscape,

        true

      );

      menu.remove();

      if (

        folderContextMenu?.element === menu

      ) {

        folderContextMenu = null;

      }

      if (

        restoreFocus &&

        previousFocus instanceof HTMLElement &&

        previousFocus.isConnected

      ) {

        previousFocus.focus({

          preventScroll: true

        });

      }

    }

    function handleOutside(event) {

      if (!menu.contains(event.target)) {

        destroy();

      }

    }

    function handleEscape(event) {

      if (event.key !== "Escape") return;

      event.preventDefault();

      event.stopPropagation();

      destroy({ restoreFocus: true });

    }

    for (const action of actions) {

      const control = makeButton({

        label: action.label,

        icon: action.icon,

        className: "gallery-context-item",

        onClick: () => {

          destroy();

          void perform(action.execute);

        }

      });

      control.setAttribute("role", "menuitem");

      menu.append(control);

    }

    menu.addEventListener("keydown", event => {

      const buttons = [

        ...menu.querySelectorAll("button")

      ];

      const index = buttons.indexOf(

        document.activeElement

      );

      let next;

      switch (event.key) {

        case "ArrowDown":

          next = (index + 1) % buttons.length;

          break;

        case "ArrowUp":

          next =

            (index - 1 + buttons.length) %

            buttons.length;

          break;

        case "Home":

          next = 0;

          break;

        case "End":

          next = buttons.length - 1;

          break;

        default:

          return;

      }

      event.preventDefault();

      buttons[next]?.focus();

    });

    element.append(menu);

    const bounds = element.getBoundingClientRect();

    const menuBounds = menu.getBoundingClientRect();

    const left = Math.max(

      4,

      Math.min(

        event.clientX - bounds.left,

        bounds.width - menuBounds.width - 4

      )

    );

    const top = Math.max(

      4,

      Math.min(

        event.clientY - bounds.top,

        bounds.height - menuBounds.height - 4

      )

    );

    menu.style.left = `${left}px`;

    menu.style.top = `${top}px`;

    folderContextMenu = {

      element: menu,

      destroy

    };

    document.addEventListener(

      "pointerdown",

      handleOutside,

      true

    );

    document.addEventListener(

      "keydown",

      handleEscape,

      true

    );

    menu.querySelector("button")?.focus({

      preventScroll: true

    });

  }

  cleanup.add(closeFolderContextMenu);


  // =================================================
  // Folder screen
  // ==================================================

  async function renderFolderScreen(

    navigation,

    screenContext

  ) {

    const folderId =

      navigation.parameters.folderId;

    const folder = galleryData.getFolder(

      folderId,

      profileId

    );

    if (!folder || folder.state !== "active") {

      fail(

        "Папка недоступна.",

        "FOLDER_NOT_FOUND"

      );

    }

    const root = createElement("section", {

      className: "gallery-screen gallery-folder-screen"

    });


    // ----------------------------------------------
    // Heading and primary actions
    // ----------------------------------------------

    const heading = createElement("div", {

      className: "gallery-screen-heading-row gallery-folder-heading"

    });

    heading.append(

      makeButton({

        label: "Назад",

        icon: "arrow-left",

        className: "gallery-back-button",

        onClick: goBack

      }),

      text(

        "h1",

        "gallery-screen-title",

        folder.name

      )

    );

    const headingActions = createElement("div", {

      className: "gallery-folder-heading-actions"

    });

    headingActions.append(

      makeButton({

        label: "Добавить фото",

        icon: "plus",

        className: "gallery-signature-button",

        onClick: () => navigate(

          "import",

          { folderId }

        )

      }),
      
      makeButton({

        label: "Поиск в папке",

        icon: "search",

        className: "gallery-icon-button",

        onClick: () => navigate(

          "search",

          { folderId }

        )

      }),
      
      makeButton({

        label: "Оформление папки",

        icon: "palette",

        className: "gallery-icon-button",

        onClick: () => editFolder({

          folderId

        })

      })

    );

    heading.append(headingActions);

    root.append(heading);


    // ----------------------------------------------
    // Breadcrumb navigation
    // ----------------------------------------------

    const breadcrumbs = createElement("nav", {

      className: "gallery-breadcrumbs",

      attributes: {

        "aria-label": "Расположение папки"

      }

    });

    const path = galleryData.getBreadcrumbs(

      folderId,

      profileId

    );

    breadcrumbs.append(

      makeButton({

        label: "Gallery",

        className: "gallery-breadcrumb-item",

        onClick: () => navigate("home")

      })

    );

    for (const item of path) {

      const separator = createElement("span", {

        className: "gallery-breadcrumb-separator",

        attributes: {

          "aria-hidden": "true"

        }

      });

      separator.append(

        createIcon("chevron-right", { size: 11 })

      );

      breadcrumbs.append(separator);

      const current = item.id === folderId;

      const crumb = current

        ? text(

            "span",

            "gallery-breadcrumb-item",

            item.name

          )

        : makeButton({

            label: item.name,

            className: "gallery-breadcrumb-item",

            onClick: () => navigate(

              "folder",

              { folderId: item.id }

            )

          });

      if (current) {

        crumb.setAttribute("aria-current", "page");

      }

      breadcrumbs.append(crumb);

    }

    root.append(breadcrumbs);


    // ----------------------------------------------
    // Subfolders
    // ----------------------------------------------

    const children = galleryData.getFolderChildren(

      folderId,

      profileId

    );

    const section = createElement("section", {

      className: "gallery-subfolders-section"

    });

    const sectionHeader = createElement("div", {

      className: "gallery-folder-section-heading"

    });

    sectionHeader.append(

      text(

        "h2",

        "gallery-section-title",

        "Папки"

      ),

      makeButton({

        label: "Создать папку",

        icon: "plus",

        className: "gallery-icon-button",

        onClick: () => editFolder({

          parentId: folderId

        })

      })

    );

    section.append(sectionHeader);

    const grid = createElement("div", {

      className: "gallery-subfolder-grid"

    });

    for (const child of children) {

      grid.append(

        createFolderCard(child, {

          onOpen: id => navigate(

            "folder",

            { folderId: id }

          ),

          onContextMenu: openFolderContextMenu

        })

      );

    }

    if (children.length) {

      section.append(grid);

    } else {

      section.append(

        text(

          "p",

          "gallery-empty-description",

          "Вложенных папок пока нет."

        )

      );

    }

    root.append(section);



    // ----------------------------------------------
    // Shared image collection
    // ----------------------------------------------

    const mediaSection = createElement("section", {

      className: "gallery-folder-media-section"

    });

    mediaSection.append(

      text(

        "h2",

        "gallery-section-title",

        "Изображения"

      )

    );

    const collection = createMediaCollection(

      screenContext,

      { embedded: true }

    );

    mediaSection.append(collection.element);

    root.append(mediaSection);

    try {

      await collection.ready;

    } catch (error) {

      collection.destroy();

      throw error;

    }

    return Object.freeze({

      element: root,

      destroy: collection.destroy,

      onVisibilityChange:

        collection.onVisibilityChange,
      
      refresh: collection.reload,

      reload: collection.reload,

      getCollection:

        collection.getCollection,

      getOrderedIds:

        collection.getOrderedIds,

      getPreferences:

        collection.getPreferences,
      
      getDiagnostics:

        collection.getDiagnostics

    });

  }

  // =================================================
  // Screen placeholders
  // ==================================================

  // Only used until the corresponding functional
  // screen has been implemented and registered.

  function renderPendingScreen(navigation) {

    const root = createElement("section", {

      className: "gallery-screen gallery-pending-screen"

    });

    const heading = createElement("div", {

      className: "gallery-screen-heading-row"

    });

    heading.append(

      makeButton({

        label: "Назад",

        icon: "arrow-left",

        className: "gallery-back-button",

        onClick: goBack

      }),

      text(

        "h1",

        "gallery-screen-title",

        ROUTE_DEFINITIONS[

          navigation.route

        ].heading

      )

    );

    root.append(

      heading,

      text(

        "p",

        "gallery-empty-description",

        "Этот раздел находится в разработке."

      )

    );

    return root;

  }


  // =================================================
  // Screen rendering
  // ==================================================

  async function disposeScreen() {

    screenAbortController?.abort();

    screenAbortController = null;

    media.releaseAllImages();

    const previous = screenController;

    screenController = null;

    screenSubscribers.clear();

    if (

      typeof previous?.destroy === "function"

    ) {

      try {

        await previous.destroy();

      } catch (error) {

        reportError(error);

      }

    }

  }

  function createScreenContext({

    navigation,

    signal,

    generation

  }) {

    return Object.freeze({

      appId: GALLERY_APP_ID,

      profileId,

      windowId: context.windowId,

      navigation: clone(navigation),

      signal,

      isCurrent: () =>

        isAlive() &&

        !signal.aborted &&

        generation === renderGeneration,

      isVisible: () =>

        visible &&

        getActiveProfileId() === profileId,

      data: galleryData,

      settings: gallerySettings,

      media,

      navigate,

      goBack,

      getState: getScreenState,

      subscribeState: subscribeScreenState,

      selectMedia,

      replaceSelection,

      clearSelection,

      setActiveMedia,

      setInfoPanelOpen,

      setOpenStack,

      setSearchState,
      
      setViewerCollection,

      getViewerCollection,

      getRouteSnapshot: () => {

        const snapshot = routeSnapshots.get(

          createRouteKey(navigation)

        );

        return snapshot

          ? clone(snapshot)

          : null;

      },
      
      showFeedback,

      reportError,

      perform,

      refresh: scheduleRender

    });

  }

  async function renderScreen({

    scrollTop = null

  } = {}) {

    if (!isAlive() || !activeNavigation) {

      return;

    }

    const generation = ++renderGeneration;

    const navigation = clone(activeNavigation);

    const previousScrollTop =

      scrollTop ?? content.scrollTop;

    rendering = true;

    await disposeScreen();

    if (

      !isAlive() ||

      generation !== renderGeneration

    ) {

      return;

    }

    const controller = new AbortController();

    screenAbortController = controller;

    try {

      const screenContext = createScreenContext({

        navigation,

        signal: controller.signal,

        generation

      });

      const renderer = screenRenderers.get(

        navigation.route

      );

      const rendered = renderer

        ? await renderer(screenContext)

        : navigation.route === "home"

          ? renderHomeScreen()

          : navigation.route === "folder"

            ? await renderFolderScreen(

                navigation,

                screenContext

              )

            : renderPendingScreen(navigation);

      const current =

        isAlive() &&

        !controller.signal.aborted &&

        generation === renderGeneration;

      if (!current) {

        await rendered?.destroy?.();

        return;

      }

      const node = rendered instanceof HTMLElement

        ? rendered

        : rendered?.element;

      if (!(node instanceof HTMLElement)) {

        fail(

          "Экран Gallery вернул некорректный элемент.",

          "INVALID_SCREEN_ELEMENT"

        );

      }

      screenController =

        rendered instanceof HTMLElement

          ? null

          : rendered;

      screenHost.replaceChildren(node);

      element.dataset.route = navigation.route;

      content.scrollTop = previousScrollTop;

      screenController

        ?.onVisibilityChange?.(visible);
      if (

        visible &&

        (

          COLLECTION_ROUTES.includes(
            navigation.route
          ) ||

          navigation.route === "viewer"

        )

      ) {

        const focusTarget =

          navigation.route === "search"

            ? node.querySelector(
                ".gallery-search-input"
              )

            : navigation.route === "viewer"

              ? node.querySelector(
                  ".gallery-viewer-viewport"
                )

              : node.matches(".gallery-browsing")

                ? node

                : node.querySelector(
                    ".gallery-browsing"
                  );

        focusTarget?.focus({

          preventScroll: true

        });

      }
    } catch (error) {

      if (

        generation !== renderGeneration ||

        controller.signal.aborted

      ) {

        return;

      }

      const errorScreen = createElement("section", {

        className: "gallery-screen gallery-error-screen"

      });

      errorScreen.append(

        text(

          "h2",

          "gallery-section-title",

          "Не удалось открыть раздел"

        ),

        text(

          "p",

          "gallery-empty-description",

          error?.message || "Неизвестная ошибка"

        ),

        makeButton({

          label: "Повторить",

          className: "gallery-primary-button",

          onClick: scheduleRender

        })

      );

      screenHost.replaceChildren(errorScreen);

      reportError(error);

    } finally {

      if (generation === renderGeneration) {

        rendering = false;

        if (dirty && visible) {

          scheduleRender();

        }

      }

    }

  }

  function scheduleRender() {

    if (!isAlive()) return;

    dirty = true;

    if (

      !visible ||

      renderQueued ||

      rendering ||

      navigationBusy

    ) {

      return;

    }

    renderQueued = true;

    queueMicrotask(async () => {

      renderQueued = false;

      if (

        !isAlive() ||

        !visible ||

        navigationBusy ||

        rendering

      ) {

        return;

      }

      dirty = false;

      try {

        synchronizeSidebarWidth();

        renderSidebar();

        // Preserve the active import controller.
        // Data and settings updates must not
        // recreate an unfinished import.

        if (

          activeNavigation?.route === "import" &&

          typeof screenController?.getImportPayload ===
            "function"

        ) {

          return;

        }
        if (

          activeNavigation?.route === "uploading" &&

          typeof screenController?.refreshBatch ===

            "function"

        ) {

          await screenController.refreshBatch();

          return;

        }
        
 
        if (

          COLLECTION_ROUTES.includes(

            activeNavigation?.route

          ) ||

          activeNavigation?.route === "viewer"

        ) {

          const controller = screenController;

          if (controller) {

            const refresh =

              controller.refresh ??

              controller.reload;

            if (typeof refresh === "function") {

              const scrollTop = content.scrollTop;

              await refresh.call(controller, {

                preserveLimit: true

              });

              if (

                isAlive() &&

                controller === screenController

              ) {

                content.scrollTop = scrollTop;

              }

              return;

            }

          }

        }

        await renderScreen();
        
      } catch (error) {
        reportError(error);

      }

    });

  }


  // =================================================
  // Navigation lifecycle
  // ==================================================

  async function onNavigationChange(request) {

    if (!isAlive()) return;

    if (

      request.profileId !== profileId ||

      request.appId !== GALLERY_APP_ID ||

      request.signal?.aborted ||

      request.isCurrent?.() === false

    ) {

      return;

    }

    let next = normalizeGalleryNavigation(

      request.navigation

    );

    if (!startupNavigationResolved) {

      startupNavigationResolved = true;

      if (

        next.route === "home" &&

        Object.keys(next.parameters).length === 0 &&

        startupRoute &&

        !sameNavigation(next, startupRoute)

      ) {

        const result = context.navigate(startupRoute);

        if (result) {

          return;

        }

      }

    }

    const requested = next;

    next = validateDestination(next);

    if (!sameNavigation(requested, next)) {

      context.navigate(next);

      return;

    }

    if (sameNavigation(activeNavigation, next)) {

      setWindowTitle();

      persistCurrentRoute();

      return;

    }

    if (folderEditor) {

      if (folderEditor.isSaving()) {

        folderEditor.close("aborted");

      } else {

        folderEditor.close();

      }

      folderEditor = null;

    }
    
    navigationBusy = true;

    try {


      closeFolderContextMenu();

      rememberCurrentScreen();

      activeNavigation = next;

      const snapshot = restoreScreenSnapshot(next);

      if (next.route === "viewer") {

        const key = createRouteKey(next);

        const candidate =
          pendingViewerCollection;

        if (

          candidate &&

          candidate.ids.includes(
            next.parameters.mediaId
          ) &&

          (

            !next.parameters.source ||

            candidate.source ===
              next.parameters.source

          )

        ) {

          viewerCollection = clone(candidate);

          viewerSnapshots.set(

            key,

            clone(viewerCollection)

          );

          while (viewerSnapshots.size > 100) {

            viewerSnapshots.delete(

              viewerSnapshots.keys().next().value

            );

          }

        } else {

          viewerCollection =

            viewerSnapshots.has(key)

              ? clone(viewerSnapshots.get(key))

              : null;

        }

        pendingViewerCollection = null;

        activeMediaId =

          next.parameters.mediaId;

        if (viewerCollection) {

          selection.replace(

            viewerCollection.selectedIds ?? []

          );

          infoPanelOpen =

            viewerCollection.info === true;

        }

      } else {

        viewerCollection = null;

        pendingViewerCollection = null;

      }

      if (

        next.route === "search" &&

        !snapshot

      ) {

        searchQuery =

          next.parameters.query ?? "";

      }

      setWindowTitle();

      renderSidebar();

      dirty = false;

      await renderScreen({

        scrollTop: snapshot?.scrollTop ?? 0

      });

      if (

        isAlive() &&

        !request.signal?.aborted &&

        request.isCurrent?.() !== false

      ) {

        persistCurrentRoute();

      }

    } finally {

      navigationBusy = false;

      if (dirty && visible) {

        scheduleRender();

      }

    }

  }


  // =================================================
  // Visibility lifecycle
  // ==================================================

  function onVisibilityChange(nextVisible) {

    if (!isAlive()) return;

    visible = nextVisible === true;

    if (!visible) {
      
      closeFolderContextMenu();
      
      folderEditor?.close("aborted");

      folderEditor = null;
      
      finishResize({

        cancelled: true

      });

      rememberCurrentScreen();

      screenController

        ?.onVisibilityChange?.(false);

      return;

    }

    screenController

      ?.onVisibilityChange?.(true);

    if (dirty) {

      scheduleRender();

    }

  }


  // =================================================
  // Data and settings subscriptions
  // ==================================================

  cleanup.add(

    galleryData.subscribe(() => {

      if (!isAlive()) return;

      const ids = [

        ...galleryData.getLibrary(profileId).images,

        ...galleryData.getLibrary(

          profileId,

          { archived: true }

        ).images

      ].map(image => image.id);

      selection.retain(ids);

      if (

        activeMediaId !== null &&

        !ids.includes(activeMediaId)

      ) {

        activeMediaId = null;

      }

      notifyScreenState("selection-changed");

      scheduleRender();

    })

  );

  cleanup.add(

    gallerySettings.subscribe(detail => {

      if (

        !isAlive() ||

        detail.profileId !== profileId

      ) {

        return;

      }

      if (detail.section === "navigation") {

        synchronizeSidebarWidth();

        renderSidebar();

        return;

      }

      if (

        COLLECTION_ROUTES.includes(

          activeNavigation?.route

        ) ||

        activeNavigation?.route === "viewer"

      ) {

        if ([

          "appearance",

          "folderView",

          "folderViews",

          "management",

          "copy"

        ].includes(detail.section)) {

          notifyScreenState("settings-changed");

          return;

        }

      }

      scheduleRender();

    })

  );


  // =================================================
  // Keyboard shortcuts
  // ==================================================

  function handleKeyboard(event) {

    if (

      !canInteract() ||

      event.defaultPrevented ||

      !element.contains(document.activeElement)

    ) {

      return;

    }

    const target = event.target;

    if (

      target instanceof HTMLElement &&

      (

        target.matches("input, textarea, select") ||

        target.isContentEditable

      )

    ) {

      return;

    }

    if (

      event.key === "Escape" &&

      selection.getState().count > 0

    ) {

      event.preventDefault();

      event.stopPropagation();

      clearSelection();

    }

  }

  element.addEventListener(

    "keydown",

    handleKeyboard

  );

  cleanup.add(() => {

    element.removeEventListener(

      "keydown",

      handleKeyboard

    );

  });


  // =================================================
  // Diagnostics
  // ==================================================

  function getDiagnostics() {

    return {

      appId: GALLERY_APP_ID,

      version: GALLERY_VERSION,

      profileId,

      windowId: context.windowId,

      mounted: !destroyed,

      destroyed,

      visible,

      rendering,

      navigationBusy,

      navigation: activeNavigation

        ? clone(activeNavigation)

        : null,

      routeCount:

        Object.keys(ROUTE_DEFINITIONS).length,

      registeredScreens: [

        "home",

        "folder",

        ...screenRenderers.keys()

      ].filter(

        (route, index, array) =>

          array.indexOf(route) === index

      ),

      sidebarWidth,

      selectionCount: selection.getState().count,

      snapshotCount: routeSnapshots.size,

      historyDepth: backHistory.length,

      data: galleryData.getDiagnostics(profileId),

      settings:

        gallerySettings.getDiagnostics(profileId),

      media: media.getDiagnostics(),

      screen: screenController
        ?.getDiagnostics?.() ?? null,
      
      browsing: {

        enabled: true,

        stylesheetVersion: "1.0.0",

        collectionVersion: "2.0.0",

        viewerVersion: "1.0.0",

        searchVersion: "1.0.0",

        viewerCollectionSize:

          viewerCollection?.ids?.length ?? 0,

        viewerSource:

          viewerCollection?.source ?? null,

        viewerSnapshotCount:

          viewerSnapshots.size,

        activeMediaId,

        infoPanelOpen,

        searchQuery,

        searchFilters: clone(searchFilters),

        inPlaceRefresh: true,

        preservedRouteSelection: true

      },
      
      browserTestsCompleted: false

    };

  }


  // =================================================
  // Destroy
  // ==================================================

  function destroy() {

    if (destroyed) return;

    destroyed = true;

    visible = false;

    renderGeneration++;

    folderEditor?.close("aborted");

    folderEditor = null;
    
    clearFeedback();

    finishResize({ cancelled: true });

    cleanup.clear();

    void disposeScreen();

    selection.clear();

    routeSnapshots.clear();
    
    viewerCollection = null;

    pendingViewerCollection = null;

    viewerSnapshots.clear();
    
    screenSubscribers.clear();

    backHistory.length = 0;

    element.remove();

  }

  if (context.signal) {

    context.signal.addEventListener(

      "abort",

      destroy,

      { once: true }

    );

    cleanup.add(() => {

      context.signal.removeEventListener(

        "abort",

        destroy

      );

    });

  }


  // =================================================
  // Initial render
  // ==================================================

  try {

    startupRoute = resolveStartupNavigation();

    activeNavigation = validateDestination(

      normalizeGalleryNavigation(

        context.navigation

      )

    );
    
    restoreScreenSnapshot(activeNavigation);

    if (activeNavigation.route === "viewer") {

      activeMediaId =
        activeNavigation.parameters.mediaId;

    }
    
    setWindowTitle();

    renderSidebar();

    await renderScreen({

      scrollTop: 0

    });

    checkAbort(context.signal);

  } catch (error) {

    destroy();

    throw error;

  }


  // =================================================
  // Application interface
  // ==================================================

  return Object.freeze({

    element,

    destroy,

    onVisibilityChange,

    onNavigationChange,

    getDiagnostics

  });

}

export default mount;
