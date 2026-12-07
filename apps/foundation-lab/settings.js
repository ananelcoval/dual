
// ==================================================
// DUAL. — Foundation Lab Settings
// Foundation 01.11
// Version: 1.0.0
// ==================================================

import {
  getLabSettings,
  setLabSetting,
  getLabDiagnostics
} from "./data.js";

import connectivity from "../../core/connectivity.js";

export const LAB_SETTINGS_VERSION = "1.0.0";

// ==================================================
// 01. SESSION DIAGNOSTICS
// ==================================================

const runtime = new Map();

function getRuntime(profileId) {
  if (!runtime.has(profileId)) {
    runtime.set(profileId, {
      actionCount: 0,
      customMounts: 0,
      customCleanups: 0,
      activeCustomInstances: 0,
      testNumber: 10
    });
  }

  return runtime.get(profileId);
}

export function getLabSettingsDiagnostics(profileId) {
  return {
    ...getRuntime(profileId)
  };
}

// ==================================================
// 02. CUSTOM INTERFACE
// ==================================================

function mountDiagnosticControl({
  container,
  profileId,
  signal
}) {
  const state = getRuntime(profileId);

  state.customMounts++;
  state.activeCustomInstances++;

  const root = document.createElement("div");
  const information = document.createElement("p");
  const button = document.createElement("button");
  const output = document.createElement("pre");

  root.className = "foundation-lab-settings";
  information.textContent =
    `Тестовый интерфейс · ${profileId}`;

  button.type = "button";
  button.className = "settings-button";
  button.textContent = "Проверить";

  output.style.whiteSpace = "pre-wrap";
  output.style.overflowWrap = "anywhere";

  output.setAttribute("role", "status");

  let disposed = false;
  let pending = false;

  function render() {
    output.textContent = JSON.stringify(
      getLabSettingsDiagnostics(profileId),
      null,
      2
    );
  }

  async function inspect() {
    if (
      disposed ||
      pending ||
      signal?.aborted
    ) {
      return;
    }

    pending = true;
    button.disabled = true;

    output.textContent = "Проверка…";

    try {
      const data = await getLabDiagnostics({
        profileId
      });

      if (disposed || signal?.aborted) {
        return;
      }

      output.textContent = JSON.stringify({
        settings:
          getLabSettingsDiagnostics(profileId),

        data,

        connectivity:
          connectivity.getState()
      }, null, 2);

    } catch (error) {

      if (!disposed && !signal?.aborted) {
        output.textContent =
          error.message || String(error);
      }

    } finally {

      pending = false;

      if (!disposed && !signal?.aborted) {
        button.disabled = false;
      }
    }
  }

  button.addEventListener("click", inspect);

  root.append(
    information,
    button,
    output
  );

  container.append(root);

  render();

  return function cleanup() {

    if (disposed) return;

    disposed = true;

    state.customCleanups++;
    state.activeCustomInstances--;

    button.removeEventListener(
      "click",
      inspect
    );

    root.remove();
  };
}

// ==================================================
// 03. APPLICATION SETTINGS
// ==================================================

export const settingsSections = [

  {
    id: "general",

    name: "Foundation Lab",

    icon: "flask-conical",

    order: 900,

    description:
      "Изолированные настройки интеграционного приложения.",

    keywords: [
      "диагностика",
      "foundation",
      "lab",
      "тестирование"
    ],

    settings: [

      // 01. TOGGLE

      {
        id: "show-archived",

        name: "Показывать архив",

        description:
          "Проверка сохранения логического параметра.",

        type: "toggle",

        order: 10,

        async get({ profileId }) {
          const settings =
            await getLabSettings(profileId);

          return settings.showArchived;
        },

        async set(value, { profileId }) {
          return setLabSetting(
            "showArchived",
            value,
            profileId
          );
        }
      },

      // 02. SELECT

      {
        id: "display-mode",

        name: "Режим отображения",

        description:
          "Проверка сохранения выбранного варианта.",

        type: "select",

        order: 20,

        options: [
          {
            value: "list",
            label: "Список"
          },
          {
            value: "compact",
            label: "Компактный"
          }
        ],

        async get({ profileId }) {
          const settings =
            await getLabSettings(profileId);

          return settings.displayMode;
        },

        async set(value, { profileId }) {
          return setLabSetting(
            "displayMode",
            value,
            profileId
          );
        }
      },

      // 03. NUMBER

      {
        id: "test-number",

        name: "Тестовое число",

        description:
          "Временное значение. Проверка диапазона и шага.",

        type: "number",

        order: 30,

        min: 0,

        max: 100,

        step: 5,

        get({ profileId }) {
          return getRuntime(profileId)
            .testNumber;
        },

        set(value, { profileId }) {
          getRuntime(profileId)
            .testNumber = value;
        }
      },

      // 04. TEXT

      {
        id: "application-label",

        name: "Название рабочего пространства",

        description:
          "Проверка текстового параметра и изоляции профилей.",

        type: "text",

        order: 40,

        maxLength: 80,

        placeholder: "Foundation Lab",

        validate(value) {
          return value.trim().length > 0
            || "Название не может быть пустым.";
        },

        async get({ profileId }) {
          const settings =
            await getLabSettings(profileId);

          return settings.label;
        },

        async set(value, { profileId }) {
          return setLabSetting(
            "label",
            value.trim(),
            profileId
          );
        }
      },

      // 05. ACTION

      {
        id: "test-action",

        name: "Тестовое действие",

        description:
          "Увеличивает временный счётчик. Не изменяет пользовательские данные.",

        type: "action",

        order: 50,

        confirmation:
          "Выполнить тестовое действие Foundation Lab?",

        run({ profileId }) {
          const state =
            getRuntime(profileId);

          state.actionCount++;

          return state.actionCount;
        }
      },

      // 06. INFORMATION

      {
        id: "action-count",

        name: "Выполнено тестовых действий",

        type: "information",

        order: 60,

        get({ profileId }) {
          return getRuntime(profileId)
            .actionCount;
        }
      },

      // 07. CUSTOM

      {
        id: "diagnostic-control",

        name: "Интеграционная диагностика",

        description:
          "Проверка подключения и освобождения ресурсов пользовательского компонента.",

        type: "custom",

        order: 70,

        mount: mountDiagnosticControl
      }

    ]
  }
];
