
// ==================================================
// DUAL. — Desktop Management System
// ==================================================

import {
  getActiveProfileId,
  isValidProfile,
  getProfileIds
} from "./profiles.js";

import {
  getApp,
  getDesktopApps,
  getDockApps,
  canOpenApp
} from "./registry.js";

import { storage } from "./storage.js";

import {
  EVENTS,
  emit,
  on
} from "./events.js";

// --------------------------------------------------
// Configuration
// --------------------------------------------------

const STORAGE_KEY = "desktop/configuration";
const SCHEMA_VERSION = 1;

export const DESKTOP_CONFIG = Object.freeze({

  maxGroups: 30,

  maxGroupNameLength: 80,

  maxAppsPerGroup: 60,

  maxDockApps: 30

});

// --------------------------------------------------
// State
// --------------------------------------------------

const configurations = new Map();

const configurationRevisions = new Map();

const drafts = new Map();

const queues = new Map();

let initialized = false;

let initializationPromise = null;

// --------------------------------------------------
// Errors
// --------------------------------------------------

export class DesktopError extends Error {

  constructor(
    message,
    code = "DESKTOP_ERROR"
  ) {

    super(message);

    this.name = "DesktopError";

    this.code = code;

  }

}

// --------------------------------------------------
// Helpers
// --------------------------------------------------

function clone(value) {

  return structuredClone(value);

}

function validateProfile(profileId) {

  if (!isValidProfile(profileId)) {

    throw new DesktopError(
      `Invalid profile: ${profileId}`,
      "INVALID_PROFILE"
    );

  }

  return profileId;

}

function normalizeName(name) {

  if (

    typeof name !== "string" ||

    !name.trim() ||

    name.trim().length >
      DESKTOP_CONFIG.maxGroupNameLength

  ) {

    throw new DesktopError(
      "Invalid desktop group name.",
      "INVALID_GROUP_NAME"
    );

  }

  return name.trim();

}

function validateAppId(appId) {

  if (

    typeof appId !== "string" ||

    !/^[a-z0-9][a-z0-9-]*$/.test(appId)

  ) {

    throw new DesktopError(
      "Invalid application ID.",
      "INVALID_APP_ID"
    );

  }

  return appId;

}

function validateAvailableApp(
  appId,
  profileId
) {

  validateAppId(appId);

  if (

    !getApp(appId) ||

    !canOpenApp(appId, profileId)

  ) {

    throw new DesktopError(
      `Application unavailable: ${appId}`,
      "APP_UNAVAILABLE"
    );

  }

  return appId;

}

function isPermanentSystemApp(appId) {

  return [

    "settings",

    "launcher",

    "command-center",

    "app-library",

    "quick-search"

  ].includes(appId);

}

function validatePinnableApp(
  appId,
  profileId
) {

  validateAvailableApp(
    appId,
    profileId
  );

  if (isPermanentSystemApp(appId)) {

    throw new DesktopError(
      "Permanent system controls cannot be pinned.",
      "SYSTEM_APP"
    );

  }

  return appId;

}

function createGroupId() {

  return `group-${crypto.randomUUID()}`;

}

function validateGroupId(groupId) {

  if (

    typeof groupId !== "string" ||

    !/^[a-zA-Z0-9-]+$/.test(groupId)

  ) {

    throw new DesktopError(
      "Invalid desktop group ID.",
      "INVALID_GROUP_ID"
    );

  }

  return groupId;

}

// --------------------------------------------------
// Default group names
// --------------------------------------------------

const CATEGORY_LABELS = Object.freeze({

  system: "Система",

  business: "Магазины",

  productivity: "Организация",

  utilities: "Инструменты",

  home: "Дом",

  personal: "Личное",

  hogwarts: "Хогвартс",

  media: "Медиа",

  other: "Приложения"

});

// --------------------------------------------------
// Default desktop configuration
// --------------------------------------------------

export function getDefaultDesktop(
  profileId = getActiveProfileId()
) {

  validateProfile(profileId);

  const groups = new Map();

  const desktopApps =
    getDesktopApps(profileId);

  for (const app of desktopApps) {

    if (

      isPermanentSystemApp(app.id) ||

      !canOpenApp(app.id, profileId)

    ) {

      continue;

    }

    const category =
      app.category || "other";

    if (!groups.has(category)) {

      groups.set(category, {

        id: `default-${category}`,

        name:

          CATEGORY_LABELS[category] ||

          CATEGORY_LABELS.other,

        appIds: []

      });

    }

    groups.get(category)
      .appIds.push(app.id);

  }

  const dock = getDockApps(profileId)

    .filter(app =>

      !isPermanentSystemApp(app.id) &&

      canOpenApp(app.id, profileId)

    )

    .map(app => app.id);

  return normalizeConfiguration({

    schemaVersion: SCHEMA_VERSION,

    groups: [...groups.values()],

    dock

  });

}

// --------------------------------------------------
// Configuration validation
// --------------------------------------------------

function normalizeAppList(
  value,
  maxLength
) {

  if (!Array.isArray(value)) {

    throw new DesktopError(
      "Invalid application list.",
      "INVALID_APP_LIST"
    );

  }

  if (value.length > maxLength) {

    throw new DesktopError(
      "Application list is too large.",
      "APP_LIMIT"
    );

  }

  const result = value.map(validateAppId);

  if (new Set(result).size !== result.length) {

    throw new DesktopError(
      "Duplicate applications.",
      "DUPLICATE_APP"
    );

  }

  return result;

}

function normalizeGroup(group) {

  return {

    ...clone(group),

    id: validateGroupId(group?.id),

    name: normalizeName(group?.name),

    appIds: normalizeAppList(

      group?.appIds,

      DESKTOP_CONFIG.maxAppsPerGroup

    )

  };

}

// --------------------------------------------------
// Application identity compatibility
// --------------------------------------------------

// Gallery replaces the reserved Hosting application.
// Hosting Engine identifiers and storage keys are
// intentionally unaffected.

const LEGACY_APPLICATION_IDS = Object.freeze({

  hosting: "gallery"

});


function resolveDesktopAppId(appId) {

  const id = validateAppId(appId);

  return Object.hasOwn(
    LEGACY_APPLICATION_IDS,
    id
  )

    ? LEGACY_APPLICATION_IDS[id]

    : id;

}


function normalizeConfiguration(value) {

  if (

    value?.schemaVersion !== SCHEMA_VERSION ||

    !Array.isArray(value.groups)

  ) {

    throw new DesktopError(
      "Unsupported desktop configuration.",
      "INVALID_CONFIGURATION"
    );

  }

  if (

    value.groups.length >
    DESKTOP_CONFIG.maxGroups

  ) {

    throw new DesktopError(
      "Too many desktop groups.",
      "GROUP_LIMIT"
    );

  }

  const groups =
    value.groups.map(normalizeGroup);

  const groupIds = new Set();

  const desktopAppIds = new Set();

  const explicitAppIds = new Set(

    groups.flatMap(
      group => group.appIds
    )

  );

  for (const group of groups) {

    if (groupIds.has(group.id)) {

      throw new DesktopError(
        "Duplicate desktop group ID.",
        "DUPLICATE_GROUP"
      );

    }

    groupIds.add(group.id);

    const normalizedAppIds = [];

    for (const originalId of group.appIds) {

      const appId =
        resolveDesktopAppId(originalId);

      // If the new ID is already explicitly present,
      // preserve its existing position.

      if (

        originalId !== appId &&

        explicitAppIds.has(appId)

      ) {

        continue;

      }

      if (isPermanentSystemApp(appId)) {

        throw new DesktopError(
          "Permanent system application in desktop group.",
          "SYSTEM_APP"
        );

      }

      if (desktopAppIds.has(appId)) {

        throw new DesktopError(
          "Application is pinned more than once.",
          "DUPLICATE_APP"
        );

      }

      desktopAppIds.add(appId);

      normalizedAppIds.push(appId);

    }

    group.appIds = normalizedAppIds;

  }

  const originalDock = normalizeAppList(

    value.dock,

    DESKTOP_CONFIG.maxDockApps

  );

  const explicitDockIds =
    new Set(originalDock);

  const dock = originalDock

    .filter(originalId => {

      const appId =
        resolveDesktopAppId(originalId);

      return (

        originalId === appId ||

        !explicitDockIds.has(appId)

      );

    })

    .map(resolveDesktopAppId);

  if (new Set(dock).size !== dock.length) {

    throw new DesktopError(
      "Duplicate applications.",
      "DUPLICATE_APP"
    );

  }

  if (dock.some(isPermanentSystemApp)) {

    throw new DesktopError(
      "Permanent system application in custom Dock.",
      "SYSTEM_APP"
    );

  }

  return {

    ...clone(value),

    schemaVersion: SCHEMA_VERSION,

    groups,

    dock

  };

}

}

// --------------------------------------------------
// Storage
// --------------------------------------------------

async function loadConfiguration(profileId) {

  validateProfile(profileId);

  const record = await storage.readRecord(

    STORAGE_KEY,

    {

      provider: "local",

      scope: profileId

    }

  );

  const configuration =

    record == null

      ? getDefaultDesktop(profileId)

      : normalizeConfiguration(record.data);

  configurations.set(

    profileId,

    configuration

  );

  configurationRevisions.set(

    profileId,

    record?.revision ?? 0

  );

  return clone(configuration);

}

function requireConfiguration(profileId) {

  validateProfile(profileId);

  const configuration =
    configurations.get(profileId);

  if (!configuration) {

    throw new DesktopError(
      "Desktop is not initialized.",
      "NOT_INITIALIZED"
    );

  }

  return configuration;

}

async function saveConfiguration(

  profileId,

  configuration

) {

  const normalized =

    normalizeConfiguration(configuration);

  const expectedRevision =

    configurationRevisions.get(profileId) ?? 0;

  const saved = await storage.write(

    STORAGE_KEY,

    normalized,

    {

      provider: "local",

      scope: profileId,

      schemaVersion: SCHEMA_VERSION,

      expectedRevision

    }

  );

  configurations.set(

    profileId,

    normalized

  );

  configurationRevisions.set(

    profileId,

    saved.revision

  );

  return clone(normalized);

}

// --------------------------------------------------
// Serialized operations
// --------------------------------------------------

function enqueue(profileId, operation) {

  validateProfile(profileId);

  const previous =

    queues.get(profileId) ||

    Promise.resolve();

  const result = previous.then(async () => {

    await initializeDesktop();

    return operation();

  });

  queues.set(

    profileId,

    result.catch(() => {})

  );

  return result;

}

// --------------------------------------------------
// Initialization
// --------------------------------------------------

export async function initializeDesktop() {

  if (initialized) {

    return getDesktop();

  }

  if (!initializationPromise) {

    initializationPromise = (async () => {

      const profileIds = getProfileIds({

        includeHidden: true

      });

      for (const profileId of profileIds) {

        await loadConfiguration(profileId);

      }

      initialized = true;

      return getDesktop();

    })().finally(() => {

      initializationPromise = null;

    });

  }

  return initializationPromise;

}

// --------------------------------------------------
// Configuration lookup
// --------------------------------------------------

export function getDesktop(

  profileId = getActiveProfileId(),

  { draft = true } = {}

) {

  validateProfile(profileId);

  if (
    draft &&
    drafts.has(profileId)
  ) {

    return clone(
      drafts.get(profileId).configuration
    );

  }

  return clone(
    requireConfiguration(profileId)
  );

}

export function getSavedDesktop(
  profileId = getActiveProfileId()
) {

  return getDesktop(
    profileId,
    { draft: false }
  );

}

export function getDesktopGroups(
  profileId = getActiveProfileId()
) {

  return getDesktop(profileId).groups;

}

export function getDockConfiguration(
  profileId = getActiveProfileId()
) {

  return getDesktop(profileId).dock;

}

// --------------------------------------------------
// Resolve application metadata
// --------------------------------------------------

function resolveApplications(
  appIds,
  profileId
) {

  return appIds

    .filter(appId =>

      getApp(appId) &&

      canOpenApp(appId, profileId)

    )

    .map(appId => getApp(appId));

}

export function getResolvedDesktopGroups(
  profileId = getActiveProfileId()
) {

  return getDesktopGroups(profileId)

    .map(group => ({

      ...group,

      apps: resolveApplications(

        group.appIds,

        profileId

      )

    }));

}

export function getResolvedDockApps(
  profileId = getActiveProfileId()
) {

  return resolveApplications(

    getDockConfiguration(profileId),

    profileId

  );

}

// --------------------------------------------------
// System events
// --------------------------------------------------

function emitDesktopChanged(
  profileId,
  reason
) {

  emit(EVENTS.DESKTOP_CHANGED, {

    profileId,

    reason,

    editing: isDesktopEditing(profileId),

    configuration: getDesktop(profileId)

  });

}

function emitDockChanged(
  profileId,
  reason
) {

  emit(EVENTS.DOCK_CHANGED, {

    profileId,

    reason,

    editing: isDesktopEditing(profileId),

    appIds: getDockConfiguration(profileId)

  });

}

// --------------------------------------------------
// Edit mode
// --------------------------------------------------

export function isDesktopEditing(
  profileId = getActiveProfileId()
) {

  validateProfile(profileId);

  return drafts.has(profileId);

}

function requireDraft(profileId) {

  validateProfile(profileId);

  if (profileId !== getActiveProfileId()) {

    throw new DesktopError(
      "Cannot edit an inactive profile.",
      "PROFILE_MISMATCH"
    );

  }

  const draft = drafts.get(profileId);

  if (!draft) {

    throw new DesktopError(
      "Desktop edit mode is not active.",
      "EDIT_REQUIRED"
    );

  }

  if (draft.saving) {

    throw new DesktopError(
      "Desktop configuration is being saved.",
      "SAVE_IN_PROGRESS"
    );

  }

  return draft;

}

export function beginDesktopEdit(
  profileId = getActiveProfileId()
) {

  validateProfile(profileId);

  if (profileId !== getActiveProfileId()) {

    throw new DesktopError(
      "Cannot edit an inactive profile.",
      "PROFILE_MISMATCH"
    );

  }

  if (drafts.has(profileId)) {

    return getDesktop(profileId);

  }

  const original =
    getSavedDesktop(profileId);

  drafts.set(profileId, {

    original,

    configuration: clone(original),

    saving: false

  });

  emit(EVENTS.DESKTOP_EDIT_STARTED, {

    profileId,

    configuration: getDesktop(profileId)

  });

  emitDesktopChanged(
    profileId,
    "edit-started"
  );

  return getDesktop(profileId);

}

export function hasDesktopChanges(
  profileId = getActiveProfileId()
) {

  validateProfile(profileId);

  const draft = drafts.get(profileId);

  if (!draft) {

    return false;

  }

  return (

    JSON.stringify(draft.original) !==

    JSON.stringify(draft.configuration)

  );

}

// --------------------------------------------------
// Save edit session
// --------------------------------------------------

export function saveDesktopEdit(
  profileId = getActiveProfileId()
) {

  const draft = requireDraft(profileId);

  draft.saving = true;

  const configuration = clone(
    draft.configuration
  );

  return enqueue(profileId, async () => {

    try {

      const changed =

        JSON.stringify(draft.original) !==

        JSON.stringify(configuration);

      const saved = changed

        ? await saveConfiguration(

            profileId,

            configuration

          )

        : getSavedDesktop(profileId);

      drafts.delete(profileId);

      emit(EVENTS.DESKTOP_EDIT_SAVED, {

        profileId,

        changed,

        configuration: clone(saved)

      });

      emitDesktopChanged(
        profileId,
        "edit-saved"
      );

      emitDockChanged(
        profileId,
        "edit-saved"
      );

      return saved;

    } catch (error) {

      draft.saving = false;

      throw error;

    }

  }).catch(error => {

    draft.saving = false;

    throw error;

  });

}

// --------------------------------------------------
// Cancel edit session
// --------------------------------------------------

export function cancelDesktopEdit(
  profileId = getActiveProfileId()
) {

  validateProfile(profileId);

  const draft = drafts.get(profileId);

  if (!draft) {

    return getSavedDesktop(profileId);

  }

  if (draft.saving) {

    throw new DesktopError(
      "Desktop configuration is being saved.",
      "SAVE_IN_PROGRESS"
    );

  }

  drafts.delete(profileId);

  const configuration =
    getSavedDesktop(profileId);

  emit(EVENTS.DESKTOP_EDIT_CANCELLED, {

    profileId,

    configuration: clone(configuration)

  });

  emitDesktopChanged(
    profileId,
    "edit-cancelled"
  );

  emitDockChanged(
    profileId,
    "edit-cancelled"
  );

  return configuration;

}

// --------------------------------------------------
// Draft operations
// --------------------------------------------------

function updateDraft(

  profileId,

  operation,

  {

    reason = "draft-updated",

    dockChanged = false

  } = {}

) {

  const draft = requireDraft(profileId);

  const next = clone(
    draft.configuration
  );

  operation(next);

  draft.configuration =
    normalizeConfiguration(next);

  emitDesktopChanged(
    profileId,
    reason
  );

  if (dockChanged) {

    emitDockChanged(
      profileId,
      reason
    );

  }

  return getDesktop(profileId);

}

function requireGroup(
  configuration,
  groupId
) {

  const group = configuration.groups.find(

    item => item.id === groupId

  );

  if (!group) {

    throw new DesktopError(
      `Desktop group not found: ${groupId}`,
      "GROUP_NOT_FOUND"
    );

  }

  return group;

}

function normalizeIndex(index, length) {

  if (index == null) {

    return length;

  }

  if (!Number.isInteger(index)) {

    throw new DesktopError(
      "Invalid position.",
      "INVALID_POSITION"
    );

  }

  return Math.max(

    0,

    Math.min(index, length)

  );

}

function moveItem(array, from, to) {

  const [item] = array.splice(from, 1);

  const position = normalizeIndex(

    to,

    array.length

  );

  array.splice(position, 0, item);

}

// --------------------------------------------------
// Create desktop group
// --------------------------------------------------

export function createDesktopGroup(

  name,

  {

    profileId = getActiveProfileId(),

    index = null

  } = {}

) {

  const group = {

    id: createGroupId(),

    name: normalizeName(name),

    appIds: []

  };

  updateDraft(

    profileId,

    configuration => {

      const position = normalizeIndex(

        index,

        configuration.groups.length

      );

      configuration.groups.splice(

        position,

        0,

        group

      );

    },

    { reason: "group-created" }

  );

  return clone(group);

}

// --------------------------------------------------
// Rename desktop group
// --------------------------------------------------

export function renameDesktopGroup(

  groupId,

  name,

  profileId = getActiveProfileId()

) {

  return updateDraft(

    profileId,

    configuration => {

      const group = requireGroup(

        configuration,

        groupId

      );

      group.name = normalizeName(name);

    },

    { reason: "group-renamed" }

  );

}

// --------------------------------------------------
// Remove desktop group
// --------------------------------------------------

export function removeDesktopGroup(

  groupId,

  {

    profileId = getActiveProfileId(),

    confirmed = false

  } = {}

) {

  return updateDraft(

    profileId,

    configuration => {

      const group = requireGroup(

        configuration,

        groupId

      );

      if (

        group.appIds.length > 0 &&

        confirmed !== true

      ) {

        throw new DesktopError(
          "Removing a non-empty group requires confirmation.",
          "CONFIRMATION_REQUIRED"
        );

      }

      configuration.groups =

        configuration.groups.filter(

          item => item.id !== groupId

        );

    },

    { reason: "group-removed" }

  );

}

// --------------------------------------------------
// Reorder desktop groups
// --------------------------------------------------

export function moveDesktopGroup(

  groupId,

  index,

  profileId = getActiveProfileId()

) {

  return updateDraft(

    profileId,

    configuration => {

      const from =

        configuration.groups.findIndex(

          group => group.id === groupId

        );

      if (from < 0) {

        throw new DesktopError(
          "Desktop group not found.",
          "GROUP_NOT_FOUND"
        );

      }

      moveItem(

        configuration.groups,

        from,

        index

      );

    },

    { reason: "group-moved" }

  );

}

// --------------------------------------------------
// Desktop pin lookup
// --------------------------------------------------

export function isAppPinned(

  appId,

  profileId = getActiveProfileId()

) {

  return getDesktopGroups(profileId)

    .some(group =>

      group.appIds.includes(appId)

    );

}

export function getAppGroup(

  appId,

  profileId = getActiveProfileId()

) {

  return getDesktopGroups(profileId)

    .find(group =>

      group.appIds.includes(appId)

    ) || null;

}

// --------------------------------------------------
// Pin application
// --------------------------------------------------

export function pinDesktopApp(

  appId,

  groupId,

  {

    profileId = getActiveProfileId(),

    index = null

  } = {}

) {

  validatePinnableApp(

    appId,

    profileId

  );

  return updateDraft(

    profileId,

    configuration => {

      const target = requireGroup(

        configuration,

        groupId

      );

      // An application can appear only once
      // on the desktop.

      for (const group of configuration.groups) {

        group.appIds = group.appIds.filter(

          id => id !== appId

        );

      }

      const position = normalizeIndex(

        index,

        target.appIds.length

      );

      target.appIds.splice(

        position,

        0,

        appId

      );

    },

    { reason: "app-pinned" }

  );

}

// --------------------------------------------------
// Unpin application
// --------------------------------------------------

export function unpinDesktopApp(

  appId,

  profileId = getActiveProfileId()

) {

  validateAppId(appId);

  return updateDraft(

    profileId,

    configuration => {

      for (const group of configuration.groups) {

        group.appIds = group.appIds.filter(

          id => id !== appId

        );

      }

    },

    { reason: "app-unpinned" }

  );

}

// --------------------------------------------------
// Move application
// --------------------------------------------------

export function moveDesktopApp(

  appId,

  targetGroupId,

  index,

  profileId = getActiveProfileId()

) {

  validateAppId(appId);

  return updateDraft(

    profileId,

    configuration => {

      const source = configuration.groups.find(

        group => group.appIds.includes(appId)

      );

      if (!source) {

        throw new DesktopError(
          "Application is not pinned.",
          "APP_NOT_PINNED"
        );

      }

      const target = requireGroup(

        configuration,

        targetGroupId

      );

      source.appIds = source.appIds.filter(

        id => id !== appId

      );

      const position = normalizeIndex(

        index,

        target.appIds.length

      );

      target.appIds.splice(

        position,

        0,

        appId

      );

    },

    { reason: "app-moved" }

  );

}

// --------------------------------------------------
// Dock pin lookup
// --------------------------------------------------

export function isAppInDock(

  appId,

  profileId = getActiveProfileId()

) {

  return getDockConfiguration(profileId)

    .includes(appId);

}

// --------------------------------------------------
// Pin application to Dock
// --------------------------------------------------

export function pinDockApp(

  appId,

  {

    profileId = getActiveProfileId(),

    index = null

  } = {}

) {

  validatePinnableApp(

    appId,

    profileId

  );

  return updateDraft(

    profileId,

    configuration => {

      configuration.dock =

        configuration.dock.filter(

          id => id !== appId

        );

      const position = normalizeIndex(

        index,

        configuration.dock.length

      );

      configuration.dock.splice(

        position,

        0,

        appId

      );

    },

    {

      reason: "dock-app-pinned",

      dockChanged: true

    }

  );

}

// --------------------------------------------------
// Unpin application from Dock
// --------------------------------------------------

export function unpinDockApp(

  appId,

  profileId = getActiveProfileId()

) {

  validateAppId(appId);

  return updateDraft(

    profileId,

    configuration => {

      configuration.dock =

        configuration.dock.filter(

          id => id !== appId

        );

    },

    {

      reason: "dock-app-unpinned",

      dockChanged: true

    }

  );

}

// --------------------------------------------------
// Reorder Dock applications
// --------------------------------------------------

export function moveDockApp(

  appId,

  index,

  profileId = getActiveProfileId()

) {

  return updateDraft(

    profileId,

    configuration => {

      const from =
        configuration.dock.indexOf(appId);

      if (from < 0) {

        throw new DesktopError(
          "Application is not pinned to Dock.",
          "APP_NOT_PINNED"
        );

      }

      moveItem(

        configuration.dock,

        from,

        index

      );

    },

    {

      reason: "dock-app-moved",

      dockChanged: true

    }

  );

}

// --------------------------------------------------
// Reset desktop draft
// --------------------------------------------------

export function resetDesktop(

  profileId = getActiveProfileId()

) {

  return updateDraft(

    profileId,

    configuration => {

      const defaults =
        getDefaultDesktop(profileId);

      configuration.groups =
        defaults.groups;

      configuration.dock =
        defaults.dock;

    },

    {

      reason: "desktop-reset",

      dockChanged: true

    }

  );

}

// --------------------------------------------------
// Cloud synchronization preparation
// --------------------------------------------------

// Called after validated cloud data has been
// downloaded into local storage.
//
// Never replaces an active edit session.

export function reloadDesktop(

  profileId = getActiveProfileId()

) {

  return enqueue(profileId, async () => {

    if (drafts.has(profileId)) {

      throw new DesktopError(
        "Cannot reload during desktop editing.",
        "EDIT_IN_PROGRESS"
      );

    }

    const configuration =

      await loadConfiguration(profileId);

    emitDesktopChanged(

      profileId,

      "configuration-reloaded"

    );

    emitDockChanged(

      profileId,

      "configuration-reloaded"

    );

    return configuration;

  });

}

// --------------------------------------------------
// Profile integration
// --------------------------------------------------

on(EVENTS.PROFILE_CHANGED, () => {

  if (!initialized) {

    return;

  }

  const profileId = getActiveProfileId();

  // Drafts remain isolated by profile.
  // Switching profiles never saves changes.

  emitDesktopChanged(

    profileId,

    "profile-changed"

  );

  emitDockChanged(

    profileId,

    "profile-changed"

  );

});

// --------------------------------------------------
// Public interface
// --------------------------------------------------

export const desktopManager = Object.freeze({

  initialize: initializeDesktop,

  reload: reloadDesktop,

  getDefaults: getDefaultDesktop,

  get: getDesktop,

  getSaved: getSavedDesktop,

  getGroups: getDesktopGroups,

  getResolvedGroups: getResolvedDesktopGroups,

  getDock: getDockConfiguration,

  getResolvedDockApps,

  beginEdit: beginDesktopEdit,

  saveEdit: saveDesktopEdit,

  cancelEdit: cancelDesktopEdit,

  isEditing: isDesktopEditing,

  hasChanges: hasDesktopChanges,

  createGroup: createDesktopGroup,

  renameGroup: renameDesktopGroup,

  removeGroup: removeDesktopGroup,

  moveGroup: moveDesktopGroup,

  pinApp: pinDesktopApp,

  unpinApp: unpinDesktopApp,

  moveApp: moveDesktopApp,

  isAppPinned,

  getAppGroup,

  pinDockApp,

  unpinDockApp,

  moveDockApp,

  isAppInDock,

  reset: resetDesktop

});

export default desktopManager;
