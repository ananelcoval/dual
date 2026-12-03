
// ==================================================
// DUAL. — Application Registry
// ==================================================

import {
  getActiveProfileId,
  hasProfile,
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

const runtimeStates = new Map();

let registryRevision = 0;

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
// Application availability
// --------------------------------------------------

export const APP_STATUS = Object.freeze({

  AVAILABLE: "available",

  DEVELOPMENT: "development",

  PLANNED: "planned",

  DISABLED: "disabled"

});

// --------------------------------------------------
// Development lifecycle
// --------------------------------------------------

export const APP_DEVELOPMENT_STAGE = Object.freeze({

  PLANNED: "planned",

  RESERVED: "reserved",

  DEVELOPMENT: "development",

  BASIC: "basic",

  TESTING: "testing",

  READY: "ready"

});

// --------------------------------------------------
// User lifecycle
// --------------------------------------------------

export const APP_LIFECYCLE = Object.freeze({

  ACTIVE: "active",

  HIDDEN: "hidden",

  PAUSED: "paused",

  ARCHIVED: "archived"

});

// --------------------------------------------------
// Runtime state
// --------------------------------------------------

export const APP_RUNTIME_STATUS = Object.freeze({

  IDLE: "idle",

  LOADING: "loading",

  RUNNING: "running",

  ERROR: "error"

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

    // Identity existence is independent
    // of operational workspace availability.

    if (

      profile !== "*" &&

      !hasProfile(profile)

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

function normalizeText(

  value,

  field,

  fallback = ""

) {

  const result = value ?? fallback;

  if (typeof result !== "string") {

    throw new RegistryError(

      `Invalid application field: ${field}`,

      "INVALID_MANIFEST"

    );

  }

  return result.trim();

}

function normalizeObject(value, field) {

  if (value == null) {

    return {};

  }

  if (

    typeof value !== "object" ||

    Array.isArray(value) ||

    (

      Object.getPrototypeOf(value) !== Object.prototype &&

      Object.getPrototypeOf(value) !== null

    )

  ) {

    throw new RegistryError(

      `Invalid application object: ${field}`,

      "INVALID_MANIFEST"

    );

  }

  return clone(value);

}

function normalizeEnum(

  value,

  allowed,

  fallback,

  field

) {

  const result = value ?? fallback;

  if (!Object.values(allowed).includes(result)) {

    throw new RegistryError(

      `Invalid application ${field}: ${result}`,

      "INVALID_MANIFEST"

    );

  }

  return result;

}

function normalizePositiveInteger(

  value,

  fallback,

  field

) {

  const result = value ?? fallback;

  if (

    !Number.isSafeInteger(result) ||

    result < 1

  ) {

    throw new RegistryError(

      `Invalid application field: ${field}`,

      "INVALID_MANIFEST"

    );

  }

  return result;

}

// --------------------------------------------------
// Development stage
// --------------------------------------------------

function getDefaultDevelopmentStage(status) {

  switch (status) {

    case APP_STATUS.AVAILABLE:

      return APP_DEVELOPMENT_STAGE.READY;

    case APP_STATUS.DEVELOPMENT:

      return APP_DEVELOPMENT_STAGE.DEVELOPMENT;

    case APP_STATUS.DISABLED:

      return APP_DEVELOPMENT_STAGE.RESERVED;

    default:

      return APP_DEVELOPMENT_STAGE.PLANNED;

  }

}

// --------------------------------------------------
// Dependency declarations
// --------------------------------------------------

function normalizeDependencyList(value, field) {

  const items = normalizeStringList(

    value ?? [],

    field

  );

  return Object.freeze(

    items.map(validateId)

  );

}

function normalizeDependencies(value, appId) {

  const source = normalizeObject(

    value,

    "dependencies"

  );

  const requiredApps = normalizeDependencyList(

    source.requiredApps,

    "dependencies.requiredApps"

  );

  const optionalApps = normalizeDependencyList(

    source.optionalApps,

    "dependencies.optionalApps"

  );

  if (

    requiredApps.includes(appId) ||

    optionalApps.includes(appId)

  ) {

    throw new RegistryError(

      "An application cannot depend on itself.",

      "SELF_DEPENDENCY"

    );

  }

  if (

    requiredApps.some(

      id => optionalApps.includes(id)

    )

  ) {

    throw new RegistryError(

      "A dependency cannot be both required and optional.",

      "DUPLICATE_DEPENDENCY"

    );

  }

  return freezeDeep({

    ...source,

    requiredApps,

    optionalApps,

    services: normalizeStringList(

      source.services ?? [],

      "dependencies.services"

    )

  });

}

// --------------------------------------------------
// Navigation declarations
// --------------------------------------------------

function validateRouteId(value) {

  if (

    typeof value !== "string" ||

    !/^[a-z][a-z0-9-]*$/.test(value)

  ) {

    throw new RegistryError(

      `Invalid navigation route: ${value}`,

      "INVALID_ROUTE"

    );

  }

  return value;

}

function normalizeNavigation(value) {

  const source = normalizeObject(

    value,

    "navigation"

  );

  const rawRoutes = source.routes ?? [];

  if (!Array.isArray(rawRoutes)) {

    throw new RegistryError(

      "Navigation routes must be an array.",

      "INVALID_NAVIGATION"

    );

  }

  const ids = new Set();

  const routes = rawRoutes.map(item => {

    const route = typeof item === "string"

      ? { id: item }

      : normalizeObject(item, "navigation.route");

    const id = validateRouteId(route.id);

    if (ids.has(id)) {

      throw new RegistryError(

        `Duplicate navigation route: ${id}`,

        "DUPLICATE_ROUTE"

      );

    }

    ids.add(id);

    return freezeDeep({

      ...route,

      id,

      title: normalizeText(

        route.title,

        "navigation.route.title",

        id

      ),

      visible: route.visible !== false,

      parameters: normalizeStringList(

        route.parameters ?? [],

        "navigation.route.parameters"

      )

    });

  });

  const defaultRoute = source.defaultRoute ?? null;

  if (

    defaultRoute !== null &&

    !ids.has(defaultRoute)

  ) {

    throw new RegistryError(

      "Default navigation route is not registered.",

      "INVALID_DEFAULT_ROUTE"

    );

  }

  return freezeDeep({

    ...source,

    defaultRoute,

    routes

  });

}

// --------------------------------------------------
// Data declarations
// --------------------------------------------------

function normalizeDataDefinition(value) {

  const source = normalizeObject(

    value,

    "data"

  );

  const visibility = source.visibility ?? "private";

  if (

    !["private", "public", "mixed"]

      .includes(visibility)

  ) {

    throw new RegistryError(

      "Invalid application data visibility.",

      "INVALID_VISIBILITY"

    );

  }

  return freezeDeep({

    ...source,

    schemaVersion: normalizePositiveInteger(

      source.schemaVersion,

      1,

      "data.schemaVersion"

    ),

    visibility,

    stores: normalizeStringList(

      source.stores ?? [],

      "data.stores"

    ),

    preserveHistory:

      source.preserveHistory !== false,

    preserveUnknownFields:

      source.preserveUnknownFields !== false,

    supportsExport:

      source.supportsExport === true,

    supportsImport:

      source.supportsImport === true

  });

}

// --------------------------------------------------
// Integration declarations
// --------------------------------------------------

function normalizeIntegrations(value) {

  const source = normalizeObject(

    value,

    "integrations"

  );

  return freezeDeep({

    ...source,

    quickCapture:

      source.quickCapture === true,

    globalSearch:

      source.globalSearch === true,

    notifications:

      source.notifications === true,

    calendar:

      source.calendar === true,

    notes:

      source.notes === true,

    compass:

      source.compass === true,

    timers:

      source.timers === true,

    history:

      source.history === true,

    offline:

      source.offline === true,

    synchronization:

      source.synchronization === true,

    diagnostics:

      source.diagnostics === true,

    sources: normalizeStringList(

      source.sources ?? [],

      "integrations.sources"

    )

  });

}

// --------------------------------------------------
// Normalize application manifest
// --------------------------------------------------

function normalizeManifest(manifest) {

  if (

    !manifest ||

    typeof manifest !== "object" ||

    Array.isArray(manifest)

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

  const status = normalizeEnum(

    manifest.status || APP_STATUS.PLANNED,

    APP_STATUS,

    APP_STATUS.PLANNED,

    "status"

  );

  const developmentStage = normalizeEnum(

    manifest.developmentStage,

    APP_DEVELOPMENT_STAGE,

    getDefaultDevelopmentStage(status),

    "development stage"

  );

  const lifecycle = normalizeEnum(

    manifest.lifecycle,

    APP_LIFECYCLE,

    APP_LIFECYCLE.ACTIVE,

    "lifecycle"

  );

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

  return freezeDeep({

    // Preserve additional declarative metadata.

    ...clone(manifest),

    // Identity

    id,

    name: manifest.name.trim(),

    shortName: normalizeText(

      manifest.shortName || manifest.name,

      "shortName"

    ),

    description: normalizeText(

      manifest.description,

      "description"

    ),

    version: normalizeText(

      manifest.version || "1.0.0",

      "version"

    ),

    category,

    // Appearance

    icon: normalizeText(

      manifest.icon || "app-window",

      "icon"

    ),

    color:

      manifest.color || null,

    // Availability

    profiles: Object.freeze(profiles),

    status,

    developmentStage,

    lifecycle,

    // Entry point

    entry,

    // Search

    keywords: normalizeStringList(

      manifest.keywords ?? [],

      "keywords"

    ),

    // Desktop

    desktop: {

      ...normalizeObject(

        manifest.desktop,

        "desktop"

      ),

      kind: normalizeEnum(

        manifest.desktop?.kind,

        {

          APPLICATION: "application",

          TOOL: "tool"

        },

        "application",

        "desktop.kind"

      ),

      visible:

        manifest.desktop?.visible !== false,

      pinned:

        manifest.desktop?.pinned === true,

      order:

        Number.isFinite(manifest.desktop?.order)

          ? manifest.desktop.order

          : 100

    },

    // Dock

    dock: {

      ...normalizeObject(

        manifest.dock,

        "dock"

      ),

      pinned:

        manifest.dock?.pinned === true,

      order:

        Number.isFinite(manifest.dock?.order)

          ? manifest.dock.order

          : 100

    },

    // Window preferences

    window: {

      ...normalizeObject(

        manifest.window,

        "window"

      ),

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

    },

    // Existing system integration

    capabilities: normalizeStringList(

      manifest.capabilities ?? [],

      "capabilities"

    ),

    commands: normalizeStringList(

      manifest.commands ?? [],

      "commands"

    ),

    widgets: normalizeStringList(

      manifest.widgets ?? [],

      "widgets"

    ),

    // Architecture extensions

    dependencies: normalizeDependencies(

      manifest.dependencies,

      id

    ),

    navigation: normalizeNavigation(

      manifest.navigation

    ),

    data: normalizeDataDefinition(

      manifest.data

    ),

    integrations: normalizeIntegrations(

      manifest.integrations

    ),

    metadata: normalizeObject(

      manifest.metadata,

      "metadata"

    )

  });

}

// --------------------------------------------------
// Dependency graph validation
// --------------------------------------------------

function validateDependencyGraph(registryMap) {

  const visiting = new Set();

  const visited = new Set();

  function visit(appId, path = []) {

    if (visiting.has(appId)) {

      throw new RegistryError(

        `Circular application dependency: ${

          [...path, appId].join(" -> ")

        }`,

        "CIRCULAR_DEPENDENCY"

      );

    }

    if (visited.has(appId)) {

      return;

    }

    const app = registryMap.get(appId);

    // Forward references are permitted.
    // Missing dependencies block application opening.

    if (!app) {

      return;

    }

    visiting.add(appId);

    for (const dependencyId of

      app.dependencies.requiredApps

    ) {

      visit(

        dependencyId,

        [...path, appId]

      );

    }

    visiting.delete(appId);

    visited.add(appId);

  }

  for (const appId of registryMap.keys()) {

    visit(appId);

  }

  return true;

}

// --------------------------------------------------
// Registry events
// --------------------------------------------------

function emitRegistryChanged(

  reason,

  appIds = []

) {

  if (EVENTS.APP_REGISTRY_CHANGED) {

    emit(EVENTS.APP_REGISTRY_CHANGED, {

      reason,

      appIds: [...appIds],

      revision: registryRevision,

      total: applications.size

    });

  }

}

// --------------------------------------------------
// Register application
// --------------------------------------------------

export function registerApp(manifest) {

  return registerApps([manifest])[0];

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

  const next = new Map(applications);

  for (const app of normalized) {

    if (next.has(app.id)) {

      throw new RegistryError(

        `Duplicate application: ${app.id}`,

        "DUPLICATE_APP"

      );

    }

    next.set(app.id, app);

  }

  // Validate the complete proposed registry
  // before changing any existing state.

  validateDependencyGraph(next);

  for (const app of normalized) {

    applications.set(app.id, app);

  }

  if (normalized.length > 0) {

    registryRevision++;

  }

  for (const app of normalized) {

    emit(EVENTS.APP_REGISTERED, {

      appId: app.id,

      app

    });

  }

  if (normalized.length > 0) {

    emitRegistryChanged(

      "applications-registered",

      normalized.map(app => app.id)

    );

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

export function getRegistryRevision() {

  return registryRevision;

}

// --------------------------------------------------
// Application availability
// --------------------------------------------------

function getBaseAvailability(app, profileId) {

  if (!app) {

    return {

      available: false,

      reason: "APP_NOT_FOUND"

    };

  }

  if (!isValidProfile(profileId)) {

    return {

      available: false,

      reason: "PROFILE_UNAVAILABLE"

    };

  }

  if (

    !isAvailableForProfile(

      app.profiles,

      profileId

    )

  ) {

    return {

      available: false,

      reason: "PROFILE_NOT_ALLOWED"

    };

  }

  if (app.status !== APP_STATUS.AVAILABLE) {

    return {

      available: false,

      reason: "APP_NOT_AVAILABLE"

    };

  }

  if (app.lifecycle === APP_LIFECYCLE.PAUSED) {

    return {

      available: false,

      reason: "APP_PAUSED"

    };

  }

  if (app.lifecycle === APP_LIFECYCLE.ARCHIVED) {

    return {

      available: false,

      reason: "APP_ARCHIVED"

    };

  }

  if (!app.entry) {

    return {

      available: false,

      reason: "ENTRY_REQUIRED"

    };

  }

  return {

    available: true,

    reason: null

  };

}

function resolveAvailability(

  appId,

  profileId,

  visited = new Set()

) {

  const app = getApp(appId);

  const base = getBaseAvailability(

    app,

    profileId

  );

  if (!base.available) {

    return base;

  }

  if (visited.has(appId)) {

    return {

      available: false,

      reason: "CIRCULAR_DEPENDENCY"

    };

  }

  const path = new Set(visited);

  path.add(appId);

  for (const dependencyId of

    app.dependencies.requiredApps

  ) {

    const result = resolveAvailability(

      dependencyId,

      profileId,

      path

    );

    if (!result.available) {

      return {

        available: false,

        reason: "DEPENDENCY_UNAVAILABLE",

        dependencyId,

        dependencyReason: result.reason

      };

    }

  }

  return {

    available: true,

    reason: null

  };

}

export function getAppAvailability(

  appId,

  profileId = getActiveProfileId()

) {

  return {

    appId,

    profileId,

    ...resolveAvailability(

      appId,

      profileId

    )

  };

}

export function canOpenApp(

  appId,

  profileId = getActiveProfileId()

) {

  return getAppAvailability(

    appId,

    profileId

  ).available;

}

// --------------------------------------------------
// Dependency inspection
// --------------------------------------------------

export function getAppDependencies(

  appId,

  profileId = getActiveProfileId()

) {

  const app = getApp(appId);

  if (!app) {

    return null;

  }

  function describe(id) {

    const dependency = getApp(id);

    return {

      appId: id,

      registered: Boolean(dependency),

      status: dependency?.status ?? null,

      ...getAppAvailability(id, profileId)

    };

  }

  return {

    appId,

    required: app.dependencies.requiredApps

      .map(describe),

    optional: app.dependencies.optionalApps

      .map(describe),

    services: [...app.dependencies.services]

  };

}

export function getDependentApps(

  appId,

  { includeOptional = false } = {}

) {

  return getAllApps().filter(app =>

    app.dependencies.requiredApps.includes(appId) ||

    (

      includeOptional &&

      app.dependencies.optionalApps.includes(appId)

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

    includeDevelopment = false,

    includeDisabled = false,

    includeHidden = false,

    includePaused = false,

    includeArchived = false,

    includeUnavailable = false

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

    if (

      app.status === APP_STATUS.DISABLED &&

      !includeDisabled

    ) {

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

    if (

      app.lifecycle === APP_LIFECYCLE.HIDDEN &&

      !includeHidden

    ) {

      return false;

    }

    if (

      app.lifecycle === APP_LIFECYCLE.PAUSED &&

      !includePaused

    ) {

      return false;

    }

    if (

      app.lifecycle === APP_LIFECYCLE.ARCHIVED &&

      !includeArchived

    ) {

      return false;

    }

    if (

      app.status === APP_STATUS.AVAILABLE &&

      (

        app.lifecycle === APP_LIFECYCLE.ACTIVE ||

        app.lifecycle === APP_LIFECYCLE.HIDDEN

      ) &&

      !includeUnavailable &&

      !canOpenApp(app.id, profileId)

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

    ...options

  } = {}

) {

  const normalizedQuery = String(query)

    .normalize("NFKC")

    .trim()

    .toLowerCase();

  const apps = getAppsForProfile(

    profileId,

    options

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

    ]

      .join(" ")

      .normalize("NFKC")

      .toLowerCase();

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
// Navigation lookup
// --------------------------------------------------

export function getAppRoutes(

  appId,

  { includeHidden = false } = {}

) {

  const app = getApp(appId);

  if (!app) {

    return [];

  }

  return app.navigation.routes

    .filter(route =>

      includeHidden || route.visible

    )

    .map(clone);

}

export function getAppRoute(

  appId,

  routeId

) {

  const app = getApp(appId);

  const route = app?.navigation.routes.find(

    item => item.id === routeId

  );

  return route

    ? clone(route)

    : null;

}

export function getDefaultAppRoute(appId) {

  return getApp(appId)

    ?.navigation.defaultRoute ?? null;

}

// --------------------------------------------------
// Navigation request validation
// --------------------------------------------------

export function resolveAppNavigation(

  appId,

  {

    profileId = getActiveProfileId(),

    route = null,

    parameters = {}

  } = {}

) {

  const availability = getAppAvailability(

    appId,

    profileId

  );

  if (!availability.available) {

    throw new RegistryError(

      `Application unavailable: ${appId}`,

      availability.reason

    );

  }

  const app = getApp(appId);

  const resolvedRoute =

    route ?? app.navigation.defaultRoute;

  const normalizedParameters = normalizeObject(

    parameters,

    "navigation.parameters"

  );

  if (resolvedRoute !== null) {

    const definition = getAppRoute(

      appId,

      resolvedRoute

    );

    if (!definition) {

      throw new RegistryError(

        `Unknown application route: ${resolvedRoute}`,

        "ROUTE_NOT_FOUND"

      );

    }

    for (const key of

      Object.keys(normalizedParameters)

    ) {

      if (!definition.parameters.includes(key)) {

        throw new RegistryError(

          `Unsupported route parameter: ${key}`,

          "INVALID_ROUTE_PARAMETER"

        );

      }

    }

  } else if (

    Object.keys(normalizedParameters).length > 0

  ) {

    throw new RegistryError(

      "Navigation parameters require a route.",

      "ROUTE_REQUIRED"

    );

  }

  return freezeDeep({

    appId,

    profileId,

    route: resolvedRoute,

    parameters: normalizedParameters

  });

}

// --------------------------------------------------
// Integration discovery
// --------------------------------------------------

export function getAppsWithCapability(

  capability,

  profileId = getActiveProfileId()

) {

  return getAppsForProfile(profileId)

    .filter(app =>

      app.capabilities.includes(capability)

    );

}

export function getAppsWithIntegration(

  integration,

  profileId = getActiveProfileId()

) {

  return getAppsForProfile(profileId)

    .filter(app =>

      Object.hasOwn(

        app.integrations,

        integration

      ) &&

      app.integrations[integration] === true

    );

}

export function getAppDataDefinition(appId) {

  const app = getApp(appId);

  return app

    ? clone(app.data)

    : null;

}

// --------------------------------------------------
// Runtime state
// --------------------------------------------------

// Runtime information is transient.
// It never replaces the manifest's availability,
// development stage or lifecycle.

function getRuntimeKey(appId, profileId) {

  return `${profileId}:${appId}`;

}

export function getAppRuntimeState(

  appId,

  profileId = getActiveProfileId()

) {

  if (

    !hasApp(appId) ||

    !hasProfile(profileId)

  ) {

    return null;

  }

  const key = getRuntimeKey(

    appId,

    profileId

  );

  return clone(

    runtimeStates.get(key) || {

      appId,

      profileId,

      status: APP_RUNTIME_STATUS.IDLE,

      errorCode: null,

      updatedAt: null

    }

  );

}

export function setAppRuntimeState(

  appId,

  status,

  {

    profileId = getActiveProfileId(),

    errorCode = null

  } = {}

) {

  if (!hasApp(appId)) {

    throw new RegistryError(

      `Application not found: ${appId}`,

      "APP_NOT_FOUND"

    );

  }

  if (!hasProfile(profileId)) {

    throw new RegistryError(

      `Unknown profile: ${profileId}`,

      "INVALID_PROFILE"

    );

  }

  const normalizedStatus = normalizeEnum(

    status,

    APP_RUNTIME_STATUS,

    APP_RUNTIME_STATUS.IDLE,

    "runtime status"

  );

  if (

    [

      APP_RUNTIME_STATUS.LOADING,

      APP_RUNTIME_STATUS.RUNNING

    ].includes(normalizedStatus) &&

    !canOpenApp(appId, profileId)

  ) {

    throw new RegistryError(

      "Unavailable application cannot enter runtime.",

      "APP_UNAVAILABLE"

    );

  }

  const previous = getAppRuntimeState(

    appId,

    profileId

  );

  const state = freezeDeep({

    appId,

    profileId,

    status: normalizedStatus,

    errorCode:

      normalizedStatus === APP_RUNTIME_STATUS.ERROR

        ? normalizeText(

            errorCode,

            "errorCode",

            "APP_RUNTIME_ERROR"

          ).slice(0, 100)

        : null,

    updatedAt: new Date().toISOString()

  });

  runtimeStates.set(

    getRuntimeKey(appId, profileId),

    state

  );

  if (EVENTS.APP_RUNTIME_CHANGED) {

    emit(EVENTS.APP_RUNTIME_CHANGED, {

      appId,

      profileId,

      previous,

      state: clone(state)

    });

  }

  return clone(state);

}

export function clearAppRuntimeState(

  appId,

  profileId = getActiveProfileId()

) {

  return setAppRuntimeState(

    appId,

    APP_RUNTIME_STATUS.IDLE,

    { profileId }

  );

}

// --------------------------------------------------
// Registry diagnostics
// --------------------------------------------------

export function getRegistryDiagnostics(

  profileId = getActiveProfileId()

) {

  const apps = getAllApps();

  const missingDependencies = [];

  const unavailableDependencies = [];

  for (const app of apps) {

    for (const dependencyId of

      app.dependencies.requiredApps

    ) {

      if (!hasApp(dependencyId)) {

        missingDependencies.push({

          appId: app.id,

          dependencyId

        });

      }

    }

    if (

      app.status === APP_STATUS.AVAILABLE &&

      isAvailableForProfile(

        app.profiles,

        profileId

      )

    ) {

      const availability = getAppAvailability(

        app.id,

        profileId

      );

      if (

        availability.reason ===

        "DEPENDENCY_UNAVAILABLE"

      ) {

        unavailableDependencies.push(

          availability

        );

      }

    }

  }

  const byStatus = Object.fromEntries(

    Object.values(APP_STATUS).map(status => [

      status,

      apps.filter(app =>

        app.status === status

      ).length

    ])

  );

  const byLifecycle = Object.fromEntries(

    Object.values(APP_LIFECYCLE).map(status => [

      status,

      apps.filter(app =>

        app.lifecycle === status

      ).length

    ])

  );

  const byDevelopmentStage = Object.fromEntries(

    Object.values(APP_DEVELOPMENT_STAGE)

      .map(stage => [

        stage,

        apps.filter(app =>

          app.developmentStage === stage

        ).length

      ])

  );

  return {

    revision: registryRevision,

    profileId,

    total: apps.length,

    visible: getAppsForProfile(profileId).length,

    openable: apps.filter(app =>

      canOpenApp(app.id, profileId)

    ).length,

    byStatus,

    byLifecycle,

    byDevelopmentStage,

    missingDependencies,

    unavailableDependencies,

    dependencyGraphValid:

      validateDependencyGraph(applications),

    runtimeStates:

      [...runtimeStates.values()].map(clone)

  };

}

// --------------------------------------------------
// Registry export
// --------------------------------------------------

// Declarative inventory only.
// Does not export application data or credentials.

export function exportRegistry() {

  return {

    format: "dual-application-registry",

    version: 1,

    revision: registryRevision,

    exportedAt: new Date().toISOString(),

    applications: getAllApps().map(clone)

  };

}

// --------------------------------------------------
// Public interface
// --------------------------------------------------

export const registry = Object.freeze({

  // Existing API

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

  searchApps,

  // Availability and dependencies

  getAppAvailability,

  getAppDependencies,

  getDependentApps,

  getRegistryRevision,

  // Navigation

  getAppRoutes,

  getAppRoute,

  getDefaultAppRoute,

  resolveAppNavigation,

  // Integrations

  getAppsWithCapability,

  getAppsWithIntegration,

  getAppDataDefinition,

  // Runtime

  getAppRuntimeState,

  setAppRuntimeState,

  clearAppRuntimeState,

  // Diagnostics and export

  getRegistryDiagnostics,

  exportRegistry

});

export default registry;
