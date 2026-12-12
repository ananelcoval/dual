
// ==================================================
// DUAL. — Main Application Controller
// ==================================================

import CONFIG from "./core/config.js";

import profiles, {
  isValidProfile
} from "./core/profiles.js";

import registry from "./core/registry.js";
import commands from "./core/commands.js";
import windows from "./core/windows.js";
import desktop from "./core/desktop.js";
import themes from "./core/themes.js";
import applicationAppearance
  from "./core/application-appearance.js";
import typography from "./core/typography.js";
import media from "./core/media.js";
import time from "./core/time.js";
import sessionLifecycle from "./core/session-lifecycle.js";
import connectivity from "./core/connectivity.js";
import lifecycle from "./core/lifecycle.js";
import sessionAppearance from "./core/session-appearance.js";
import illustrationResolver from "./core/illustration-resolver.js";
import createIdleMonitor from "./core/idle-monitor.js";
import appearanceMedia from "./core/appearance-media.js";
import hostingMediaProvider
  from "./engines/hosting/media-provider.js";
import calendar from "./core/calendar.js";
import notes from "./core/notes.js";
import notifications from "./core/notifications.js";
import systemSettings from "./core/settings-system.js";
import dataLifecycle from "./core/data-lifecycle.js";
import trash from "./core/trash.js";
import {
  initializeHosting,
  destroyHosting,
  getHostingState
} from "./engines/hosting/index.js";

import {
  EVENTS,
  on
} from "./core/events.js";

import {
  createCleanupGroup,
  requireElement
} from "./ui/dom.js";

import createSystemBar from "./ui/system-bar.js";
import createDesktop from "./ui/desktop.js";
import createDock from "./ui/dock.js";
import createFloatingDock from "./ui/floating-dock.js";
import createWindowInterface from "./ui/windows.js";
import createCommandCenter from "./ui/command-center.js";
import createNotificationInterface from "./ui/notifications.js";
import createAppLibrary from "./ui/app-library.js";
import createMobileMenu from "./ui/mobile-menu.js";
import createAppearanceGallery from "./ui/appearance-gallery.js";
import createCalendarWidget from "./ui/widgets/calendar.js";
import createNotesWidget from "./ui/widgets/notes.js";
import createTicketWidget from "./ui/widgets/ticket.js";
import createPolaroidWidget from "./ui/widgets/polaroid.js";
import {

  createSessionScreen,

  breakPhrases

} from "./ui/session-screen.js";

import {

  getFontFamily

} from "./core/typography.js";
// ==================================================
// Configuration
// ==================================================

const ERROR_LOG_LIMIT = 100;

const ERROR_LOG_KEY =
  `${CONFIG.storage.local.namespace}:system/diagnostic-errors`;

const RESPONSIVE_CONFIG = Object.freeze({
  mobileWidth: 600,
  workspaceMargin: 12,
  minimumKeyboardReduction: 100,
  viewportScaleTolerance: 0.05
});

const OVERLAY_NAMES = Object.freeze([
  "commandCenter",
  "notificationInterface",
  "appLibrary",
  "mobileMenu"
]);

const cleanup = createCleanupGroup();

const controllers = {};

let initialized = false;
let initializing = false;
let initializationPromise = null;
let destroyed = false;

let workspaceFrame = null;
let viewportFrame = null;

let errorLog = [];

const viewportAdjustedElements = new Set();

// ==================================================
// Startup status
// ==================================================

function setStartupStatus(message) {
  window.DUAL_STARTUP?.setStatus(message);
}

function ensureStartupActive() {
  if (destroyed) {
    throw new Error(
      "Инициализация DUAL была остановлена."
    );
  }
}

// ==================================================
// Diagnostic error log
// ==================================================

function sanitizeDiagnosticText(value) {

  return String(value ?? "")

    .replace(
      /github_pat_[a-zA-Z0-9_]+/g,
      "[REDACTED_TOKEN]"
    )

    .replace(
      /gh[pousr]_[a-zA-Z0-9_]+/g,
      "[REDACTED_TOKEN]"
    )

    .replace(
      /Bearer\s+[^\s]+/gi,
      "Bearer [REDACTED]"
    )

    .slice(0, 12000);

}

function loadErrorLog() {

  try {

    const raw = localStorage.getItem(
      ERROR_LOG_KEY
    );

    const parsed = raw
      ? JSON.parse(raw)
      : [];

    errorLog = Array.isArray(parsed)
      ? parsed.slice(0, ERROR_LOG_LIMIT)
      : [];

  } catch {

    errorLog = [];

  }

}

function saveErrorLog() {

  try {

    localStorage.setItem(
      ERROR_LOG_KEY,
      JSON.stringify(errorLog)
    );

  } catch {

    // Diagnostic storage failure must not
    // prevent the application from running.

  }

}

function reportError(

  error,

  {
    source = "system",
    filename = null,
    line = null,
    column = null
  } = {}

) {

  const record = {

    timestamp: new Date().toISOString(),

    source,

    profileId: profiles.getActiveId(),

    name: sanitizeDiagnosticText(
      error?.name || "Error"
    ),

    message: sanitizeDiagnosticText(
      error?.message || error
    ),

    stack: sanitizeDiagnosticText(
      error?.stack || ""
    ),

    filename: filename
      ? sanitizeDiagnosticText(filename)
      : null,

    line,

    column

  };

  errorLog.unshift(record);

  errorLog = errorLog.slice(
    0,
    ERROR_LOG_LIMIT
  );

  saveErrorLog();

  console.error(
    "DUAL diagnostic error:",
    record
  );

  return record;

}

function getErrorLog() {

  return JSON.parse(
    JSON.stringify(errorLog)
  );

}

function clearErrorLog({

  confirmed = false

} = {}) {

  if (!confirmed) {

    throw new Error(
      "Требуется подтверждение очистки журнала."
    );

  }

  errorLog = [];

  saveErrorLog();

}

// ==================================================
// Responsive viewport diagnostics
// ==================================================

function getLayoutViewport() {

  return {

    width: Math.max(
      1,
      window.innerWidth
    ),

    height: Math.max(
      1,
      window.innerHeight
    )

  };

}

function getVisualViewport() {

  const layout = getLayoutViewport();

  const viewport = window.visualViewport;

  if (!viewport) {

    return {

      width: layout.width,

      height: layout.height,

      offsetLeft: 0,

      offsetTop: 0,

      scale: 1,

      supported: false

    };

  }

  return {

    width: viewport.width,

    height: viewport.height,

    offsetLeft: viewport.offsetLeft,

    offsetTop: viewport.offsetTop,

    scale: viewport.scale,

    supported: true

  };

}

function isEditableElement(node) {

  if (!(node instanceof HTMLElement)) {
    return false;
  }

  if (node.isContentEditable) {
    return true;
  }

  if (node.matches("textarea")) {
    return !node.disabled && !node.readOnly;
  }

  if (!node.matches("input")) {
    return false;
  }

  if (node.disabled || node.readOnly) {
    return false;
  }

  const excludedTypes = new Set([
    "button",
    "submit",
    "reset",
    "checkbox",
    "radio",
    "range",
    "color",
    "file",
    "hidden",
    "image"
  ]);

  return !excludedTypes.has(node.type);

}

function getResponsiveState() {

  const layout = getLayoutViewport();

  const visual = getVisualViewport();

  const normalScale =

    Math.abs(visual.scale - 1) <=

    RESPONSIVE_CONFIG.viewportScaleTolerance;

  const heightReduction = Math.max(

    0,

    layout.height - visual.height

  );

  const keyboardLikely = Boolean(

    visual.supported &&

    normalScale &&

    heightReduction >=

      RESPONSIVE_CONFIG.minimumKeyboardReduction &&

    isEditableElement(document.activeElement)

  );

  return {

    layout,

    visual,

    mobile:

      layout.width <=

      RESPONSIVE_CONFIG.mobileWidth,

    landscape:

      layout.width > layout.height,

    normalScale,

    keyboardLikely

  };

}

function createDiagnosticReport() {

  const responsive = getResponsiveState();

  return JSON.stringify({

    application: "DUAL.",

    version: CONFIG.app?.version || "1.0.0",

    timestamp: new Date().toISOString(),

    profileId: profiles.getActiveId(),

    initialized,

    initializing,

    viewport: {

      width: responsive.layout.width,

      height: responsive.layout.height,

      devicePixelRatio:
        window.devicePixelRatio,

      visualWidth:
        responsive.visual.width,

      visualHeight:
        responsive.visual.height,

      offsetLeft:
        responsive.visual.offsetLeft,

      offsetTop:
        responsive.visual.offsetTop,

      scale:
        responsive.visual.scale,

      visualViewportSupported:
        responsive.visual.supported,

      mobile:
        responsive.mobile,

      landscape:
        responsive.landscape,

      keyboardLikely:
        responsive.keyboardLikely

    },

    online: navigator.onLine,
    lifecycle: {

      initialized:
        lifecycle.getState().initialized,

      state:
        lifecycle.getState().state,

      workspaceAccessible:
        lifecycle.isWorkspaceAccessible(),

      recoveryRequired:
        lifecycle.getState().recoveryRequired

    },

    connectivity:
      connectivity.getDiagnostics(),

    hosting: {

      ...getHostingState(),

      mediaProvider:
        hostingMediaProvider.getDiagnostics()

    },
    
    sessionScreen: {

      mounted:
        Boolean(controllers.sessionScreen),

      workspaceAccessible:
        canAccessWorkspace(),

      modalOpen:
        isSessionConfirmationOpen()

    },
    
    floatingDock:

      controllers.floatingDock

        ?.getDiagnostics() ?? null,
    
    appearance: {

      initialized:
        sessionAppearance.getState().initialized,

      revision:
        sessionAppearance.getState().revision

    },
    
    applicationAppearance:
      applicationAppearance.getDiagnostics(),

    appearanceMedia:
      appearanceMedia.getDiagnostics(),

    idleMonitor:
      controllers.idleMonitor
        ?.getDiagnostics() ?? null,
    
    dataLifecycle:
      dataLifecycle.getDiagnostics(),

    trash: {
      version: trash.version,
      independentStorage: false
    },

    appearancePatterns: {
      scopes: ["system", "ananel", "milena"]
        .map(scope => {
          const presentation = scope === "system"
            ? sessionAppearance.getSystemPresentation()
            : sessionAppearance.getDesktopPresentation(scope);

          const pattern = scope === "system"
            ? presentation.background?.pattern
            : presentation.pattern;

          return {
            scope,
            appearanceId: presentation.appearanceId,
            source: presentation.source,
            patternId: pattern?.id ?? null,
            opacity: pattern?.opacity ?? null,
            scale: pattern?.scale ?? null,
            density: pattern?.density ?? null,
            backgroundImageGenerated:
              Boolean(
                presentation.patternStyle?.backgroundImage &&
                presentation.patternStyle.backgroundImage !== "none"
              )
          };
        }),

      desktopLayer: (() => {
        const layer = document.querySelector(
          ".desktop-calendar-pattern-layer"
        );

        if (!layer) return null;

        const style = getComputedStyle(layer);

        return {
          hidden: layer.hidden,
          display: style.display,
          opacity: style.opacity,
          width: layer.clientWidth,
          height: layer.clientHeight,
          backgroundImageApplied:
            style.backgroundImage !== "none"
        };
      })()
    },

    errors: getErrorLog()

  }, null, 2);

}

// ==================================================
// Global error handlers
// ==================================================

function installErrorHandlers() {

  const handleError = event => {

    reportError(

      event.error ||

      new Error(
        event.message ||
        "Ошибка JavaScript"
      ),

      {

        source: "global-error",

        filename: event.filename,

        line: event.lineno,

        column: event.colno

      }

    );

  };

  const handleRejection = event => {

    reportError(

      event.reason,

      {
        source: "unhandled-rejection"
      }

    );

  };

  window.addEventListener(
    "error",
    handleError
  );

  window.addEventListener(
    "unhandledrejection",
    handleRejection
  );

  cleanup.add(() => {

    window.removeEventListener(
      "error",
      handleError
    );

    window.removeEventListener(
      "unhandledrejection",
      handleRejection
    );

  });

}

// ==================================================
// Application manifests
//
// Development applications are registered but
// cannot be opened until their modules are ready.
// ==================================================

const APPLICATIONS = [

  // ------------------------------------------------
  // Settings
  // ------------------------------------------------

  {

    id: "settings",

    name: "Настройки",

    category: "system",

    icon: "settings",

    color: "primary",

    profiles: ["*"],

    status: "available",

    entry: "apps/settings/index.js",

    navigation: {

      defaultRoute: "overview",

      routes: [

        {

          id: "overview",

          title: "Настройки",

          parameters: []

        },

        {

          id: "section",

          title: "Раздел настроек",

          visible: false,

          parameters: [

            "section",

            "subsection",

            "source"

          ]

        }

      ]

    },

    keywords: [

      "темы",

      "персонализация",

      "диагностика",

      "github"

    ],

    desktop: {

      visible: false,

      pinned: false

    },

    dock: {

      pinned: false

    }

  },

  // ------------------------------------------------
  // SÓLE
  // ------------------------------------------------

  {

    id: "sole",

    name: "SÓLE",

    category: "business",

    icon: "package",

    color: "#5C1616",

    profiles: ["ananel"],

    status: "development",

    entry: "apps/sole/index.js",

    desktop: {

      visible: true,

      pinned: true,

      order: 10

    },

    dock: {

      pinned: true,

      order: 10

    }

  },

  // ------------------------------------------------
  // EXTRA
  // ------------------------------------------------

  {

    id: "extra",

    name: "EXTRA",

    category: "business",

    icon: "gift",

    color: "#5F3F52",

    profiles: ["ananel"],

    status: "development",

    entry: "apps/extra/index.js",

    desktop: {

      visible: true,

      pinned: true,

      order: 20

    },

    dock: {

      pinned: true,

      order: 20

    }

  },

  // ------------------------------------------------
  // Gallery
  // ------------------------------------------------

  {

    id: "gallery",

    name: "Gallery",

    shortName: "Gallery",

    description:
      "Библиотека изображений и фотохостинг DUAL",

    version: "1.0.0",

    category: "media",

    icon: "gallery",

    color: "#244B54",

    profiles: ["ananel", "milena"],

    status: "available",

    developmentStage: "development",

    lifecycle: "active",

    entry: "apps/gallery/index.js",

    keywords: [

      "gallery",

      "галерея",

      "фото",

      "фотографии",

      "изображения",

      "фотохостинг",

      "хостинг",

      "github",

      "загрузка",

      "папки",

      "медиатека",

      "bbcode",

      "ссылки"

    ],

    desktop: {

      kind: "application",

      visible: true,

      pinned: true,

      order: 30

    },

    dock: {

      pinned: true,

      order: 30

    },

    window: {

      width: 1100,

      height: 760,

      resizable: true,

      maximizable: true,

      singleton: true

    },

    navigation: {

      defaultRoute: "home",

      routes: [

        {

          id: "home",

          title: "Главная",

          parameters: ["source"]

        },

        {

          id: "all",

          title: "Все изображения",

          parameters: ["source"]

        },

        {

          id: "favorites",

          title: "Избранное",

          parameters: ["source"]

        },

        {

          id: "unfiled",

          title: "Без папки",

          parameters: ["source"]

        },

        {

          id: "folder",

          title: "Папка",

          visible: false,

          parameters: [

            "folderId",

            "source"

          ]

        },

        {

          id: "viewer",

          title: "Просмотр изображения",

          visible: false,

          parameters: [

            "mediaId",

            "folderId",

            "source"

          ]

        },

        {

          id: "import",

          title: "Импорт",

          visible: false,

          parameters: [

            "folderId",

            "draftId",

            "source"

          ]

        },

        {

          id: "uploading",

          title: "Очередь загрузки",

          parameters: [

            "batchId",

            "source"

          ]

        },

        {

          id: "drafts",

          title: "Черновики импорта",

          parameters: ["source"]

        },

        {

          id: "search",

          title: "Поиск",

          visible: false,

          parameters: [

            "query",

            "folderId",

            "source"

          ]

        },

        {

          id: "archive",

          title: "Архив",

          parameters: [

            "folderId",

            "source"

          ]

        },

        {

          id: "storage",

          title: "Хранилища",

          parameters: [

            "storageId",

            "section",

            "source"

          ]

        },

        {

          id: "settings",

          title: "Настройки",

          parameters: [

            "section",

            "source"

          ]

        }

      ]

    },

    dependencies: {

      requiredApps: [],

      optionalApps: [],

      services: [

        "hosting",

        "storage"

      ]

    },

    data: {

      schemaVersion: 1,

      visibility: "mixed",

      stores: [],

      preserveHistory: true,

      preserveUnknownFields: true,

      supportsExport: false,

      supportsImport: false

    },

    integrations: {

      quickCapture: false,

      globalSearch: false,

      notifications: false,

      calendar: false,

      notes: false,

      compass: false,

      timers: false,

      history: false,

      offline: false,

      synchronization: false,

      diagnostics: false,

      sources: []

    }

  },

  // ------------------------------------------------
  // BBCode
  // ------------------------------------------------

  {

    id: "bbcode",

    name: "Генератор BBCode",

    shortName: "BBCode",

    category: "utilities",

    icon: "code",

    color: "tertiary",

    profiles: ["ananel"],

    status: "development",

    entry: "apps/bbcode/index.js",

    desktop: {

      kind: "tool",

      visible: false,

      pinned: false,

      order: 40

    },

    dock: {

      pinned: false,

      order: 40

    }

  },

  // ------------------------------------------------
  // Deliveries
  // ------------------------------------------------

  {

    id: "deliveries",

    name: "Доставки",

    category: "business",

    icon: "package",

    color: "secondary",

    profiles: ["ananel"],

    status: "development",

    entry: "apps/deliveries/index.js",

    desktop: {

      kind: "tool",

      visible: false,

      pinned: false,

      order: 50

    },

    dock: {

      pinned: false,

      order: 50

    }

  },

  // ------------------------------------------------
  // Contacts
  // ------------------------------------------------

  {

    id: "contacts",

    name: "Контакты",

    category: "productivity",

    icon: "users",

    color: "accent",

    profiles: ["*"],

    status: "planned",

    entry: "apps/contacts/index.js",

    desktop: {

      visible: true,

      pinned: false,

      order: 60

    }

  },

  // ------------------------------------------------
  // Calendar
  // ------------------------------------------------

  {

    id: "calendar",

    name: "Календарь",

    category: "productivity",

    icon: "calendar",

    color: "primary",

    profiles: ["*"],

    status: "development",

    entry: "apps/calendar/index.js",

    navigation: {

      defaultRoute: "month",

      routes: [

        {

          id: "month",

          title: "Календарь",

          parameters: [

            "date",

            "source"

          ]

        },

        {

          id: "event",

          title: "Событие",

          visible: false,

          parameters: [

            "eventId",

            "eventScope",

            "occurrenceDate",

            "date",

            "source"

          ]

        },

        {

          id: "create",

          title: "Новое событие",

          visible: false,

          parameters: [

            "date",

            "source"

          ]

        }

      ]

    },

    desktop: {

      visible: true,

      pinned: true,

      order: 70

    }

  },

  // ------------------------------------------------
  // Notes
  // ------------------------------------------------

  {

    id: "notes",

    name: "Записки",

    category: "productivity",

    icon: "note",

    color: "accent",

    profiles: ["*"],

    status: "development",

    entry: "apps/notes/index.js",

    navigation: {

      defaultRoute: "browse",

      routes: [

        {

          id: "browse",

          title: "Все записки",

          parameters: ["source"]

        },

        {

          id: "view",

          title: "Просмотр записки",

          visible: false,

          parameters: [

            "noteId",

            "noteScope",

            "source"

          ]

        },

        {

          id: "edit",

          title: "Редактирование записки",

          visible: false,

          parameters: [

            "noteId",

            "noteScope",

            "source"

          ]

        },

        {

          id: "create",

          title: "Новая записка",

          visible: false,

          parameters: ["source"]

        }

      ]

    },

    desktop: {

      visible: true,

      pinned: true,

      order: 80

    }

  }

];

// --------------------------------------------------
// Register application manifests
// --------------------------------------------------

function registerApplications() {

  const missing = APPLICATIONS.filter(

    app => !registry.hasApp(app.id)

  );

  if (missing.length) {

    registry.registerApps(missing);

  }

}

// ==================================================
// Notification helpers
// ==================================================

async function notifyDevelopment(

  appId,

  profileId = profiles.getActiveId()

) {

  const app = registry.getApp(appId);

  await notifications.notify({

    title: app?.name || "Приложение",

    message:

      "Интерфейс приложения находится в разработке.",

    type: "info",

    source: "system",

    profileId,

    dedupeKey: `development-${appId}`

  });

}

// ==================================================
// Overlay coordination
// ==================================================


// --------------------------------------------------
// Appearance gallery navigation
// --------------------------------------------------

let appearanceGalleryQueue = Promise.resolve();

function enqueueAppearanceGallery(operation) {
  const result =
    appearanceGalleryQueue.then(operation);

  appearanceGalleryQueue = result.catch(error => {
    reportError(error, {
      source: "appearance-gallery-navigation"
    });
  });

  return result;
}

function closeAppearanceGallery() {
  return enqueueAppearanceGallery(async () => {
    const gallery = controllers.appearanceGallery;

    if (!gallery?.isOpen()) {
      return false;
    }

    return gallery.close({
      force: true
    });
  });
}

function openAppearanceGallery(options = {}) {
  if (!canUseWorkspaceNavigation()) {
    return Promise.resolve(false);
  }

  return enqueueAppearanceGallery(async () => {
    const gallery = controllers.appearanceGallery;

    if (
      !gallery ||
      !canUseWorkspaceNavigation()
    ) {
      return false;
    }

    closeOverlays("appearanceGallery");

    const opened = await gallery.open(options);

    if (!canUseWorkspaceNavigation()) {
      await gallery.close({
        force: true
      });

      return false;
    }

    scheduleViewportUpdate();

    return opened;
  });
}

// --------------------------------------------------
// Overlay coordination
// --------------------------------------------------

function closeOverlays(except = null) {
  for (const name of OVERLAY_NAMES) {
    if (name === except) continue;

    controllers[name]?.close({
      restoreFocus: false,
      force: true
    });
  }

  if (except !== "appearanceGallery") {
    void closeAppearanceGallery().catch(() => {
      // The navigation queue records the error.
    });
  }

  controllers.systemBar?.closeWorkspaceMenu();

  controllers.floatingDock?.collapse();

  scheduleViewportUpdate();
}

// ==================================================
// Application navigation
// ==================================================

function normalizeApplicationNavigation(

  appId,

  options = {}

) {

  // Explicit requests already use the
  // common navigation contract.

  if (

    Object.hasOwn(options, "route") ||

    Object.hasOwn(options, "parameters")

  ) {

    return options;

  }

  let route = null;

  const parameters = {};

  function copyParameters(keys) {

    for (const key of keys) {

      if (options[key] !== undefined) {

        parameters[key] = options[key];

      }

    }

  }

  switch (appId) {

    case "calendar":

      if (options.mode === "create") {

        route = "create";

        copyParameters([

          "date",

          "source"

        ]);

      } else if (

        options.mode === "event" ||

        options.eventId

      ) {

        route = "event";

        copyParameters([

          "eventId",

          "eventScope",

          "occurrenceDate",

          "date",

          "source"

        ]);

      } else if (

        options.date ||

        options.mode === "browse"

      ) {

        route = "month";

        copyParameters([

          "date",

          "source"

        ]);

      }

      break;

    case "notes":

      if (options.mode === "create") {

        route = "create";

        copyParameters([

          "source"

        ]);

      } else if (options.mode === "edit") {

        route = "edit";

        copyParameters([

          "noteId",

          "noteScope",

          "source"

        ]);

      } else if (

        options.mode === "view" ||

        options.noteId

      ) {

        route = "view";

        copyParameters([

          "noteId",

          "noteScope",

          "source"

        ]);

      } else if (options.mode === "browse") {

        route = "browse";

        copyParameters([

          "source"

        ]);

      }

      break;

    case "settings":

      if (options.section) {

        route = "section";

        copyParameters([

          "section",

          "subsection",

          "source"

        ]);

      }

      break;

  }

  // Without a new navigation request,
  // preserve the existing singleton route.

  if (route === null) {

    return options;

  }

  return {

    ...options,

    route,

    parameters

  };

}

// --------------------------------------------------
// Open an application
// --------------------------------------------------

async function openApplication(

  appId,

  options = {}

) {

    if (!canUseWorkspaceNavigation()) {

    return null;

  }

  if (

    !options ||

    typeof options !== "object" ||

    Array.isArray(options)

  ) {

    throw new Error(

      "Некорректные параметры открытия приложения."

    );

  }

  // Compatibility with legacy Hosting navigation.
  // Hosting Engine identifiers remain unchanged.

  if (

    appId === "hosting" &&

    registry.hasApp("gallery")

  ) {

    appId = "gallery";

  }

  const app = registry.getApp(appId);

  if (!app) {

    throw new Error(

      `Приложение не зарегистрировано: ${appId}`

    );

  }

  const {

    profileId: targetProfile =
      profiles.getActiveId(),

    ...applicationOptions

  } = options;

  if (!isValidProfile(targetProfile)) {

    throw new Error(

      "Выбранное пространство недоступно."

    );

  }

  const availability = registry.getAppAvailability(

    appId,

    targetProfile

  );

  if (!availability.available) {

    if (

      availability.reason === "APP_NOT_AVAILABLE" &&

      app.status === "development"

    ) {

      closeOverlays();

      await notifyDevelopment(

        appId,

        targetProfile

      );

      return null;

    }

    throw new Error(

      `Приложение недоступно: ${availability.reason}`

    );

  }

  const request = normalizeApplicationNavigation(

    appId,

    applicationOptions

  );

  // Validate navigation before switching
  // to another workspace.

  registry.resolveAppNavigation(

    appId,

    {

      profileId: targetProfile,

      route: request.route ?? null,

      parameters: request.parameters ?? {}

    }

  );

  closeOverlays();

  if (targetProfile !== profiles.getActiveId()) {

    await profiles.setActive(targetProfile);

  }

  if (

    !canUseWorkspaceNavigation() ||

    profiles.getActiveId() !== targetProfile

  ) {

    return null;

  }

  const windowInterface =
    controllers.windowInterface;

  if (!windowInterface) {

    throw new Error(

      "Система окон ещё не готова."

    );

  }

  const result = windowInterface.openApplication(

    appId,

    request

  );

  scheduleViewportUpdate();

  return result;

}

function openSettings(options = {}) {
  if (!canUseWorkspaceNavigation()) {
    return null;
  }

  return openApplication(
    "settings",
    options
  );
}

function openCalendar(options = {}) {

  return openApplication(

    "calendar",

    options

  );

}

function openNotes(options = {}) {

  return openApplication(

    "notes",

    options

  );

}

// ==================================================
// System navigation
// ==================================================

function openLibrary(options = {}) {

  if (!canUseWorkspaceNavigation()) return;

  closeOverlays("appLibrary");

  controllers.appLibrary?.open(options);

  scheduleViewportUpdate();

}

function openCommandCenter(options = {}) {

  if (!canUseWorkspaceNavigation()) return;

  closeOverlays("commandCenter");

  controllers.commandCenter?.open(options);

  scheduleViewportUpdate();

}

function openNotifications() {

  if (!canUseWorkspaceNavigation()) return;

  closeOverlays("notificationInterface");

  controllers.notificationInterface?.open();

  scheduleViewportUpdate();

}

function openMobileMenu() {

  if (!canUseWorkspaceNavigation()) return;

  const menu = controllers.mobileMenu;

  if (!menu) return;

  if (menu.isOpen()) {

    menu.close();

    scheduleViewportUpdate();

    return;

  }

  closeOverlays("mobileMenu");

  menu.open();

  scheduleViewportUpdate();

}

function showDesktop() {

  if (!canUseWorkspaceNavigation()) return;

  closeOverlays();

  controllers.windowInterface?.showDesktop();

  scheduleViewportUpdate();

}

// ==================================================
// Notification action routing
// ==================================================

async function handleNotificationAction(

  action,

  notification

) {
  if (!canUseWorkspaceNavigation()) {

    return null;

  }
  if (

    !action ||

    typeof action !== "object" ||

    Array.isArray(action)

  ) {

    throw new Error(

      "Некорректное действие уведомления."

    );

  }

  const notificationProfile =
    notification?.profileId;

  const targetProfile =

    action.profileId ??

    action.options?.profileId ??

    (

      notificationProfile &&

      notificationProfile !== "shared" &&

      notificationProfile !== "system"

        ? notificationProfile

        : profiles.getActiveId()

    );

  if (!isValidProfile(targetProfile)) {

    throw new Error(

      "Пространство уведомления недоступно."

    );

  }

  switch (action.type) {

    // ----------------------------------------------
    // Open application
    // ----------------------------------------------

    case "open-app": {

      if (

        typeof action.appId !== "string" ||

        !action.appId.trim()

      ) {

        throw new Error(

          "Не указано приложение уведомления."

        );

      }

      const options = action.options ?? {};

      if (

        typeof options !== "object" ||

        Array.isArray(options)

      ) {

        throw new Error(

          "Некорректные параметры уведомления."

        );

      }

      const request = {

        ...options,

        profileId: targetProfile

      };

      if (Object.hasOwn(action, "route")) {

        request.route = action.route;

      }

      if (Object.hasOwn(action, "parameters")) {

        request.parameters = action.parameters;

      }

      return openApplication(

        action.appId,

        request

      );

    }

    // ----------------------------------------------
    // Execute system command
    // ----------------------------------------------

    case "command": {

      if (

        typeof action.commandId !== "string" ||

        !action.commandId.trim()

      ) {

        throw new Error(

          "Не указана команда уведомления."

        );

      }

      const command = commands.get(

        action.commandId

      );

      if (!command) {

        throw new Error(

          "Команда уведомления не найдена."

        );

      }

      const args = action.args ?? {};

      if (

        typeof args !== "object" ||

        Array.isArray(args)

      ) {

        throw new Error(

          "Некорректные аргументы команды."

        );

      }

      const availability = commands.getAvailability(

        action.commandId,

        {

          profileId: targetProfile,

          automated: false

        }

      );

      if (!availability.available) {

        throw new Error(

          `Команда недоступна: ${availability.reason}`

        );

      }

      // Notifications must never implicitly
      // confirm destructive actions.

      if (command.requiresConfirmation) {

        throw new Error(

          command.confirmationMessage ||

          "Команда требует отдельного подтверждения."

        );

      }

      if (targetProfile !== profiles.getActiveId()) {

        await profiles.setActive(targetProfile);

      }

      if (

        destroyed ||

        profiles.getActiveId() !== targetProfile

      ) {

        return null;

      }

      // Recheck after asynchronous workspace switch.

      const currentAvailability =

        commands.getAvailability(

          action.commandId,

          {

            profileId: targetProfile,

            automated: false

          }

        );

      if (!currentAvailability.available) {

        throw new Error(

          `Команда недоступна: ${currentAvailability.reason}`

        );

      }

      return commands.execute(

        action.commandId,

        {

          args,

          profileId: targetProfile,

          confirmed: false,

          automated: false,

          source: "notification"

        }

      );

    }

    default:

      throw new Error(

        `Неизвестное действие уведомления: ${action.type}`

      );

  }

}

// ==================================================
// Clipboard helper
// ==================================================

async function copyDiagnosticReport() {

  const report = createDiagnosticReport();

  if (

    !navigator.clipboard ||

    typeof navigator.clipboard.writeText !==
      "function"

  ) {

    throw new Error(

      "Буфер обмена недоступен. " +

      "Отчёт можно получить через " +

      "DUAL.diagnostics.createReport()."

    );

  }

  await navigator.clipboard.writeText(report);

}

// ==================================================
// System commands
// ==================================================

function registerSystemCommands() {

  const definitions = [

    {

      id: "system.show-desktop",

      title: "Показать рабочий стол",

      description: "Свернуть открытые окна",

      category: "navigation",

      icon: "home",

      profiles: ["*"],

      keywords: [

        "desktop",

        "рабочий стол"

      ],

      execute: showDesktop

    },

    {

      id: "system.open-library",

      title: "Библиотека приложений",

      category: "navigation",

      icon: "grid",

      profiles: ["*"],

      execute: () => openLibrary()

    },

    {

      id: "system.open-notifications",

      title: "Открыть уведомления",

      category: "navigation",

      icon: "bell",

      profiles: ["*"],

      execute: openNotifications

    },

    {

      id: "system.switch-ananel",

      title: "Переключиться на ananel.",

      category: "system",

      icon: "refresh",

      profiles: ["*"],

      isEnabled: ({ profileId }) =>

        profileId !== "ananel",

      execute: () =>

        profiles.setActive("ananel")

    },

    {

      id: "system.switch-milena",

      title: "Переключиться на milena.",

      category: "system",

      icon: "refresh",

      profiles: ["*"],

      isEnabled: ({ profileId }) =>

        profileId !== "milena",

      execute: () =>

        profiles.setActive("milena")

    },

    {

      id: "system.edit-desktop",

      title: "Редактировать рабочий стол",

      category: "action",

      icon: "edit",

      profiles: ["*"],

      execute: () =>

        controllers.desktop?.beginEdit()

    },

    {

      id: "system.copy-diagnostics",

      title: "Скопировать отчёт диагностики",

      category: "system",

      icon: "code",

      profiles: ["*"],

      keywords: [

        "ошибки",

        "тесты",

        "диагностика",

        "report"

      ],

      execute: copyDiagnosticReport

    }
  ];

  if (
    CONFIG.appearance.enabled &&
    CONFIG.appearance.gallery.enabled
  ) {
    definitions.push({
      id: "system.open-appearance",

      title: "Персонализация",

      description:
        "Оформления, коллекции и системные экраны",

      category: "system",

      icon: "settings",

      profiles: ["*"],

      keywords: [
        "оформление",
        "темы",
        "цвета",
        "полароид",
        "персонализация",
        "календарь"
      ],

      isEnabled: () =>
        Boolean(controllers.appearanceGallery),

      execute: () =>
        openAppearanceGallery()
    });
  }

    if (CONFIG.sessionInterface.enabled) {

    definitions.push(

      {

        id: "system.session-lock",

        title: "Перерыв",

        description:
          "Временно закрыть рабочее пространство",

        category: "system",

        icon: "lock",

        profiles: ["*"],

        keywords: [
          "перерыв",
          "обед",
          "кофе"
        ],

        isEnabled: () =>
          canUseWorkspaceNavigation(),

        execute:
          requestSessionLock

      },

      {

        id: "system.end-session",

        title: "Завершить сессию",

        description:
          "Завершить текущую сессию",

        category: "system",

        icon: "logout",

        profiles: ["*"],

        keywords: [
          "сессия",
          "выход"
        ],

        isEnabled: () =>

          canUseWorkspaceNavigation() &&

          Boolean(
            lifecycle.getState().session
          ),

        execute:
          requestSessionEnd

      },

      {

        id: "system.end-working-day",

        title: "Завершить рабочий день",

        description:
          "Завершить текущий рабочий цикл",

        category: "system",

        icon: "moon",

        profiles: ["*"],

        keywords: [
          "рабочий день",
          "завершение"
        ],

        isEnabled: () =>

          canUseWorkspaceNavigation() &&

          Boolean(
            lifecycle.getState().workingDay
          ),

        execute:
          requestWorkingDayEnd

      },

      {

        id: "system.connection-auto",

        title: "Режим AUTO",

        category: "system",

        icon: "refresh",

        profiles: ["*"],

        isEnabled: () =>

          canUseWorkspaceNavigation() &&

          connectivity.getMode() !==
            connectivity.modes.AUTO,

        execute: () =>

          requestConnectionModeChange(
            connectivity.modes.AUTO
          )

      },

      {

        id: "system.connection-offline",

        title: "Режим OFFLINE",

        category: "system",

        icon: "refresh",

        profiles: ["*"],

        isEnabled: () =>

          canUseWorkspaceNavigation() &&

          connectivity.getMode() !==
            connectivity.modes.OFFLINE,

        execute: () =>

          requestConnectionModeChange(
            connectivity.modes.OFFLINE
          )

      }

    );

  }

  const protectedDefinitions =

    definitions.map(definition => {

      const originalExecute =
        definition.execute;

      const originalIsEnabled =
        definition.isEnabled;

      return {

        ...definition,

        isEnabled: context => {

          if (!canUseWorkspaceNavigation()) {

            return false;

          }

          return originalIsEnabled

            ? originalIsEnabled(context)

            : true;

        },

        execute: (...args) => {

          if (!canUseWorkspaceNavigation()) {

            return null;

          }

          return originalExecute(...args);

        }

      };

    });

  commands.registerMany(
    protectedDefinitions
  );


}

// ==================================================
// Initialize system core
// ==================================================

async function initializeCore() {

  setStartupStatus(

    "Загрузка пространств…"

  );

  await profiles.initialize();

  ensureStartupActive();

  setStartupStatus(

    "Применение цветовой темы…"

  );

  await themes.initialize();

  ensureStartupActive();

  // Independent application appearance

  if (

    CONFIG.applicationAppearance?.enabled &&

    CONFIG.features?.applicationAppearance

  ) {

    setStartupStatus(

      "Загрузка оформления приложений…"

    );

    try {

      await applicationAppearance.initialize();

    } catch (error) {

      // Appearance storage failure must not
      // prevent the workspace from opening.
      // Factory palettes remain available.

      reportError(error, {

        source: "application-appearance-initialization"

      });

    }

    ensureStartupActive();

  }

  setStartupStatus(

    "Загрузка типографики…"

  );

  await typography.initialize();

  ensureStartupActive();

  setStartupStatus(

    "Настройка системного времени…"

  );

  await time.initialize();

  ensureStartupActive();

  // Restore the persistent working cycle.
  //
  // Initialization must not implicitly create
  // or terminate working days and sessions.

  if (

    CONFIG.time.workingDay.enabled &&

    CONFIG.sessions.enabled

  ) {

    setStartupStatus(

      "Восстановление рабочего дня и сессии…"

    );

    await sessionLifecycle.initialize();

    ensureStartupActive();

  }
  // ------------------------------------------------
  // Connectivity
  // ------------------------------------------------

  if (CONFIG.connectivity.enabled) {

    setStartupStatus(

      "Восстановление режима подключения…"

    );

    await connectivity.initialize();

    ensureStartupActive();

  }

  // ------------------------------------------------
  // Independent system appearance
  // ------------------------------------------------

  if (CONFIG.appearance.enabled) {

    setStartupStatus(

      "Загрузка системного оформления…"

    );

    await sessionAppearance.initialize();

    ensureStartupActive();

  }

  // ------------------------------------------------
  // Illustration resolver
  // ------------------------------------------------

  if (

    CONFIG.illustrations.enabled &&

    CONFIG.appearance.enabled

  ) {

    setStartupStatus(

      "Подготовка иллюстраций…"

    );

    illustrationResolver.initialize();

    ensureStartupActive();

    try {

      hostingMediaProvider.initialize();

    } catch (error) {

      reportError(error, {
        source: "hosting-media-provider-initialization"
      });

    }

    ensureStartupActive();

  }

  // ------------------------------------------------
  // System lifecycle
  // ------------------------------------------------

  if (CONFIG.lifecycle.enabled) {

    setStartupStatus(

      "Восстановление системного состояния…"

    );

    try {

      await lifecycle.initialize();

    } catch (error) {

      // The session interface can present
      // recovery controls for lifecycle errors.

      reportError(error, {

        source: "lifecycle-initialization"

      });

      if (

        !CONFIG.sessionInterface.enabled ||

        lifecycle.getState().state !==
          lifecycle.states.ERROR

      ) {

        throw error;

      }

    }

    ensureStartupActive();

  }

  setStartupStatus(

    "Загрузка реестра приложений…"

  );

  registerApplications();

  setStartupStatus(

    "Восстановление рабочего стола…"

  );

  await desktop.initialize();

  ensureStartupActive();

  setStartupStatus(

    "Подготовка системы окон…"

  );

  await windows.initialize();

  ensureStartupActive();

  setStartupStatus(

    "Загрузка уведомлений…"

  );

  await notifications.initialize();

  ensureStartupActive();

  setStartupStatus(

    "Загрузка календаря…"

  );

  await calendar.initialize();

  ensureStartupActive();

  setStartupStatus(

    "Загрузка записок…"

  );

  await notes.initialize();

  ensureStartupActive();

  setStartupStatus(

    "Подготовка фотографий…"

  );

  await media.initialize();

  ensureStartupActive();

  if (
    CONFIG.appearance.enabled &&
    CONFIG.illustrations.enabled
  ) {
    setStartupStatus(
      "Подключение календарных фотографий…"
    );

    appearanceMedia.initialize();

    ensureStartupActive();
  }

}
// ==================================================
// Workspace access gate
// ==================================================

// This is a visual interface gate.
//
// It does not implement authentication
// or protect stored data from developer tools.

let workspaceGateRoot = null;

let workspaceAccess = false;

let workspaceGateObserver = null;

const workspaceGateElements = new Map();

function canAccessWorkspace() {

  if (destroyed) {

    return false;

  }

  if (!CONFIG.sessionInterface.enabled) {

    return true;

  }

  return (

    workspaceAccess &&

    lifecycle.isWorkspaceAccessible()

  );

}

function initializeWorkspaceGate(root) {

  workspaceGateRoot = root;

  workspaceAccess = false;

  for (const element of root.children) {

    if (

      element.classList.contains(
        "dual-session-root"
      )

    ) {

      continue;

    }

    workspaceGateElements.set(

      element,

      {

        display:

          element.style.getPropertyValue(
            "display"
          ),

        displayPriority:

          element.style.getPropertyPriority(
            "display"
          ),

        inert:

          element.inert === true,

        ariaHidden:

          element.getAttribute(
            "aria-hidden"
          )

      }

    );

  }

  applyWorkspaceGate();

  cleanup.add(() => {

    workspaceGateObserver?.disconnect();

    workspaceGateObserver = null;

    workspaceGateElements.clear();

    workspaceGateRoot = null;

    workspaceAccess = false;

  });

}

function isSessionConfirmationOpen() {

  return Boolean(

    controllers.sessionScreen
      ?.element

      ?.dataset.modalOpen === "true"

  );

}

function restoreWorkspaceElement(
  element,
  original
) {

  if (original.display) {

    element.style.setProperty(

      "display",

      original.display,

      original.displayPriority

    );

  } else {

    element.style.removeProperty(
      "display"
    );

  }

}

function applyWorkspaceGate() {

  if (

    destroyed ||

    !workspaceGateRoot

  ) {

    return;

  }

  const accessible =
    canAccessWorkspace();

  const confirmationOpen =
    isSessionConfirmationOpen();

  for (const [element, original] of

    workspaceGateElements

  ) {

    if (!element.isConnected) {

      continue;

    }

    if (
      !accessible ||
      (
        confirmationOpen &&
        element === controllers.appearanceGallery?.element
      )
    ) {

      element.style.setProperty(

        "display",

        "none",

        "important"

      );

      element.inert = true;

      element.setAttribute(

        "aria-hidden",

        "true"

      );

      continue;

    }

    restoreWorkspaceElement(

      element,

      original

    );

    element.inert =

      confirmationOpen ||

      original.inert;

    if (confirmationOpen) {

      element.setAttribute(

        "aria-hidden",

        "true"

      );

    } else if (

      original.ariaHidden === null

    ) {

      element.removeAttribute(

        "aria-hidden"

      );

    } else {

      element.setAttribute(

        "aria-hidden",

        original.ariaHidden

      );

    }

  }

  workspaceGateRoot.dataset.workspaceAccessible =

    String(accessible);

  workspaceGateRoot.dataset.sessionModalOpen =

    String(confirmationOpen);

  if (accessible && !confirmationOpen) {

    scheduleWorkspaceUpdate();

    scheduleViewportUpdate();

  }

}

function setWorkspaceAccess(accessible) {

  const previous =
    workspaceAccess;

  workspaceAccess =
    accessible === true;

  if (previous && !workspaceAccess) {

    closeOverlays();

    restoreViewportElements();

  }

  applyWorkspaceGate();

  synchronizeIdleMonitor();

}

function synchronizeWorkspaceGate() {

  if (

    destroyed ||

    !CONFIG.sessionInterface.enabled ||

    !workspaceGateRoot

  ) {

    return;

  }

  setWorkspaceAccess(

    lifecycle.isWorkspaceAccessible()

  );

}

function installWorkspaceGateMonitoring() {

  const element =

    controllers.sessionScreen?.element;

  if (

    !element ||

    typeof MutationObserver !== "function"

  ) {

    return;

  }

  workspaceGateObserver?.disconnect();

  workspaceGateObserver =

    new MutationObserver(() => {

      applyWorkspaceGate();

    });

  workspaceGateObserver.observe(

    element,

    {

      attributes: true,

      attributeFilter: [

        "data-modal-open",

        "data-session-screen",

        "hidden"

      ]

    }

  );

}

function canUseWorkspaceNavigation() {

  return (

    canAccessWorkspace() &&

    !isSessionConfirmationOpen()

  );

}

// ==================================================
// Automatic session break
// ==================================================

function synchronizeIdleMonitor() {
  const monitor = controllers.idleMonitor;

  if (!monitor) return;

  if (
    !destroyed &&
    lifecycle.isWorkspaceAccessible()
  ) {
    monitor.resume();

  } else {
    monitor.pause();
  }
}

function initializeIdleMonitor() {
  const settings =
    CONFIG.sessionInterface.breakScreen.automatic;

  if (
    !CONFIG.sessionInterface.enabled ||
    !CONFIG.sessionInterface.breakScreen.enabled ||
    !CONFIG.features.automaticSessionBreak ||
    !settings?.enabled
  ) {
    return;
  }

  controllers.idleMonitor = createIdleMonitor({

    enabled: settings.enabled,

    timeoutMinutes:
      settings.inactivityMinutes,

    canLock: () => {
      const state = lifecycle.getState();

      return Boolean(
        !destroyed &&
        canUseWorkspaceNavigation() &&
        state.session?.id &&
        !state.transitioning &&
        !state.recoveryRequired &&
        !controllers.appearanceGallery?.isOpen() &&
        !controllers.desktop?.element
          ?.classList.contains("is-editing") &&
        sessionAppearance.getState()
          .pendingOperations === 0 &&
        dataLifecycle.getDiagnostics()
          .pendingOperations === 0
      );
    },

    onIdle: async () => {
      const state = lifecycle.getState();

      if (
        !canUseWorkspaceNavigation() ||
        !state.session?.id ||
        state.transitioning ||
        state.recoveryRequired ||
        controllers.appearanceGallery?.isOpen() ||
        controllers.desktop?.element
          ?.classList.contains("is-editing") ||
        sessionAppearance.getState()
          .pendingOperations > 0 ||
        dataLifecycle.getDiagnostics()
          .pendingOperations > 0
      ) {
        return false;
      }

      await lifecycle.lock({
        sessionId: state.session.id,
        confirmed: true,
        operationId: lifecycle.createOperationId()
      });

      return (
        lifecycle.getState().state ===
        lifecycle.states.LOCKED
      );
    },

    onError: error => {
      reportError(error, {
        source: "idle-monitor"
      });
    }

  });

  controllers.idleMonitor.initialize();

  subscribe(
    EVENTS.LIFECYCLE_STATE_CHANGED,
    synchronizeIdleMonitor
  );

  subscribe(
    EVENTS.LIFECYCLE_TRANSITION_COMPLETED,
    synchronizeIdleMonitor
  );

  subscribe(
    EVENTS.LIFECYCLE_TRANSITION_FAILED,
    synchronizeIdleMonitor
  );

  synchronizeIdleMonitor();
}

// ==================================================
// Session controls
// ==================================================

function requestSessionLock() {

  if (!canUseWorkspaceNavigation()) {

    return null;

  }

  closeOverlays();

  return controllers.sessionScreen

    ?.requestLock();

}

function requestSessionEnd() {

  if (!canUseWorkspaceNavigation()) {

    return null;

  }

  closeOverlays();

  return controllers.sessionScreen

    ?.requestSessionEnd();

}

function requestWorkingDayEnd() {

  if (!canUseWorkspaceNavigation()) {

    return null;

  }

  closeOverlays();

  return controllers.sessionScreen

    ?.requestWorkingDayEnd();

}

function requestConnectionModeChange(mode) {

  if (!canUseWorkspaceNavigation()) {

    return null;

  }

  closeOverlays();

  return controllers.sessionScreen

    ?.requestConnectionModeChange(mode);

}

// ==================================================
// Create interface
// ==================================================

function initializeInterface(root) {

  const onError = error =>

    reportError(error, {

      source: "interface"

    });

  setStartupStatus(

    "Сборка рабочего стола…"

  );

  // ------------------------------------------------
  // Desktop
  // ------------------------------------------------

  controllers.desktop = createDesktop({

    onOpenApplication: openApplication,

    onOpenLibrary: openLibrary,

    onError

  });

  // ------------------------------------------------
  // Window layer
  // ------------------------------------------------

  controllers.windowInterface =

    createWindowInterface({

      onOpenApplication: openApplication,

      onError

    });

  // ------------------------------------------------
  // System bar
  // ------------------------------------------------

  controllers.systemBar = createSystemBar({

    onNotifications: openNotifications,

    onMobileMenu: openMobileMenu,

    onShowDesktop: showDesktop

  });

  // ------------------------------------------------
  // Dock
  // ------------------------------------------------

  controllers.dock = createDock({

    onOpenApplication: openApplication,

    onOpenLibrary: openLibrary,

    onOpenCommandCenter: openCommandCenter,

    onOpenSettings: openSettings,

    onError

  });

  // ------------------------------------------------
  // Command center
  // ------------------------------------------------

  controllers.commandCenter =

    createCommandCenter({

      onOpenApplication: openApplication,

      onError

    });

  // ------------------------------------------------
  // Notifications
  // ------------------------------------------------

  controllers.notificationInterface =

    createNotificationInterface({

      onOpenSettings: () =>

        openSettings({

          section: "notifications"

        }),

      onAction: handleNotificationAction,

      onError

    });

  // ------------------------------------------------
  // Application library
  // ------------------------------------------------

  controllers.appLibrary = createAppLibrary({

    onOpenApplication: openApplication,

    onError

  });

  // ------------------------------------------------
  // Mobile navigation
  // ------------------------------------------------

  controllers.mobileMenu = createMobileMenu({

    onOpenApplication: openApplication,

    onOpenLibrary: openLibrary,

    onOpenCommandCenter: openCommandCenter,

    onOpenNotifications: openNotifications,

    onOpenSettings: openSettings,

    onOpenChange: open => {

      controllers.systemBar

        .setMobileMenuOpen(open);

      scheduleViewportUpdate();

    },

    onError

  });

  // =================================================
  // Desktop widgets
  // =================================================

  setStartupStatus(

    "Подключение виджетов…"

  );

  controllers.calendarWidget =

    createCalendarWidget({

      onOpenCalendar: openCalendar,

      onError

    });

  controllers.notesWidget =

    createNotesWidget({

      onOpenNotes: openNotes,

      onError

    });

  controllers.ticketWidget =

    createTicketWidget({

      onOpenCalendar: openCalendar,

      onError

    });

  controllers.polaroidWidget =

    createPolaroidWidget({

      onOpenSettings: openSettings,

      onVisibilityChange: visible => {

        controllers.desktop

          .setPolaroidVisible(visible);

      },

      onError

    });

  // ------------------------------------------------
  // Mount widgets
  // ------------------------------------------------

  controllers.desktop.mountWidget(

    "calendar",

    controllers.calendarWidget.element

  );

  controllers.desktop.mountWidget(

    "notes",

    controllers.notesWidget.element

  );

  controllers.desktop.mountWidget(

    "ticket",

    controllers.ticketWidget.element

  );

  controllers.desktop.mountWidget(

    "polaroid",

    controllers.polaroidWidget.element

  );

  // ------------------------------------------------
  // Mount desktop components
  // ------------------------------------------------

  // ------------------------------------------------
  // Independent workspace layers
  // ------------------------------------------------

  // Floating Dock must remain outside the desktop
  // stacking context and above application windows.

  root.replaceChildren(

    controllers.desktop.element,

    controllers.windowInterface.element,

    controllers.systemBar.element,

    controllers.dock.element,

    controllers.mobileMenu.element,

    controllers.appLibrary.element,

    controllers.commandCenter.element,

    controllers.notificationInterface.element

  );

  // ------------------------------------------------
  // Floating Dock controller
  // ------------------------------------------------

  controllers.floatingDock = createFloatingDock({

    root,

    dock: controllers.dock,

    systemBar: controllers.systemBar,

    onShowDesktop: showDesktop,

    canInteract: canUseWorkspaceNavigation,

    onError

  });

  // ------------------------------------------------
  // Independent appearance gallery
  // ------------------------------------------------

  if (
    CONFIG.appearance.enabled &&
    CONFIG.appearance.gallery.enabled
  ) {
    controllers.appearanceGallery =
      createAppearanceGallery({

        initialScope: "system",

        onClose: () => {
          scheduleViewportUpdate();
        },

        onError: error => {
          reportError(error, {
            source: "appearance-gallery"
          });
        }

      });

    controllers.appearanceGallery.mount(root);
  }

}

// ==================================================
// Workspace bounds
//
// Layout viewport is used for permanent window
// geometry. Visual viewport is used separately
// for temporary keyboard-related adjustments.
// ==================================================

function updateWorkspaceBounds() {

  if (destroyed) return;

  if (

    CONFIG.sessionInterface.enabled &&

    !lifecycle.isWorkspaceAccessible()

  ) {

    return;

  }

  const {

    width,

    height

  } = getLayoutViewport();
 
// Mobile workspace preserves the system bar.

  if (width <= RESPONSIVE_CONFIG.mobileWidth) {

    const bar = controllers.systemBar?.element;

    if (!bar?.isConnected) {
      return;
    }

    const rect = bar.getBoundingClientRect();

    if (rect.width <= 0 || rect.height <= 0) {
      return;
    }

    const top = Math.min(
      height - 1,
      Math.max(0, Math.ceil(rect.bottom) + 8)
    );

    windows.setWorkspaceBounds({
      x: 0,
      y: top,
      width,
      height: Math.max(1, height - top)
    });

    return;
  }

  const systemBar =
    controllers.systemBar?.element;

  const dock =
    controllers.dock?.element;

  if (!systemBar || !dock) return;

  if (

    !systemBar.isConnected ||

    !dock.isConnected

  ) {

    return;

  }

  const barRect =
    systemBar.getBoundingClientRect();

  // Do not apply invalid geometry while
  // the startup root is still hidden.

  if (

    barRect.width <= 0 ||

    barRect.height <= 0

  ) {

    return;

  }

  const margin =
    RESPONSIVE_CONFIG.workspaceMargin;

  const left = Math.max(

    margin,

    barRect.left

  );

  const top = Math.max(

    margin,

    barRect.bottom + margin

  );

  const right = Math.min(

    width - margin,

    barRect.right

  );

  // Dock is an independent floating layer.
  // Its position must not constrain window geometry.

  const bottom = height - margin;

  const availableWidth =
    right - left;

  const availableHeight =
    bottom - top;

  if (

    !Number.isFinite(availableWidth) ||

    !Number.isFinite(availableHeight) ||

    availableWidth <= 0 ||

    availableHeight <= 0

  ) {

    windows.setWorkspaceBounds(null);

    return;

  }

  windows.setWorkspaceBounds({

    x: Math.ceil(left),

    y: Math.ceil(top),

    width: Math.max(

      1,

      Math.floor(right) - Math.ceil(left)

    ),

    height: Math.max(

      1,

      Math.floor(bottom) - Math.ceil(top)

    )

  });

}

function scheduleWorkspaceUpdate() {

  if (destroyed) return;

  if (workspaceFrame !== null) return;

  workspaceFrame = requestAnimationFrame(() => {

    workspaceFrame = null;

    try {

      updateWorkspaceBounds();

    } catch (error) {

      reportError(error, {

        source: "workspace-bounds"

      });

    }

  });

}

// ==================================================
// Visual viewport protection
// ==================================================

const VIEWPORT_STYLE_PROPERTIES = Object.freeze([

  "top",

  "right",

  "bottom",

  "left",

  "width",

  "height",

  "overflow-y"

]);

const originalViewportStyles = new Map();

// --------------------------------------------------
// Resolve responsive system overlays
// --------------------------------------------------

function getViewportOverlays() {

  const root = document.getElementById(

    "dual-root"

  );

  if (!root) return [];

  return Array.from(

    root.querySelectorAll(

       ".command-center-overlay, " +

       ".notification-overlay, " +

       ".app-library-overlay, " +

       ".appearance-gallery:not([hidden]), " +

       ".dual-session-root:not([hidden])"

    )

  );

}

// --------------------------------------------------
// Preserve original inline styles
// --------------------------------------------------

function rememberViewportStyles(node) {

  if (originalViewportStyles.has(node)) {

    return;

  }

  const values = new Map();

  for (const property of VIEWPORT_STYLE_PROPERTIES) {

    values.set(

      property,

      {

        value: node.style.getPropertyValue(

          property

        ),

        priority: node.style.getPropertyPriority(

          property

        )

      }

    );

  }

  originalViewportStyles.set(

    node,

    values

  );

}

// --------------------------------------------------
// Restore styles
// --------------------------------------------------

function restoreViewportElement(node) {

  const values =
    originalViewportStyles.get(node);

  if (values) {

    for (const [property, state] of values) {

      if (state.value) {

        node.style.setProperty(

          property,

          state.value,

          state.priority

        );

      } else {

        node.style.removeProperty(

          property

        );

      }

    }

  }

  originalViewportStyles.delete(node);

  viewportAdjustedElements.delete(node);

}

function restoreViewportElements() {

  for (const node of [

    ...viewportAdjustedElements

  ]) {

    restoreViewportElement(node);

  }

}

// --------------------------------------------------
// Temporarily fit an overlay to the visible screen
// --------------------------------------------------

function fitOverlayToVisualViewport(

  node,

  viewport

) {

  rememberViewportStyles(node);

  node.style.setProperty(

    "top",

    `${Math.max(0, viewport.offsetTop)}px`

  );

  node.style.setProperty(

    "left",

    `${Math.max(0, viewport.offsetLeft)}px`

  );

  node.style.setProperty(

    "right",

    "auto"

  );

  node.style.setProperty(

    "bottom",

    "auto"

  );

  node.style.setProperty(

    "width",

    `${Math.max(1, viewport.width)}px`

  );

  node.style.setProperty(

    "height",

    `${Math.max(1, viewport.height)}px`

  );

  node.style.setProperty(

    "overflow-y",

    "auto"

  );

  viewportAdjustedElements.add(node);

}

// --------------------------------------------------
// Apply visual viewport state
// --------------------------------------------------

function updateVisualViewport() {

  if (destroyed) return;

  const state = getResponsiveState();

  const root = document.documentElement;

  const {

    layout,

    visual,

    normalScale,

    keyboardLikely

  } = state;

  root.style.setProperty(

    "--dual-layout-width",

    `${layout.width}px`

  );

  root.style.setProperty(

    "--dual-layout-height",

    `${layout.height}px`

  );

  root.style.setProperty(

    "--dual-visual-width",

    `${visual.width}px`

  );

  root.style.setProperty(

    "--dual-visual-height",

    `${visual.height}px`

  );

  root.style.setProperty(

    "--dual-visual-offset-top",

    `${visual.offsetTop}px`

  );

  root.style.setProperty(

    "--dual-visual-offset-left",

    `${visual.offsetLeft}px`

  );

  root.dataset.keyboardOpen =

    String(keyboardLikely);

  // Do not override native pinch-to-zoom.

  if (

    !visual.supported ||

    !normalScale ||

    !keyboardLikely

  ) {

    restoreViewportElements();

    return;

  }

  const overlays = getViewportOverlays();

  const active = new Set(

    overlays.filter(node =>

      node.isConnected &&

      !node.hidden &&

      !node.closest("[hidden]")

    )

  );

  for (const node of [

    ...viewportAdjustedElements

  ]) {

    if (!active.has(node)) {

      restoreViewportElement(node);

    }

  }

  for (const node of active) {

    fitOverlayToVisualViewport(

      node,

      visual

    );

  }

}

function scheduleViewportUpdate() {

  if (destroyed) return;

  if (viewportFrame !== null) return;

  viewportFrame = requestAnimationFrame(() => {

    viewportFrame = null;

    try {

      updateVisualViewport();

    } catch (error) {

      reportError(error, {

        source: "visual-viewport"

      });

    }

  });

}

// --------------------------------------------------
// Remove responsive root metadata
// --------------------------------------------------

function clearResponsiveMetadata() {

  restoreViewportElements();

  originalViewportStyles.clear();

  const root = document.documentElement;

  const properties = [

    "--dual-layout-width",

    "--dual-layout-height",

    "--dual-visual-width",

    "--dual-visual-height",

    "--dual-visual-offset-top",

    "--dual-visual-offset-left"

  ];

  for (const property of properties) {

    root.style.removeProperty(property);

  }

  delete root.dataset.keyboardOpen;

}

// ==================================================
// Responsive behavior
// ==================================================

function installResponsiveHandlers() {

  function handleLayoutChange() {

    scheduleWorkspaceUpdate();

    scheduleViewportUpdate();

  }

  function handleOrientationChange() {

    restoreViewportElements();

    handleLayoutChange();

  }

  function handleVisualChange() {

    scheduleViewportUpdate();

  }

  function handleFocusChange() {

    scheduleViewportUpdate();

  }

  function handlePageShow() {

    handleLayoutChange();

  }

  function handleVisibilityChange() {

    if (!document.hidden) {

      handleLayoutChange();

    }

  }

  window.addEventListener(

    "resize",

    handleLayoutChange

  );

  window.addEventListener(

    "orientationchange",

    handleOrientationChange

  );

  window.addEventListener(

    "pageshow",

    handlePageShow

  );

  document.addEventListener(

    "focusin",

    handleFocusChange

  );

  document.addEventListener(

    "focusout",

    handleFocusChange

  );

  document.addEventListener(

    "visibilitychange",

    handleVisibilityChange

  );

  const visualViewport =

    window.visualViewport;

  if (visualViewport) {

    visualViewport.addEventListener(

      "resize",

      handleVisualChange

    );

    visualViewport.addEventListener(

      "scroll",

      handleVisualChange

    );

  }

  cleanup.add(() => {

    window.removeEventListener(

      "resize",

      handleLayoutChange

    );

    window.removeEventListener(

      "orientationchange",

      handleOrientationChange

    );

    window.removeEventListener(

      "pageshow",

      handlePageShow

    );

    document.removeEventListener(

      "focusin",

      handleFocusChange

    );

    document.removeEventListener(

      "focusout",

      handleFocusChange

    );

    document.removeEventListener(

      "visibilitychange",

      handleVisibilityChange

    );

    if (visualViewport) {

      visualViewport.removeEventListener(

        "resize",

        handleVisualChange

      );

      visualViewport.removeEventListener(

        "scroll",

        handleVisualChange

      );

    }

  });

  // Observe system chrome rather than the whole
  // document to avoid unnecessary render loops.

  if (typeof ResizeObserver === "function") {

    const observer = new ResizeObserver(

      scheduleWorkspaceUpdate

    );

    observer.observe(

      controllers.systemBar.element

    );

    cleanup.add(() => observer.disconnect());

  }

}

// ==================================================
// System event subscriptions
// ==================================================

function subscribe(eventName, handler) {

  if (typeof eventName !== "string") {

    return;

  }

  const unsubscribe = on(

    eventName,

    handler

  );

  if (typeof unsubscribe === "function") {

    cleanup.add(unsubscribe);

  }

}


function installSystemSubscriptions() {

  cleanup.add(

    applicationAppearance.subscribe(() => {

      if (destroyed) return;

      try {

        controllers.windowInterface?.updateColors();

        scheduleWorkspaceUpdate();

        scheduleViewportUpdate();

      } catch (error) {

        reportError(error, {

          source: "application-appearance-update"

        });

      }

    })

  );

  subscribe(

    EVENTS.LIFECYCLE_STATE_CHANGED,

    synchronizeWorkspaceGate

  );

  subscribe(

    EVENTS.LIFECYCLE_TRANSITION_STARTED,

    synchronizeWorkspaceGate

  );

  subscribe(

    EVENTS.LIFECYCLE_TRANSITION_COMPLETED,

    synchronizeWorkspaceGate

  );

  subscribe(

    EVENTS.LIFECYCLE_TRANSITION_FAILED,

    synchronizeWorkspaceGate

  );
  subscribe(

    EVENTS.PROFILE_CHANGED,

    () => {

      closeOverlays();

      restoreViewportElements();

      scheduleWorkspaceUpdate();

      scheduleViewportUpdate();

    }

  );

  subscribe(

    EVENTS.THEME_CHANGED,

    scheduleWorkspaceUpdate

  );

  subscribe(

    EVENTS.THEME_PREVIEW_CHANGED,

    scheduleWorkspaceUpdate

  );

  subscribe(

    EVENTS.TYPOGRAPHY_CHANGED,

    scheduleWorkspaceUpdate

  );

  subscribe(

    EVENTS.DOCK_CHANGED,

    scheduleWorkspaceUpdate

  );

  subscribe(

    EVENTS.DESKTOP_EDIT_STARTED,

    scheduleWorkspaceUpdate

  );

  subscribe(

    EVENTS.DESKTOP_EDIT_SAVED,

    scheduleWorkspaceUpdate

  );

  subscribe(

    EVENTS.DESKTOP_EDIT_CANCELLED,

    scheduleWorkspaceUpdate

  );

  subscribe(

    EVENTS.DEVICE_MODE_CHANGED,

    () => {

      restoreViewportElements();

      scheduleWorkspaceUpdate();

      scheduleViewportUpdate();

    }

  );

}

// ==================================================
// Public diagnostics and application interface
// ==================================================

function exposePublicInterface() {

  window.DUAL = Object.freeze({

    version: CONFIG.app?.version || "1.0.0",

    isReady: () => initialized,

    openApplication,

    openSettings,
    
    settings: Object.freeze({
      getDiagnostics: systemSettings.getDiagnostics
    }),

    dataLifecycle: Object.freeze({
      getDiagnostics:
        dataLifecycle.getDiagnostics
    }),

    trash: Object.freeze({
      open: () => openSettings({
        section: "trash"
      }),

      getDiagnostics:
        trash.getDiagnostics
    }),
    
    openCalendar,

    openNotes,

    openLibrary,

    openCommandCenter,

    openNotifications,

    
    showDesktop,

    // Working day and system session interface.
    //
    // User-facing controls will be connected
    // during Foundation 01.8.
    lifecycle: Object.freeze({

      getState:
        lifecycle.getState,

      getDiagnostics:
        lifecycle.getDiagnostics,

      createOperationId:
        lifecycle.createOperationId,

      isWorkspaceAccessible:
        lifecycle.isWorkspaceAccessible,

      recover:
        lifecycle.recover,

      inspectTransition:
        lifecycle.inspectTransition

    }),

    sessionScreen: Object.freeze({

      lock: () =>
        controllers.sessionScreen?.requestLock(),

      endSession: () =>
        controllers.sessionScreen?.requestSessionEnd(),

      endWorkingDay: () =>
        controllers.sessionScreen?.requestWorkingDayEnd(),

      changeConnectionMode: mode =>
        controllers.sessionScreen
          ?.requestConnectionModeChange(mode),

      getDiagnostics: () =>
        controllers.sessionScreen
          ?.getDiagnostics() ?? null

    }),

    appearanceGallery: Object.freeze({
      open: openAppearanceGallery,

      close: () =>
        closeAppearanceGallery(),

      isOpen: () =>
        controllers.appearanceGallery
          ?.isOpen() === true,

      getDiagnostics: () =>
        controllers.appearanceGallery
          ?.getDiagnostics() ?? null
    }),

    appearance: sessionAppearance,

    applicationAppearance: Object.freeze({

      getState:
        applicationAppearance.getState,

      getDiagnostics:
        applicationAppearance.getDiagnostics,

      get:
        applicationAppearance.get,

      resolvePalette:
        themes.resolveApplicationPalette

    }),

    appearanceMedia: Object.freeze({
      getDiagnostics:
        appearanceMedia.getDiagnostics,

      refresh: profileId => {
        if (!canUseWorkspaceNavigation()) {
          return false;
        }

        return appearanceMedia.refresh(profileId);
      }
    }),
    
    illustrations: Object.freeze({

      getState:
        illustrationResolver.getState,

      getDiagnostics:
        illustrationResolver.getDiagnostics,

      validate:
        illustrationResolver.validateIllustrationResolver

    }),

    connectivity: Object.freeze({

      getState:
        connectivity.getState,

      getDiagnostics:
        connectivity.getDiagnostics

    }),
    
    hosting: Object.freeze({

      getState: getHostingState

    }),
    
    breakPhrases,
    sessionLifecycle: Object.freeze({

      createOperationId:
        sessionLifecycle.createOperationId,

      startWorkingDay:
        sessionLifecycle.startWorkingDay,

      startSession:
        sessionLifecycle.startSession,

      resumeSession:
        sessionLifecycle.resumeSession,

      endSession:
        sessionLifecycle.endSession,

      endWorkingDay:
        sessionLifecycle.endWorkingDay,

      getState:
        sessionLifecycle.getState,

      getInfo:
        sessionLifecycle.getInfo,

      getStatus:
        sessionLifecycle.getStatus,

      recover:
        sessionLifecycle.recover

    }),

    idleMonitor: Object.freeze({
      getDiagnostics: () =>
        controllers.idleMonitor
          ?.getDiagnostics() ?? null
    }),
    
    floatingDock: Object.freeze({

      getDiagnostics: () =>

        controllers.floatingDock

          ?.getDiagnostics() ?? null,

      resetPosition: () => {

        if (!canUseWorkspaceNavigation()) {

          return false;

        }

        return controllers.floatingDock

          ?.resetPosition() ?? false;

      }

    }),
    
    diagnostics: Object.freeze({

      getErrors: getErrorLog,

      clearErrors: clearErrorLog,

      createReport: createDiagnosticReport,

      getResponsiveState,

      getSessionLifecycleStatus:
        sessionLifecycle.getStatus,

      getSessionLifecycleState:
        sessionLifecycle.getState,

      inspectSessionTransition:
        sessionLifecycle.inspectTransition

    }),

    destroy

  });

}

// ==================================================
// Application startup
// ==================================================

async function performInitialization() {

  initializing = true;

  loadErrorLog();

  installErrorHandlers();

  try {

    const root = requireElement(

      "#dual-root"

    );

    await initializeCore();

    ensureStartupActive();

        initializeInterface(root);

    ensureStartupActive();

    if (CONFIG.sessionInterface.enabled) {

      setStartupStatus(
        "Подготовка системного экрана…"
      );

      initializeWorkspaceGate(root);

      controllers.sessionScreen =
        createSessionScreen({

          onWorkspaceAccessChange:
            setWorkspaceAccess,

          onResolveFontFamily:
            fontId => {

              try {

                return getFontFamily(fontId);

              } catch {

                return null;

              }

            },

          onError: error => {

            reportError(error, {

              source: "session-screen"

            });

          },

          onRequestDiagnostics: async () => {

            try {

              await copyDiagnosticReport();

            } catch (error) {

              reportError(error, {

                source: "session-diagnostics"

              });

            }

          }

        });

      await controllers.sessionScreen.mount(root);

      ensureStartupActive();

      installWorkspaceGateMonitoring();

      synchronizeWorkspaceGate();

    }

    setStartupStatus(

      "Регистрация системных команд…"

    );

    registerSystemCommands();

    initializeIdleMonitor();

    setStartupStatus(
      "Подключение системных настроек…"
    );

    systemSettings.initialize({
      navigation: {
        ...(controllers.appearanceGallery
          ? {
              openAppearance: openAppearanceGallery
            }
          : {}),

        openDesktopSettings: ({ profileId }) => {
          if (
            !canUseWorkspaceNavigation() ||
            profiles.getActiveId() !== profileId
          ) {
            return false;
          }

          showDesktop();

          return controllers.desktop.beginEdit();
        }
      }
    });

    ensureStartupActive();

    installResponsiveHandlers();

    installSystemSubscriptions();

    exposePublicInterface();

    await Promise.all([

      controllers.polaroidWidget.ready,

      controllers.floatingDock.ready

    ]);

    ensureStartupActive();

    initialized = true;

    setStartupStatus(

      "Рабочее пространство готово."

    );

    if (window.DUAL_STARTUP) {

      window.DUAL_STARTUP.ready();

    } else {

      root.hidden = false;

    }

    scheduleWorkspaceUpdate();

    scheduleViewportUpdate();

    // Initialize Hosting independently
    // of remote connection availability.

    void initializeHosting({
      waitForConnection: false
    }).catch(error => {

      if (!destroyed) {

        reportError(error, {
          source: "hosting-initialization"
        });

      }

    });

    console.info(

      "DUAL. initialized successfully."

    );

  } catch (error) {

    if (!destroyed) {

      reportError(error, {

        source: "startup"

      });

      window.DUAL_STARTUP?.fail(error);

      destroy();

    }

    throw error;

  } finally {

    initializing = false;

  }

}

export function initialize() {

  if (destroyed || initialized) {

    return Promise.resolve();

  }

  if (initializationPromise) {

    return initializationPromise;

  }

  initializationPromise = performInitialization()

    .finally(() => {

      initializationPromise = null;

    });

  return initializationPromise;

}

// ==================================================
// Application cleanup
// ==================================================

export function destroy() {

  if (destroyed) return;

  destroyed = true;

  initialized = false;

  if (workspaceFrame !== null) {

    cancelAnimationFrame(workspaceFrame);

    workspaceFrame = null;

  }

  if (viewportFrame !== null) {

    cancelAnimationFrame(viewportFrame);

    viewportFrame = null;

  }

  clearResponsiveMetadata();

  controllers.idleMonitor?.destroy();

  delete controllers.idleMonitor;

  cleanup.clear();

  const order = [
    "appearanceGallery",

    "sessionScreen",
    
    "polaroidWidget",

    "ticketWidget",

    "notesWidget",

    "calendarWidget",

    "notificationInterface",

    "commandCenter",

    "appLibrary",

    "mobileMenu",
    
    "floatingDock",
    
    "dock",

    "systemBar",

    "windowInterface",

    "desktop"

  ];

  for (const name of order) {

    try {

      controllers[name]?.destroy();

    } catch (error) {

      reportError(error, {

        source: `destroy:${name}`

      });

    }

    delete controllers[name];

  }


  // Stop runtime controllers without ending
  // the persistent working day or session.
  
  systemSettings.destroy();
  
  lifecycle.destroy();

  appearanceMedia.destroy();

  try {

    hostingMediaProvider.destroy();

  } catch (error) {

    reportError(error, {
      source: "hosting-media-provider-destroy"
    });

  }

  illustrationResolver.destroy();

  sessionAppearance.destroy();

  try {

    destroyHosting();

  } catch (error) {

    reportError(error, {
      source: "hosting-destroy"
    });

  }

  connectivity.destroy();

  sessionLifecycle.destroy();

  time.stopMonitoring?.();

  const root = document.getElementById(

    "dual-root"

  );

  if (root) {

    root.replaceChildren();

    root.hidden = true;

  }

}

// ==================================================
// Automatic startup
// ==================================================

await initialize();
