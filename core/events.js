
// ==================================================
// DUAL. — System Event Bus
// ==================================================

// --------------------------------------------------
// System event names
// --------------------------------------------------

export const EVENTS = Object.freeze({

  // System
  SYSTEM_READY: "dual:system-ready",
  SYSTEM_ERROR: "dual:system-error",

  // Profiles
  PROFILE_CHANGED: "dual:profile-changed",

  // Applications
  APP_REGISTERED: "dual:app-registered",
  APP_OPENED: "dual:app-opened",
  APP_CLOSED: "dual:app-closed",

  // Windows
  WINDOW_OPENED: "dual:window-opened",
  WINDOW_CLOSED: "dual:window-closed",
  WINDOW_MINIMIZED: "dual:window-minimized",
  WINDOW_RESTORED: "dual:window-restored",
  WINDOW_FOCUSED: "dual:window-focused",
  WINDOWS_CHANGED: "dual:windows-changed",

  // Viewport
  VIEWPORT_CHANGED: "dual:viewport-changed",
  DEVICE_MODE_CHANGED: "dual:device-mode-changed",

  // Desktop
  DESKTOP_CHANGED: "dual:desktop-changed",
  DESKTOP_EDIT_STARTED: "dual:desktop-edit-started",
  DESKTOP_EDIT_SAVED: "dual:desktop-edit-saved",
  DESKTOP_EDIT_CANCELLED: "dual:desktop-edit-cancelled",

  // Dock
  DOCK_CHANGED: "dual:dock-changed",

  // System menus
  APP_LIBRARY_OPENED: "dual:app-library-opened",
  APP_LIBRARY_CLOSED: "dual:app-library-closed",

  COMMAND_CENTER_OPENED: "dual:command-center-opened",
  COMMAND_CENTER_CLOSED: "dual:command-center-closed",

  MOBILE_MENU_OPENED: "dual:mobile-menu-opened",
  MOBILE_MENU_CLOSED: "dual:mobile-menu-closed",

  // Storage
  DATA_CHANGED: "dual:data-changed",
  DATA_SAVED: "dual:data-saved",
  DATA_DELETED: "dual:data-deleted",
  STORAGE_ERROR: "dual:storage-error",

  // Connections
  CONNECTION_CHANGED: "dual:connection-changed",

  // Cloud synchronization
  SYNC_STARTED: "dual:sync-started",
  SYNC_COMPLETED: "dual:sync-completed",
  SYNC_FAILED: "dual:sync-failed",

  // Settings
  SETTINGS_CHANGED: "dual:settings-changed",

  // Themes
  THEME_CHANGED: "dual:theme-changed",
  THEME_APPLIED: "dual:theme-applied",
  THEME_LIBRARY_CHANGED: "dual:theme-library-changed",

  // Typography
  TYPOGRAPHY_CHANGED: "dual:typography-changed",
  TYPOGRAPHY_APPLIED: "dual:typography-applied",

  // Polaroid
  POLAROID_CHANGED: "dual:polaroid-changed",
  POLAROID_PROFILE_CHANGED: "dual:polaroid-profile-changed",

  // Notifications
  NOTIFICATION_ADDED: "dual:notification-added",
  NOTIFICATION_READ: "dual:notification-read",

  // Widgets
  WIDGET_UPDATED: "dual:widget-updated",

  // Commands
  COMMAND_REGISTERED: "dual:command-registered",
  COMMAND_UNREGISTERED: "dual:command-unregistered",
  COMMAND_STARTED: "dual:command-started",
  COMMAND_EXECUTED: "dual:command-executed",
  COMMAND_FAILED: "dual:command-failed",

  // Calendar
  CALENDAR_CHANGED: "dual:calendar-changed",
  CALENDAR_MONTH_CHANGED: "dual:calendar-month-changed",
  CALENDAR_DATE_SELECTED: "dual:calendar-date-selected",
  CALENDAR_EVENT_SELECTED: "dual:calendar-event-selected",

  // Upcoming events
  UPCOMING_EVENT_CHANGED: "dual:upcoming-event-changed",

  // Notes
  NOTES_CHANGED: "dual:notes-changed",
  NOTE_SELECTED: "dual:note-selected",
  NOTE_COMPLETED: "dual:note-completed",
  NOTE_RESTORED: "dual:note-restored",
  NOTE_DELETED: "dual:note-deleted",
  NOTE_QUEUE_CHANGED: "dual:note-queue-changed",

  // Tasks
  TASKS_CHANGED: "dual:tasks-changed",

  // Timers
  TIMER_STARTED: "dual:timer-started",
  TIMER_FINISHED: "dual:timer-finished",
  TIMER_CANCELLED: "dual:timer-cancelled"

});

// --------------------------------------------------
// Event validation
// --------------------------------------------------

function validateEventName(eventName) {

  if (
    typeof eventName !== "string" ||
    !eventName.startsWith("dual:") ||
    eventName.length <= 5
  ) {

    throw new Error(
      `Invalid DUAL event name: ${eventName}`
    );

  }

}

// --------------------------------------------------
// Emit event
// --------------------------------------------------

export function emit(eventName, detail = {}) {

  validateEventName(eventName);

  const event = new CustomEvent(eventName, {
    detail
  });

  window.dispatchEvent(event);

  return event;

}

// --------------------------------------------------
// Subscribe to event
// --------------------------------------------------

export function on(
  eventName,
  handler,
  { signal } = {}
) {

  validateEventName(eventName);

  if (typeof handler !== "function") {

    throw new TypeError(
      "Event handler must be a function."
    );

  }

  const listener = event => {

    handler(event.detail, event);

  };

  window.addEventListener(
    eventName,
    listener,
    { signal }
  );

  return () => {

    window.removeEventListener(
      eventName,
      listener
    );

  };

}

// --------------------------------------------------
// Subscribe once
// --------------------------------------------------

export function once(
  eventName,
  handler,
  { signal } = {}
) {

  validateEventName(eventName);

  if (typeof handler !== "function") {

    throw new TypeError(
      "Event handler must be a function."
    );

  }

  const listener = event => {

    handler(event.detail, event);

  };

  window.addEventListener(
    eventName,
    listener,
    {
      once: true,
      signal
    }
  );

  return () => {

    window.removeEventListener(
      eventName,
      listener
    );

  };

}

// --------------------------------------------------
// Event scope
// --------------------------------------------------

export function createEventScope() {

  const controller = new AbortController();

  return {

    on(eventName, handler) {

      return on(eventName, handler, {
        signal: controller.signal
      });

    },

    once(eventName, handler) {

      return once(eventName, handler, {
        signal: controller.signal
      });

    },

    dispose() {

      controller.abort();

    }

  };

}

// --------------------------------------------------
// Public interface
// --------------------------------------------------

export const eventBus = Object.freeze({

  emit,

  on,

  once,

  createScope: createEventScope

});

export default eventBus;
