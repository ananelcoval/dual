
/* ==================================================
   DUAL.
   Hosting Engine — Settings
   Version 1.2.0
================================================== */

import {
  SETTINGS_TYPES
} from "../../core/settings-registry.js";

import {
  getStorageStatuses,
  refreshStorageInfo
} from "./storage-registry.js";

import {
  getAuthorizationState,
  connectHosting,
  disconnectHosting,
  restoreHostingConnections,
  forgetRememberedAuthorization,
  addHostingStorage,
  updateHostingStorage
} from "./credentials.js";

import {
  EVENTS,
  on
} from "../../core/events.js";

/* ==================================================
   Settings definitions
================================================== */

export function createGitHubConnectionSetting() {

  return {

    id: "github-connection",

    name: "GitHub",

    type: SETTINGS_TYPES.CUSTOM,

    order: 20,

    mount: mountConnection

  };

}

export function createRemoteStorageSetting() {

  return {

    id: "remote-storages",

    name: "Удалённые хранилища",

    type: SETTINGS_TYPES.CUSTOM,

    order: 60,

    mount: mountStorages

  };

}

/* ==================================================
   Interface utilities
================================================== */

function element(tag, text = "", className = "") {

  const node = document.createElement(tag);

  node.textContent = text;

  if (className) node.className = className;

  return node;

}

function rootElement() {

  const root = element(
    "div",
    "",
    "settings-inline-editor"
  );

  Object.assign(root.style, {

    display: "flex",

    flexDirection: "column",

    alignItems: "stretch",

    gap: "12px",

    width: "100%"

  });

  return root;

}

function button(text, handler) {

  const node = element(
    "button",
    text,
    "settings-button"
  );

  node.type = "button";

  node.addEventListener("click", handler);

  return node;

}

function input(label, type = "text", value = "") {

  const node = element(
    "input",
    "",
    "settings-input"
  );

  node.type = type;

  node.value = value;

  node.setAttribute("aria-label", label);

  node.placeholder = label;

  node.spellcheck = false;

  return node;

}

function select(label, options, value) {

  const node = element(
    "select",
    "",
    "settings-select"
  );

  node.setAttribute("aria-label", label);

  for (const [id, name] of options) {

    node.add(new Option(name, id));

  }

  node.value = value;

  return node;

}

function field(label, control) {

  const node = element("label");

  Object.assign(node.style, {

    display: "flex",

    flexDirection: "column",

    gap: "5px"

  });

  node.append(
    element("small", label),
    control
  );

  return node;

}

function checkbox(label, checked = false) {

  const control = document.createElement("input");

  control.type = "checkbox";
  control.checked = checked;

  const node = element("label");

  Object.assign(node.style, {

    display: "flex",

    alignItems: "center",

    gap: "8px",

    fontSize: "12px"

  });

  node.append(
    control,
    document.createTextNode(label)
  );

  return { node, control };

}

function messageElement() {

  const node = element(
    "span",
    "",
    "settings-field-message"
  );

  node.setAttribute("role", "status");
  node.setAttribute("aria-live", "polite");

  return node;

}

function statusName(status) {

  return {

    verified: "Подключено",

    unknown: "Требуется проверка",

    checking: "Проверяется",

    unavailable: "Недоступно",

    blocked: "OFFLINE",

    disconnected: "Не подключено",

    error: "Ошибка подключения"

  }[status] || "Не подключено";

}

function summarize(result) {

  if (result?.cancelled) {

    return "Операция отменена.";

  }

  if (result?.deferred) {

    return "Ожидается подключение к сети.";

  }

  if (!result?.results?.length) {

    return "Нет подключённых хранилищ.";

  }

  return result.results.map(item =>

    `${item.name}: ${statusName(item.status)}`

  ).join(" · ");

}

/* ==================================================
   GitHub authorization
================================================== */

function mountConnection({ container, signal }) {

  if (signal?.aborted) return;

  let disposed = false;
  let busy = false;

  const root = rootElement();

  const token = input(
    "Токен GitHub",
    "password"
  );

  token.autocomplete = "off";

  const remember = checkbox(

    "Запомнить токен на этом устройстве",

    getAuthorizationState().remembered

  );

  const status = element("strong");
  const message = messageElement();

  const note = element(

    "small",

    "Сохранённый токен хранится в браузере " +
    "без шифрования. Без запоминания " +
    "авторизация действует до перезагрузки."

  );

  function active() {

    return !disposed && !signal?.aborted;

  }

  async function refresh() {

    const storages =
      await getStorageStatuses();

    if (!active()) return;

    const authorization =
      getAuthorizationState();

    const enabled = storages.filter(
      storage => storage.enabled
    );

    const verified = enabled.filter(
      storage => storage.status === "verified"
    ).length;

    status.textContent =

      `Подключено: ${verified} из ${enabled.length}`;

    remember.control.checked =
      authorization.remembered;

    token.placeholder =
      authorization.remembered

        ? "Токен сохранён"

        : authorization.authorized

          ? "Токен текущей сессии"

          : "Введите токен GitHub";

  }

  async function run(operation) {

    if (busy || !active()) return;

    busy = true;

    for (const control of
      root.querySelectorAll("input, button")
    ) {

      control.disabled = true;

    }

    try {

      await operation();

    } catch {

      if (active()) {

        message.textContent =
          "Операция не выполнена. " +
          "Проверьте сеть и разрешения GitHub.";

      }

    } finally {

      busy = false;

      if (active()) {

        try {

          await refresh();

        } finally {

          for (const control of
            root.querySelectorAll("input, button")
          ) {

            control.disabled = false;

          }

        }

      }

    }

  }

  const connect = button(

    "Подключить",

    () => {

      const secret = token.value;

      const shouldRemember =
        remember.control.checked;

      token.value = "";

      void run(async () => {

        const result = await connectHosting(
          secret,
          { remember: shouldRemember }
        );

        if (active()) {

          message.textContent =
            summarize(result) +

            (
              shouldRemember
                ? result.remembered
                  ? " · Токен сохранён"
                  : " · Токен не сохранён"
                : ""
            );

        }

      });

    }

  );

  const verify = button(

    "Проверить",

    () => void run(async () => {

      const result =
        await restoreHostingConnections({

          force: true

        });

      if (active()) {

        message.textContent =
          summarize(result);

      }

    })

  );

  const disconnect = button(

    "Отключить токен",

    () => {

      token.value = "";

      void run(async () => {

        const removed =
          disconnectHosting();

        message.textContent = removed

          ? "GitHub отключён. Токен удалён."

          : "GitHub отключён, но сохранённый " +
            "токен удалить не удалось.";

      });

    }

  );

  remember.control.addEventListener(
    "change",
    () => {

      if (!remember.control.checked) {

        const removed =
          forgetRememberedAuthorization();

        message.textContent = removed

          ? "Запоминание отключено."

          : "Не удалось удалить сохранённый токен.";

      } else {

        message.textContent =
          "Нажмите «Подключить» для сохранения токена.";

      }

    }
  );

  const actions = element("div");

  Object.assign(actions.style, {

    display: "flex",

    flexWrap: "wrap",

    gap: "8px"

  });

  actions.append(connect, verify, disconnect);

  root.append(

    status,

    token,

    remember.node,

    note,

    actions,

    message

  );

  container.append(root);

  function refreshSafely() {

    if (!busy && active()) {

      void refresh().catch(() => {});

    }

  }

  const unsubscribe = [

    on(
      EVENTS.CONNECTION_MODE_CHANGED,
      refreshSafely
    ),

    on(
      EVENTS.NETWORK_AVAILABILITY_CHANGED,
      refreshSafely
    )

  ];

  refreshSafely();

  function dispose() {

    if (disposed) return;

    disposed = true;

    token.value = "";

    for (const remove of unsubscribe) {

      if (typeof remove === "function") {

        remove();

      }

    }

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
   Remote storage management
================================================== */

function mountStorages({ container, signal }) {

  if (signal?.aborted) return;

  let disposed = false;
  let busy = false;

  const root = rootElement();

  const list = element(
    "div",
    "",
    "settings-application-list"
  );

  const message = messageElement();

  function active() {

    return !disposed && !signal?.aborted;

  }

  async function render() {

    const storages =
      await getStorageStatuses();

    if (!active()) return;

    const fragment =
      document.createDocumentFragment();

    for (const storage of storages) {

      const details = element("details");

      details.style.padding = "12px";

      details.style.border =
        "1px solid var(--settings-border, #9995)";

      details.style.borderRadius = "8px";

      const summary = element(
        "summary",
        `${storage.name} · ${statusName(storage.status)}`
      );

      summary.style.cursor = "pointer";

      const body = rootElement();

      body.style.paddingTop = "12px";

      const description = element(

        "small",

        `${storage.owner}/${storage.repository}` +

        ` · ${storage.branch}` +

        ` · ${storage.visibility}`

      );

      const capacity = element(

        "small",

        storage.sizeKB === null

          ? "Размер репозитория неизвестен"

          : `Размер: ${(
              storage.sizeKB / 1000
            ).toFixed(2)} МБ` +

            (
              storage.maxSizeKB !== null

                ? ` / ${(
                    storage.maxSizeKB / 1000
                  ).toFixed(0)} МБ`

                : ""
            )

      );

      const writeStatus = element(

        "small",

        {

          verified: "Право записи проверено",

          denied: "Запись не подтверждена",

          unknown: "Право записи ещё не проверено"

        }[storage.writeAccess]

      );

      const name = input(

        "Название",

        "text",

        storage.name

      );

      const priority = input(

        "Приоритет",

        "number",

        String(storage.priority)

      );

      priority.min = "0";
      priority.max = "10000";
      priority.step = "1";

      const limit = input(

        "Лимит, МБ",

        "number",

        storage.maxSizeKB === null

          ? ""

          : String(storage.maxSizeKB / 1000)

      );

      limit.min = "0.001";
      limit.step = "any";

      const enabled = checkbox(

        "Хранилище включено",

        storage.enabled

      );

      const writable = checkbox(

        "Разрешить запись",

        storage.writable

      );

      const uploads = checkbox(

        "Принимать новые загрузки",

        storage.acceptUploads

      );

      const save = button(

        "Сохранить",

        () => void run(async () => {

          await updateHostingStorage(

            storage.id,

            {

              name: name.value,

              enabled: enabled.control.checked,

              writable: writable.control.checked,

              acceptUploads: uploads.control.checked,

              priority: Number(priority.value),

              maxSizeKB:

                limit.value.trim() === ""

                  ? null

                  : Math.round(
                      Number(limit.value) * 1000
                    )

            }

          );

          message.textContent =
            "Настройки хранилища сохранены.";

        })

      );

      body.append(

        description,

        capacity,

        writeStatus,

        field("Название", name),

        field("Приоритет", priority),

        field("Лимит, МБ", limit),

        enabled.node,

        writable.node,

        uploads.node,

        save

      );

      details.append(summary, body);

      fragment.append(details);

    }

    if (!active()) return;

    list.replaceChildren(fragment);

  }

  async function run(operation) {

    if (busy || !active()) return;

    busy = true;

    message.textContent = "Выполняется…";

    for (const control of root.querySelectorAll(
      "button, input, select"
    )) {

      control.disabled = true;

    }

    try {

      await operation();

    } catch {

      if (active()) {

        message.textContent =
          "Не удалось выполнить операцию. " +
          "Проверьте параметры и подключение.";

      }

    } finally {

      if (active()) {

        try {

          await render();

        } finally {

          busy = false;

          for (const control of
            root.querySelectorAll(
              "button, input, select"
            )
          ) {

            control.disabled = false;

          }

        }

      } else {

        busy = false;

      }

    }

  }

  const refreshButton = button(

    "Обновить",

    () => void run(async () => {

      await restoreHostingConnections();

      const storages =
        await getStorageStatuses();

      let failures = 0;

      for (const storage of storages) {

        if (!storage.connected) continue;

        try {

          await refreshStorageInfo(storage.id);

        } catch {

          failures++;

        }

      }

      message.textContent = failures

        ? "Некоторые размеры недоступны."

        : "Состояние хранилищ обновлено.";

    })

  );

  /* ==============================================
     Add storage
  ============================================== */

  const addDetails = element("details");

  const addSummary = element(
    "summary",
    "Добавить хранилище"
  );

  addSummary.style.cursor = "pointer";

  const addBody = rootElement();

  const name = input("Название");

  const owner = input(
    "Владелец",
    "text",
    "ananelcoval"
  );

  const repository = input("Репозиторий");

  const branch = input(
    "Ветка",
    "text",
    "main"
  );

  const purpose = select(

    "Назначение",

    [
      ["media", "Изображения"],
      ["data", "Данные"]
    ],

    "media"

  );

  const visibility = select(

    "Видимость",

    [
      ["public", "Публичное"],
      ["private", "Приватное"]
    ],

    "public"

  );

  purpose.addEventListener("change", () => {

    if (purpose.value === "data") {

      visibility.value = "private";

    }

  });

  const add = button(

    "Добавить",

    () => void run(async () => {

      await addHostingStorage({

        id:
          `storage-${crypto.randomUUID()}`,

        name: name.value,

        provider: "github",

        owner: owner.value,

        repository: repository.value,

        branch: branch.value,

        purpose: purpose.value,

        visibility: visibility.value,

        enabled: true,

        writable: true,

        acceptUploads: true,

        priority: 100

      });

      name.value = "";
      repository.value = "";

      addDetails.open = false;

      message.textContent =
        "Хранилище добавлено.";

    })

  );

  addBody.append(

    field("Название", name),

    field("Владелец", owner),

    field("Репозиторий", repository),

    field("Ветка", branch),

    field("Назначение", purpose),

    field("Видимость", visibility),

    element(

      "small",

      "Репозиторий должен быть заранее создан " +
      "на GitHub и разрешён в настройках токена."

    ),

    add

  );

  addDetails.append(
    addSummary,
    addBody
  );

  root.append(

    list,

    refreshButton,

    addDetails,

    message

  );

  container.append(root);

  void render().catch(() => {

    if (active()) {

      message.textContent =
        "Не удалось прочитать реестр.";

    }

  });

  function dispose() {

    if (disposed) return;

    disposed = true;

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
