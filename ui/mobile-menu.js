// ==================================================
// DUAL. — Mobile Navigation
// Foundation 01.8
// ==================================================

import CONFIG from "../core/config.js";

import profiles, {
  getProfiles
} from "../core/profiles.js";

import desktop from "../core/desktop.js";
import registry from "../core/registry.js";
import notifications from "../core/notifications.js";

import commands from "../core/commands.js";
import lifecycle from "../core/lifecycle.js";
import connectivity from "../core/connectivity.js";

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
  createApplicationIcon,
  applyApplicationColors,
  replaceChildren,
  createCleanupGroup,
  onEscape
} from "./dom.js";


// ==================================================
// Configuration
// ==================================================

const MOBILE_QUERY = "(max-width: 600px)";

const SYSTEM_ACTIONS = Object.freeze([

  {
    id: "app-library",
    icon: "grid",
    label: "Библиотека приложений"
  },

  {
    id: "command-center",
    icon: "search",
    label: "Быстрый поиск"
  },

  {
    id: "notifications",
    icon: "bell",
    label: "Уведомления"
  },

  {
    id: "settings",
    icon: "settings",
    label: "Настройки"
  }

]);

const SESSION_COMMANDS = Object.freeze({

  lock: "system.session-lock",

  endSession: "system.end-session",

  endWorkingDay: "system.end-working-day",

  auto: "system.connection-auto",

  offline: "system.connection-offline"

});

const SESSION_ACTIONS = Object.freeze([

  {
    id: "session-lock",

    icon: "coffee",

    label: "Перерыв",

    description:
      "Временно закрыть рабочее пространство",

    commandId:
      SESSION_COMMANDS.lock
  },

  {
    id: "end-session",

    icon: "logout",

    label: "Завершить сессию",

    description:
      "Оставить рабочий день открытым",

    commandId:
      SESSION_COMMANDS.endSession
  },

  {
    id: "end-working-day",

    icon: "moon",

    label: "Завершить рабочий день",

    description:
      "Завершить текущий рабочий цикл",

    commandId:
      SESSION_COMMANDS.endWorkingDay
  }

]);


// ==================================================
// Session action icons
// ==================================================

// Keep these icons independent of additional
// icon names in the existing DOM icon library.

function createSessionIcon(
  name,
  size = 19
) {

  const definitions = {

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

    power: [

      "M12 2v10",

      "M6.4 5.6a9 9 0 1 0 11.2 0"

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
    "mobile-menu-session-svg"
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
// Mobile menu controller
// ==================================================

export function createMobileMenu({

  onOpenApplication = () => {},

  onOpenLibrary = () => {},

  onOpenCommandCenter = () => {},

  onOpenNotifications = () => {},

  onOpenSettings = () => {},

  onOpenChange = () => {},

  onSessionAction = null,

  onError = error => console.error(error)

} = {}) {

  const cleanup =
    createCleanupGroup();

  const mediaQuery =
    window.matchMedia(
      MOBILE_QUERY
    );

  const lifecycleEnabled =
    CONFIG.sessionInterface?.enabled === true;

  const sessionControlsEnabled = Boolean(

    lifecycleEnabled &&

    CONFIG.sessionInterface?.controls
      ?.mobileMenu !== false

  );

  let opened = false;

  let destroyed = false;

  let previousFocus = null;

  let actionPending = false;


  // =================================================
  // State helpers
  // =================================================

  function activeProfile() {

    return profiles.getActiveId();

  }

  function isMobile() {

    return mediaQuery.matches;

  }

  function isWorkspaceAccessible() {

    if (destroyed) {

      return false;

    }

    if (!lifecycleEnabled) {

      return true;

    }

    return lifecycle.isWorkspaceAccessible();

  }

  function isSessionModalOpen() {

    return Boolean(

      document.querySelector(

        '.dual-session-root[data-modal-open="true"]:not([hidden])'

      )

    );

  }

  function canUseNavigation() {

    return (

      isWorkspaceAccessible() &&

      !isSessionModalOpen()

    );

  }


  // =================================================
  // Header
  // =================================================

  const closeButton = createIconButton(

    "close",

    "Закрыть меню",

    () => close(),

    {

      className:
        "widget-icon-button"

    }

  );

  const brand = createElement(

    "span",

    {

      className:
        "mobile-menu-brand"

    },

    "DUAL",

    createElement("span", {

      className:
        "mobile-menu-brand-dot",

      text: "."

    })

  );

  const header = createElement(

    "header",

    {

      className:
        "mobile-menu-header"

    },

    brand,

    closeButton

  );


  // =================================================
  // Section factory
  // =================================================

  function createSection(
    label,
    container
  ) {

    return createElement(

      "section",

      {

        className:
          "mobile-menu-section"

      },

      createElement("h2", {

        className:
          "mobile-menu-section-title",

        text: label

      }),

      container

    );

  }


  // ------------------------------------------------
  // Workspace list
  // ------------------------------------------------

  const profileList = createElement(

    "div",

    {

      className:
        "mobile-menu-list",

      attributes: {

        "aria-label":
          "Пространства"

      }

    }

  );

  const profileSection = createSection(

    "Workspace",

    profileList

  );


  // ------------------------------------------------
  // Pinned applications
  // ------------------------------------------------

  const pinnedList = createElement(

    "div",

    {

      className:
        "mobile-menu-list",

      attributes: {

        "aria-label":
          "Закреплённые приложения"

      }

    }

  );

  const pinnedSection = createSection(

    "Закреплённые приложения",

    pinnedList

  );


  // ------------------------------------------------
  // System tools
  // ------------------------------------------------

  const systemList = createElement(

    "div",

    {

      className:
        "mobile-menu-list",

      attributes: {

        "aria-label":
          "Системные инструменты"

      }

    }

  );

  const systemSection = createSection(

    "Система",

    systemList

  );


  // ------------------------------------------------
  // Working cycle
  // ------------------------------------------------

  const sessionList = createElement(

    "div",

    {

      className:

        "mobile-menu-list " +

        "mobile-menu-session-list",

      attributes: {

        "aria-label":
          "Управление рабочим циклом"

      }

    }

  );

  const sessionSection = createSection(

    "Рабочий цикл",

    sessionList

  );

  sessionSection.classList.add(

    "mobile-menu-session-section"

  );

  sessionSection.hidden =
    !sessionControlsEnabled;


  // =================================================
  // Footer
  // ==================================================

  const footer = createElement(

    "footer",

    {

      className:
        "mobile-menu-footer"

    },

    createElement("span", {

      text: "DUAL."

    }),

    createElement("span", {

      text: "Two worlds. One space."

    })

  );


  // =================================================
  // Menu and backdrop
  // =================================================

  const backdrop = createElement(

    "div",

    {

      className:
        "mobile-menu-backdrop",

      hidden: true,

      attributes: {

        "aria-hidden": "true"

      },

      on: {

        click: () => close()

      }

    }

  );

  const menu = createElement(

    "aside",

    {

      id:
        "dual-mobile-menu",

      className:
        "mobile-menu",

      hidden: true,

      attributes: {

        role:
          "dialog",

        "aria-modal":
          "true",

        "aria-label":
          "Меню DUAL"

      }

    },

    header,

    profileSection,

    pinnedSection,

    systemSection,

    sessionSection,

    footer

  );

  const element = createElement(

    "div",

    {

      id:
        "dual-mobile-navigation"

    },

    backdrop,

    menu

  );


  // =================================================
  // Safe action execution
  // =================================================

  async function runAction(

    action,

    {

      restoreFocus = false

    } = {}

  ) {

    if (

      destroyed ||

      actionPending ||

      !canUseNavigation() ||

      typeof action !== "function"

    ) {

      return null;

    }

    actionPending = true;

    close({

      restoreFocus

    });

    try {

      return await action();

    } catch (error) {

      onError(error);

      return null;

    } finally {

      actionPending = false;

      if (

        opened &&

        !destroyed

      ) {

        render();

      }

    }

  }


  // =================================================
  // Workspace switching
  // =================================================

  function switchProfile(profileId) {

    if (!canUseNavigation()) {

      return;

    }

    if (

      profileId === activeProfile()

    ) {

      close();

      return;

    }

    void runAction(() =>

      profiles.setActive(profileId)

    );

  }


  // =================================================
  // Workspace rendering
  // =================================================

  function renderProfiles() {

    const current =
      activeProfile();

    const available =
      getProfiles().filter(

        profile =>
          profile.enabled !== false

      );

    const items =
      available.map(profile => {

        const active =
          profile.id === current;

        return createElement(

          "button",

          {

            className: [

              "mobile-menu-item",

              "mobile-menu-profile",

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

              click: () =>

                switchProfile(
                  profile.id
                )

            }

          },

          createElement(

            "span",

            {

              className:
                "mobile-menu-profile-name"

            },

            profile.id,

            createElement("span", {

              className:
                "mobile-menu-profile-dot",

              text: "."

            })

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

      profileList,

      items

    );

  }


  // =================================================
  // Open pinned application
  // =================================================

  function openApplication(appId) {

    if (!canUseNavigation()) {

      return;

    }

    const profileId =
      activeProfile();

    if (!registry.canOpenApp(

      appId,

      profileId

    )) {

      onError(

        new Error(

          "Приложение недоступно."

        )

      );

      return;

    }

    void runAction(() =>

      onOpenApplication(appId)

    );

  }


  // =================================================
  // Pinned application rendering
  // =================================================

  function renderPinnedApplications() {

    const profileId =
      activeProfile();

    const applications =

      desktop.getResolvedDockApps(

        profileId

      ).filter(app =>

        registry.canOpenApp(

          app.id,

          profileId

        )

      );

    const items =
      applications.map(app =>

        createElement(

          "button",

          {

            className:
              "mobile-menu-item",

            attributes: {

              type:
                "button",

              title:
                app.name,

              "aria-label":
                app.name

            },

            dataset: {

              appId:
                app.id

            },

            on: {

              click: () =>

                openApplication(
                  app.id
                )

            }

          },

          createApplicationIcon(

            app,

            {

              className:
                "mobile-menu-app-icon",

              size: 17,

              profileId

            }

          ),

          createElement(

            "span",

            {

              className:
                "mobile-menu-item-label",

              text:
                app.shortName ||
                app.name

            }

          )

        )

      );

    if (!items.length) {

      items.push(

        createElement("p", {

          className:
            "mobile-menu-empty",

          text:
            "Нет закреплённых приложений."

        })

      );

    }

    replaceChildren(

      pinnedList,

      items

    );

  }


  // =================================================
  // Notification count
  // =================================================

  function getUnreadCount() {

    return notifications.getUnreadCount({

      scope:
        activeProfile()

    });

  }


  // =================================================
  // System tools
  // =================================================

  function renderSystemActions() {

    const handlers = {

      "app-library": () =>

        onOpenLibrary({

          mode: "browse",

          profileId:
            activeProfile()

        }),

      "command-center":

        onOpenCommandCenter,

      notifications:

        onOpenNotifications,

      settings:

        onOpenSettings

    };

    const unread =
      getUnreadCount();

    const items =
      SYSTEM_ACTIONS.map(action => {

        const count =

          action.id === "notifications"

            ? unread

            : 0;

        const button =
          createElement(

            "button",

            {

              className:
                "mobile-menu-item",

              attributes: {

                type:
                  "button",

                "aria-label":

                  count > 0

                    ? `${action.label}: ${count} непрочитанных`

                    : action.label

              },

              dataset: {

                actionId:
                  action.id

              },

              on: {

                click: () => {

                  void runAction(

                    handlers[action.id]

                  );

                }

              }

            },

            createElement(

              "span",

              {

                className:
                  "mobile-menu-system-icon"

              },

              createIcon(

                action.icon,

                { size: 19 }

              )

            ),

            createElement(

              "span",

              {

                className:
                  "mobile-menu-item-label",

                text:
                  action.label

              }

            ),

            count > 0

              ? createElement("span", {

                className:
                  "mobile-menu-count",

                text:

                  count > 99

                    ? "99+"

                    : String(count)

              })

              : null

          );
        if (action.id === "settings") {

          const icon = button.querySelector(

            ".mobile-menu-system-icon"

          );

          const app = registry.getApp("settings");

          if (icon) {

            applyApplicationColors(

              icon,

              app?.color ?? "primary",

              activeProfile(),

              "settings"

            );

          }

        }
        button.disabled =

          actionPending ||

          !canUseNavigation();

        return button;

      });

    replaceChildren(

      systemList,

      items

    );

  }


  // =================================================
  // Session command availability
  // =================================================

  function getSessionCommandAvailability(
    commandId
  ) {

    if (

      !sessionControlsEnabled ||

      destroyed ||

      actionPending ||

      !canUseNavigation()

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

        // Final confirmation belongs to the
        // dedicated session interface.
        //
        // Never bypass command confirmation.

        return false;

      }

      const availability =
        commands.getAvailability(

          commandId,

          {

            profileId:
              activeProfile(),

            automated: false

          }

        );

      return availability.available === true;

    } catch {

      return false;

    }

  }


  // =================================================
  // Execute session command
  // =================================================

  async function executeSessionCommand(
    commandId
  ) {

    if (!getSessionCommandAvailability(

      commandId

    )) {

      return null;

    }

    const profileId =
      activeProfile();

    return runAction(

      async () => {

        if (

          !canUseNavigation() ||

          profileId !== activeProfile()

        ) {

          return null;

        }

        // Recheck command availability after
        // closing the mobile navigation drawer.

        const definition =
          commands.get(commandId);

        if (

          !definition ||

          definition.requiresConfirmation

        ) {

          return null;

        }

        const availability =
          commands.getAvailability(

            commandId,

            {

              profileId,

              automated: false

            }

          );

        if (

          availability.available !== true

        ) {

          return null;

        }

        if (

          typeof onSessionAction ===
            "function"

        ) {

          return onSessionAction({

            commandId,

            profileId,

            source:
              "mobile-menu"

          });

        }

        return commands.execute(

          commandId,

          {

            args: {},

            profileId,

            confirmed: false,

            automated: false,

            source:
              "mobile-menu"

          }

        );

      },

      {

        // Restore focus to the persistent
        // mobile menu toggle before the
        // confirmation dialog opens.

        restoreFocus: true

      }

    );

  }


  // =================================================
  // Working cycle context
  // =================================================

  function createSessionContext() {

    const state =
      lifecycle.getState();

    const context =
      createElement(

        "div",

        {

          className:
            "mobile-menu-session-context"

        }

      );

    const indicator =
      createElement(

        "span",

        {

          className:
            "mobile-menu-session-indicator",

          attributes: {

            "aria-hidden": "true"

          }

        }

      );

    const text =
      createElement(

        "span",

        {

          className:
            "mobile-menu-session-context-text"

        }

      );

    let title;

    let description;

    if (state.session) {

      title =
        "Сессия активна";

      context.dataset.status =
        "session";

      description =
        "Рабочий день продолжается";

    } else if (state.workingDay) {

      title =
        "Рабочий день открыт";

      context.dataset.status =
        "working-day";

      description =
        "Активной сессии нет";

    } else {

      title =
        "Рабочий цикл не начат";

      context.dataset.status =
        "empty";

      description =
        "Нет активного рабочего дня";

    }

    text.append(

      createElement(

        "span",

        {

          className:
            "mobile-menu-session-context-title",

          text: title

        }

      ),

      createElement(

        "span",

        {

          className:
            "mobile-menu-session-context-description",

          text:
            description

        }

      )

    );

    context.append(

      indicator,

      text

    );

    return context;

  }


  // =================================================
  // Session action item
  // =================================================

  function createSessionActionItem(action) {

    const available =
      getSessionCommandAvailability(

        action.commandId

      );

    const icon =
      createElement(

        "span",

        {

          className:

            "mobile-menu-system-icon " +

            "mobile-menu-session-icon",

          attributes: {

            "aria-hidden": "true"

          }

        },

        createSessionIcon(

          action.icon,

          19

        )

      );

    const title =
      createElement(

        "span",

        {

          className:

            "mobile-menu-item-label " +

            "mobile-menu-session-action-title",

          text:
            action.label

        }

      );

    const description =
      createElement(

        "span",

        {

          className:
            "mobile-menu-session-action-description",

          text:
            action.description

        }

      );

    // Temporary fallback presentation.
    // Final styling is supplied by desktop.css.

    description.style.display =
      "block";

    description.style.fontSize =
      "10px";

    description.style.opacity =
      "0.65";

    description.style.whiteSpace =
      "normal";

    const text =
      createElement(

        "span",

        {

          className:
            "mobile-menu-session-action-text"

        },

        title,

        description

      );

    text.style.flex =
      "1";

    text.style.minWidth =
      "0";

    text.style.textAlign =
      "left";

    const button =
      createElement(

        "button",

        {

          className:

            "mobile-menu-item " +

            "mobile-menu-session-action",

          attributes: {

            type:
              "button",

            "aria-label":
              action.label

          },

          dataset: {

            actionId:
              action.id,

            commandId:
              action.commandId

          },

          on: {

            click: () => {

              void executeSessionCommand(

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

    return button;

  }


  // =================================================
  // Connection selector
  // =================================================

  function createConnectionSelector() {

    const connection =
      connectivity.getState();

    const currentMode =

      connection.mode ||

      connectivity.modes.AUTO;

    const container =
      createElement(

        "div",

        {

          className:
            "mobile-menu-connection"

        }

      );

    const title =
      createElement(

        "div",

        {

          className:
            "mobile-menu-connection-title",

          text:
            "Подключение"

        }

      );

    const selector =
      createElement(

        "div",

        {

          className:
            "mobile-menu-connection-selector",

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

      const selected =
        mode === currentMode;

      const commandId =

        mode === connectivity.modes.AUTO

          ? SESSION_COMMANDS.auto

          : SESSION_COMMANDS.offline;

      const available =

        !selected &&

        getSessionCommandAvailability(

          commandId

        );

      const button =
        createElement(

          "button",

          {

            className: [

              "mobile-menu-item",

              "mobile-menu-connection-option",

              selected && "is-active"

            ],

            attributes: {

              type:
                "button",

              "aria-pressed":
                String(selected),

              "aria-label":

                mode.toUpperCase() +

                (

                  selected

                    ? " — текущий режим"

                    : ""

                )

            },

            dataset: {

              connectionMode:
                mode,

              selected:
                String(selected)

            },

            on: {

              click: () => {

                if (!selected) {

                  void executeSessionCommand(

                    commandId

                  );

                }

              }

            },

            text:
              mode.toUpperCase()

          }

        );

      button.style.justifyContent =
        "center";

      button.style.fontSize =
        "12px";

      button.disabled =

        !selected &&

        !available;

      selector.append(button);

    }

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
            "mobile-menu-connection-hint",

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

    container.append(

      title,

      selector,

      hint

    );

    return container;

  }


  // =================================================
  // Session controls rendering
  // =================================================

  function renderSessionActions() {

    sessionSection.hidden =
      !sessionControlsEnabled;

    if (!sessionControlsEnabled) {

      sessionList.replaceChildren();

      return;

    }

    const context =
      createSessionContext();

    const items =
      SESSION_ACTIONS.map(

        createSessionActionItem

      );

    const divider =
      createElement(

        "div",

        {

          className:
            "mobile-menu-session-divider",

          attributes: {

            "aria-hidden": "true"

          }

        }

      );

    const selector =
      createConnectionSelector();

    replaceChildren(

      sessionList,

      context,

      items,

      divider,

      selector

    );

  }


  // =================================================
  // Complete render
  // =================================================

  function render() {

    if (destroyed) {

      return;

    }

    renderProfiles();

    renderPinnedApplications();

    renderSystemActions();

    renderSessionActions();

  }


  // =================================================
  // Open menu
  // =================================================

  function open() {

    if (

      destroyed ||

      opened ||

      actionPending ||

      !isMobile() ||

      !canUseNavigation()

    ) {

      return false;

    }

    previousFocus =
      document.activeElement;

    opened = true;

    render();

    backdrop.hidden = false;

    menu.hidden = false;

    backdrop.classList.add(

      "is-open"

    );

    menu.classList.add(

      "is-open"

    );

    document.body.classList.add(

      "is-mobile-menu-open"

    );

    onOpenChange(true);

    closeButton.focus();

    return true;

  }


  // =================================================
  // Close menu
  // =================================================

  function close({

    restoreFocus = true

  } = {}) {

    if (!opened) {

      return false;

    }

    opened = false;

    backdrop.classList.remove(

      "is-open"

    );

    menu.classList.remove(

      "is-open"

    );

    backdrop.hidden = true;

    menu.hidden = true;

    document.body.classList.remove(

      "is-mobile-menu-open"

    );

    onOpenChange(false);

    if (

      restoreFocus &&

      previousFocus?.isConnected &&

      previousFocus.getClientRects().length > 0

    ) {

      previousFocus.focus();

    }

    previousFocus = null;

    return true;

  }


  // =================================================
  // Toggle
  // =================================================

  function toggle() {

    return opened

      ? close()

      : open();

  }


  // =================================================
  // Escape
  // =================================================

  cleanup.add(

    onEscape(event => {

      if (!opened) {

        return;

      }

      event.preventDefault();

      close();

    })

  );


  // =================================================
  // Keyboard focus containment
  // =================================================

  function handleKeyboard(event) {

    if (

      !opened ||

      event.defaultPrevented ||

      event.key !== "Tab"

    ) {

      return;

    }

    const focusable = Array.from(

      menu.querySelectorAll(

        "button:not([disabled]), " +

        "a[href], " +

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

    const first =
      focusable[0];

    const last =
      focusable[focusable.length - 1];

    if (!menu.contains(

      document.activeElement

    )) {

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

    handleKeyboard

  );

  cleanup.add(() => {

    document.removeEventListener(

      "keydown",

      handleKeyboard

    );

  });


  // =================================================
  // Responsive mode changes
  // =================================================

  function handleViewportChange() {

    if (!isMobile()) {

      close({

        restoreFocus: false

      });

    }

  }

  if (

    typeof mediaQuery.addEventListener ===
      "function"

  ) {

    mediaQuery.addEventListener(

      "change",

      handleViewportChange

    );

    cleanup.add(() => {

      mediaQuery.removeEventListener(

        "change",

        handleViewportChange

      );

    });

  } else {

    mediaQuery.addListener(

      handleViewportChange

    );

    cleanup.add(() => {

      mediaQuery.removeListener(

        handleViewportChange

      );

    });

  }


  // =================================================
  // System event subscriptions
  // =================================================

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


  // =================================================
  // Refresh helpers
  // =================================================

  function refresh() {

    if (

      opened &&

      !destroyed

    ) {

      render();

    }

  }

  function refreshNotifications() {

    if (

      opened &&

      !destroyed

    ) {

      renderSystemActions();

    }

  }

  function refreshSessionActions() {

    if (

      opened &&

      !destroyed

    ) {

      renderSessionActions();

    }

  }

  function handleLifecycleChange() {

    if (

      destroyed ||

      !lifecycleEnabled

    ) {

      return;

    }

    if (!canUseNavigation()) {

      close({

        restoreFocus: false

      });

      return;

    }

    refreshSessionActions();

  }


  // ------------------------------------------------
  // Profile
  // ------------------------------------------------

  subscribe(

    EVENTS.PROFILE_CHANGED,

    () => {

      close({

        restoreFocus: false

      });

    }

  );


  // ------------------------------------------------
  // Applications and desktop
  // ------------------------------------------------

  subscribe(

    EVENTS.DOCK_CHANGED,

    refresh

  );

  subscribe(

    EVENTS.DESKTOP_EDIT_SAVED,

    refresh

  );

  subscribe(

    EVENTS.DESKTOP_EDIT_CANCELLED,

    refresh

  );

  subscribe(

    EVENTS.APP_REGISTERED,

    refresh

  );


  // ------------------------------------------------
  // Workspace appearance
  // ------------------------------------------------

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

      const profileId = activeProfile();

      if (

        detail.profileId &&

        detail.profileId !== profileId

      ) {

        return;

      }

      for (const button of pinnedList.querySelectorAll(

        "[data-app-id]"

      )) {

        const app = registry.getApp(

          button.dataset.appId

        );

        const icon = button.querySelector(

          ".mobile-menu-app-icon"

        );

        if (!app || !icon) continue;

        applyApplicationColors(

          icon,

          app.color,

          profileId,

          app.id

        );

      }

      const settingsIcon = systemList.querySelector(

        '[data-action-id="settings"] ' +
        ".mobile-menu-system-icon"

      );

      if (settingsIcon) {

        const app = registry.getApp("settings");

        applyApplicationColors(

          settingsIcon,

          app?.color ?? "primary",

          profileId,

          "settings"

        );

      }

    })

  );
  // ------------------------------------------------
  // Notifications
  // ------------------------------------------------

  subscribe(

    EVENTS.NOTIFICATION_ADDED,

    refreshNotifications

  );

  subscribe(

    EVENTS.NOTIFICATION_READ,

    refreshNotifications

  );

  subscribe(

    EVENTS.NOTIFICATIONS_CHANGED,

    refreshNotifications

  );

  subscribe(

    EVENTS.NOTIFICATION_REMOVED,

    refreshNotifications

  );

  subscribe(

    EVENTS.SETTINGS_CHANGED,

    refreshNotifications

  );

  subscribe(

    EVENTS.DATA_CHANGED,

    refreshNotifications

  );


  // ------------------------------------------------
  // System lifecycle
  // ------------------------------------------------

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

  subscribe(

    EVENTS.CONNECTION_MODE_CHANGED,

    refreshSessionActions

  );

  subscribe(

    EVENTS.NETWORK_AVAILABILITY_CHANGED,

    refreshSessionActions

  );


  // ------------------------------------------------
  // Device mode
  // ------------------------------------------------

  subscribe(

    EVENTS.DEVICE_MODE_CHANGED,

    handleViewportChange

  );


  // =================================================
  // Diagnostics
  // =================================================

  function getDiagnostics() {

    return {

      destroyed,

      opened,

      mobile:
        isMobile(),

      profileId:
        activeProfile(),

      actionPending,

      sessionControlsEnabled,

      workspaceAccessible:
        isWorkspaceAccessible(),

      sessionModalOpen:
        isSessionModalOpen(),

      navigationAvailable:
        canUseNavigation(),

      sessionSectionVisible:
        !sessionSection.hidden,

      connectionMode:
        connectivity.getMode(),

      actions:

        SESSION_ACTIONS.map(action => ({

          id:
            action.id,

          commandId:
            action.commandId,

          available:

            getSessionCommandAvailability(

              action.commandId

            )

        })),

      guarantees: {

        preservesWorkspaceSwitching: true,

        preservesPinnedApplications: true,

        preservesNotifications: true,

        usesExistingSystemCommands: true,

        createsSessionsDirectly: false,

        completesSessionsDirectly: false,

        bypassesConfirmation: false,

        closesOnLifecycleTransition: true,

        inheritsWorkspaceTheme: true,

        independentMobileSessionActions: true

      }

    };

  }


  // =================================================
  // Destroy
  // =================================================

  function destroy() {

    if (destroyed) {

      return;

    }

    close({

      restoreFocus: false

    });

    destroyed = true;

    cleanup.clear();

    element.remove();

  }


  // =================================================
  // Public controller
  // =================================================

  return Object.freeze({

    element,

    menu,

    open,

    close,

    toggle,

    render,

    renderSessionActions,

    isMobile,

    isOpen:
      () => opened,

    getDiagnostics,

    destroy

  });

}

export default createMobileMenu;
