// ==================================================
// DUAL. — System Bar
// Foundation 01.8
// ==================================================

import CONFIG from "../core/config.js";

import profiles, {
  getProfiles
} from "../core/profiles.js";

import notifications from "../core/notifications.js";

import commands from "../core/commands.js";

import lifecycle from "../core/lifecycle.js";

import connectivity from "../core/connectivity.js";

import time, {
  TIME_EVENTS
} from "../core/time.js";

import {
  EVENTS,
  on
} from "../core/events.js";

import {
  createElement,
  createIcon,
  createIconButton,
  replaceChildren,
  setExpanded,
  setVisible,
  createCleanupGroup,
  onOutsideClick,
  onEscape
} from "./dom.js";


// ==================================================
// Configuration
// ==================================================

const MONTHS = Object.freeze([
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December"
]);

const WEEKDAYS = Object.freeze([
  "воскресенье",
  "понедельник",
  "вторник",
  "среда",
  "четверг",
  "пятница",
  "суббота"
]);

const SESSION_COMMANDS = Object.freeze({

  lock: "system.session-lock",

  endSession: "system.end-session",

  endWorkingDay: "system.end-working-day",

  auto: "system.connection-auto",

  offline: "system.connection-offline"

});

const POWER_ACTIONS = Object.freeze([

  {
    id: "lock",

    title: "Перерыв",

    description:
      "Временно закрыть рабочее пространство",

    icon: "coffee",

    commandId:
      SESSION_COMMANDS.lock
  },

  {
    id: "end-session",

    title: "Завершить сессию",

    description:
      "Оставить рабочий день открытым",

    icon: "logout",

    commandId:
      SESSION_COMMANDS.endSession
  },

  {
    id: "end-working-day",

    title: "Завершить рабочий день",

    description:
      "Завершить текущий рабочий цикл",

    icon: "moon",

    commandId:
      SESSION_COMMANDS.endWorkingDay
  }

]);


// ==================================================
// Date formatting
// ==================================================

export function getSystemBarDate(

  profileId = profiles.getActiveId()

) {

  const date =
    time.getLocalDate(profileId);

  const [year, month, day] =
    date.split("-").map(Number);

  const weekday = new Date(

    Date.UTC(year, month - 1, day)

  ).getUTCDay();

  return {

    date,
    year,
    month,
    day,

    monthName:
      MONTHS[month - 1],

    weekday:
      WEEKDAYS[weekday],

    label:

      `${day} ${MONTHS[month - 1]} ` +

      `${year}, ${WEEKDAYS[weekday]}`

  };

}


// ==================================================
// Workspace name
// ==================================================

function getWorkspaceName(profile) {

  return String(

    profile?.id || ""

  ).toLowerCase();

}


// ==================================================
// Independent power icons
// ==================================================

// These icons are local to the system bar.
//
// They do not depend on the existing icon library
// containing additional power-related names.

function createPowerIcon(
  name,
  size = 20
) {

  const definitions = {

    power: [

      "M12 2v10",

      "M6.4 5.6a9 9 0 1 0 11.2 0"

    ],

    coffee: [

      "M3 8h14v5a6 6 0 0 1-6 6H9a6 6 0 0 1-6-6Z",

      "M17 9h2a3 3 0 0 1 0 6h-2",

      "M6 2v3",

      "M10 2v3",

      "M14 2v3",

      "M2 22h19"

    ],

    logout: [

      "M10 17l5-5-5-5",

      "M15 12H3",

      "M13 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6"

    ],

    moon: [

      "M20.9 13.35A9 9 0 0 1 10.65 3.1 9 9 0 1 0 20.9 13.35Z"

    ],

    warning: [

      "M10.3 3.5L2 19a1 1 0 0 0 .9 1.5h18.2A1 1 0 0 0 22 19L13.7 3.5a2 2 0 0 0-3.4 0Z",

      "M12 9v4",

      "M12 16v.1"

    ]

  };

  const namespace =
    "http://www.w3.org/2000/svg";

  const svg =
    document.createElementNS(
      namespace,
      "svg"
    );

  svg.setAttribute(
    "viewBox",
    "0 0 24 24"
  );

  svg.setAttribute(
    "width",
    String(size)
  );

  svg.setAttribute(
    "height",
    String(size)
  );

  svg.setAttribute(
    "fill",
    "none"
  );

  svg.setAttribute(
    "stroke",
    "currentColor"
  );

  svg.setAttribute(
    "stroke-width",
    "1.65"
  );

  svg.setAttribute(
    "stroke-linecap",
    "round"
  );

  svg.setAttribute(
    "stroke-linejoin",
    "round"
  );

  svg.setAttribute(
    "aria-hidden",
    "true"
  );

  svg.setAttribute(
    "focusable",
    "false"
  );

  svg.classList.add(
    "system-power-icon"
  );

  for (const definition of definitions[name] || []) {

    const path =
      document.createElementNS(
        namespace,
        "path"
      );

    path.setAttribute(
      "d",
      definition
    );

    svg.append(path);

  }

  return svg;

}


// ==================================================
// System bar controller
// ==================================================

export function createSystemBar({

  onNotifications = () => {},

  onMobileMenu = () => {},

  onShowDesktop = () => {},

  onSessionAction = null,

  onError = null

} = {}) {

  const cleanup =
    createCleanupGroup();

  const sessionControlsEnabled = Boolean(

    CONFIG.sessionInterface?.enabled &&

    CONFIG.sessionInterface?.controls
      ?.desktopSystemBar !== false

  );

  let destroyed = false;

  let menuOpen = false;

  let powerMenuOpen = false;

  let powerActionPending = false;

  let powerError = null;


  // ------------------------------------------------
  // Brand
  // ------------------------------------------------

  const brand = createElement(

    "button",

    {

      className:
        "system-bar-brand",

      attributes: {

        type: "button",

        title:
          "Показать рабочий стол",

        "aria-label":
          "Показать рабочий стол"

      },

      style: {

        background:
          "transparent",

        border: "0",

        padding: "0",

        cursor: "pointer"

      },

      on: {

        click: () => {

          closeAllMenus();

          onShowDesktop();

        }

      }

    },

    "DUAL",

    createElement("span", {

      className:
        "system-bar-brand-dot",

      text: "."

    })

  );


  // ------------------------------------------------
  // Date
  // ------------------------------------------------

  const dateDay = createElement(

    "span",

    {

      className:
        "system-date-day"

    }

  );

  const dateDayContainer = createElement(

    "span",

    {

      className:
        "system-date-day-container"

    },

    dateDay

  );

  const dateMonth = createElement(

    "span",

    {

      className:
        "system-date-month"

    }

  );

  const dateWeekday = createElement(

    "span",

    {

      className:
        "system-date-weekday"

    }

  );

  const dateDescription = createElement(

    "span",

    {

      className:
        "system-date-description"

    },

    dateMonth,

    dateWeekday

  );

  const dateContainer = createElement(

    "div",

    {

      className:
        "system-bar-date"

    },

    dateDayContainer,

    dateDescription

  );


  // ------------------------------------------------
  // Desktop notifications
  // ------------------------------------------------

  const notificationCount = createElement(

    "span",

    {

      className:
        "system-notification-count",

      hidden: true,

      attributes: {

        "aria-hidden": "true"

      }

    }

  );

  const notificationButton = createIconButton(

    "bell",

    "Уведомления",

    () => {

      closeAllMenus();

      onNotifications();

    },

    {

      className:

        "system-bar-button " +

        "system-notifications"

    }

  );

  notificationButton.append(
    notificationCount
  );


  // ------------------------------------------------
  // Mobile notification indicator
  // ------------------------------------------------

  const mobileNotificationCount = createElement(

    "span",

    {

      className:
        "system-notification-count",

      hidden: true,

      attributes: {

        "aria-hidden": "true"

      }

    }

  );

  const mobileNotificationIndicator = createElement(

    "span",

    {

      className:
        "system-mobile-notifications",

      attributes: {

        role: "img",

        "aria-label":
          "Уведомления"

      }

    },

    createIcon(
      "bell",
      { size: 18 }
    ),

    mobileNotificationCount

  );


  // ------------------------------------------------
  // Workspace switcher
  // ------------------------------------------------

  const workspaceLabel = createElement(

    "span",

    {

      className:
        "workspace-switcher-label",

      text: "Workspace"

    }

  );

  const workspaceName = createElement(

    "span",

    {

      className:
        "workspace-switcher-name"

    }

  );

  const workspaceText = createElement(

    "span",

    {

      className:
        "workspace-switcher-text"

    },

    workspaceLabel,

    workspaceName

  );

  const workspaceChevron = createIcon(

    "chevron-down",

    {

      size: 14

    }

  );

  const workspaceButton = createElement(

    "button",

    {

      className:
        "workspace-switcher",

      attributes: {

        type: "button",

        "aria-label":
          "Выбрать пространство",

        "aria-expanded":
          "false",

        "aria-controls":
          "dual-workspace-menu"

      },

      on: {

        click: () => {

          toggleWorkspaceMenu();

        }

      }

    },

    workspaceText,

    workspaceChevron

  );

  const workspaceMenu = createElement(

    "div",

    {

      id:
        "dual-workspace-menu",

      className:
        "workspace-menu",

      hidden: true,

      attributes: {

        "aria-label":
          "Выберите пространство"

      }

    }

  );


  // ------------------------------------------------
  // Mobile menu
  // ------------------------------------------------

  const mobileMenuButton = createIconButton(

    "menu",

    "Открыть меню",

    () => {

      closeAllMenus();

      onMobileMenu();

    },

    {

      className:

        "system-bar-button " +

        "mobile-menu-toggle",

      attributes: {

        "aria-expanded": "false",

        "aria-controls":
          "dual-mobile-menu"

      }

    }

  );


  // ------------------------------------------------
  // Power button
  // ------------------------------------------------

  const powerButton = createElement(

    "button",

    {

      className:

        "system-bar-button " +

        "system-power-button",

      hidden:
        !sessionControlsEnabled,

      attributes: {

        type: "button",

        title:
          "Управление рабочим циклом",

        "aria-label":
          "Управление рабочим циклом",

        "aria-expanded":
          "false",

        "aria-controls":
          "dual-system-power-menu"

      },

      on: {

        click: () => {

          togglePowerMenu();

        }

      }

    },

    createPowerIcon(
      "power",
      20
    )

  );


  // ------------------------------------------------
  // Power menu
  // ------------------------------------------------

  // The existing workspace-menu class supplies
  // the initial profile-dependent menu surface.
  //
  // Dedicated refinements will be supplied by
  // styles/desktop.css.

  const powerMenu = createElement(

    "div",

    {

      id:
        "dual-system-power-menu",

      className:

        "workspace-menu " +

        "system-power-menu",

      hidden: true,

      attributes: {

        "aria-label":
          "Управление рабочим циклом"

      }

    }

  );

  // Temporary functional positioning.
  //
  // CSS integration may refine the appearance
  // without requiring changes to this controller.

  powerMenu.style.width =
    "min(300px, calc(100vw - 32px))";

  powerMenu.style.maxHeight =
    "min(520px, calc(100vh - 100px))";

  powerMenu.style.overflowY =
    "auto";


  // ------------------------------------------------
  // System actions
  // ------------------------------------------------

  const divider = createElement(

    "span",

    {

      className:
        "system-bar-divider",

      attributes: {

        "aria-hidden": "true"

      }

    }

  );

  const actions = createElement(

    "div",

    {

      className:
        "system-bar-actions"

    },

    powerButton,

    notificationButton,

    divider,

    workspaceButton,

    mobileNotificationIndicator,

    mobileMenuButton

  );


  // ------------------------------------------------
  // Root
  // ------------------------------------------------

  const element = createElement(

    "header",

    {

      className:
        "system-bar",

      attributes: {

        "aria-label":
          "Системная панель DUAL"

      }

    },

    brand,

    dateContainer,

    actions,

    workspaceMenu,

    powerMenu

  );


  // =================================================
  // Date rendering
  // =================================================

  function renderDate() {

    const value =
      getSystemBarDate();

    dateDay.textContent =
      value.day;

    dateMonth.textContent =
      value.monthName;

    dateWeekday.textContent =
      value.weekday;

    dateContainer.setAttribute(

      "aria-label",

      value.label

    );

    dateContainer.title =
      value.label;

    return value;

  }


  // =================================================
  // Notification rendering
  // =================================================

  function renderNotifications() {

    const count =
      notifications.getUnreadCount({

        scope:
          profiles.getActiveId()

      });

    const label =
      count > 99

        ? "99+"

        : String(count);

    const description =
      count > 0

        ? `Уведомления: ${count} непрочитанных`

        : "Уведомления";

    notificationCount.textContent =
      label;

    mobileNotificationCount.textContent =
      label;

    setVisible(
      notificationCount,
      count > 0
    );

    setVisible(
      mobileNotificationCount,
      count > 0
    );

    notificationButton.setAttribute(

      "aria-label",

      description

    );

    mobileNotificationIndicator.setAttribute(

      "aria-label",

      description

    );

    notificationButton.title =
      description;

    mobileNotificationIndicator.title =
      description;

    return count;

  }


  // =================================================
  // Workspace rendering
  // =================================================

  function renderWorkspace() {

    const profile =
      profiles.getActive();

    const name =
      getWorkspaceName(profile);

    replaceChildren(

      workspaceName,

      name,

      createElement("span", {

        className:
          "workspace-switcher-dot",

        text: "."

      })

    );

    workspaceButton.setAttribute(

      "aria-label",

      `Активное пространство: ${name}. ` +

      "Выбрать другое пространство"

    );

    if (menuOpen) {

      renderWorkspaceMenu();

    }

    return profile;

  }


  // =================================================
  // Workspace menu rendering
  // =================================================

  function renderWorkspaceMenu() {

    const activeId =
      profiles.getActiveId();

    const available =
      getProfiles().filter(

        profile =>
          profile.enabled !== false

      );

    const title = createElement(

      "div",

      {

        className:
          "workspace-menu-title",

        text:
          "Выберите пространство"

      }

    );

    const items = available.map(profile => {

      const active =
        profile.id === activeId;

      return createElement(

        "button",

        {

          className: [

            "workspace-menu-item",

            active && "is-active"

          ],

          attributes: {

            type: "button",

            "aria-current":

              active

                ? "true"

                : null

          },

          dataset: {

            profileId:
              profile.id

          },

          on: {

            click: () => {

              if (!active) {

                profiles.setActive(
                  profile.id
                );

              }

              closeWorkspaceMenu({

                restoreFocus: true

              });

            }

          }

        },

        createElement(

          "span",

          {

            text:

              `${getWorkspaceName(profile)}.`

          }

        ),

        active

          ? createIcon(

            "check",

            { size: 16 }

          )

          : null

      );

    });

    replaceChildren(

      workspaceMenu,

      title,

      items

    );

  }


  // =================================================
  // Workspace menu state
  // =================================================

  function openWorkspaceMenu() {

    if (

      destroyed ||

      menuOpen

    ) {

      return;

    }

    closePowerMenu();

    menuOpen = true;

    renderWorkspaceMenu();

    setVisible(
      workspaceMenu,
      true
    );

    setExpanded(
      workspaceButton,
      true
    );

    workspaceChevron.style.transform =
      "rotate(180deg)";

    const activeItem =
      workspaceMenu.querySelector(

        ".workspace-menu-item.is-active"

      );

    const firstItem =
      workspaceMenu.querySelector(

        ".workspace-menu-item"

      );
    
    if (workspaceMenu.parentElement !== element) {

      positionDockMenu(

        workspaceMenu,

        workspaceButton

      );

    }
    
    (activeItem || firstItem)?.focus();

  }

  function closeWorkspaceMenuOnly({

    restoreFocus = false

  } = {}) {

    if (!menuOpen) {

      return;

    }

    menuOpen = false;

    setVisible(
      workspaceMenu,
      false
    );

    setExpanded(
      workspaceButton,
      false
    );

    workspaceChevron.style.transform =
      "";

    if (restoreFocus) {

      workspaceButton.focus();

    }

  }

  // Preserve the public method used by main.js.
  //
  // External overlay coordination now closes both
  // system-bar menus.

  function closeWorkspaceMenu(options = {}) {

    const workspaceWasOpen =
      menuOpen;

    closeWorkspaceMenuOnly(
      options
    );

    closePowerMenu({

      restoreFocus:

        !workspaceWasOpen &&

        options.restoreFocus === true

    });

  }

  function toggleWorkspaceMenu() {

    if (menuOpen) {

      closeWorkspaceMenuOnly();

    } else {

      openWorkspaceMenu();

    }

  }


  // =================================================
  // Power action availability
  // =================================================

  function getPowerCommandAvailability(
    commandId
  ) {

    if (

      !sessionControlsEnabled ||

      destroyed ||

      powerActionPending ||

      !lifecycle.isWorkspaceAccessible()

    ) {

      return false;

    }

    try {

      const definition =
        commands.get(commandId);

      if (!definition) {

        return false;

      }

      if (definition.requiresConfirmation) {

        // System-bar actions must delegate
        // confirmation to the session interface.

        return false;

      }

      const availability =
        commands.getAvailability(

          commandId,

          {

            profileId:
              profiles.getActiveId(),

            automated: false

          }

        );

      return availability.available === true;

    } catch {

      return false;

    }

  }


  // =================================================
  // Power action execution
  // =================================================

  async function executePowerAction(
    commandId
  ) {

    if (

      !getPowerCommandAvailability(
        commandId
      )

    ) {

      return null;

    }

    const profileId =
      profiles.getActiveId();

    powerError = null;

    powerActionPending = true;

    // Close the menu before opening the
    // confirmation dialog.
    //
    // Focus returns to the persistent power button,
    // not to a removed menu item.

    closePowerMenu({

      restoreFocus: true

    });

    let result;

    try {

      if (

        typeof onSessionAction ===
          "function"

      ) {

        result =
          await onSessionAction({

            commandId,

            profileId,

            source:
              "system-bar"

          });

      } else {

        result =
          await commands.execute(

            commandId,

            {

              args: {},

              profileId,

              confirmed: false,

              automated: false,

              source:
                "system-bar"

            }

          );

      }

      return result;

    } catch (error) {

      powerError =

        error?.message ||

        "Не удалось выполнить системное действие.";

      if (typeof onError === "function") {

        onError(error);

      } else {

        console.error(

          "[DUAL System Bar] Session action failed.",

          error

        );

      }

      return null;

    } finally {

      powerActionPending = false;

      if (!destroyed) {

        renderPowerButton();

        if (powerMenuOpen) {

          renderPowerMenu();

        }

      }

    }

  }


  // =================================================
  // Power button rendering
  // =================================================

  function renderPowerButton() {

    setVisible(

      powerButton,

      sessionControlsEnabled

    );

    if (!sessionControlsEnabled) {

      return;

    }

    const state =
      lifecycle.getState();

    powerButton.disabled =

      powerActionPending ||

      state.transitioning ||

      state.recoveryRequired ||

      !state.workspaceAccessible;

    const mode =

      connectivity.getMode() ||

      connectivity.modes.AUTO;

    powerButton.dataset.connectionMode =
      mode;

    powerButton.dataset.sessionActive =

      String(
        Boolean(state.session)
      );

    const description =

      mode === connectivity.modes.OFFLINE

        ? "Управление рабочим циклом · OFFLINE"

        : "Управление рабочим циклом";

    powerButton.title =
      description;

    powerButton.setAttribute(

      "aria-label",

      description

    );

    if (

      !state.workspaceAccessible ||

      state.recoveryRequired ||

      state.transitioning

    ) {

      closePowerMenu();

    }

  }


  // =================================================
  // Power action item
  // =================================================

  function createPowerActionItem(action) {

    const available =
      getPowerCommandAvailability(
        action.commandId
      );

    const icon =
      createElement(

        "span",

        {

          className:
            "system-power-action-icon",

          attributes: {

            "aria-hidden": "true"

          }

        },

        createPowerIcon(
          action.icon,
          18
        )

      );

    const title =
      createElement(

        "span",

        {

          className:
            "system-power-action-title",

          text:
            action.title

        }

      );

    const description =
      createElement(

        "span",

        {

          className:
            "system-power-action-description",

          text:
            action.description

        }

      );

    description.style.display =
      "block";

    description.style.fontSize =
      "10px";

    description.style.opacity =
      "0.65";

    const text =
      createElement(

        "span",

        {

          className:
            "system-power-action-text"

        },

        title,

        description

      );

    text.style.flex =
      "1";

    text.style.textAlign =
      "left";

    text.style.minWidth =
      "0";

    const button =
      createElement(

        "button",

        {

          className:

            "workspace-menu-item " +

            "system-power-action",

          dataset: {

            action:
              action.id,

            commandId:
              action.commandId

          },

          attributes: {

            type:
              "button",

            "aria-label":
              action.title

          },

          on: {

            click: () => {

              void executePowerAction(
                action.commandId
              );

            }

          }

        },

        icon,

        text

      );

    button.disabled =
      !available;

    button.style.gap =
      "11px";

    return button;

  }


  // =================================================
  // Connection selector
  // =================================================

  function createPowerConnectionSelector() {

    const currentMode =

      connectivity.getMode() ||

      connectivity.modes.AUTO;

    const container =
      createElement(

        "div",

        {

          className:
            "system-power-connection"

        }

      );

    const title =
      createElement(

        "div",

        {

          className:

            "workspace-menu-title " +

            "system-power-section-title",

          text:
            "Подключение"

        }

      );

    const selector =
      createElement(

        "div",

        {

          className:
            "system-power-connection-selector",

          attributes: {

            role:
              "group",

            "aria-label":
              "Режим подключения"

          }

        }

      );

    selector.style.display =
      "grid";

    selector.style.gridTemplateColumns =
      "repeat(2, minmax(0, 1fr))";

    selector.style.gap =
      "4px";

    for (const mode of [

      connectivity.modes.AUTO,

      connectivity.modes.OFFLINE

    ]) {

      const active =
        mode === currentMode;

      const commandId =

        mode === connectivity.modes.AUTO

          ? SESSION_COMMANDS.auto

          : SESSION_COMMANDS.offline;

      const available =

        !active &&

        getPowerCommandAvailability(
          commandId
        );

      const button =
        createElement(

          "button",

          {

            className: [

              "workspace-menu-item",

              "system-power-connection-option",

              active && "is-active"

            ],

            dataset: {

              connectionMode:
                mode,

              selected:
                String(active)

            },

            attributes: {

              type:
                "button",

              "aria-pressed":
                String(active),

              "aria-label":

                mode.toUpperCase() +

                (

                  active

                    ? " — текущий режим"

                    : ""

                )

            },

            on: {

              click: () => {

                if (!active) {

                  void executePowerAction(
                    commandId
                  );

                }

              }

            },

            text:
              mode.toUpperCase()

          }

        );

      button.disabled =

        !active &&

        !available;

      button.style.justifyContent =
        "center";

      button.style.fontSize =
        "11px";

      if (active) {

        button.style.cursor =
          "default";

      }

      selector.append(button);

    }

    const connection =
      connectivity.getState();

    let hintText;

    if (

      currentMode ===
        connectivity.modes.OFFLINE

    ) {

      hintText =
        "Только локальная работа";

    } else if (

      connection.availability ===
        "offline"

    ) {

      hintText =
        "Нет сети. Локальная работа доступна.";

    } else {

      hintText =
        "Подключение при доступной сети";

    }

    const hint =
      createElement(

        "div",

        {

          className:
            "system-power-connection-hint",

          text:
            hintText

        }

      );

    hint.style.fontSize =
      "10px";

    hint.style.opacity =
      "0.65";

    hint.style.textAlign =
      "center";

    hint.style.marginTop =
      "7px";

    container.append(

      title,

      selector,

      hint

    );

    return container;

  }


  // =================================================
  // Power menu rendering
  // =================================================

  function renderPowerMenu() {

    if (

      !sessionControlsEnabled ||

      destroyed

    ) {

      return;

    }

    const title =
      createElement(

        "div",

        {

          className:

            "workspace-menu-title " +

            "system-power-section-title",

          text:
            "Рабочий цикл"

        }

      );

    const items =
      POWER_ACTIONS.map(
        createPowerActionItem
      );

    const separator =
      createElement(

        "div",

        {

          className:
            "system-power-menu-divider",

          attributes: {

            "aria-hidden":
              "true"

          }

        }

      );

    separator.style.height =
      "1px";

    separator.style.background =
      "currentColor";

    separator.style.opacity =
      "0.12";

    separator.style.margin =
      "9px 4px";

    const children = [

      title,

      ...items,

      separator,

      createPowerConnectionSelector()

    ];

    if (powerError) {

      const error =
        createElement(

          "div",

          {

            className:
              "system-power-error",

            attributes: {

              role:
                "alert"

            }

          },

          createPowerIcon(
            "warning",
            14
          ),

          createElement(

            "span",

            {

              text:
                powerError

            }

          )

        );

      error.style.fontSize =
        "11px";

      error.style.marginTop =
        "10px";

      children.push(error);

    }

    replaceChildren(

      powerMenu,

      children

    );

  }


  // =================================================
  // Power menu positioning
  // =================================================

  function positionPowerMenu() {

    if (!powerMenuOpen) {

      return;

    }
    
    if (powerMenu.parentElement !== element) {

      positionDockMenu(

        powerMenu,

        powerButton

      );

      return;

    }
    
    const barRect =
      element.getBoundingClientRect();

    const buttonRect =
      powerButton.getBoundingClientRect();

    const menuRect =
      powerMenu.getBoundingClientRect();

    if (

      barRect.width <= 0 ||

      buttonRect.width <= 0 ||

      menuRect.width <= 0

    ) {

      return;

    }

    const viewportWidth =
      window.innerWidth;

    const margin = 12;

    const maximumLeft =
      Math.max(

        margin,

        viewportWidth -

        menuRect.width -

        margin

      );

    const desiredLeft =

      buttonRect.right -

      menuRect.width;

    const left =
      Math.min(

        maximumLeft,

        Math.max(

          margin,

          desiredLeft

        )

      );

    const relativeRight =

      barRect.right -

      (left + menuRect.width);

    powerMenu.style.left =
      "auto";

    powerMenu.style.right =

      `${relativeRight}px`;

  }


  // =================================================
  // Power menu state
  // =================================================

  function openPowerMenu() {

    if (

      destroyed ||

      !sessionControlsEnabled ||

      powerMenuOpen ||

      powerActionPending ||

      !lifecycle.isWorkspaceAccessible()

    ) {

      return false;

    }

    closeWorkspaceMenuOnly();

    powerMenuOpen = true;

    renderPowerMenu();

    setVisible(
      powerMenu,
      true
    );

    setExpanded(
      powerButton,
      true
    );

    powerButton.classList.add(
      "is-open"
    );

    positionPowerMenu();

    const firstItem =
      powerMenu.querySelector(

        "button:not(:disabled)"

      );

    firstItem?.focus();

    return true;

  }

  function closePowerMenu({

    restoreFocus = false

  } = {}) {

    if (!powerMenuOpen) {

      return false;

    }

    powerMenuOpen = false;

    setVisible(
      powerMenu,
      false
    );

    setExpanded(
      powerButton,
      false
    );

    powerButton.classList.remove(
      "is-open"
    );

    if (

      restoreFocus &&

      !powerButton.disabled

    ) {

      powerButton.focus();

    }

    return true;

  }

  function togglePowerMenu() {

    if (powerMenuOpen) {

      return closePowerMenu();

    }

    return openPowerMenu();

  }

  function closeAllMenus({

    restoreFocus = false

  } = {}) {

    const workspaceWasOpen =
      menuOpen;

    closeWorkspaceMenuOnly({

      restoreFocus

    });

    closePowerMenu({

      restoreFocus:

        restoreFocus &&

        !workspaceWasOpen

    });

  }


  // =================================================
  // Shared keyboard navigation
  // =================================================

  function handleMenuKeyboard(

    event,

    menu,

    selector

  ) {

    const items = Array.from(

      menu.querySelectorAll(
        selector
      )

    ).filter(item =>

      !item.disabled &&

      !item.hidden

    );

    if (!items.length) {

      return;

    }

    const current =
      items.indexOf(

        document.activeElement

      );

    let next;

    switch (event.key) {

      case "ArrowDown":

        next =
          (current + 1) %
          items.length;

        break;

      case "ArrowUp":

        next =

          current <= 0

            ? items.length - 1

            : current - 1;

        break;

      case "Home":

        next = 0;

        break;

      case "End":

        next =
          items.length - 1;

        break;

      default:

        return;

    }

    event.preventDefault();

    items[next].focus();

  }

  function handleWorkspaceKeyboard(event) {

    if (!menuOpen) {

      return;

    }

    handleMenuKeyboard(

      event,

      workspaceMenu,

      ".workspace-menu-item"

    );

  }

  function handlePowerKeyboard(event) {

    if (!powerMenuOpen) {

      return;

    }

    handleMenuKeyboard(

      event,

      powerMenu,

      "button:not(:disabled)"

    );

  }

  workspaceMenu.addEventListener(

    "keydown",

    handleWorkspaceKeyboard

  );

  powerMenu.addEventListener(

    "keydown",

    handlePowerKeyboard

  );

  cleanup.add(() => {

    workspaceMenu.removeEventListener(

      "keydown",

      handleWorkspaceKeyboard

    );

    powerMenu.removeEventListener(

      "keydown",

      handlePowerKeyboard

    );

  });


  // =================================================
  // Mobile menu state
  // =================================================

  function setMobileMenuOpen(open) {

    if (open) {

      closeAllMenus();

    }

    setExpanded(

      mobileMenuButton,

      open

    );

    mobileMenuButton.setAttribute(

      "aria-label",

      open

        ? "Закрыть меню"

        : "Открыть меню"

    );

  }


  // =================================================
  // Complete render
  // ==================================================

  function render() {

    if (destroyed) {

      return;

    }

    renderDate();

    renderWorkspace();

    renderNotifications();

    renderPowerButton();

    if (powerMenuOpen) {

      renderPowerMenu();

      positionPowerMenu();

    }

  }


  // =================================================
  // System event subscriptions
  // ==================================================

  function subscribe(

    eventName,

    handler

  ) {

    if (typeof eventName !== "string") {

      return;

    }

    const unsubscribe =
      on(

        eventName,

        handler

      );

    if (

      typeof unsubscribe ===
        "function"

    ) {

      cleanup.add(
        unsubscribe
      );

    }

  }


  // ------------------------------------------------
  // Profile
  // ------------------------------------------------

  subscribe(

    EVENTS.PROFILE_CHANGED,

    () => {

      closeAllMenus();

      powerError = null;

      render();

    }

  );


  // ------------------------------------------------
  // Time
  // ------------------------------------------------

  subscribe(

    TIME_EVENTS.CLOCK_REFRESHED,

    renderDate

  );

  subscribe(

    TIME_EVENTS.SETTINGS_CHANGED,

    renderDate

  );


  // ------------------------------------------------
  // Notifications
  // ------------------------------------------------

  subscribe(

    EVENTS.NOTIFICATION_ADDED,

    renderNotifications

  );

  subscribe(

    EVENTS.NOTIFICATION_READ,

    renderNotifications

  );

  subscribe(

    EVENTS.NOTIFICATIONS_CHANGED,

    renderNotifications

  );

  subscribe(

    EVENTS.NOTIFICATION_REMOVED,

    renderNotifications

  );

  subscribe(

    EVENTS.SETTINGS_CHANGED,

    renderNotifications

  );

  subscribe(

    EVENTS.DATA_CHANGED,

    renderNotifications

  );


  // ------------------------------------------------
  // Lifecycle
  // ------------------------------------------------

  function handleLifecycleChange() {

    if (destroyed) {

      return;

    }

    const state =
      lifecycle.getState();

    if (

      !state.workspaceAccessible ||

      state.transitioning ||

      state.recoveryRequired

    ) {

      closeAllMenus();

    }

    renderPowerButton();

    if (powerMenuOpen) {

      renderPowerMenu();

      positionPowerMenu();

    }

  }

  subscribe(

    EVENTS.LIFECYCLE_STATE_CHANGED,

    handleLifecycleChange

  );

  subscribe(

    EVENTS.LIFECYCLE_TRANSITION_STARTED,

    handleLifecycleChange

  );

  subscribe(

    EVENTS.LIFECYCLE_TRANSITION_COMPLETED,

    handleLifecycleChange

  );

  subscribe(

    EVENTS.LIFECYCLE_TRANSITION_FAILED,

    handleLifecycleChange

  );

  subscribe(

    EVENTS.SESSION_CHANGED,

    handleLifecycleChange

  );

  subscribe(

    EVENTS.WORKING_DAY_CHANGED,

    handleLifecycleChange

  );


  // ------------------------------------------------
  // Connectivity
  // ------------------------------------------------

  function handleConnectivityChange() {

    if (destroyed) {

      return;

    }

    renderPowerButton();

    if (powerMenuOpen) {

      renderPowerMenu();

      positionPowerMenu();

    }

  }

  subscribe(

    EVENTS.CONNECTION_MODE_CHANGED,

    handleConnectivityChange

  );

  subscribe(

    EVENTS.NETWORK_AVAILABILITY_CHANGED,

    handleConnectivityChange

  );


  // ------------------------------------------------
  // Device mode
  // ------------------------------------------------

  subscribe(

    EVENTS.DEVICE_MODE_CHANGED,

    () => {

      closeAllMenus();

    }

  );


  // =================================================
  // Outside click
  // ==================================================

  cleanup.add(

    onOutsideClick(

      [

        workspaceButton,

        workspaceMenu

      ],

      () => {

        // Do not close the power menu when
        // clicking outside the workspace menu.

        closeWorkspaceMenuOnly();

      }

    )

  );

  cleanup.add(

    onOutsideClick(

      [

        powerButton,

        powerMenu

      ],

      () => {

        closePowerMenu();

      }

    )

  );


  // =================================================
  // Escape
  // ==================================================

  cleanup.add(

    onEscape(event => {

      if (powerMenuOpen) {

        event.preventDefault();

        closePowerMenu({

          restoreFocus: true

        });

        return;

      }

      if (menuOpen) {

        event.preventDefault();

        closeWorkspaceMenuOnly({

          restoreFocus: true

        });

      }

    })

  );


  // =================================================
  // Resize handling
  // ==================================================

  function handleResize() {

    if (destroyed) {

      return;

    }

    if (

      window.innerWidth <=

        (

          CONFIG.sessionInterface
            ?.responsive?.mobileMaxWidth ||

          600

        )

    ) {

      closePowerMenu();

      return;

    }

    if (powerMenuOpen) {

      positionPowerMenu();

    }

  }

  window.addEventListener(

    "resize",

    handleResize

  );

  cleanup.add(() => {

    window.removeEventListener(

      "resize",

      handleResize

    );

  });


  // ==================================================
  // Editorial & Floating Dock integration
  // ==================================================

  function clearDockMenuPosition(menu) {

    for (const property of [

      "position",

      "left",

      "right",

      "top",

      "bottom"

    ]) {

      menu.style.removeProperty(property);

    }

  }

  function positionDockMenu(menu, button) {

    if (

      destroyed ||

      menu.hidden ||

      menu.parentElement === element ||

      !button.isConnected

    ) {

      return false;

    }

    const margin = 12;

    const gap = 10;

    const viewportWidth = Math.max(

      1,

      window.innerWidth

    );

    const viewportHeight = Math.max(

      1,

      window.innerHeight

    );

    menu.style.position = "fixed";

    menu.style.left = "0px";

    menu.style.top = "0px";

    menu.style.right = "auto";

    menu.style.bottom = "auto";

    const buttonRect =

      button.getBoundingClientRect();

    const menuRect =

      menu.getBoundingClientRect();

    if (

      buttonRect.width <= 0 ||

      menuRect.width <= 0 ||

      menuRect.height <= 0

    ) {

      return false;

    }

    const maximumLeft = Math.max(

      margin,

      viewportWidth -

        menuRect.width -

        margin

    );

    const left = Math.max(

      margin,

      Math.min(

        maximumLeft,

        buttonRect.right - menuRect.width

      )

    );

    const above =

      buttonRect.top -

      menuRect.height -

      gap;

    const below =

      buttonRect.bottom + gap;

    const availableAbove =

      buttonRect.top - margin;

    const availableBelow =

      viewportHeight -

      buttonRect.bottom -

      margin;

    const openAbove =

      above >= margin ||

      (

        below + menuRect.height >

          viewportHeight - margin &&

        availableAbove >= availableBelow

      );

    const preferredTop =

      openAbove

        ? above

        : below;

    const maximumTop = Math.max(

      margin,

      viewportHeight -

        menuRect.height -

        margin

    );

    const top = Math.max(

      margin,

      Math.min(

        maximumTop,

        preferredTop

      )

    );

    menu.style.left =

      `${Math.round(left)}px`;

    menu.style.top =

      `${Math.round(top)}px`;

    return true;

  }

  function setDockHost(host = null) {

    if (destroyed) return false;

    if (

      host !== null &&

      !(host instanceof HTMLElement)

    ) {

      throw new Error(

        "Некорректный контейнер системных функций Dock."

      );

    }

    const destination = host || element;

    if (

      actions.parentElement === destination &&

      workspaceMenu.parentElement === destination &&

      powerMenu.parentElement === destination

    ) {

      return true;

    }

    closeAllMenus({

      restoreFocus: false

    });

    const focused = document.activeElement;

    const hadFocus = actions.contains(focused);

    clearDockMenuPosition(workspaceMenu);

    clearDockMenuPosition(powerMenu);

    destination.append(

      actions,

      workspaceMenu,

      powerMenu

    );

    if (

      hadFocus &&

      focused instanceof HTMLElement &&

      focused.isConnected &&

      !focused.closest("[hidden]") &&

      !focused.closest("[inert]")

    ) {

      focused.focus({

        preventScroll: true

      });

    }

    return true;

  }

  // =================================================
  // Diagnostics
  // ==================================================

  function getDiagnostics() {

    return {

      destroyed,

      profileId:
        profiles.getActiveId(),

      workspaceMenuOpen:
        menuOpen,

      powerMenuOpen,

      powerActionPending,

      sessionControlsEnabled,

      powerButtonVisible:
        !powerButton.hidden,

      powerButtonDisabled:
        powerButton.disabled,

      connectionMode:
        connectivity.getMode(),

      workspaceAccessible:
        lifecycle.isWorkspaceAccessible(),

      lastPowerError:
        powerError,

      actions:

        POWER_ACTIONS.map(action => ({

          id:
            action.id,

          commandId:
            action.commandId,

          available:
            getPowerCommandAvailability(
              action.commandId
            )

        })),

      guarantees: {

        usesExistingSystemCommands: true,

        createsSessionsDirectly: false,

        completesSessionsDirectly: false,

        bypassesConfirmation: false,

        inheritsWorkspaceTheme: true,

        preservesExistingDateRendering: true

      }

    };

  }


  // =================================================
  // Initial render
  // ==================================================

  render();


  // =================================================
  // Destroy
  // ==================================================

  function destroy() {

    if (destroyed) {

      return;

    }

    closeAllMenus();

    destroyed = true;

    cleanup.clear();

    element.remove();

  }


  // =================================================
  // Public controller
  // ==================================================

  return Object.freeze({

    element,
    
    setDockHost,
    
    render,

    renderDate,

    renderWorkspace,

    renderNotifications,

    renderPowerButton,

    renderPowerMenu,

    openWorkspaceMenu,

    closeWorkspaceMenu,

    toggleWorkspaceMenu,

    openPowerMenu,

    closePowerMenu,

    togglePowerMenu,

    closeAllMenus,

    setMobileMenuOpen,

    getDiagnostics,

    destroy

  });

}

export default createSystemBar;
