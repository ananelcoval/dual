
// ==================================================
// DUAL. — Typography Management
// ==================================================

import {
  getActiveProfileId,
  getProfileRecord,
  getProfileIds,
  isValidProfile
} from "./profiles.js";

import { storage } from "./storage.js";

import {
  EVENTS,
  emit,
  on
} from "./events.js";

// --------------------------------------------------
// Configuration
// --------------------------------------------------

const STORAGE_KEY = "appearance/typography";

const SCHEMA_VERSION = 1;

const TYPOGRAPHY_EVENTS = Object.freeze({

  CHANGED:
    EVENTS.TYPOGRAPHY_CHANGED ||
    "dual:typography-changed",

  APPLIED:
    EVENTS.TYPOGRAPHY_APPLIED ||
    "dual:typography-applied"

});

// --------------------------------------------------
// Font library
// --------------------------------------------------

export const FONT_LIBRARY = Object.freeze([

  // Sans serif

  { id: "montserrat", name: "Montserrat",
    category: "sans-serif" },

  { id: "manrope", name: "Manrope",
    category: "sans-serif" },

  { id: "inter", name: "Inter",
    category: "sans-serif" },

  { id: "onest", name: "Onest",
    category: "sans-serif" },

  { id: "golos-text", name: "Golos Text",
    category: "sans-serif" },

  { id: "unbounded", name: "Unbounded",
    category: "sans-serif" },

  { id: "raleway", name: "Raleway",
    category: "sans-serif" },

  { id: "rubik", name: "Rubik",
    category: "sans-serif" },

  // Serif

  { id: "playfair-display", name: "Playfair Display",
    category: "serif" },

  { id: "cormorant-garamond", name: "Cormorant Garamond",
    category: "serif" },

  { id: "prata", name: "Prata",
    category: "serif" },

  { id: "lora", name: "Lora",
    category: "serif" },

  { id: "pt-serif", name: "PT Serif",
    category: "serif" },

  // Handwritten

  { id: "caveat", name: "Caveat",
    category: "cursive" },

  { id: "marck-script", name: "Marck Script",
    category: "cursive" },

  { id: "bad-script", name: "Bad Script",
    category: "cursive" },

  { id: "comforter", name: "Comforter",
    category: "cursive" },

  // Monospace

  { id: "jetbrains-mono", name: "JetBrains Mono",
    category: "monospace" },

  { id: "ibm-plex-mono", name: "IBM Plex Mono",
    category: "monospace" },

  // System fonts

  { id: "arial", name: "Arial",
    category: "sans-serif" },

  { id: "georgia", name: "Georgia",
    category: "serif" },

  { id: "verdana", name: "Verdana",
    category: "sans-serif" },

  { id: "times-new-roman", name: "Times New Roman",
    category: "serif" },

  { id: "courier-new", name: "Courier New",
    category: "monospace" }

].map(font => Object.freeze(font)));

const SYSTEM_FONT_IDS = Object.freeze([

  "arial",

  "georgia",

  "verdana",

  "times-new-roman",

  "courier-new"

]);

// --------------------------------------------------
// Typography roles
// --------------------------------------------------

export const FONT_ROLES = Object.freeze({

  display: Object.freeze({

    label: "Большие заголовки",

    minSize: 30,

    maxSize: 60

  }),

  heading: Object.freeze({

    label: "Заголовки приложений",

    minSize: 16,

    maxSize: 28

  }),

  body: Object.freeze({

    label: "Основной текст",

    minSize: 12,

    maxSize: 20

  }),

  handwritten: Object.freeze({

    label: "Декоративные надписи",

    minSize: 16,

    maxSize: 36

  }),

  mono: Object.freeze({

    label: "Цифры и таймеры",

    minSize: 18,

    maxSize: 40

  })

});

// --------------------------------------------------
// Default settings
// --------------------------------------------------

function freezeSettings(settings) {

  for (const role of Object.keys(FONT_ROLES)) {

    Object.freeze(settings[role]);

  }

  return Object.freeze(settings);

}

export const DEFAULT_TYPOGRAPHY = Object.freeze({

  ananel: freezeSettings({

    display: {

      font: "montserrat",

      size: 46

    },

    heading: {

      font: "manrope",

      size: 20

    },

    body: {

      font: "inter",

      size: 14

    },

    handwritten: {

      font: "caveat",

      size: 26

    },

    mono: {

      font: "jetbrains-mono",

      size: 28

    }

  }),

  milena: freezeSettings({

    display: {

      font: "playfair-display",

      size: 46

    },

    heading: {

      font: "manrope",

      size: 20

    },

    body: {

      font: "inter",

      size: 14

    },

    handwritten: {

      font: "marck-script",

      size: 24

    },

    mono: {

      font: "jetbrains-mono",

      size: 28

    }

  })

});
// --------------------------------------------------
// Desktop hero composition presets
// --------------------------------------------------

export const HERO_PRESETS = Object.freeze({

  "editorial-sans": Object.freeze({
    id: "editorial-sans",
    name: "Editorial Sans",
    titleScale: 1.14,
    titleWeight: 400,
    captionSize: 74,
    captionAngle: -16,
    captionOffsetY: -2,
    captionOffsetRight: 10
    titleOffsetY: 12,
  }),

  "editorial-serif": Object.freeze({
    id: "editorial-serif",
    name: "Editorial Serif",
    titleScale: 1.26,
    titleWeight: 300,
    captionSize: 64,
    captionAngle: -16,
    captionOffsetY: 0,
    captionOffsetRight: 8
    titleOffsetY: 0,
  })

});

const DEFAULT_HERO_PRESETS = Object.freeze({
  ananel: "editorial-sans",
  milena: "editorial-serif"
});

export function getHeroPresets() {
  return Object.values(HERO_PRESETS).map(clone);
}

export function getHeroPreset(
  profileId = getActiveProfileId()
) {

  const baseId = getBaseTypographyId(profileId);

  const presetId =
    DEFAULT_HERO_PRESETS[baseId] ||
    "editorial-sans";

  return clone(HERO_PRESETS[presetId]);

}

export function buildHeroVariables(
  profileId = getActiveProfileId()
) {

  const preset = getHeroPreset(profileId);

  return {
    "--hero-title-offset-y":
      `${preset.titleOffsetY ?? 0}px`,
    
    "--hero-title-scale":
      String(preset.titleScale),
    
    "--hero-title-weight":
      String(preset.titleWeight),

    "--hero-caption-size":
      `${preset.captionSize}px`,

    "--hero-caption-angle":
      `${preset.captionAngle}deg`,

    "--hero-caption-offset-y":
      `${preset.captionOffsetY}px`,

    "--hero-caption-offset-right":
      `${preset.captionOffsetRight}px`
  };

}
// --------------------------------------------------
// State
// --------------------------------------------------

const settings = new Map();

const revisions = new Map();

const storagePayloads = new Map();

const queues = new Map();

let initialized = false;

let initializationPromise = null;

let previewProfileId = null;

let previewSettings = null;

let previewBaseRevision = null;

// --------------------------------------------------
// Errors
// --------------------------------------------------

export class TypographyError extends Error {

  constructor(

    message,

    code = "TYPOGRAPHY_ERROR"

  ) {

    super(message);

    this.name = "TypographyError";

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

    throw new TypographyError(

      `Invalid profile: ${profileId}`,

      "INVALID_PROFILE"

    );

  }

  return profileId;

}

function validateRole(role) {

  if (

    !Object.prototype.hasOwnProperty.call(

      FONT_ROLES,

      role

    )

  ) {

    throw new TypographyError(

      `Invalid font role: ${role}`,

      "INVALID_ROLE"

    );

  }

  return role;

}

function getBaseTypographyId(profileId) {

  validateProfile(profileId);

  const profile = getProfileRecord(profileId);

  const baseId = profile?.theme ?? profileId;

  return Object.hasOwn(

    DEFAULT_TYPOGRAPHY,

    baseId

  )

    ? baseId

    : "ananel";

}

function validateObject(value, field) {

  if (

    !value ||

    typeof value !== "object" ||

    Array.isArray(value) ||

    (

      Object.getPrototypeOf(value) !==

        Object.prototype &&

      Object.getPrototypeOf(value) !== null

    )

  ) {

    throw new TypographyError(

      `Invalid typography object: ${field}`,

      "INVALID_SETTINGS"

    );

  }

  return value;

}

// --------------------------------------------------
// Font lookup
// --------------------------------------------------

export function getFonts(category = null) {

  return FONT_LIBRARY

    .filter(font =>

      category === null ||

      font.category === category

    )

    .map(clone);

}

export function getFont(fontId) {

  const font = FONT_LIBRARY.find(

    item => item.id === fontId

  );

  return font ? clone(font) : null;

}

export function getFontFamily(fontId) {

  const font = getFont(fontId);

  if (!font) {

    throw new TypographyError(

      `Unknown font: ${fontId}`,

      "INVALID_FONT"

    );

  }

  return `"${font.name}", ${font.category}`;

}

// --------------------------------------------------
// Font source metadata
// --------------------------------------------------

export function getFontSource(fontId) {

  const font = getFont(fontId);

  if (!font) {

    throw new TypographyError(

      `Unknown font: ${fontId}`,

      "INVALID_FONT"

    );

  }

  return {

    fontId,

    family: font.name,

    category: font.category,

    source: SYSTEM_FONT_IDS.includes(fontId)

      ? "system"

      : "web",

    fallback: font.category

  };

}

// --------------------------------------------------
// Font availability inspection
// --------------------------------------------------

// Browser font status is informational.
// It does not prove offline availability.

export function getFontAvailability(fontId) {

  const source = getFontSource(fontId);

  const fontSet = document.fonts;

  if (!fontSet) {

    return {

      ...source,

      status: "unknown",

      registeredFaces: 0,

      loadedFaces: 0,

      offlineVerified: false

    };

  }

  const normalizeFamily = value =>

    String(value)

      .replace(/["']/g, "")

      .trim()

      .toLowerCase();

  const faces = [...fontSet].filter(face =>

    normalizeFamily(face.family) ===

    normalizeFamily(source.family)

  );

  const loadedFaces = faces.filter(

    face => face.status === "loaded"

  ).length;

  let status = "unknown";

  if (faces.length > 0) {

    if (loadedFaces === faces.length) {

      status = "loaded";

    } else if (loadedFaces > 0) {

      status = "partially-loaded";

    } else if (

      faces.some(face => face.status === "loading")

    ) {

      status = "loading";

    } else if (

      faces.every(face => face.status === "error")

    ) {

      status = "error";

    } else {

      status = "not-loaded";

    }

  }

  return {

    ...source,

    status,

    registeredFaces: faces.length,

    loadedFaces,

    offlineVerified: false

  };

}

// --------------------------------------------------
// Validation
// --------------------------------------------------

function normalizeRoleSettings(role, value) {

  validateRole(role);

  validateObject(value, role);

  const font = getFont(value.font);

  if (!font) {

    throw new TypographyError(

      `Invalid font for ${role}.`,

      "INVALID_FONT"

    );

  }

  const size = value.size;

  const { minSize, maxSize } = FONT_ROLES[role];

  if (

    !Number.isInteger(size) ||

    size < minSize ||

    size > maxSize

  ) {

    throw new TypographyError(

      `Font size for ${role} must be ` +

      `between ${minSize} and ${maxSize}.`,

      "INVALID_SIZE"

    );

  }

  return {

    ...clone(value),

    font: font.id,

    size

  };

}

function normalizeSettings(value) {

  validateObject(value, "settings");

  const result = clone(value);

  for (const role of Object.keys(FONT_ROLES)) {

    result[role] = normalizeRoleSettings(

      role,

      value[role]

    );

  }

  return result;

}

// --------------------------------------------------
// Default settings
// --------------------------------------------------

export function getDefaultTypography(

  profileId = getActiveProfileId()

) {

  validateProfile(profileId);

  return clone(

    DEFAULT_TYPOGRAPHY[

      getBaseTypographyId(profileId)

    ]

  );

}

// --------------------------------------------------
// Storage
// --------------------------------------------------

async function loadSettings(profileId) {

  validateProfile(profileId);

  const record = await storage.readRecord(

    STORAGE_KEY,

    {

      provider: "local",

      scope: profileId

    }

  );

  const saved = record?.data ?? null;

  let value;

  if (saved === null) {

    value = getDefaultTypography(profileId);

  } else {

    if (saved.schemaVersion !== SCHEMA_VERSION) {

      throw new TypographyError(

        "Unsupported typography format.",

        "INVALID_SCHEMA"

      );

    }

    value = normalizeSettings(saved.settings);

  }

  settings.set(profileId, value);

  revisions.set(

    profileId,

    record?.revision ?? 0

  );

  storagePayloads.set(

    profileId,

    saved === null

      ? {}

      : clone(saved)

  );

  return clone(value);

}

async function saveSettings(profileId, value) {

  const normalized = normalizeSettings(value);

  const payload = {

    ...clone(

      storagePayloads.get(profileId) ?? {}

    ),

    schemaVersion: SCHEMA_VERSION,

    settings: normalized

  };

  const saved = await storage.write(

    STORAGE_KEY,

    payload,

    {

      provider: "local",

      scope: profileId,

      schemaVersion: SCHEMA_VERSION,

      expectedRevision:

        revisions.get(profileId) ?? 0

    }

  );

  settings.set(profileId, normalized);

  storagePayloads.set(

    profileId,

    clone(payload)

  );

  revisions.set(

    profileId,

    saved.revision

  );

  emit(TYPOGRAPHY_EVENTS.CHANGED, {

    profileId,

    settings: clone(normalized),

    revision: saved.revision

  });

  return clone(normalized);

}

// --------------------------------------------------
// Serialize writes
// --------------------------------------------------

function enqueue(profileId, operation) {

  validateProfile(profileId);

  const previous =

    queues.get(profileId) || Promise.resolve();

  const result = previous.then(async () => {

    await initializeTypography();

    if (!settings.has(profileId)) {

      await loadSettings(profileId);

    }

    return operation();

  });

  queues.set(

    profileId,

    result.catch(() => {})

  );

  return result;

}

// --------------------------------------------------
// Get saved settings
// --------------------------------------------------

export function getTypography(

  profileId = getActiveProfileId()

) {

  validateProfile(profileId);

  if (!settings.has(profileId)) {

    throw new TypographyError(

      "Typography is not initialized.",

      "NOT_INITIALIZED"

    );

  }

  return clone(settings.get(profileId));

}

export function getTypographyRevision(

  profileId = getActiveProfileId()

) {

  validateProfile(profileId);

  return revisions.get(profileId) ?? 0;

}

// --------------------------------------------------
// Generate CSS variables
// --------------------------------------------------

export function buildTypographyVariables(value) {

  const normalized = normalizeSettings(value);

  const variables = {};

  for (const role of Object.keys(FONT_ROLES)) {

    const item = normalized[role];

    variables[`--font-${role}`] =

      getFontFamily(item.font);

    variables[`--font-size-${role}`] =

      `${item.size}px`;

  }

  return variables;

}

// --------------------------------------------------
// Preview state
// --------------------------------------------------

function clearPreviewState() {

  previewProfileId = null;

  previewSettings = null;

  previewBaseRevision = null;

}

export function getTypographyPreviewState() {

  if (previewProfileId === null) {

    return null;

  }

  const currentRevision =

    revisions.get(previewProfileId) ?? 0;

  return {

    profileId: previewProfileId,

    settings: clone(previewSettings),

    baseRevision: previewBaseRevision,

    currentRevision,

    stale:

      currentRevision !== previewBaseRevision

  };

}

function assertPreviewCurrent(profileId) {

  if (

    previewProfileId === profileId &&

    previewBaseRevision !==

      (revisions.get(profileId) ?? 0)

  ) {

    throw new TypographyError(

      "Typography changed during preview. Cancel or restart preview before saving.",

      "PREVIEW_CONFLICT"

    );

  }

}

// --------------------------------------------------
// Apply visual settings
// --------------------------------------------------

function applyVisualTypography(

  value,

  {

    profileId = getActiveProfileId(),

    preview = false

  } = {}

) {

  const root = document.documentElement;

  const variables = {
    ...buildTypographyVariables(value),
    ...buildHeroVariables(profileId)
  };

  for (

    const [name, content] of

    Object.entries(variables)

  ) {

    root.style.setProperty(name, content);

  }

  root.dataset.typographyPreview =

    String(preview);

  emit(TYPOGRAPHY_EVENTS.APPLIED, {

    profileId,

    preview

  });

  return clone(value);

}

export function applyTypography(

  profileId = getActiveProfileId()

) {

  const value = getTypography(profileId);

  if (profileId !== getActiveProfileId()) {

    return value;

  }

  clearPreviewState();

  return applyVisualTypography(value, {

    profileId

  });

}

// --------------------------------------------------
// Initialize
// --------------------------------------------------

export async function initializeTypography() {

  if (initialized) {

    const profileId = getActiveProfileId();

    if (!settings.has(profileId)) {

      await loadSettings(profileId);

    }

    return getTypography(profileId);

  }

  if (!initializationPromise) {

    initializationPromise = (async () => {

      for (

        const profileId of

        getProfileIds({

          includeHidden: true

        })

      ) {

        await loadSettings(profileId);

      }

      const activeProfileId =

        getActiveProfileId();

      if (!settings.has(activeProfileId)) {

        await loadSettings(activeProfileId);

      }

      const value = applyTypography();

      initialized = true;

      return value;

    })().finally(() => {

      initializationPromise = null;

    });

  }

  return initializationPromise;

}

// --------------------------------------------------
// Merge partial settings
// --------------------------------------------------

function mergeSettings(current, changes) {

  validateObject(changes, "changes");

  const result = clone(current);

  for (

    const [role, value] of

    Object.entries(changes)

  ) {

    validateRole(role);

    validateObject(value, role);

    result[role] = {

      ...result[role],

      ...clone(value)

    };

  }

  return normalizeSettings(result);

}

// --------------------------------------------------
// Update settings
// --------------------------------------------------

export function updateTypography(

  changes,

  profileId = getActiveProfileId()

) {

  const requestedChanges = clone(changes);

  return enqueue(profileId, async () => {

    assertPreviewCurrent(profileId);

    const current = getTypography(profileId);

    const updated = mergeSettings(

      current,

      requestedChanges

    );

    const saved = await saveSettings(

      profileId,

      updated

    );

    if (profileId === getActiveProfileId()) {

      applyTypography(profileId);

    }

    return saved;

  });

}

// --------------------------------------------------
// Update one font role
// --------------------------------------------------

export function updateFontRole(

  role,

  changes,

  profileId = getActiveProfileId()

) {

  validateRole(role);

  return updateTypography({

    [role]: changes

  }, profileId);

}

// --------------------------------------------------
// Preview without saving
// --------------------------------------------------

export function previewTypography(

  changes,

  profileId = getActiveProfileId()

) {

  validateProfile(profileId);

  if (profileId !== getActiveProfileId()) {

    throw new TypographyError(

      "Cannot preview an inactive profile.",

      "PROFILE_MISMATCH"

    );

  }

  assertPreviewCurrent(profileId);

  const current = getTypography(profileId);

  const preview = mergeSettings(

    current,

    changes

  );

  if (previewProfileId !== profileId) {

    previewBaseRevision =

      revisions.get(profileId) ?? 0;

  }

  previewProfileId = profileId;

  previewSettings = clone(preview);

  return applyVisualTypography(preview, {

    profileId,

    preview: true

  });

}

export function cancelTypographyPreview() {

  clearPreviewState();

  return applyTypography();

}

export function isTypographyPreviewActive() {

  return previewProfileId !== null;

}

// --------------------------------------------------
// Reset settings
// --------------------------------------------------

export function resetTypography(

  profileId = getActiveProfileId()

) {

  return enqueue(profileId, async () => {

    const current = getTypography(profileId);

    const defaults =

      getDefaultTypography(profileId);

    // Reset known visual fields without deleting
    // additional stored metadata.

    const next = clone(current);

    for (const role of Object.keys(FONT_ROLES)) {

      next[role] = {

        ...next[role],

        ...defaults[role]

      };

    }

    const saved = await saveSettings(

      profileId,

      next

    );

    if (profileId === getActiveProfileId()) {

      applyTypography(profileId);

    }

    return saved;

  });

}

// --------------------------------------------------
// Cloud synchronization preparation
// --------------------------------------------------

export function reloadTypography(

  profileId = getActiveProfileId()

) {

  return enqueue(profileId, async () => {

    const value = await loadSettings(profileId);

    const preservePreview =

      previewProfileId === profileId &&

      previewSettings !== null;

    if (

      profileId === getActiveProfileId() &&

      !preservePreview

    ) {

      applyTypography(profileId);

    }

    emit(TYPOGRAPHY_EVENTS.CHANGED, {

      profileId,

      settings: clone(value),

      reason: "settings-reloaded",

      revision: revisions.get(profileId),

      previewPreserved: preservePreview,

      previewStale:

        preservePreview &&

        previewBaseRevision !==

          revisions.get(profileId)

    });

    return clone(value);

  });

}

// --------------------------------------------------
// Export typography settings
// --------------------------------------------------

export function exportTypography(

  profileId = getActiveProfileId()

) {

  return {

    format: "dual-typography",

    version: 1,

    schemaVersion: SCHEMA_VERSION,

    profileId,

    exportedAt: new Date().toISOString(),

    settings: getTypography(profileId)

  };

}

// --------------------------------------------------
// Import typography settings
// --------------------------------------------------

export function importTypography(

  value,

  {

    profileId = getActiveProfileId(),

    confirmed = false

  } = {}

) {

  if (confirmed !== true) {

    throw new TypographyError(

      "Import requires confirmation.",

      "CONFIRMATION_REQUIRED"

    );

  }

  let data;

  try {

    data = typeof value === "string"

      ? JSON.parse(value)

      : clone(value);

  } catch {

    throw new TypographyError(

      "Invalid typography import.",

      "INVALID_IMPORT"

    );

  }

  if (

    data?.format !== "dual-typography" ||

    data.version !== 1 ||

    data.schemaVersion !== SCHEMA_VERSION

  ) {

    throw new TypographyError(

      "Unsupported typography import format.",

      "INVALID_IMPORT"

    );

  }

  const imported = normalizeSettings(

    data.settings

  );

  return enqueue(profileId, async () => {

    assertPreviewCurrent(profileId);

    const current = getTypography(profileId);

    const next = {

      ...current,

      ...imported

    };

    for (const role of Object.keys(FONT_ROLES)) {

      next[role] = {

        ...current[role],

        ...imported[role]

      };

    }

    const saved = await saveSettings(

      profileId,

      next

    );

    if (profileId === getActiveProfileId()) {

      applyTypography(profileId);

    }

    return saved;

  });

}

// --------------------------------------------------
// Diagnostics
// --------------------------------------------------

export function getTypographyDiagnostics(

  profileId = getActiveProfileId()

) {

  const value = getTypography(profileId);

  const fontIds = [...new Set(

    Object.keys(FONT_ROLES).map(

      role => value[role].font

    )

  )];

  const preview = getTypographyPreviewState();

  return {

    initialized,

    profileId,

    baseTypographyId:

      getBaseTypographyId(profileId),

    schemaVersion: SCHEMA_VERSION,

    revision: getTypographyRevision(profileId),

    fontCount: FONT_LIBRARY.length,

    roleCount: Object.keys(FONT_ROLES).length,

    variableCount:

      Object.keys(

        buildTypographyVariables(value)

      ).length,

    settings: value,

    previewActive:

      previewProfileId === profileId,

    previewStale:

      preview?.profileId === profileId &&

      preview.stale === true,

    selectedFonts:

      fontIds.map(getFontAvailability),

    offlineAvailabilityVerified: false

  };

}

// --------------------------------------------------
// Profile integration
// --------------------------------------------------

on(EVENTS.PROFILE_CHANGED, () => {

  if (!initialized) {

    return;

  }

  clearPreviewState();

  const profileId = getActiveProfileId();

  if (settings.has(profileId)) {

    applyTypography(profileId);

    return;

  }

  // Apply the base typography immediately while
  // an additional workspace is being initialized.

  applyVisualTypography(

    getDefaultTypography(profileId),

    { profileId }

  );

  return enqueue(profileId, async () => {

    if (profileId === getActiveProfileId()) {

      applyTypography(profileId);

    }

  });

});

// --------------------------------------------------
// Public interface
// --------------------------------------------------

export const typographyManager = Object.freeze({

  // Existing API

  initialize: initializeTypography,

  reload: reloadTypography,

  getFonts,

  getFont,

  getFontFamily,

  getDefaults: getDefaultTypography,

  get: getTypography,

  apply: applyTypography,

  update: updateTypography,

  updateRole: updateFontRole,

  preview: previewTypography,

  cancelPreview: cancelTypographyPreview,

  isPreviewActive: isTypographyPreviewActive,

  reset: resetTypography,

  buildVariables: buildTypographyVariables,
    // Desktop hero composition

  getHeroPresets,
  getHeroPreset,
  buildHeroVariables,

  // Extended storage and preview state

  getRevision: getTypographyRevision,

  getPreviewState: getTypographyPreviewState,

  // Font diagnostics

  getFontSource,

  getFontAvailability,

  // Portability

  export: exportTypography,

  import: importTypography,

  // Diagnostics

  getDiagnostics: getTypographyDiagnostics

});

export default typographyManager;
