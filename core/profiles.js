
// ==================================================
// DUAL. — Profile and Workspace Management
// ==================================================

import { CONFIG } from "./config.js";

import {
  EVENTS,
  emit
} from "./events.js";

// --------------------------------------------------
// Configuration
// --------------------------------------------------

const NAMESPACE =
  CONFIG.storage.local.namespace;

const STORAGE_KEY =
  `${NAMESPACE}.activeProfile`;

const REGISTRY_KEY =
  `${NAMESPACE}.workspaceRegistry`;

const SCHEMA_VERSION = 1;

export const PROFILE_CHANGE_EVENT =
  EVENTS.PROFILE_CHANGED;

// --------------------------------------------------
// Workspace lifecycle
// --------------------------------------------------

export const PROFILE_STATUS = Object.freeze({

  ACTIVE: "active",

  HIDDEN: "hidden",

  PAUSED: "paused",

  ARCHIVED: "archived"

});

// --------------------------------------------------
// Errors
// --------------------------------------------------

export class ProfileError extends Error {

  constructor(
    message,
    code = "PROFILE_ERROR"
  ) {

    super(message);

    this.name = "ProfileError";

    this.code = code;

  }

}

// --------------------------------------------------
// Immutable built-in definitions
// --------------------------------------------------

export const PROFILES = Object.freeze({

  ananel: Object.freeze({

    id: "ananel",

    name: "Ananel",

    displayName: "ananel.",

    initials: "AC",

    description: "Hogwarts workspace",

    theme: "ananel",

    defaultThemeId: "default",

    enabled: true

  }),

  milena: Object.freeze({

    id: "milena",

    name: "Milena",

    displayName: "milena.",

    initials: "M",

    description: "Personal workspace",

    theme: "milena",

    defaultThemeId: "default",

    enabled: true

  })

});

// --------------------------------------------------
// State
// --------------------------------------------------

const workspaces = new Map();

let registryRevision = 0;

let registryAvailable = true;

let registryError = null;

let activeProfileId = null;

// --------------------------------------------------
// Helpers
// --------------------------------------------------

function clone(value) {

  return structuredClone(value);

}

function freezeDeep(value) {

  if (
    value &&
    typeof value === "object" &&
    !Object.isFrozen(value)
  ) {

    for (const child of Object.values(value)) {

      freezeDeep(child);

    }

    Object.freeze(value);

  }

  return value;

}

function validateId(id) {

  if (

    typeof id !== "string" ||

    !/^[a-z][a-z0-9-]{0,63}$/.test(id) ||

    ["shared", "system", "all", "profile"]
      .includes(id)

  ) {

    throw new ProfileError(

      `Invalid workspace ID: ${id}`,

      "INVALID_PROFILE_ID"

    );

  }

  return id;

}

function normalizeText(

  value,

  field,

  maxLength,

  { required = false } = {}

) {

  if (typeof value !== "string") {

    throw new ProfileError(

      `Invalid workspace field: ${field}`,

      "INVALID_FIELD"

    );

  }

  const result = value.trim();

  if (

    (required && !result) ||

    result.length > maxLength

  ) {

    throw new ProfileError(

      `Invalid workspace field: ${field}`,

      "INVALID_FIELD"

    );

  }

  return result;

}

function normalizeStatus(value) {

  if (
    !Object.values(PROFILE_STATUS)
      .includes(value)
  ) {

    throw new ProfileError(

      `Invalid workspace status: ${value}`,

      "INVALID_STATUS"

    );

  }

  return value;

}

function normalizeTimestamp(value) {

  if (value == null) {

    return null;

  }

  if (

    typeof value !== "string" ||

    !Number.isFinite(Date.parse(value))

  ) {

    throw new ProfileError(

      "Invalid workspace timestamp.",

      "INVALID_TIMESTAMP"

    );

  }

  return new Date(value).toISOString();

}

// --------------------------------------------------
// Feature availability
// --------------------------------------------------

// New lifecycle operations remain disabled until
// dependent modules support dynamic workspaces.

function getWorkspaceConfig() {

  return CONFIG.workspaces || {};

}

export function getProfileCapabilities() {

  const config = getWorkspaceConfig();

  return Object.freeze({

    register:
      config.allowAdditional === true,

    rename:
      config.allowRename === true,

    archive:
      config.allowArchive === true,

    lifecycle:
      config.allowArchive === true

  });

}

function requireCapability(capability) {

  if (
    !getProfileCapabilities()[capability]
  ) {

    throw new ProfileError(

      `Workspace capability unavailable: ${capability}`,

      "FEATURE_DISABLED"

    );

  }

}

// --------------------------------------------------
// Workspace normalization
// --------------------------------------------------

function normalizeWorkspace(value) {

  if (
    !value ||
    typeof value !== "object" ||
    Array.isArray(value)
  ) {

    throw new ProfileError(

      "Invalid workspace definition.",

      "INVALID_PROFILE"

    );

  }

  const id = validateId(value.id);

  const builtin =
    Object.hasOwn(PROFILES, id);

  const status = normalizeStatus(

    value.status ??

    (
      value.enabled === false
        ? PROFILE_STATUS.PAUSED
        : PROFILE_STATUS.ACTIVE
    )

  );

  const theme = normalizeText(

    value.theme ?? "ananel",

    "theme",

    64,

    { required: true }

  );

  // Only existing base CSS theme families
  // are supported at this stage.

  if (!["ananel", "milena"].includes(theme)) {

    throw new ProfileError(

      `Unknown base theme: ${theme}`,

      "INVALID_THEME"

    );

  }

  return freezeDeep({

    // Preserve additional metadata.

    ...clone(value),

    id,

    name: normalizeText(

      value.name,

      "name",

      80,

      { required: true }

    ),

    displayName: normalizeText(

      value.displayName ?? value.name,

      "displayName",

      80,

      { required: true }

    ),

    initials: normalizeText(

      value.initials ?? "",

      "initials",

      12

    ),

    description: normalizeText(

      value.description ?? "",

      "description",

      500

    ),

    theme,

    defaultThemeId: normalizeText(

      value.defaultThemeId ?? "default",

      "defaultThemeId",

      100,

      { required: true }

    ),

    builtin,

    status,

    // Legacy availability contract.
    // Archived and paused records remain registered.

    enabled:

      status === PROFILE_STATUS.ACTIVE ||

      status === PROFILE_STATUS.HIDDEN,

    createdAt:

      normalizeTimestamp(value.createdAt),

    updatedAt:

      normalizeTimestamp(value.updatedAt),

    archivedAt:

      normalizeTimestamp(value.archivedAt)

  });

}

// --------------------------------------------------
// Default registry
// --------------------------------------------------

function createDefaultRegistry() {

  return new Map(

    Object.values(PROFILES).map(profile => [

      profile.id,

      normalizeWorkspace({

        ...profile,

        status: PROFILE_STATUS.ACTIVE,

        createdAt: null,

        updatedAt: null,

        archivedAt: null

      })

    ])

  );

}

function replaceRegistry(next) {

  workspaces.clear();

  for (const [id, profile] of next) {

    workspaces.set(id, profile);

  }

}

// --------------------------------------------------
// Registry validation
// --------------------------------------------------

function normalizeRegistry(value) {

  if (

    value?.schemaVersion !== SCHEMA_VERSION ||

    !Number.isInteger(value.revision) ||

    value.revision < 0 ||

    !Array.isArray(value.workspaces)

  ) {

    throw new ProfileError(

      "Unsupported workspace registry.",

      "INVALID_REGISTRY"

    );

  }

  const result = new Map();

  for (const item of value.workspaces) {

    const profile = normalizeWorkspace(item);

    if (result.has(profile.id)) {

      throw new ProfileError(

        `Duplicate workspace: ${profile.id}`,

        "DUPLICATE_PROFILE"

      );

    }

    result.set(profile.id, profile);

  }

  // Built-in IDs must never disappear.

  for (const id of Object.keys(PROFILES)) {

    if (!result.has(id)) {

      throw new ProfileError(

        `Missing built-in workspace: ${id}`,

        "MISSING_BUILTIN_PROFILE"

      );

    }

  }

  if (

    ![...result.values()].some(

      profile =>
        profile.status === PROFILE_STATUS.ACTIVE

    )

  ) {

    throw new ProfileError(

      "At least one visible active workspace is required.",

      "NO_ACTIVE_PROFILE"

    );

  }

  return result;

}

// --------------------------------------------------
// Registry persistence
// --------------------------------------------------

// Bootstrap registry uses localStorage directly.
//
// This avoids a circular dependency between
// profiles.js and storage.js.
//
// The existing active-profile preference key
// is retained unchanged.

function readRegistryRecord() {

  const raw = localStorage.getItem(

    REGISTRY_KEY

  );

  return raw === null

    ? null

    : JSON.parse(raw);

}

function loadRegistry() {

  try {

    const saved = readRegistryRecord();

    if (saved === null) {

      replaceRegistry(

        createDefaultRegistry()

      );

      registryRevision = 0;

    } else {

      const next = normalizeRegistry(saved);

      replaceRegistry(next);

      registryRevision = saved.revision;

    }

    registryAvailable = true;

    registryError = null;

  } catch {

    // Preserve the original stored record.
    // Never overwrite an unreadable registry.

    replaceRegistry(

      createDefaultRegistry()

    );

    registryAvailable = false;

    registryError = "REGISTRY_LOAD_FAILED";

    console.warn(

      "[DUAL.] Workspace registry could not be loaded."

    );

  }

}

function saveRegistry(next) {

  if (!registryAvailable) {

    throw new ProfileError(

      "Workspace registry is read-only.",

      "REGISTRY_UNAVAILABLE"

    );

  }

  const previousRaw = localStorage.getItem(

    REGISTRY_KEY

  );

  const previous = previousRaw === null

    ? null

    : JSON.parse(previousRaw);

  if (previous !== null) {

    normalizeRegistry(previous);

  }

  const actualRevision =
    previous?.revision ?? 0;

  if (actualRevision !== registryRevision) {

    throw new ProfileError(

      "Workspace registry revision conflict.",

      "REVISION_CONFLICT"

    );

  }

  const record = {

    ...previous,

    schemaVersion: SCHEMA_VERSION,

    revision: registryRevision + 1,

    workspaces: [...next.values()].map(clone)

  };

  const normalized = normalizeRegistry(record);

  const serialized = JSON.stringify(record);

  if (

    localStorage.getItem(REGISTRY_KEY) !==
      previousRaw

  ) {

    throw new ProfileError(

      "Workspace registry changed during save.",

      "REVISION_CONFLICT"

    );

  }

  localStorage.setItem(

    REGISTRY_KEY,

    serialized

  );

  if (

    localStorage.getItem(REGISTRY_KEY) !==
      serialized

  ) {

    throw new ProfileError(

      "Workspace registry save could not be verified.",

      "SAVE_FAILED"

    );

  }

  replaceRegistry(normalized);

  registryRevision = record.revision;

}

// --------------------------------------------------
// Profile validation
// --------------------------------------------------

// Existing contract:
// isValidProfile checks operational availability.
//
// hasProfile checks identity existence independently
// of workspace lifecycle.

export function hasProfile(profileId) {

  return (

    typeof profileId === "string" &&

    workspaces.has(profileId)

  );

}

export function isValidProfile(profileId) {

  return (

    hasProfile(profileId) &&

    workspaces.get(profileId).enabled === true

  );

}

export function isProfileVisible(profileId) {

  return (

    hasProfile(profileId) &&

    workspaces.get(profileId).status ===
      PROFILE_STATUS.ACTIVE

  );

}

// --------------------------------------------------
// Profile lookup
// --------------------------------------------------

export function getProfileRecord(profileId) {

  return hasProfile(profileId)

    ? workspaces.get(profileId)

    : null;

}

export function getProfile(profileId) {

  return isValidProfile(profileId)

    ? getProfileRecord(profileId)

    : null;

}

export function getProfiles({

  includeHidden = false,

  includePaused = false,

  includeArchived = false

} = {}) {

  return [...workspaces.values()].filter(

    profile => {

      switch (profile.status) {

        case PROFILE_STATUS.ACTIVE:

          return true;

        case PROFILE_STATUS.HIDDEN:

          return includeHidden;

        case PROFILE_STATUS.PAUSED:

          return includePaused;

        case PROFILE_STATUS.ARCHIVED:

          return includeArchived;

        default:

          return false;

      }

    }

  );

}

export function getAllProfileRecords() {

  return [...workspaces.values()];

}

export function getProfileIds(options = {}) {

  return getProfiles(options)

    .map(profile => profile.id);

}

export function getProfileStatus(profileId) {

  return getProfileRecord(profileId)?.status

    ?? null;

}

// --------------------------------------------------
// Default profile
// --------------------------------------------------

function getDefaultProfileId() {

  const configured =
    CONFIG.app.defaultProfile;

  if (isProfileVisible(configured)) {

    return configured;

  }

  return getProfiles()[0]?.id ?? null;

}

// --------------------------------------------------
// Persistent active-profile preference
// --------------------------------------------------

function readSavedProfile() {

  try {

    const saved = localStorage.getItem(

      STORAGE_KEY

    );

    if (isProfileVisible(saved)) {

      return saved;

    }

  } catch {

    console.warn(

      "[DUAL.] Cannot read profile preference."

    );

  }

  return getDefaultProfileId();

}

function saveProfilePreference(profileId) {

  try {

    localStorage.setItem(

      STORAGE_KEY,

      profileId

    );

    return (

      localStorage.getItem(STORAGE_KEY) ===
        profileId

    );

  } catch {

    console.warn(

      "[DUAL.] Cannot save profile preference."

    );

    return false;

  }

}

// --------------------------------------------------
// Bootstrap
// --------------------------------------------------

loadRegistry();

activeProfileId = readSavedProfile();

// --------------------------------------------------
// Active workspace
// --------------------------------------------------

export function getActiveProfileId() {

  return activeProfileId;

}

export function getActiveProfile() {

  return getProfile(activeProfileId);

}

// --------------------------------------------------
// Base appearance
// --------------------------------------------------

export function applyProfileTheme(

  profileId = activeProfileId

) {

  const profile = getProfile(profileId);

  if (!profile) {

    throw new ProfileError(

      `Invalid profile: ${profileId}`,

      "INVALID_PROFILE"

    );

  }

  const root = document.documentElement;

  root.dataset.profile = profile.id;

  root.dataset.theme = profile.theme;

  return profile;

}

// --------------------------------------------------
// System events
// --------------------------------------------------

function dispatchProfileChange({

  previousProfileId,

  profileId,

  persisted

}) {

  emit(PROFILE_CHANGE_EVENT, {

    previousProfileId,

    profileId,

    profile: getProfile(profileId),

    persisted

  });

}

function emitRegistryChanged(

  operation,

  profile,

  previous = null

) {

  const detail = {

    operation,

    profileId: profile.id,

    profile: clone(profile),

    previous: previous

      ? clone(previous)

      : null,

    revision: registryRevision

  };

  const eventName = {

    register: EVENTS.PROFILE_REGISTERED,

    update: EVENTS.PROFILE_UPDATED,

    archive: EVENTS.PROFILE_ARCHIVED,

    restore: EVENTS.PROFILE_RESTORED

  }[operation];

  if (eventName) {

    emit(eventName, detail);

  }

  emit(EVENTS.PROFILES_CHANGED, {

    ...detail,

    activeProfileId

  });

}

// --------------------------------------------------
// Switch active workspace
// --------------------------------------------------

export function setActiveProfile(

  profileId,

  { persist = true } = {}

) {

  if (!isValidProfile(profileId)) {

    throw new ProfileError(

      `Invalid profile: ${profileId}`,

      "INVALID_PROFILE"

    );

  }

  const previousProfileId =
    activeProfileId;

  // Apply identity before notifying dependent modules.

  applyProfileTheme(profileId);

  activeProfileId = profileId;

  const persisted = persist

    ? saveProfilePreference(profileId)

    : false;

  if (previousProfileId !== profileId) {

    dispatchProfileChange({

      previousProfileId,

      profileId,

      persisted

    });

  }

  return getActiveProfile();

}

// --------------------------------------------------
// Register additional workspace
// --------------------------------------------------

export function registerProfile(definition) {

  requireCapability("register");

  const id = validateId(definition?.id);

  if (hasProfile(id)) {

    throw new ProfileError(

      `Workspace already exists: ${id}`,

      "DUPLICATE_PROFILE"

    );

  }

  const now = new Date().toISOString();

  const profile = normalizeWorkspace({

    ...definition,

    id,

    status: PROFILE_STATUS.ACTIVE,

    createdAt: now,

    updatedAt: now,

    archivedAt: null

  });

  const next = new Map(workspaces);

  next.set(id, profile);

  saveRegistry(next);

  const saved = getProfileRecord(id);

  emitRegistryChanged("register", saved);

  return saved;

}

// --------------------------------------------------
// Update workspace identity
// --------------------------------------------------

// Stable IDs are never renamed.
// Display names do not affect storage keys.

export function updateProfile(

  profileId,

  changes = {}

) {

  requireCapability("rename");

  const current = getProfileRecord(profileId);

  if (!current) {

    throw new ProfileError(

      `Workspace not found: ${profileId}`,

      "PROFILE_NOT_FOUND"

    );

  }

  if (

    !changes ||

    typeof changes !== "object" ||

    Array.isArray(changes)

  ) {

    throw new ProfileError(

      "Invalid workspace changes.",

      "INVALID_CHANGES"

    );

  }

  const allowedFields = [

    "name",

    "displayName",

    "initials",

    "description"

  ];

  for (const field of Object.keys(changes)) {

    if (!allowedFields.includes(field)) {

      throw new ProfileError(

        `Workspace field cannot be modified: ${field}`,

        "IMMUTABLE_FIELD"

      );

    }

  }

  const updated = normalizeWorkspace({

    ...current,

    ...changes,

    updatedAt: new Date().toISOString()

  });

  const next = new Map(workspaces);

  next.set(profileId, updated);

  saveRegistry(next);

  const saved = getProfileRecord(profileId);

  emitRegistryChanged(

    "update",

    saved,

    current

  );

  return saved;

}

// --------------------------------------------------
// Workspace lifecycle
// --------------------------------------------------

// Lifecycle changes never delete workspace data.
//
// Switching to another workspace must happen
// before pausing or archiving the active one.

export function setProfileStatus(

  profileId,

  status,

  { confirmed = false } = {}

) {

  requireCapability("lifecycle");

  const current = getProfileRecord(profileId);

  if (!current) {

    throw new ProfileError(

      `Workspace not found: ${profileId}`,

      "PROFILE_NOT_FOUND"

    );

  }

  const normalizedStatus =
    normalizeStatus(status);

  if (current.status === normalizedStatus) {

    return current;

  }

  if (

    normalizedStatus === PROFILE_STATUS.ARCHIVED &&

    confirmed !== true

  ) {

    throw new ProfileError(

      "Workspace archival requires confirmation.",

      "CONFIRMATION_REQUIRED"

    );

  }

  if (

    profileId === activeProfileId &&

    normalizedStatus !== PROFILE_STATUS.ACTIVE

  ) {

    throw new ProfileError(

      "Switch to another workspace first.",

      "PROFILE_IS_ACTIVE"

    );

  }

  const now = new Date().toISOString();

  const updated = normalizeWorkspace({

    ...current,

    status: normalizedStatus,

    updatedAt: now,

    archivedAt:

      normalizedStatus === PROFILE_STATUS.ARCHIVED

        ? now

        : null

  });

  const next = new Map(workspaces);

  next.set(profileId, updated);

  if (

    ![...next.values()].some(

      profile =>
        profile.status === PROFILE_STATUS.ACTIVE

    )

  ) {

    throw new ProfileError(

      "Cannot deactivate the last visible workspace.",

      "LAST_ACTIVE_PROFILE"

    );

  }

  saveRegistry(next);

  const saved = getProfileRecord(profileId);

  const operation =

    normalizedStatus === PROFILE_STATUS.ARCHIVED

      ? "archive"

      : current.status === PROFILE_STATUS.ARCHIVED

        ? "restore"

        : "update";

  emitRegistryChanged(

    operation,

    saved,

    current

  );

  return saved;

}

export function archiveProfile(

  profileId,

  options = {}

) {

  return setProfileStatus(

    profileId,

    PROFILE_STATUS.ARCHIVED,

    options

  );

}

export function restoreProfile(profileId) {

  return setProfileStatus(

    profileId,

    PROFILE_STATUS.ACTIVE

  );

}

// --------------------------------------------------
// Application availability
// --------------------------------------------------

export function isAvailableForProfile(

  allowedProfiles = [],

  profileId = activeProfileId

) {

  if (!isValidProfile(profileId)) {

    return false;

  }

  if (!Array.isArray(allowedProfiles)) {

    return false;

  }

  return (

    allowedProfiles.includes("*") ||

    allowedProfiles.includes(profileId)

  );

}

// --------------------------------------------------
// Registry diagnostics
// --------------------------------------------------

export function getProfileRegistryStatus() {

  return {

    schemaVersion: SCHEMA_VERSION,

    revision: registryRevision,

    available: registryAvailable,

    error: registryError,

    activeProfileId,

    total: workspaces.size,

    visible: getProfiles().length,

    hidden: [...workspaces.values()].filter(

      profile =>
        profile.status === PROFILE_STATUS.HIDDEN

    ).length,

    paused: [...workspaces.values()].filter(

      profile =>
        profile.status === PROFILE_STATUS.PAUSED

    ).length,

    archived: [...workspaces.values()].filter(

      profile =>
        profile.status === PROFILE_STATUS.ARCHIVED

    ).length,

    capabilities: getProfileCapabilities()

  };

}

// --------------------------------------------------
// Registry export
// --------------------------------------------------

// The bootstrap registry is exported separately
// from managed JSON storage records.

export function exportProfileRegistry() {

  if (!registryAvailable) {

    throw new ProfileError(

      "Cannot export an unavailable registry.",

      "REGISTRY_UNAVAILABLE"

    );

  }

  return {

    format: "dual-workspace-registry",

    schemaVersion: SCHEMA_VERSION,

    revision: registryRevision,

    exportedAt: new Date().toISOString(),

    activeProfileId,

    workspaces:

      getAllProfileRecords().map(clone)

  };

}

// --------------------------------------------------
// Reset active workspace preference
// --------------------------------------------------

export function resetActiveProfile(

  { persist = true } = {}

) {

  return setActiveProfile(

    getDefaultProfileId(),

    { persist }

  );

}

// --------------------------------------------------
// Initialization
// --------------------------------------------------

export function initializeProfiles() {

  const profileId = readSavedProfile();

  return setActiveProfile(

    profileId,

    { persist: false }

  );

}

// --------------------------------------------------
// Public interface
// --------------------------------------------------

export const profileManager = Object.freeze({

  // Existing API

  get: getProfile,

  getAll: getProfiles,

  getActive: getActiveProfile,

  getActiveId: getActiveProfileId,

  setActive: setActiveProfile,

  isValid: isValidProfile,

  isAvailable: isAvailableForProfile,

  applyTheme: applyProfileTheme,

  reset: resetActiveProfile,

  initialize: initializeProfiles,

  // Workspace identity

  has: hasProfile,

  getRecord: getProfileRecord,

  getAllRecords: getAllProfileRecords,

  getIds: getProfileIds,

  getStatus: getProfileStatus,

  isVisible: isProfileVisible,

  // Workspace management

  register: registerProfile,

  update: updateProfile,

  setStatus: setProfileStatus,

  archive: archiveProfile,

  restore: restoreProfile,

  // Diagnostics and backup

  getCapabilities: getProfileCapabilities,

  getRegistryStatus: getProfileRegistryStatus,

  exportRegistry: exportProfileRegistry

});

export default profileManager;
