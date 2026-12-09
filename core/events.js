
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
  SYSTEM_STATE_CHANGED: "dual:system-state-changed",

  // Profiles and workspaces

  PROFILE_CHANGED: "dual:profile-changed",
  PROFILE_REGISTERED: "dual:profile-registered",
  PROFILE_UPDATED: "dual:profile-updated",
  PROFILE_ARCHIVED: "dual:profile-archived",
  PROFILE_RESTORED: "dual:profile-restored",
  PROFILES_CHANGED: "dual:profiles-changed",

  // Applications

  APP_REGISTERED: "dual:app-registered",
  APP_UNREGISTERED: "dual:app-unregistered",
  APP_OPENED: "dual:app-opened",
  APP_CLOSED: "dual:app-closed",
  APP_UPDATED: "dual:app-updated",
  APP_STATE_CHANGED: "dual:app-state-changed",
  APP_NAVIGATION_CHANGED: "dual:app-navigation-changed",
  APP_ERROR: "dual:app-error",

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
  STORAGE_STATUS_CHANGED: "dual:storage-status-changed",
  STORAGE_PROVIDER_CHANGED: "dual:storage-provider-changed",
  STORAGE_REGISTRY_CHANGED: "dual:storage-registry-changed",
  STORAGE_CAPACITY_CHANGED: "dual:storage-capacity-changed",

  // Connections

  CONNECTION_CHANGED: "dual:connection-changed",
  AUTH_CHANGED: "dual:auth-changed",
  AUTH_REQUIRED: "dual:auth-required",

  // Synchronization

  SYNC_STARTED: "dual:sync-started",
  SYNC_COMPLETED: "dual:sync-completed",
  SYNC_FAILED: "dual:sync-failed",

  SYNC_STATUS_CHANGED: "dual:sync-status-changed",
  SYNC_QUEUE_CHANGED: "dual:sync-queue-changed",
  SYNC_CONFLICT_DETECTED: "dual:sync-conflict-detected",
  SYNC_CONFLICT_RESOLVED: "dual:sync-conflict-resolved",

  // Offline architecture

  OFFLINE_STATUS_CHANGED: "dual:offline-status-changed",
  OFFLINE_READY: "dual:offline-ready",
  CACHE_STATUS_CHANGED: "dual:cache-status-changed",

  // Application updates

  UPDATE_AVAILABLE: "dual:update-available",
  UPDATE_STARTED: "dual:update-started",
  UPDATE_COMPLETED: "dual:update-completed",
  UPDATE_FAILED: "dual:update-failed",

  // Migrations

  MIGRATION_STARTED: "dual:migration-started",
  MIGRATION_PROGRESS: "dual:migration-progress",
  MIGRATION_COMPLETED: "dual:migration-completed",
  MIGRATION_FAILED: "dual:migration-failed",

  // Backup and recovery

  BACKUP_STARTED: "dual:backup-started",
  BACKUP_PROGRESS: "dual:backup-progress",
  BACKUP_COMPLETED: "dual:backup-completed",
  BACKUP_FAILED: "dual:backup-failed",
  BACKUP_VALIDATED: "dual:backup-validated",

  RESTORE_STARTED: "dual:restore-started",
  RESTORE_PROGRESS: "dual:restore-progress",
  RESTORE_COMPLETED: "dual:restore-completed",
  RESTORE_FAILED: "dual:restore-failed",

  // Security

  SYSTEM_LOCKED: "dual:system-locked",
  SYSTEM_UNLOCKED: "dual:system-unlocked",
  SECURITY_STATE_CHANGED: "dual:security-state-changed",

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
  NOTIFICATION_UNREAD: "dual:notification-unread",
  NOTIFICATION_REMOVED: "dual:notification-removed",

  NOTIFICATIONS_CHANGED: "dual:notifications-changed",
  NOTIFICATION_COUNT_CHANGED: "dual:notification-count-changed",
  NOTIFICATION_SETTINGS_CHANGED: "dual:notification-settings-changed",

  // Widgets

  WIDGET_UPDATED: "dual:widget-updated",
  WIDGET_SETTINGS_CHANGED: "dual:widget-settings-changed",

  // Commands

  COMMAND_REGISTERED: "dual:command-registered",
  COMMAND_UNREGISTERED: "dual:command-unregistered",
  COMMAND_STARTED: "dual:command-started",
  COMMAND_EXECUTED: "dual:command-executed",
  COMMAND_FAILED: "dual:command-failed",

  // Time

  TIMEZONE_CHANGED: "dual:timezone-changed",
  DATE_CHANGED: "dual:date-changed",

  WORKING_DATE_CHANGED: "dual:working-date-changed",
  WORKING_DAY_STARTED: "dual:working-day-started",
  WORKING_DAY_FINISHED: "dual:working-day-finished",
  WORKING_DAY_SETTINGS_CHANGED: "dual:working-day-settings-changed",

  // System working day lifecycle

  WORKING_DAY_CHANGED:
    "dual:working-day-changed",

  WORKING_DAY_RESTORED:
    "dual:working-day-restored",

  WORKING_DAY_CLOSING:
    "dual:working-day-closing",

  WORKING_DAY_HISTORY_CHANGED:
    "dual:working-day-history-changed",

  // System sessions
  //
  // Independent of task timers and
  // application authentication sessions.

  SESSION_STARTED:
    "dual:session-started",

  SESSION_RESUMED:
    "dual:session-resumed",

  SESSION_CLOSING:
    "dual:session-closing",

  SESSION_ENDED:
    "dual:session-ended",

  SESSION_CHANGED:
    "dual:session-changed",

  SESSION_HISTORY_CHANGED:
    "dual:session-history-changed",

  // Durable session transitions

  SESSION_TRANSITION_STARTED:
    "dual:session-transition-started",

  SESSION_TRANSITION_CHANGED:
    "dual:session-transition-changed",

  SESSION_TRANSITION_COMPLETED:
    "dual:session-transition-completed",

  SESSION_TRANSITION_FAILED:
    "dual:session-transition-failed",

  // Recovery

  SESSION_RECOVERY_REQUIRED:
    "dual:session-recovery-required",

  SESSION_RECOVERY_STARTED:
    "dual:session-recovery-started",

  SESSION_RECOVERY_COMPLETED:
    "dual:session-recovery-completed",

  SESSION_RECOVERY_FAILED:
    "dual:session-recovery-failed",

  // Cross-tab coordination

  SESSION_STATE_CONFLICT:
    "dual:session-state-conflict",

  SESSION_EXTERNAL_STATE_CHANGED:
    "dual:session-external-state-changed",

  // System lifecycle
  //
  // Reserved for Foundation 01.8.

  LIFECYCLE_STATE_CHANGED:
    "dual:lifecycle-state-changed",

  LIFECYCLE_TRANSITION_STARTED:
    "dual:lifecycle-transition-started",

  LIFECYCLE_TRANSITION_COMPLETED:
    "dual:lifecycle-transition-completed",

  LIFECYCLE_TRANSITION_FAILED:
    "dual:lifecycle-transition-failed",

  SESSION_ENTRY_OPENED:
    "dual:session-entry-opened",

  SESSION_ENTRY_CLOSED:
    "dual:session-entry-closed",

  SESSION_EXIT_REQUESTED:
    "dual:session-exit-requested",

  SESSION_EXIT_CANCELLED:
    "dual:session-exit-cancelled",

  SESSION_SCREEN_APPEARANCE_CHANGED:
    "dual:session-screen-appearance-changed",

  // Session connectivity

  CONNECTION_MODE_CHANGED:
    "dual:connection-mode-changed",

  NETWORK_AVAILABILITY_CHANGED:
    "dual:network-availability-changed",

  // Optional lifecycle integrations

  LIFECYCLE_PARTICIPANT_REGISTERED:
    "dual:lifecycle-participant-registered",

  LIFECYCLE_PARTICIPANT_COMPLETED:
    "dual:lifecycle-participant-completed",

  LIFECYCLE_PARTICIPANT_FAILED:
    "dual:lifecycle-participant-failed",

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

  NOTE_SOURCES_CHANGED: "dual:note-sources-changed",
  NOTE_PINNED: "dual:note-pinned",
  NOTE_POSTPONED: "dual:note-postponed",
  NOTE_HIDDEN: "dual:note-hidden",

  // Tasks and obligations

  TASKS_CHANGED: "dual:tasks-changed",
  OBLIGATIONS_CHANGED: "dual:obligations-changed",
  OBLIGATION_UPDATED: "dual:obligation-updated",
  OBLIGATION_COMPLETED: "dual:obligation-completed",

  // Compass

  COMPASS_CHANGED: "dual:compass-changed",
  PLAN_CHANGED: "dual:plan-changed",
  PLAN_RECALCULATED: "dual:plan-recalculated",
  DAILY_FOCUS_CHANGED: "dual:daily-focus-changed",
  CAPACITY_CHANGED: "dual:capacity-changed",
  ATTENTION_CHANGED: "dual:attention-changed",
  SCENARIO_CHANGED: "dual:scenario-changed",

  // Timers

  TIMER_STARTED: "dual:timer-started",
  TIMER_PAUSED: "dual:timer-paused",
  TIMER_RESUMED: "dual:timer-resumed",
  TIMER_FINISHED: "dual:timer-finished",
  TIMER_CANCELLED: "dual:timer-cancelled",
  TIMER_CORRECTED: "dual:timer-corrected",
  TIMER_STATE_CHANGED: "dual:timer-state-changed",

  WORKING_SESSIONS_CHANGED: "dual:working-sessions-changed",

  // History and adaptation

  HISTORY_CHANGED: "dual:history-changed",
  HISTORY_PERMISSIONS_CHANGED: "dual:history-permissions-changed",
  STATISTICS_CHANGED: "dual:statistics-changed",

  PERSONAL_RULES_CHANGED: "dual:personal-rules-changed",
  LIFE_PERIOD_CHANGED: "dual:life-period-changed",
  ADAPTATION_CHANGED: "dual:adaptation-changed",
  FEEDBACK_RECORDED: "dual:feedback-recorded",

  // Quick Capture

  QUICK_CAPTURE_OPENED: "dual:quick-capture-opened",
  QUICK_CAPTURE_PROCESSED: "dual:quick-capture-processed",
  QUICK_CAPTURE_SAVED: "dual:quick-capture-saved",
  QUICK_CAPTURE_FAILED: "dual:quick-capture-failed",

  // Media and hosting

  MEDIA_CHANGED: "dual:media-changed",
  MEDIA_OPTIMIZED: "dual:media-optimized",
  MEDIA_UPLOAD_STARTED: "dual:media-upload-started",
  MEDIA_UPLOAD_COMPLETED: "dual:media-upload-completed",
  MEDIA_UPLOAD_FAILED: "dual:media-upload-failed",

  HOSTING_CHANGED: "dual:hosting-changed",
  UPLOAD_QUEUE_CHANGED: "dual:upload-queue-changed",
  PUBLIC_URL_CHANGED: "dual:public-url-changed",

  HOSTING_BINARY_CHANGED:
    "dual:hosting-binary-changed",

  HOSTING_PUBLICATION_CHANGED:
    "dual:hosting-publication-changed",

  // Catalog

  CATALOG_CHANGED: "dual:catalog-changed",
  COLLECTIONS_CHANGED: "dual:collections-changed",
  PRODUCTS_CHANGED: "dual:products-changed",
  PRODUCT_STATUS_CHANGED: "dual:product-status-changed",

  // Orders and deliveries

  ORDERS_CHANGED: "dual:orders-changed",
  ORDER_IMPORTED: "dual:order-imported",
  ORDER_UPDATED: "dual:order-updated",
  ORDER_VERIFIED: "dual:order-verified",
  ORDER_STATUS_CHANGED: "dual:order-status-changed",

  PAYMENTS_CHANGED: "dual:payments-changed",

  DELIVERIES_CHANGED: "dual:deliveries-changed",
  DELIVERY_PREPARED: "dual:delivery-prepared",
  DELIVERY_CONFIRMED: "dual:delivery-confirmed",

  // Generators

  TEMPLATES_CHANGED: "dual:templates-changed",
  BBCODE_GENERATED: "dual:bbcode-generated",
  BBCODE_COPIED: "dual:bbcode-copied",

  // Personal applications

  LIFE_LAB_CHANGED: "dual:life-lab-changed",
  UTILITY_LAB_CHANGED: "dual:utility-lab-changed",
  ROUTINES_CHANGED: "dual:routines-changed",

  // Search and interaction

  SEARCH_INDEX_CHANGED: "dual:search-index-changed",
  FAVORITES_CHANGED: "dual:favorites-changed",
  DRAFTS_CHANGED: "dual:drafts-changed",
  SESSION_RESTORED: "dual:session-restored",
  ARCHIVE_CHANGED: "dual:archive-changed",
  TRASH_CHANGED: "dual:trash-changed",

  // Diagnostics

  DIAGNOSTICS_STARTED: "dual:diagnostics-started",
  DIAGNOSTICS_COMPLETED: "dual:diagnostics-completed",
  DIAGNOSTICS_FAILED: "dual:diagnostics-failed",

  EVENT_HANDLER_ERROR: "dual:event-handler-error"

});

// --------------------------------------------------
// Event validation
// --------------------------------------------------

// Preserve support for custom DUAL events.
// Registration in EVENTS is recommended,
// but not mandatory for existing modules.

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

function validateHandler(handler) {

  if (typeof handler !== "function") {

    throw new TypeError(
      "Event handler must be a function."
    );

  }

}

// --------------------------------------------------
// Error isolation
// --------------------------------------------------

// Event handlers must not interrupt
// other independent system modules.
//
// The Event Bus is an in-memory mechanism.
// It does not replace persistent history,
// transactions or synchronization queues.

function reportHandlerError(
  eventName,
  error
) {

  // Prevent recursive diagnostic events.

  if (
    eventName === EVENTS.EVENT_HANDLER_ERROR
  ) {

    console.error(
      "[DUAL] Diagnostic event handler failed."
    );

    return;

  }

  const detail = {

    eventName,

    code: "EVENT_HANDLER_FAILED",

    timestamp: new Date().toISOString()

  };

  // Do not include the original event payload,
  // credentials or potentially private messages.

  try {

    emit(
      EVENTS.EVENT_HANDLER_ERROR,
      detail
    );

  } catch {

    console.error(
      "[DUAL] Event error reporting failed."
    );

  }

  console.error(
    "[DUAL] Event handler failed:",
    eventName
  );

}

function invokeHandler(
  eventName,
  handler,
  event
) {

  try {

    const result = handler(
      event.detail,
      event
    );

    // Handle rejected asynchronous listeners.

    if (
      result &&
      typeof result.then === "function"
    ) {

      Promise.resolve(result).catch(
        error => {

          reportHandlerError(
            eventName,
            error
          );

        }
      );

    }

  } catch (error) {

    reportHandlerError(
      eventName,
      error
    );

  }

}

// --------------------------------------------------
// Emit event
// --------------------------------------------------

export function emit(
  eventName,
  detail = {}
) {

  validateEventName(eventName);

  const event = new CustomEvent(
    eventName,
    {
      detail
    }
  );

  window.dispatchEvent(event);

  return event;

}

// --------------------------------------------------
// Internal subscription
// --------------------------------------------------

function subscribe(
  eventName,
  handler,
  {
    signal,
    once: single = false
  } = {}
) {

  validateEventName(eventName);

  validateHandler(handler);

  const listener = event => {

    invokeHandler(
      eventName,
      handler,
      event
    );

  };

  window.addEventListener(

    eventName,

    listener,

    {
      once: single,
      signal
    }

  );

  let disposed = false;

  return () => {

    if (disposed) {

      return;

    }

    disposed = true;

    window.removeEventListener(
      eventName,
      listener
    );

  };

}

// --------------------------------------------------
// Subscribe to event
// --------------------------------------------------

export function on(
  eventName,
  handler,
  { signal } = {}
) {

  return subscribe(

    eventName,

    handler,

    {
      signal,
      once: false
    }

  );

}

// --------------------------------------------------
// Subscribe once
// --------------------------------------------------

export function once(
  eventName,
  handler,
  { signal } = {}
) {

  return subscribe(

    eventName,

    handler,

    {
      signal,
      once: true
    }

  );

}

// --------------------------------------------------
// Event scope
// --------------------------------------------------

export function createEventScope() {

  const controller =
    new AbortController();

  return {

    on(eventName, handler) {

      return on(

        eventName,

        handler,

        {
          signal: controller.signal
        }

      );

    },

    once(eventName, handler) {

      return once(

        eventName,

        handler,

        {
          signal: controller.signal
        }

      );

    },

    dispose() {

      if (!controller.signal.aborted) {

        controller.abort();

      }

    },

    get disposed() {

      return controller.signal.aborted;

    },

    get signal() {

      return controller.signal;

    }

  };

}

// --------------------------------------------------
// Event registry inspection
// --------------------------------------------------

export function getEventNames() {

  return [
    ...new Set(
      Object.values(EVENTS)
    )
  ];

}

export function isRegisteredEvent(
  eventName
) {

  return Object.values(EVENTS)
    .includes(eventName);

}

// --------------------------------------------------
// Public interface
// --------------------------------------------------

export const eventBus = Object.freeze({

  // Existing API

  emit,

  on,

  once,

  createScope: createEventScope,

  // Registry inspection

  getEventNames,

  isRegisteredEvent

});

export default eventBus;
