
// ==================================================
// DUAL. — Notification Center
// ==================================================

import {
  getActiveProfileId,
  isValidProfile
} from "./profiles.js";

import {
  storage
} from "./storage.js";

import {
  EVENTS,
  emit
} from "./events.js";

// --------------------------------------------------
// Configuration
// --------------------------------------------------

const STORAGE_KEY = "notifications/items";
const SETTINGS_KEY = "notifications/settings";

const STORAGE_OPTIONS = {
  provider: "local",
  scope: "system"
};

const MAX_NOTIFICATIONS = 500;

export const NOTIFICATION_TYPE = Object.freeze({

  INFO: "info",
  SUCCESS: "success",
  WARNING: "warning",
  ERROR: "error",
  REMINDER: "reminder"

});

export const NOTIFICATION_PRIORITY = Object.freeze({

  LOW: "low",
  NORMAL: "normal",
  HIGH: "high"

});

const DEFAULT_SETTINGS = Object.freeze({

  enabled: true,
  sound: true,
  desktop: false,
  doNotDisturb: false,
  showOtherProfiles: true

});

// --------------------------------------------------
// State
// --------------------------------------------------

let notifications = [];

let settings = {
  ...DEFAULT_SETTINGS
};

let initialized = false;
let initializationPromise = null;

let operationQueue = Promise.resolve();

// --------------------------------------------------
// Helpers
// --------------------------------------------------

function createId() {

  return crypto.randomUUID();

}

function snapshot(notification) {

  return notification
    ? structuredClone(notification)
    : null;

}

function validateProfile(profileId) {

  if (
    profileId !== "shared" &&
    profileId !== "system" &&
    !isValidProfile(profileId)
  ) {

    throw new Error(
      `Invalid notification profile: ${profileId}`
    );

  }

  return profileId;

}

function normalizeSettings(value) {

  const result = {
    ...DEFAULT_SETTINGS
  };

  for (const key of Object.keys(DEFAULT_SETTINGS)) {

    if (typeof value?.[key] === "boolean") {

      result[key] = value[key];

    }

  }

  return result;

}

// --------------------------------------------------
// Initialization
// --------------------------------------------------

export async function initializeNotifications() {

  if (initialized) {

    return getNotifications({
      scope: "all"
    });

  }

  if (!initializationPromise) {

    initializationPromise = (async () => {

      const saved = await storage.read(
        STORAGE_KEY,
        {
          ...STORAGE_OPTIONS,
          fallback: []
        }
      );

      const savedSettings = await storage.read(
        SETTINGS_KEY,
        {
          ...STORAGE_OPTIONS,
          fallback: DEFAULT_SETTINGS
        }
      );

      if (!Array.isArray(saved)) {

        throw new Error(
          "Invalid notification storage."
        );

      }

      notifications = saved;

      settings = normalizeSettings(
        savedSettings
      );

      initialized = true;

      return getNotifications({
        scope: "all"
      });

    })().finally(() => {

      initializationPromise = null;

    });

  }

  return initializationPromise;

}

// --------------------------------------------------
// Serialized operations
// --------------------------------------------------

function enqueue(operation) {

  const result = operationQueue.then(
    async () => {

      await initializeNotifications();

      return operation();

    }
  );

  operationQueue = result.catch(() => {});

  return result;

}

// --------------------------------------------------
// Save notification state
// --------------------------------------------------

async function saveNotifications(next) {

  await storage.write(
    STORAGE_KEY,
    next,
    STORAGE_OPTIONS
  );

  notifications = next;

  emit("dual:notifications-changed", {

    total: notifications.length,

    unread: getUnreadCount({
      scope: "all"
    })

  });

}

// --------------------------------------------------
// Create notification
// --------------------------------------------------

export function notify({

  title,

  message = "",

  type = NOTIFICATION_TYPE.INFO,

  priority = NOTIFICATION_PRIORITY.NORMAL,

  profileId = getActiveProfileId(),

  source = "system",

  action = null,

  dedupeKey = null

} = {}) {

  validateProfile(profileId);

  if (
    typeof title !== "string" ||
    !title.trim()
  ) {

    throw new Error(
      "Notification title is required."
    );

  }

  if (
    !Object.values(NOTIFICATION_TYPE)
      .includes(type)
  ) {

    throw new Error(
      `Invalid notification type: ${type}`
    );

  }

  if (
    !Object.values(NOTIFICATION_PRIORITY)
      .includes(priority)
  ) {

    throw new Error(
      `Invalid notification priority: ${priority}`
    );

  }

  // Capture the profile before asynchronous work.

  return enqueue(async () => {

    if (dedupeKey !== null) {

      const existing = notifications.find(
        item =>

          item.dedupeKey === dedupeKey &&

          item.profileId === profileId &&

          item.source === source &&

          !item.readAt

      );

      if (existing) {

        return snapshot(existing);

      }

    }

    const notification = {

      id: createId(),

      title: title.trim(),

      message: String(message),

      type,

      priority,

      profileId,

      source: String(source),

      action: action
        ? JSON.parse(JSON.stringify(action))
        : null,

      dedupeKey,

      createdAt: new Date().toISOString(),

      readAt: null

    };

    const next = [

      notification,

      ...notifications

    ];

    // Prefer removing old read notifications.

    while (next.length > MAX_NOTIFICATIONS) {

      const readIndex = next.findLastIndex(
        item => Boolean(item.readAt)
      );

      next.splice(

        readIndex >= 0
          ? readIndex
          : next.length - 1,

        1

      );

    }

    await saveNotifications(next);

    emit(EVENTS.NOTIFICATION_ADDED, {

      notification: snapshot(notification),

      presentation: {

        enabled: settings.enabled,

        toast:
          settings.enabled &&
          !settings.doNotDisturb &&
          (
            settings.showOtherProfiles ||
            profileId === getActiveProfileId() ||
            profileId === "shared" ||
            profileId === "system"
          ),

        sound:
        settings.enabled &&
        settings.sound &&
        !settings.doNotDisturb &&
          (
            settings.showOtherProfiles ||
            profileId === getActiveProfileId() ||
            profileId === "shared" ||
            profileId === "system"
          )

      }

    });

    return snapshot(notification);

  });

}

// --------------------------------------------------
// Filter notifications
// --------------------------------------------------

function matchesScope(
  notification,
  scope
) {

  if (scope === "all") {

    return true;

  }

  if (scope === "profile") {

    return (

      notification.profileId ===
        getActiveProfileId() ||

      notification.profileId === "shared" ||

      notification.profileId === "system"

    );

  }

  return notification.profileId === scope;

}

export function getNotifications({

  scope = "profile",

  unreadOnly = false,

  type = null,

  source = null,

  limit = null

} = {}) {

  let result = notifications.filter(item => {

    if (!matchesScope(item, scope)) {

      return false;

    }

    if (unreadOnly && item.readAt) {

      return false;

    }

    if (type && item.type !== type) {

      return false;

    }

    if (source && item.source !== source) {

      return false;

    }

    return true;

  });

  if (
    Number.isInteger(limit) &&
    limit >= 0
  ) {

    result = result.slice(0, limit);

  }

  return result.map(snapshot);

}

export function getNotification(id) {

  return snapshot(

    notifications.find(
      item => item.id === id
    )

  );

}

export function getUnreadCount(options = {}) {

  return getNotifications({

    ...options,

    unreadOnly: true,

    limit: null

  }).length;

}

// --------------------------------------------------
// Mark notification as read
// --------------------------------------------------

export function markAsRead(id) {

  return enqueue(async () => {

    const current = notifications.find(
      item => item.id === id
    );

    if (!current || current.readAt) {

      return snapshot(current);

    }

    const updated = {

      ...current,

      readAt: new Date().toISOString()

    };

    const next = notifications.map(
      item => item.id === id
        ? updated
        : item
    );

    await saveNotifications(next);

    emit(EVENTS.NOTIFICATION_READ, {

      notificationId: id,

      notification: snapshot(updated)

    });

    return snapshot(updated);

  });

}

// --------------------------------------------------
// Mark notification as unread
// --------------------------------------------------

export function markAsUnread(id) {

  return enqueue(async () => {

    const current = notifications.find(
      item => item.id === id
    );

    if (!current) {

      return null;

    }

    const updated = {

      ...current,

      readAt: null

    };

    const next = notifications.map(
      item => item.id === id
        ? updated
        : item
    );

    await saveNotifications(next);

    return snapshot(updated);

  });

}

// --------------------------------------------------
// Mark all as read
// --------------------------------------------------

export function markAllAsRead({

  scope = "profile"

} = {}) {

  const resolvedScope = scope === "profile"
    ? getActiveProfileId()
    : scope;

  const includeShared = scope === "profile";

  return enqueue(async () => {

    const now = new Date().toISOString();

    let count = 0;

    const next = notifications.map(item => {

      const matches =

        matchesScope(item, resolvedScope) ||

        (
          includeShared &&
          ["shared", "system"]
            .includes(item.profileId)
        );

      if (matches && !item.readAt) {

        count++;

        return {

          ...item,

          readAt: now

        };

      }

      return item;

    });

    if (count > 0) {

      await saveNotifications(next);

    }

    return count;

  });

}

// --------------------------------------------------
// Delete notification
// --------------------------------------------------

export function removeNotification(
  id,
  { confirmed = false } = {}
) {

  return enqueue(async () => {

    if (!confirmed) {

      throw new Error(
        "Notification deletion requires confirmation."
      );

    }

    const next = notifications.filter(
      item => item.id !== id
    );

    if (next.length === notifications.length) {

      return false;

    }

    await saveNotifications(next);

    return true;

  });

}

// --------------------------------------------------
// Clear read notifications
// --------------------------------------------------

export function clearReadNotifications({

  scope = "profile",

  confirmed = false

} = {}) {

  const resolvedScope = scope === "profile"
    ? getActiveProfileId()
    : scope;

  const includeShared = scope === "profile";

  return enqueue(async () => {

    if (!confirmed) {

      throw new Error(
        "Clearing notifications requires confirmation."
      );

    }

    const next = notifications.filter(item => {

      const matches =

        matchesScope(item, resolvedScope) ||

        (
          includeShared &&
          ["shared", "system"]
            .includes(item.profileId)
        );

      return !(matches && item.readAt);

    });

    const count =
      notifications.length - next.length;

    if (count > 0) {

      await saveNotifications(next);

    }

    return count;

  });

}

// --------------------------------------------------
// Notification settings
// --------------------------------------------------

export function getNotificationSettings() {

  return {
    ...settings
  };

}

export function updateNotificationSettings(
  changes = {}
) {

  return enqueue(async () => {

    const next = normalizeSettings({

      ...settings,

      ...changes

    });

    await storage.write(

      SETTINGS_KEY,

      next,

      STORAGE_OPTIONS

    );

    settings = next;

    emit(EVENTS.SETTINGS_CHANGED, {

      section: "notifications",

      settings: {
        ...settings
      }

    });

    return getNotificationSettings();

  });

}

// --------------------------------------------------
// Convenience methods
// --------------------------------------------------

export function info(title, message, options = {}) {

  return notify({

    ...options,

    title,

    message,

    type: NOTIFICATION_TYPE.INFO

  });

}

export function success(title, message, options = {}) {

  return notify({

    ...options,

    title,

    message,

    type: NOTIFICATION_TYPE.SUCCESS

  });

}

export function warning(title, message, options = {}) {

  return notify({

    ...options,

    title,

    message,

    type: NOTIFICATION_TYPE.WARNING

  });

}

export function error(title, message, options = {}) {

  return notify({

    ...options,

    title,

    message,

    type: NOTIFICATION_TYPE.ERROR

  });

}

export function reminder(title, message, options = {}) {

  return notify({

    ...options,

    title,

    message,

    type: NOTIFICATION_TYPE.REMINDER

  });

}

// --------------------------------------------------
// Public interface
// --------------------------------------------------

export const notificationCenter = Object.freeze({

  initialize: initializeNotifications,

  notify,

  info,

  success,

  warning,

  error,

  reminder,

  getNotification,

  getNotifications,

  getUnreadCount,

  markAsRead,

  markAsUnread,

  markAllAsRead,

  remove: removeNotification,

  clearRead: clearReadNotifications,

  getSettings: getNotificationSettings,

  updateSettings: updateNotificationSettings

});

export default notificationCenter;
