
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
import typography from "./core/typography.js";
import media from "./core/media.js";
import time from "./core/time.js";
import calendar from "./core/calendar.js";
import notes from "./core/notes.js";
import notifications from "./core/notifications.js";

import {
  EVENTS,
  on
} from "./core/events.js";

import {
  createElement,
  createCleanupGroup,
  requireElement
} from "./ui/dom.js";

import createSystemBar from "./ui/system-bar.js";
import createDesktop from "./ui/desktop.js";
import createDock from "./ui/dock.js";
import createWindowInterface from "./ui/windows.js";
import createCommandCenter from "./ui/command-center.js";
import createNotificationInterface from "./ui/notifications.js";
import createAppLibrary from "./ui/app-library.js";
import createMobileMenu from "./ui/mobile-menu.js";

import createCalendarWidget from "./ui/widgets/calendar.js";
import createNotesWidget from "./ui/widgets/notes.js";
import createTicketWidget from "./ui/widgets/ticket.js";
import createPolaroidWidget from "./ui/widgets/polaroid.js";

// --------------------------------------------------
// Application configuration
// --------------------------------------------------

const ERROR_LOG_LIMIT = 100;

const ERROR_LOG_KEY =
  `${CONFIG.storage.local.namespace}:system/diagnostic-errors`;

const cleanup = createCleanupGroup();

const controllers = {};

let initialized = false;

let destroyed = false;

let workspaceFrame = null;

let errorLog = [];

// --------------------------------------------------
// Startup status
// --------------------------------------------------

function setStartupStatus(message) {

  window.DUAL_STARTUP?.setStatus(message);

}

// --------------------------------------------------
// Diagnostic error log
// --------------------------------------------------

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

function createDiagnosticReport() {

  return JSON.stringify({

    application: "DUAL.",

    version: CONFIG.app?.version || "1.0.0",

    timestamp: new Date().toISOString(),

    profileId: profiles.getActiveId(),

    initialized,

    viewport: {

      width: window.innerWidth,

      height: window.innerHeight,

      devicePixelRatio:

        window.devicePixelRatio

    },

    online: navigator.onLine,

    errors: getErrorLog()

  }, null, 2);

}

// --------------------------------------------------
// Global error handlers
// --------------------------------------------------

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

// --------------------------------------------------
// Application manifests
//
// Development applications are registered but
// cannot be opened until their modules are ready.
// --------------------------------------------------

const APPLICATIONS = [

  {

    id: "settings",

    name: "Настройки",

    category: "system",

    icon: "settings",

    color: "primary",

    profiles: ["*"],

    status: "development",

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

  {

    id: "sole",

    name: "SÓLE",

    category: "business",

    icon: "package",

    color: "#5B1F1D",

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

  {

    id: "extra",

    name: "EXTRA",

    category: "business",

    icon: "gift",

    color: "#634C58",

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

  {

    id: "hosting",

    name: "Фотохостинг",

    shortName: "Хостинг",

    category: "utilities",

    icon: "image",

    color: "primary",

    profiles: ["*"],

    status: "development",

    entry: "apps/hosting/index.js",

    keywords: [

      "фото",

      "изображения",

      "github",

      "загрузка"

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

    }

  },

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

// --------------------------------------------------
// Notification helpers
// --------------------------------------------------

async function notifyDevelopment(appId) {

  const app = registry.getApp(appId);

  await notifications.notify({

    title: app?.name || "Приложение",

    message:

      "Интерфейс приложения находится в разработке.",

    type: "info",

    source: "system",

    profileId: profiles.getActiveId(),

    dedupeKey: `development-${appId}`

  });

}

// --------------------------------------------------
// Overlay coordination
// --------------------------------------------------

function closeOverlays(except = null) {

  const names = [

    "commandCenter",

    "notificationInterface",

    "appLibrary",

    "mobileMenu"

  ];

  for (const name of names) {

    if (name === except) continue;

    controllers[name]?.close({

      restoreFocus: false,

      force: true

    });

  }

  controllers.systemBar?.closeWorkspaceMenu();

}

// --------------------------------------------------
// Application navigation
// --------------------------------------------------

function normalizeApplicationNavigation(
  appId,
  options = {}
) {

  // Explicit navigation requests already use
  // the common navigation contract.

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

  // Opening an application without a navigation
  // request preserves the current singleton window.

  if (route === null) {

    return options;

  }

  return {

    ...options,

    route,

    parameters

  };

}

async function openApplication(

  appId,

  options = {}

) {

  if (destroyed) return null;

  if (

    !options ||

    typeof options !== "object" ||

    Array.isArray(options)

  ) {

    throw new Error(
      "Некорректные параметры открытия приложения."
    );

  }

  const app = registry.getApp(appId);

  if (!app) {

    throw new Error(

      `Приложение не зарегистрировано: ${appId}`

    );

  }

  const {

    profileId: targetProfile = profiles.getActiveId(),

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

      await notifyDevelopment(appId);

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

  // Validate navigation before switching workspaces.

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

    destroyed ||

    profiles.getActiveId() !== targetProfile

  ) {

    return null;

  }

  return controllers.windowInterface

    .openApplication(appId, request);

}

function openSettings(options = {}) {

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

// --------------------------------------------------
// System navigation
// --------------------------------------------------

function openLibrary(options = {}) {

  closeOverlays("appLibrary");

  controllers.appLibrary?.open(options);

}

function openCommandCenter(options = {}) {

  closeOverlays("commandCenter");

  controllers.commandCenter?.open(options);

}

function openNotifications() {

  closeOverlays("notificationInterface");

  controllers.notificationInterface?.open();

}

function openMobileMenu() {

  const menu = controllers.mobileMenu;

  if (!menu) return;

  if (menu.isOpen()) {

    menu.close();

    return;

  }

  closeOverlays("mobileMenu");

  menu.open();

}

function showDesktop() {

  closeOverlays();

  controllers.windowInterface?.showDesktop();

}

// --------------------------------------------------
// Notification action routing
// --------------------------------------------------

async function handleNotificationAction(

  action,

  notification

) {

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

    case "command": {

      if (

        typeof action.commandId !== "string" ||

        !action.commandId.trim()

      ) {

        throw new Error(
          "Не указана команда уведомления."
        );

      }

      const command = commands.get(action.commandId);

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

        profiles.setActive(targetProfile);

      }

      if (

        destroyed ||

        profiles.getActiveId() !== targetProfile

      ) {

        return null;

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

// --------------------------------------------------
// System commands
// --------------------------------------------------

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

      execute: async () => {

        await navigator.clipboard.writeText(

          createDiagnosticReport()

        );

      }

    }

  ];

  commands.registerMany(definitions);

}

// --------------------------------------------------
// Initialize system core
// --------------------------------------------------

async function initializeCore() {

  setStartupStatus(

    "Загрузка пространств…"

  );

  await profiles.initialize();

  setStartupStatus(

    "Применение цветовой темы…"

  );

  await themes.initialize();

  setStartupStatus(

    "Загрузка типографики…"

  );

  await typography.initialize();

  setStartupStatus(

    "Настройка системного времени…"

  );

  await time.initialize();

  setStartupStatus(

    "Загрузка реестра приложений…"

  );

  registerApplications();

  setStartupStatus(

    "Восстановление рабочего стола…"

  );

  await desktop.initialize();

  setStartupStatus(

    "Подготовка системы окон…"

  );

  await windows.initialize();

  setStartupStatus(

    "Загрузка уведомлений…"

  );

  await notifications.initialize();

  setStartupStatus(

    "Загрузка календаря…"

  );

  await calendar.initialize();

  setStartupStatus(

    "Загрузка записок…"

  );

  await notes.initialize();

  setStartupStatus(

    "Подготовка фотографий…"

  );

  await media.initialize();

}

// --------------------------------------------------
// Create interface
// --------------------------------------------------

function initializeInterface(root) {

  const onError = error =>

    reportError(error, {

      source: "interface"

    });

  setStartupStatus(

    "Сборка рабочего стола…"

  );

  // Desktop

  controllers.desktop = createDesktop({

    onOpenApplication: openApplication,

    onOpenLibrary: openLibrary,

    onError

  });

  // Window layer

  controllers.windowInterface =

    createWindowInterface({

      onOpenApplication: openApplication,

      onError

    });

  // System bar

  controllers.systemBar = createSystemBar({

    onNotifications: openNotifications,

    onMobileMenu: openMobileMenu,

    onShowDesktop: showDesktop

  });

  // Dock

  controllers.dock = createDock({

    onOpenApplication: openApplication,

    onOpenLibrary: openLibrary,

    onOpenCommandCenter: openCommandCenter,

    onOpenSettings: openSettings,

    onError

  });

  // Command center

  controllers.commandCenter =

    createCommandCenter({

      onOpenApplication: openApplication,

      onError

    });

  // Notifications

  controllers.notificationInterface =

    createNotificationInterface({

      onOpenSettings: () =>

        openSettings({

          section: "notifications"

        }),

      onAction: handleNotificationAction,

      onError

    });

  // Application library

  controllers.appLibrary = createAppLibrary({

    onOpenApplication: openApplication,

    onError

  });

  // Mobile navigation

  controllers.mobileMenu = createMobileMenu({

    onOpenApplication: openApplication,

    onOpenLibrary: openLibrary,

    onOpenCommandCenter: openCommandCenter,

    onOpenNotifications: openNotifications,

    onOpenSettings: openSettings,

    onOpenChange: open => {

      controllers.systemBar

        .setMobileMenuOpen(open);

    },

    onError

  });

  // ------------------------------------------------
  // Desktop widgets
  // ------------------------------------------------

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

  // Mount widgets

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

  // Mount desktop components

  controllers.desktop.element.append(

    controllers.systemBar.element,

    controllers.dock.element

  );

  // Mount system layers outside the desktop.

  root.replaceChildren(

    controllers.desktop.element,

    controllers.windowInterface.element,

    controllers.mobileMenu.element,

    controllers.appLibrary.element,

    controllers.commandCenter.element,

    controllers.notificationInterface.element

  );

}

// --------------------------------------------------
// Workspace bounds
// --------------------------------------------------

function updateWorkspaceBounds() {

  if (destroyed) return;

  const width = window.innerWidth;

  const height = window.innerHeight;

  if (width <= 600) {

    windows.setWorkspaceBounds(null);

    return;

  }

  const systemBar =

    controllers.systemBar?.element;

  const dock = controllers.dock?.element;

  if (!systemBar || !dock) return;

  const barRect =

    systemBar.getBoundingClientRect();

  const dockRect =

    dock.getBoundingClientRect();

  const margin = 12;

  const left = Math.max(

    margin,

    barRect.left

  );

  const top = barRect.bottom + margin;

  const right = Math.min(

    width - margin,

    barRect.right

  );

  const bottom = dockRect.height > 0

    ? dockRect.top - margin

    : height - margin;

  const availableWidth = right - left;

  const availableHeight = bottom - top;

  if (

    availableWidth <= 0 ||

    availableHeight <= 0

  ) {

    windows.setWorkspaceBounds(null);

    return;

  }

  windows.setWorkspaceBounds({

    x: left,

    y: top,

    width: availableWidth,

    height: availableHeight

  });

}

function scheduleWorkspaceUpdate() {

  if (destroyed) return;

  if (workspaceFrame !== null) {

    cancelAnimationFrame(workspaceFrame);

  }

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

// --------------------------------------------------
// Responsive behavior
// --------------------------------------------------

function installResponsiveHandlers() {

  window.addEventListener(

    "resize",

    scheduleWorkspaceUpdate

  );

  window.addEventListener(

    "orientationchange",

    scheduleWorkspaceUpdate

  );

  cleanup.add(() => {

    window.removeEventListener(

      "resize",

      scheduleWorkspaceUpdate

    );

    window.removeEventListener(

      "orientationchange",

      scheduleWorkspaceUpdate

    );

  });

  if (typeof ResizeObserver === "function") {

    const observer = new ResizeObserver(

      scheduleWorkspaceUpdate

    );

    observer.observe(

      controllers.systemBar.element

    );

    observer.observe(

      controllers.dock.element

    );

    cleanup.add(() => observer.disconnect());

  }

}

// --------------------------------------------------
// System event subscriptions
// --------------------------------------------------

function subscribe(eventName, handler) {

  if (typeof eventName !== "string") return;

  const unsubscribe = on(

    eventName,

    handler

  );

  if (typeof unsubscribe === "function") {

    cleanup.add(unsubscribe);

  }

}

function installSystemSubscriptions() {

  subscribe(

    EVENTS.PROFILE_CHANGED,

    () => {

      closeOverlays();

      scheduleWorkspaceUpdate();

    }

  );

  subscribe(

    EVENTS.THEME_CHANGED,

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

    EVENTS.DEVICE_MODE_CHANGED,

    scheduleWorkspaceUpdate

  );

}

// --------------------------------------------------
// Public diagnostics and application interface
// --------------------------------------------------

function exposePublicInterface() {

  window.DUAL = Object.freeze({

    version: CONFIG.app?.version || "1.0.0",

    isReady: () => initialized,

    openApplication,

    openSettings,

    openCalendar,

    openNotes,

    openLibrary,

    openCommandCenter,

    openNotifications,

    showDesktop,

    diagnostics: Object.freeze({

      getErrors: getErrorLog,

      clearErrors: clearErrorLog,

      createReport: createDiagnosticReport

    }),

    destroy

  });

}

// --------------------------------------------------
// Application startup
// --------------------------------------------------

export async function initialize() {

  if (initialized || destroyed) return;

  loadErrorLog();

  installErrorHandlers();

  try {

    const root = requireElement(

      "#dual-root"

    );

    await initializeCore();

    initializeInterface(root);

    setStartupStatus(

      "Регистрация системных команд…"

    );

    registerSystemCommands();

    installResponsiveHandlers();

    installSystemSubscriptions();

    exposePublicInterface();

    await controllers.polaroidWidget.ready;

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

    console.info(

      "DUAL. initialized successfully."

    );

  } catch (error) {

    reportError(error, {

      source: "startup"

    });

    window.DUAL_STARTUP?.fail(error);

    destroy();

    throw error;

  }

}

// --------------------------------------------------
// Application cleanup
// --------------------------------------------------

export function destroy() {

  if (destroyed) return;

  destroyed = true;

  initialized = false;

  if (workspaceFrame !== null) {

    cancelAnimationFrame(workspaceFrame);

    workspaceFrame = null;

  }

  cleanup.clear();

  const order = [

    "polaroidWidget",

    "ticketWidget",

    "notesWidget",

    "calendarWidget",

    "notificationInterface",

    "commandCenter",

    "appLibrary",

    "mobileMenu",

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

  time.stopMonitoring?.();

  const root = document.getElementById(

    "dual-root"

  );

  if (root) {

    root.replaceChildren();

    root.hidden = true;

  }

}

// --------------------------------------------------
// Automatic startup
// --------------------------------------------------

await initialize();
