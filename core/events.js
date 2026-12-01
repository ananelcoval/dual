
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

  // Storage
  DATA_CHANGED: "dual:data-changed",
  DATA_SAVED: "dual:data-saved",
  DATA_DELETED: "dual:data-deleted",
  STORAGE_ERROR: "dual:storage-error",

  // Connections
  CONNECTION_CHANGED: "dual:connection-changed",

  // Settings
  SETTINGS_CHANGED: "dual:settings-changed",

  // Notifications
  NOTIFICATION_ADDED: "dual:notification-added",
  NOTIFICATION_READ: "dual:notification-read",

  // Widgets
  WIDGET_UPDATED: "dual:widget-updated",

  // Commands
  COMMAND_EXECUTED: "dual:command-executed",

  // Calendar
  CALENDAR_CHANGED: "dual:calendar-changed",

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

  // Return unsubscribe function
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
