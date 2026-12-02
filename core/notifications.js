
// ==================================================
// DUAL. — Notification Center
// ==================================================

import {
  getActiveProfileId,
  hasProfile,
  isValidProfile
} from "./profiles.js";

import { storage } from "./storage.js";

import { EVENTS, emit } from "./events.js";

// --------------------------------------------------
// Configuration
// --------------------------------------------------

const STORAGE_KEY = "notifications/items";

const SETTINGS_KEY = "notifications/settings";

const STORAGE_OPTIONS = Object.freeze({
  provider: "local",
  scope: "system"
});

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
  HIGH: "high",
  CRITICAL: "critical"
});

const DEFAULT_SETTINGS = Object.freeze({
  enabled: true,
  sound: true,
  desktop: false,
  doNotDisturb: false,
  showOtherProfiles: true,
  criticalAcrossProfiles: false
});

const NOTIFICATION_EVENTS = Object.freeze({

  CHANGED:
    EVENTS.NOTIFICATIONS_CHANGED ||
    "dual:notifications-changed",

  REMOVED:
    EVENTS.NOTIFICATION_REMOVED ||
    "dual:notification-removed",

  UNREAD:
    EVENTS.NOTIFICATION_UNREAD ||
    "dual:notification-unread",

  COUNT_CHANGED:
    EVENTS.NOTIFICATION_COUNT_CHANGED ||
    "dual:notification-count-changed",

  SETTINGS_CHANGED:
    EVENTS.NOTIFICATION_SETTINGS_CHANGED ||
    "dual:notification-settings-changed"

});

// --------------------------------------------------
// State
// --------------------------------------------------

let notifications = [];

let settings = {
  ...DEFAULT_SETTINGS
};

let itemsRevision = 0;

let settingsRevision = 0;

let initialized = false;

let initializationPromise = null;

let operationQueue = Promise.resolve();

// --------------------------------------------------
// Errors
// --------------------------------------------------

export class NotificationError extends Error {

  constructor(
    message,
    code = "NOTIFICATION_ERROR"
  ) {

    super(message);

    this.name = "NotificationError";
    this.code = code;

  }

}

// --------------------------------------------------
// Helpers
// --------------------------------------------------

function clone(value) {

  return structuredClone(value);

}

function createId() {

  return crypto.randomUUID();

}

function snapshot(notification) {

  return notification
    ? clone(notification)
    : null;

}

function validateProfile(
  profileId,
  { operational = false } = {}
) {

  if (
    profileId === "shared" ||
    profileId === "system"
  ) {

    return profileId;

  }

  const valid = operational

    ? isValidProfile(profileId)

    : hasProfile(profileId);

  if (!valid) {

    throw new NotificationError(

      `Invalid notification profile: ${profileId}`,

      "INVALID_PROFILE"

    );

  }

  return profileId;

}

function validateScope(scope) {

  if (
    scope === "all" ||
    scope === "profile"
  ) {

    return scope;

  }

  return validateProfile(scope);

}

function validateId(id) {

  if (
    typeof id !== "string" ||
    !id.trim()
  ) {

    throw new NotificationError(

      "Invalid notification ID.",

      "INVALID_ID"

    );

  }

  return id;

}

function normalizeIds(ids) {

  if (!Array.isArray(ids)) {

    throw new NotificationError(

      "Notification IDs must be an array.",

      "INVALID_IDS"

    );

  }

  return [...new Set(
    ids.map(validateId)
  )];

}

function normalizeTimestamp(
  value,
  { nullable = false } = {}
) {

  if (
    nullable &&
    value == null
  ) {

    return null;

  }

  if (
    typeof value !== "string" ||
    !Number.isFinite(Date.parse(value))
  ) {

    throw new NotificationError(

      "Invalid notification timestamp.",

      "INVALID_TIMESTAMP"

    );

  }

  return new Date(value).toISOString();

}

function normalizeAction(value) {

  if (value == null) {

    return null;

  }

  if (
    typeof value !== "object" ||
    Array.isArray(value)
  ) {

    throw new NotificationError(

      "Invalid notification action.",

      "INVALID_ACTION"

    );

  }

  try {

    return JSON.parse(
      JSON.stringify(value)
    );

  } catch {

    throw new NotificationError(

      "Notification action must be serializable.",

      "INVALID_ACTION"

    );

  }

}

// --------------------------------------------------
// Settings normalization
// --------------------------------------------------

function normalizeSettings(value) {

  if (
    value != null &&
    (
      typeof value !== "object" ||
      Array.isArray(value)
    )
  ) {

    throw new NotificationError(

      "Invalid notification settings.",

      "INVALID_SETTINGS"

    );

  }

  const result = {

    ...clone(value ?? {}),

    ...DEFAULT_SETTINGS

  };

  for (
    const key of
    Object.keys(DEFAULT_SETTINGS)
  ) {

    if (typeof value?.[key] === "boolean") {

      result[key] = value[key];

    }

  }

  return result;

}

// --------------------------------------------------
// Notification normalization
// --------------------------------------------------

function normalizeNotification(value) {

  if (
    !value ||
    typeof value !== "object" ||
    Array.isArray(value)
  ) {

    throw new NotificationError(

      "Invalid notification record.",

      "INVALID_NOTIFICATION"

    );

  }

  const id = validateId(value.id);

  const profileId = validateProfile(
    value.profileId
  );

  if (
    typeof value.title !== "string" ||
    !value.title.trim()
  ) {

    throw new NotificationError(

      "Notification title is required.",

      "INVALID_TITLE"

    );

  }

  if (
    !Object.values(NOTIFICATION_TYPE)
      .includes(value.type)
  ) {

    throw new NotificationError(

      `Invalid notification type: ${value.type}`,

      "INVALID_TYPE"

    );

  }

  if (
    !Object.values(NOTIFICATION_PRIORITY)
      .includes(value.priority)
  ) {

    throw new NotificationError(

      `Invalid notification priority: ${value.priority}`,

      "INVALID_PRIORITY"

    );

  }

  return {

    ...clone(value),

    id,

    title: value.title.trim(),

    message: String(value.message ?? ""),

    type: value.type,

    priority: value.priority,

    profileId,

    source: String(value.source ?? "system"),

    action: normalizeAction(value.action),

    dedupeKey: value.dedupeKey ?? null,

    criticalAcrossProfiles:
      value.criticalAcrossProfiles === true,

    createdAt: normalizeTimestamp(
      value.createdAt
    ),

    readAt: normalizeTimestamp(
      value.readAt,
      { nullable: true }
    )

  };

}

function normalizeNotifications(value) {

  if (!Array.isArray(value)) {

    throw new NotificationError(

      "Invalid notification storage.",

      "INVALID_STORAGE"

    );

  }

  const result = value.map(
    normalizeNotification
  );

  const ids = new Set();

  for (const item of result) {

    if (ids.has(item.id)) {

      throw new NotificationError(

        `Duplicate notification: ${item.id}`,

        "DUPLICATE_NOTIFICATION"

      );

    }

    ids.add(item.id);

  }

  return result.sort((a, b) =>

    Date.parse(b.createdAt) -
    Date.parse(a.createdAt)

  );

}

// --------------------------------------------------
// Scope handling
// --------------------------------------------------

function resolveScope(scope = "profile") {

  validateScope(scope);

  if (scope === "profile") {

    return {

      scope: getActiveProfileId(),

      includeShared: true

    };

  }

  return {

    scope,

    includeShared: false

  };

}

function matchesResolvedScope(
  notification,
  resolved
) {

  if (resolved.scope === "all") {

    return true;

  }

  if (
    notification.profileId ===
    resolved.scope
  ) {

    return true;

  }

  return (

    resolved.includeShared &&

    (
      notification.profileId === "shared" ||
      notification.profileId === "system"
    )

  );

}

function matchesScope(
  notification,
  scope
) {

  return matchesResolvedScope(

    notification,

    resolveScope(scope)

  );

}

// --------------------------------------------------
// Storage loading
// --------------------------------------------------

async function loadState() {

  const [
    itemsRecord,
    settingsRecord
  ] = await Promise.all([

    storage.readRecord(
      STORAGE_KEY,
      STORAGE_OPTIONS
    ),

    storage.readRecord(
      SETTINGS_KEY,
      STORAGE_OPTIONS
    )

  ]);

  // Validate both records before changing
  // the current in-memory state.

  const nextNotifications =
    normalizeNotifications(

      itemsRecord?.data ?? []

    );

  const nextSettings =
    normalizeSettings(

      settingsRecord?.data ??
      DEFAULT_SETTINGS

    );

  notifications = nextNotifications;

  settings = nextSettings;

  itemsRevision =
    itemsRecord?.revision ?? 0;

  settingsRevision =
    settingsRecord?.revision ?? 0;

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

      await loadState();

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
// Notification counts
// --------------------------------------------------

export function getNotificationCounts() {

  const byProfile = Object.create(null);

  let unread = 0;

  let criticalUnread = 0;

  for (const item of notifications) {

    if (!Object.hasOwn(
      byProfile,
      item.profileId
    )) {

      byProfile[item.profileId] = {

        total: 0,

        unread: 0,

        criticalUnread: 0

      };

    }

    const count = byProfile[item.profileId];

    count.total++;

    if (!item.readAt) {

      unread++;

      count.unread++;

      if (
        item.priority ===
        NOTIFICATION_PRIORITY.CRITICAL
      ) {

        criticalUnread++;

        count.criticalUnread++;

      }

    }

  }

  return {

    total: notifications.length,

    unread,

    criticalUnread,

    byProfile

  };

}

// --------------------------------------------------
// Change events
// --------------------------------------------------

function emitNotificationsChanged(
  reason = "updated",
  affectedIds = []
) {

  const counts = getNotificationCounts();

  emit(NOTIFICATION_EVENTS.CHANGED, {

    total: counts.total,

    unread: counts.unread,

    reason,

    affectedIds: [...affectedIds],

    revision: itemsRevision

  });

  emit(NOTIFICATION_EVENTS.COUNT_CHANGED, {

    ...counts,

    revision: itemsRevision

  });

}

// --------------------------------------------------
// Save notification state
// --------------------------------------------------

async function saveNotifications(
  next,
  {
    reason = "updated",
    affectedIds = []
  } = {}
) {

  const normalized =
    normalizeNotifications(next);

  const saved = await storage.write(

    STORAGE_KEY,

    normalized,

    {

      ...STORAGE_OPTIONS,

      expectedRevision: itemsRevision

    }

  );

  notifications = normalized;

  itemsRevision = saved.revision;

  emitNotificationsChanged(

    reason,

    affectedIds

  );

}

// --------------------------------------------------
// Retention policy
// --------------------------------------------------

// The limit is a soft limit.
//
// Only previously read, non-critical
// notifications may be automatically removed.
//
// Unread notifications are never discarded
// merely to satisfy the limit.

function applyRetentionPolicy(items) {

  const next = [...items];

  const removed = [];

  while (next.length > MAX_NOTIFICATIONS) {

    const readIndex = next.findLastIndex(

      item =>

        Boolean(item.readAt) &&

        item.priority !==
          NOTIFICATION_PRIORITY.CRITICAL

    );

    if (readIndex < 0) {

      break;

    }

    const [item] = next.splice(

      readIndex,

      1

    );

    removed.push(item.id);

  }

  return {

    notifications: next,

    removed

  };

}

// --------------------------------------------------
// Presentation policy
// --------------------------------------------------

export function getNotificationPresentation(
  notification,
  profileId = getActiveProfileId()
) {

  const belongsToProfile =

    notification.profileId === profileId ||

    notification.profileId === "shared" ||

    notification.profileId === "system";

  const crossProfileCritical =

    settings.criticalAcrossProfiles === true &&

    notification.criticalAcrossProfiles === true &&

    notification.priority ===
      NOTIFICATION_PRIORITY.CRITICAL &&

    (
      notification.profileId === "shared" ||

      notification.profileId === "system" ||

      isValidProfile(notification.profileId)
    );

  const allowedProfile =

    belongsToProfile ||

    settings.showOtherProfiles ||

    crossProfileCritical;

  const allowed =

    settings.enabled &&

    !settings.doNotDisturb &&

    allowedProfile;

  return {

    enabled: settings.enabled,

    toast: allowed,

    sound:

      allowed && settings.sound,

    crossProfileCritical:

      crossProfileCritical &&
      !belongsToProfile

  };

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

  dedupeKey = null,

  criticalAcrossProfiles = false

} = {}) {

  validateProfile(

    profileId,

    { operational: true }

  );

  const notification = normalizeNotification({

    id: createId(),

    title,

    message,

    type,

    priority,

    profileId,

    source,

    action,

    dedupeKey,

    criticalAcrossProfiles,

    createdAt: new Date().toISOString(),

    readAt: null

  });

  // Capture all input before asynchronous work.

  return enqueue(async () => {

    validateProfile(

      profileId,

      { operational: true }

    );

    if (notification.dedupeKey !== null) {

      const existing = notifications.find(

        item =>

          item.dedupeKey ===
            notification.dedupeKey &&

          item.profileId ===
            notification.profileId &&

          item.source ===
            notification.source &&

          !item.readAt

      );

      if (existing) {

        return snapshot(existing);

      }

    }

    const retention = applyRetentionPolicy([

      notification,

      ...notifications

    ]);

    await saveNotifications(

      retention.notifications,

      {

        reason: "notification-added",

        affectedIds: [

          notification.id,

          ...retention.removed

        ]

      }

    );

    if (retention.removed.length > 0) {

      emit(NOTIFICATION_EVENTS.REMOVED, {

        notificationIds: retention.removed,

        count: retention.removed.length,

        reason: "retention-policy"

      });

    }

    emit(EVENTS.NOTIFICATION_ADDED, {

      notification: snapshot(notification),

      presentation:
        getNotificationPresentation(
          notification
        )

    });

    return snapshot(notification);

  });

}

// --------------------------------------------------
// Filter notifications
// --------------------------------------------------

export function getNotifications({

  scope = "profile",

  unreadOnly = false,

  readOnly = false,

  type = null,

  priority = null,

  source = null,

  ids = null,

  limit = null

} = {}) {

  const resolved = resolveScope(scope);

  const selectedIds = ids === null

    ? null

    : new Set(normalizeIds(ids));

  let result = notifications.filter(item => {

    if (
      !matchesResolvedScope(
        item,
        resolved
      )
    ) {

      return false;

    }

    if (
      unreadOnly &&
      item.readAt
    ) {

      return false;

    }

    if (
      readOnly &&
      !item.readAt
    ) {

      return false;

    }

    if (
      type &&
      item.type !== type
    ) {

      return false;

    }

    if (
      priority &&
      item.priority !== priority
    ) {

      return false;

    }

    if (
      source &&
      item.source !== source
    ) {

      return false;

    }

    if (
      selectedIds &&
      !selectedIds.has(item.id)
    ) {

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
// Critical notifications
// --------------------------------------------------

export function getCriticalNotifications({

  scope = "all",

  unreadOnly = true

} = {}) {

  return getNotifications({

    scope,

    unreadOnly,

    priority:
      NOTIFICATION_PRIORITY.CRITICAL

  });

}

export function getCriticalCrossProfileNotifications(

  profileId = getActiveProfileId()

) {

  validateProfile(profileId);

  if (
    settings.criticalAcrossProfiles !== true
  ) {

    return [];

  }

  return getCriticalNotifications()

    .filter(item =>

      item.criticalAcrossProfiles === true &&

      item.profileId !== profileId &&

      item.profileId !== "shared" &&

      item.profileId !== "system" &&

      isValidProfile(item.profileId)

    );

}

// --------------------------------------------------
// Shared read-state operation
// --------------------------------------------------

async function changeReadState(

  predicate,

  read,

  reason

) {

  const now = new Date().toISOString();

  const changed = [];

  const next = notifications.map(item => {

    if (!predicate(item)) {

      return item;

    }

    if (
      Boolean(item.readAt) === read
    ) {

      return item;

    }

    const updated = {

      ...item,

      readAt: read ? now : null

    };

    changed.push(updated);

    return updated;

  });

  if (changed.length === 0) {

    return [];

  }

  await saveNotifications(

    next,

    {

      reason,

      affectedIds:
        changed.map(item => item.id)

    }

  );

  const event = read

    ? EVENTS.NOTIFICATION_READ

    : NOTIFICATION_EVENTS.UNREAD;

  for (const item of changed) {

    emit(event, {

      notificationId: item.id,

      notification: snapshot(item)

    });

  }

  return changed.map(snapshot);

}

// --------------------------------------------------
// Mark individual notification as read
// --------------------------------------------------

export function markAsRead(id) {

  return enqueue(async () => {

    await changeReadState(

      item => item.id === id,

      true,

      "notification-read"

    );

    return getNotification(id);

  });

}

// --------------------------------------------------
// Mark individual notification as unread
// --------------------------------------------------

export function markAsUnread(id) {

  return enqueue(async () => {

    await changeReadState(

      item => item.id === id,

      false,

      "notification-unread"

    );

    return getNotification(id);

  });

}

// --------------------------------------------------
// Mark selected notifications
// --------------------------------------------------

export function markSelectedAsRead(

  ids,

  { scope = "all" } = {}

) {

  const selected = new Set(
    normalizeIds(ids)
  );

  const resolved = resolveScope(scope);

  return enqueue(async () => {

    const changed = await changeReadState(

      item =>

        selected.has(item.id) &&

        matchesResolvedScope(
          item,
          resolved
        ),

      true,

      "selected-notifications-read"

    );

    return changed.length;

  });

}

export function markSelectedAsUnread(

  ids,

  { scope = "all" } = {}

) {

  const selected = new Set(
    normalizeIds(ids)
  );

  const resolved = resolveScope(scope);

  return enqueue(async () => {

    const changed = await changeReadState(

      item =>

        selected.has(item.id) &&

        matchesResolvedScope(
          item,
          resolved
        ),

      false,

      "selected-notifications-unread"

    );

    return changed.length;

  });

}

// --------------------------------------------------
// Mark all as read
// --------------------------------------------------

export function markAllAsRead({

  scope = "profile"

} = {}) {

  const resolved = resolveScope(scope);

  return enqueue(async () => {

    const changed = await changeReadState(

      item => matchesResolvedScope(
        item,
        resolved
      ),

      true,

      "all-notifications-read"

    );

    return changed.length;

  });

}

// --------------------------------------------------
// Mark all as unread
// --------------------------------------------------

export function markAllAsUnread({

  scope = "profile"

} = {}) {

  const resolved = resolveScope(scope);

  return enqueue(async () => {

    const changed = await changeReadState(

      item => matchesResolvedScope(
        item,
        resolved
      ),

      false,

      "all-notifications-unread"

    );

    return changed.length;

  });

}

// --------------------------------------------------
// Shared removal operation
// --------------------------------------------------

async function removeMatching(

  predicate,

  reason

) {

  const removed = [];

  const next = notifications.filter(item => {

    if (predicate(item)) {

      removed.push(item.id);

      return false;

    }

    return true;

  });

  if (removed.length === 0) {

    return 0;

  }

  await saveNotifications(

    next,

    {

      reason,

      affectedIds: removed

    }

  );

  emit(NOTIFICATION_EVENTS.REMOVED, {

    notificationId:

      removed.length === 1
        ? removed[0]
        : null,

    notificationIds: removed,

    count: removed.length,

    reason

  });

  return removed.length;

}

function requireConfirmation(confirmed) {

  if (confirmed !== true) {

    throw new NotificationError(

      "Notification deletion requires confirmation.",

      "CONFIRMATION_REQUIRED"

    );

  }

}

// --------------------------------------------------
// Delete individual notification
// --------------------------------------------------

export function removeNotification(

  id,

  { confirmed = false } = {}

) {

  return enqueue(async () => {

    requireConfirmation(confirmed);

    const count = await removeMatching(

      item => item.id === id,

      "notification-removed"

    );

    return count > 0;

  });

}

// --------------------------------------------------
// Delete selected notifications
// --------------------------------------------------

export function removeSelectedNotifications(

  ids,

  {

    scope = "all",

    confirmed = false

  } = {}

) {

  const selected = new Set(
    normalizeIds(ids)
  );

  const resolved = resolveScope(scope);

  return enqueue(async () => {

    requireConfirmation(confirmed);

    return removeMatching(

      item =>

        selected.has(item.id) &&

        matchesResolvedScope(
          item,
          resolved
        ),

      "selected-notifications-removed"

    );

  });

}

// --------------------------------------------------
// Clear read notifications
// --------------------------------------------------

export function clearReadNotifications({

  scope = "profile",

  confirmed = false

} = {}) {

  const resolved = resolveScope(scope);

  return enqueue(async () => {

    requireConfirmation(confirmed);

    return removeMatching(

      item =>

        Boolean(item.readAt) &&

        matchesResolvedScope(
          item,
          resolved
        ),

      "read-notifications-cleared"

    );

  });

}

// --------------------------------------------------
// Clear all notifications in selected scope
// --------------------------------------------------

export function clearAllNotifications({

  scope = "profile",

  confirmed = false

} = {}) {

  const resolved = resolveScope(scope);

  return enqueue(async () => {

    requireConfirmation(confirmed);

    return removeMatching(

      item => matchesResolvedScope(
        item,
        resolved
      ),

      "all-notifications-cleared"

    );

  });

}

// --------------------------------------------------
// Notification settings
// --------------------------------------------------

export function getNotificationSettings() {

  return clone(settings);

}

function emitSettingsChanged(reason) {

  const detail = {

    section: "notifications",

    settings: getNotificationSettings(),

    revision: settingsRevision,

    reason

  };

  emit(EVENTS.SETTINGS_CHANGED, detail);

  if (
    NOTIFICATION_EVENTS.SETTINGS_CHANGED !==
    EVENTS.SETTINGS_CHANGED
  ) {

    emit(

      NOTIFICATION_EVENTS.SETTINGS_CHANGED,

      detail

    );

  }

}

export function updateNotificationSettings(

  changes = {}

) {

  const requestedChanges = clone(changes);

  return enqueue(async () => {

    const next = normalizeSettings({

      ...settings,

      ...requestedChanges

    });

    const saved = await storage.write(

      SETTINGS_KEY,

      next,

      {

        ...STORAGE_OPTIONS,

        expectedRevision: settingsRevision

      }

    );

    settings = next;

    settingsRevision = saved.revision;

    emitSettingsChanged("settings-updated");

    return getNotificationSettings();

  });

}

// --------------------------------------------------
// Reload validated local state
// --------------------------------------------------

export function reloadNotifications() {

  return enqueue(async () => {

    await loadState();

    emitNotificationsChanged(
      "notifications-reloaded"
    );

    emitSettingsChanged(
      "settings-reloaded"
    );

    // Reloading never replays old toasts
    // or notification sounds.

    return getNotifications({

      scope: "all"

    });

  });

}

// --------------------------------------------------
// Convenience methods
// --------------------------------------------------

export function info(
  title,
  message,
  options = {}
) {

  return notify({

    ...options,

    title,

    message,

    type: NOTIFICATION_TYPE.INFO

  });

}

export function success(
  title,
  message,
  options = {}
) {

  return notify({

    ...options,

    title,

    message,

    type: NOTIFICATION_TYPE.SUCCESS

  });

}

export function warning(
  title,
  message,
  options = {}
) {

  return notify({

    ...options,

    title,

    message,

    type: NOTIFICATION_TYPE.WARNING

  });

}

export function error(
  title,
  message,
  options = {}
) {

  return notify({

    ...options,

    title,

    message,

    type: NOTIFICATION_TYPE.ERROR

  });

}

export function reminder(
  title,
  message,
  options = {}
) {

  return notify({

    ...options,

    title,

    message,

    type: NOTIFICATION_TYPE.REMINDER

  });

}

export function critical(
  title,
  message,
  options = {}
) {

  return notify({

    type: NOTIFICATION_TYPE.WARNING,

    ...options,

    title,

    message,

    priority:
      NOTIFICATION_PRIORITY.CRITICAL

  });

}

// --------------------------------------------------
// Diagnostics
// --------------------------------------------------

export function getNotificationDiagnostics() {

  const counts = getNotificationCounts();

  return {

    initialized,

    itemsRevision,

    settingsRevision,

    counts,

    retention: {

      softLimit: MAX_NOTIFICATIONS,

      exceeded:

        notifications.length >
        MAX_NOTIFICATIONS,

      unreadProtected: true,

      criticalProtected: true

    },

    settings: getNotificationSettings(),

    criticalCrossProfileCount:

      getCriticalCrossProfileNotifications()
        .length,

    uniqueIds:

      new Set(

        notifications.map(item => item.id)

      ).size === notifications.length

  };

}

// --------------------------------------------------
// Public interface
// --------------------------------------------------

export const notificationCenter = Object.freeze({

  // Existing API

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

  updateSettings: updateNotificationSettings,

  // Bulk operations

  markSelectedAsRead,

  markSelectedAsUnread,

  markAllAsUnread,

  removeSelected: removeSelectedNotifications,

  clearAll: clearAllNotifications,

  // Critical notifications

  critical,

  getCriticalNotifications,

  getCriticalCrossProfileNotifications,

  getPresentation: getNotificationPresentation,

  // Counts

  getCounts: getNotificationCounts,

  // Storage integration

  reload: reloadNotifications,

  // Diagnostics

  getDiagnostics: getNotificationDiagnostics

});

export default notificationCenter;
