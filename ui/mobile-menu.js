
// ==================================================
// DUAL. — Mobile Navigation
// ==================================================

import profiles, {
  getProfiles
} from "../core/profiles.js";
import desktop from "../core/desktop.js";
import registry from "../core/registry.js";
import notifications from "../core/notifications.js";

import {
  EVENTS,
  on
} from "../core/events.js";

import {
  createElement,
  createIcon,
  createIconButton,
  createApplicationIcon,
  replaceChildren,
  createCleanupGroup,
  onEscape
} from "./dom.js";

// --------------------------------------------------
// Configuration
// --------------------------------------------------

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

// --------------------------------------------------
// Mobile menu controller
// --------------------------------------------------

export function createMobileMenu({

  onOpenApplication = () => {},

  onOpenLibrary = () => {},

  onOpenCommandCenter = () => {},

  onOpenNotifications = () => {},

  onOpenSettings = () => {},

  onOpenChange = () => {},

  onError = error => console.error(error)

} = {}) {

  const cleanup = createCleanupGroup();

  const mediaQuery = window.matchMedia(
    MOBILE_QUERY
  );

  let opened = false;
  let destroyed = false;
  let previousFocus = null;

  // ------------------------------------------------
  // State helpers
  // ------------------------------------------------

  function activeProfile() {

    return profiles.getActiveId();

  }

  function isMobile() {

    return mediaQuery.matches;

  }

  // ------------------------------------------------
  // Header
  // ------------------------------------------------

  const closeButton = createIconButton(

    "close",

    "Закрыть меню",

    () => close(),

    {
      className: "widget-icon-button"
    }

  );

  const brand = createElement(

    "span",

    {
      className: "mobile-menu-brand"
    },

    "DUAL",

    createElement("span", {

      className: "mobile-menu-brand-dot",

      text: "."

    })

  );

  const header = createElement(

    "header",

    {
      className: "mobile-menu-header"
    },

    brand,

    closeButton

  );

  // ------------------------------------------------
  // Sections
  // ------------------------------------------------

  function createSection(label, container) {

    return createElement(

      "section",

      {
        className: "mobile-menu-section"
      },

      createElement("h2", {

        className: "mobile-menu-section-title",

        text: label

      }),

      container

    );

  }

  const profileList = createElement("div", {

    className: "mobile-menu-list",

    attributes: {

      "aria-label": "Пространства"

    }

  });

  const pinnedList = createElement("div", {

    className: "mobile-menu-list",

    attributes: {

      "aria-label": "Закреплённые приложения"

    }

  });

  const systemList = createElement("div", {

    className: "mobile-menu-list",

    attributes: {

      "aria-label": "Системные инструменты"

    }

  });

  const profileSection = createSection(

    "Workspace",

    profileList

  );

  const pinnedSection = createSection(

    "Закреплённые приложения",

    pinnedList

  );

  const systemSection = createSection(

    "Система",

    systemList

  );

  // ------------------------------------------------
  // Footer
  // ------------------------------------------------

  const footer = createElement(

    "footer",

    {

      className: "mobile-menu-footer"

    },

    createElement("span", {

      text: "DUAL."

    }),

    createElement("span", {

      text: "Two worlds. One space."

    })

  );

  // ------------------------------------------------
  // Menu and backdrop
  // ------------------------------------------------

  const backdrop = createElement("div", {

    className: "mobile-menu-backdrop",

    hidden: true,

    attributes: {

      "aria-hidden": "true"

    },

    on: {

      click: () => close()

    }

  });

  const menu = createElement(

    "aside",

    {

      id: "dual-mobile-menu",

      className: "mobile-menu",

      hidden: true,

      attributes: {

        role: "dialog",

        "aria-modal": "true",

        "aria-label": "Меню DUAL"

      }

    },

    header,

    profileSection,

    pinnedSection,

    systemSection,

    footer

  );

  const element = createElement(

    "div",

    {

      id: "dual-mobile-navigation"

    },

    backdrop,

    menu

  );

  // ------------------------------------------------
  // Safe action execution
  // ------------------------------------------------

  async function runAction(action) {

    if (destroyed) return;

    close({

      restoreFocus: false

    });

    try {

      await action();

    } catch (error) {

      onError(error);

    }

  }

  // ------------------------------------------------
  // Workspace switching
  // ------------------------------------------------

  function switchProfile(profileId) {

    if (profileId === activeProfile()) {

      close();

      return;

    }

    void runAction(() =>

      profiles.setActive(profileId)

    );

  }

  // ------------------------------------------------
  // Render workspace list
  // ------------------------------------------------

  function renderProfiles() {

    const current = activeProfile();

    const available = getProfiles()

      .filter(profile => profile.enabled !== false);

    const items = available.map(profile => {

      const active = profile.id === current;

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

              active ? "true" : null

          },

          dataset: {

            profileId: profile.id

          },

          on: {

            click: () =>

              switchProfile(profile.id)

          }

        },

        createElement(

          "span",

          {

            className: "mobile-menu-profile-name"

          },

          profile.id,

          createElement("span", {

            className: "mobile-menu-profile-dot",

            text: "."

          })

        ),

        active

          ? createIcon("check", { size: 16 })

          : null

      );

    });

    replaceChildren(

      profileList,

      items

    );

  }

  // ------------------------------------------------
  // Open pinned application
  // ------------------------------------------------

  function openApplication(appId) {

    const profileId = activeProfile();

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

  // ------------------------------------------------
  // Render pinned applications
  // ------------------------------------------------

  function renderPinnedApplications() {

    const profileId = activeProfile();

    const applications = desktop.getResolvedDockApps(

      profileId

    ).filter(app =>

      registry.canOpenApp(

        app.id,

        profileId

      )

    );

    const items = applications.map(app =>

      createElement(

        "button",

        {

          className: "mobile-menu-item",

          attributes: {

            type: "button",

            title: app.name,

            "aria-label": app.name

          },

          dataset: {

            appId: app.id

          },

          on: {

            click: () =>

              openApplication(app.id)

          }

        },

        createApplicationIcon(

          app,

          {

            className: "mobile-menu-app-icon",

            size: 17,

            profileId

          }

        ),

        createElement("span", {

          className: "mobile-menu-item-label",

          text: app.shortName || app.name

        })

      )

    );

    if (!items.length) {

      items.push(

        createElement("p", {

          className: "mobile-menu-empty",

          text: "Нет закреплённых приложений."

        })

      );

    }

    replaceChildren(

      pinnedList,

      items

    );

  }

  // ------------------------------------------------
  // Notification count
  // ------------------------------------------------

  function getUnreadCount() {

    const settings = notifications.getSettings();

    return notifications.getUnreadCount({

      scope: settings.showOtherProfiles

        ? "all"

        : "profile"

    });

  }

  // ------------------------------------------------
  // System actions
  // ------------------------------------------------

  function renderSystemActions() {

    const handlers = {

      "app-library": () =>

        onOpenLibrary({

          mode: "browse",

          profileId: activeProfile()

        }),

      "command-center":

        onOpenCommandCenter,

      notifications:

        onOpenNotifications,

      settings:

        onOpenSettings

    };

    const unread = getUnreadCount();

    const items = SYSTEM_ACTIONS.map(action => {

      const count = action.id === "notifications"

        ? unread

        : 0;

      return createElement(

        "button",

        {

          className: "mobile-menu-item",

          attributes: {

            type: "button",

            "aria-label": count > 0

              ? `${action.label}: ${count} непрочитанных`

              : action.label

          },

          dataset: {

            actionId: action.id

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

            className: "mobile-menu-system-icon"

          },

          createIcon(

            action.icon,

            { size: 19 }

          )

        ),

        createElement("span", {

          className: "mobile-menu-item-label",

          text: action.label

        }),

        count > 0

          ? createElement("span", {

              className: "mobile-menu-count",

              text: count > 99

                ? "99+"

                : String(count)

            })

          : null

      );

    });

    replaceChildren(

      systemList,

      items

    );

  }

  // ------------------------------------------------
  // Complete render
  // ------------------------------------------------

  function render() {

    if (destroyed) return;

    renderProfiles();

    renderPinnedApplications();

    renderSystemActions();

  }

  // ------------------------------------------------
  // Open menu
  // ------------------------------------------------

  function open() {

    if (

      destroyed ||

      opened ||

      !isMobile()

    ) {

      return false;

    }

    previousFocus = document.activeElement;

    opened = true;

    render();

    backdrop.hidden = false;

    menu.hidden = false;

    backdrop.classList.add("is-open");

    menu.classList.add("is-open");

    document.body.classList.add(

      "is-mobile-menu-open"

    );

    onOpenChange(true);

    closeButton.focus();

    return true;

  }

  // ------------------------------------------------
  // Close menu
  // ------------------------------------------------

  function close({

    restoreFocus = true

  } = {}) {

    if (!opened) return false;

    opened = false;

    backdrop.classList.remove("is-open");

    menu.classList.remove("is-open");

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

  function toggle() {

    return opened

      ? close()

      : open();

  }

  // ------------------------------------------------
  // Escape
  // ------------------------------------------------

  cleanup.add(

    onEscape(event => {

      if (!opened) return;

      event.preventDefault();

      close();

    })

  );

  // ------------------------------------------------
  // Keyboard focus containment
  // ------------------------------------------------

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

    const first = focusable[0];

    const last = focusable[focusable.length - 1];

    if (!menu.contains(document.activeElement)) {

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

  // ------------------------------------------------
  // Responsive mode changes
  // ------------------------------------------------

  function handleViewportChange() {

    if (!isMobile()) {

      close({

        restoreFocus: false

      });

    }

  }

  if (

    typeof mediaQuery.addEventListener === "function"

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

  function refresh() {

    if (opened) {

      render();

    }

  }

  function refreshNotifications() {

    if (opened) {

      renderSystemActions();

    }

  }

  subscribe(

    EVENTS.PROFILE_CHANGED,

    () => {

      close({

        restoreFocus: false

      });

    }

  );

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

  subscribe(

    EVENTS.THEME_CHANGED,

    refresh

  );

  subscribe(

    EVENTS.THEME_PREVIEW_CHANGED,

    refresh

  );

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

  subscribe(

    EVENTS.DEVICE_MODE_CHANGED,

    handleViewportChange

  );

  // ------------------------------------------------
  // Destroy
  // ------------------------------------------------

  function destroy() {

    if (destroyed) return;

    close({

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

    menu,

    open,

    close,

    toggle,

    render,

    isMobile,

    isOpen: () => opened,

    destroy

  });

}

export default createMobileMenu;
