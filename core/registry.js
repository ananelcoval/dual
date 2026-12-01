
// ==================================================
// DUAL. — Application Registry
// ==================================================

import {
  getActiveProfileId,
  isValidProfile,
  isAvailableForProfile
} from "./profiles.js";

import {
  EVENTS,
  emit
} from "./events.js";

// --------------------------------------------------
// Registry state
// --------------------------------------------------

const applications = new Map();

// --------------------------------------------------
// Registry error
// --------------------------------------------------

export class RegistryError extends Error {

  constructor(message, code = "REGISTRY_ERROR") {

    super(message);

    this.name = "RegistryError";
    this.code = code;

  }

}

// --------------------------------------------------
// Application status
// --------------------------------------------------

export const APP_STATUS = Object.freeze({

  AVAILABLE: "available",
  DEVELOPMENT: "development",
  PLANNED: "planned",
  DISABLED: "disabled"

});

// --------------------------------------------------
// Application categories
// --------------------------------------------------

export const APP_CATEGORIES = Object.freeze({

  SYSTEM: "system",
  BUSINESS: "business",
  PRODUCTIVITY: "productivity",
  UTILITIES: "utilities",
  HOME: "home",
  PERSONAL: "personal",
  HOGWARTS: "hogwarts",
  MEDIA: "media",
  OTHER: "other"

});

// --------------------------------------------------
// Validation helpers
// --------------------------------------------------

function validateId(id) {

  if (
    typeof id !== "string" ||
    !/^[a-z][a-z0-9-]*$/.test(id)
  ) {

    throw new RegistryError(
      `Invalid application ID: ${id}`,
      "INVALID_ID"
    );

  }

  return id;

}

function validateProfiles(profiles) {

  if (
    !Array.isArray(profiles) ||
    profiles.length === 0
  ) {

    throw new RegistryError(
      "Application must define available profiles.",
      "INVALID_PROFILES"
    );

  }

  for (const profile of profiles) {

    if (
      profile !== "*" &&
      !isValidProfile(profile)
    ) {

      throw new RegistryError(
        `Unknown profile: ${profile}`,
        "INVALID_PROFILE"
      );

    }

  }

  return [...new Set(profiles)];

}

function validateEntry(entry) {

  if (
    typeof entry !== "string" ||
    !/^apps\/[a-z0-9-]+\/[a-zA-Z0-9._/-]+\.js$/.test(entry) ||
    entry.split("/").some(
      part => !part || part === "." || part === ".."
    )
  ) {

    throw new RegistryError(
      `Invalid application entry: ${entry}`,
      "INVALID_ENTRY"
    );

  }

  return entry;

}

function normalizeStringList(value, field) {

  if (
    !Array.isArray(value) ||
    value.some(
      item => typeof item !== "string"
    )
  ) {

    throw new RegistryError(
      `Invalid application field: ${field}`,
      "INVALID_MANIFEST"
    );

  }

  return Object.freeze(
    [...new Set(value)]
  );

}

// --------------------------------------------------
// Normalize application manifest
// --------------------------------------------------

function normalizeManifest(manifest) {

  if (
    !manifest ||
    typeof manifest !== "object"
  ) {

    throw new RegistryError(
      "Application manifest is required.",
      "INVALID_MANIFEST"
    );

  }

  const id = validateId(manifest.id);

  if (
    typeof manifest.name !== "string" ||
    !manifest.name.trim()
  ) {

    throw new RegistryError(
      "Application name is required.",
      "INVALID_NAME"
    );

  }

  const profiles = validateProfiles(
    manifest.profiles
  );

  const status =
    manifest.status || APP_STATUS.PLANNED;

  if (
    !Object.values(APP_STATUS).includes(status)
  ) {

    throw new RegistryError(
      `Invalid application status: ${status}`,
      "INVALID_STATUS"
    );

  }

  const entry = manifest.entry
    ? validateEntry(manifest.entry)
    : null;

  if (
    status === APP_STATUS.AVAILABLE &&
    !entry
  ) {

    throw new RegistryError(
      "Available application requires an entry.",
      "ENTRY_REQUIRED"
    );

  }

  const category =
    manifest.category || APP_CATEGORIES.OTHER;

  if (
    typeof category !== "string" ||
    !category.trim()
  ) {

    throw new RegistryError(
      "Invalid application category.",
      "INVALID_CATEGORY"
    );

  }

  return Object.freeze({

    // Identity
    id,

    name: manifest.name.trim(),

    shortName:
      manifest.shortName || manifest.name.trim(),

    description:
      manifest.description || "",

    version:
      manifest.version || "1.0.0",

    category,

    // Appearance
    icon:
      manifest.icon || "app-window",

    color:
      manifest.color || null,

    // Availability
    profiles:
      Object.freeze(profiles),

    status,

    // Entry point
    entry,

    // Search
    keywords:
      normalizeStringList(
        manifest.keywords ?? [],
        "keywords"
      ),

    // Desktop
    desktop: Object.freeze({

      visible:
        manifest.desktop?.visible !== false,

      pinned:
        manifest.desktop?.pinned === true,

      order:
        Number.isFinite(manifest.desktop?.order)
          ? manifest.desktop.order
          : 100

    }),

    // Dock
    dock: Object.freeze({

      pinned:
        manifest.dock?.pinned === true,

      order:
        Number.isFinite(manifest.dock?.order)
          ? manifest.dock.order
          : 100

    }),

    // Window preferences
    window: Object.freeze({

      width:
        Number.isFinite(manifest.window?.width)
          ? Math.max(320, manifest.window.width)
          : 1000,

      height:
        Number.isFinite(manifest.window?.height)
          ? Math.max(240, manifest.window.height)
          : 700,

      resizable:
        manifest.window?.resizable !== false,

      maximizable:
        manifest.window?.maximizable !== false,

      singleton:
        manifest.window?.singleton !== false

    }),

    // System integration
    capabilities:
      normalizeStringList(
        manifest.capabilities ?? [],
        "capabilities"
      ),

    commands:
      normalizeStringList(
        manifest.commands ?? [],
        "commands"
      ),

    widgets:
      normalizeStringList(
        manifest.widgets ?? [],
        "widgets"
      )

  });

}

// --------------------------------------------------
// Register application
// --------------------------------------------------

export function registerApp(manifest) {

  const app = normalizeManifest(manifest);

  if (applications.has(app.id)) {

    throw new RegistryError(
      `Application already registered: ${app.id}`,
      "DUPLICATE_APP"
    );

  }

  applications.set(app.id, app);

  emit(EVENTS.APP_REGISTERED, {
    appId: app.id,
    app
  });

  return app;

}

// --------------------------------------------------
// Register multiple applications
// --------------------------------------------------

export function registerApps(manifests) {

  if (!Array.isArray(manifests)) {

    throw new RegistryError(
      "Expected an array of manifests.",
      "INVALID_MANIFESTS"
    );

  }

  const normalized =
    manifests.map(normalizeManifest);

  const ids = new Set();

  for (const app of normalized) {

    if (
      ids.has(app.id) ||
      applications.has(app.id)
    ) {

      throw new RegistryError(
        `Duplicate application: ${app.id}`,
        "DUPLICATE_APP"
      );

    }

    ids.add(app.id);

  }

  for (const app of normalized) {

    applications.set(app.id, app);

  }

  for (const app of normalized) {

    emit(EVENTS.APP_REGISTERED, {
      appId: app.id,
      app
    });

  }

  return normalized;

}

// --------------------------------------------------
// Application lookup
// --------------------------------------------------

export function getApp(appId) {

  return applications.get(appId) || null;

}

export function hasApp(appId) {

  return applications.has(appId);

}

export function getAllApps() {

  return [...applications.values()];

}

// --------------------------------------------------
// Availability
// --------------------------------------------------

export function canOpenApp(
  appId,
  profileId = getActiveProfileId()
) {

  const app = getApp(appId);

  if (!app) {
    return false;
  }

  return (
    app.status === APP_STATUS.AVAILABLE &&
    isAvailableForProfile(
      app.profiles,
      profileId
    )
  );

}

// --------------------------------------------------
// Applications by profile
// --------------------------------------------------

export function getAppsForProfile(
  profileId = getActiveProfileId(),
  {
    includePlanned = false,
    includeDevelopment = false
  } = {}
) {

  return getAllApps().filter(app => {

    if (
      !isAvailableForProfile(
        app.profiles,
        profileId
      )
    ) {
      return false;
    }

    if (app.status === APP_STATUS.DISABLED) {
      return false;
    }

    if (
      app.status === APP_STATUS.PLANNED &&
      !includePlanned
    ) {
      return false;
    }

    if (
      app.status === APP_STATUS.DEVELOPMENT &&
      !includeDevelopment
    ) {
      return false;
    }

    return true;

  });

}

// --------------------------------------------------
// Desktop applications
// --------------------------------------------------

export function getDesktopApps(
  profileId = getActiveProfileId()
) {

  return getAppsForProfile(profileId)

    .filter(app =>
      app.desktop.visible &&
      app.desktop.pinned
    )

    .sort((a, b) =>
      a.desktop.order - b.desktop.order
    );

}

// --------------------------------------------------
// Dock applications
// --------------------------------------------------

export function getDockApps(
  profileId = getActiveProfileId()
) {

  return getAppsForProfile(profileId)

    .filter(app => app.dock.pinned)

    .sort((a, b) =>
      a.dock.order - b.dock.order
    );

}

// --------------------------------------------------
// Application search
// --------------------------------------------------

export function searchApps(
  query = "",
  {
    profileId = getActiveProfileId(),
    includePlanned = false,
    includeDevelopment = false
  } = {}
) {

  const normalizedQuery =
    String(query).trim().toLowerCase();

  const apps = getAppsForProfile(
    profileId,
    {
      includePlanned,
      includeDevelopment
    }
  );

  if (!normalizedQuery) {
    return apps;
  }

  const terms =
    normalizedQuery.split(/\s+/);

  return apps.filter(app => {

    const searchable = [

      app.id,
      app.name,
      app.shortName,
      app.description,
      app.category,
      ...app.keywords

    ].join(" ").toLowerCase();

    return terms.every(
      term => searchable.includes(term)
    );

  });

}

// --------------------------------------------------
// Application categories
// --------------------------------------------------

export function getCategories(
  profileId = getActiveProfileId()
) {

  return [...new Set(

    getAppsForProfile(profileId)
      .map(app => app.category)

  )].sort();

}

// --------------------------------------------------
// Public interface
// --------------------------------------------------

export const registry = Object.freeze({

  registerApp,
  registerApps,
  getApp,
  hasApp,
  getAllApps,
  getAppsForProfile,
  getDesktopApps,
  getDockApps,
  getCategories,
  canOpenApp,
  searchApps

});

export default registry;
