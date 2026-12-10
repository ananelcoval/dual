// ==================================================
// DUAL. — Application Appearance Service
// Version 1.0.0
// ==================================================

import CONFIG from "./config.js";

import {
  getActiveProfileId,
  hasProfile
} from "./profiles.js";

import { storage } from "./storage.js";


// --------------------------------------------------
// Configuration
// --------------------------------------------------

const SETTINGS =
  CONFIG.applicationAppearance;

const STORAGE_KEY =
  SETTINGS.storageKey;

const SCHEMA_VERSION =
  SETTINGS.schemaVersion;

export const APPLICATION_APPEARANCE_VERSION =
  "1.0.0";

export const APPLICATION_APPEARANCE_EVENT =
  "dual:application-appearance-changed";

export const PALETTE_FIELDS = Object.freeze([

  "accent",
  "background",
  "surface",
  "text"

]);

export const APPEARANCE_MODES = Object.freeze({

  INHERIT: "inherit",

  PROFILE: "profile",

  BRAND: "brand"

});


// --------------------------------------------------
// Runtime state
// --------------------------------------------------

let initialized = false;

let initializationPromise = null;

let revision = 0;

let state = null;

let operationQueue = Promise.resolve();

let pendingOperations = 0;

const subscribers = new Set();


// --------------------------------------------------
// Errors
// --------------------------------------------------

export class ApplicationAppearanceError extends Error {

  constructor(

    message,

    code = "APPLICATION_APPEARANCE_ERROR"

  ) {

    super(message);

    this.name = "ApplicationAppearanceError";

    this.code = code;

  }

}


// --------------------------------------------------
// Helpers
// --------------------------------------------------

function clone(value) {

  return structuredClone(value);

}

function isRecord(value) {

  return Boolean(

    value &&

    typeof value === "object" &&

    !Array.isArray(value) &&

    (

      Object.getPrototypeOf(value) === Object.prototype ||

      Object.getPrototypeOf(value) === null

    )

  );

}

function validateProfile(profileId) {

  if (

    !SETTINGS.profiles.includes(profileId) ||

    !hasProfile(profileId)

  ) {

    throw new ApplicationAppearanceError(

      "Unknown application appearance profile.",

      "INVALID_PROFILE"

    );

  }

  return profileId;

}

function validateAppId(appId) {

  if (

    typeof appId !== "string" ||

    !/^[a-z][a-z0-9-]*$/.test(appId) ||

    [

      "constructor",

      "prototype",

      "__proto__"

    ].includes(appId)

  ) {

    throw new ApplicationAppearanceError(

      "Invalid application ID.",

      "INVALID_APP_ID"

    );

  }

  return appId;

}

function normalizeColor(value) {

  if (

    typeof value !== "string" ||

    !/^#[0-9a-fA-F]{6}$/.test(value.trim())

  ) {

    throw new ApplicationAppearanceError(

      "Application colors must use six-digit HEX values.",

      "INVALID_COLOR"

    );

  }

  return value.trim().toUpperCase();

}

function normalizeMode(value) {

  if (

    !Object.values(APPEARANCE_MODES)
      .includes(value)

  ) {

    throw new ApplicationAppearanceError(

      "Invalid application appearance mode.",

      "INVALID_MODE"

    );

  }

  return value;

}

function requireInitialized() {

  if (!initialized || !state) {

    throw new ApplicationAppearanceError(

      "Application appearance is not initialized.",

      "NOT_INITIALIZED"

    );

  }

}


// --------------------------------------------------
// Factory definitions
// --------------------------------------------------

export function getFactoryDefinition(appId) {

  validateAppId(appId);

  const applications =
    SETTINGS.applications ?? {};

  if (!Object.hasOwn(applications, appId)) {

    return {

      appId,

      mode: APPEARANCE_MODES.INHERIT,

      palettes: {}

    };

  }

  return {

    appId,

    ...clone(applications[appId])

  };

}

export function getFactoryPalette(

  appId,

  profileId = getActiveProfileId()

) {

  validateProfile(profileId);

  const definition =
    getFactoryDefinition(appId);

  return clone(

    definition.palettes?.[profileId] ?? {}

  );

}

export function getConfiguredApplications() {

  return Object.keys(

    SETTINGS.applications ?? {}

  ).map(getFactoryDefinition);

}


// --------------------------------------------------
// Palette validation
// --------------------------------------------------

function normalizePalette(

  value,

  { preserveUnknown = true } = {}

) {

  if (!isRecord(value)) {

    throw new ApplicationAppearanceError(

      "Invalid application palette.",

      "INVALID_PALETTE"

    );

  }

  const result = preserveUnknown

    ? clone(value)

    : {};

  for (const field of PALETTE_FIELDS) {

    if (!Object.hasOwn(value, field)) {

      continue;

    }

    if (value[field] === null) {

      delete result[field];

      continue;

    }

    result[field] = normalizeColor(

      value[field]

    );

  }

  return result;

}

function normalizeOverride(value) {

  if (!isRecord(value)) {

    throw new ApplicationAppearanceError(

      "Invalid application appearance override.",

      "INVALID_OVERRIDE"

    );

  }

  const result = clone(value);

  if (value.mode != null) {

    result.mode =
      normalizeMode(value.mode);

  } else {

    delete result.mode;

  }

  result.palette = normalizePalette(

    value.palette ?? {}

  );

  return result;

}


// --------------------------------------------------
// Persistent document
// --------------------------------------------------

function createDefaultState() {

  return {

    schemaVersion: SCHEMA_VERSION,

    profiles: {}

  };

}

function normalizeState(value) {

  if (value == null) {

    return createDefaultState();

  }

  if (

    !isRecord(value) ||

    value.schemaVersion !== SCHEMA_VERSION ||

    !isRecord(value.profiles)

  ) {

    throw new ApplicationAppearanceError(

      "Unsupported application appearance document.",

      "INVALID_SCHEMA"

    );

  }

  const result = clone(value);

  for (const profileId of SETTINGS.profiles) {

    if (

      !Object.hasOwn(

        result.profiles,

        profileId

      )

    ) {

      continue;

    }

    const profile =
      result.profiles[profileId];

    if (

      !isRecord(profile) ||

      !isRecord(profile.applications)

    ) {

      throw new ApplicationAppearanceError(

        "Invalid profile appearance document.",

        "INVALID_PROFILE_DATA"

      );

    }

    for (

      const [appId, override] of

      Object.entries(profile.applications)

    ) {

      validateAppId(appId);

      profile.applications[appId] =
        normalizeOverride(override);

    }

  }

  return result;

}

function ensureProfileDocument(

  document,

  profileId

) {

  if (

    !Object.hasOwn(

      document.profiles,

      profileId

    )

  ) {

    document.profiles[profileId] = {

      applications: {}

    };

  }

  return document.profiles[profileId];

}

function readOverride(

  document,

  appId,

  profileId

) {

  const applications =

    document?.profiles?.[profileId]
      ?.applications;

  if (

    !applications ||

    !Object.hasOwn(applications, appId)

  ) {

    return null;

  }

  return applications[appId];

}


// --------------------------------------------------
// Change subscriptions
// --------------------------------------------------

export function subscribeApplicationAppearance(

  callback

) {

  if (typeof callback !== "function") {

    throw new TypeError(

      "Application appearance subscriber must be a function."

    );

  }

  subscribers.add(callback);

  return () => subscribers.delete(callback);

}

function notifyChanged({

  reason,

  appId = null,

  profileId = null

}) {

  const event = Object.freeze({

    reason,

    appId,

    profileId,

    revision

  });

  for (const callback of [...subscribers]) {

    try {

      const result = callback(event);

      if (result?.then) {

        Promise.resolve(result).catch(error => {

          console.error(

            "Application appearance subscriber error:",

            error

          );

        });

      }

    } catch (error) {

      console.error(

        "Application appearance subscriber error:",

        error

      );

    }

  }

  return event;

}


// --------------------------------------------------
// Storage
// --------------------------------------------------

async function readPersistentState() {

  const record = await storage.readRecord(

    STORAGE_KEY,

    {

      provider: SETTINGS.storageProvider,

      scope: SETTINGS.storageScope

    }

  );

  const normalized = normalizeState(

    record?.data ?? null

  );

  return {

    document: normalized,

    revision: record?.revision ?? 0

  };

}

async function persistState(

  document,

  expectedRevision

) {

  const normalized =
    normalizeState(document);

  const saved = await storage.write(

    STORAGE_KEY,

    normalized,

    {

      provider: SETTINGS.storageProvider,

      scope: SETTINGS.storageScope,

      schemaVersion: SCHEMA_VERSION,

      expectedRevision

    }

  );

  // Update runtime state only after storage
  // confirms the write.

  state = normalized;

  revision = saved.revision;

  return clone(state);

}


// --------------------------------------------------
// Initialization
// --------------------------------------------------

export async function initializeApplicationAppearance() {

  if (initialized) {

    return getApplicationAppearanceState();

  }

  if (!initializationPromise) {

    initializationPromise = (async () => {

      const saved =
        await readPersistentState();

      state = saved.document;

      revision = saved.revision;

      initialized = true;

      return getApplicationAppearanceState();

    })().finally(() => {

      initializationPromise = null;

    });

  }

  return initializationPromise;

}


// --------------------------------------------------
// Serialized writes
// --------------------------------------------------

function enqueue(operation) {

  pendingOperations++;

  const result = operationQueue.then(

    async () => {

      await initializeApplicationAppearance();

      return operation();

    }

  );

  operationQueue = result.catch(() => {});

  return result.finally(() => {

    pendingOperations--;

  });

}


// --------------------------------------------------
// Effective appearance lookup
// --------------------------------------------------

export function getApplicationAppearance(

  appId,

  profileId = getActiveProfileId()

) {

  validateAppId(appId);

  validateProfile(profileId);

  const definition =
    getFactoryDefinition(appId);

  const factoryPalette =
    getFactoryPalette(appId, profileId);

  const override = readOverride(

    state,

    appId,

    profileId

  );

  const mode =

    override?.mode ??

    definition.mode ??

    SETTINGS.defaultMode ??

    APPEARANCE_MODES.INHERIT;

  const palette =

    mode === APPEARANCE_MODES.INHERIT

      ? {}

      : {

          ...factoryPalette,

          ...clone(override?.palette ?? {})

        };

  return {

    appId,

    profileId,

    mode,

    palette,

    factoryPalette,

    customized: Boolean(override),

    override: override

      ? clone(override)

      : null

  };

}

export function getApplicationOverride(

  appId,

  profileId = getActiveProfileId()

) {

  validateAppId(appId);

  validateProfile(profileId);

  const override = readOverride(

    state,

    appId,

    profileId

  );

  return override

    ? clone(override)

    : null;

}


// --------------------------------------------------
// Update application palette
// --------------------------------------------------

export function setApplicationPalette(

  appId,

  changes,

  {

    profileId = getActiveProfileId()

  } = {}

) {

  validateAppId(appId);

  validateProfile(profileId);

  if (!isRecord(changes)) {

    throw new ApplicationAppearanceError(

      "Invalid palette changes.",

      "INVALID_PALETTE"

    );

  }

  const patch = {};

  for (

    const [field, value] of

    Object.entries(changes)

  ) {

    if (!PALETTE_FIELDS.includes(field)) {

      throw new ApplicationAppearanceError(

        `Unsupported palette field: ${field}`,

        "INVALID_FIELD"

      );

    }

    patch[field] = value === null

      ? null

      : normalizeColor(value);

  }

  return enqueue(async () => {

    const latest =
      await readPersistentState();

    const next = latest.document;

    const profile = ensureProfileDocument(

      next,

      profileId

    );

    const previous = readOverride(

      next,

      appId,

      profileId

    ) ?? {

      palette: {}

    };

    const palette = {

      ...previous.palette

    };

    for (

      const [field, value] of

      Object.entries(patch)

    ) {

      if (value === null) {

        delete palette[field];

      } else {

        palette[field] = value;

      }

    }

    const definition =
      getFactoryDefinition(appId);

    const mode =

      previous.mode &&

      previous.mode !== APPEARANCE_MODES.INHERIT

        ? previous.mode

        : definition.mode === APPEARANCE_MODES.BRAND

          ? APPEARANCE_MODES.BRAND

          : APPEARANCE_MODES.PROFILE;

    profile.applications[appId] = {

      ...previous,

      mode,

      palette,

      updatedAt: new Date().toISOString()

    };

    await persistState(

      next,

      latest.revision

    );

    notifyChanged({

      reason: "palette-updated",

      appId,

      profileId

    });

    return getApplicationAppearance(

      appId,

      profileId

    );

  });

}


// --------------------------------------------------
// Change appearance mode
// --------------------------------------------------

export function setApplicationAppearanceMode(

  appId,

  mode,

  {

    profileId = getActiveProfileId()

  } = {}

) {

  validateAppId(appId);

  validateProfile(profileId);

  const normalizedMode =
    normalizeMode(mode);

  return enqueue(async () => {

    const latest =
      await readPersistentState();

    const next = latest.document;

    const profile = ensureProfileDocument(

      next,

      profileId

    );

    const previous = readOverride(

      next,

      appId,

      profileId

    ) ?? {

      palette: {}

    };

    profile.applications[appId] = {

      ...previous,

      mode: normalizedMode,

      updatedAt: new Date().toISOString()

    };

    await persistState(

      next,

      latest.revision

    );

    notifyChanged({

      reason: "mode-updated",

      appId,

      profileId

    });

    return getApplicationAppearance(

      appId,

      profileId

    );

  });

}


// --------------------------------------------------
// Reset individual application
// --------------------------------------------------

export function resetApplicationAppearance(

  appId,

  {

    profileId = getActiveProfileId(),

    confirmed = false

  } = {}

) {

  validateAppId(appId);

  validateProfile(profileId);

  if (confirmed !== true) {

    throw new ApplicationAppearanceError(

      "Application appearance reset requires confirmation.",

      "CONFIRMATION_REQUIRED"

    );

  }

  return enqueue(async () => {

    const latest =
      await readPersistentState();

    const next = latest.document;

    const applications =

      next.profiles[profileId]
        ?.applications;

    if (

      !applications ||

      !Object.hasOwn(applications, appId)

    ) {

      state = next;

      revision = latest.revision;

      return getApplicationAppearance(

        appId,

        profileId

      );

    }

    delete applications[appId];

    await persistState(

      next,

      latest.revision

    );

    notifyChanged({

      reason: "application-reset",

      appId,

      profileId

    });

    return getApplicationAppearance(

      appId,

      profileId

    );

  });

}


// --------------------------------------------------
// Reset application appearance for a profile
// --------------------------------------------------

export function resetProfileApplicationAppearance(

  {

    profileId = getActiveProfileId(),

    confirmed = false

  } = {}

) {

  validateProfile(profileId);

  if (confirmed !== true) {

    throw new ApplicationAppearanceError(

      "Profile application appearance reset requires confirmation.",

      "CONFIRMATION_REQUIRED"

    );

  }

  return enqueue(async () => {

    const latest =
      await readPersistentState();

    const next = latest.document;

    const profile =
      next.profiles[profileId];

    if (!profile) {

      state = next;

      revision = latest.revision;

      return getApplicationAppearanceState();

    }

    const applications =
      profile.applications;

    // Reset known applications only.
    // Preserve unknown application records.

    for (

      const appId of

      Object.keys(SETTINGS.applications ?? {})

    ) {

      delete applications[appId];

    }

    await persistState(

      next,

      latest.revision

    );

    notifyChanged({

      reason: "profile-reset",

      profileId

    });

    return getApplicationAppearanceState();

  });

}


// --------------------------------------------------
// Reload persisted application appearance
// --------------------------------------------------

export function reloadApplicationAppearance() {

  return enqueue(async () => {

    const saved =
      await readPersistentState();

    state = saved.document;

    revision = saved.revision;

    notifyChanged({

      reason: "appearance-reloaded"

    });

    return getApplicationAppearanceState();

  });

}


// --------------------------------------------------
// State and diagnostics
// --------------------------------------------------

export function getApplicationAppearanceState() {

  return {

    initialized,

    version: APPLICATION_APPEARANCE_VERSION,

    schemaVersion: SCHEMA_VERSION,

    revision,

    pendingOperations,

    enabled: Boolean(

      CONFIG.features.applicationAppearance &&

      SETTINGS.enabled

    ),

    profiles: [...SETTINGS.profiles],

    configuredApplications:

      Object.keys(
        SETTINGS.applications ?? {}
      )

  };

}

export function getApplicationAppearanceDiagnostics() {

  const profileIds =
    SETTINGS.profiles.filter(hasProfile);

  const appIds =
    Object.keys(SETTINGS.applications ?? {});

  return {

    ...getApplicationAppearanceState(),

    subscriberCount:
      subscribers.size,

    customizations: profileIds.map(profileId => {

      const applications =

        state?.profiles?.[profileId]
          ?.applications ?? {};

      return {

        profileId,

        overrideCount:
          Object.keys(applications).length,

        applications: appIds.map(appId => {

          const appearance =
            getApplicationAppearance(

              appId,

              profileId

            );

          return {

            appId,

            mode: appearance.mode,

            customized:
              appearance.customized,

            configuredFields:

              Object.keys(appearance.palette)

          };

        })

      };

    })

  };

}

export function exportApplicationAppearance() {

  requireInitialized();

  return {

    format: "dual-application-appearance",

    version: 1,

    exportedAt: new Date().toISOString(),

    data: clone(state)

  };

}


// --------------------------------------------------
// Public interface
// --------------------------------------------------

export const applicationAppearance =
  Object.freeze({

    version:
      APPLICATION_APPEARANCE_VERSION,

    modes:
      APPEARANCE_MODES,

    paletteFields:
      PALETTE_FIELDS,

    initialize:
      initializeApplicationAppearance,

    reload:
      reloadApplicationAppearance,

    get:
      getApplicationAppearance,

    getFactoryDefinition,

    getFactoryPalette,

    getConfiguredApplications,

    getOverride:
      getApplicationOverride,

    setPalette:
      setApplicationPalette,

    setMode:
      setApplicationAppearanceMode,

    resetApplication:
      resetApplicationAppearance,

    resetProfile:
      resetProfileApplicationAppearance,

    subscribe:
      subscribeApplicationAppearance,

    getState:
      getApplicationAppearanceState,

    getDiagnostics:
      getApplicationAppearanceDiagnostics,

    export:
      exportApplicationAppearance

  });

export default applicationAppearance;
