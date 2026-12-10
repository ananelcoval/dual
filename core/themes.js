
// ==================================================
// DUAL. — Theme Management System
// ==================================================

import {
  getActiveProfileId,
  getProfileRecord,
  getProfileIds,
  isValidProfile
} from "./profiles.js";

import { CONFIG } from "./config.js";

import applicationAppearance
  from "./application-appearance.js";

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

const PATTERNS = Object.freeze([
  "dots",
  "grid",
  "plain"
]);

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
const revisions = new Map();
const queues = new Map();
const appliedVariables = new Set();

let previewProfileId = null;
let previewThemeState = null;
let previewBaseRevision = null;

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

  if (!isValidProfile(profileId)) {

    throw new ThemeError(
      `Invalid theme profile: ${profileId}`,
      "INVALID_PROFILE"
    );

  }

  return profileId;

}

function getBaseThemeId(profileId) {

  validateProfile(profileId);

  const profile = getProfileRecord(profileId);

  const baseId = profile?.theme ?? profileId;

  return Object.hasOwn(DEFAULT_THEMES, baseId)

    ? baseId

    : "ananel";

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

function preserveColors(colors) {

  return {
    ...clone(colors),
    ...normalizeColors(colors)
  };

}

function normalizeTimestamp(value, fallback) {

  const timestamp = value ?? fallback;

  if (
    typeof timestamp !== "string" ||
    !Number.isFinite(Date.parse(timestamp))
  ) {

    throw new ThemeError(
      "Invalid theme timestamp.",
      "INVALID_TIMESTAMP"
    );

  }

  return new Date(timestamp).toISOString();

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

  const now = new Date().toISOString();

  const createdAt = normalizeTimestamp(
    theme.createdAt,
    now
  );

  return {

    ...clone(theme),

    id: theme.id,
    name: normalizeName(theme.name),
    profileId,
    builtin: false,
    pattern: normalizePattern(theme.pattern),
    colors: preserveColors(theme.colors),

    createdAt,

    updatedAt: normalizeTimestamp(
      theme.updatedAt,
      createdAt
    )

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

    ...clone(value),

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

  const record = await storage.readRecord(

    STORAGE_KEY,

    {
      provider: "local",
      scope: profileId
    }

  );

  const library = normalizeLibrary(

    record?.data ?? null,

    profileId

  );

  libraries.set(profileId, library);

  revisions.set(
    profileId,
    record?.revision ?? 0
  );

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

  const saved = await storage.write(

    STORAGE_KEY,

    normalized,

    {
      provider: "local",
      scope: profileId,
      schemaVersion: SCHEMA_VERSION,
      expectedRevision:
        revisions.get(profileId) ?? 0
    }

  );

  libraries.set(profileId, normalized);

  revisions.set(
    profileId,
    saved.revision
  );

  emit(EVENTS.THEME_LIBRARY_CHANGED, {

    profileId,
    activeThemeId: normalized.activeThemeId,
    revision: saved.revision

  });

  return normalized;

}

// --------------------------------------------------
// Serialize writes per profile
// --------------------------------------------------

function enqueue(profileId, operation) {

  validateProfile(profileId);

  const previous =
    queues.get(profileId) || Promise.resolve();

  const result = previous.then(async () => {

    await initializeThemes();

    if (!libraries.has(profileId)) {

      await loadLibrary(profileId);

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
// Theme lookup
// --------------------------------------------------

export function getDefaultTheme(
  profileId = getActiveProfileId()
) {

  validateProfile(profileId);

  const base = DEFAULT_THEMES[
    getBaseThemeId(profileId)
  ];

  return {

    ...clone(base),

    profileId

  };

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
// Preferred application foreground
// --------------------------------------------------

// Preserve the preferred brand color whenever
// it already provides sufficient contrast.
//
// Only use the strongest readable alternative
// when the preferred color is insufficient.

function preferredReadableAcross(

  backgrounds,

  preferred,

  minimumContrast = 4.5

) {

  const color = normalizeHex(preferred);

  const readable = backgrounds.every(

    background =>

      getContrastRatio(

        color,

        background

      ) >= minimumContrast

  );

  if (readable) {

    return color;

  }

  return readableAcross(

    backgrounds,

    color

  );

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

  if (
    getContrastRatio(c.primary, c.background) < 4.5
  ) {

    warnings.push({

      field: "primary",

      message:
        "Заголовок рабочего стола может плохо читаться."

    });

  }

  return {

    colors: c,

    warnings,

    valid: warnings.length === 0

  };

}

// --------------------------------------------------
// Paper palette
// --------------------------------------------------

function buildPaperPalette(theme, colors) {

  const baseId = getBaseThemeId(
    theme.profileId
  );

  const defaults =
    DEFAULT_THEMES[baseId]?.colors;

  const ivory = "#FAF7EF";

  let pink;

  if (
    baseId === "ananel" &&
    colors.note === defaults?.note
  ) {

    pink = "#E7C6D4";

  } else if (
    baseId === "milena" &&
    colors.note === defaults?.note
  ) {

    pink = "#EAD0D5";

  } else {

    pink = mixColors(
      colors.note,
      ivory,
      30
    );

  }

  return {

    ivory,
    pink,

    ivoryText: readableForeground(
      ivory,
      colors.text
    ),

    pinkText: readableForeground(
      pink,
      colors.text
    )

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

  const systemBarBackground = c.accent;

  const systemBarText =
    getReadableTextColor(systemBarBackground);

  const systemBarMuted = readableForeground(

    systemBarBackground,

    mixColors(
      systemBarText,
      systemBarBackground,
      20
    )

  );

  const systemBarAccent = readableForeground(
    systemBarBackground,
    c.note
  );

  const dockBackground = c.surface;

  const dockText = readableForeground(
    dockBackground,
    c.primary
  );

  const paper = buildPaperPalette(theme, c);

  const ticketStubText = readableForeground(
    c.secondary,
    c.text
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

    "--color-on-tertiary":
      getReadableTextColor(c.tertiary),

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

    "--desktop-handwritten":
      readableForeground(
        c.background,
        c.accent
      ),

    // System bar

    "--system-bar-background":
      systemBarBackground,

    "--system-bar-text":
      systemBarText,

    "--system-bar-muted":
      systemBarMuted,

    "--system-bar-accent":
      systemBarAccent,

    "--system-bar-divider":
      toRgba(systemBarText, 0.24),

    "--system-bar-date-background":
      c.surface,

    "--system-bar-date-text":
      readableForeground(
        c.surface,
        c.accent
      ),

    // Workspace selector

    "--workspace-menu-background":
      c.surface,

    "--workspace-menu-text":
      text,

    "--workspace-menu-active":
      readableForeground(
        c.surface,
        c.accent
      ),

    "--workspace-menu-border":
      border,

    // Dock

    "--dock-background":
      dockBackground,

    "--dock-text":
      dockText,

    "--dock-border":
      border,

    "--dock-divider":
      borderStrong,

    "--dock-icon-background":
      c.tertiary,

    "--dock-icon-text":
      getReadableTextColor(c.tertiary),

    "--dock-icon-active":
      c.accent,

    "--dock-icon-active-text":
      getReadableTextColor(c.accent),

    "--dock-system-hover":
      surfaceHover,

    "--dock-indicator":
      c.secondary,

    // Application groups

    "--app-group-background":
      c.surface,

    "--app-group-border":
      border,

    "--app-group-heading":
      mutedText,

    "--app-group-edit":
      readableForeground(
        c.surface,
        c.accent
      ),

    // Windows

    "--window-background":
      c.surface,

    "--window-header-background":
      c.primary,

    "--window-header-text":
      getReadableTextColor(c.primary),

    "--window-border":
      border,

    "--window-active-border":
      c.accent,

    "--window-close":
      c.accent,

    "--window-minimize":
      c.secondary,

    "--window-maximize":
      c.tertiary,

    // General widgets

    "--widget-background":
      c.surface,

    "--widget-heading":
      heading,

    "--widget-text":
      text,

    "--widget-border":
      border,

    // Calendar

    "--calendar-background":
      c.surface,

    "--calendar-heading":
      heading,

    "--calendar-text":
      text,

    "--calendar-muted":
      mutedText,

    "--calendar-weekend":
      readableForeground(
        c.surface,
        c.accent
      ),

    "--calendar-today-background":
      c.primary,

    "--calendar-today-text":
      getReadableTextColor(c.primary),

    "--calendar-selected-background":
      surfaceSelected,

    "--calendar-selected-text":
      readableForeground(
        surfaceSelected,
        c.accent
      ),

    "--calendar-event-primary":
      c.primary,

    "--calendar-event-accent":
      c.accent,

    "--calendar-event-secondary":
      c.secondary,

    // Upcoming event ticket

    "--ticket-background":
      c.surface,

    "--ticket-border":
      border,

    "--ticket-stub-background":
      c.secondary,

    "--ticket-stub-text":
      ticketStubText,

    "--ticket-perforation":
      toRgba(ticketStubText, 0.40),

    "--ticket-heading":
      heading,

    "--ticket-text":
      text,

    "--ticket-countdown":
      readableForeground(
        c.surface,
        c.accent
      ),

    "--ticket-cutout":
      c.background,

    // Notes — paper stack

    "--paper-ivory":
      paper.ivory,

    "--paper-ivory-text":
      paper.ivoryText,

    "--paper-pink":
      paper.pink,

    "--paper-pink-text":
      paper.pinkText,

    "--paper-border":
      toRgba(c.text, 0.12),

    "--paper-shadow":
      `1px 3px 8px ${toRgba(c.text, 0.12)}`,

    "--note-priority-low":
      "#89977C",

    "--note-priority-normal":
      "#A18B58",

    "--note-priority-high":
      c.accent,

    "--note-priority-inactive":
      toRgba(c.text, 0.16),

    // Legacy note colors

    "--note-pink":
      c.note,

    "--note-pink-text":
      getReadableTextColor(c.note),

    "--note-orange":
      noteSecondary,

    "--note-orange-text":
      getReadableTextColor(noteSecondary),

    "--note-green":
      noteTertiary,

    "--note-green-text":
      getReadableTextColor(noteTertiary),

    "--note-neutral":
      surfaceMuted,

    "--note-neutral-text":
      getReadableTextColor(surfaceMuted),

    // Polaroid

    "--polaroid-frame":
      "#FFFFFF",

    "--polaroid-caption":
      readableForeground(
        "#FFFFFF",
        c.text
      ),

    "--polaroid-shadow":
      `3px 5px 12px ${toRgba(c.text, 0.18)}`,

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

    "--selection-background":
      c.note,

    "--selection-text":
      getReadableTextColor(c.note)

  };

}

// --------------------------------------------------
// Application-specific colors
// --------------------------------------------------

export function resolveApplicationPalette(

  appId,

  color,

  profileId = getActiveProfileId()

) {

  validateProfile(profileId);

  const configuration =
    CONFIG.applicationAppearance;

  const enabled = Boolean(

    CONFIG.features?.applicationAppearance &&

    configuration?.enabled

  );

  const canResolveAppearance = Boolean(

    enabled &&

    typeof appId === "string" &&

    /^[a-z][a-z0-9-]*$/.test(appId) &&

    configuration.profiles.includes(profileId)

  );

  const appearance = canResolveAppearance

    ? applicationAppearance.get(
        appId,
        profileId
      )

    : null;

  const mode =
    appearance?.mode ?? "inherit";

  const independent = Boolean(

    appearance &&

    (

      mode === "profile" ||

      mode === "brand"

    )

  );

  // Independent application palettes must not
  // follow temporary desktop theme previews.

  const theme =

    !independent &&

    previewProfileId === profileId &&

    previewThemeState !== null

      ? previewThemeState

      : getActiveTheme(profileId);

  const c = theme.colors;

  const semanticColors = {

    primary: c.primary,

    accent: c.accent,

    secondary: c.secondary,

    tertiary: c.tertiary

  };

  const palette = independent

    ? appearance.palette

    : {};

  const inheritedAccent = normalizeHex(

    color == null

      ? c.primary

      : Object.hasOwn(semanticColors, color)

        ? semanticColors[color]

        : color

  );

  const accent = normalizeHex(

    palette.accent ?? inheritedAccent

  );

  const background = normalizeHex(

    palette.background ?? c.background

  );

  const surface = normalizeHex(

    palette.surface ??

    (

      palette.background

        ? mixColors(
            background,
            "#FFFFFF",
            55
          )

        : c.surface

    )

  );

  const softAccent = mixColors(

    surface,

    accent,

    10

  );

  const border = mixColors(

    surface,

    accent,

    18

  );

  const borderStrong = mixColors(

    surface,

    accent,

    32

  );

  const text = preferredReadableAcross(

    [background, surface],

    normalizeHex(
      palette.text ?? c.text
    )

  );

  const heading = preferredReadableAcross(

    [background, surface],

    accent

  );

  const mutedText = preferredReadableAcross(

    [background, surface],

    mixColors(text, surface, 25)

  );

  const hover = darken(accent, 5);

  const active = darken(accent, 10);

  const onAccent = preferredReadableAcross(

    [accent, hover, active],

    "#FFFFFF"

  );

  return {

    appId: appId ?? null,

    profileId,

    mode: independent

      ? mode

      : "inherit",

    independent,

    customized:
      appearance?.customized === true,

    customBackground: Boolean(

      palette.background

    ),

    customSurface: Boolean(

      palette.background ||

      palette.surface

    ),

    accent,

    background,

    surface,

    softAccent,

    border,

    borderStrong,

    text,

    heading,

    mutedText,

    onAccent,

    hover,

    active

  };

}


export function buildApplicationVariables(

  color,

  profileId = getActiveProfileId(),

  appId = null,

  {

    windowScope = false

  } = {}

) {

  const palette = resolveApplicationPalette(

    appId,

    color,

    profileId

  );

  const {

    accent,

    background,

    surface,

    softAccent,

    border,

    borderStrong,

    text,

    heading,

    mutedText,

    onAccent,

    hover,

    active

  } = palette;

  const variables = {

    // Existing application contract

    "--app-color":
      accent,

    "--app-color-text":
      onAccent,

    "--app-color-hover":
      hover,

    "--app-color-hover-text":
      getReadableTextColor(hover),

    "--app-color-soft":
      softAccent,

    "--app-color-soft-text":
      readableForeground(
        softAccent,
        accent
      ),

    "--app-icon-background":
      accent,

    "--app-icon-text":
      onAccent,

    "--window-header-background":
      accent,

    "--window-header-text":
      onAccent,

    "--app-navigation-active-background":
      softAccent,

    "--app-navigation-active-text":
      readableForeground(
        softAccent,
        accent
      ),

    // Independent application palette

    "--app-background":
      background,

    "--app-surface":
      surface,

    "--app-border":
      border,

    "--app-border-strong":
      borderStrong,

    "--app-text":
      text,

    "--app-heading":
      heading,

    "--app-text-muted":
      mutedText,

    "--app-accent":
      accent,

    "--app-on-accent":
      onAccent,

    "--app-accent-soft":
      softAccent

  };

  // Keep existing desktop and icon consumers
  // independent from application window overrides.

  const scoped =

    windowScope &&

    palette.independent;

  Object.assign(variables, {

    "--color-primary":
      scoped ? accent : null,

    "--color-primary-hover":
      scoped ? hover : null,

    "--color-primary-active":
      scoped ? active : null,

    "--color-on-primary":
      scoped ? onAccent : null,

    "--color-accent":
      scoped ? accent : null,

    "--color-accent-hover":
      scoped ? hover : null,

    "--color-on-accent":
      scoped ? onAccent : null,

    "--color-background":
      scoped && palette.customBackground
        ? background
        : null,

    "--color-surface":
      scoped && palette.customSurface
        ? surface
        : null,

    "--color-surface-raised":
      scoped && palette.customSurface
        ? surface
        : null,

    "--color-surface-muted":

      scoped && palette.customBackground

        ? mixColors(
            background,
            text,
            5
          )

        : null,

    "--color-surface-hover":

      scoped

        ? mixColors(
            surface,
            accent,
            4
          )

        : null,

    "--color-surface-selected":
      scoped ? softAccent : null,

    "--color-text":
      scoped ? text : null,

    "--color-text-secondary":
      scoped ? mutedText : null,

    "--color-text-muted":
      scoped ? mutedText : null,

    "--color-heading":
      scoped ? heading : null,

    "--color-link":

      scoped

        ? readableForeground(
            surface,
            accent
          )

        : null,

    "--color-border":
      scoped ? border : null,

    "--color-border-strong":
      scoped ? borderStrong : null,

    "--color-focus":

      scoped

        ? getContrastRatio(
            accent,
            surface
          ) >= 3

          ? accent

          : getReadableTextColor(surface)

        : null,

    "--window-background":

      scoped && palette.customBackground

        ? background

        : null,

    "--window-border":
      scoped ? border : null,

    "--window-active-border":
      scoped ? accent : null,

    "--window-close":
      scoped ? accent : null

  });

  return variables;

}

// --------------------------------------------------
// Preview state
// --------------------------------------------------

function clearPreviewState() {

  previewProfileId = null;
  previewThemeState = null;
  previewBaseRevision = null;

}

export function getThemePreviewState() {

  if (previewProfileId === null) {

    return null;

  }

  const currentRevision =
    revisions.get(previewProfileId) ?? 0;

  return {

    profileId: previewProfileId,

    theme: clone(previewThemeState),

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

    throw new ThemeError(

      "Saved themes changed during preview. Cancel or restart preview before saving.",

      "PREVIEW_CONFLICT"

    );

  }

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

  if (preview) {

    previewThemeState = clone(theme);

  } else {

    clearPreviewState();

  }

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

  // Workspace identity and base theme family
  // are independent.

  root.dataset.theme =
    getBaseThemeId(theme.profileId);

  root.dataset.themeId = theme.id;

  root.dataset.desktopPattern = theme.pattern;

  root.dataset.themePreview = String(preview);

  emit(EVENTS.THEME_APPLIED, {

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

  clearPreviewState();

  return applyVisualTheme(
    getActiveTheme(profileId)
  );

}

// --------------------------------------------------
// Initialize
// --------------------------------------------------

export async function initializeThemes() {

  if (initialized) {

    const profileId = getActiveProfileId();

    if (!libraries.has(profileId)) {

      await loadLibrary(profileId);

    }

    return getActiveTheme(profileId);

  }

  if (!initializationPromise) {

    initializationPromise = (async () => {

      for (
        const profileId of getProfileIds({
          includeHidden: true
        })
      ) {

        await loadLibrary(profileId);

      }

      const theme = applyActiveTheme();

      initialized = true;

      return theme;

    })().finally(() => {

      initializationPromise = null;

    });

  }

  return initializationPromise;

}

// --------------------------------------------------
// Reload local theme library
// --------------------------------------------------

export function reloadThemeLibrary(
  profileId = getActiveProfileId()
) {

  return enqueue(profileId, async () => {

    const library = await loadLibrary(profileId);

    const preservePreview =

      previewProfileId === profileId &&

      previewThemeState !== null;

    if (
      profileId === getActiveProfileId() &&
      !preservePreview
    ) {

      applyActiveTheme(profileId);

    }

    emit(EVENTS.THEME_LIBRARY_CHANGED, {

      profileId,

      activeThemeId: library.activeThemeId,

      revision: revisions.get(profileId),

      reason: "library-reloaded",

      previewPreserved: preservePreview,

      previewStale:
        preservePreview &&
        previewBaseRevision !==
          revisions.get(profileId)

    });

    return getActiveTheme(profileId);

  });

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

    colors: preserveColors({

      ...base.colors,

      ...changes.colors

    })

  };

  if (previewProfileId !== profileId) {

    previewBaseRevision =
      revisions.get(profileId) ?? 0;

  }

  previewProfileId = profileId;

  return applyVisualTheme(
    theme,
    { preview: true }
  );

}

export function cancelThemePreview() {

  clearPreviewState();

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

    emit(EVENTS.THEME_CHANGED, {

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

    assertPreviewCurrent(profileId);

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

    if (activate) {

      emit(EVENTS.THEME_CHANGED, {

        profileId,
        themeId: theme.id

      });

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

    assertPreviewCurrent(profileId);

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

    if (library.activeThemeId === themeId) {

      emit(EVENTS.THEME_CHANGED, {

        profileId,
        themeId

      });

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

  if (!libraries.has(profileId)) {

    await loadLibrary(profileId);

  }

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

    assertPreviewCurrent(profileId);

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

    if (wasActive) {

      emit(EVENTS.THEME_CHANGED, {

        profileId,
        themeId: DEFAULT_ID

      });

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

    colors: preserveColors(data.colors),

    pattern: normalizePattern(data.pattern),

    activate

  }, profileId);

}

// --------------------------------------------------
// Diagnostics
// --------------------------------------------------

export function getThemeDiagnostics(

  profileId = getActiveProfileId()

) {

  const library = requireLibrary(profileId);

  const theme = getActiveTheme(profileId);

  return {

    profileId,

    baseThemeId: getBaseThemeId(profileId),

    schemaVersion: SCHEMA_VERSION,

    revision: revisions.get(profileId) ?? 0,

    activeThemeId: library.activeThemeId,

    customThemeCount:
      library.customThemes.length,

    variableCount:
      Object.keys(
        buildThemeVariables(theme)
      ).length,

    previewActive:
      previewProfileId === profileId,

    previewStale:
      previewProfileId === profileId &&
      previewBaseRevision !==
        revisions.get(profileId),

    warnings:
      validateThemeColors(theme.colors)
        .warnings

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

  if (libraries.has(profileId)) {

    applyActiveTheme(profileId);

    return;

  }

  // Additional workspaces may require
  // asynchronous library initialization.

  applyVisualTheme(
    getDefaultTheme(profileId)
  );

  return enqueue(profileId, async () => {

    if (profileId === getActiveProfileId()) {

      applyActiveTheme(profileId);

    }

  });

});

// --------------------------------------------------
// Public interface
// --------------------------------------------------

export const themeManager = Object.freeze({

  initialize: initializeThemes,

  reload: reloadThemeLibrary,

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

  isPreviewActive: isPreviewActive,

  validateColors: validateThemeColors,

  buildVariables: buildThemeVariables,

  resolveApplicationPalette,

  buildApplicationVariables,

  export: exportTheme,

  import: importTheme,

  getPreviewState: getThemePreviewState,

  getDiagnostics: getThemeDiagnostics

});

export default themeManager;
