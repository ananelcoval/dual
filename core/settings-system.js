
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
import trash from "./trash.js";
import {
  createGitHubConnectionSetting,
  createRemoteStorageSetting
} from "../engines/hosting/settings.js";
export const SYSTEM_SETTINGS_VERSION = "1.1.0";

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
      ),

      createGitHubConnectionSetting()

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
      ),

      createRemoteStorageSetting()

    ]

  };

}

// ==================================================
// SYSTEM TRASH
// ==================================================

function createTrashSection() {

  return {
    id: "trash",
    name: "Корзина",
    group: "data",
    scope: SCOPES.PROFILE,
    icon: "trash-2",
    order: 30,

    keywords: [
      "корзина",
      "архив",
      "удаление",
      "восстановление"
    ],

    settings: [
      {
        id: "trash-objects",
        name: "Удалённые объекты",
        type: TYPES.CUSTOM,
        order: 10,

        description:
          "Объекты восстанавливаются в архив " +
          "исходного приложения.",

        mount: mountTrashSettings
      }
    ]
  };
}

function mountTrashSettings({
  profileId,
  container,
  signal
}) {

  if (signal?.aborted) return;

  function createElement(tag, className, text) {
    const element = document.createElement(tag);

    if (className) {
      element.className = className;
    }

    if (text !== undefined) {
      element.textContent = text;
    }

    return element;
  }

  function createButton(text, handler) {
    const button = createElement(
      "button",
      "settings-button",
      text
    );

    button.type = "button";
    button.addEventListener("click", handler);

    return button;
  }

  const root = createElement(
    "div",
    "settings-inline-editor"
  );

  const search = createElement(
    "input",
    "settings-input"
  );

  search.type = "search";
  search.placeholder = "Поиск объектов";
  search.setAttribute(
    "aria-label",
    "Поиск объектов в корзине"
  );

  const filter = createElement(
    "select",
    "settings-select"
  );

  filter.setAttribute(
    "aria-label",
    "Приложение"
  );

  const allOption = createElement(
    "option",
    null,
    "Все приложения"
  );

  allOption.value = "";
  filter.append(allOption);

  const summary = createElement(
    "span",
    "settings-field-message"
  );

  summary.setAttribute("role", "status");

  const message = createElement(
    "span",
    "settings-field-message"
  );

  message.setAttribute("role", "status");
  message.setAttribute("aria-live", "polite");

  const list = createElement(
    "div",
    "settings-application-list"
  );

  let disposed = false;
  let busy = false;
  let loading = false;
  let refreshPending = false;
  let snapshot = null;

  function isActive() {
    return !disposed && !signal?.aborted;
  }

  function normalize(value) {
    return String(value ?? "")
      .normalize("NFKC")
      .trim()
      .toLocaleLowerCase("ru-RU");
  }

  function formatDate(value) {
    if (!value) return "Дата не указана";

    const date = new Date(value);

    if (!Number.isFinite(date.getTime())) {
      return "Дата не указана";
    }

    return new Intl.DateTimeFormat("ru-RU", {
      dateStyle: "medium",
      timeStyle: "short"
    }).format(date);
  }

  function getErrorMessage(error) {
    switch (error?.code) {

      case "REVISION_CONFLICT":
        return "Объект изменился. Список обновлён.";

      case "OBJECT_NOT_FOUND":
      case "TRASH_OBJECT_NOT_FOUND":
        return "Объект больше не находится в корзине.";

      case "OBJECT_IN_USE":
        return "Удаление невозможно: объект используется.";

      case "DEPENDENCY_CHECK_INCOMPLETE":
        return "Не удалось проверить все зависимости.";

      case "ADAPTER_UNAVAILABLE":
        return "Хранилище приложения недоступно.";

      case "DATA_LOCK_UNAVAILABLE":
        return "Безопасное изменение данных недоступно.";

      case "INVALID_TRANSITION":
        return "Состояние объекта изменилось.";

      default:
        return "Не удалось выполнить операцию.";
    }
  }

  function updateControls() {
    const disabled = busy || loading;

    search.disabled = disabled;
    filter.disabled = disabled;
    refreshButton.disabled = disabled;

    for (const button of list.querySelectorAll(
      "button"
    )) {
      button.disabled = disabled;
    }
  }

  function updateFilter() {
    const selected = filter.value;

    const applications = new Map();

    for (const item of snapshot.items) {
      applications.set(
        item.ref.appId,
        item.applicationName
      );
    }

    filter.replaceChildren(allOption);

    const sorted = [...applications.entries()]
      .sort((a, b) =>
        a[1].localeCompare(b[1], "ru")
      );

    for (const [appId, name] of sorted) {
      const option = createElement(
        "option",
        null,
        name
      );

      option.value = appId;
      filter.append(option);
    }

    filter.value = applications.has(selected)
      ? selected
      : "";
  }

  async function perform(operation) {
    if (!isActive() || busy || loading) {
      return;
    }

    busy = true;
    message.textContent = "";
    updateControls();

    try {
      const result = await operation();

      if (
        isActive() &&
        typeof result === "string"
      ) {
        message.textContent = result;
      }

    } catch (error) {
      if (isActive()) {
        message.textContent =
          getErrorMessage(error);
      }

    } finally {
      busy = false;

      if (isActive()) {
        await refresh();
      }
    }
  }

  function restoreObject(item) {
    return perform(async () => {

      await trash.restore(item.ref, {
        profileId,
        expectedRevision: item.revision
      });

      return "Объект возвращён в архив приложения.";
    });
  }

  function deleteObject(item) {
    return perform(async () => {

      const inspection =
        await trash.inspectDeletion(
          item.ref,
          { profileId }
        );

      if (!isActive()) return;

      if (
        inspection.expectedRevision !==
        item.revision
      ) {
        return "Объект изменился. Повтори операцию.";
      }

      if (!inspection.complete) {
        return (
          "Удаление заблокировано: " +
          "проверка зависимостей не завершена."
        );
      }

      if (!inspection.canDelete) {
        return (
          "Удаление заблокировано. " +
          `Обнаружено связей: ${inspection.referenceCount}.`
        );
      }

      const confirmed = window.confirm(
        `Окончательно удалить «${item.title}»?\n\n` +
        `Приложение: ${item.applicationName}.\n\n` +
        "Восстановить объект после удаления " +
        "будет невозможно."
      );

      if (!confirmed || !isActive()) {
        return;
      }

      await trash.remove(item.ref, {
        profileId,
        expectedRevision:
          inspection.expectedRevision,
        confirmed: true
      });

      return "Объект окончательно удалён.";
    });
  }

  function render() {
    if (!isActive() || !snapshot) {
      return;
    }

    const query = normalize(search.value);

    const terms = query
      ? query.split(/\s+/)
      : [];

    const items = snapshot.items.filter(item => {
      if (
        filter.value &&
        item.ref.appId !== filter.value
      ) {
        return false;
      }

      const searchable = normalize([
        item.title,
        item.applicationName,
        item.ref.type,
        item.ref.id
      ].join(" "));

      return terms.every(term =>
        searchable.includes(term)
      );
    });

    summary.textContent =
      `Показано: ${items.length}. ` +
      `Всего доступных: ${snapshot.total}.`;

    if (!snapshot.complete) {
      summary.textContent +=
        " Некоторые хранилища недоступны. " +
        "Список может быть неполным.";
    }

    list.replaceChildren();

    if (!items.length) {
      list.append(
        createElement(
          "span",
          "settings-field-message",

          !snapshot.complete
            ? "Не удалось подтвердить полный состав корзины."
            : snapshot.total === 0
              ? "Корзина пуста."
              : "По заданным параметрам ничего не найдено."
        )
      );
    }

    for (const item of items) {

      const row = createElement(
        "div",
        "settings-application-row"
      );

      row.style.flexWrap = "wrap";

      const details = createElement("div");

      details.style.flex = "1 1 180px";
      details.style.minWidth = "0";
      details.style.overflowWrap = "anywhere";

      const name = createElement(
        "span",
        null,
        item.title
      );

      const metadata = createElement(
        "small",
        null,
        `${item.applicationName} · ` +
        `${formatDate(item.trashedAt)}`
      );

      metadata.style.display = "block";

      details.append(name, metadata);

      const controls = createElement("div");

      controls.style.display = "flex";
      controls.style.flexWrap = "wrap";
      controls.style.gap = "8px";

      const restore = createButton(
        "Восстановить",
        () => restoreObject(item)
      );

      const remove = createButton(
        "Удалить навсегда",
        () => deleteObject(item)
      );

      restore.setAttribute(
        "aria-label",
        `Восстановить ${item.title}`
      );

      remove.setAttribute(
        "aria-label",
        `Окончательно удалить ${item.title}`
      );

      controls.append(restore, remove);

      row.append(details, controls);
      list.append(row);
    }

    updateControls();
  }

  async function refresh() {
    if (!isActive()) return;

    if (loading || busy) {
      refreshPending = true;
      return;
    }

    loading = true;
    refreshPending = false;

    summary.textContent = "Загрузка корзины…";

    updateControls();

    try {
      const result = await trash.list({
        profileId
      });

      if (!isActive()) return;

      snapshot = result;

      updateFilter();
      render();

    } catch {

      if (isActive()) {
        snapshot = null;

        list.replaceChildren();

        summary.textContent =
          "Не удалось получить содержимое корзины.";

        message.textContent =
          "Попробуй обновить список.";
      }

    } finally {

      loading = false;

      if (isActive()) {
        updateControls();

        if (refreshPending) {
          refreshPending = false;
          void refresh();
        }
      }
    }
  }

  const refreshButton = createButton(
    "Обновить",
    () => refresh()
  );

  const policy = createElement(
    "small",
    null,
    "Автоматическая очистка не производится. " +
    "Окончательное удаление требует подтверждения " +
    "и проверки зависимостей."
  );

  search.addEventListener("input", render);
  filter.addEventListener("change", render);

  const unsubscribe = trash.subscribe(() => {
    void refresh();
  });

  root.append(
    search,
    filter,
    refreshButton,
    summary,
    list,
    message,
    policy
  );

  container.append(root);

  void refresh();

  function dispose() {
    if (disposed) return;

    disposed = true;

    unsubscribe();

    search.removeEventListener("input", render);
    filter.removeEventListener("change", render);

    signal?.removeEventListener(
      "abort",
      dispose
    );

    root.remove();
  }

  signal?.addEventListener(
    "abort",
    dispose,
    { once: true }
  );

  return dispose;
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

    createTrashSection(),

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
