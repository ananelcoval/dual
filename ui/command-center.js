
// ==================================================
// DUAL. — Command Center
// ==================================================

import profiles from "../core/profiles.js";
import registry from "../core/registry.js";
import commands from "../core/commands.js";

import applicationAppearance
  from "../core/application-appearance.js";

import {
  EVENTS,
  on
} from "../core/events.js";

import {
  createElement,
  createIcon,
  createIconButton,
  createButton,
  createApplicationIcon,
  applyApplicationColors,
  replaceChildren,
  createCleanupGroup
} from "./dom.js";

// --------------------------------------------------
// Configuration
// --------------------------------------------------

const CONFIG = Object.freeze({

  maxApplications: 12,

  maxCommands: 20

});

// --------------------------------------------------
// Command center controller
// --------------------------------------------------

export function createCommandCenter({

  onOpenApplication = () => {},

  onError = error => console.error(error)

} = {}) {

  const cleanup = createCleanupGroup();

  let opened = false;
  let destroyed = false;
  let busy = false;

  let results = [];
  let selectedIndex = 0;

  let confirmation = null;
  let previousFocus = null;

  let generation = 0;

  // ------------------------------------------------
  // Search input
  // ------------------------------------------------

  const input = createElement("input", {

    id: "dual-command-search",

    className: "command-center-input",

    attributes: {

      type: "search",

      placeholder: "Найти приложение или команду…",

      autocomplete: "off",

      spellcheck: "false",

      role: "combobox",

      "aria-label": "Поиск приложений и команд",

      "aria-autocomplete": "list",

      "aria-expanded": "false",

      "aria-controls": "dual-command-results"

    }

  });

  const closeButton = createIconButton(

    "close",

    "Закрыть поиск",

    () => close(),

    {

      className: "command-center-close"

    }

  );

  const searchHeader = createElement(

    "div",

    {

      className: "command-center-search"

    },

    createIcon("search", { size: 22 }),

    input,

    closeButton

  );

  // ------------------------------------------------
  // Results
  // ------------------------------------------------

  const resultContainer = createElement("div", {

    id: "dual-command-results",

    className: "command-center-results",

    attributes: {

      role: "listbox",

      "aria-label": "Результаты поиска"

    }

  });

  const status = createElement("div", {

    className: "command-center-status",

    hidden: true,

    attributes: {

      role: "status",

      "aria-live": "polite"

    }

  });

  const confirmationContainer = createElement(

    "div",

    {

      className: "command-center-confirmation",

      hidden: true

    }

  );

  // ------------------------------------------------
  // Keyboard hints
  // ------------------------------------------------

  function createHint(key, label) {

    return createElement(

      "span",

      {

        className: "command-center-hint"

      },

      createElement("kbd", { text: key }),

      createElement("span", { text: label })

    );

  }

  const footer = createElement(

    "footer",

    {

      className: "command-center-footer"

    },

    createHint("↑ ↓", "Навигация"),

    createHint("Enter", "Выбрать"),

    createHint("Esc", "Закрыть")

  );

  // ------------------------------------------------
  // Root
  // ------------------------------------------------

  const panel = createElement(

    "section",

    {

      className: "command-center-panel",

      attributes: {

        role: "dialog",

        "aria-modal": "true",

        "aria-label": "Центр команд DUAL"

      }

    },

    searchHeader,

    status,

    resultContainer,

    confirmationContainer,

    footer

  );

  const element = createElement(

    "div",

    {

      id: "dual-command-center",

      className: "command-center-overlay",

      hidden: true

    },

    panel

  );

  // ------------------------------------------------
  // Status
  // ------------------------------------------------

  function setStatus(message = "", error = false) {

    status.textContent = message;

    status.hidden = !message;

    status.classList.toggle(

      "is-error",

      error

    );

  }

  function setBusy(value) {

    busy = Boolean(value);

    input.disabled = busy;

    closeButton.disabled = busy;

    panel.setAttribute(

      "aria-busy",

      String(busy)

    );

    renderResults();

  }

  // ------------------------------------------------
  // Search applications
  // ------------------------------------------------

  function searchApplications(query, profileId) {

    return registry.searchApps(

      query,

      {

        profileId,

        includePlanned: false,

        includeDevelopment: false

      }

    )

      .filter(app =>

        registry.canOpenApp(app.id, profileId)

      )

      .slice(0, CONFIG.maxApplications)

      .map(app => ({

        type: "application",

        id: app.id,

        title: app.name,

        description: app.description || "",

        app,

        profileId

      }));

  }

  // ------------------------------------------------
  // Search commands
  // ------------------------------------------------

  function searchCommands(query, profileId) {

    return commands.search(

      query,

      {

        profileId,

        includeUnavailable: false,

        limit: CONFIG.maxCommands

      }

    ).map(command => ({

      type: "command",

      id: command.id,

      title: command.title,

      description: command.description || "",

      command,

      profileId

    }));

  }

  // ------------------------------------------------
  // Complete search
  // ------------------------------------------------

  function search(query = input.value) {

    const profileId = profiles.getActiveId();

    const normalized = String(query).trim();

    results = [

      ...searchApplications(

        normalized,

        profileId

      ),

      ...searchCommands(

        normalized,

        profileId

      )

    ];

    selectedIndex = results.length ? 0 : -1;

    return results;

  }

  // ------------------------------------------------
  // Result icon
  // ------------------------------------------------

  function createResultIcon(item) {

    if (item.type === "application") {

      return createApplicationIcon(

        item.app,

        {

          className: "command-result-icon",

          size: 18,

          profileId: item.profileId

        }

      );

    }

    const app = item.command.appId

      ? registry.getApp(item.command.appId)

      : null;

    if (app) {

      return createApplicationIcon(

        app,

        {

          className: "command-result-icon",

          size: 18,

          profileId: item.profileId

        }

      );

    }

    return createElement(

      "span",

      {

        className:

          "command-result-icon is-command"

      },

      createIcon(

        item.command.icon || "code",

        { size: 18 }

      )

    );

  }

  // ------------------------------------------------
  // Result item
  // ------------------------------------------------

  function createResult(item, index) {

    const selected = index === selectedIndex;

    const row = createElement(

      "div",

      {

        id: `dual-command-result-${index}`,

        className: [

          "command-result",

          selected && "is-selected",

          busy && "is-disabled"

        ],

        attributes: {

          role: "option",

          "aria-selected": selected,

          "aria-disabled": busy

        },

        dataset: {

          index,

          itemId: item.id,

          itemType: item.type

        },

        on: {

          pointerdown: event => {

            // Preserve focus in the search input.

            if (event.pointerType === "mouse") {

              event.preventDefault();

            }

          },

          pointerenter: event => {

            if (

              event.pointerType === "mouse" &&

              !busy &&

              !confirmation

            ) {

              select(index, false);

            }

          },

          click: () => {

            if (busy || confirmation) return;

            select(index, false);

            void executeSelected();

          }

        }

      },

      createResultIcon(item),

      createElement(

        "span",

        {

          className: "command-result-content"

        },

        createElement("span", {

          className: "command-result-title",

          text: item.title

        }),

        item.description

          ? createElement("span", {

              className: "command-result-description",

              text: item.description

            })

          : null

      ),

      item.command?.requiresConfirmation

        ? createIcon("lock", { size: 14 })

        : null,

      createElement("span", {

        className: "command-result-enter",

        text: "↵",

        attributes: {

          "aria-hidden": "true"

        }

      })

    );

    return row;

  }

  // ------------------------------------------------
  // Grouped results
  // ------------------------------------------------

  function renderResults() {

    const children = [];

    let previousType = null;

    results.forEach((item, index) => {

      if (item.type !== previousType) {

        children.push(

          createElement("div", {

            className: "command-result-group",

            text: item.type === "application"

              ? "Приложения"

              : "Команды",

            attributes: {

              role: "presentation"

            }

          })

        );

        previousType = item.type;

      }

      children.push(

        createResult(item, index)

      );

    });

    if (!children.length) {

      children.push(

        createElement(

          "div",

          {

            className: "command-center-empty",

            attributes: {

              role: "presentation"

            }

          },

          createIcon("search", { size: 24 }),

          createElement("p", {

            text: "Ничего не найдено"

          }),

          createElement("span", {

            text: "Попробуйте другой запрос."

          })

        )

      );

    }

    replaceChildren(

      resultContainer,

      children

    );

    updateSelection(false);

  }

  // ------------------------------------------------
  // Selection
  // ------------------------------------------------

  function updateSelection(scroll = true) {

    const items = resultContainer.querySelectorAll(

      ".command-result"

    );

    for (const item of items) {

      const selected =

        Number(item.dataset.index) === selectedIndex;

      item.classList.toggle(

        "is-selected",

        selected

      );

      item.setAttribute(

        "aria-selected",

        String(selected)

      );

    }

    const active = items[selectedIndex];

    if (active) {

      input.setAttribute(

        "aria-activedescendant",

        active.id

      );

      if (scroll) {

        active.scrollIntoView({

          block: "nearest"

        });

      }

    } else {

      input.removeAttribute(

        "aria-activedescendant"

      );

    }

  }

  function select(index, scroll = true) {

    if (!results.length) {

      selectedIndex = -1;

      return;

    }

    selectedIndex = Math.max(

      0,

      Math.min(

        results.length - 1,

        index

      )

    );

    updateSelection(scroll);

  }

  function moveSelection(direction) {

    if (!results.length) return;

    select(

      (

        selectedIndex +

        direction +

        results.length

      ) % results.length

    );

  }

  // ------------------------------------------------
  // Confirmation
  // ------------------------------------------------

  function clearConfirmation({

    restoreFocus = false

  } = {}) {

    confirmation = null;

    confirmationContainer.hidden = true;

    confirmationContainer.replaceChildren();

    resultContainer.hidden = false;

    input.disabled = busy;

    if (restoreFocus && opened && !busy) {

      input.focus();

    }

  }

  function requestConfirmation(item) {

    confirmation = item;

    resultContainer.hidden = true;

    confirmationContainer.hidden = false;

    input.disabled = true;

    const cancel = createButton({

      text: "Отмена",

      className: "btn btn-ghost",

      onClick: () => {

        clearConfirmation({

          restoreFocus: true

        });

      }

    });

    const confirm = createButton({

      text: "Подтвердить",

      className: "btn btn-primary",

      onClick: () => {

        if (confirmation !== item) return;

        clearConfirmation();

        void executeItem(item, true);

      }

    });

    replaceChildren(

      confirmationContainer,

      createElement(

        "div",

        {

          className: "command-confirmation-icon"

        },

        createIcon("alert", { size: 24 })

      ),

      createElement("h3", {

        text: item.title

      }),

      createElement("p", {

        text:

          item.command.confirmationMessage ||

          "Выполнить действие?"

      }),

      createElement(

        "div",

        {

          className: "command-confirmation-actions"

        },

        cancel,

        confirm

      )

    );

    cancel.focus();

  }

  // ------------------------------------------------
  // Execute result
  // ------------------------------------------------

  async function executeItem(

    item,

    confirmed = false

  ) {

    if (!item || busy || !opened) return;

    if (item.profileId !== profiles.getActiveId()) {

      refresh();

      return;

    }

    if (

      item.type === "command" &&

      item.command.requiresConfirmation &&

      !confirmed

    ) {

      requestConfirmation(item);

      return;

    }

    const currentGeneration = generation;

    setStatus("Выполнение…");

    setBusy(true);

    try {

      if (item.type === "application") {

        if (!registry.canOpenApp(

          item.id,

          item.profileId

        )) {

          throw new Error(

            "Приложение недоступно."

          );

        }

        await onOpenApplication(item.id);

      } else {

        await commands.execute(

          item.id,

          {

            confirmed,

            source: "command-center"

          }

        );

      }

      if (currentGeneration !== generation) {

        return;

      }

      setBusy(false);

      close({

        restoreFocus: false

      });

    } catch (error) {

      onError(error);

      if (currentGeneration !== generation) {

        return;

      }

      setBusy(false);

      setStatus(

        error?.message ||

          "Не удалось выполнить действие.",

        true

      );

      input.focus();

    }

  }

  function executeSelected() {

    return executeItem(

      results[selectedIndex]

    );

  }

  // ------------------------------------------------
  // Refresh
  // ------------------------------------------------

  function refresh() {

    if (!opened || busy) return;

    clearConfirmation();

    search();

    renderResults();

  }

  // ------------------------------------------------
  // Open
  // ------------------------------------------------

  function open({

    query = ""

  } = {}) {

    if (destroyed || busy) return;

    if (!opened) {

      previousFocus = document.activeElement;

    }

    generation++;

    opened = true;

    element.hidden = false;

    input.setAttribute(

      "aria-expanded",

      "true"

    );

    input.value = query;

    clearConfirmation();

    setStatus();

    refresh();

    input.focus();

    input.select();

  }

  // ------------------------------------------------
  // Close
  // ------------------------------------------------

  function close({

    restoreFocus = true,

    force = false

  } = {}) {

    if (!opened) return;

    if (busy && !force) return;

    generation++;

    opened = false;

    busy = false;

    element.hidden = true;

    input.disabled = false;

    closeButton.disabled = false;

    panel.setAttribute("aria-busy", "false");

    input.setAttribute(

      "aria-expanded",

      "false"

    );

    input.removeAttribute(

      "aria-activedescendant"

    );

    clearConfirmation();

    setStatus();

    if (

      restoreFocus &&

      previousFocus?.isConnected

    ) {

      previousFocus.focus();

    }

    previousFocus = null;

  }

  function toggle() {

    if (opened) {

      close();

    } else {

      open();

    }

  }

  // ------------------------------------------------
  // Search events
  // ------------------------------------------------

  input.addEventListener(

    "input",

    () => {

      if (busy) return;

      setStatus();

      refresh();

    }

  );

  // ------------------------------------------------
  // Search keyboard navigation
  // ------------------------------------------------

  input.addEventListener(

    "keydown",

    event => {

      if (

        busy ||

        confirmation ||

        event.isComposing

      ) {

        return;

      }

      switch (event.key) {

        case "ArrowDown":

          event.preventDefault();

          moveSelection(1);

          break;

        case "ArrowUp":

          event.preventDefault();

          moveSelection(-1);

          break;

        case "Enter":

          event.preventDefault();

          void executeSelected();

          break;

      }

    }

  );

  // ------------------------------------------------
  // Focus containment
  // ------------------------------------------------

  function trapFocus(event) {

    const focusable = Array.from(

      panel.querySelectorAll(

        "button:not([disabled]), " +

        "input:not([disabled]), " +

        "[tabindex='0']"

      )

    ).filter(item =>

      !item.closest("[hidden]") &&

      item.getClientRects().length > 0

    );

    if (!focusable.length) {

      event.preventDefault();

      return;

    }

    const first = focusable[0];

    const last = focusable[focusable.length - 1];

    if (!panel.contains(document.activeElement)) {

      event.preventDefault();

      first.focus();

      return;

    }

    if (

      event.shiftKey &&

      document.activeElement === first

    ) {

      event.preventDefault();

      last.focus();

    } else if (

      !event.shiftKey &&

      document.activeElement === last

    ) {

      event.preventDefault();

      first.focus();

    }

  }

  // ------------------------------------------------
  // Global keyboard shortcut
  // ------------------------------------------------

  function handleGlobalKeyboard(event) {

    if (destroyed || event.isComposing) return;

    const shortcut =

      (event.metaKey || event.ctrlKey) &&

      !event.altKey &&

      !event.shiftKey &&

      event.key.toLowerCase() === "k";

    if (shortcut) {

      event.preventDefault();

      if (!event.repeat) {

        toggle();

      }

      return;

    }

    if (!opened || event.defaultPrevented) return;

    if (event.key === "Escape") {

      event.preventDefault();

      if (confirmation) {

        clearConfirmation({

          restoreFocus: true

        });

      } else {

        close();

      }

    }

    if (event.key === "Tab") {

      trapFocus(event);

    }

  }

  document.addEventListener(

    "keydown",

    handleGlobalKeyboard

  );

  cleanup.add(() => {

    document.removeEventListener(

      "keydown",

      handleGlobalKeyboard

    );

  });

  // ------------------------------------------------
  // Outside interaction
  // ------------------------------------------------

  element.addEventListener(

    "click",

    event => {

      if (event.target === element) {

        close();

      }

    }

  );

  // ------------------------------------------------
  // System event subscriptions
  // ------------------------------------------------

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

  subscribe(

    EVENTS.PROFILE_CHANGED,

    () => {

      close({

        force: true,

        restoreFocus: false

      });

      results = [];

      selectedIndex = -1;

      resultContainer.replaceChildren();

    }

  );

  subscribe(

    EVENTS.APP_REGISTERED,

    refresh

  );

  subscribe(

    EVENTS.COMMAND_REGISTERED,

    refresh

  );

  subscribe(

    EVENTS.COMMAND_UNREGISTERED,

    refresh

  );

  subscribe(

    EVENTS.THEME_CHANGED,

    refresh

  );

  subscribe(

    EVENTS.THEME_PREVIEW_CHANGED,

    refresh

  );
  cleanup.add(

    applicationAppearance.subscribe(detail => {

      if (!opened || destroyed) return;

      const profileId =
        profiles.getActiveId();

      if (

        detail.profileId &&

        detail.profileId !== profileId

      ) {

        return;

      }

      for (const row of resultContainer.querySelectorAll(

        ".command-result[data-index]"

      )) {

        const item = results[

          Number(row.dataset.index)

        ];

        if (!item) continue;

        const app =

          item.type === "application"

            ? registry.getApp(item.id)

            : item.command?.appId

              ? registry.getApp(
                  item.command.appId
                )

              : null;

        const icon = row.querySelector(

          ".command-result-icon"

        );

        if (!app || !icon) continue;

        applyApplicationColors(

          icon,

          app.color,

          profileId,

          app.id

        );

      }

    })

  );
  // ------------------------------------------------
  // Destroy
  // ------------------------------------------------

  function destroy() {

    if (destroyed) return;

    close({

      force: true,

      restoreFocus: false

    });

    destroyed = true;

    cleanup.clear();

    element.remove();

  }

  // ------------------------------------------------
  // Public controller
  // ------------------------------------------------

  return Object.freeze({

    element,

    open,

    close,

    toggle,

    refresh,

    search,

    isOpen: () => opened,

    destroy

  });

}

export default createCommandCenter;
