
/* ==================================================
   DUAL.
   Hosting Engine — Settings
   Version 1.1.0
================================================== */

import {
  SETTINGS_TYPES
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
  getRepositoryInfo,
  getRememberedGitHubToken,
  rememberGitHubToken,
  forgetGitHubToken
} from "./github-provider.js";

/* ==================================================
   Settings definitions
================================================== */

export function createGitHubConnectionSetting() {

  return {

    id: "github-connection",

    name: "GitHub",

    type: SETTINGS_TYPES.CUSTOM,

    order: 20,

    mount: mountGitHubConnection

  };

}

export function createRemoteStorageSetting() {

  return {

    id: "remote-storages",

    name: "Удалённые хранилища",

    type: SETTINGS_TYPES.CUSTOM,

    order: 60,

    mount: mountRemoteStorages

  };

}

/* ==================================================
   Interface helpers
================================================== */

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

function createRoot() {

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

  return root;

}

function createButton(text) {

  const button = element(
    "button",
    text,
    "settings-button"
  );

  button.type = "button";

  return button;

}

function createMessage() {

  const message = element(
    "span",
    undefined,
    "settings-field-message"
  );

  message.setAttribute("role", "status");
  message.setAttribute("aria-live", "polite");

  return message;

}

function getStatusName(status) {

  return {

    verified: "Подключено",
    unknown: "Требуется проверка",
    checking: "Проверяется",
    unavailable: "Недоступно",
    blocked: "OFFLINE"

  }[status] || "Не подключено";

}

/* ==================================================
   GitHub connection
================================================== */

function mountGitHubConnection({
  container,
  signal
}) {

  if (signal?.aborted) return;

  let disposed = false;
  let busy = false;

  const root = createRoot();

  const description = element(
    "small",
    "Авторизация для доступа к хранилищам DUAL."
  );

  const tokenInput = element(
    "input",
    undefined,
    "settings-input"
  );

  tokenInput.type = "password";
  tokenInput.autocomplete = "off";
  tokenInput.spellcheck = false;

  tokenInput.setAttribute(
    "aria-label",
    "Токен GitHub"
  );

  const rememberLabel = element("label");

  rememberLabel.style.display = "flex";
  rememberLabel.style.alignItems = "center";
  rememberLabel.style.gap = "8px";
  rememberLabel.style.fontSize = "12px";

  const remember = element("input");

  remember.type = "checkbox";

  remember.checked = Boolean(
    getRememberedGitHubToken()
  );

  rememberLabel.append(
    remember,
    document.createTextNode(
      "Запомнить токен на этом устройстве"
    )
  );

  const securityNote = element(
    "small",
    "При запоминании токен хранится в браузере " +
    "без шифрования. Используйте только на " +
    "доверенном устройстве. Без запоминания " +
    "токен действует до перезагрузки страницы."
  );

  securityNote.style.opacity = "0.7";
  securityNote.style.lineHeight = "1.6";

  const status = element("strong");

  const message = createMessage();

  const actions = element("div");

  actions.style.display = "flex";
  actions.style.flexWrap = "wrap";
  actions.style.gap = "8px";

  const connectButton = createButton(
    "Подключить"
  );

  const verifyButton = createButton(
    "Проверить"
  );

  const disconnectButton = createButton(
    "Отключить токен"
  );

  actions.append(
    connectButton,
    verifyButton,
    disconnectButton
  );

  function isActive() {

    return !disposed && !signal?.aborted;

  }

  function setBusy(value) {

    busy = value;

    for (const control of [
      tokenInput,
      remember,
      connectButton,
      verifyButton,
      disconnectButton
    ]) {

      control.disabled = value;

    }

  }

  function setMessage(text) {

    if (isActive()) {

      message.textContent = text;

    }

  }

  async function refreshStatus() {

    const storages = await getStorageStatuses();

    if (!isActive()) return;

    const providers = getProviderStates();

    const connected = storages.filter(storage =>

      storage.connected &&
      providers.some(provider =>

        provider.id ===
          `hosting.github.${storage.id}` &&

        provider.status === "verified"

      )

    ).length;

    const total = storages.filter(
      storage => storage.enabled
    ).length;

    const saved = Boolean(
      getRememberedGitHubToken()
    );

    status.textContent = connected
      ? `Подключено хранилищ: ${connected} из ${total}`
      : saved
        ? "Токен сохранён. Требуется подключение."
        : "GitHub не подключён";

    tokenInput.placeholder = saved
      ? "Токен сохранён на устройстве"
      : "Введите токен GitHub";

  }

  async function run(operation) {

    if (busy || !isActive()) return;

    setBusy(true);

    try {

      await operation();

    } catch {

      setMessage(
        "Операция не выполнена. " +
        "Проверьте подключение и разрешения токена."
      );

    } finally {

      if (isActive()) {

        try {

          await refreshStatus();

        } catch {

          setMessage(
            "Не удалось обновить статус подключения."
          );

        }

        setBusy(false);

      }

    }

  }

  async function connect() {

    const token =
      tokenInput.value.trim() ||
      getRememberedGitHubToken();

    if (!token) {

      setMessage("Введите токен GitHub.");

      return;

    }

    const shouldRemember = remember.checked;

    tokenInput.value = "";

    await run(async () => {

      setMessage("Подключение…");

      if (!shouldRemember) {

        if (!forgetGitHubToken()) {

          setMessage(
            "Не удалось удалить сохранённый токен."
          );

          return;

        }

      }

      const storages = (
        await getStorageStatuses()
      ).filter(storage => storage.enabled);

      if (!storages.length) {

        setMessage("Нет доступных хранилищ.");

        return;

      }

      const results = [];

      let verified = 0;

      for (const storage of storages) {

        if (!isActive()) return;

        disconnectStorage(storage.id);

        try {

          const result = await connectStorage(
            storage.id,
            token
          );

          if (result.status !== "verified") {

            throw new Error(
              "Проверка не пройдена."
            );

          }

          verified++;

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

      if (
        shouldRemember &&
        verified === storages.length &&
        isActive()
      ) {

        if (rememberGitHubToken(token)) {

          results.push("Токен сохранён");

        } else {

          results.push(
            "Не удалось сохранить токен"
          );

        }

      }

      setMessage(results.join(" · "));

    });

  }

  async function verify() {

    await run(async () => {

      const storages = await getStorageStatuses();

      const results = [];

      for (const storage of storages) {

        if (!isActive()) return;

        if (!storage.connected) continue;

        try {

          const state =
            await verifyGitHubStorage(
              storage.id
            );

          results.push(
            `${storage.name}: ` +
            getStatusName(state.status)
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

  async function disconnect() {

    await run(async () => {

      disconnectAllStorages();

      const removed = forgetGitHubToken();

      tokenInput.value = "";
      remember.checked = false;

      setMessage(

        removed
          ? "GitHub отключён. Токен удалён из браузера."
          : "GitHub отключён, но удалить сохранённый " +
            "токен не удалось."

      );

    });

  }

  function updateRemember() {

    if (!remember.checked) {

      const removed = forgetGitHubToken();

      setMessage(

        removed
          ? "Запоминание токена отключено."
          : "Не удалось удалить сохранённый токен."

      );

      void refreshStatus().catch(() => {});

    }

  }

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

  remember.addEventListener(
    "change",
    updateRemember
  );

  root.append(
    description,
    status,
    tokenInput,
    rememberLabel,
    securityNote,
    actions,
    message
  );

  container.append(root);

  void refreshStatus().catch(() => {

    setMessage(
      "Не удалось проверить подключение."
    );

  });

  function dispose() {

    if (disposed) return;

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

    remember.removeEventListener(
      "change",
      updateRemember
    );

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

/* ==================================================
   Remote storage information
================================================== */

function mountRemoteStorages({
  container,
  signal
}) {

  if (signal?.aborted) return;

  let disposed = false;
  let busy = false;

  const root = createRoot();

  const list = element(
    "div",
    undefined,
    "settings-application-list"
  );

  const message = createMessage();

  const refreshButton = createButton(
    "Обновить"
  );

  function isActive() {

    return !disposed && !signal?.aborted;

  }

  async function refresh() {

    if (!isActive() || busy) return;

    busy = true;
    refreshButton.disabled = true;

    message.textContent = "Загрузка…";

    try {

      const storages =
        await getStorageStatuses();

      if (!isActive()) return;

      const providers = getProviderStates();

      const fragment =
        document.createDocumentFragment();

      for (const storage of storages) {

        const row = element(
          "div",
          undefined,
          "settings-application-row"
        );

        row.style.flexWrap = "wrap";
        row.style.gap = "12px";

        const details = element("div");

        details.style.flex = "1 1 180px";
        details.style.minWidth = "0";
        details.style.overflowWrap = "anywhere";

        const title = element(
          "strong",
          storage.name
        );

        const repository = element(
          "small",
          `${storage.owner}/${storage.repository}`
        );

        repository.style.display = "block";

        const purpose = element(
          "small",
          storage.purpose === "media"
            ? "Публичные изображения"
            : "Приватные данные"
        );

        purpose.style.display = "block";

        details.append(
          title,
          repository,
          purpose
        );

        const provider = providers.find(item =>

          item.id ===
          `hosting.github.${storage.id}`

        );

        const information = element(
          "div"
        );

        information.style.textAlign = "right";

        const status = element(
          "small",
          getStatusName(provider?.status)
        );

        status.style.display = "block";

        information.append(status);

        if (
          storage.connected &&
          provider?.status === "verified"
        ) {

          try {

            const info = await getRepositoryInfo(
              storage.id
            );

            if (!isActive()) return;

            if (Number.isFinite(info.sizeKB)) {

              const size = element(
                "small",
                `${info.sizeKB} КБ · размер репозитория`
              );

              size.style.display = "block";

              information.append(size);

            }

          } catch {

            information.append(
              element(
                "small",
                "Размер недоступен"
              )
            );

          }

        }

        row.append(
          details,
          information
        );

        fragment.append(row);

      }

      if (!isActive()) return;

      list.replaceChildren(fragment);

      message.textContent = "";

    } catch {

      if (isActive()) {

        message.textContent =
          "Не удалось получить список хранилищ.";

      }

    } finally {

      busy = false;

      if (isActive()) {

        refreshButton.disabled = false;

      }

    }

  }

  refreshButton.addEventListener(
    "click",
    refresh
  );

  root.append(
    list,
    refreshButton,
    message
  );

  container.append(root);

  void refresh();

  function dispose() {

    if (disposed) return;

    disposed = true;

    refreshButton.removeEventListener(
      "click",
      refresh
    );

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
