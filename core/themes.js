
// ==================================================
// DUAL. — Theme Management System
// ==================================================

import {
  getActiveProfileId,
  isValidProfile
} from "./profiles.js";

import { storage } from "./storage.js";

import { EVENTS, emit, on } from "./events.js";

import {
  normalizeHex,
  darken,
  mixColors,
  toRgba,
  getLuminance,
  getContrastRatio,
  getReadableTextColor
} from "./colors.js";

// --------------------------------------------------
// Configuration
// --------------------------------------------------

const STORAGE_KEY = "appearance/themes";

const SCHEMA_VERSION = 1;

const DEFAULT_ID = "default";

const PATTERNS = [
  "dots",
  "grid",
  "plain"
];

export const COLOR_FIELDS = Object.freeze([

  "primary",
  "accent",
  "secondary",
  "tertiary",
  "background",
  "surface",
  "text",
  "note"

]);

// --------------------------------------------------
// Immutable base themes
// --------------------------------------------------

export const DEFAULT_THEMES = Object.freeze({

  ananel: Object.freeze({

    id: DEFAULT_ID,

    name: "Slytherin Editorial",

    profileId: "ananel",

    builtin: true,

    pattern: "dots",

    colors: Object.freeze({

      primary: "#102E22",
      accent: "#94134F",
      secondary: "#C57A25",
      tertiary: "#666A43",
      background: "#F5F0E5",
      surface: "#FAF9F6",
      text: "#342720",
      note: "#DDA6BD"

    })

  }),

  milena: Object.freeze({

    id: DEFAULT_ID,

    name: "Dark Cherry",

    profileId: "milena",

    builtin: true,

    pattern: "dots",

    colors: Object.freeze({

      primary: "#390B17",
      accent: "#990C30",
      secondary: "#CE795D",
      tertiary: "#2F201C",
      background: "#FFF9F4",
      surface: "#FFFFFF",
      text: "#424246",
      note: "#F2DCE1"

    })

  })

});

// --------------------------------------------------
// State
// --------------------------------------------------

const libraries = new Map();

const queues = new Map();

const appliedVariables = new Set();

let previewProfileId = null;

let initialized = false;

let initializationPromise = null;

// --------------------------------------------------
// Errors
// --------------------------------------------------

export class ThemeError extends Error {

  constructor(message, code = "THEME_ERROR") {

    super(message);

    this.name = "ThemeError";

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
    !DEFAULT_THEMES[profileId]
  ) {

    throw new ThemeError(
      `Invalid theme profile: ${profileId}`,
      "INVALID_PROFILE"
    );

  }

  return profileId;

}

function normalizeName(name) {

  if (
    typeof name !== "string" ||
    !name.trim() ||
    name.trim().length > 80
  ) {

    throw new ThemeError(
      "Theme name must contain 1–80 characters.",
      "INVALID_NAME"
    );

  }

  return name.trim();

}

function normalizePattern(pattern = "dots") {

  if (!PATTERNS.includes(pattern)) {

    throw new ThemeError(
      "Invalid desktop pattern.",
      "INVALID_PATTERN"
    );

  }

  return pattern;

}

function normalizeColors(colors) {

  const result = {};

  for (const field of COLOR_FIELDS) {

    result[field] = normalizeHex(
      colors?.[field]
    );

  }

  return result;

}

function normalizeCustomTheme(theme, profileId) {

  validateProfile(profileId);

  if (
    typeof theme?.id !== "string" ||
    !/^theme-[a-zA-Z0-9-]+$/.test(theme.id)
  ) {

    throw new ThemeError(
      "Invalid custom theme ID.",
      "INVALID_THEME_ID"
    );

  }

  return {

    id: theme.id,

    name: normalizeName(theme.name),

    profileId,

    builtin: false,

    pattern: normalizePattern(theme.pattern),

    colors: normalizeColors(theme.colors),

    createdAt:
      theme.createdAt || new Date().toISOString(),

    updatedAt:
      theme.updatedAt || new Date().toISOString()

  };

}

// --------------------------------------------------
// Default library
// --------------------------------------------------

function createDefaultLibrary() {

  return {

    schemaVersion: SCHEMA_VERSION,

    activeThemeId: DEFAULT_ID,

    customThemes: []

  };

}

function normalizeLibrary(value, profileId) {

  if (value === null || value === undefined) {

    return createDefaultLibrary();

  }

  if (
    value.schemaVersion !== SCHEMA_VERSION ||
    !Array.isArray(value.customThemes)
  ) {

    throw new ThemeError(
      "Unsupported theme library format.",
      "INVALID_LIBRARY"
    );

  }

  const customThemes = value.customThemes.map(

    theme => normalizeCustomTheme(
      theme,
      profileId
    )

  );

  const ids = new Set(
    customThemes.map(theme => theme.id)
  );

  if (ids.size !== customThemes.length) {

    throw new ThemeError(
      "Duplicate theme IDs.",
      "DUPLICATE_THEME"
    );

  }

  const activeThemeId =

    value.activeThemeId === DEFAULT_ID ||

    ids.has(value.activeThemeId)

      ? value.activeThemeId

      : DEFAULT_ID;

  return {

    schemaVersion: SCHEMA_VERSION,

    activeThemeId,

    customThemes

  };

}

// --------------------------------------------------
// Load and save
// --------------------------------------------------

async function loadLibrary(profileId) {

  validateProfile(profileId);

  const saved = await storage.read(

    STORAGE_KEY,

    {
      provider: "local",
      scope: profileId,
      fallback: null
    }

  );

  const library = normalizeLibrary(
    saved,
    profileId
  );

  libraries.set(profileId, library);

  return library;

}

function requireLibrary(profileId) {

  validateProfile(profileId);

  const library = libraries.get(profileId);

  if (!library) {

    throw new ThemeError(
      "Theme system is not initialized.",
      "NOT_INITIALIZED"
    );

  }

  return library;

}

async function saveLibrary(profileId, library) {

  const normalized = normalizeLibrary(
    library,
    profileId
  );

  await storage.write(

    STORAGE_KEY,

    normalized,

    {
      provider: "local",
      scope: profileId,
      schemaVersion: SCHEMA_VERSION
    }

  );

  libraries.set(profileId, normalized);

  emit("dual:theme-library-changed", {

    profileId,

    activeThemeId:
      normalized.activeThemeId

  });

  return normalized;

}

// Serialize writes independently for each profile.

function enqueue(profileId, operation) {

  validateProfile(profileId);

  const previous =
    queues.get(profileId) || Promise.resolve();

  const result = previous.then(async () => {

    await initializeThemes();

    return operation();

  });

  queues.set(
    profileId,
    result.catch(() => {})
  );

  return result;

}

// --------------------------------------------------
// Theme lookup
// --------------------------------------------------

export function getDefaultTheme(
  profileId = getActiveProfileId()
) {

  validateProfile(profileId);

  return clone(DEFAULT_THEMES[profileId]);

}

export function getThemes(
  profileId = getActiveProfileId()
) {

  const library = requireLibrary(profileId);

  return [

    getDefaultTheme(profileId),

    ...library.customThemes.map(clone)

  ];

}

export function getTheme(
  themeId,
  profileId = getActiveProfileId()
) {

  if (themeId === DEFAULT_ID) {

    return getDefaultTheme(profileId);

  }

  const library = requireLibrary(profileId);

  const theme = library.customThemes.find(

    item => item.id === themeId

  );

  return theme ? clone(theme) : null;

}

export function getActiveTheme(
  profileId = getActiveProfileId()
) {

  const library = requireLibrary(profileId);

  return (

    getTheme(
      library.activeThemeId,
      profileId
    ) ||

    getDefaultTheme(profileId)

  );

}

// --------------------------------------------------
// Contrast helpers
// --------------------------------------------------

function readableForeground(background, preferred) {

  if (
    getContrastRatio(
      background,
      preferred
    ) >= 4.5
  ) {

    return preferred;

  }

  return getReadableTextColor(background);

}

function readableAcross(
  backgrounds,
  preferred
) {

  const candidates = [

    preferred,
    "#171717",
    "#000000",
    "#FFFFFF"

  ];

  return candidates

    .map(color => ({

      color,

      ratio: Math.min(

        ...backgrounds.map(background =>

          getContrastRatio(color, background)

        )

      )

    }))

    .sort((a, b) => b.ratio - a.ratio)[0]
    .color;

}

// --------------------------------------------------
// Theme validation
// --------------------------------------------------

export function validateThemeColors(colors) {

  const c = normalizeColors(colors);

  const warnings = [];

  if (getLuminance(c.background) < 0.5) {

    warnings.push({

      field: "background",

      message:
        "Фон рабочего стола слишком тёмный."

    });

  }

  if (getLuminance(c.surface) < 0.5) {

    warnings.push({

      field: "surface",

      message:
        "Рабочие поверхности слишком тёмные."

    });

  }

  if (
    getContrastRatio(c.text, c.surface) < 4.5
  ) {

    warnings.push({

      field: "text",

      message:
        "Недостаточный контраст основного текста."

    });

  }

  if (
    getContrastRatio(c.accent, c.background) < 4.5
  ) {

    warnings.push({

      field: "accent",

      message:
        "Акцентный текст может плохо читаться."

    });

  }

  return {

    colors: c,

    warnings,

    valid: warnings.length === 0

  };

}

// --------------------------------------------------
// Generate CSS variables
// --------------------------------------------------

export function buildThemeVariables(theme) {

  const c = normalizeColors(theme.colors);

  const primaryHover = darken(c.primary, 5);

  const primaryActive = darken(c.primary, 10);

  const accentHover = darken(c.accent, 5);

  const surfaceMuted =
    mixColors(c.background, c.text, 5);

  const surfaceHover =
    mixColors(c.surface, c.primary, 4);

  const surfaceSelected =
    mixColors(c.surface, c.accent, 12);

  const border =
    mixColors(c.background, c.text, 14);

  const borderStrong =
    mixColors(c.background, c.text, 30);

  const noteSecondary =
    mixColors(c.secondary, "#FFFFFF", 65);

  const noteTertiary =
    mixColors(c.tertiary, "#FFFFFF", 78);

  const text = readableForeground(
    c.surface,
    c.text
  );

  const heading = readableForeground(
    c.surface,
    c.primary
  );

  const mutedText = readableForeground(

    c.surface,

    mixColors(text, c.surface, 30)

  );

  const primaryText = readableAcross(

    [
      c.primary,
      primaryHover,
      primaryActive
    ],

    "#FFFFFF"

  );

  const accentText = readableAcross(

    [
      c.accent,
      accentHover
    ],

    "#FFFFFF"

  );

  return {

    // Identity

    "--color-primary": c.primary,

    "--color-primary-hover": primaryHover,

    "--color-primary-active": primaryActive,

    "--color-on-primary": primaryText,

    "--color-accent": c.accent,

    "--color-accent-hover": accentHover,

    "--color-on-accent": accentText,

    "--color-secondary": c.secondary,

    "--color-on-secondary":
      getReadableTextColor(c.secondary),

    "--color-tertiary": c.tertiary,

    // Backgrounds

    "--color-background": c.background,

    "--color-surface": c.surface,

    "--color-surface-raised": c.surface,

    "--color-surface-muted": surfaceMuted,

    "--color-surface-hover": surfaceHover,

    "--color-surface-selected": surfaceSelected,

    // Typography

    "--color-text": text,

    "--color-text-secondary": mutedText,

    "--color-text-muted": mutedText,

    "--color-heading": heading,

    "--color-link": readableForeground(
      c.surface,
      c.accent
    ),

    // Borders

    "--color-border": border,

    "--color-border-strong": borderStrong,

    "--color-focus":
      getContrastRatio(c.accent, c.surface) >= 3

        ? c.accent

        : getReadableTextColor(c.surface),

    // Desktop

    "--desktop-background": c.background,

    "--desktop-pattern-color":
      toRgba(c.tertiary, 0.20),

    "--desktop-pattern-size": "22px",

    "--desktop-heading": readableForeground(
      c.background,
      c.primary
    ),

    "--desktop-heading-accent":
      readableForeground(
        c.background,
        c.accent
      ),

    "--desktop-caption":
      readableForeground(
        c.background,
        c.text
      ),

    // System bar

    "--system-bar-background": c.primary,

    "--system-bar-text":
      getReadableTextColor(c.primary),

    "--system-bar-muted":
      readableForeground(

        c.primary,

        mixColors(
          getReadableTextColor(c.primary),
          c.primary,
          20
        )

      ),

    "--system-bar-accent":
      readableForeground(
        c.primary,
        c.note
      ),

    // Dock

    "--dock-background": c.primary,

    "--dock-text":
      getReadableTextColor(c.primary),

    "--dock-icon-background": c.tertiary,

    "--dock-icon-active": c.accent,

    "--dock-indicator": c.secondary,

    // Windows

    "--window-background": c.surface,

    "--window-header-background": surfaceHover,

    "--window-header-text":
      readableForeground(
        surfaceHover,
        c.primary
      ),

    "--window-border": border,

    "--window-active-border": c.accent,

    "--window-close": c.accent,

    "--window-minimize": c.secondary,

    "--window-maximize": c.tertiary,

    // Widgets

    "--widget-background": c.surface,

    "--widget-heading": heading,

    "--widget-text": text,

    "--note-pink": c.note,

    "--note-pink-text":
      getReadableTextColor(c.note),

    "--note-orange": noteSecondary,

    "--note-orange-text":
      getReadableTextColor(noteSecondary),

    "--note-green": noteTertiary,

    "--note-green-text":
      getReadableTextColor(noteTertiary),

    "--note-neutral": surfaceMuted,

    "--note-neutral-text":
      getReadableTextColor(surfaceMuted),

    // Shadows

    "--shadow-sm":
      `0 2px 5px ${toRgba(c.primary, 0.07)}`,

    "--shadow-md":
      `0 5px 16px ${toRgba(c.primary, 0.10)}`,

    "--shadow-lg":
      `0 12px 36px ${toRgba(c.primary, 0.16)}`,

    "--shadow-window":
      `0 18px 55px ${toRgba(c.primary, 0.20)}`,

    // Selection

    "--selection-background": c.note,

    "--selection-text":
      getReadableTextColor(c.note)

  };

}

// --------------------------------------------------
// Apply visual theme
// --------------------------------------------------

function applyVisualTheme(
  theme,
  { preview = false } = {}
) {

  const root = document.documentElement;

  const variables = buildThemeVariables(theme);

  for (const name of appliedVariables) {

    root.style.removeProperty(name);

  }

  appliedVariables.clear();

  for (
    const [name, value] of
    Object.entries(variables)
  ) {

    root.style.setProperty(name, value);

    appliedVariables.add(name);

  }

  root.dataset.theme = theme.profileId;

  root.dataset.themeId = theme.id;

  root.dataset.desktopPattern = theme.pattern;

  root.dataset.themePreview = String(preview);

  emit("dual:theme-applied", {

    profileId: theme.profileId,

    themeId: theme.id,

    preview

  });

  return clone(theme);

}

export function applyActiveTheme(
  profileId = getActiveProfileId()
) {

  if (profileId !== getActiveProfileId()) {

    return getActiveTheme(profileId);

  }

  previewProfileId = null;

  return applyVisualTheme(
    getActiveTheme(profileId)
  );

}

// --------------------------------------------------
// Initialize
// --------------------------------------------------

export async function initializeThemes() {

  if (initialized) {

    return getActiveTheme();

  }

  if (!initializationPromise) {

    initializationPromise = (async () => {

      for (
        const profileId of
        Object.keys(DEFAULT_THEMES)
      ) {

        await loadLibrary(profileId);

      }

      initialized = true;

      return applyActiveTheme();

    })().finally(() => {

      initializationPromise = null;

    });

  }

  return initializationPromise;

}

// --------------------------------------------------
// Preview without saving
// --------------------------------------------------

export function previewTheme(

  changes,

  profileId = getActiveProfileId()

) {

  validateProfile(profileId);

  if (profileId !== getActiveProfileId()) {

    throw new ThemeError(
      "Cannot preview an inactive profile.",
      "PROFILE_MISMATCH"
    );

  }

  const base = getActiveTheme(profileId);

  const theme = {

    ...base,

    id: "preview",

    pattern: normalizePattern(
      changes.pattern ?? base.pattern
    ),

    colors: normalizeColors({

      ...base.colors,

      ...changes.colors

    })

  };

  previewProfileId = profileId;

  return applyVisualTheme(
    theme,
    { preview: true }
  );

}

export function cancelThemePreview() {

  previewProfileId = null;

  return applyActiveTheme();

}

export function isPreviewActive() {

  return previewProfileId !== null;

}

// --------------------------------------------------
// Activate saved theme
// --------------------------------------------------

export function setActiveTheme(

  themeId,

  profileId = getActiveProfileId()

) {

  return enqueue(profileId, async () => {

    const theme = getTheme(
      themeId,
      profileId
    );

    if (!theme) {

      throw new ThemeError(
        "Theme not found.",
        "THEME_NOT_FOUND"
      );

    }

    const library = clone(
      requireLibrary(profileId)
    );

    library.activeThemeId = themeId;

    await saveLibrary(profileId, library);

    if (profileId === getActiveProfileId()) {

      applyActiveTheme(profileId);

    }

    emit("dual:theme-changed", {

      profileId,

      themeId

    });

    return theme;

  });

}

// --------------------------------------------------
// Create custom theme
// --------------------------------------------------

export function createTheme(

  {
    name,
    colors,
    pattern,
    activate = true
  },

  profileId = getActiveProfileId()

) {

  return enqueue(profileId, async () => {

    const library = clone(
      requireLibrary(profileId)
    );

    const base = getActiveTheme(profileId);

    const now = new Date().toISOString();

    const theme = normalizeCustomTheme({

      id: `theme-${crypto.randomUUID()}`,

      name,

      colors: {

        ...base.colors,

        ...colors

      },

      pattern: pattern ?? base.pattern,

      createdAt: now,

      updatedAt: now

    }, profileId);

    library.customThemes.push(theme);

    if (activate) {

      library.activeThemeId = theme.id;

    }

    await saveLibrary(profileId, library);

    if (
      activate &&
      profileId === getActiveProfileId()
    ) {

      applyActiveTheme(profileId);

    }

    return clone(theme);

  });

}

// --------------------------------------------------
// Update custom theme
// --------------------------------------------------

export function updateTheme(

  themeId,

  changes,

  profileId = getActiveProfileId()

) {

  return enqueue(profileId, async () => {

    if (themeId === DEFAULT_ID) {

      throw new ThemeError(
        "Base theme cannot be modified.",
        "BUILTIN_THEME"
      );

    }

    const library = clone(
      requireLibrary(profileId)
    );

    const index = library.customThemes.findIndex(

      theme => theme.id === themeId

    );

    if (index < 0) {

      throw new ThemeError(
        "Theme not found.",
        "THEME_NOT_FOUND"
      );

    }

    const current = library.customThemes[index];

    const updated = normalizeCustomTheme({

      ...current,

      name: changes.name ?? current.name,

      pattern:
        changes.pattern ?? current.pattern,

      colors: {

        ...current.colors,

        ...changes.colors

      },

      updatedAt: new Date().toISOString()

    }, profileId);

    library.customThemes[index] = updated;

    await saveLibrary(profileId, library);

    if (

      profileId === getActiveProfileId() &&

      library.activeThemeId === themeId

    ) {

      applyActiveTheme(profileId);

    }

    return clone(updated);

  });

}

// --------------------------------------------------
// Duplicate theme
// --------------------------------------------------

export async function duplicateTheme(

  themeId,

  name,

  profileId = getActiveProfileId()

) {

  await initializeThemes();

  const source = getTheme(
    themeId,
    profileId
  );

  if (!source) {

    throw new ThemeError(
      "Theme not found.",
      "THEME_NOT_FOUND"
    );

  }

  return createTheme({

    name: name || `${source.name} — копия`,

    colors: source.colors,

    pattern: source.pattern,

    activate: false

  }, profileId);

}

// --------------------------------------------------
// Delete custom theme
// --------------------------------------------------

export function deleteTheme(

  themeId,

  {
    profileId = getActiveProfileId(),
    confirmed = false
  } = {}

) {

  return enqueue(profileId, async () => {

    if (themeId === DEFAULT_ID) {

      throw new ThemeError(
        "Base theme cannot be deleted.",
        "BUILTIN_THEME"
      );

    }

    if (confirmed !== true) {

      throw new ThemeError(
        "Theme deletion requires confirmation.",
        "CONFIRMATION_REQUIRED"
      );

    }

    const library = clone(
      requireLibrary(profileId)
    );

    const count = library.customThemes.length;

    library.customThemes =
      library.customThemes.filter(

        theme => theme.id !== themeId

      );

    if (
      count === library.customThemes.length
    ) {

      return false;

    }

    const wasActive =
      library.activeThemeId === themeId;

    if (wasActive) {

      library.activeThemeId = DEFAULT_ID;

    }

    await saveLibrary(profileId, library);

    if (
      wasActive &&
      profileId === getActiveProfileId()
    ) {

      applyActiveTheme(profileId);

    }

    return true;

  });

}

// --------------------------------------------------
// Reset to base theme
// --------------------------------------------------

export function resetTheme(
  profileId = getActiveProfileId()
) {

  return setActiveTheme(
    DEFAULT_ID,
    profileId
  );

}

// --------------------------------------------------
// Export individual theme
// --------------------------------------------------

export function exportTheme(

  themeId,

  profileId = getActiveProfileId()

) {

  const theme = getTheme(
    themeId,
    profileId
  );

  if (!theme) {

    throw new ThemeError(
      "Theme not found.",
      "THEME_NOT_FOUND"
    );

  }

  return JSON.stringify({

    format: "dual-theme",

    version: 1,

    name: theme.name,

    colors: theme.colors,

    pattern: theme.pattern

  }, null, 2);

}

// --------------------------------------------------
// Import individual theme
// --------------------------------------------------

export function importTheme(

  value,

  {
    profileId = getActiveProfileId(),
    activate = false
  } = {}

) {

  const data = typeof value === "string"

    ? JSON.parse(value)

    : value;

  if (

    data?.format !== "dual-theme" ||

    data.version !== 1

  ) {

    throw new ThemeError(
      "Unsupported theme format.",
      "INVALID_IMPORT"
    );

  }

  return createTheme({

    name: normalizeName(data.name),

    colors: normalizeColors(data.colors),

    pattern: normalizePattern(data.pattern),

    activate

  }, profileId);

}

// --------------------------------------------------
// Profile integration
// --------------------------------------------------

on(EVENTS.PROFILE_CHANGED, () => {

  if (initialized) {

    previewProfileId = null;

    applyActiveTheme();

  }

});

// --------------------------------------------------
// Public interface
// --------------------------------------------------

export const themeManager = Object.freeze({

  initialize: initializeThemes,

  getDefault: getDefaultTheme,

  getAll: getThemes,

  get: getTheme,

  getActive: getActiveTheme,

  applyActive: applyActiveTheme,

  setActive: setActiveTheme,

  create: createTheme,

  update: updateTheme,

  duplicate: duplicateTheme,

  remove: deleteTheme,

  reset: resetTheme,

  preview: previewTheme,

  cancelPreview: cancelThemePreview,

  isPreviewActive,

  validateColors: validateThemeColors,

  buildVariables: buildThemeVariables,

  export: exportTheme,

  import: importTheme

});

export default themeManager;
