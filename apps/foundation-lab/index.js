
// ==================================================
// DUAL. — Foundation Lab Application
// Foundation 01.11
// Version: 1.0.0
// ==================================================

import labData from "./data.js";
import dataLifecycle from "../../core/data-lifecycle.js";
import commandCenter from "../../core/commands.js";
import connectivity from "../../core/connectivity.js";
import registry from "../../core/registry.js";
import profiles from "../../core/profiles.js";

import {
  getLabSettingsDiagnostics
} from "./settings.js";

export const LAB_APP_VERSION = "1.0.0";

const APP_ID = labData.appId;
const STATES = dataLifecycle.states;

const COMMAND_ID =
  "foundation-lab.create-object";

const PROVIDER_ID =
  "foundation-lab-diagnostic";

const STYLE_URL =
  new URL("./styles.css", import.meta.url).href;

// ==================================================
// 01. DOM HELPERS
// ==================================================

function element(tag, className = "", text = null) {
  const node = document.createElement(tag);

  if (className) {
    node.className = className;
  }

  if (text !== null) {
    node.textContent = String(text);
  }

  return node;
}

function button(text, handler, className = "") {
  const node = element(
    "button",
    `lab-button ${className}`.trim(),
    text
  );

  node.type = "button";

  node.addEventListener("click", handler);

  return node;
}

function installStyles() {
  if (
    document.querySelector(
      "link[data-foundation-lab-styles]"
    )
  ) {
    return;
  }

  const link = document.createElement("link");

  link.rel = "stylesheet";
  link.href = STYLE_URL;
  link.dataset.foundationLabStyles = "true";

  document.head.append(link);
}

function formatDate(value) {
  if (!value) return "—";

  const date = new Date(value);

  return Number.isFinite(date.getTime())
    ? date.toLocaleString("ru-RU")
    : "—";
}

function errorText(error) {
  return [
    error?.code,
    error?.message || String(error)
  ].filter(Boolean).join(": ");
}

// ==================================================
// 02. APPLICATION SERVICES
// ==================================================

let servicesInitialized = false;
let probeCount = 0;
let remoteExecutionCount = 0;

export function initializeLab() {

  if (servicesInitialized) {
    return false;
  }

  labData.initialize();

  let commandRegistered = false;
  let providerRegistered = false;

  try {

    commandCenter.register({

      id: COMMAND_ID,

      appId: APP_ID,

      title: "Создать тестовый объект",

      description:
        "Создание изолированной записи Foundation Lab.",

      category: "application",

      icon: "plus",

      profiles: ["ananel", "milena"],

      keywords: [
        "foundation",
        "lab",
        "диагностика"
      ],

      effect: "write",

      concurrency: "profile",

      visible: false,

      allowAutomation: false,

      validateArgs({ args }) {
        return (
          typeof args.title === "string" &&
          args.title.trim().length > 0 &&
          args.title.length <= 160
        );
      },

      async execute({ args, profileId }) {

        return labData.create({
          profileId,
          title: args.title,
          description:
            "Создано через Command Center."
        });
      }
    });

    commandRegistered = true;

    connectivity.registerProvider(
      PROVIDER_ID,
      {
        async probe({ signal }) {

          if (signal.aborted) {
            throw new DOMException(
              "Probe cancelled",
              "AbortError"
            );
          }

          probeCount++;

          // Synthetic provider.
          // No fetch or external network request.

          return { available: true };
        }
      }
    );

    providerRegistered = true;

    servicesInitialized = true;

    return true;

  } catch (error) {

    if (providerRegistered) {
      connectivity.unregisterProvider(PROVIDER_ID);
    }

    if (commandRegistered) {
      commandCenter.unregister(COMMAND_ID);
    }

    labData.destroy();

    throw error;
  }
}

// ==================================================
// 03. APPLICATION INSTANCE
// ==================================================

export async function mount(context) {

  installStyles();
  initializeLab();

  const profileId = context.profileId;

  const root = element("div", "foundation-lab");

  root.dataset.profileId = profileId;

  let destroyed = false;
  let visible = true;
  let busy = false;
  let generation = 0;

  let objects = [];
  let retainedSnapshot = null;
  let activeSection = "active";

  let settings = {
    showArchived: true,
    displayMode: "list",
    label: "Foundation Lab"
  };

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
      profiles.getActiveId() === profileId &&
      registry.canOpenApp(APP_ID, profileId)
    );
  }

  // ==================================================
  // 04. INTERFACE STRUCTURE
  // ==================================================

  const header = element("header", "lab-header");

  const heading = element(
    "h2",
    "lab-title",
    "Foundation Lab"
  );

  const subtitle = element(
    "p",
    "lab-subtitle",
    `Интеграционный стенд · ${profileId}`
  );

  const identity = element("div", "lab-identity");

  identity.append(heading, subtitle);

  const refreshButton = button(
    "Обновить",
    () => perform(refresh)
  );

  header.append(identity, refreshButton);

  const notice = element(
    "div",
    "lab-notice",
    "Только тестовые данные. Пользовательские записи не изменяются."
  );

  const statistics = element("div", "lab-statistics");

  const navigation = element("nav", "lab-navigation");

  navigation.setAttribute(
    "aria-label",
    "Разделы Foundation Lab"
  );

  const toolbar = element("div", "lab-toolbar");

  const content = element("section", "lab-content");

  const status = element("div", "lab-status");

  status.setAttribute("role", "status");
  status.setAttribute("aria-live", "polite");

  const output = element("pre", "lab-output");

  output.hidden = true;

  root.append(
    header,
    notice,
    statistics,
    navigation,
    toolbar,
    status,
    content,
    output
  );

  // ==================================================
  // 05. OPERATIONS
  // ==================================================

  function setStatus(message = "", failed = false) {

    if (!isAlive()) return;

    status.textContent = message;

    status.classList.toggle(
      "is-error",
      failed
    );

    status.hidden = !message;
  }

  function setBusy(value) {

    busy = Boolean(value);

    root.classList.toggle(
      "is-busy",
      busy
    );

    root.setAttribute(
      "aria-busy",
      String(busy)
    );

    for (const control of root.querySelectorAll(
      "button, input, select, textarea"
    )) {

      if (busy) {

        control.dataset.previousDisabled =
          String(control.disabled);

        control.disabled = true;

      } else {

        control.disabled =
          control.dataset.previousDisabled === "true";

        delete control.dataset.previousDisabled;
      }
    }
  }

  function showOutput(value) {

    if (!isAlive()) return;

    output.hidden = false;

    output.textContent = JSON.stringify(
      value,
      null,
      2
    );
  }

  async function perform(
    operation,
    { refreshAfter = true } = {}
  ) {

    if (!canInteract() || busy) return;

    setBusy(true);
    setStatus("Выполняется…");

    try {

      const result = await operation();

      if (!isAlive()) return result;

      if (refreshAfter) {
        await refresh();
      }

      setStatus("Операция выполнена.");

      return result;

    } catch (error) {

      if (isAlive()) {
        setStatus(errorText(error), true);
      }

      return undefined;

    } finally {

      if (isAlive()) {
        setBusy(false);
      }
    }
  }

  // ==================================================
  // 06. NAVIGATION
  // ==================================================

  const SECTIONS = [
    {
      id: "active",
      label: "Активные"
    },
    {
      id: "archive",
      label: "Архив"
    },
    {
      id: "diagnostics",
      label: "Диагностика"
    }
  ];

  function readNavigation(request = null) {

    const state =
      request?.navigation ||
      request ||
      context.getNavigation?.() ||
      context.navigation;

    const route = state?.route;

    if (SECTIONS.some(item => item.id === route)) {
      activeSection = route;
    }
  }

  function selectSection(sectionId) {

    if (!canInteract() || busy) return;

    if (!SECTIONS.some(item =>
      item.id === sectionId
    )) {
      return;
    }

    try {

      context.navigate({
        route: sectionId,
        parameters: {}
      });

      activeSection = sectionId;

      output.hidden = true;

      render();

    } catch (error) {

      setStatus(errorText(error), true);
    }
  }

  function renderNavigation() {

    navigation.replaceChildren();

    for (const section of SECTIONS) {

      const item = button(
        section.label,
        () => selectSection(section.id),
        "lab-nav-item"
      );

      item.classList.toggle(
        "is-active",
        section.id === activeSection
      );

      if (section.id === activeSection) {
        item.setAttribute(
          "aria-current",
          "page"
        );
      }

      navigation.append(item);
    }
  }

  // ==================================================
  // 07. STATISTICS
  // ==================================================

  function renderStatistics() {

    statistics.replaceChildren();

    const counters = [

      {
        label: "Активные",

        value: objects.filter(item =>
          item.state === STATES.ACTIVE
        ).length
      },

      {
        label: "Архив",

        value: objects.filter(item =>
          item.state === STATES.ARCHIVED
        ).length
      },

      {
        label: "В корзине",

        value: objects.filter(item =>
          item.state === STATES.TRASHED
        ).length
      }
    ];

    for (const counter of counters) {

      const card = element(
        "div",
        "lab-stat-card"
      );

      card.append(
        element(
          "strong",
          "lab-stat-value",
          counter.value
        ),
        element(
          "span",
          "lab-stat-label",
          counter.label
        )
      );

      statistics.append(card);
    }
  }

  // ==================================================
  // 08. CREATE AND EDIT OBJECTS
  // ==================================================

  function requestCreate() {

    if (!canInteract() || busy) return;

    const title = window.prompt(
      "Название тестового объекта:",
      "Тестовый объект"
    );

    if (title === null) return;

    void perform(() =>
      labData.create({
        profileId,
        title,
        description:
          "Создано через интерфейс Foundation Lab."
      })
    );
  }

  function requestEdit(item) {

    if (!canInteract() || busy) return;

    const title = window.prompt(
      "Новое название:",
      item.title
    );

    if (title === null) return;

    void perform(() =>
      labData.update(
        item.ref,
        { title },
        {
          expectedRevision: item.revision
        }
      )
    );
  }

  function requestArchive(item) {

    void perform(() =>
      dataLifecycle.archive(
        item.ref,
        {
          profileId,
          expectedRevision: item.revision
        }
      )
    );
  }

  function requestUnarchive(item) {

    void perform(() =>
      dataLifecycle.unarchive(
        item.ref,
        {
          profileId,
          expectedRevision: item.revision
        }
      )
    );
  }

  function requestTrash(item) {

    if (!canInteract() || busy) return;

    if (!window.confirm(
      `Переместить «${item.title}» в системную корзину?`
    )) {
      return;
    }

    void perform(() =>
      dataLifecycle.moveToTrash(
        item.ref,
        {
          profileId,
          expectedRevision: item.revision,
          confirmed: true
        }
      )
    );
  }

  // ==================================================
  // 09. OBJECT RELATIONSHIPS
  // ==================================================

  function createRelationshipEditor(item) {

    const container = element(
      "div",
      "lab-relationship-editor"
    );

    const candidates = objects.filter(
      target =>
        target.state === STATES.ACTIVE &&
        target.id !== item.id &&
        !item.references.some(
          ref => ref.id === target.id
        )
    );

    if (candidates.length) {

      const select = element(
        "select",
        "lab-select"
      );

      select.setAttribute(
        "aria-label",
        "Связанный тестовый объект"
      );

      for (const candidate of candidates) {

        const option = element(
          "option",
          "",
          candidate.title
        );

        option.value = candidate.id;

        select.append(option);
      }

      const add = button(
        "Добавить связь",
        () => {

          const target = candidates.find(
            entry => entry.id === select.value
          );

          if (!target) return;

          void perform(() =>
            labData.addReference(
              item.ref,
              target.ref,
              {
                expectedRevision: item.revision
              }
            )
          );
        }
      );

      container.append(select, add);
    }

    if (item.references.length) {

      container.append(

        button(
          "Убрать связи",
          () => perform(() =>
            labData.clearReferences(
              item.ref,
              {
                expectedRevision: item.revision
              }
            )
          )
        )
      );
    }

    return container;
  }

  // ==================================================
  // 10. OBJECT CARD
  // ==================================================

  function renderObject(item) {

    const card = element("article", "lab-object");

    card.dataset.objectId = item.id;
    card.dataset.revision = String(item.revision);

    const top = element("div", "lab-object-header");

    top.append(

      element(
        "h3",
        "lab-object-title",
        item.title
      ),

      element(
        "span",
        "lab-revision",
        `Ревизия ${item.revision}`
      )
    );

    const details = element(
      "div",
      "lab-object-details"
    );

    details.append(

      element(
        "p",
        "",
        item.description || "Тестовая запись"
      ),

      element(
        "p",
        "",
        `ID: ${item.id}`
      ),

      element(
        "p",
        "",
        `Изменено: ${formatDate(item.updatedAt)}`
      ),

      element(
        "p",
        "",
        `Связей: ${item.references.length}`
      )
    );

    const actions = element(
      "div",
      "lab-object-actions"
    );

    if (item.state === STATES.ACTIVE) {

      actions.append(

        button(
          "Изменить",
          () => requestEdit(item)
        ),

        button(
          "Архивировать",
          () => requestArchive(item)
        )
      );

    } else if (
      item.state === STATES.ARCHIVED
    ) {

      actions.append(

        button(
          "В активные",
          () => requestUnarchive(item)
        ),

        button(
          "В корзину",
          () => requestTrash(item),
          "is-danger"
        )
      );
    }

    card.append(top, details, actions);

    if (item.state === STATES.ACTIVE) {

      card.append(
        createRelationshipEditor(item)
      );
    }

    return card;
  }

  // ==================================================
  // 11. COMMAND TEST
  // ==================================================

  async function testCommand() {

    const availability =
      commandCenter.getAvailability(
        COMMAND_ID,
        { profileId }
      );

    if (!availability.available) {
      throw new Error(
        availability.reason ||
        "Команда недоступна."
      );
    }

    const result =
      await commandCenter.execute(
        COMMAND_ID,
        {
          profileId,

          source: APP_ID,

          args: {
            title: "Объект через команду"
          }
        }
      );

    showOutput({

      command: COMMAND_ID,

      result,

      diagnostics:
        commandCenter.getDiagnostics(profileId)
    });

    return result;
  }

  // ==================================================
  // 12. CROSS-TAB REVISION TEST
  // ==================================================

  function captureSnapshot() {

    const item = objects.find(
      entry => entry.state === STATES.ACTIVE
    );

    if (!item) {
      throw new Error(
        "Сначала создай активный тестовый объект."
      );
    }

    retainedSnapshot = {
      ref: structuredClone(item.ref),
      revision: item.revision,
      title: item.title
    };

    showOutput({
      test: "retained-revision",
      snapshot: retainedSnapshot
    });
  }

  async function writeRetainedSnapshot() {

    if (!retainedSnapshot) {
      throw new Error(
        "Сначала зафиксируй ревизию."
      );
    }

    const snapshot =
      structuredClone(retainedSnapshot);

    try {

      const result = await labData.update(
        snapshot.ref,

        {
          title:
            `Проверка ${crypto.randomUUID().slice(0, 8)}`
        },

        {
          expectedRevision: snapshot.revision
        }
      );

      showOutput({

        test: "cross-tab-revision",

        outcome: "WRITE_ACCEPTED",

        previousRevision: snapshot.revision,

        savedRevision: result.revision,

        result
      });

    } catch (error) {

      showOutput({

        test: "cross-tab-revision",

        outcome: "WRITE_REJECTED",

        expectedRevision: snapshot.revision,

        error: errorText(error)
      });

      throw error;
    }
  }

  // ==================================================
  // 13. OFFLINE PERMISSION TEST
  // ==================================================

  async function testRemotePermission() {

    const before = connectivity.getState();

    const initialProbes = probeCount;

    const initialExecutions =
      remoteExecutionCount;

    try {

      const result =
        await connectivity.runRemoteOperation(
          PROVIDER_ID,

          async ({ signal }) => {

            if (signal.aborted) {
              throw new DOMException(
                "Operation cancelled",
                "AbortError"
              );
            }

            remoteExecutionCount++;

            // Synthetic operation.
            // No network request is performed.

            return {
              simulated: true,
              executed: true
            };
          }
        );

      showOutput({

        test: "remote-permission",

        mode: before.mode,

        outcome: "EXECUTED",

        probes:
          probeCount - initialProbes,

        executions:
          remoteExecutionCount -
          initialExecutions,

        result
      });

    } catch (error) {

      const blocked =
        remoteExecutionCount === initialExecutions;

      showOutput({

        test: "remote-permission",

        mode: before.mode,

        outcome: "REJECTED",

        probes:
          probeCount - initialProbes,

        executions:
          remoteExecutionCount -
          initialExecutions,

        blocked,

        error: errorText(error)
      });

      if (
        before.forcedOffline &&
        blocked &&
        probeCount === initialProbes &&
        error.code === "FORCED_OFFLINE"
      ) {
        return;
      }

      throw error;
    }
  }

  // ==================================================
  // 14. DIAGNOSTICS VIEW
  // ==================================================

  async function inspect() {

    showOutput({

      application: LAB_APP_VERSION,

      profileId,

      data: await labData.getDiagnostics({
        profileId
      }),

      settings:
        getLabSettingsDiagnostics(profileId),

      connectivity:
        connectivity.getDiagnostics(),

      navigation:
        context.getNavigation?.(),

      window:
        context.getWindowState?.(),

      retainedSnapshot,

      providerTest: {
        probes: probeCount,
        executions: remoteExecutionCount
      }
    });
  }

  function renderDiagnostics() {

    const panel = element(
      "div",
      "lab-diagnostic-panel"
    );

    panel.append(

      element(
        "h3",
        "",
        "Системные контракты"
      ),

      button(
        "Сводка диагностики",
        () => perform(inspect, {
          refreshAfter: false
        })
      ),

      button(
        "Создать через команду",
        () => perform(testCommand)
      ),

      element(
        "h3",
        "",
        "Конкурентное сохранение"
      ),

      button(
        "Зафиксировать ревизию",
        () => perform(captureSnapshot, {
          refreshAfter: false
        })
      ),

      button(
        "Записать с сохранённой ревизией",
        () => perform(writeRetainedSnapshot)
      ),

      element(
        "h3",
        "",
        "Режим подключения"
      ),

      button(
        "Проверить удалённую операцию",
        () => perform(testRemotePermission, {
          refreshAfter: false
        })
      ),

      element(
        "p",
        "lab-hint",
        "Поставщик имитируется. Реальные сетевые запросы не выполняются."
      )
    );

    content.append(panel);
  }

  // ==================================================
  // 15. MAIN RENDER
  // ==================================================

  function render() {

    if (!isAlive()) return;

    heading.textContent = settings.label;

    root.dataset.displayMode =
      settings.displayMode;

    renderStatistics();
    renderNavigation();

    toolbar.replaceChildren();
    content.replaceChildren();

    if (activeSection === "diagnostics") {

      renderDiagnostics();

      return;
    }

    if (activeSection === "active") {

      toolbar.append(

        button(
          "Создать объект",
          requestCreate,
          "is-primary"
        )
      );
    }

    if (
      activeSection === "archive" &&
      !settings.showArchived
    ) {

      content.append(

        element(
          "p",
          "lab-empty",
          "Отображение архива отключено в настройках приложения."
        )
      );

      return;
    }

    const expectedState =
      activeSection === "archive"
        ? STATES.ARCHIVED
        : STATES.ACTIVE;

    const items = objects.filter(
      item => item.state === expectedState
    );

    if (!items.length) {

      content.append(

        element(
          "p",
          "lab-empty",
          activeSection === "archive"
            ? "Архив пуст."
            : "Нет активных объектов."
        )
      );

      return;
    }

    for (const item of items) {
      content.append(renderObject(item));
    }
  }

  // ==================================================
  // 16. REFRESH
  // ==================================================

  async function refresh() {

    const currentGeneration = ++generation;

    const [nextObjects, nextSettings] =
      await Promise.all([

        labData.list({
          profileId
        }),

        labData.getSettings(profileId)
      ]);

    if (
      !isAlive() ||
      generation !== currentGeneration
    ) {
      return;
    }

    objects = nextObjects;
    settings = nextSettings;

    render();
  }

  function requestRefresh() {

    if (!canInteract() || busy) return;

    refresh().catch(error => {
      setStatus(errorText(error), true);
    });
  }

  function handleStorage(event) {

    if (event.storageArea !== localStorage) {
      return;
    }

    if (
      event.key !== null &&
      !event.key.includes(
        `:${profileId}/diagnostics/foundation-lab/`
      )
    ) {
      return;
    }

    requestRefresh();
  }

  // ==================================================
  // 17. WINDOW LIFECYCLE
  // ==================================================

  function onNavigationChange(request) {

    if (!isAlive()) return;

    readNavigation(request);

    output.hidden = true;

    render();
  }

  function onVisibilityChange(value) {

    visible = Boolean(value);

    if (visible) {
      requestRefresh();
    }
  }

  function destroy() {

    if (destroyed) return;

    destroyed = true;

    generation++;

    window.removeEventListener(
      "storage",
      handleStorage
    );

    window.removeEventListener(
      "focus",
      requestRefresh
    );

    context.signal?.removeEventListener(
      "abort",
      destroy
    );

    retainedSnapshot = null;

    objects = [];

    root.remove();

    // Global services stay registered.
    // Closing a window must not remove
    // the application's trash adapter.
  }

  // ==================================================
  // 18. INITIALIZATION
  // ==================================================

  if (context.signal?.aborted) {

    destroy();

  } else {

    window.addEventListener(
      "storage",
      handleStorage
    );

    window.addEventListener(
      "focus",
      requestRefresh
    );

    context.signal?.addEventListener(
      "abort",
      destroy,
      { once: true }
    );

    readNavigation();

    try {

      await refresh();

      setStatus();

    } catch (error) {

      setStatus(errorText(error), true);
    }
  }

  return {

    element: root,

    destroy,

    onNavigationChange,

    onVisibilityChange
  };
}

export default mount;
