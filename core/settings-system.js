
// ==================================================
// DUAL. — System Settings
// Foundation 01.9
// Version: 1.0.0
// ==================================================

import CONFIG from "./config.js";

import registry from "./registry.js";
import settingsRegistry from "./settings-registry.js";
import profiles from "./profiles.js";
import storage from "./storage.js";
import typography from "./typography.js";
import media from "./media.js";
import appearance from "./session-appearance.js";

export const SYSTEM_SETTINGS_VERSION = "1.0.1";

const TYPES = settingsRegistry.types;
const SCOPES = settingsRegistry.scopes;

let unregister = null;
let initialized = false;

// ==================================================
// 01. UTILITIES
// ==================================================

function information(id, name, get, options = {}) {
  return {
    id,
    name,
    type: TYPES.INFORMATION,
    get,
    ...options
  };
}

function action(id, name, run, options = {}) {
  return {
    id,
    name,
    type: TYPES.ACTION,
    run,
    ...options
  };
}

function toggle(id, name, get, set, options = {}) {
  return {
    id,
    name,
    type: TYPES.TOGGLE,
    get,
    set,
    ...options
  };
}

function formatBytes(value) {

  if (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    value < 0
  ) {
    return "Недоступно";
  }

  if (value === 0) {
    return "0 Б";
  }

  const units = [
    "Б",
    "КБ",
    "МБ",
    "ГБ",
    "ТБ"
  ];

  const index = Math.min(
    units.length - 1,
    Math.floor(
      Math.log(value) / Math.log(1024)
    )
  );

  const amount = value / Math.pow(1024, index);

  return (
    new Intl.NumberFormat("ru-RU", {
      maximumFractionDigits: 1
    }).format(amount) +
    " " +
    units[index]
  );

}

function getProfileName(profileId) {

  return {
    ananel: "Ananel",
    milena: "Milena"
  }[profileId] || profileId;

}

function getAppearanceName(scope) {

  const resolution =
    appearance.getResolution(scope, {
      includePreview: false
    });

  if (!resolution?.appearanceId) {

    return scope === "system"
      ? "Базовое оформление"
      : "Тема профиля";

  }

  const definition =
    appearance.getAppearance(
      resolution.appearanceId
    );

  return definition?.name ||
    resolution.appearanceId;

}

function getAppearanceMode(scope) {

  const settings =
    appearance.getScopeSettings(scope);

  return settings.mode === "manual"
    ? "Вручную"
    : "Автоматически";

}

// ==================================================
// 02. NAVIGATION CONTRACT
// ==================================================

function validateNavigation(navigation) {

  for (const key of [
    "openAppearance",
    "openThemeSettings",
    "openTypographySettings",
    "openDesktopSettings",
    "openNotificationSettings",
    "openBreakPhrases",
    "openDiagnostics"
  ]) {

    if (
      navigation[key] !== undefined &&
      typeof navigation[key] !== "function"
    ) {

      throw new TypeError(
        `Invalid settings navigation: ${key}`
      );

    }

  }

}

function navigationAction(
  navigation,
  key,
  id,
  name,
  options = {},
  getParameters = () => ({})
) {

  if (typeof navigation[key] !== "function") {
    return null;
  }

  return action(
    id,
    name,
    async context => {

      const result =
        await navigation[key](
          getParameters(context)
        );

      if (result === false) {

        throw new Error(
          "Не удалось открыть раздел."
        );

      }

      return result;

    },
    options
  );

}

// ==================================================
// 03. GENERAL SETTINGS
// ==================================================

function createGeneralSection() {

  return {

    id: "general",

    name: "Основные",

    group: "system",

    scope: SCOPES.SYSTEM,

    icon: "settings",

    order: 10,

    keywords: [
      "язык",
      "регион",
      "время",
      "интерфейс"
    ],

    settings: [

      information(
        "language",
        "Язык интерфейса",
        () => "Русский",
        {
          order: 10
        }
      ),

      information(
        "week-start",
        "Начало недели",
        () => "Понедельник",
        {
          order: 20
        }
      ),

      information(
        "time-zone",
        "Часовой пояс устройства",
        () =>
          Intl.DateTimeFormat()
            .resolvedOptions()
            .timeZone || "Недоступно",
        {
          description:
            "Часовой пояс, предоставленный устройством.",
          order: 30
        }
      ),

      information(
        "interface-scale",
        "Адаптация интерфейса",
        () => "Автоматически",
        {
          description:
            "Интерфейс адаптируется к размеру экрана.",
          order: 40
        }
      )

    ]

  };

}

// ==================================================
// 04. PROFILE SETTINGS
// ==================================================

function createProfilesSection() {

  return {

    id: "profiles",

    name: "Профили",

    group: "system",

    scope: SCOPES.PROFILE,

    icon: "users",

    order: 20,

    keywords: [
      "ananel",
      "milena",
      "пользователь"
    ],

    settings: [

      information(
        "active-profile",
        "Текущий профиль",
        ({ profileId }) =>
          getProfileName(profileId),
        {
          order: 10
        }
      ),

      information(
        "available-applications",
        "Доступные приложения",
        ({ profileId }) =>
          registry.getAppsForProfile(profileId)
            .length,
        {
          order: 20
        }
      ),

      information(
        "profile-storage",
        "Хранение настроек профиля",
        () => "Раздельное",
        {
          description:
            "Настройки Ananel и Milena " +
            "сохраняются независимо.",
          order: 30
        }
      )

    ]

  };

}

// ==================================================
// 05. APPEARANCE SETTINGS
// ==================================================

function createAppearanceSection(navigation) {

  const settings = [

    information(
      "desktop-current",
      "Текущее оформление рабочего стола",
      ({ profileId }) =>
        getAppearanceName(profileId),
      {
        order: 10
      }
    ),

    navigationAction(
      navigation,
      "openThemeSettings",
      "desktop-theme",
      "Темы рабочего стола",
      {
        order: 20
      },
      ({ profileId }) => ({
        profileId
      })
    ),

    navigationAction(
      navigation,
      "openTypographySettings",
      "typography",
      "Типографика",
      {
        order: 30
      },
      ({ profileId }) => ({
        profileId
      })
    ),

    information(
      "polaroid-source",
      "Фотография полароида",
      async ({ profileId }) => {

        const displayed =
          await media.getDisplayedPolaroid(
            profileId
          );

        switch (displayed.source) {

          case "custom":
            return "Личная фотография";

          case "appearance":
            return "Календарное оформление";

          default:
            return "Стандартная фотография";

        }

      },
      {
        order: 40
      }
    ),

    {
      id: "polaroid-caption",

      name: "Подпись полароида",

      type: TYPES.CUSTOM,

      order: 50,

      available: () => false,

      async mount({
        profileId,
        container,
        signal
      }) {

        const current =
          await media.getCaptionSettings(
            profileId
          );

        if (signal?.aborted) return;

        const root =
          document.createElement("div");

        root.className =
          "settings-inline-editor";

        const mode =
          document.createElement("select");

        mode.className =
          "settings-select";

        mode.setAttribute(
          "aria-label",
          "Режим подписи"
        );

        for (const [value, label] of [

          ["auto", "Автоматическая"],

          ["custom", "Собственная"]

        ]) {

          const option =
            document.createElement("option");

          option.value = value;

          option.textContent = label;

          mode.append(option);

        }

        const input =
          document.createElement("input");

        input.type = "text";

        input.className = "settings-input";

        input.setAttribute(
          "aria-label",
          "Подпись полароида"
        );

        const save =
          document.createElement("button");

        save.type = "button";

        save.className =
          "settings-button";

        save.textContent = "Сохранить";

        const message =
          document.createElement("span");

        message.className =
          "settings-field-message";

        message.setAttribute(
          "role",
          "status"
        );

        let busy = false;
        let disposed = false;

        function updateControls() {

          mode.disabled = busy;

          input.disabled =

            busy ||

            mode.value !== "custom";

          save.disabled = busy;

        }

        function applySettings(value) {

          mode.value = value.mode;

          input.value =
            value.customCaption || "";

          updateControls();

        }

        async function saveCaption() {

          if (
            busy ||
            disposed ||
            signal?.aborted
          ) {
            return;
          }

          busy = true;

          updateControls();

          message.textContent = "";

          try {

            if (mode.value === "auto") {

              await media.resetCaption(
                profileId
              );

            } else {

              await media.updateCaption(

                input.value,

                profileId

              );

            }

            const saved =
              await media.getCaptionSettings(
                profileId
              );

            if (
              !disposed &&
              !signal?.aborted
            ) {

              applySettings(saved);

              message.textContent =
                "Сохранено.";

            }

          } catch (error) {

            if (!disposed) {

              message.textContent =
                error.message ||
                "Не удалось сохранить подпись.";

            }

          } finally {

            busy = false;

            if (!disposed) {
              updateControls();
            }

          }

        }

        applySettings(current);

        mode.addEventListener(
          "change",
          updateControls
        );

        save.addEventListener(
          "click",
          saveCaption
        );

        root.append(

          mode,

          input,

          save,

          message

        );

        container.append(root);

        return () => {

          disposed = true;

          mode.removeEventListener(
            "change",
            updateControls
          );

          save.removeEventListener(
            "click",
            saveCaption
          );

          root.remove();

        };

      }

    },

    toggle(
      "calendar-enabled",
      "Календарное оформление профиля",
      ({ profileId }) =>
        appearance.getScopeSettings(profileId)
          .enabled,
      (value, { profileId }) =>
        appearance.setScopeEnabled(
          profileId,
          value
        ),
      {
        description:
          "Разрешает календарное оформление " +
          "рабочего пространства.",
        order: 60
      }
    ),

    information(
      "calendar-mode",
      "Режим календарного оформления",
      ({ profileId }) =>
        getAppearanceMode(profileId),
      {
        order: 70
      }
    ),

    navigationAction(
      navigation,
      "openAppearance",
      "calendar-gallery",
      "Календарные оформления",
      {
        order: 80
      },
      ({ profileId }) => ({
        scope: profileId,
        tab: "settings"
      })
    ),

    action(
      "automatic-appearance",
      "Вернуть автоматическое оформление",
      ({ profileId }) =>
        appearance.activateAutomaticMode(
          profileId
        ),
      {
        order: 90
      }
    ),

    action(
      "reset-typography",
      "Восстановить типографику",
      ({ profileId }) =>
        typography.reset(profileId),
      {
        order: 100,
        
        available: () => false,

        confirmation:
          "Восстановить исходную типографику " +
          "текущего профиля?"
      }
    )

  ].filter(Boolean);

  return {

    id: "appearance",

    name: "Персонализация",

    group: "system",

    scope: SCOPES.PROFILE,

    icon: "palette",

    order: 30,

    keywords: [
      "темы",
      "цвет",
      "шрифт",
      "фотография",
      "полароид",
      "оформление"
    ],

    settings

  };

}

// ==================================================
// 06. SYSTEM SCREENS
// ==================================================

function createSystemScreensSection(navigation) {

  return {

    id: "system-screens",

    name: "Системные экраны",

    group: "system",

    scope: SCOPES.SYSTEM,

    icon: "monitor",

    order: 35,

    keywords: [
      "вход",
      "выход",
      "блокировка",
      "перерыв",
      "календарь"
    ],

    settings: [

      information(
        "current-appearance",
        "Текущее оформление",
        () => getAppearanceName("system"),
        {
          order: 10
        }
      ),

      information(
        "appearance-mode",
        "Режим оформления",
        () => getAppearanceMode("system"),
        {
          order: 20
        }
      ),

      toggle(
        "calendar-enabled",
        "Календарное оформление",
        () =>
          appearance.getScopeSettings("system")
            .enabled,
        value =>
          appearance.setScopeEnabled(
            "system",
            value
          ),
        {
          order: 30
        }
      ),

      navigationAction(
        navigation,
        "openAppearance",
        "appearance-gallery",
        "Открыть галерею оформлений",
        {
          order: 40
        },
        () => ({
          scope: "system",
          tab: "settings"
        })
      ),

      action(
        "automatic-appearance",
        "Вернуть автоматическое оформление",
        () =>
          appearance.activateAutomaticMode(
            "system"
          ),
        {
          order: 50
        }
      )

    ].filter(Boolean)

  };

}

// ==================================================
// 07. DESKTOP AND WINDOWS
// ==================================================

function createDesktopSection(navigation) {

  return {

    id: "desktop",

    name: "Рабочий стол и окна",

    group: "system",

    scope: SCOPES.PROFILE,

    icon: "layout-grid",

    order: 40,

    keywords: [
      "рабочий стол",
      "dock",
      "виджеты",
      "окна"
    ],

    settings: [

      navigationAction(
        navigation,
        "openDesktopSettings",
        "desktop-editor",
        "Настроить рабочий стол",
        {
          order: 10
        },
        ({ profileId }) => ({
          profileId
        })
      ),

      information(
        "desktop-applications",
        "Приложения рабочего стола",
        ({ profileId }) =>
          registry.getDesktopApps(profileId)
            .length,
        {
          order: 20
        }
      ),

      information(
        "dock-applications",
        "Приложения Dock",
        ({ profileId }) =>
          registry.getDockApps(profileId)
            .length,
        {
          order: 30
        }
      )

    ].filter(Boolean)

  };

}

// ==================================================
// 08. NOTIFICATIONS
// ==================================================

function createNotificationsSection(navigation) {

  return {

    id: "notifications",

    name: "Уведомления и звуки",

    group: "system",

    scope: SCOPES.PROFILE,

    icon: "bell",

    order: 50,

    settings: [

      navigationAction(
        navigation,
        "openNotificationSettings",
        "notification-editor",
        "Настроить уведомления",
        {
          order: 10
        },
        ({ profileId }) => ({
          profileId
        })
      )

    ].filter(Boolean)

  };

}

// ==================================================
// 09. WORKING CYCLE
// ==================================================

function createWorkingCycleSection(navigation) {

  return {

    id: "working-cycle",

    name: "Рабочий цикл",

    group: "workspace",

    scope: SCOPES.SYSTEM,

    icon: "clock",

    order: 10,

    keywords: [
      "рабочий день",
      "сессия",
      "перерыв",
      "таймер",
      "блокировка"
    ],

    settings: [

      information(
        "automatic-break",
        "Автоматический перерыв",
        () =>
          CONFIG.features.automaticSessionBreak &&
          CONFIG.sessionInterface.breakScreen
            .automatic.enabled
            ? "Включён"
            : "Отключён",
        {
          order: 10
        }
      ),

      information(
        "idle-timeout",
        "Порог бездействия",
        () =>
          `${CONFIG.sessionInterface.breakScreen
            .automatic.inactivityMinutes} мин.`,
        {
          description:
            "Текущий системный интервал " +
            "автоматического перерыва.",
          order: 20
        }
      ),

      information(
        "session-policy",
        "Сессия во время перерыва",
        () => "Продолжается",
        {
          order: 30
        }
      ),

      navigationAction(
        navigation,
        "openBreakPhrases",
        "break-phrases",
        "Фразы перерыва",
        {
          order: 40
        }
      )

    ].filter(Boolean)

  };

}

// ==================================================
// 10. APPLICATIONS
// ==================================================

function createApplicationsSection() {

  return {

    id: "applications",

    name: "Приложения",

    group: "workspace",

    scope: SCOPES.PROFILE,

    icon: "layout-grid",

    order: 20,

    settings: [

      information(
        "available-count",
        "Доступные приложения",
        ({ profileId }) =>
          registry.getAppsForProfile(profileId)
            .length,
        {
          order: 10
        }
      ),

      {
        id: "application-list",

        name: "Приложения профиля",

        type: TYPES.CUSTOM,

        order: 20,

        mount({
          profileId,
          container
        }) {

          const list =
            document.createElement("div");

          list.className =
            "settings-application-list";

          const apps =
            registry.getAppsForProfile(
              profileId,
              {
                includeHidden: true
              }
            );

          for (const app of apps) {

            const row =
              document.createElement("div");

            row.className =
              "settings-application-row";

            const name =
              document.createElement("span");

            name.textContent = app.name;

            const version =
              document.createElement("small");

            version.textContent =
              app.version;

            row.append(name, version);

            list.append(row);

          }

          if (!apps.length) {

            list.textContent =
              "Нет доступных приложений.";

          }

          container.append(list);

          return () => list.remove();

        }

      }

    ]

  };

}

// ==================================================
// 11. CONNECTION INFORMATION
// ==================================================

function createConnectionSection() {

  return {

    id: "connection",

    name: "Подключение",

    group: "data",

    scope: SCOPES.SYSTEM,

    icon: "wifi",

    order: 10,

    settings: [

      information(
        "browser-connection",
        "Состояние сети браузера",
        () =>
          navigator.onLine
            ? "Сеть доступна"
            : "Нет подключения",
        {
          description:
            "Не является проверкой доступности " +
            "удалённого хранилища.",
          order: 10
        }
      )

    ]

  };

}

// ==================================================
// 12. STORAGE INFORMATION
// ==================================================

function createStorageSection() {

  return {

    id: "storage",

    name: "Хранилище",

    group: "data",

    scope: SCOPES.SYSTEM,

    icon: "database",

    order: 20,

    settings: [

      information(
        "local-available",
        "Локальное хранилище",
        async () => {

          const status =
            await storage.getStorageStatus();

          return status.localAvailable
            ? "Доступно"
            : "Недоступно";

        },
        {
          order: 10
        }
      ),

      information(
        "managed-records",
        "Управляемые записи",
        async () => {

          const status =
            await storage.getStorageStatus();

          return status.managedKeyCount ??
            "Недоступно";

        },
        {
          order: 20
        }
      ),

      information(
        "browser-usage",
        "Использовано в браузере",
        async () => {

          const status =
            await storage.getStorageStatus();

          return formatBytes(
            status.browserStorage.usage
          );

        },
        {
          description:
            "Приблизительный объём данных " +
            "всего origin, а не только записей DUAL.",
          order: 30
        }
      ),

      information(
        "browser-quota",
        "Доступная квота",
        async () => {

          const status =
            await storage.getStorageStatus();

          return formatBytes(
            status.browserStorage.quota
          );

        },
        {
          order: 40
        }
      ),

      information(
        "persistent-storage",
        "Защита от автоматической очистки",
        async () => {

          const status =
            await storage.getStorageStatus();

          const persistent =
            status.browserStorage.persistent;

          if (persistent === null) {
            return "Недоступно";
          }

          return persistent
            ? "Разрешена браузером"
            : "Не гарантирована";

        },
        {
          order: 50
        }
      )

    ]

  };

}

// ==================================================
// 13. DIAGNOSTICS
// ==================================================

function createDiagnosticsSection(navigation) {

  return {

    id: "diagnostics",

    name: "Диагностика",

    group: "dual",

    scope: SCOPES.SYSTEM,

    icon: "activity",

    order: 10,

    settings: [

      action(
        "diagnostics-center",
        "Открыть центр диагностики",
        async () => {

          if (navigation.openDiagnostics) {

            return navigation.openDiagnostics();

          }

          const url = new URL(
            "../tests/index.html",
            import.meta.url
          );

          window.open(
            url.href,
            "_blank",
            "noopener,noreferrer"
          );

        },
        {
          order: 10
        }
      ),

      information(
        "registered-apps",
        "Зарегистрированные приложения",
        () => registry.getAllApps().length,
        {
          order: 20
        }
      ),

      information(
        "dependency-graph",
        "Граф зависимостей",
        ({ profileId }) => {

          const diagnostics =
            registry.getRegistryDiagnostics(
              profileId
            );

          return diagnostics.dependencyGraphValid
            ? "Корректен"
            : "Требует проверки";

        },
        {
          order: 30
        }
      ),

      information(
        "settings-registry",
        "Реестр настроек",
        () => settingsRegistry.version,
        {
          order: 40
        }
      )

    ]

  };

}

// ==================================================
// 14. ABOUT DUAL
// ==================================================

function createAboutSection() {

  return {

    id: "about",

    name: "О системе",

    group: "dual",

    scope: SCOPES.SYSTEM,

    icon: "info",

    order: 30,

    settings: [

      information(
        "name",
        "Название",
        () => "DUAL.",
        {
          order: 10
        }
      ),

      information(
        "architecture",
        "Архитектура",
        () => "Personal Workspace",
        {
          order: 20
        }
      ),

      information(
        "settings-version",
        "Версия системных настроек",
        () => SYSTEM_SETTINGS_VERSION,
        {
          order: 30
        }
      )

    ]

  };

}

// ==================================================
// 15. INITIALIZATION
// ==================================================

export function initializeSystemSettings({
  navigation = {}
} = {}) {

  if (initialized) {
    return getSystemSettingsDiagnostics();
  }

  validateNavigation(navigation);

  const sections = [

    createGeneralSection(),

    createProfilesSection(),

    createAppearanceSection(navigation),

    createSystemScreensSection(navigation),

    createDesktopSection(navigation),

    createNotificationsSection(navigation),

    createWorkingCycleSection(navigation),

    createApplicationsSection(),

    createConnectionSection(),

    createStorageSection(),

    createDiagnosticsSection(navigation),

    createAboutSection()

  ];

  unregister =
    settingsRegistry.registerSections(sections);

  initialized = true;

  return getSystemSettingsDiagnostics();

}

// ==================================================
// 16. CLEANUP
// ==================================================

export function destroySystemSettings() {

  if (!initialized) {
    return false;
  }

  unregister?.();

  unregister = null;

  initialized = false;

  return true;

}

// ==================================================
// 17. DIAGNOSTICS
// ==================================================

export function getSystemSettingsDiagnostics() {

  return {

    version: SYSTEM_SETTINGS_VERSION,

    initialized,

    registry: settingsRegistry.getDiagnostics({

      profileId: profiles.getActiveId()

    }),

    policy: {

      existingControllers: true,

      duplicateStorage: false,

      independentProfiles: true,

      emptySectionsHidden: true,

      futureSectionsRegistered: false

    }

  };

}

// ==================================================
// 18. PUBLIC API
// ==================================================

export const systemSettings = Object.freeze({

  version: SYSTEM_SETTINGS_VERSION,

  initialize: initializeSystemSettings,

  destroy: destroySystemSettings,

  getDiagnostics: getSystemSettingsDiagnostics

});

export default systemSettings;
