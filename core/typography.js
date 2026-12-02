
// ==================================================
// DUAL. — Typography Management
// ==================================================

import {
  getActiveProfileId,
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
// State
// --------------------------------------------------

const settings = new Map();

const queues = new Map();

let initialized = false;

let initializationPromise = null;

let previewProfileId = null;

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

  if (

    !isValidProfile(profileId) ||

    !DEFAULT_TYPOGRAPHY[profileId]

  ) {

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
// Validation
// --------------------------------------------------

function normalizeRoleSettings(role, value) {

  validateRole(role);

  const font = getFont(value?.font);

  if (!font) {

    throw new TypographyError(

      `Invalid font for ${role}.`,

      "INVALID_FONT"

    );

  }

  const size = value?.size;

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

    font: font.id,

    size

  };

}

function normalizeSettings(value) {

  const result = {};

  for (const role of Object.keys(FONT_ROLES)) {

    result[role] = normalizeRoleSettings(

      role,

      value?.[role]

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

    DEFAULT_TYPOGRAPHY[profileId]

  );

}

// --------------------------------------------------
// Storage
// --------------------------------------------------

async function loadSettings(profileId) {

  validateProfile(profileId);

  const saved = await storage.read(

    STORAGE_KEY,

    {

      provider: "local",

      scope: profileId,

      fallback: null

    }

  );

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

  return clone(value);

}

async function saveSettings(profileId, value) {

  const normalized = normalizeSettings(value);

  await storage.write(

    STORAGE_KEY,

    {

      schemaVersion: SCHEMA_VERSION,

      settings: normalized

    },

    {

      provider: "local",

      scope: profileId,

      schemaVersion: SCHEMA_VERSION

    }

  );

  settings.set(profileId, normalized);

  emit("dual:typography-changed", {

    profileId,

    settings: clone(normalized)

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

  const variables =

    buildTypographyVariables(value);

  for (

    const [name, content] of

    Object.entries(variables)

  ) {

    root.style.setProperty(name, content);

  }

  root.dataset.typographyPreview =

    String(preview);

  emit("dual:typography-applied", {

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

  previewProfileId = null;

  return applyVisualTypography(value, {

    profileId

  });

}

// --------------------------------------------------
// Initialize
// --------------------------------------------------

export async function initializeTypography() {

  if (initialized) {

    return getTypography();

  }

  if (!initializationPromise) {

    initializationPromise = (async () => {

      for (

        const profileId of

        Object.keys(DEFAULT_TYPOGRAPHY)

      ) {

        await loadSettings(profileId);

      }

      initialized = true;

      return applyTypography();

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

  const result = clone(current);

  for (

    const [role, value] of

    Object.entries(changes)

  ) {

    validateRole(role);

    result[role] = {

      ...result[role],

      ...value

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

  return enqueue(profileId, async () => {

    const current = getTypography(profileId);

    const updated = mergeSettings(

      current,

      changes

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

  const current = getTypography(profileId);

  const preview = mergeSettings(

    current,

    changes

  );

  previewProfileId = profileId;

  return applyVisualTypography(preview, {

    profileId,

    preview: true

  });

}

export function cancelTypographyPreview() {

  previewProfileId = null;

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

    const defaults =

      getDefaultTypography(profileId);

    const saved = await saveSettings(

      profileId,

      defaults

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

    if (profileId === getActiveProfileId()) {

      applyTypography(profileId);

    }

    emit(EVENTS.TYPOGRAPHY_CHANGED, {

      profileId,

      settings: clone(value),

      reason: "settings-reloaded"

    });

    return clone(value);

  });

}

// --------------------------------------------------
// Profile integration
// --------------------------------------------------

on(EVENTS.PROFILE_CHANGED, () => {

  if (initialized) {

    previewProfileId = null;

    applyTypography();

  }

});

// --------------------------------------------------
// Public interface
// --------------------------------------------------

export const typographyManager = Object.freeze({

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

  buildVariables: buildTypographyVariables

});

export default typographyManager;
