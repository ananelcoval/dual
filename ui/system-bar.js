
// ==================================================
// DUAL. — System Bar
// ==================================================

import profiles, {
  getProfiles
} from "../core/profiles.js";

import notifications from "../core/notifications.js";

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

// --------------------------------------------------
// Configuration
// --------------------------------------------------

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

// --------------------------------------------------
// Date formatting
// --------------------------------------------------

export function getSystemBarDate(

  profileId = profiles.getActiveId()

) {

  const date = time.getLocalDate(profileId);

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

    monthName: MONTHS[month - 1],

    weekday: WEEKDAYS[weekday],

    label:
      `${day} ${MONTHS[month - 1]} ` +
      `${year}, ${WEEKDAYS[weekday]}`

  };

}

// --------------------------------------------------
// Workspace name
// --------------------------------------------------

function getWorkspaceName(profile) {

  return String(

    profile?.id || ""

  ).toLowerCase();

}

// --------------------------------------------------
// System bar controller
// --------------------------------------------------

export function createSystemBar({

  onNotifications = () => {},

  onMobileMenu = () => {},

  onShowDesktop = () => {}

} = {}) {

  const cleanup = createCleanupGroup();

  let menuOpen = false;

  // ------------------------------------------------
  // Brand
  // ------------------------------------------------

  const brand = createElement(

    "button",

    {
      className: "system-bar-brand",

      attributes: {
        type: "button",
        title: "Показать рабочий стол",
        "aria-label": "Показать рабочий стол"
      },

      style: {
        background: "transparent",
        border: "0",
        padding: "0",
        cursor: "pointer"
      },

      on: {
        click: onShowDesktop
      }

    },

    "DUAL",

    createElement("span", {

      className: "system-bar-brand-dot",

      text: "."

    })

  );

  // ------------------------------------------------
  // Date
  // ------------------------------------------------

  const dateDay = createElement("span", {
  className: "system-date-day"
});

const dateDayContainer = createElement(
  "span",
  {
    className: "system-date-day-container"
  },
  dateDay
);

  const dateMonth = createElement("span", {

    className: "system-date-month"

  });

  const dateWeekday = createElement("span", {

    className: "system-date-weekday"

  });

  const dateDescription = createElement(

    "span",

    {
      className: "system-date-description"
    },

    dateMonth,

    dateWeekday

  );

  const dateContainer = createElement(
  "div",
  {
    className: "system-bar-date"
  },
  dateDayContainer,
  dateDescription
);

  // ------------------------------------------------
  // Notifications
  // ------------------------------------------------

  const notificationCount = createElement(

    "span",

    {

      className: "system-notification-count",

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

      closeWorkspaceMenu();

      onNotifications();

    },

    {

      className:
        "system-bar-button system-notifications"

    }

  );

  notificationButton.append(notificationCount);

  const mobileNotificationCount = createElement(
    "span",
    {
      className: "system-notification-count",
      hidden: true,
      attributes: {
        "aria-hidden": "true"
      }
    }
  );

  const mobileNotificationIndicator = createElement(
    "span",
    {
      className: "system-mobile-notifications",
      attributes: {
        role: "img",
        "aria-label": "Уведомления"
      }
    },
    createIcon("bell", { size: 18 }),
    mobileNotificationCount
  );
  
  // ------------------------------------------------
  // Workspace switcher
  // ------------------------------------------------

  const workspaceLabel = createElement(

    "span",

    {

      className: "workspace-switcher-label",

      text: "Workspace"

    }

  );

  const workspaceName = createElement(

    "span",

    {
      className: "workspace-switcher-name"
    }

  );

  const workspaceText = createElement(

    "span",

    {
      className: "workspace-switcher-text"
    },

    workspaceLabel,

    workspaceName

  );

  const workspaceChevron = createIcon(

    "chevron-down",

    { size: 14 }

  );

  const workspaceButton = createElement(

    "button",

    {

      className: "workspace-switcher",

      attributes: {

        type: "button",

        "aria-label": "Выбрать пространство",

        "aria-expanded": "false",

        "aria-controls": "dual-workspace-menu"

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

      id: "dual-workspace-menu",

      className: "workspace-menu",

      hidden: true,

      attributes: {

        "aria-label": "Выберите пространство"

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

      closeWorkspaceMenu();

      onMobileMenu();

    },

    {

      className:
        "system-bar-button mobile-menu-toggle",

      attributes: {

        "aria-expanded": "false",

        "aria-controls": "dual-mobile-menu"

      }

    }

  );

  // ------------------------------------------------
  // Actions
  // ------------------------------------------------

  const divider = createElement(

    "span",

    {

      className: "system-bar-divider",

      attributes: {
        "aria-hidden": "true"
      }

    }

  );

  const actions = createElement(

    "div",

    {
      className: "system-bar-actions"
    },

        notificationButton,

    divider,

    workspaceButton,

    mobileNotificationIndicator,

    mobileMenuButton

  );

  // ------------------------------------------------
  // Root element
  // ------------------------------------------------

  const element = createElement(

    "header",

    {

      className: "system-bar",

      attributes: {

        "aria-label": "Системная панель DUAL"

      }

    },

    brand,

    dateContainer,

    actions,

    workspaceMenu

  );

  // ------------------------------------------------
  // Date rendering
  // ------------------------------------------------

  function renderDate() {

    const value = getSystemBarDate();

    dateDay.textContent = value.day;

    dateMonth.textContent = value.monthName;

    dateWeekday.textContent = value.weekday;

    dateContainer.setAttribute(

      "aria-label",

      value.label

    );

    dateContainer.title = value.label;

    return value;

  }

  // ------------------------------------------------
  // Notifications rendering
  // ------------------------------------------------

    function renderNotifications() {

    const count = notifications.getUnreadCount({
      scope: profiles.getActiveId()
    });

    const label = count > 99
      ? "99+"
      : String(count);

    const description = count > 0
      ? `Уведомления: ${count} непрочитанных`
      : "Уведомления";

    notificationCount.textContent = label;
    mobileNotificationCount.textContent = label;

    setVisible(notificationCount, count > 0);
    setVisible(mobileNotificationCount, count > 0);

    notificationButton.setAttribute(
      "aria-label",
      description
    );

    mobileNotificationIndicator.setAttribute(
      "aria-label",
      description
    );

    notificationButton.title = description;
    mobileNotificationIndicator.title = description;

    return count;

  }

  // ------------------------------------------------
  // Workspace rendering
  // ------------------------------------------------

  function renderWorkspace() {

    const profile = profiles.getActive();

    const name = getWorkspaceName(profile);

    replaceChildren(

      workspaceName,

      name,

      createElement("span", {

        className: "workspace-switcher-dot",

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

  // ------------------------------------------------
  // Workspace menu rendering
  // ------------------------------------------------

  function renderWorkspaceMenu() {

    const activeId = profiles.getActiveId();

    const available = getProfiles()

      .filter(profile => profile.enabled !== false);

    const title = createElement("div", {

      className: "workspace-menu-title",

      text: "Выберите пространство"

    });

    const items = available.map(profile => {

      const active = profile.id === activeId;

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
              active ? "true" : null

          },

          dataset: {

            profileId: profile.id

          },

          on: {

            click: () => {

              if (!active) {

                profiles.setActive(profile.id);

              }

              closeWorkspaceMenu({

                restoreFocus: true

              });

            }

          }

        },

        createElement("span", {

          text: `${getWorkspaceName(profile)}.`

        }),

        active

          ? createIcon("check", { size: 16 })

          : null

      );

    });

    replaceChildren(

      workspaceMenu,

      title,

      items

    );

  }

  // ------------------------------------------------
  // Workspace menu state
  // ------------------------------------------------

  function openWorkspaceMenu() {

    if (menuOpen) return;

    menuOpen = true;

    renderWorkspaceMenu();

    setVisible(workspaceMenu, true);

    setExpanded(workspaceButton, true);

    workspaceChevron.style.transform =
      "rotate(180deg)";

    const activeItem = workspaceMenu.querySelector(

      ".workspace-menu-item.is-active"

    );

    const firstItem = workspaceMenu.querySelector(

      ".workspace-menu-item"

    );

    (activeItem || firstItem)?.focus();

  }

  function closeWorkspaceMenu({

    restoreFocus = false

  } = {}) {

    if (!menuOpen) return;

    menuOpen = false;

    setVisible(workspaceMenu, false);

    setExpanded(workspaceButton, false);

    workspaceChevron.style.transform = "";

    if (restoreFocus) {

      workspaceButton.focus();

    }

  }

  function toggleWorkspaceMenu() {

    if (menuOpen) {

      closeWorkspaceMenu();

    } else {

      openWorkspaceMenu();

    }

  }

  // ------------------------------------------------
  // Keyboard navigation
  // ------------------------------------------------

  function handleWorkspaceKeyboard(event) {

    if (!menuOpen) return;

    const items = Array.from(

      workspaceMenu.querySelectorAll(

        ".workspace-menu-item"

      )

    );

    if (!items.length) return;

    const current = items.indexOf(

      document.activeElement

    );

    let next;

    switch (event.key) {

      case "ArrowDown":

        next = (current + 1) % items.length;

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

        next = items.length - 1;

        break;

      default:

        return;

    }

    event.preventDefault();

    items[next].focus();

  }

  workspaceMenu.addEventListener(

    "keydown",

    handleWorkspaceKeyboard

  );

  // ------------------------------------------------
  // Mobile menu state
  // ------------------------------------------------

  function setMobileMenuOpen(open) {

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

  // ------------------------------------------------
  // Complete render
  // ------------------------------------------------

  function render() {

    renderDate();

    renderWorkspace();

    renderNotifications();

  }

  // ------------------------------------------------
  // System event subscriptions
  // ------------------------------------------------

  function subscribe(eventName, handler) {

    if (typeof eventName !== "string") {

      return;

    }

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

      closeWorkspaceMenu();

      render();

    }

  );

  subscribe(

    TIME_EVENTS.DATE_CHANGED,

    renderDate

  );

  subscribe(

    TIME_EVENTS.TIMEZONE_CHANGED,

    renderDate

  );

  subscribe(

    TIME_EVENTS.SETTINGS_CHANGED,

    renderDate

  );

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
  // Outside click
  // ------------------------------------------------

  cleanup.add(

    onOutsideClick(

      [

        workspaceButton,

        workspaceMenu

      ],

      () => {

        closeWorkspaceMenu();

      }

    )

  );

  // ------------------------------------------------
  // Escape
  // ------------------------------------------------

  cleanup.add(

    onEscape(event => {

      if (!menuOpen) return;

      event.preventDefault();

      closeWorkspaceMenu({

        restoreFocus: true

      });

    })

  );

  // ------------------------------------------------
  // Initial render
  // ------------------------------------------------

  render();

  // ------------------------------------------------
  // Destroy
  // ------------------------------------------------

  function destroy() {

    cleanup.clear();

    element.remove();

  }

  // ------------------------------------------------
  // Public controller
  // ------------------------------------------------

  return Object.freeze({

    element,

    render,

    renderDate,

    renderWorkspace,

    renderNotifications,

    openWorkspaceMenu,

    closeWorkspaceMenu,

    toggleWorkspaceMenu,

    setMobileMenuOpen,

    destroy

  });

}

export default createSystemBar;
