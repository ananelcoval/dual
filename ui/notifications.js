
// ==================================================
// DUAL. — Notification Interface
// ==================================================

import profiles from "../core/profiles.js";
import notifications from "../core/notifications.js";

import {
  EVENTS,
  on
} from "../core/events.js";

import {
  createElement,
  createIcon,
  createIconButton,
  createButton,
  replaceChildren,
  createCleanupGroup,
  onEscape
} from "./dom.js";

// --------------------------------------------------
// Configuration
// --------------------------------------------------

const CONFIG = Object.freeze({
  toastDuration: 6000,
  maxToasts: 4
});

const TYPE_ICONS = Object.freeze({
  info: "info",
  success: "check",
  warning: "alert",
  error: "alert",
  reminder: "calendar"
});

// --------------------------------------------------
// Notification metadata
// --------------------------------------------------

function formatDate(value) {

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "";
  }

  return new Intl.DateTimeFormat("ru-RU", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit"
  }).format(date);

}

function getProfileLabel(profileId) {

  if (profileId === "system") {
    return "DUAL.";
  }

  if (profileId === "shared") {
    return "Общее";
  }

  return `${profileId}.`;

}

function getTypeIcon(type) {

  return TYPE_ICONS[type] || "info";

}

// --------------------------------------------------
// Notification controller
// --------------------------------------------------

export function createNotificationInterface({

  onOpenSettings = () => {},

  onAction = () => {},

  onError = error => console.error(error)

} = {}) {

  const cleanup = createCleanupGroup();

  const toasts = new Map();

  let opened = false;
  let destroyed = false;
  let busy = false;

  let filter = "all";
  let selectionMode = false;
  
  const selectedIds = new Set();
  
  let confirmation = null;
  let previousFocus = null;
  let audioContext = null;

  // ------------------------------------------------
  // Root elements
  // ------------------------------------------------

  const countLabel = createElement("span", {
    className: "notification-count-label"
  });

  const list = createElement("div", {
    className: "notification-list",
    attributes: {
      "aria-label": "Список уведомлений"
    }
  });

  const filters = createElement("div", {
    className: "notification-filters"
  });

  const selectionBar = createElement("div", {

    className: "notification-selection-bar"

  });
  const status = createElement("div", {
    className: "notification-status",
    hidden: true,
    attributes: {
      role: "status",
      "aria-live": "polite"
    }
  });

  const confirmationContainer = createElement("div", {
    className: "notification-confirmation",
    hidden: true
  });

  // ------------------------------------------------
  // Header
  // ------------------------------------------------

  const closeButton = createIconButton(
    "close",
    "Закрыть уведомления",
    () => close(),
    {
      className: "widget-icon-button"
    }
  );

  const header = createElement(
    "header",
    {
      className: "notification-header"
    },

    createElement("h2", {
      text: "Уведомления"
    }),

    closeButton
  );

    const readAllButton = createButton({

    text: "Прочитать все",

    className: "notification-text-button",

    onClick: () => {

      const scope = getScope();

      const ids = getFilteredItems()

        .filter(item => !item.readAt)

        .map(item => item.id);

      clearConfirmation();

      void perform(() =>

        notifications.markSelectedAsRead(

          ids,

          { scope }

        )

      );

    }

  });

  const summary = createElement(
    "div",
    {
      className: "notification-summary"
    },
    countLabel,
    readAllButton
  );

  // ------------------------------------------------
  // Footer
  // ------------------------------------------------

    const clearButton = createButton({

    text: "Очистить прочитанные",

    className: "notification-text-button",

    onClick: () => {

      const scope = getScope();

      const ids = getFilteredItems()

        .filter(item => Boolean(item.readAt))

        .map(item => item.id);

      if (!ids.length) return;

      requestConfirmation({

        message:

          `Удалить прочитанные уведомления (${ids.length})?`,

        operation: () =>

          notifications.removeSelected(

            ids,

            {

              scope,

              confirmed: true

            }

          )

      });

    }

  });

  const settingsButton = createIconButton(
    "settings",
    "Настройки уведомлений",
    () => {

      close({ restoreFocus: false });

      onOpenSettings();

    },
    {
      className: "widget-icon-button"
    }
  );

  const footer = createElement(
    "footer",
    {
      className: "notification-footer"
    },
    clearButton,
    settingsButton
  );

  // ------------------------------------------------
  // Panel and overlay
  // ------------------------------------------------

  const panel = createElement(
    "section",
    {
      className: "notification-panel",

      attributes: {
        role: "dialog",
        "aria-modal": "true",
        "aria-label": "Центр уведомлений"
      }
    },

    header,
    summary,
    filters,
    selectionBar,
    status,
    confirmationContainer,
    list,
    footer
  );

  const overlay = createElement(
    "div",
    {
      className: "notification-overlay",
      hidden: true
    },
    panel
  );

  const toastContainer = createElement("div", {

    className: "notification-toasts",

    attributes: {
      "aria-label": "Новые уведомления",
      "aria-live": "polite",
      "aria-relevant": "additions"
    }

  });

  const element = createElement(
    "div",
    {
      id: "dual-notification-interface"
    },
    overlay,
    toastContainer
  );

  // ------------------------------------------------
  // Scope
  // ------------------------------------------------

   function getScope() {

    if (
      filter === "ananel" ||
      filter === "milena"
    ) {

      return filter;

    }

    return "all";

  }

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
  // Safe asynchronous operations
  // ------------------------------------------------

  async function perform(operation) {

    if (busy || destroyed) return;

    busy = true;

    setStatus();

    render();

    try {

      await operation();

    } catch (error) {

      onError(error);

      setStatus(

        error?.message ||

        "Не удалось выполнить действие.",

        true

      );

    } finally {

      busy = false;

      if (!destroyed) {
        render();
      }

    }

  }

  // ------------------------------------------------
  // Filters
  // ------------------------------------------------

    function renderFilters() {

    const items = [

      {

        id: "all",

        label: "Все"

      },

      {

        id: "ananel",

        label: "ananel."

      },

      {

        id: "milena",

        label: "milena."

      },

      {

        id: "unread",

        label: "Непрочитанные"

      }

    ];

    replaceChildren(

      filters,

      items.map(item =>

        createButton({

          text: item.label,

          className: [

            "notification-filter",

            filter === item.id && "is-active"

          ],

          attributes: {

            "aria-pressed": filter === item.id

          },

          dataset: {

            focusKey: `filter-${item.id}`

          },

          disabled: busy,

          onClick: () => {

            if (filter === item.id) return;

            filter = item.id;

            selectedIds.clear();

            selectionMode = false;

            clearConfirmation();

            setStatus();

            render();

          }

        })

      )

    );

  }

  // ------------------------------------------------
  // Confirmation
  // ------------------------------------------------

  function clearConfirmation() {

    confirmation = null;

    confirmationContainer.hidden = true;

    confirmationContainer.replaceChildren();

  }

  function requestConfirmation({

    message,

    operation

  }) {

    if (busy) return;

    confirmation = {

      message,

      operation,

      profileId: profiles.getActiveId()

    };

    const current = confirmation;

    const cancel = createButton({

      text: "Отмена",

      className: "btn btn-ghost btn-sm",

      onClick: clearConfirmation

    });

    const confirm = createButton({

      text: "Удалить",

      className: "btn btn-danger btn-sm",

      onClick: () => {

        if (

          confirmation !== current ||

          current.profileId !== profiles.getActiveId()

        ) {

          clearConfirmation();

          return;

        }

        clearConfirmation();

        void perform(current.operation);

      }

    });

    confirmationContainer.hidden = false;

    replaceChildren(

      confirmationContainer,

      createElement("p", {

        text: message

      }),

      createElement(

        "div",

        {

          className: "notification-confirmation-actions"

        },

        cancel,

        confirm

      )

    );

    cancel.focus();

  }

  // ------------------------------------------------
  // Notification icon
  // ------------------------------------------------

  function createNotificationIcon(notification) {

    return createElement(

      "span",

      {

        className: "notification-type-icon",

        dataset: {

          type: notification.type || "info"

        },

        attributes: {

          "aria-hidden": "true"

        }

      },

      createIcon(

        getTypeIcon(notification.type),

        { size: 18 }

      )

    );

  }

  // ------------------------------------------------
  // Notification action
  // ------------------------------------------------

    async function activateNotification(notification) {

    if (busy || destroyed) return;

    const current =
      notifications.getNotification(notification.id);

    if (!current) return;

    const originProfile = profiles.getActiveId();

    try {

      if (!current.readAt) {

        await notifications.markAsRead(current.id);

      }

      if (

        destroyed ||

        originProfile !== profiles.getActiveId()

      ) return;

      if (current.action) {

        close({ restoreFocus: false });

        await onAction(

          current.action,

          current

        );

      }

    } catch (error) {

      onError(error);

      if (!destroyed) {

        setStatus(

          error?.message ||

          "Не удалось открыть уведомление.",

          true

        );

      }

    }

  }

  // ------------------------------------------------
  // Notification list item
  // ------------------------------------------------

  function createNotificationItem(notification) {

    const unread = !notification.readAt;

    const content = createElement(

      "button",

      {

        className: "notification-item-content",

        attributes: {

          type: "button",

          disabled: busy

        },

        on: {

                    click: () => {

            if (selectionMode) {

              toggleSelection(notification.id);

            } else {

              void activateNotification(notification);

            }

          }

        }

      },

      createNotificationIcon(notification),

      createElement(

        "span",

        {

          className: "notification-item-text"

        },

        createElement("span", {

          className: "notification-item-title",

          text: notification.title

        }),

        notification.message

          ? createElement("span", {

              className: "notification-item-message",

              text: notification.message

            })

          : null,

               createElement(

          "span",

          {

            className: "notification-item-meta"

          },

          createElement("span", {

            className: "notification-profile-label",

            dataset: {

              profileId: notification.profileId

            },

            text: getProfileLabel(
              notification.profileId
            )

          }),

          " · ",

          formatDate(notification.createdAt)

        )

      ),

      unread

        ? createElement("span", {

            className: "notification-unread-dot",

            attributes: {

              title: "Непрочитанное",

              "aria-label": "Непрочитанное"

            }

          })

        : null

    );

    const readButton = createIconButton(

      unread ? "check" : "refresh",

      unread

        ? "Отметить прочитанным"

        : "Отметить непрочитанным",

      () => {

        void perform(() =>

          unread

            ? notifications.markAsRead(notification.id)

            : notifications.markAsUnread(notification.id)

        );

      },

      {

        className: "widget-icon-button",

        disabled: busy

      }

    );

    const deleteButton = createIconButton(

      "trash",

      "Удалить уведомление",

      () => {

        requestConfirmation({

          message: "Удалить это уведомление?",

          operation: () =>

            notifications.remove(notification.id, {

              confirmed: true

            })

        });

      },

      {

        className: "widget-icon-button is-danger",

        disabled: busy

      }

    );

        return createElement(

      "article",

      {

        className: [

          "notification-item",

          unread && "is-unread",

          selectedIds.has(notification.id) &&
            "is-selected"

        ],

        dataset: {

          notificationId: notification.id,

          profileId: notification.profileId

        }

      },

      content,

      createElement(

        "div",

        {

          className: "notification-item-actions"

        },

        selectionMode

          ? createElement("input", {

              className: "notification-item-checkbox",

              attributes: {

                type: "checkbox",

                checked:
                  selectedIds.has(notification.id),

                disabled: busy,

                "aria-label":
                  `Выбрать: ${notification.title}`

              },

              dataset: {

                focusKey:
                  `select-${notification.id}`

              },

              on: {

                change: () =>

                  toggleSelection(notification.id)

              }

            })

          : null,

        readButton,

        deleteButton

      )

    );

  }

  // ------------------------------------------------
  // Empty state
  // ------------------------------------------------

  function createEmptyState() {

    return createElement(

      "div",

      {

        className: "notification-empty"

      },

      createIcon("bell", { size: 30 }),

      createElement("h3", {

        text: filter === "unread"

          ? "Всё прочитано"

          : "Пока тихо"

      }),

      createElement("p", {

        text: filter === "unread"

          ? "Непрочитанных уведомлений нет."

          : "Новые уведомления появятся здесь."

      })

    );

  }

  // ------------------------------------------------
  // Render panel
  // ------------------------------------------------

    function getFilteredItems() {

    return notifications.getNotifications({

      scope: getScope(),

      unreadOnly: filter === "unread"

    });

  }

  function toggleSelection(id) {

    if (busy || !selectionMode) return;

    clearConfirmation();

    if (selectedIds.has(id)) {

      selectedIds.delete(id);

    } else {

      selectedIds.add(id);

    }

    render();

  }

  function renderSelectionBar(items) {

    const visibleIds = new Set(
      items.map(item => item.id)
    );

    for (const id of selectedIds) {

      if (!visibleIds.has(id)) {

        selectedIds.delete(id);

      }

    }

    const selected = items.filter(
      item => selectedIds.has(item.id)
    );

    const allSelected =

      items.length > 0 &&

      selected.length === items.length;

    const ids = selected.map(item => item.id);

    const scope = getScope();

    const modeButton = createButton({

      text: selectionMode
        ? "Отмена"
        : "Выбрать",

      className: "notification-text-button",

      disabled: busy ||
        (!selectionMode && !items.length),

      dataset: {
        focusKey: "selection-mode"
      },

      onClick: () => {

        clearConfirmation();

        selectionMode = !selectionMode;

        selectedIds.clear();

        render();

      }

    });

    if (!selectionMode) {

      replaceChildren(

        selectionBar,

        createElement("div", {

          className: "notification-selection-summary"

        }, modeButton)

      );

      return;

    }

    const selectAll = createButton({

      text: allSelected
        ? "Снять выбор"
        : "Выбрать все",

      className: "notification-text-button",

      disabled: busy || !items.length,

      dataset: {
        focusKey: "selection-all"
      },

      onClick: () => {

        clearConfirmation();

        selectedIds.clear();

        if (!allSelected) {

          for (const item of items) {

            selectedIds.add(item.id);

          }

        }

        render();

      }

    });

    const markRead = createButton({

      text: "Прочитано",

      className: "notification-text-button",

      disabled: busy ||
        !selected.some(item => !item.readAt),

      dataset: {
        focusKey: "selection-read"
      },

      onClick: () => {

        clearConfirmation();

        void perform(() =>

          notifications.markSelectedAsRead(

            ids,

            { scope }

          )

        );

      }

    });

    const markUnread = createButton({

      text: "Не прочитано",

      className: "notification-text-button",

      disabled: busy ||
        !selected.some(item => item.readAt),

      dataset: {
        focusKey: "selection-unread"
      },

      onClick: () => {

        clearConfirmation();

        void perform(() =>

          notifications.markSelectedAsUnread(

            ids,

            { scope }

          )

        );

      }

    });

    const removeSelected = createButton({

      text: "Удалить",

      className:
        "notification-text-button is-danger",

      disabled: busy || !ids.length,

      dataset: {
        focusKey: "selection-delete"
      },

      onClick: () => {

        requestConfirmation({

          message:
            `Удалить выбранные уведомления (${ids.length})?`,

          operation: () =>

            notifications.removeSelected(

              ids,

              {

                scope,

                confirmed: true

              }

            )

        });

      }

    });

    replaceChildren(

      selectionBar,

      createElement("div", {

        className: "notification-selection-summary"

      },

        createElement("span", {

          className: "notification-selection-count",

          text: `Выбрано: ${ids.length} / ${items.length}`

        }),

        modeButton

      ),

      createElement("div", {

        className: "notification-selection-actions"

      },

        selectAll,

        markRead,

        markUnread,

        removeSelected

      )

    );

  }

  function render() {

    if (destroyed) return;

    const focused = document.activeElement;

    const focusKey = panel.contains(focused)

      ? focused.dataset?.focusKey

      : null;

    const items = getFilteredItems();

    const unreadCount = items.filter(

      item => !item.readAt

    ).length;

    countLabel.textContent =

      `Непрочитанных: ${unreadCount}`;

    readAllButton.disabled =

      busy || unreadCount === 0;

    clearButton.disabled =

      busy || !items.some(item => item.readAt);

    panel.setAttribute(

      "aria-busy",

      String(busy)

    );

    renderFilters();

    renderSelectionBar(items);

    replaceChildren(

      list,

      items.length

        ? items.map(createNotificationItem)

        : createEmptyState()

    );

    if (opened && focusKey) {

      const target = Array.from(

        panel.querySelectorAll("[data-focus-key]")

      ).find(item =>

        item.dataset.focusKey === focusKey &&

        !item.disabled

      );

      target?.focus({ preventScroll: true });

    }

  }

  // ------------------------------------------------
  // Open and close
  // ------------------------------------------------

  function open() {

    if (destroyed || opened) return;

    previousFocus = document.activeElement;

    opened = true;

    overlay.hidden = false;

    clearConfirmation();

    setStatus();

    render();

    closeButton.focus();

  }

    function close({

    restoreFocus = true

  } = {}) {

    if (!opened) return;

    opened = false;

    overlay.hidden = true;

    clearConfirmation();

    selectedIds.clear();

    selectionMode = false;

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
  // Toast removal
  // ------------------------------------------------

  function dismissToast(id) {

    const toast = toasts.get(id);

    if (!toast) return;

    clearTimeout(toast.timer);

    toast.element.remove();

    toasts.delete(id);

  }

  function dismissAllToasts() {

    for (const id of [...toasts.keys()]) {

      dismissToast(id);

    }

  }

  // ------------------------------------------------
  // Toast timer
  // ------------------------------------------------

  function scheduleToast(id) {

    const toast = toasts.get(id);

    if (!toast) return;

    clearTimeout(toast.timer);

    toast.timer = setTimeout(

      () => dismissToast(id),

      CONFIG.toastDuration

    );

  }

  // ------------------------------------------------
  // Toast creation
  // ------------------------------------------------

    function showToast(notification) {

    if (
      destroyed ||
      !notifications.getPresentation(notification).toast
    ) {

      return;

    }

    dismissToast(notification.id);

    while (toasts.size >= CONFIG.maxToasts) {

      const oldest = toasts.keys().next().value;

      dismissToast(oldest);

    }

    const content = createElement(

      "button",

      {

        className: "notification-toast-content",

        attributes: {

          type: "button"

        },

        on: {

          click: () => {

            dismissToast(notification.id);

            void activateNotification(notification);

            if (!notification.action) {

              open();

            }

          }

        }

      },

      createNotificationIcon(notification),

      createElement(

        "span",

        {

          className: "notification-item-text"

        },

        createElement("span", {

          className: "notification-item-title",

          text: notification.title

        }),

        notification.message

          ? createElement("span", {

              className: "notification-item-message",

              text: notification.message

            })

          : null,

        createElement("span", {

          className: "notification-item-meta",

          text: getProfileLabel(notification.profileId)

        })

      )

    );

    const toastElement = createElement(

      "article",

      {

        className: "notification-toast"

      },

      content,

      createIconButton(

        "close",

        "Скрыть уведомление",

        () => dismissToast(notification.id),

        {

          className: "widget-icon-button"

        }

      )

    );

    toasts.set(notification.id, {

      element: toastElement,

      notification,

      timer: null

    });

    function pause() {

      const toast = toasts.get(notification.id);

      if (toast) {

        clearTimeout(toast.timer);

      }

    }

    function resume() {

      if (

        !toastElement.matches(":hover") &&

        !toastElement.contains(document.activeElement)

      ) {

        scheduleToast(notification.id);

      }

    }

    toastElement.addEventListener(

      "pointerenter",

      pause

    );

    toastElement.addEventListener(

      "pointerleave",

      resume

    );

    toastElement.addEventListener(

      "focusin",

      pause

    );

    toastElement.addEventListener(

      "focusout",

      () => queueMicrotask(resume)

    );

    toastContainer.append(toastElement);

    scheduleToast(notification.id);

  }

  // ------------------------------------------------
  // Notification sound
  //
  // Browser audio requires prior user interaction.
  // ------------------------------------------------

  async function unlockAudio() {

    if (destroyed) return;

    try {

      const Audio =

        window.AudioContext ||

        window.webkitAudioContext;

      if (!Audio) return;

      if (!audioContext) {

        audioContext = new Audio();

      }

      if (audioContext.state === "suspended") {

        await audioContext.resume();

      }

    } catch {

      // Audio is optional.

    }

  }

  function playSound() {

    if (

      !audioContext ||

      audioContext.state !== "running"

    ) {

      return;

    }

    try {

      const oscillator = audioContext.createOscillator();

      const gain = audioContext.createGain();

      const now = audioContext.currentTime;

      oscillator.type = "sine";

      oscillator.frequency.setValueAtTime(

        660,

        now

      );

      oscillator.frequency.setValueAtTime(

        880,

        now + 0.09

      );

      gain.gain.setValueAtTime(

        0.0001,

        now

      );

      gain.gain.exponentialRampToValueAtTime(

        0.045,

        now + 0.02

      );

      gain.gain.exponentialRampToValueAtTime(

        0.0001,

        now + 0.24

      );

      oscillator.connect(gain);

      gain.connect(audioContext.destination);

      oscillator.start(now);

      oscillator.stop(now + 0.25);

      oscillator.onended = () => {

        oscillator.disconnect();

        gain.disconnect();

      };

    } catch {

      // Sound failure must not interrupt the interface.

    }

  }

  // ------------------------------------------------
  // Notification presentation
  // ------------------------------------------------

    function handleNotificationAdded(detail) {

    const notification = detail?.notification;

    if (!notification) return;

    if (opened) {

      render();

    }

    const presentation =
      notifications.getPresentation(notification);

    if (!presentation.enabled) return;

    if (presentation.toast) {

      showToast(notification);

    }

    if (presentation.sound) {

      playSound();

    }

  }

  // ------------------------------------------------
  // Settings and profile updates
  // ------------------------------------------------

    function refreshPresentation() {

    for (const [id] of toasts) {

      const current =
        notifications.getNotification(id);

      if (
        !current ||
        current.readAt ||
        !notifications.getPresentation(current).toast
      ) {

        dismissToast(id);

      }

    }

    if (opened) {

      render();

    }

  }

  // ------------------------------------------------
  // Outside click
  // ------------------------------------------------

  overlay.addEventListener(

    "click",

    event => {

      if (event.target === overlay) {

        close();

      }

    }

  );

  // ------------------------------------------------
  // Keyboard accessibility
  // ------------------------------------------------

  cleanup.add(

    onEscape(event => {

      if (!opened) return;

      event.preventDefault();

      if (confirmation) {

        clearConfirmation();

        closeButton.focus();

      } else {

        close();

      }

    })

  );

    function handleTab(event) {

    if (
      !opened ||
      event.defaultPrevented ||
      event.key !== "Tab"
    ) return;

    const items = Array.from(

      panel.querySelectorAll(
        "button:not([disabled]), " +
        "input:not([disabled]), " +
        "a[href], [tabindex='0']"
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
  // Audio activation
  // ------------------------------------------------

  document.addEventListener(

    "pointerdown",

    unlockAudio,

    { passive: true }

  );

  document.addEventListener(

    "keydown",

    unlockAudio

  );

  cleanup.add(() => {

    document.removeEventListener(

      "pointerdown",

      unlockAudio

    );

    document.removeEventListener(

      "keydown",

      unlockAudio

    );

  });

  // ------------------------------------------------
  // System subscriptions
  // ------------------------------------------------

  function subscribe(eventName, handler) {

    if (typeof eventName !== "string") return;

    const unsubscribe = on(eventName, handler);

    if (typeof unsubscribe === "function") {

      cleanup.add(unsubscribe);

    }

  }

  subscribe(

    EVENTS.NOTIFICATION_ADDED,

    handleNotificationAdded

  );

  subscribe(

    EVENTS.NOTIFICATION_READ,

    () => {

      if (opened) render();

    }

  );

  subscribe(

    EVENTS.NOTIFICATIONS_CHANGED,

    refreshPresentation

  );

  subscribe(

    EVENTS.NOTIFICATION_REMOVED,

    refreshPresentation

  );

  subscribe(

    EVENTS.DATA_CHANGED,

    () => {

      if (opened) render();

    }

  );

  subscribe(

    EVENTS.SETTINGS_CHANGED,

    refreshPresentation

  );

    subscribe(

    EVENTS.PROFILE_CHANGED,

    () => {

      close({ restoreFocus: false });

      dismissAllToasts();

      filter = "all";

      selectedIds.clear();

      selectionMode = false;

    }

  );

  // ------------------------------------------------
  // Destroy
  // ------------------------------------------------

  function destroy() {

    if (destroyed) return;

    close({ restoreFocus: false });

    destroyed = true;

    cleanup.clear();

    dismissAllToasts();

    if (audioContext) {

      void audioContext.close().catch(() => {});

      audioContext = null;

    }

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

    render,

    showToast,

    dismissToast,

    dismissAllToasts,

    isOpen: () => opened,

    destroy

  });

}

export default createNotificationInterface;
