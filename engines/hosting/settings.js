
/* ==================================================
   DUAL.
   Hosting Engine — Settings
   Version 1.0.0
================================================== */

import {
  SETTINGS_TYPES,
  SETTINGS_SCOPES
} from "../../core/settings-registry.js";

import {
  getProviderStates
} from "../../core/connectivity.js";

import {
  getStorageStatuses,
  connectStorage,
  disconnectStorage,
  disconnectAllStorages
} from "./storage-registry.js";

import {
  verifyGitHubStorage,
  getRepositoryInfo
} from "./github-provider.js";

/* ==================================================
   Settings definition
================================================== */

export function createHostingSettingsSection() {

  return {

    id: "hosting-storage",

    name: "Хранилища",

    group: "data",

    scope: SETTINGS_SCOPES.SYSTEM,

    icon: "database",

    order: 25,

    keywords: [
      "hosting",
      "github",
      "репозиторий",
      "хранилище",
      "фотографии",
      "подключение"
    ],

    description:
      "Подключение внешних хранилищ DUAL.",

    settings: [

      {

        id: "github-connection",

        name: "Подключение GitHub",

        type: SETTINGS_TYPES.CUSTOM,

        order: 10,

        mount: mountHostingSettings

      }

    ]

  };

}

/* ==================================================
   Interface
================================================== */

function mountHostingSettings({
  container,
  signal
}) {

  let disposed = false;
  let busy = false;

  function element(tag, text, className) {

    const node = document.createElement(tag);

    if (text !== undefined) {

      node.textContent = text;

    }

    if (className) {

      node.className = className;

    }

    return node;

  }

  const root = element(
    "div",
    undefined,
    "settings-inline-editor"
  );

  root.style.display = "flex";
  root.style.flexDirection = "column";
  root.style.alignItems = "stretch";
  root.style.gap = "12px";
  root.style.width = "100%";

  const description = element(
    "p",
    "Подключите приватное хранилище данных " +
    "и публичное хранилище изображений."
  );

  const tokenLabel = element(
    "label",
    "Personal Access Token"
  );

  const tokenInput = element(
    "input",
    undefined,
    "settings-input"
  );

  tokenInput.type = "password";
  tokenInput.placeholder = "Токен GitHub";
  tokenInput.autocomplete = "off";
  tokenInput.spellcheck = false;

  tokenLabel.appendChild(tokenInput);

  const actions = element("div");

  actions.style.display = "flex";
  actions.style.flexWrap = "wrap";
  actions.style.gap = "8px";

  const connectButton = element(
    "button",
    "Подключить",
    "settings-button"
  );

  const verifyButton = element(
    "button",
    "Проверить",
    "settings-button"
  );

  const disconnectButton = element(
    "button",
    "Отключить",
    "settings-button"
  );

  for (const button of [
    connectButton,
    verifyButton,
    disconnectButton
  ]) {

    button.type = "button";

    actions.appendChild(button);

  }

  const statusList = element("div");

  statusList.style.display = "grid";
  statusList.style.gap = "8px";

  const message = element("p");

  message.setAttribute("role", "status");
  message.setAttribute("aria-live", "polite");

  const securityNote = element(
    "p",
    "Токен хранится только в оперативной " +
    "памяти текущей страницы. После перезагрузки " +
    "потребуется повторное подключение."
  );

  securityNote.style.opacity = "0.65";
  securityNote.style.fontSize = "12px";

  root.append(
    description,
    tokenLabel,
    actions,
    statusList,
    message,
    securityNote
  );

  container.appendChild(root);

  /* ==============================================
     Interface state
  ============================================== */

  function isActive() {

    return !disposed && !signal?.aborted;

  }

  function setBusy(value) {

    busy = value;

    tokenInput.disabled = value;
    connectButton.disabled = value;
    verifyButton.disabled = value;
    disconnectButton.disabled = value;

  }

  function setMessage(value) {

    if (!isActive()) return;

    message.textContent = value;

  }

  function getStatusName(status) {

    const names = {

      verified: "Подключено",
      unknown: "Требуется проверка",
      checking: "Проверяется",
      unavailable: "Недоступно",
      blocked: "OFFLINE"

    };

    return names[status] || "Не подключено";

  }

  /* ==============================================
     Storage status
  ============================================== */

  async function renderStatuses() {

    const storages = await getStorageStatuses();

    if (!isActive()) return;

    const providers = getProviderStates();

    const states = new Map(
      providers.map(provider => [
        provider.id,
        provider
      ])
    );

    statusList.replaceChildren();

    for (const storage of storages) {

      const card = element("div");

      card.style.padding = "12px";
      card.style.border =
        "1px solid var(--settings-border, #9995)";
      card.style.borderRadius = "8px";

      const title = element(
        "strong",
        storage.name
      );

      const repository = element(
        "div",
        `${storage.owner}/${storage.repository}`
      );

      repository.style.fontSize = "12px";
      repository.style.opacity = "0.7";

      const purpose = element(
        "div",
        storage.purpose === "media"
          ? "Публичные изображения"
          : "Приватные данные"
      );

      purpose.style.fontSize = "12px";

      const provider = states.get(
        `hosting.github.${storage.id}`
      );

      const status = element(
        "div",
        getStatusName(provider?.status)
      );

      status.style.marginTop = "8px";
      status.style.fontSize = "12px";
      status.style.fontWeight = "600";

      card.append(
        title,
        repository,
        purpose,
        status
      );

      statusList.appendChild(card);

    }

  }

  /* ==============================================
     Operation wrapper
  ============================================== */

  async function run(operation) {

    if (busy || !isActive()) return;

    setBusy(true);

    try {

      await operation();

    } catch {

      setMessage(
        "Операция не выполнена. Проверьте " +
        "подключение, настройки репозиториев " +
        "и разрешения токена."
      );

    } finally {

      if (isActive()) {

        try {

          await renderStatuses();

        } catch {

          setMessage(
            "Не удалось обновить статус хранилищ."
          );

        } finally {

          setBusy(false);

        }

      }

    }

  }

  /* ==============================================
     Connect
  ============================================== */

  async function connect() {

    const token = tokenInput.value.trim();

    if (!token) {

      setMessage("Введите токен GitHub.");

      return;

    }

    tokenInput.value = "";

    await run(async () => {

      setMessage("Подключение хранилищ…");

      const storages = await getStorageStatuses();

      if (!isActive()) return;

      const results = [];

      for (const storage of storages) {

        if (!isActive()) return;

        if (!storage.enabled) continue;

        if (storage.connected) {

          disconnectStorage(storage.id);

        }

        try {

          const result = await connectStorage(
            storage.id,
            token
          );

          if (result.status !== "verified") {

            disconnectStorage(storage.id);

            results.push(
              `${storage.name}: проверка не пройдена`
            );

            continue;

          }

          results.push(
            `${storage.name}: подключено`
          );

        } catch {

          disconnectStorage(storage.id);

          results.push(
            `${storage.name}: ошибка подключения`
          );

        }

      }

      setMessage(results.join(" · "));

    });

  }

  /* ==============================================
     Verify
  ============================================== */

  async function verify() {

    await run(async () => {

      setMessage("Проверка хранилищ…");

      const storages = await getStorageStatuses();

      const results = [];

      for (const storage of storages) {

        if (!isActive()) return;

        if (!storage.connected) continue;

        try {

          const state = await verifyGitHubStorage(
            storage.id
          );

          if (state.status !== "verified") {

            results.push(
              `${storage.name}: недоступно`
            );

            continue;

          }

          const info = await getRepositoryInfo(
            storage.id
          );

          results.push(
            `${storage.name}: доступно, ` +
            `${info.sizeKB ?? 0} КБ`
          );

        } catch {

          results.push(
            `${storage.name}: ошибка проверки`
          );

        }

      }

      setMessage(
        results.length
          ? results.join(" · ")
          : "Нет подключённых хранилищ."
      );

    });

  }

  /* ==============================================
     Disconnect
  ============================================== */

  async function disconnect() {

    await run(async () => {

      disconnectAllStorages();

      tokenInput.value = "";

      setMessage(
        "Все хранилища отключены."
      );

    });

  }

  /* ==============================================
     Events
  ============================================== */

  connectButton.addEventListener(
    "click",
    connect
  );

  verifyButton.addEventListener(
    "click",
    verify
  );

  disconnectButton.addEventListener(
    "click",
    disconnect
  );

  renderStatuses().catch(() => {

    setMessage(
      "Не удалось прочитать реестр хранилищ."
    );

  });

  /* ==============================================
     Cleanup
  ============================================== */

  return () => {

    disposed = true;

    tokenInput.value = "";

    connectButton.removeEventListener(
      "click",
      connect
    );

    verifyButton.removeEventListener(
      "click",
      verify
    );

    disconnectButton.removeEventListener(
      "click",
      disconnect
    );

    root.remove();

  };

}
