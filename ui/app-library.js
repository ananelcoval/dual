
// ==================================================
// DUAL. — Application Library
// ==================================================

import profiles from "../core/profiles.js";
import registry from "../core/registry.js";
import desktop from "../core/desktop.js";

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
  replaceChildren,
  createCleanupGroup,
  onEscape
} from "./dom.js";

// --------------------------------------------------
// Configuration
// --------------------------------------------------

const SYSTEM_IDS = new Set([
  "settings",
  "launcher",
  "command-center",
  "app-library",
  "quick-search"
]);

const CATEGORY_LABELS = Object.freeze({
  system: "Система",
  business: "Магазины",
  productivity: "Продуктивность",
  utilities: "Инструменты",
  home: "Дом",
  personal: "Личное",
  hogwarts: "Хогвартс",
  media: "Медиа",
  other: "Прочее"
});

const MODES = Object.freeze({
  BROWSE: "browse",
  PIN: "pin",
  DOCK: "dock"
});

// --------------------------------------------------
// Application library controller
// --------------------------------------------------

export function createAppLibrary({

  onOpenApplication = () => {},

  onError = error => console.error(error)

} = {}) {

  const cleanup = createCleanupGroup();

  let opened = false;
  let destroyed = false;
  let previousFocus = null;

  let mode = MODES.BROWSE;
  let profileId = null;
  let groupId = null;
  let category = "all";

  // ------------------------------------------------
  // Header
  // ------------------------------------------------

  const title = createElement("h2", {
    className: "app-library-title",
    text: "Библиотека приложений"
  });

  const description = createElement("p", {
    className: "app-library-description"
  });

  const closeButton = createIconButton(
    "close",
    "Закрыть библиотеку",
    () => close(),
    {
      className: "widget-icon-button"
    }
  );

  const header = createElement(
    "header",
    {
      className: "app-library-header"
    },

    createElement(
      "div",
      {
        className: "app-library-heading"
      },
      title,
      description
    ),

    closeButton
  );

  // ------------------------------------------------
  // Search
  // ------------------------------------------------

  const input = createElement("input", {

    className: "app-library-search-input",

    attributes: {
      type: "search",
      placeholder: "Найти приложение…",
      autocomplete: "off",
      "aria-label": "Поиск приложений"
    }

  });

  const searchContainer = createElement(
    "div",
    {
      className: "app-library-search"
    },

    createIcon("search", { size: 18 }),

    input
  );

  // ------------------------------------------------
  // Categories and applications
  // ------------------------------------------------

  const categories = createElement("div", {

    className: "app-library-categories",

    attributes: {
      "aria-label": "Категории приложений"
    }

  });

  const applicationGrid = createElement("div", {

    className: "app-library-grid",

    attributes: {
      "aria-label": "Доступные приложения"
    }

  });

  const status = createElement("div", {

    className: "app-library-status",

    hidden: true,

    attributes: {
      role: "status",
      "aria-live": "polite"
    }

  });

  const count = createElement("span", {
    className: "app-library-count"
  });

  // ------------------------------------------------
  // Footer
  // ------------------------------------------------

  const footerButton = createButton({

    text: "Закрыть",

    className: "btn btn-secondary btn-sm",

    onClick: () => close()

  });

  const footer = createElement(
    "footer",
    {
      className: "app-library-footer"
    },
    count,
    footerButton
  );

  // ------------------------------------------------
  // Root
  // ------------------------------------------------

  const panel = createElement(
    "section",
    {

      className: "app-library-panel",

      attributes: {
        role: "dialog",
        "aria-modal": "true",
        "aria-label": "Библиотека приложений"
      }

    },

    header,

    searchContainer,

    categories,

    status,

    applicationGrid,

    footer
  );

  const element = createElement(
    "div",
    {

      id: "dual-app-library",

      className: "app-library-overlay",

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

  // ------------------------------------------------
  // Group lookup
  // ------------------------------------------------

  function getTargetGroup() {

    if (!profileId || !groupId) {
      return null;
    }

    return desktop.getGroups(profileId)

      .find(group => group.id === groupId)

      || null;

  }

  // ------------------------------------------------
  // Available applications
  // ------------------------------------------------

  function getAvailableApplications() {

    if (!profileId) return [];

    return registry.getAppsForProfile(

      profileId,

      {
        includePlanned: false,
        includeDevelopment: false
      }

    ).filter(app => {

      if (!registry.canOpenApp(
        app.id,
        profileId
      )) {
        return false;
      }

      if (
        mode !== MODES.BROWSE &&
        SYSTEM_IDS.has(app.id)
      ) {
        return false;
      }

      return true;

    });

  }

  // ------------------------------------------------
  // Search and category filtering
  // ------------------------------------------------

  function getFilteredApplications() {

    const query = input.value.trim();

    const available = getAvailableApplications();

    let result = available;

    if (query) {

      const matches = registry.searchApps(

        query,

        {
          profileId,
          includePlanned: false,
          includeDevelopment: false
        }

      );

      const allowed = new Set(
        available.map(app => app.id)
      );

      result = matches.filter(
        app => allowed.has(app.id)
      );

    }

    if (category !== "all") {

      result = result.filter(

        app => app.category === category

      );

    }

    return result;

  }

  // ------------------------------------------------
  // Category labels
  // ------------------------------------------------

  function getCategoryLabel(value) {

    return CATEGORY_LABELS[value] ||

      value ||

      "Прочее";

  }

  // ------------------------------------------------
  // Categories
  // ------------------------------------------------

  function renderCategories() {

    const available = getAvailableApplications();

    const ids = [

      "all",

      ...new Set(

        available.map(

          app => app.category || "other"

        )

      )

    ];

    if (!ids.includes(category)) {

      category = "all";

    }

    replaceChildren(

      categories,

      ids.map(id =>

        createButton({

          text: id === "all"

            ? "Все"

            : getCategoryLabel(id),

          className: [

            "app-library-category",

            category === id && "is-active"

          ],

          attributes: {

            "aria-pressed": category === id

          },

          dataset: {
            category: id
          },

          onClick: () => {

            category = id;

            renderCategories();

            renderApplications();

            Array.from(

              categories.querySelectorAll("button")

            ).find(button =>

              button.dataset.category === id

            )?.focus();

          }

        })

      )

    );

  }

  // ------------------------------------------------
  // Application placement
  // ------------------------------------------------

  function getPlacement(appId) {

    const groups = desktop.getGroups(profileId);

    const group = groups.find(item =>

      item.appIds.includes(appId)

    ) || null;

    return {

      group,

      inTargetGroup:

        Boolean(group && group.id === groupId),

      inDock:

        desktop.isAppInDock(appId, profileId)

    };

  }

  // ------------------------------------------------
  // Application status
  // ------------------------------------------------

  function getApplicationStatus(app) {

    const placement = getPlacement(app.id);

    if (mode === MODES.DOCK) {

      return {

        selected: placement.inDock,

        disabled: placement.inDock,

        label: placement.inDock

          ? "В Dock"

          : "Закрепить"

      };

    }

    if (mode === MODES.PIN) {

      return {

        selected: placement.inTargetGroup,

        disabled: placement.inTargetGroup,

        label: placement.inTargetGroup

          ? "В этой группе"

          : placement.group

            ? `Из группы «${placement.group.name}»`

            : "Добавить"

      };

    }

    return {

      selected: false,

      disabled: false,

      label: getCategoryLabel(app.category)

    };

  }

  // ------------------------------------------------
  // Application selection
  // ------------------------------------------------

  async function activateApplication(app) {

    if (

      !opened ||

      profileId !== profiles.getActiveId()

    ) {

      close({ restoreFocus: false });

      return;

    }

    try {

      if (!registry.canOpenApp(

        app.id,

        profileId

      )) {

        throw new Error(

          "Приложение недоступно."

        );

      }

      if (mode === MODES.BROWSE) {

        close({ restoreFocus: false });

        await onOpenApplication(app.id);

        return;

      }

      if (!desktop.isEditing(profileId)) {

        throw new Error(

          "Режим редактирования завершён."

        );

      }

      if (SYSTEM_IDS.has(app.id)) {

        throw new Error(

          "Системное приложение нельзя закрепить здесь."

        );

      }

      if (mode === MODES.PIN) {

        const group = getTargetGroup();

        if (!group) {

          throw new Error(

            "Выбранная группа больше не существует."

          );

        }

        const placement = getPlacement(app.id);

        if (placement.inTargetGroup) return;

        if (placement.group) {

          desktop.moveApp(

            app.id,

            groupId,

            group.appIds.length,

            profileId

          );

        } else {

          desktop.pinApp(

            app.id,

            groupId,

            { profileId }

          );

        }

        setStatus(

          `${app.name}: добавлено в группу «${group.name}».`

        );

      }

      if (mode === MODES.DOCK) {

        if (

          desktop.isAppInDock(

            app.id,

            profileId

          )

        ) return;

        desktop.pinDockApp(

          app.id,

          { profileId }

        );

        setStatus(

          `${app.name}: закреплено в Dock.`

        );

      }

      renderApplications();

      input.focus();

    } catch (error) {

      onError(error);

      if (opened) {

        setStatus(

          error?.message ||

            "Не удалось выполнить действие.",

          true

        );

      }

    }

  }

  // ------------------------------------------------
  // Application card
  // ------------------------------------------------

  function createApplicationCard(app) {

    const state = getApplicationStatus(app);

    const icon = createApplicationIcon(

      app,

      {

        className: "app-library-icon",

        size: 26,

        profileId

      }

    );

    const indicator = mode !== MODES.BROWSE

      ? createElement(

          "span",

          {

            className: [

              "app-library-indicator",

              state.selected && "is-selected"

            ]

          },

          createIcon(

            state.selected ? "check" : "plus",

            { size: 12 }

          )

        )

      : null;

    return createElement(

      "button",

      {

        className: [

          "app-library-item",

          state.selected && "is-selected"

        ],

        attributes: {

          type: "button",

          disabled: state.disabled,

          title: [

            app.name,

            app.description,

            state.label

          ].filter(Boolean).join(" — "),

          "aria-label":

            `${app.name}: ${state.label}`

        },

        dataset: {

          appId: app.id

        },

        on: {

          click: () => {

            void activateApplication(app);

          }

        }

      },

      createElement(

        "span",

        {

          className: "app-library-icon-wrapper"

        },

        icon,

        indicator

      ),

      createElement("span", {

        className: "app-library-item-name",

        text: app.shortName || app.name

      }),

      createElement("span", {

        className: "app-library-item-status",

        text: state.label

      })

    );

  }

  // ------------------------------------------------
  // Empty state
  // ------------------------------------------------

  function createEmptyState() {

    return createElement(

      "div",

      {

        className: "app-library-empty"

      },

      createIcon("grid", { size: 30 }),

      createElement("h3", {

        text: "Приложения не найдены"

      }),

      createElement("p", {

        text: "Измените запрос или категорию."

      }),

      createButton({

        text: "Сбросить фильтры",

        className: "btn btn-secondary btn-sm",

        onClick: () => {

          input.value = "";

          category = "all";

          render();

          input.focus();

        }

      })

    );

  }

  // ------------------------------------------------
  // Render applications
  // ------------------------------------------------

  function renderApplications() {

    const applications = getFilteredApplications();

    replaceChildren(

      applicationGrid,

      applications.length

        ? applications.map(createApplicationCard)

        : createEmptyState()

    );

    count.textContent =

      `Приложений: ${applications.length}`;

  }

  // ------------------------------------------------
  // Header rendering
  // ------------------------------------------------

  function renderHeader() {

    if (mode === MODES.PIN) {

      const group = getTargetGroup();

      title.textContent =

        "Добавить приложения";

      description.textContent =

        `Группа: ${group?.name || "—"}`;

    } else if (mode === MODES.DOCK) {

      title.textContent =

        "Настроить Dock";

      description.textContent =

        "Выберите приложения для закрепления.";

    } else {

      title.textContent =

        "Библиотека приложений";

      description.textContent =

        `Пространство: ${profileId}.`;

    }

    footerButton.querySelector("span").textContent =

      mode === MODES.BROWSE

        ? "Закрыть"

        : "Готово";

  }

  // ------------------------------------------------
  // Complete render
  // ------------------------------------------------

  function render() {

    if (!opened || destroyed) return;

    renderHeader();

    renderCategories();

    renderApplications();

  }

  // ------------------------------------------------
  // Open library
  // ------------------------------------------------

  function open(options = {}) {

    if (destroyed) return;

    const nextMode = options.mode || MODES.BROWSE;

    const nextProfile =

      options.profileId ||

      profiles.getActiveId();

    try {

      if (!Object.values(MODES).includes(nextMode)) {

        throw new Error(

          `Unknown library mode: ${nextMode}`

        );

      }

      if (nextProfile !== profiles.getActiveId()) {

        throw new Error(

          "Нельзя открыть библиотеку другого пространства."

        );

      }

      if (

        nextMode !== MODES.BROWSE &&

        !desktop.isEditing(nextProfile)

      ) {

        throw new Error(

          "Сначала включите редактирование рабочего стола."

        );

      }

      if (nextMode === MODES.PIN) {

        const exists = desktop.getGroups(

          nextProfile

        ).some(group =>

          group.id === options.groupId

        );

        if (!exists) {

          throw new Error(

            "Группа приложений не найдена."

          );

        }

      }

    } catch (error) {

      onError(error);

      return;

    }

    if (!opened) {

      previousFocus = document.activeElement;

    }

    mode = nextMode;

    profileId = nextProfile;

    groupId = options.groupId || null;

    category = "all";

    input.value = "";

    opened = true;

    element.hidden = false;

    element.dataset.mode = mode;

    setStatus();

    render();

    input.focus();

  }

  // ------------------------------------------------
  // Close library
  // ------------------------------------------------

  function close({

    restoreFocus = true

  } = {}) {

    if (!opened) return;

    opened = false;

    element.hidden = true;

    setStatus();

    if (restoreFocus) {

      if (previousFocus?.isConnected) {

        previousFocus.focus();

      } else {

        document.querySelector(

          ".desktop-groups-toolbar button"

        )?.focus();

      }

    }

    previousFocus = null;

    profileId = null;

    groupId = null;

    applicationGrid.replaceChildren();

    categories.replaceChildren();

  }

  // ------------------------------------------------
  // Search events
  // ------------------------------------------------

  input.addEventListener("input", () => {

    setStatus();

    renderApplications();

  });

  input.addEventListener("keydown", event => {

    if (

      event.key !== "Enter" ||

      event.isComposing

    ) return;

    const available = applicationGrid.querySelectorAll(

      ".app-library-item:not([disabled])"

    );

    if (available.length === 1) {

      event.preventDefault();

      available[0].click();

    }

  });

  // ------------------------------------------------
  // Outside interaction
  // ------------------------------------------------

  element.addEventListener("click", event => {

    if (event.target === element) {

      close();

    }

  });

  cleanup.add(

    onEscape(event => {

      if (!opened) return;

      event.preventDefault();

      close();

    })

  );

  // ------------------------------------------------
  // Focus containment
  // ------------------------------------------------

  function handleTab(event) {

    if (

      !opened ||

      event.key !== "Tab"

    ) return;

    const items = Array.from(

      panel.querySelectorAll(

        "button:not([disabled]), " +

        "input:not([disabled])"

      )

    ).filter(item =>

      !item.closest("[hidden]") &&

      item.getClientRects().length > 0

    );

    if (!items.length) return;

    const first = items[0];

    const last = items[items.length - 1];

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

  document.addEventListener(

    "keydown",

    handleTab

  );

  cleanup.add(() => {

    document.removeEventListener(

      "keydown",

      handleTab

    );

  });

  // ------------------------------------------------
  // System subscriptions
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

  function refreshPlacement() {

    if (!opened) return;

    if (

      mode !== MODES.BROWSE &&

      !desktop.isEditing(profileId)

    ) {

      close();

      return;

    }

    if (

      mode === MODES.PIN &&

      !getTargetGroup()

    ) {

      close();

      return;

    }

    render();

  }

  subscribe(

    EVENTS.PROFILE_CHANGED,

    () => close({

      restoreFocus: false

    })

  );

  subscribe(

    EVENTS.DESKTOP_CHANGED,

    refreshPlacement

  );

  subscribe(

    EVENTS.DOCK_CHANGED,

    refreshPlacement

  );

  subscribe(

    EVENTS.DESKTOP_EDIT_SAVED,

    refreshPlacement

  );

  subscribe(

    EVENTS.DESKTOP_EDIT_CANCELLED,

    refreshPlacement

  );

  subscribe(

    EVENTS.APP_REGISTERED,

    render

  );

  subscribe(

    EVENTS.THEME_CHANGED,

    render

  );

  subscribe(

    EVENTS.THEME_PREVIEW_CHANGED,

    render

  );

  // ------------------------------------------------
  // Destroy
  // ------------------------------------------------

  function destroy() {

    if (destroyed) return;

    close({ restoreFocus: false });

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

    render,

    isOpen: () => opened,

    destroy

  });

}

export default createAppLibrary;
