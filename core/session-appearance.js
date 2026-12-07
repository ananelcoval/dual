/**
 * DUAL.
 * Session Appearance Controller
 *
 * Foundation — 01.8
 * Version: 1.0.0
 *
 * Universal appearance customization for:
 * - System screens
 * - Ananel workspace
 * - Milena workspace
 *
 * Factory definitions remain immutable.
 * User changes are stored separately.
 *
 * Dependencies:
 * - config.js
 * - storage.js
 * - events.js
 * - appearance-presets.js
 * - appearance-patterns.js
 * - appearance-schedule.js
 *
 * Binary image storage and image resolution
 * are handled by separate media services.
 */

import { CONFIG } from "./config.js";

import {
    readRecord,
    write,
    subscribeChanges
} from "./storage.js";

import {
    EVENTS,
    emit
} from "./events.js";

import {
    APPEARANCE_SCHEMA_VERSION,
    APPEARANCE_REGISTRY_VERSION,
    APPEARANCE_SCOPES,
    APPEARANCE_MODES,
    APPEARANCE_ORIGINS,
    DEFAULT_APPEARANCE_ID,
    DEFAULT_SYSTEM_ILLUSTRATION,

    isAppearanceScope,

    getBuiltinAppearances,
    getUserSeedAppearances,
    getAppearancePreset,
    getAppearanceCollections,

    getDefaultScopeSettings,
    getDesktopDecorationPreset,

    getDefaultPolaroidSettings,
    getPolaroidPreset
} from "./appearance-presets.js";
import {
    hasAppearanceIcon
} from "./appearance-icons.js";
import {
    hasPattern,
    normalizePatternSettings,
    createPatternBackgroundStyle,
    createPatternPreview,
    isPatternColor
} from "./appearance-patterns.js";

import {
    normalizeScheduleRule,

    getAppearanceAvailability,

    resolveAppearance,
    resolveAllAppearances,

    createManualAppearanceSettings,
    createAutomaticAppearanceSettings,

    previewAppearance,
    normalizeCalendarDate
} from "./appearance-schedule.js";

/* =========================================================
   01. CONFIGURATION
   ========================================================= */

export const SESSION_APPEARANCE_VERSION = "1.1.0";

export const SESSION_APPEARANCE_SCHEMA_VERSION = 1;

const NAMESPACE =
    CONFIG.storage.local.namespace;

const STORAGE_KEY =
    CONFIG.sessionInterface?.storageKey ||
    "appearance/session-screen";

const STORAGE_SCOPE = "system";
const STORAGE_PROVIDER = "local";

const LOCK_NAME =
    `${NAMESPACE}:system:appearance`;

const PHYSICAL_STORAGE_KEY =
    `${NAMESPACE}:system/${STORAGE_KEY}`;

const SCOPES = Object.freeze(
    Object.values(APPEARANCE_SCOPES)
);

const MAX_NAME_LENGTH = 100;
const MAX_DESCRIPTION_LENGTH = 500;
const MAX_RULES_PER_APPEARANCE = 100;
const MAX_SOURCE_LENGTH = 2048;

const BACKUP_FORMAT =
    "dual-appearance";

const BACKUP_VERSION = 1;

const REFRESH_INTERVAL_MS = 30000;

/* =========================================================
   02. ERROR CONTRACT
   ========================================================= */

export class AppearanceError extends Error {
    constructor(
        message,
        {
            code = "APPEARANCE_ERROR",
            cause = null
        } = {}
    ) {
        super(message);

        this.name = "AppearanceError";
        this.code = code;

        if (cause) {
            this.cause = cause;
        }
    }
}

function fail(code, message) {
    throw new AppearanceError(
        message,
        { code }
    );
}

/* =========================================================
   03. INTERNAL STATE
   ========================================================= */

let initialized = false;
let initializationPromise = null;

let currentData = null;
let currentRevision = 0;

let activeResolutions = null;

let operationQueue =
    Promise.resolve();

let refreshTimer = null;
let unsubscribeStorage = null;

let lastError = null;
let lastRefreshAt = null;
let lastSavedAt = null;

let generation = 0;
let pendingOperations = 0;

let lastResolutionSignature = null;

const listeners = new Set();
const previews = new Map();

/* =========================================================
   04. GENERAL UTILITIES
   ========================================================= */

const OWN = (object, key) =>
    Object.prototype.hasOwnProperty.call(
        object,
        key
    );

function isObject(value) {
    return (
        value !== null &&
        typeof value === "object" &&
        !Array.isArray(value)
    );
}

function clone(value) {
    if (
        typeof globalThis.structuredClone ===
        "function"
    ) {
        return globalThis.structuredClone(
            value
        );
    }

    return JSON.parse(
        JSON.stringify(value)
    );
}

function nowISO() {
    return new Date().toISOString();
}

function assertInitialized() {
    if (!initialized || !currentData) {
        fail(
            "NOT_INITIALIZED",
            "Appearance controller is not initialized."
        );
    }
}

function assertScope(scope) {
    if (!isAppearanceScope(scope)) {
        fail(
            "INVALID_SCOPE",
            `Unknown appearance scope: ${scope}`
        );
    }
}

function assertConfirmed(confirmed) {
    if (confirmed !== true) {
        fail(
            "CONFIRMATION_REQUIRED",
            "Explicit confirmation is required."
        );
    }
}

function assertId(value) {
    if (
        typeof value !== "string" ||
        !/^[a-z0-9][a-z0-9-]{0,119}$/.test(value) ||
        ["constructor", "prototype", "__proto__"]
            .includes(value)
    ) {
        fail(
            "INVALID_ID",
            "Invalid appearance identifier."
        );
    }

    return value;
}

function normalizeName(value) {
    if (
        typeof value !== "string" ||
        !value.trim()
    ) {
        fail(
            "NAME_REQUIRED",
            "A name is required."
        );
    }

    const name = value.trim();

    if (name.length > MAX_NAME_LENGTH) {
        fail(
            "NAME_TOO_LONG",
            `Name exceeds ${MAX_NAME_LENGTH} characters.`
        );
    }

    return name;
}

function normalizeDescription(value) {
    if (value === undefined || value === null) {
        return "";
    }

    if (typeof value !== "string") {
        fail(
            "INVALID_DESCRIPTION",
            "Description must be a string."
        );
    }

    return value
        .trim()
        .slice(0, MAX_DESCRIPTION_LENGTH);
}

function normalizeOrder(value, fallback = 0) {
    if (
        typeof value !== "number" ||
        !Number.isFinite(value)
    ) {
        return fallback;
    }

    return Math.max(
        -1000000,
        Math.min(
            1000000,
            Math.round(value)
        )
    );
}

function normalizeBoolean(value, fallback) {
    return typeof value === "boolean"
        ? value
        : fallback;
}

function normalizeOpacity(value, fallback = 0.15) {
    if (
        typeof value !== "number" ||
        !Number.isFinite(value)
    ) {
        return fallback;
    }

    return Math.min(
        1,
        Math.max(0, value)
    );
}

function normalizeColor(value, fallback) {
    if (value === undefined) {
        return fallback;
    }

    if (!isPatternColor(value)) {
        fail(
            "INVALID_COLOR",
            "Colors must use six-digit hexadecimal format."
        );
    }

    return value.toUpperCase();
}

function normalizeNullableId(value) {
    return value === null ||
        value === undefined
        ? null
        : assertId(value);
}

function normalizeBooleanMap(value) {
    const result = {};

    if (!isObject(value)) {
        return result;
    }

    for (const [id, enabled] of Object.entries(value)) {
        assertId(id);

        if (typeof enabled !== "boolean") {
            fail(
                "INVALID_AVAILABILITY",
                `Invalid availability value: ${id}`
            );
        }

        result[id] = enabled;
    }

    return result;
}

function compareOrder(a, b) {
    return (
        a.order - b.order ||
        (
            a.id === b.id
                ? 0
                : a.id < b.id
                    ? -1
                    : 1
        )
    );
}

export function createOperationId() {
    if (
        typeof globalThis.crypto?.randomUUID ===
        "function"
    ) {
        return globalThis.crypto.randomUUID();
    }

    if (
        typeof globalThis.crypto?.getRandomValues !==
        "function"
    ) {
        fail(
            "RANDOM_SOURCE_UNAVAILABLE",
            "Secure identifier generation is unavailable."
        );
    }

    const bytes = new Uint8Array(16);

    globalThis.crypto.getRandomValues(bytes);

    return Array.from(
        bytes,
        byte => byte.toString(16).padStart(2, "0")
    ).join("");
}

function createEntityId(prefix) {
    return `${prefix}-${createOperationId()}`;
}

/* =========================================================
   05. IMAGE REFERENCE VALIDATION
   ========================================================= */

/**
 * Images are referenced, not embedded.
 *
 * Supported references:
 * - Existing repository asset paths
 * - Private media identifiers
 *
 * No external URL, data URL, blob URL or SVG
 * markup may be persisted through this controller.
 *
 * The illustration resolver translates private
 * media identifiers into temporary display URLs.
 */

function normalizeImageSource(value) {
    if (
        value === undefined ||
        value === null ||
        value === ""
    ) {
        return null;
    }

    if (
        typeof value !== "string" ||
        value.length > MAX_SOURCE_LENGTH
    ) {
        fail(
            "INVALID_IMAGE_SOURCE",
            "Invalid image source."
        );
    }

    const source = value.trim();

    const localAsset =
        /^assets\/[a-zA-Z0-9_./-]+\.(png|jpe?g|webp|avif)$/i;

    const privateMedia =
        /^media:[a-zA-Z0-9_-]{1,160}$/;

    if (
        localAsset.test(source) &&
        !source.includes("..") &&
        !source.includes("//")
    ) {
        return source;
    }

    if (privateMedia.test(source)) {
        return source;
    }

    fail(
        "UNSUPPORTED_IMAGE_SOURCE",
        "Use a local asset or a private media reference."
    );
}

function normalizeIllustrations(input, fallback) {
    const source = isObject(input)
        ? input
        : {};

    const result = {};

    for (const scope of SCOPES) {
        const previous = fallback?.[scope] || {};

        const next = isObject(source[scope])
            ? source[scope]
            : {};

        result[scope] = {
            source: normalizeImageSource(
                OWN(next, "source")
                    ? next.source
                    : previous.source
            ),

            automatic: normalizeBoolean(
                next.automatic,
                previous.automatic !== false
            ),

            aspectRatio:
                scope === "system"
                    ? "16:9"
                    : "1:1"
        };
    }

    return result;
}

/* =========================================================
   06. DESKTOP DECORATION
   ========================================================= */

const DESKTOP_KEYS = Object.freeze([
    "pattern",
    "background",
    "systemBar",
    "signature",
    "widgetAccents",
    "systemIcons"
]);

const PROTECTED_DESKTOP_KEYS = Object.freeze([
    "dock",
    "typography",
    "layout",
    "applicationBranding",
    "userPhotographs"
]);

function normalizeDesktopSettings(
    input,
    fallback = null
) {
    const source = isObject(input)
        ? input
        : {};

    const previous =
        fallback ||
        {
            level: "medium",
            ...getDesktopDecorationPreset("medium")
        };

    const level =
        source.level ??
        previous.level ??
        "medium";

    if (
        ![
            "none",
            "light",
            "medium",
            "full",
            "custom"
        ].includes(level)
    ) {
        fail(
            "INVALID_DESKTOP_LEVEL",
            `Unknown desktop decoration level: ${level}`
        );
    }

    const preset =
        level === "custom"
            ? previous
            : getDesktopDecorationPreset(level);

    const result = {
        level
    };

    for (const key of DESKTOP_KEYS) {
        result[key] =
            level === "custom"
                ? normalizeBoolean(
                    source[key],
                    preset[key] === true
                )
                : preset[key] === true;
    }

    result.patternOpacity =
        normalizeOpacity(
            source.patternOpacity,
            previous.patternOpacity ?? 0.15
        );

    for (const key of PROTECTED_DESKTOP_KEYS) {
        result[key] = false;
    }

    return result;
}

/* =========================================================
   07. SYSTEM SCREEN PREFERENCES
   ========================================================= */

/**
 * These settings are independent from the
 * selected calendar appearance.
 *
 * The future UI uses supported layout options
 * instead of arbitrary CSS or HTML.
 */

function normalizeSystemScreenSettings(
    input = {},
    fallback = {}
) {
    const source = isObject(input)
        ? input
        : {};

    const previous = isObject(fallback)
        ? fallback
        : {};

    function option(key, allowed, defaultValue) {
        const value =
            source[key] ??
            previous[key] ??
            defaultValue;

        if (!allowed.includes(value)) {
            fail(
                "INVALID_SCREEN_SETTING",
                `Invalid system screen option: ${key}`
            );
        }

        return value;
    }

    function fontId(key) {
        const value =
            OWN(source, key)
                ? source[key]
                : previous[key] ?? null;

        return normalizeNullableId(value);
    }

    return {
        layout: "personal-suite",

        clockFormat: option(
            "clockFormat",
            ["24h", "12h"],
            "24h"
        ),

        clockPosition: option(
            "clockPosition",
            ["left", "center"],
            "left"
        ),

        clockSize: option(
            "clockSize",
            ["small", "standard", "large"],
            "large"
        ),

        dateLayout: option(
            "dateLayout",
            ["single-line", "two-lines"],
            "two-lines"
        ),

        displayFontId:
            fontId("displayFontId"),

        headingFontId:
            fontId("headingFontId"),

        bodyFontId:
            fontId("bodyFontId"),

        showWeekday:
            normalizeBoolean(
                source.showWeekday,
                previous.showWeekday ?? true
            ),

        showSeconds:
            normalizeBoolean(
                source.showSeconds,
                previous.showSeconds ?? false
            ),

        showIllustration:
            normalizeBoolean(
                source.showIllustration,
                previous.showIllustration ?? true
            ),

        showBranding:
            normalizeBoolean(
                source.showBranding,
                previous.showBranding ?? true
            ),

        // Mobile illustrations remain disabled.
        showIllustrationOnMobile: false
    };
}

/* =========================================================
   08. COLLECTION NORMALIZATION
   ========================================================= */

function normalizeCollection(
    input,
    fallback = null
) {
    if (!isObject(input)) {
        fail(
            "INVALID_COLLECTION",
            "Collection must be an object."
        );
    }

    const previous = fallback || {};

    const id = assertId(
        input.id ?? previous.id
    );

    const origin =
        previous.origin ??
        input.origin ??
        APPEARANCE_ORIGINS.USER;

    if (
        !Object.values(APPEARANCE_ORIGINS)
            .includes(origin)
    ) {
        fail(
            "INVALID_COLLECTION_ORIGIN",
            "Invalid collection origin."
        );
    }

    const name = normalizeName(
        input.name ?? previous.name
    );

    const scopes = {};

    for (const scope of SCOPES) {
        scopes[scope] = normalizeBoolean(
            input.scopes?.[scope],
            previous.scopes?.[scope] ?? true
        );
    }

    return {
        id,

        name,

        label: normalizeName(
            input.label ??
            previous.label ??
            name
        ),

        description:
            normalizeDescription(
                input.description ??
                previous.description
            ),

        order: normalizeOrder(
            input.order,
            previous.order ?? 100
        ),

        origin,

        enabled: normalizeBoolean(
            input.enabled,
            previous.enabled ?? true
        ),

        removable:
            origin !== APPEARANCE_ORIGINS.BUILTIN,

        scopes
    };
}

/* =========================================================
   09. APPEARANCE NORMALIZATION
   ========================================================= */

function normalizePalette(input, fallback) {
    const source = isObject(input)
        ? input
        : {};

    const result = {};

    for (const key of [
        "background",
        "panel",
        "text",
        "muted",
        "accent",
        "border",
        "clock",
        "details"
    ]) {
        result[key] = normalizeColor(
            source[key],
            fallback[key]
        );
    }

    const onAccent =
        OWN(source, "onAccent")
            ? source.onAccent
            : fallback.onAccent;

    result.onAccent =
        onAccent === null
            ? null
            : normalizeColor(
                onAccent,
                "#FFFFFF"
            );

    return result;
}

function normalizeBackground(input, fallback) {
    const source = isObject(input)
        ? input
        : {};

    const type =
        source.type ??
        fallback.type ??
        "pattern";

    if (
        !["plain", "pattern", "image"]
            .includes(type)
    ) {
        fail(
            "INVALID_BACKGROUND_TYPE",
            `Unknown background type: ${type}`
        );
    }

    const patternSource = {
        ...fallback.pattern,
        ...(
            isObject(source.pattern)
                ? source.pattern
                : {}
        )
    };

    if (!hasPattern(patternSource.id)) {
        fail(
            "UNKNOWN_PATTERN",
            `Unknown pattern: ${patternSource.id}`
        );
    }

    const image = {
        ...fallback.image,
        ...(
            isObject(source.image)
                ? source.image
                : {}
        )
    };

    const fit =
        ["cover", "contain", "fill"]
            .includes(image.fit)
            ? image.fit
            : "cover";

    const position =
        [
            "center",
            "top",
            "bottom",
            "left",
            "right"
        ].includes(image.position)
            ? image.position
            : "center";

    const imageSource =
        normalizeImageSource(image.source);

    if (
        type === "image" &&
        !imageSource
    ) {
        fail(
            "BACKGROUND_IMAGE_REQUIRED",
            "An image background requires an image source."
        );
    }

    return {
        type,

        image: {
            source: imageSource,
            fit,
            position
        },

        pattern:
            normalizePatternSettings(
                patternSource
            )
    };
}

function normalizeRules(value) {
    if (!Array.isArray(value)) {
        fail(
            "INVALID_SCHEDULE",
            "Schedule rules must be an array."
        );
    }

    if (
        value.length >
        MAX_RULES_PER_APPEARANCE
    ) {
        fail(
            "TOO_MANY_RULES",
            "Too many calendar rules."
        );
    }

    const ids = new Set();

    return value.map((entry, index) => {
        const normalized =
            normalizeScheduleRule(entry);

        const id = normalized.id
            ? assertId(normalized.id)
            : `rule-${index + 1}`;

        if (ids.has(id)) {
            fail(
                "DUPLICATE_RULE_ID",
                `Duplicate calendar rule: ${id}`
            );
        }

        ids.add(id);

        return {
            ...normalized,
            id
        };
    });
}

function normalizeActivation(input, fallback) {
    const source = isObject(input)
        ? input
        : {};

    return {
        // Every enabled appearance remains
        // available for manual selection.
        manualAllowed: true,

        automaticEnabled:
            normalizeBoolean(
                source.automaticEnabled,
                fallback.automaticEnabled
            ),

        rules: normalizeRules(
            OWN(source, "rules")
                ? source.rules
                : fallback.rules
        )
    };
}
/* =========================================================
   09A. SYSTEM POLAROID NORMALIZATION
   ========================================================= */

const POLAROID_BOOLEAN_KEYS = Object.freeze([

    "enabled",

    "showFooter",

    "showText",

    "showIcon",

    "showDivider",

    "uppercase"

]);

const POLAROID_COLOR_KEYS = Object.freeze([

    "paper",

    "year",

    "text",

    "divider",

    "icon"

]);

const POLAROID_GEOMETRY_LIMITS = Object.freeze({

    frameWidth: {

        min: 4,

        max: 18

    },

    footerHeight: {

        min: 30,

        max: 60

    },

    iconSize: {

        min: 16,

        max: 40

    },

    dividerHeight: {

        min: 18,

        max: 40

    },

    shadowOpacity: {

        min: 0,

        max: 0.25

    }

});

const MAX_POLAROID_TEXT_LENGTH = 80;


/* ---------------------------------------------------------
   Text normalization
   --------------------------------------------------------- */

function normalizePolaroidText(

    value,

    fallback = ""

) {

    if (value === undefined) {

        return fallback;

    }

    if (typeof value !== "string") {

        fail(

            "INVALID_POLAROID_TEXT",

            "Polaroid text must be a string."

        );

    }

    if (

        value.length >

        MAX_POLAROID_TEXT_LENGTH

    ) {

        fail(

            "POLAROID_TEXT_TOO_LONG",

            `Polaroid text exceeds ${

                MAX_POLAROID_TEXT_LENGTH

            } characters.`

        );

    }

    // Preserve an intentionally empty caption.

    return value

        .replace(/[\r\n\t]+/g, " ")

        .trim();

}


/* ---------------------------------------------------------
   Individual geometry normalization
   --------------------------------------------------------- */

function normalizePolaroidNumber(

    value,

    fallback,

    min,

    max,

    key

) {

    if (value === undefined) {

        return fallback;

    }

    if (

        typeof value !== "number" ||

        !Number.isFinite(value) ||

        value < min ||

        value > max

    ) {

        fail(

            "INVALID_POLAROID_GEOMETRY",

            `Invalid polaroid geometry: ${key}`

        );

    }

    return value;

}


/* ---------------------------------------------------------
   Optional individual colors
   --------------------------------------------------------- */

function normalizePolaroidColors(

    input,

    fallback

) {

    if (

        input !== undefined &&

        !isObject(input)

    ) {

        fail(

            "INVALID_POLAROID_COLORS",

            "Polaroid colors must be an object."

        );

    }

    const source =

        isObject(input)

            ? input

            : {};

    const previous =

        isObject(fallback)

            ? fallback

            : {};

    const result = {};

    for (const key of POLAROID_COLOR_KEYS) {

        const value =

            OWN(source, key)

                ? source[key]

                : previous[key] ?? null;

        // null means automatic palette inheritance.

        if (value === null) {

            result[key] = null;

            continue;

        }

        result[key] = normalizeColor(

            value,

            null

        );

    }

    return result;

}


/* ---------------------------------------------------------
   Polaroid settings
   --------------------------------------------------------- */

export function normalizePolaroidSettings(

    input,

    fallback = null

) {

    if (

        input !== undefined &&

        input !== null &&

        !isObject(input)

    ) {

        fail(

            "INVALID_POLAROID_SETTINGS",

            "Polaroid settings must be an object."

        );

    }

    const defaults =

        getDefaultPolaroidSettings();

    const source =

        isObject(input)

            ? input

            : {};

    const previous = {

        ...defaults,

        ...(

            isObject(fallback)

                ? fallback

                : {}

        ),

        colors: {

            ...defaults.colors,

            ...(

                isObject(fallback?.colors)

                    ? fallback.colors

                    : {}

            )

        }

    };


    // -----------------------------------------------------
    // Protect the dynamic calendar year
    // -----------------------------------------------------

    if (

        OWN(source, "year") ||

        (

            OWN(source, "yearMode") &&

            source.yearMode !== "calendar"

        )

    ) {

        fail(

            "POLAROID_YEAR_PROTECTED",

            "The polaroid year is determined automatically."

        );

    }


    const result = {

        yearMode: "calendar"

    };


    // -----------------------------------------------------
    // Visibility flags
    // -----------------------------------------------------

    for (const key of POLAROID_BOOLEAN_KEYS) {

        if (

            OWN(source, key) &&

            typeof source[key] !== "boolean"

        ) {

            fail(

                "INVALID_POLAROID_FLAG",

                `Invalid polaroid flag: ${key}`

            );

        }

        result[key] =

            normalizeBoolean(

                source[key],

                normalizeBoolean(

                    previous[key],

                    defaults[key]

                )

            );

    }


    // -----------------------------------------------------
    // Editable caption
    // -----------------------------------------------------

    result.text =

        normalizePolaroidText(

            source.text,

            normalizePolaroidText(

                previous.text,

                defaults.text

            )

        );


    // -----------------------------------------------------
    // Registry-backed icon
    // -----------------------------------------------------

    const iconId =

        source.iconId ??

        previous.iconId ??

        defaults.iconId;

    if (

        typeof iconId !== "string" ||

        !hasAppearanceIcon(iconId)

    ) {

        fail(

            "UNKNOWN_POLAROID_ICON",

            `Unknown polaroid icon: ${iconId}`

        );

    }

    result.iconId = iconId;


    // -----------------------------------------------------
    // Color inheritance mode
    // -----------------------------------------------------

    const colorMode =

        source.colorMode ??

        previous.colorMode ??

        defaults.colorMode;

    if (

        !["auto", "custom"].includes(colorMode)

    ) {

        fail(

            "INVALID_POLAROID_COLOR_MODE",

            `Invalid polaroid color mode: ${colorMode}`

        );

    }

    result.colorMode = colorMode;

    result.colors =

        normalizePolaroidColors(

            source.colors,

            previous.colors

        );


    // -----------------------------------------------------
    // Geometry
    // -----------------------------------------------------

    for (const [key, limits] of

        Object.entries(
            POLAROID_GEOMETRY_LIMITS
        )

    ) {

        const base =

            normalizePolaroidNumber(

                previous[key],

                defaults[key],

                limits.min,

                limits.max,

                key

            );

        result[key] =

            normalizePolaroidNumber(

                source[key],

                base,

                limits.min,

                limits.max,

                key

            );

    }


    // Only normalized, supported properties
    // are returned and persisted.

    return result;

}
function normalizeAppearance(
    input,
    fallback = null
) {
    if (!isObject(input)) {
        fail(
            "INVALID_APPEARANCE",
            "Appearance must be an object."
        );
    }

    const previous =
        fallback ||
        getAppearancePreset(
            DEFAULT_APPEARANCE_ID
        );

    const id = assertId(
        input.id ?? previous.id
    );

    const origin =
        input.origin ??
        previous.origin ??
        APPEARANCE_ORIGINS.USER;

    if (
        !Object.values(APPEARANCE_ORIGINS)
            .includes(origin)
    ) {
        fail(
            "INVALID_APPEARANCE_ORIGIN",
            "Invalid appearance origin."
        );
    }

    const name = normalizeName(
        input.name ?? previous.name
    );

    const collectionId = assertId(
        input.collectionId ??
        previous.collectionId
    );

    const availability = {};

    for (const scope of SCOPES) {
        availability[scope] =
            normalizeBoolean(
                input.availability?.[scope],
                previous.availability?.[scope] ?? true
            );
    }

    const desktop = {};

    for (const scope of ["ananel", "milena"]) {
        desktop[scope] =
            normalizeDesktopSettings(
                input.desktop?.[scope],
                previous.desktop?.[scope]
            );
    }

    return {
        schemaVersion:
            APPEARANCE_SCHEMA_VERSION,

        id,
        name,

        label: normalizeName(
            input.label ??
            previous.label ??
            name
        ),

        collectionId,
        origin,

        order: normalizeOrder(
            input.order,
            previous.order ?? 100
        ),

        enabled: normalizeBoolean(
            input.enabled,
            previous.enabled ?? true
        ),

        editable: true,

        removable:
            origin !== APPEARANCE_ORIGINS.BUILTIN,

        restorable: true,

        palette:
            normalizePalette(
                input.palette,
                previous.palette
            ),

        background:
            normalizeBackground(
                input.background,
                previous.background
            ),

        availability,

        activation:
            normalizeActivation(
                input.activation,
                previous.activation
            ),

        desktop,
        polaroid:
            normalizePolaroidSettings(

                input.polaroid,

                previous.id === id &&

                    isObject(previous.polaroid)

                    ? previous.polaroid

                    : getPolaroidPreset(
                        id,
                        name
                    )

            ),
        illustrations:
            normalizeIllustrations(
                input.illustrations,
                previous.illustrations
            )
    };
}

/* =========================================================
   10. SCOPE SETTINGS NORMALIZATION
   ========================================================= */

function normalizeScopeSettings(
    scope,
    input = {},
    fallback = null
) {
    assertScope(scope);

    const defaults =
        getDefaultScopeSettings(scope);

    const previous =
        fallback || defaults;

    const source = isObject(input)
        ? input
        : {};

    const mode =
        source.mode ??
        previous.mode;

    if (
        !Object.values(APPEARANCE_MODES)
            .includes(mode)
    ) {
        fail(
            "INVALID_APPEARANCE_MODE",
            `Unknown appearance mode: ${mode}`
        );
    }

    const collectionAvailability =
        normalizeBooleanMap({
            ...previous.collectionAvailability,
            ...source.collectionAvailability
        });

    const appearanceAvailability =
        normalizeBooleanMap({
            ...previous.appearanceAvailability,
            ...source.appearanceAvailability
        });

    const illustration = {
        ...previous.illustration,
        ...source.illustration
    };

    const result = {
        schemaVersion:
            APPEARANCE_SCHEMA_VERSION,

        scope,

        enabled: normalizeBoolean(
            source.enabled,
            previous.enabled
        ),

        mode,

        baseAppearanceId:
            normalizeNullableId(
                OWN(source, "baseAppearanceId")
                    ? source.baseAppearanceId
                    : previous.baseAppearanceId
            ),

        manualAppearanceId:
            mode === APPEARANCE_MODES.MANUAL
                ? normalizeNullableId(
                    OWN(source, "manualAppearanceId")
                        ? source.manualAppearanceId
                        : previous.manualAppearanceId
                )
                : null,

        collectionAvailability,

        appearanceAvailability,

        illustration: {
            enabled:
                normalizeBoolean(
                    illustration.enabled,
                    true
                ),

            automatic:
                normalizeBoolean(
                    illustration.automatic,
                    true
                ),

            userSource:
                normalizeImageSource(
                    illustration.userSource
                ),

            defaultSource:
                normalizeImageSource(
                    illustration.defaultSource
                ),

            fallback:
                scope === "system"
                    ? "system-default"
                    : "existing-profile-placeholder"
        }
    };

    if (scope === "system") {
        result.illustration.defaultSource =
            result.illustration.defaultSource ||
            DEFAULT_SYSTEM_ILLUSTRATION;

        result.screen =
            normalizeSystemScreenSettings(
                source.screen,
                previous.screen
            );
    } else {
        result.desktop =
            normalizeDesktopSettings(
                source.desktop,
                previous.desktop
            );
    }

    return result;
}

/* =========================================================
   11. INITIAL DATA
   ========================================================= */

/**
 * Built-in appearances are not duplicated
 * in the persisted record.
 *
 * User seed appearances are installed once.
 * Their deletion remains permanent unless
 * explicitly restored.
 */

function createInitialData() {
    const defaultCollections =
        getAppearanceCollections();

    return {
        schemaVersion:
            SESSION_APPEARANCE_SCHEMA_VERSION,

        registryVersion:
            APPEARANCE_REGISTRY_VERSION,

        createdAt: nowISO(),
        updatedAt: nowISO(),

        seedInstallation: {
            installed: true,

            version:
                APPEARANCE_REGISTRY_VERSION
        },

        deletedSeedAppearanceIds: [],
        deletedSeedCollectionIds: [],

        builtinOverrides: {},
        collectionOverrides: {},

        userCollections:
            defaultCollections
                .filter(
                    item =>
                        item.origin ===
                        APPEARANCE_ORIGINS.USER_SEED
                )
                .map(
                    item =>
                        normalizeCollection(item)
                ),

        userAppearances:
            getUserSeedAppearances()
                .map(
                    item =>
                        normalizeAppearance(
                            item,
                            item
                        )
                ),

        scopes: Object.fromEntries(
            SCOPES.map(scope => [
                scope,

                normalizeScopeSettings(
                    scope,
                    getDefaultScopeSettings(scope)
                )
            ])
        ),

        lastOperationId: null
    };
}

/* =========================================================
   12. EFFECTIVE COLLECTIONS AND APPEARANCES
   ========================================================= */

function buildCollections(data) {
    const builtins =
        getAppearanceCollections()
            .filter(
                item =>
                    item.origin ===
                    APPEARANCE_ORIGINS.BUILTIN
            )
            .map(item =>
                normalizeCollection(
                    {
                        ...item,
                        ...data.collectionOverrides[item.id],

                        id: item.id,
                        origin: item.origin
                    },
                    item
                )
            );

    return [
        ...builtins,
        ...data.userCollections.map(clone)
    ].sort(compareOrder);
}

function buildAppearances(data) {
    const builtins =
        getBuiltinAppearances()
            .map(item =>
                normalizeAppearance(
                    {
                        ...data.builtinOverrides[item.id],

                        id: item.id,
                        origin: item.origin
                    },
                    item
                )
            );

    return [
        ...builtins,
        ...data.userAppearances.map(clone)
    ];
}

function findCollection(data, id) {
    return buildCollections(data)
        .find(item => item.id === id) ||
        null;
}

function findAppearance(data, id) {
    return buildAppearances(data)
        .find(item => item.id === id) ||
        null;
}

function requireCollection(data, id) {
    const collection =
        findCollection(
            data,
            assertId(id)
        );

    if (!collection) {
        fail(
            "COLLECTION_NOT_FOUND",
            `Collection not found: ${id}`
        );
    }

    return collection;
}

function requireAppearance(data, id) {
    const appearance =
        findAppearance(
            data,
            assertId(id)
        );

    if (!appearance) {
        fail(
            "APPEARANCE_NOT_FOUND",
            `Appearance not found: ${id}`
        );
    }

    return appearance;
}

/* =========================================================
   13. STORED DATA VALIDATION
   ========================================================= */

function validateUniqueIds(items, label) {
    const ids = new Set();

    for (const item of items) {
        assertId(item.id);

        if (ids.has(item.id)) {
            fail(
                "DUPLICATE_ID",
                `Duplicate ${label}: ${item.id}`
            );
        }

        ids.add(item.id);
    }

    return ids;
}

function normalizeStoredData(input) {
    if (
        !isObject(input) ||
        input.schemaVersion !==
            SESSION_APPEARANCE_SCHEMA_VERSION
    ) {
        fail(
            "UNSUPPORTED_APPEARANCE_SCHEMA",
            "Unsupported appearance data schema."
        );
    }

    if (
        !isObject(input.seedInstallation) ||
        input.seedInstallation.installed !== true
    ) {
        fail(
            "INVALID_SEED_INSTALLATION",
            "Appearance seed installation is invalid."
        );
    }

    if (
        !Array.isArray(input.userAppearances) ||
        !Array.isArray(input.userCollections) ||
        !Array.isArray(input.deletedSeedAppearanceIds) ||
        !Array.isArray(input.deletedSeedCollectionIds) ||
        !isObject(input.builtinOverrides) ||
        !isObject(input.collectionOverrides) ||
        !isObject(input.scopes)
    ) {
        fail(
            "INVALID_APPEARANCE_DATA",
            "Appearance record is incomplete."
        );
    }

    const data = {
        schemaVersion:
            SESSION_APPEARANCE_SCHEMA_VERSION,

        registryVersion:
            input.registryVersion,

        createdAt:
            input.createdAt,

        updatedAt:
            input.updatedAt,

        seedInstallation:
            clone(input.seedInstallation),

        deletedSeedAppearanceIds: [
            ...new Set(
                input.deletedSeedAppearanceIds
                    .map(assertId)
            )
        ],

        deletedSeedCollectionIds: [
            ...new Set(
                input.deletedSeedCollectionIds
                    .map(assertId)
            )
        ],

        builtinOverrides: {},
        collectionOverrides: {},

        userCollections:
            input.userCollections.map(item => {
                const normalized =
                    normalizeCollection(item);

                if (
                    normalized.origin ===
                    APPEARANCE_ORIGINS.BUILTIN
                ) {
                    fail(
                        "INVALID_USER_COLLECTION",
                        "A user collection cannot claim built-in origin."
                    );
                }

                return normalized;
            }),

        userAppearances:
            input.userAppearances.map(item => {
                const normalized =
                    normalizeAppearance(
                        item,
                        item
                    );

                if (
                    normalized.origin ===
                    APPEARANCE_ORIGINS.BUILTIN
                ) {
                    fail(
                        "INVALID_USER_APPEARANCE",
                        "A user appearance cannot claim built-in origin."
                    );
                }

                return normalized;
            }),

        scopes: {},

        lastOperationId:
            typeof input.lastOperationId === "string"
                ? input.lastOperationId
                : null
    };

    const builtinAppearances =
        getBuiltinAppearances();

    const builtinCollections =
        getAppearanceCollections().filter(
            item =>
                item.origin ===
                APPEARANCE_ORIGINS.BUILTIN
        );

    for (const [id, override] of Object.entries(
        input.builtinOverrides
    )) {
        const original =
            builtinAppearances.find(
                item => item.id === id
            );

        if (!original || !isObject(override)) {
            fail(
                "INVALID_BUILTIN_OVERRIDE",
                `Invalid built-in override: ${id}`
            );
        }

        // Keep only fields defined by the schema.
        data.builtinOverrides[id] =
            normalizeAppearance(
                {
                    ...override,
                    id,
                    origin: original.origin
                },
                original
            );
    }

    for (const [id, override] of Object.entries(
        input.collectionOverrides
    )) {
        const original =
            builtinCollections.find(
                item => item.id === id
            );

        if (!original || !isObject(override)) {
            fail(
                "INVALID_COLLECTION_OVERRIDE",
                `Invalid collection override: ${id}`
            );
        }

        data.collectionOverrides[id] =
            normalizeCollection(
                {
                    ...override,
                    id,
                    origin: original.origin
                },
                original
            );
    }

    for (const scope of SCOPES) {
        if (!isObject(input.scopes[scope])) {
            fail(
                "MISSING_SCOPE_SETTINGS",
                `Missing settings: ${scope}`
            );
        }

        data.scopes[scope] =
            normalizeScopeSettings(
                scope,
                input.scopes[scope]
            );
    }

    const collectionIds =
        validateUniqueIds(
            buildCollections(data),
            "collection"
        );

    const appearances =
        buildAppearances(data);

    validateUniqueIds(
        appearances,
        "appearance"
    );

    for (const appearance of appearances) {
        if (
            !collectionIds.has(
                appearance.collectionId
            )
        ) {
            fail(
                "ORPHAN_APPEARANCE",
                `Appearance has no collection: ${appearance.id}`
            );
        }

        if (
            data.deletedSeedAppearanceIds
                .includes(appearance.id)
        ) {
            fail(
                "DELETED_SEED_PRESENT",
                `Deleted seed is still present: ${appearance.id}`
            );
        }
    }

    for (const collection of buildCollections(data)) {
        if (
            data.deletedSeedCollectionIds
                .includes(collection.id)
        ) {
            fail(
                "DELETED_COLLECTION_PRESENT",
                `Deleted collection is still present: ${collection.id}`
            );
        }
    }

    return data;
}

/* =========================================================
   14. STORAGE AND CONCURRENCY
   ========================================================= */

export function isLockAvailable() {
    return (
        typeof globalThis.navigator?.locks?.request ===
        "function"
    );
}

function withWriteLock(callback) {
    if (!isLockAvailable()) {
        fail(
            "APPEARANCE_LOCK_UNAVAILABLE",
            "Appearance writes require Web Locks."
        );
    }

    return globalThis.navigator.locks.request(
        LOCK_NAME,
        {
            mode: "exclusive"
        },
        callback
    );
}

function enqueue(callback) {
    const expectedGeneration = generation;

    pendingOperations += 1;

    const operation = operationQueue.then(
        async () => {
            if (generation !== expectedGeneration) {
                fail(
                    "CONTROLLER_DESTROYED",
                    "Appearance operation was cancelled."
                );
            }

            return callback(expectedGeneration);
        }
    );

    operationQueue = operation.catch(
        () => {}
    );

    return operation.finally(() => {
        pendingOperations =
            Math.max(
                0,
                pendingOperations - 1
            );
    });
}

async function readStoredRecord() {
    const record = await readRecord(
        STORAGE_KEY,
        {
            provider: STORAGE_PROVIDER,
            scope: STORAGE_SCOPE,

            maxSchemaVersion:
                SESSION_APPEARANCE_SCHEMA_VERSION
        }
    );

    if (record === null) {
        return null;
    }

    return {
        revision: record.revision,
        updatedAt: record.updatedAt,

        data:
            normalizeStoredData(
                record.data
            )
    };
}

async function persistData(
    data,
    expectedRevision,
    operationId
) {
    const normalized =
        normalizeStoredData({
            ...data,
            registryVersion:
                APPEARANCE_REGISTRY_VERSION,
            updatedAt: nowISO(),

            lastOperationId: operationId
        });

    const result = await write(
        STORAGE_KEY,
        normalized,
        {
            provider: STORAGE_PROVIDER,

            scope: STORAGE_SCOPE,

            schemaVersion:
                SESSION_APPEARANCE_SCHEMA_VERSION,

            expectedRevision,

            visibility: "private",

            source: "appearance-controller",

            operationId
        }
    );

    if (
        !result ||
        result.revision !==
            expectedRevision + 1
    ) {
        fail(
            "APPEARANCE_SAVE_UNVERIFIED",
            "Appearance save could not be verified."
        );
    }

    const verification =
        await readStoredRecord();

    if (
        !verification ||
        verification.revision !== result.revision ||
        verification.data.lastOperationId !== operationId
    ) {
        fail(
            "APPEARANCE_SAVE_UNVERIFIED",
            "Saved appearance record does not match the operation."
        );
    }

    return verification;
}

/* =========================================================
   15. CHANGE NOTIFICATIONS
   ========================================================= */

function publish(type, detail = {}) {
    const event = {
        type,

        timestamp: nowISO(),

        revision: currentRevision,

        ...clone(detail)
    };

    for (const listener of [...listeners]) {
        try {
            listener(clone(event));
        } catch (error) {
            console.error(
                "[DUAL Appearance] Listener failed.",
                error
            );
        }
    }

    const eventName =
        EVENTS.SESSION_SCREEN_APPEARANCE_CHANGED;

    if (eventName) {
        try {
            emit(
                eventName,
                clone(event)
            );
        } catch (error) {
            console.error(
                "[DUAL Appearance] Event failed.",
                error
            );
        }
    }
}

function rememberError(error) {
    lastError = {
        code:
            error.code ||
            "APPEARANCE_ERROR",

        message:
            error.message,

        timestamp:
            nowISO()
    };
}

export function subscribe(listener) {
    if (typeof listener !== "function") {
        fail(
            "INVALID_LISTENER",
            "Appearance listener must be a function."
        );
    }

    listeners.add(listener);

    return () => listeners.delete(listener);
}

/* =========================================================
   16. CALENDAR RESOLUTION
   ========================================================= */

function createResolutionOptions(
    data,
    date = Date.now()
) {
    return {
        appearances:
            buildAppearances(data),

        collections:
            buildCollections(data),

        settingsByScope:
            data.scopes,

        date
    };
}

function resolveData(
    data,
    date = Date.now()
) {
    return resolveAllAppearances(
        createResolutionOptions(
            data,
            date
        )
    );
}

function createResolutionSignature(resolutions) {
    return JSON.stringify(
        SCOPES.map(scope => {
            const result = resolutions[scope];

            return [
                scope,
                result.calendarDate,
                result.source,
                result.appearanceId,
                result.appearance
            ];
        })
    );
}

function updateResolutions({
    force = false,
    notify = true
} = {}) {
    if (!currentData) {
        return null;
    }

    const next =
        resolveData(currentData);

    const signature =
        createResolutionSignature(next);

    const changed =
        signature !==
        lastResolutionSignature;

    activeResolutions = next;

    lastResolutionSignature =
        signature;

    lastRefreshAt = nowISO();

    if (
        notify &&
        (changed || force)
    ) {
        publish(
            "appearance-resolved",
            {
                scopes: SCOPES.map(scope => ({
                    scope,

                    appearanceId:
                        next[scope].appearanceId,

                    source:
                        next[scope].source,

                    calendarDate:
                        next[scope].calendarDate
                }))
            }
        );
    }

    return clone(next);
}

export function refresh({
    force = false
} = {}) {
    assertInitialized();

    return updateResolutions({
        force
    });
}

/* =========================================================
   17. CROSS-TAB RELOAD
   ========================================================= */

function adoptRecord(
    record,
    {
        saved = false,
        notify = true
    } = {}
) {
    currentData = record.data;
    currentRevision = record.revision;

    if (saved) {
        lastSavedAt =
            record.updatedAt ||
            nowISO();
    }

    lastError = null;

    return updateResolutions({
        force: true,
        notify
    });
}

export function reload() {
    return enqueue(async expectedGeneration => {
        assertInitialized();

        try {
            const record =
                await readStoredRecord();

            if (
                generation !==
                expectedGeneration
            ) {
                return null;
            }

            if (!record) {
                fail(
                    "APPEARANCE_RECORD_MISSING",
                    "Stored appearance settings are missing."
                );
            }

            if (
                record.revision !== currentRevision
            ) {
                adoptRecord(record);
            } else {
                refresh();
            }

            return getState();
        } catch (error) {
            rememberError(error);

            publish(
                "appearance-reload-failed",
                {
                    error: lastError
                }
            );

            throw error;
        }
    });
}

function requestReload() {
    if (!initialized) {
        return;
    }

    reload().catch(error => {
        console.error(
            "[DUAL Appearance] Reload failed.",
            error
        );
    });
}

function onStorageEvent(event) {
    if (
        event.key === PHYSICAL_STORAGE_KEY ||
        event.key === null
    ) {
        requestReload();
    }
}

function onVisibilityChange() {
    if (
        typeof document !== "undefined" &&
        document.visibilityState === "visible"
    ) {
        requestReload();
    }
}

function onWindowFocus() {
    requestReload();
}

function onPageShow() {
    requestReload();
}

/* =========================================================
   18. INITIALIZATION AND CLEANUP
   ========================================================= */

function startMonitoring() {
    if (refreshTimer !== null) {
        clearInterval(refreshTimer);
    }

    refreshTimer = setInterval(
        () => {
            if (
                initialized &&
                (
                    typeof document === "undefined" ||
                    document.visibilityState === "visible"
                )
            ) {
                try {
                    refresh();
                } catch (error) {
                    rememberError(error);
                }
            }
        },
        REFRESH_INTERVAL_MS
    );

    if (
        typeof globalThis.addEventListener ===
        "function"
    ) {
        globalThis.addEventListener(
            "storage",
            onStorageEvent
        );

        globalThis.addEventListener(
            "focus",
            onWindowFocus
        );

        globalThis.addEventListener(
            "pageshow",
            onPageShow
        );
    }

    if (typeof document !== "undefined") {
        document.addEventListener(
            "visibilitychange",
            onVisibilityChange
        );
    }

    unsubscribeStorage =
        subscribeChanges(change => {
            if (
                change.provider !== STORAGE_PROVIDER ||
                change.key !== STORAGE_KEY ||
                change.scope !== STORAGE_SCOPE
            ) {
                return;
            }

            if (
                change.revision !== undefined &&
                change.revision === currentRevision
            ) {
                return;
            }

            requestReload();
        });
}

function stopMonitoring() {
    if (refreshTimer !== null) {
        clearInterval(refreshTimer);
        refreshTimer = null;
    }

    if (unsubscribeStorage) {
        unsubscribeStorage();
        unsubscribeStorage = null;
    }

    if (
        typeof globalThis.removeEventListener ===
        "function"
    ) {
        globalThis.removeEventListener(
            "storage",
            onStorageEvent
        );

        globalThis.removeEventListener(
            "focus",
            onWindowFocus
        );

        globalThis.removeEventListener(
            "pageshow",
            onPageShow
        );
    }

    if (typeof document !== "undefined") {
        document.removeEventListener(
            "visibilitychange",
            onVisibilityChange
        );
    }
}

export function initialize() {
    if (initialized) {
        return Promise.resolve(
            getState()
        );
    }

    if (initializationPromise) {
        return initializationPromise;
    }

    const expectedGeneration = generation;

    initializationPromise = (
        async () => {
            try {
                let record =
                    await readStoredRecord();

                if (!record) {
                    record = await withWriteLock(
                        async () => {
                            const existing =
                                await readStoredRecord();

                            if (existing) {
                                return existing;
                            }

                            if (
                                generation !==
                                expectedGeneration
                            ) {
                                fail(
                                    "CONTROLLER_DESTROYED",
                                    "Appearance initialization was cancelled."
                                );
                            }

                            return persistData(
                                createInitialData(),
                                0,
                                createOperationId()
                            );
                        }
                    );
                }

                if (
                    generation !==
                    expectedGeneration
                ) {
                    fail(
                        "CONTROLLER_DESTROYED",
                        "Appearance initialization was cancelled."
                    );
                }

                adoptRecord(record, {
                    notify: false
                });

                initialized = true;

                startMonitoring();

                publish(
                    "appearance-initialized",
                    {
                        scopes: [...SCOPES]
                    }
                );

                return getState();
            } catch (error) {
                initialized = false;

                stopMonitoring();
                rememberError(error);

                throw error;
            }
        }
    )().finally(() => {
        if (
            generation ===
            expectedGeneration
        ) {
            initializationPromise = null;
        }
    });

    return initializationPromise;
}

export function destroy() {
    generation += 1;

    initialized = false;

    stopMonitoring();

    previews.clear();
    listeners.clear();

    currentData = null;
    activeResolutions = null;

    currentRevision = 0;

    lastResolutionSignature = null;

    initializationPromise = null;

    lastRefreshAt = null;
    lastSavedAt = null;
    lastError = null;
}

/* =========================================================
   19. TRANSACTIONAL MUTATION
   ========================================================= */

function mutate(
    action,
    callback,
    {
        expectedRevision,
        operationId = createOperationId()
    } = {}
) {
    assertInitialized();

    return enqueue(
        expectedGeneration =>
            withWriteLock(async () => {
                try {
                    const record =
                        await readStoredRecord();

                    if (!record) {
                        fail(
                            "APPEARANCE_RECORD_MISSING",
                            "Stored appearance settings are missing."
                        );
                    }

                    if (
                        generation !== expectedGeneration
                    ) {
                        fail(
                            "CONTROLLER_DESTROYED",
                            "Appearance operation was cancelled."
                        );
                    }

                    if (
                        expectedRevision !== undefined &&
                        record.revision !== expectedRevision
                    ) {
                        fail(
                            "APPEARANCE_REVISION_CONFLICT",
                            "Settings changed. Refresh before saving."
                        );
                    }

                    const draft =
                        clone(record.data);

                    const result =
                        callback(draft);

                    if (
                        generation !== expectedGeneration
                    ) {
                        fail(
                            "CONTROLLER_DESTROYED",
                            "Appearance operation was cancelled."
                        );
                    }

                    const saved =
                        await persistData(
                            draft,
                            record.revision,
                            operationId
                        );

                    if (
                        generation === expectedGeneration
                    ) {
                        adoptRecord(saved, {
                            saved: true,
                            notify: false
                        });

                        publish(
                            "appearance-saved",
                            {
                                action,
                                operationId,
                                result
                            }
                        );
                    }

                    return {
                        saved: true,

                        action,
                        operationId,

                        revision: saved.revision,

                        result: clone(
                            result ?? null
                        )
                    };
                } catch (error) {
                    rememberError(error);

                    if (
                        generation ===
                        expectedGeneration
                    ) {
                        publish(
                            "appearance-save-failed",
                            {
                                action,
                                operationId,
                                error: lastError
                            }
                        );
                    }

                    throw error;
                }
            })
    );
}

/* =========================================================
   20. PUBLIC READ OPERATIONS
   ========================================================= */

export function getState() {
    return {
        schemaVersion:
            SESSION_APPEARANCE_SCHEMA_VERSION,

        version:
            SESSION_APPEARANCE_VERSION,

        initialized,

        initializing:
            initializationPromise !== null &&
            !initialized,

        revision: currentRevision,

        registryVersion:
            currentData?.registryVersion ||
            APPEARANCE_REGISTRY_VERSION,

        scopes:
            currentData
                ? clone(currentData.scopes)
                : null,

        resolutions:
            activeResolutions
                ? clone(activeResolutions)
                : null,

        previews:
            [...previews.keys()],

        pendingOperations,

        lastRefreshAt,
        lastSavedAt,

        lastError:
            lastError
                ? clone(lastError)
                : null,

        crossTabLockAvailable:
            isLockAvailable()
    };
}

export function getCollections() {
    assertInitialized();

    return buildCollections(
        currentData
    );
}

export function getCollection(id) {
    assertInitialized();

    return findCollection(
        currentData,
        id
    );
}

export function getAppearances({
    scope = null,
    collectionId = null,
    includeDisabled = true
} = {}) {
    assertInitialized();

    const collections =
        buildCollections(currentData);

    const collectionIndex = new Map(
        collections.map(
            item => [item.id, item]
        )
    );

    if (scope !== null) {
        assertScope(scope);
    }

    return buildAppearances(currentData)
        .filter(appearance => {
            if (
                collectionId !== null &&
                appearance.collectionId !== collectionId
            ) {
                return false;
            }

            if (includeDisabled) {
                return true;
            }

            const collection =
                collectionIndex.get(
                    appearance.collectionId
                );

            if (scope === null) {
                return (
                    appearance.enabled &&
                    collection?.enabled === true
                );
            }

            return getAppearanceAvailability({
                appearance,
                collection,
                scope,

                settings:
                    currentData.scopes[scope]
            }).available;
        })
        .sort((a, b) => {
            const first =
                collectionIndex.get(
                    a.collectionId
                );

            const second =
                collectionIndex.get(
                    b.collectionId
                );

            return (
                compareOrder(first, second) ||
                compareOrder(a, b)
            );
        });
}

export function getAppearance(id) {
    assertInitialized();

    return findAppearance(
        currentData,
        id
    );
}

export function getScopeSettings(scope) {
    assertInitialized();
    assertScope(scope);

    return clone(
        currentData.scopes[scope]
    );
}

export function getResolution(
    scope,
    {
        includePreview = true
    } = {}
) {
    assertInitialized();
    assertScope(scope);

    if (
        includePreview &&
        previews.has(scope)
    ) {
        return clone(
            previews.get(scope)
        );
    }

    return clone(
        activeResolutions[scope]
    );
}

export function resolveForDate(
    scope,
    date,
    {
        timeZone = null
    } = {}
) {
    assertInitialized();
    assertScope(scope);

    return resolveAppearance({
        scope,
        date,
        timeZone,

        appearances:
            buildAppearances(currentData),

        collections:
            buildCollections(currentData),

        settings:
            currentData.scopes[scope]
    });
}

/* =========================================================
   21. APPEARANCE WRITING HELPERS
   ========================================================= */

function storeAppearance(data, appearance) {
    requireCollection(
        data,
        appearance.collectionId
    );

    if (
        appearance.origin ===
        APPEARANCE_ORIGINS.BUILTIN
    ) {
        data.builtinOverrides[
            appearance.id
        ] = clone(appearance);

        return;
    }

    const index =
        data.userAppearances.findIndex(
            item => item.id === appearance.id
        );

    if (index === -1) {
        data.userAppearances.push(
            clone(appearance)
        );
    } else {
        data.userAppearances[index] =
            clone(appearance);
    }
}

function storeCollection(data, collection) {
    if (
        collection.origin ===
        APPEARANCE_ORIGINS.BUILTIN
    ) {
        data.collectionOverrides[
            collection.id
        ] = clone(collection);

        return;
    }

    const index =
        data.userCollections.findIndex(
            item => item.id === collection.id
        );

    if (index === -1) {
        data.userCollections.push(
            clone(collection)
        );
    } else {
        data.userCollections[index] =
            clone(collection);
    }
}

function clearAppearanceReferences(data, id) {
    for (const scope of SCOPES) {
        const settings =
            data.scopes[scope];

        delete settings.appearanceAvailability[id];

        if (
            settings.manualAppearanceId === id
        ) {
            settings.manualAppearanceId = null;
            settings.mode =
                APPEARANCE_MODES.AUTO;
        }

        if (
            settings.baseAppearanceId === id
        ) {
            settings.baseAppearanceId =
                scope === "system"
                    ? DEFAULT_APPEARANCE_ID
                    : null;
        }
    }
}

/* =========================================================
   22. COLLECTION MANAGEMENT
   ========================================================= */

export function createCollection(
    input,
    options = {}
) {
    const id =
        createEntityId("collection");

    return mutate(
        "create-collection",

        data => {
            const collection =
                normalizeCollection({
                    ...input,

                    id,

                    origin:
                        APPEARANCE_ORIGINS.USER
                });

            storeCollection(
                data,
                collection
            );

            return collection;
        },

        options
    );
}

export function updateCollection(
    id,
    patch,
    options = {}
) {
    if (!isObject(patch)) {
        fail(
            "INVALID_COLLECTION_PATCH",
            "Collection patch must be an object."
        );
    }

    return mutate(
        "update-collection",

        data => {
            const original =
                requireCollection(data, id);

            const updated =
                normalizeCollection(
                    {
                        ...patch,

                        id: original.id,

                        origin:
                            original.origin
                    },
                    original
                );

            storeCollection(
                data,
                updated
            );

            return updated;
        },

        options
    );
}

export function setCollectionEnabled(
    id,
    enabled,
    options = {}
) {
    if (typeof enabled !== "boolean") {
        fail(
            "INVALID_ENABLED_STATE",
            "Enabled state must be boolean."
        );
    }

    return updateCollection(
        id,
        { enabled },
        options
    );
}

export function setCollectionAvailability(
    scope,
    id,
    enabled,
    options = {}
) {
    assertScope(scope);

    if (typeof enabled !== "boolean") {
        fail(
            "INVALID_ENABLED_STATE",
            "Enabled state must be boolean."
        );
    }

    return mutate(
        "set-collection-availability",

        data => {
            requireCollection(data, id);

            data.scopes[scope]
                .collectionAvailability[id] =
                    enabled;

            return {
                scope,
                collectionId: id,
                enabled
            };
        },

        options
    );
}

export function deleteCollection(
    id,
    {
        confirmed = false,
        moveTo = "custom",
        ...options
    } = {}
) {
    assertConfirmed(confirmed);

    return mutate(
        "delete-collection",

        data => {
            const collection =
                requireCollection(data, id);

            if (!collection.removable) {
                fail(
                    "COLLECTION_PROTECTED",
                    "Built-in collections cannot be deleted."
                );
            }

            if (moveTo === id) {
                fail(
                    "INVALID_DESTINATION_COLLECTION",
                    "Destination must differ from the deleted collection."
                );
            }

            requireCollection(
                data,
                moveTo
            );

            // Never silently delete appearances
            // belonging to the removed collection.

            const moved =
                buildAppearances(data)
                    .filter(
                        item =>
                            item.collectionId === id
                    );

            for (const item of moved) {
                storeAppearance(
                    data,
                    {
                        ...item,
                        collectionId: moveTo
                    }
                );
            }

            data.userCollections =
                data.userCollections.filter(
                    item => item.id !== id
                );

            if (
                collection.origin ===
                APPEARANCE_ORIGINS.USER_SEED
            ) {
                data.deletedSeedCollectionIds =
                    [
                        ...new Set([
                            ...data.deletedSeedCollectionIds,
                            id
                        ])
                    ];
            }

            for (const scope of SCOPES) {
                delete data.scopes[scope]
                    .collectionAvailability[id];
            }

            return {
                deletedCollectionId: id,

                movedAppearanceIds:
                    moved.map(item => item.id),

                destinationCollectionId:
                    moveTo
            };
        },

        options
    );
}

/* =========================================================
   23. APPEARANCE MANAGEMENT
   ========================================================= */

export function createAppearance(
    input,
    options = {}
) {
    if (!isObject(input)) {
        fail(
            "INVALID_APPEARANCE",
            "Appearance must be an object."
        );
    }

    normalizeName(input.name);

    if (!input.collectionId) {
        fail(
            "COLLECTION_REQUIRED",
            "An appearance collection is required."
        );
    }

    const id =
        createEntityId("appearance");

    return mutate(
        "create-appearance",

        data => {
            requireCollection(
                data,
                input.collectionId
            );

            const base =
                getAppearancePreset(
                    DEFAULT_APPEARANCE_ID
                );

            base.activation = {
                manualAllowed: true,
                automaticEnabled: false,
                rules: []
            };

            for (const scope of SCOPES) {
                base.illustrations[scope].source =
                    null;

                base.illustrations[scope].automatic =
                    true;
            }

            const appearance =
                normalizeAppearance(
                    {
                        ...input,

                        id,

                        label:
                            input.label ??
                            input.name,

                        origin:
                            APPEARANCE_ORIGINS.USER
                    },
                    base
                );

            storeAppearance(
                data,
                appearance
            );

            return appearance;
        },

        options
    );
}

export function updateAppearance(
    id,
    patch,
    options = {}
) {
    if (!isObject(patch)) {
        fail(
            "INVALID_APPEARANCE_PATCH",
            "Appearance patch must be an object."
        );
    }

    return mutate(
        "update-appearance",

        data => {
            const original =
                requireAppearance(data, id);

            const updated =
                normalizeAppearance(
                    {
                        ...patch,

                        id: original.id,

                        label:
                            patch.label ??
                            patch.name ??
                            original.label,

                        origin:
                            original.origin
                    },
                    original
                );

            storeAppearance(
                data,
                updated
            );

            return updated;
        },

        options
    );
}

export function duplicateAppearance(
    id,
    {
        name,
        collectionId,
        copySchedule = false,
        ...options
    } = {}
) {
    const newId =
        createEntityId("appearance");

    return mutate(
        "duplicate-appearance",

        data => {
            const original =
                requireAppearance(data, id);

            const targetCollection =
                collectionId ??
                original.collectionId;

            requireCollection(
                data,
                targetCollection
            );

            const newName =
                normalizeName(
                    name ??
                    `${original.name} — копия`
                        .slice(
                            0,
                            MAX_NAME_LENGTH
                        )
                );

            const copy =
                normalizeAppearance(
                    {
                        ...original,

                        id: newId,

                        name: newName,
                        label: newName,

                        collectionId:
                            targetCollection,

                        origin:
                            APPEARANCE_ORIGINS.USER,

                        enabled: true,

                        activation:
                            copySchedule
                                ? clone(
                                    original.activation
                                )
                                : {
                                    manualAllowed: true,
                                    automaticEnabled: false,
                                    rules: []
                                }
                    },
                    original
                );

            storeAppearance(
                data,
                copy
            );

            return copy;
        },

        options
    );
}

export function moveAppearance(
    id,
    collectionId,
    options = {}
) {
    return updateAppearance(
        id,
        { collectionId },
        options
    );
}

export function setAppearanceEnabled(
    id,
    enabled,
    options = {}
) {
    if (typeof enabled !== "boolean") {
        fail(
            "INVALID_ENABLED_STATE",
            "Enabled state must be boolean."
        );
    }

    return updateAppearance(
        id,
        { enabled },
        options
    );
}

export function setAppearanceAvailability(
    scope,
    id,
    enabled,
    options = {}
) {
    assertScope(scope);

    if (typeof enabled !== "boolean") {
        fail(
            "INVALID_ENABLED_STATE",
            "Enabled state must be boolean."
        );
    }

    return mutate(
        "set-appearance-availability",

        data => {
            requireAppearance(data, id);

            data.scopes[scope]
                .appearanceAvailability[id] =
                    enabled;

            return {
                scope,

                appearanceId: id,

                enabled
            };
        },

        options
    );
}

export function deleteAppearance(
    id,
    {
        confirmed = false,
        ...options
    } = {}
) {
    assertConfirmed(confirmed);

    return mutate(
        "delete-appearance",

        data => {
            const appearance =
                requireAppearance(data, id);

            if (!appearance.removable) {
                fail(
                    "APPEARANCE_PROTECTED",
                    "Built-in appearances cannot be deleted."
                );
            }

            data.userAppearances =
                data.userAppearances.filter(
                    item => item.id !== id
                );

            if (
                appearance.origin ===
                APPEARANCE_ORIGINS.USER_SEED
            ) {
                data.deletedSeedAppearanceIds =
                    [
                        ...new Set([
                            ...data.deletedSeedAppearanceIds,
                            id
                        ])
                    ];
            }

            clearAppearanceReferences(
                data,
                id
            );

            return {
                deletedAppearanceId: id
            };
        },

        options
    ).then(result => {
        for (const [scope, preview] of previews) {
            if (
                preview.appearanceId === id
            ) {
                clearPreview(scope);
            }
        }

        return result;
    });
}

/* =========================================================
   24. FACTORY RESTORATION
   ========================================================= */

export function resetAppearance(
    id,
    {
        confirmed = false,
        ...options
    } = {}
) {
    assertConfirmed(confirmed);

    return mutate(
        "reset-appearance",

        data => {
            const current =
                requireAppearance(data, id);

            const factory =
                getAppearancePreset(id);

            if (!factory) {
                fail(
                    "NO_FACTORY_PRESET",
                    "This appearance has no factory preset."
                );
            }

            // If the original collection was deleted,
            // retain the current valid collection.

            if (
                !findCollection(
                    data,
                    factory.collectionId
                )
            ) {
                factory.collectionId =
                    current.collectionId;
            }

            if (
                current.origin ===
                APPEARANCE_ORIGINS.BUILTIN &&
                factory.collectionId ===
                    getAppearancePreset(id).collectionId
            ) {
                delete data.builtinOverrides[id];
            } else {
                storeAppearance(
                    data,
                    normalizeAppearance(
                        factory,
                        factory
                    )
                );
            }

            for (const scope of SCOPES) {
                delete data.scopes[scope]
                    .appearanceAvailability[id];
            }

            return {
                appearanceId: id,

                restored: true
            };
        },

        options
    );
}

export function restoreSeedAppearance(
    id,
    {
        confirmed = false,
        ...options
    } = {}
) {
    assertConfirmed(confirmed);

    return mutate(
        "restore-seed-appearance",

        data => {
            const seed =
                getUserSeedAppearances()
                    .find(
                        item => item.id === id
                    );

            if (!seed) {
                fail(
                    "UNKNOWN_SEED",
                    "Unknown initial user appearance."
                );
            }

            if (findAppearance(data, id)) {
                fail(
                    "APPEARANCE_ALREADY_EXISTS",
                    "Appearance already exists."
                );
            }

            if (
                !findCollection(
                    data,
                    seed.collectionId
                )
            ) {
                const collection =
                    getAppearanceCollections()
                        .find(
                            item =>
                                item.id ===
                                seed.collectionId
                        );

                if (!collection) {
                    fail(
                        "SEED_COLLECTION_MISSING",
                        "Seed collection is unavailable."
                    );
                }

                storeCollection(
                    data,
                    normalizeCollection(collection)
                );

                data.deletedSeedCollectionIds =
                    data.deletedSeedCollectionIds.filter(
                        item =>
                            item !== collection.id
                    );
            }

            data.deletedSeedAppearanceIds =
                data.deletedSeedAppearanceIds.filter(
                    item => item !== id
                );

            storeAppearance(
                data,
                normalizeAppearance(seed, seed)
            );

            return {
                appearanceId: id,
                restored: true
            };
        },

        options
    );
}

export function resetCollection(
    id,
    {
        confirmed = false,
        ...options
    } = {}
) {
    assertConfirmed(confirmed);

    return mutate(
        "reset-collection",

        data => {
            const current =
                requireCollection(data, id);

            const original =
                getAppearanceCollections().find(
                    item => item.id === id
                );

            if (!original) {
                fail(
                    "NO_FACTORY_COLLECTION",
                    "This collection has no factory definition."
                );
            }

            if (
                current.origin ===
                APPEARANCE_ORIGINS.BUILTIN
            ) {
                delete data.collectionOverrides[id];
            } else {
                storeCollection(
                    data,
                    normalizeCollection(original)
                );
            }

            for (const scope of SCOPES) {
                delete data.scopes[scope]
                    .collectionAvailability[id];
            }

            // Collection restoration does not
            // restore deleted child appearances.

            return {
                collectionId: id,
                restored: true
            };
        },

        options
    );
}

/* =========================================================
   25. CALENDAR CUSTOMIZATION
   ========================================================= */

export function setScheduleRules(
    id,
    rules,
    {
        automaticEnabled = true,
        ...options
    } = {}
) {
    return updateAppearance(
        id,
        {
            activation: {
                automaticEnabled,

                rules:
                    normalizeRules(rules)
            }
        },
        options
    );
}

export function setAutomaticActivation(
    id,
    enabled,
    options = {}
) {
    if (typeof enabled !== "boolean") {
        fail(
            "INVALID_ENABLED_STATE",
            "Enabled state must be boolean."
        );
    }

    return updateAppearance(
        id,
        {
            activation: {
                automaticEnabled: enabled
            }
        },
        options
    );
}

/* =========================================================
   26. SCOPE MANAGEMENT
   ========================================================= */

export function updateScopeSettings(
    scope,
    patch,
    options = {}
) {
    assertScope(scope);

    if (!isObject(patch)) {
        fail(
            "INVALID_SCOPE_PATCH",
            "Scope patch must be an object."
        );
    }

    return mutate(
        "update-scope-settings",

        data => {
            const previous =
                data.scopes[scope];

            const updated =
                normalizeScopeSettings(
                    scope,
                    patch,
                    previous
                );

            if (updated.baseAppearanceId) {
                requireAppearance(
                    data,
                    updated.baseAppearanceId
                );
            }

            if (
                updated.mode ===
                APPEARANCE_MODES.MANUAL
            ) {
                const result =
                    createManualAppearanceSettings({
                        scope,

                        appearanceId:
                            updated.manualAppearanceId,

                        appearances:
                            buildAppearances(data),

                        collections:
                            buildCollections(data),

                        settings: updated
                    });

                if (!result.accepted) {
                    fail(
                        "MANUAL_ACTIVATION_REJECTED",
                        result.reason
                    );
                }
            }

            data.scopes[scope] =
                updated;

            return updated;
        },

        options
    );
}

export function setScopeEnabled(
    scope,
    enabled,
    options = {}
) {
    assertScope(scope);

    if (typeof enabled !== "boolean") {
        fail(
            "INVALID_ENABLED_STATE",
            "Enabled state must be boolean."
        );
    }

    return mutate(
        "set-scope-enabled",

        data => {
            data.scopes[scope].enabled =
                enabled;

            return {
                scope,
                enabled
            };
        },

        options
    );
}

export function setBaseAppearance(
    scope,
    id,
    options = {}
) {
    assertScope(scope);

    return mutate(
        "set-base-appearance",

        data => {
            if (id !== null) {
                const appearance =
                    requireAppearance(
                        data,
                        id
                    );

                const collection =
                    requireCollection(
                        data,
                        appearance.collectionId
                    );

                const availability =
                    getAppearanceAvailability({
                        appearance,
                        collection,
                        scope,

                        settings:
                            data.scopes[scope]
                    });

                if (!availability.available) {
                    fail(
                        "BASE_APPEARANCE_UNAVAILABLE",
                        availability.reason
                    );
                }
            }

            data.scopes[scope]
                .baseAppearanceId = id;

            return {
                scope,
                baseAppearanceId: id
            };
        },

        options
    );
}

export function activateAppearance(
    scope,
    id,
    options = {}
) {
    assertScope(scope);

    return mutate(
        "activate-appearance",

        data => {
            const result =
                createManualAppearanceSettings({
                    scope,

                    appearanceId: id,

                    appearances:
                        buildAppearances(data),

                    collections:
                        buildCollections(data),

                    settings:
                        data.scopes[scope]
                });

            if (!result.accepted) {
                fail(
                    "MANUAL_ACTIVATION_REJECTED",
                    result.reason
                );
            }

            data.scopes[scope] =
                normalizeScopeSettings(
                    scope,
                    result.settings
                );

            return {
                scope,

                appearanceId: id,

                mode:
                    APPEARANCE_MODES.MANUAL
            };
        },

        options
    ).then(result => {
        clearPreview(scope);

        return result;
    });
}

export function activateAutomaticMode(
    scope,
    options = {}
) {
    assertScope(scope);

    return mutate(
        "activate-automatic-mode",

        data => {
            const settings =
                createAutomaticAppearanceSettings(
                    scope,
                    data.scopes[scope]
                );

            data.scopes[scope] =
                normalizeScopeSettings(
                    scope,
                    settings
                );

            return {
                scope,

                mode:
                    APPEARANCE_MODES.AUTO
            };
        },

        options
    ).then(result => {
        clearPreview(scope);

        return result;
    });
}

export function resetScopeSettings(
    scope,
    {
        confirmed = false,
        ...options
    } = {}
) {
    assertScope(scope);
    assertConfirmed(confirmed);

    return mutate(
        "reset-scope-settings",

        data => {
            const previous =
                data.scopes[scope];

            data.scopes[scope] =
                normalizeScopeSettings(
                    scope,
                    getDefaultScopeSettings(scope)
                );

            // Reset appearance settings without
            // deleting the user's personal photo.

            data.scopes[scope]
                .illustration.userSource =
                    previous.illustration.userSource;

            return {
                scope,
                restored: true
            };
        },

        options
    ).then(result => {
        clearPreview(scope);

        return result;
    });
}

/* =========================================================
   27. DESKTOP AND SCREEN CUSTOMIZATION
   ========================================================= */

export function setDesktopDecoration(
    scope,
    settings,
    options = {}
) {
    assertScope(scope);

    if (scope === "system") {
        fail(
            "INVALID_DESKTOP_SCOPE",
            "System screens do not use desktop decoration."
        );
    }

    return updateScopeSettings(
        scope,
        {
            desktop: settings
        },
        options
    );
}

export function setAppearanceDesktopDecoration(
    id,
    scope,
    settings,
    options = {}
) {
    assertScope(scope);

    if (scope === "system") {
        fail(
            "INVALID_DESKTOP_SCOPE",
            "System screens do not use desktop decoration."
        );
    }

    return updateAppearance(
        id,
        {
            desktop: {
                [scope]: settings
            }
        },
        options
    );
}

export function setSystemScreenSettings(
    settings,
    options = {}
) {
    return updateScopeSettings(
        "system",
        {
            screen: settings
        },
        options
    );
}

/* =========================================================
   28. ILLUSTRATION SETTINGS
   ========================================================= */

export function setAppearanceIllustration(
    id,
    scope,
    source,
    options = {}
) {
    assertScope(scope);

    const normalizedSource =
        normalizeImageSource(source);

    return updateAppearance(
        id,
        {
            illustrations: {
                [scope]: {
                    source: normalizedSource
                }
            }
        },
        options
    );
}

export function setAppearanceIllustrationAutomatic(
    id,
    scope,
    enabled,
    options = {}
) {
    assertScope(scope);

    if (typeof enabled !== "boolean") {
        fail(
            "INVALID_ENABLED_STATE",
            "Enabled state must be boolean."
        );
    }

    return updateAppearance(
        id,
        {
            illustrations: {
                [scope]: {
                    automatic: enabled
                }
            }
        },
        options
    );
}

export function setUserIllustration(
    scope,
    source,
    options = {}
) {
    assertScope(scope);

    return updateScopeSettings(
        scope,
        {
            illustration: {
                userSource:
                    normalizeImageSource(source)
            }
        },
        options
    );
}

export function clearUserIllustration(
    scope,
    {
        confirmed = false,
        ...options
    } = {}
) {
    assertConfirmed(confirmed);

    return setUserIllustration(
        scope,
        null,
        options
    );
}

export function setIllustrationAutomatic(
    scope,
    enabled,
    options = {}
) {
    if (typeof enabled !== "boolean") {
        fail(
            "INVALID_ENABLED_STATE",
            "Enabled state must be boolean."
        );
    }

    return updateScopeSettings(
        scope,
        {
            illustration: {
                automatic: enabled
            }
        },
        options
    );
}
/* =========================================================
   28A. SYSTEM POLAROID CUSTOMIZATION
   ========================================================= */

/**
 * Read saved polaroid configuration.
 *
 * Returns an independent copy.
 */

export function getAppearancePolaroid(id) {

    assertInitialized();

    const appearance =

        requireAppearance(
            currentData,
            id
        );

    return normalizePolaroidSettings(

        appearance.polaroid,

        getPolaroidPreset(
            appearance.id,
            appearance.name
        )

    );

}


/**
 * Update only the polaroid configuration.
 *
 * Existing appearance fields remain untouched.
 * Persistence uses the existing transaction queue,
 * Web Locks and record revision checks.
 */

export function setAppearancePolaroid(

    id,

    patch,

    options = {}

) {

    if (!isObject(patch)) {

        fail(

            "INVALID_POLAROID_PATCH",

            "Polaroid settings must be an object."

        );

    }

    return updateAppearance(

        id,

        {
            polaroid: patch
        },

        options

    );

}


/**
 * Reset the polaroid without resetting
 * the appearance palette, calendar schedule,
 * background or illustration.
 */

export function resetAppearancePolaroid(

    id,

    {
        confirmed = false,
        ...options
    } = {}

) {

    assertConfirmed(confirmed);

    return mutate(

        "reset-appearance-polaroid",

        data => {

            const original =

                requireAppearance(
                    data,
                    id
                );

            const defaults =

                getPolaroidPreset(
                    original.id,
                    original.name
                );

            const updated =

                normalizeAppearance(

                    {

                        ...original,

                        polaroid:
                            defaults

                    },

                    original

                );

            storeAppearance(

                data,

                updated

            );

            return {

                appearanceId:
                    id,

                polaroid:
                    clone(updated.polaroid),

                restored: true

            };

        },

        options

    );

}

/* =========================================================
   29. TEMPORARY PREVIEW
   ========================================================= */

export function startPreview(
    scope,
    id,
    {
        patch = null
    } = {}
) {
    assertInitialized();
    assertScope(scope);

    const result =
        previewAppearance({
            scope,

            appearanceId: id,

            appearances:
                buildAppearances(currentData),

            collections:
                buildCollections(currentData),

            settings:
                currentData.scopes[scope]
        });

    if (!result.available) {
        fail(
            "PREVIEW_UNAVAILABLE",
            result.reason
        );
    }

    const appearance =
        patch
            ? normalizeAppearance(
                {
                    ...patch,

                    id: result.appearance.id,

                    origin:
                        result.appearance.origin
                },
                result.appearance
            )
            : result.appearance;

    const preview = {
        ...result,

        appearance,

        source: "preview",

        startedAt: nowISO(),

        persisted: false
    };

    previews.set(
        scope,
        preview
    );

    publish(
        "appearance-preview-started",
        {
            scope,
            appearanceId: id
        }
    );

    return clone(preview);
}

export function clearPreview(scope) {
    assertScope(scope);

    const existed =
        previews.delete(scope);

    if (existed) {
        publish(
            "appearance-preview-cleared",
            { scope }
        );
    }

    return {
        scope,
        cleared: existed
    };
}

export function clearAllPreviews() {
    const scopes =
        [...previews.keys()];

    previews.clear();

    if (scopes.length) {
        publish(
            "appearance-previews-cleared",
            { scopes }
        );
    }

    return {
        cleared: scopes.length
    };
}

/* =========================================================
   30. CONTRAST AND PRESENTATION
   ========================================================= */

function relativeLuminance(color) {
    const rgb = [
        color.slice(1, 3),
        color.slice(3, 5),
        color.slice(5, 7)
    ].map(
        value =>
            parseInt(value, 16) / 255
    ).map(
        channel =>
            channel <= 0.04045
                ? channel / 12.92
                : (
                    (channel + 0.055) /
                    1.055
                ) ** 2.4
    );

    return (
        0.2126 * rgb[0] +
        0.7152 * rgb[1] +
        0.0722 * rgb[2]
    );
}

export function getContrastRatio(a, b) {
    if (
        !isPatternColor(a) ||
        !isPatternColor(b)
    ) {
        fail(
            "INVALID_CONTRAST_COLOR",
            "Contrast colors must be hexadecimal."
        );
    }

    const first =
        relativeLuminance(a);

    const second =
        relativeLuminance(b);

    return (
        (
            Math.max(first, second) +
            0.05
        ) /
        (
            Math.min(first, second) +
            0.05
        )
    );
}

export function resolveReadableColor(
    background,
    preferred = null
) {
    if (
        preferred &&
        isPatternColor(preferred) &&
        getContrastRatio(
            background,
            preferred
        ) >= 4.5
    ) {
        return preferred;
    }

    const dark = "#000000";
    const light = "#FFFFFF";

    return (
        getContrastRatio(
            background,
            dark
        ) >=
        getContrastRatio(
            background,
            light
        )
    )
        ? dark
        : light;
}

export function buildAppearanceVariables(
    appearance
) {
    if (!appearance) {
        return {};
    }

    const palette =
        appearance.palette;

    const buttonText =
        resolveReadableColor(
            palette.accent,
            palette.onAccent
        );

    const clock =
        resolveReadableColor(
            palette.background,
            palette.clock
        );

    const panelText =
        resolveReadableColor(
            palette.panel,
            palette.text
        );

    return {
        "--dual-appearance-background":
            palette.background,

        "--dual-appearance-panel":
            palette.panel,

        "--dual-appearance-text":
            panelText,

        "--dual-appearance-muted":
            resolveReadableColor(
                palette.panel,
                palette.muted
            ),

        "--dual-appearance-accent":
            palette.accent,

        "--dual-appearance-border":
            palette.border,

        "--dual-appearance-details":
            palette.details,

        "--dual-appearance-clock":
            clock,

        "--dual-appearance-on-accent":
            buttonText,

        "--dual-appearance-heading":
            resolveReadableColor(
                palette.panel,
                palette.accent
            )
    };
}
/* =========================================================
   30A. SYSTEM POLAROID PRESENTATION
   ========================================================= */

/**
 * Produces the visual contract for the
 * system illustration frame.
 *
 * The calendar year is computed at runtime.
 * It is never saved as an appearance property.
 *
 * The desktop polaroid widgets remain independent.
 */

export function resolvePolaroidPresentation(
    appearance,
    {
        date = new Date()
    } = {}
) {

    const effective =

        appearance ||

        getAppearancePreset(
            DEFAULT_APPEARANCE_ID
        );

    const settings =

        normalizePolaroidSettings(

            effective.polaroid,

            getPolaroidPreset(
                effective.id,
                effective.name
            )

        );

    const palette =
        effective.palette;

    const custom =
        settings.colorMode === "custom";


    // -----------------------------------------------------
    // Calendar year
    // -----------------------------------------------------

    const calendar =

        date instanceof Date

            ? date

            : new Date(date);

    const year =

        Number.isFinite(calendar.getTime())

            ? calendar.getFullYear()

            : new Date().getFullYear();


    // -----------------------------------------------------
    // Automatic palette inheritance
    // -----------------------------------------------------

    const paper =

        custom && settings.colors.paper

            ? settings.colors.paper

            : palette.panel;

    const preferredYear =

        custom && settings.colors.year

            ? settings.colors.year

            : palette.accent;

    const preferredText =

        custom && settings.colors.text

            ? settings.colors.text

            : palette.accent;

    const preferredIcon =

        custom && settings.colors.icon

            ? settings.colors.icon

            : palette.accent;

    const divider =

        custom && settings.colors.divider

            ? settings.colors.divider

            : palette.border;


    // -----------------------------------------------------
    // Readable foreground colors
    // -----------------------------------------------------

    function readableForeground(preferred) {

        if (

            getContrastRatio(
                paper,
                preferred
            ) >= 4.5

        ) {

            return preferred;

        }

        // Preserve the appearance palette
        // before falling back to black or white.

        if (

            getContrastRatio(
                paper,
                palette.text
            ) >= 4.5

        ) {

            return palette.text;

        }

        return resolveReadableColor(
            paper,
            preferred
        );

    }


    const colors = {

        paper,

        year:
            readableForeground(
                preferredYear
            ),

        text:
            readableForeground(
                preferredText
            ),

        divider,

        icon:
            readableForeground(
                preferredIcon
            )

    };


    // -----------------------------------------------------
    // Editable caption
    // -----------------------------------------------------

    const text =

        settings.uppercase

            ? settings.text.toLocaleUpperCase()

            : settings.text;


    // -----------------------------------------------------
    // Effective visibility
    // -----------------------------------------------------

    const showFooter =

        settings.enabled &&

        settings.showFooter;

    const showText =

        showFooter &&

        settings.showText &&

        Boolean(text.trim());

    const showIcon =

        showFooter &&

        settings.showIcon &&

        settings.iconId !== "none";

    const showDivider =

        showFooter &&

        settings.showDivider &&

        (showText || showIcon);


    // -----------------------------------------------------
    // Presentation contract
    // -----------------------------------------------------

    return {

        appearanceId:
            effective.id,

        enabled:
            settings.enabled,

        showFooter,

        showYear:
            showFooter,

        showText,

        showIcon,

        showDivider,

        year,

        yearLabel:
            `${year}.`,

        text,

        iconId:
            settings.iconId,

        colorMode:
            settings.colorMode,

        colors,

        geometry: {

            frameWidth:
                settings.frameWidth,

            footerHeight:
                settings.footerHeight,

            iconSize:
                settings.iconSize,

            dividerHeight:
                settings.dividerHeight,

            shadowOpacity:
                settings.shadowOpacity

        },

        variables: {

            "--dual-polaroid-paper":
                colors.paper,

            "--dual-polaroid-year-color":
                colors.year,

            "--dual-polaroid-text-color":
                colors.text,

            "--dual-polaroid-divider-color":
                colors.divider,

            "--dual-polaroid-icon-color":
                colors.icon,

            "--dual-polaroid-frame-width":
                `${settings.frameWidth}px`,

            "--dual-polaroid-footer-height":
                `${settings.footerHeight}px`,

            "--dual-polaroid-icon-size":
                `${settings.iconSize}px`,

            "--dual-polaroid-divider-height":
                `${settings.dividerHeight}px`,

            "--dual-polaroid-shadow-opacity":
                String(settings.shadowOpacity)

        },

        settings:
            clone(settings),

        contrast: {

            year:
                getContrastRatio(
                    colors.paper,
                    colors.year
                ),

            text:
                getContrastRatio(
                    colors.paper,
                    colors.text
                ),

            icon:
                getContrastRatio(
                    colors.paper,
                    colors.icon
                ),

            adjusted:

                colors.year !== preferredYear ||

                colors.text !== preferredText ||

                colors.icon !== preferredIcon

        },

        policies: {

            dynamicYear: true,

            yearEditable: false,

            yearPersisted: false,

            workingDayDateUsed: false,

            affectsDesktopPolaroids: false

        }

    };

}


/**
 * Resolve the currently active system polaroid.
 *
 * Includes temporary appearance previews
 * when requested.
 */

export function getSystemPolaroidPresentation({

    includePreview = true,

    date = new Date()

} = {}) {

    assertInitialized();

    const resolution =

        getResolution(

            "system",

            {
                includePreview
            }

        );

    return resolvePolaroidPresentation(

        resolution.appearance,

        {
            date
        }

    );

}

/* =========================================================
   31. SYSTEM PRESENTATION
   ========================================================= */

export function getSystemPresentation({
    includePreview = true
} = {}) {
    assertInitialized();

    const resolution =
        getResolution(
            "system",
            {
                includePreview
            }
        );

    const appearance =
        resolution.appearance;

    const fallback =
        getAppearancePreset(
            DEFAULT_APPEARANCE_ID
        );

    const effective =
        appearance || fallback;

    const background =
        appearance
            ? clone(appearance.background)
            : {
                type: "plain",

                image: {
                    source: null,
                    fit: "cover",
                    position: "center"
                },

                pattern: {
                    id: "plain",
                    opacity: 0
                }
            };

    const patternStyle =
        background.type === "pattern"
            ? createPatternBackgroundStyle(
                background.pattern
            )
            : {
                backgroundImage: "none"
            };

    return {
        scope: "system",

        appearanceId:
            appearance?.id || null,

        source:
            resolution.source,

        variables:
            buildAppearanceVariables(
                effective
            ),

        background,

        patternStyle,

        screen:
            clone(
                currentData.scopes.system.screen
            ),

        illustration:
            clone(
                currentData.scopes.system
                    .illustration
            ),

        appearanceIllustration:
            appearance
                ? clone(
                    appearance.illustrations.system
                )
                : null,
        polaroid:
            resolvePolaroidPresentation(
                effective
            ),
        preview:
            resolution.preview === true,

        neutralFallback:
            !appearance
    };
}

/* =========================================================
   32. DESKTOP PRESENTATION
   ========================================================= */

/**
 * Produces a temporary overlay contract.
 *
 * The existing profile theme must not be
 * modified or persisted by this module.
 */

export function getDesktopPresentation(
    scope,
    {
        includePreview = true
    } = {}
) {
    assertInitialized();
    assertScope(scope);

    if (scope === "system") {
        fail(
            "INVALID_DESKTOP_SCOPE",
            "A workspace profile is required."
        );
    }

    const resolution =
        getResolution(
            scope,
            {
                includePreview
            }
        );

    const settings =
        currentData.scopes[scope];

    const appearance =
        resolution.appearance;

    const perAppearance =
        appearance?.desktop?.[scope];

    /*
     * The global profile setting is the default.
     * A custom per-appearance setting may override
     * this through the explicit custom level.
     */

    let decoration =
        clone(settings.desktop);

    if (
        perAppearance &&
        perAppearance.level === "custom"
    ) {
        decoration =
            normalizeDesktopSettings(
                perAppearance,
                settings.desktop
            );
    }

    if (!appearance) {
        decoration =
            normalizeDesktopSettings({
                level: "none"
            });
    }

    const pattern =
        appearance &&
        decoration.pattern &&
        appearance.background.type === "pattern"
            ? {
                ...appearance.background.pattern,

                opacity:
                    decoration.patternOpacity
            }
            : null;

    const variables = {};

    if (appearance) {
        if (decoration.background) {
            variables[
                "--dual-calendar-background"
            ] = appearance.palette.background;
        }

        if (decoration.systemBar) {
            variables[
                "--dual-calendar-system-bar"
            ] = appearance.palette.accent;

            variables[
                "--dual-calendar-system-bar-text"
            ] = resolveReadableColor(
                appearance.palette.accent,
                appearance.palette.onAccent
            );
        }

        if (decoration.signature) {
            variables[
                "--dual-calendar-signature"
            ] = appearance.palette.accent;
        }

        if (decoration.widgetAccents) {
            variables[
                "--dual-calendar-widget-accent"
            ] = appearance.palette.accent;

            variables[
                "--dual-calendar-widget-on-accent"
            ] = resolveReadableColor(
                appearance.palette.accent,
                appearance.palette.onAccent
            );
        }

        if (decoration.systemIcons) {
            variables[
                "--dual-calendar-system-icon"
            ] = appearance.palette.accent;
        }
    }

    return {
        scope,

        appearanceId:
            appearance?.id || null,

        source:
            resolution.source,

        decoration,

        pattern,

        patternStyle:
            pattern
                ? createPatternBackgroundStyle(
                    pattern
                )
                : {
                    backgroundImage: "none"
                },

        variables,

        illustration:
            clone(settings.illustration),

        appearanceIllustration:
            appearance
                ? clone(
                    appearance.illustrations[scope]
                )
                : null,

        preserveProfileTheme: true,

        preview:
            resolution.preview === true
    };
}

/* =========================================================
   33. GALLERY DATA
   ========================================================= */

export function getGallery({
    scope = "system",
    collectionId = null,
    includeDisabled = false,
    previewWidth = 320,
    previewHeight = 180
} = {}) {
    assertInitialized();
    assertScope(scope);

    const collections =
        getCollections();

    const collectionIndex =
        new Map(
            collections.map(
                collection => [
                    collection.id,
                    collection
                ]
            )
        );

    const active =
        getResolution(
            scope,
            {
                includePreview: false
            }
        );

    const entries =
        getAppearances({
            scope,
            collectionId,
            includeDisabled
        }).map(appearance => {
            const collection =
                collectionIndex.get(
                    appearance.collectionId
                );

            const availability =
                getAppearanceAvailability({
                    appearance,
                    collection,
                    scope,

                    settings:
                        currentData.scopes[scope]
                });

            const preview =
                createPatternPreview(
                    appearance.background.type ===
                        "pattern"
                        ? appearance.background.pattern
                        : {
                            id: "plain"
                        },
                    {
                        width: previewWidth,
                        height: previewHeight,

                        backgroundColor:
                            appearance.palette.background
                    }
                );

            return {
                id: appearance.id,
                name: appearance.name,
                label: appearance.label,

                collectionId:
                    appearance.collectionId,

                collectionName:
                    collection.name,

                origin:
                    appearance.origin,

                enabled:
                    appearance.enabled,

                available:
                    availability.available,

                availabilityReason:
                    availability.reason,

                active:
                    appearance.id ===
                    active.appearanceId,

                automaticEnabled:
                    appearance.activation
                        .automaticEnabled,

                removable:
                    appearance.removable,

                palette:
                    clone(appearance.palette),

                background:
                    clone(appearance.background),
                polaroid:
                    clone(appearance.polaroid),

                polaroidPresentation:
                    resolvePolaroidPresentation(
                        appearance
                    ),
                preview,

                illustrations:
                    clone(appearance.illustrations)
            };
        });

    return {
        scope,

        revision:
            currentRevision,

        selectedCollectionId:
            collectionId,

        collections:
            collections.map(collection => ({
                ...collection,

                availableInScope:
                    collection.enabled &&
                    (
                        currentData.scopes[scope]
                            .collectionAvailability[
                                collection.id
                            ] ??
                        collection.scopes[scope]
                    )
            })),

        entries,

        activeAppearanceId:
            active.appearanceId,

        mode:
            currentData.scopes[scope].mode
    };
}

/* =========================================================
   34. APPEARANCE EXPORT
   ========================================================= */

/**
 * Exports configuration only.
 *
 * Personal photos, private binary media and
 * unrelated scope settings are not exported.
 */

function stripPrivateMediaReferences(
    appearance
) {
    const result = clone(appearance);

    if (
        result.background.image.source
            ?.startsWith("media:")
    ) {
        result.background.image.source =
            null;

        if (
            result.background.type === "image"
        ) {
            result.background.type =
                "pattern";
        }
    }

    for (const scope of SCOPES) {
        if (
            result.illustrations[scope].source
                ?.startsWith("media:")
        ) {
            result.illustrations[scope].source =
                null;
        }
    }

    return result;
}

export function exportAppearance(
    id
) {
    assertInitialized();

    const appearance =
        requireAppearance(
            currentData,
            id
        );

    const collection =
        requireCollection(
            currentData,
            appearance.collectionId
        );

    return {
        format: BACKUP_FORMAT,

        version: BACKUP_VERSION,

        type: "single-appearance",

        exportedAt: nowISO(),

        collection: {
            id: collection.id,
            name: collection.name
        },

        appearance:
            stripPrivateMediaReferences(
                appearance
            ),

        binaryMediaIncluded: false,

        personalPhotographsIncluded: false
    };
}

/* =========================================================
   35. APPEARANCE IMPORT
   ========================================================= */

export function validateAppearanceImport(
    value
) {
    try {
        const payload =
            typeof value === "string"
                ? JSON.parse(value)
                : value;

        if (
            !isObject(payload) ||
            payload.format !== BACKUP_FORMAT ||
            payload.version !== BACKUP_VERSION ||
            payload.type !== "single-appearance"
        ) {
            fail(
                "INVALID_IMPORT_FORMAT",
                "Unsupported appearance import format."
            );
        }

        if (!isObject(payload.appearance)) {
            fail(
                "INVALID_IMPORT_DATA",
                "Appearance import data is missing."
            );
        }

        const appearance =
            normalizeAppearance(
                {
                    ...payload.appearance,

                    id: "import-preview",

                    origin:
                        APPEARANCE_ORIGINS.USER
                }
            );

        return {
            valid: true,

            appearance:
                stripPrivateMediaReferences(
                    appearance
                ),

            suggestedName:
                appearance.name,

            suggestedCollection:
                payload.collection?.name ||
                null,

            errors: []
        };
    } catch (error) {
        return {
            valid: false,

            appearance: null,

            errors: [
                error.message
            ]
        };
    }
}

export function importAppearance(
    value,
    {
        name,
        collectionId,

        enableSchedule = false,

        ...options
    } = {}
) {
    const validation =
        validateAppearanceImport(
            value
        );

    if (!validation.valid) {
        fail(
            "APPEARANCE_IMPORT_REJECTED",
            validation.errors.join("; ")
        );
    }

    // Name and collection must be explicitly
    // provided by the import interface.

    const importedName =
        normalizeName(name);

    const targetCollection =
        assertId(collectionId);

    const appearance =
        validation.appearance;

    return createAppearance(
        {
            ...appearance,

            name: importedName,

            label: importedName,

            collectionId:
                targetCollection,

            enabled: true,

            activation: {
                ...appearance.activation,

                automaticEnabled:
                    enableSchedule === true
            }
        },
        options
    );
}

/* =========================================================
   36. FULL SETTINGS RESET
   ========================================================= */

export function resetAllAppearanceSettings({
    confirmed = false,

    preservePersonalPhotographs = true,

    ...options
} = {}) {
    assertConfirmed(confirmed);

    return mutate(
        "reset-all-appearance-settings",

        data => {
            const initial =
                createInitialData();

            initial.createdAt =
                data.createdAt;

            if (preservePersonalPhotographs) {
                for (const scope of SCOPES) {
                    initial.scopes[scope]
                        .illustration.userSource =
                            data.scopes[scope]
                                .illustration.userSource;
                }
            }

            for (const key of Object.keys(data)) {
                delete data[key];
            }

            Object.assign(
                data,
                initial
            );

            return {
                restored: true,

                initialSeedsRestored: true,

                personalPhotographsPreserved:
                    preservePersonalPhotographs
            };
        },

        options
    ).then(result => {
        clearAllPreviews();

        return result;
    });
}

/* =========================================================
   37. DIAGNOSTICS
   ========================================================= */

export function getDiagnostics() {
    const collections =
        currentData
            ? buildCollections(currentData)
            : [];

    const appearances =
        currentData
            ? buildAppearances(currentData)
            : [];

    return {
        ...getState(),

        storage: {
            provider:
                STORAGE_PROVIDER,

            scope:
                STORAGE_SCOPE,

            key:
                STORAGE_KEY,

            revision:
                currentRevision,

            directLocalStorageWrites: false,

            crossTabLockAvailable:
                isLockAvailable(),

            verifiedRecordWrites: true,

            persistentBinaryMedia: false
        },

        registry: {
            totalCollections:
                collections.length,

            totalAppearances:
                appearances.length,

            builtinAppearances:
                appearances.filter(
                    item =>
                        item.origin ===
                        APPEARANCE_ORIGINS.BUILTIN
                ).length,

            userAppearances:
                appearances.filter(
                    item =>
                        item.origin !==
                        APPEARANCE_ORIGINS.BUILTIN
                ).length,

            disabledAppearances:
                appearances.filter(
                    item => !item.enabled
                ).length,

            deletedSeedAppearanceIds:
                currentData
                    ? clone(
                        currentData.deletedSeedAppearanceIds
                    )
                    : [],

            deletedSeedCollectionIds:
                currentData
                    ? clone(
                        currentData.deletedSeedCollectionIds
                    )
                    : []
        },

        calendar: {
            date:
                normalizeCalendarDate()
                    .iso,

            workingDayDateUsed: false,

            refreshIntervalMs:
                REFRESH_INTERVAL_MS,

            monitorActive:
                refreshTimer !== null,

            manualPriority: true,

            independentScopes: true
        },

        capabilities: {
            collectionManagement: true,

            appearanceManagement: true,

            calendarCustomization: true,

            manualActivation: true,

            temporaryPreviews: true,

            desktopDecoration: true,

            systemScreenCustomization: true,

            imageReferenceManagement: true,

            configurationImportExport: true,
            systemPolaroidCustomization: true,

            polaroidTextCustomization: true,

            polaroidIconSelection: true,

            polaroidColorInheritance: true,

            polaroidGeometryCustomization: true,

            polaroidFactoryRestoration: true,

            polaroidLegacyRecordCompatibility: true,

            polaroidDynamicYear: true,

            polaroidYearEditable: false,
            factoryRestoration: true
        },

        protectedProperties: [
            "profile-theme",
            "profile-typography",
            "desktop-layout",
            "application-branding",
            "dock",
            "personal-photographs"
        ],

        integration: {
            domRendering: false,

            imageResolution: false,

            mediaUpload: false,

            durableSynchronization: false,

            browserVisualTestsCompleted: false
        }
    };
}

/* =========================================================
   38. PUBLIC API
   ========================================================= */

const sessionAppearance = Object.freeze({
    version:
        SESSION_APPEARANCE_VERSION,

    schemaVersion:
        SESSION_APPEARANCE_SCHEMA_VERSION,

    storageKey:
        STORAGE_KEY,

    scopes:
        APPEARANCE_SCOPES,

    modes:
        APPEARANCE_MODES,

    initialize,
    destroy,

    refresh,
    reload,

    subscribe,

    createOperationId,
    isLockAvailable,

    getState,
    getDiagnostics,

    getCollections,
    getCollection,

    getAppearances,
    getAppearance,

    getScopeSettings,
    getResolution,
    resolveForDate,

    createCollection,
    updateCollection,
    setCollectionEnabled,
    setCollectionAvailability,
    deleteCollection,
    resetCollection,

    createAppearance,
    updateAppearance,
    duplicateAppearance,
    moveAppearance,

    setAppearanceEnabled,
    setAppearanceAvailability,

    deleteAppearance,
    resetAppearance,
    restoreSeedAppearance,

    setScheduleRules,
    setAutomaticActivation,

    updateScopeSettings,
    setScopeEnabled,
    setBaseAppearance,

    activateAppearance,
    activateAutomaticMode,
    resetScopeSettings,

    setDesktopDecoration,
    setAppearanceDesktopDecoration,
    setSystemScreenSettings,

    setAppearanceIllustration,
    setAppearanceIllustrationAutomatic,

    setUserIllustration,
    clearUserIllustration,
    setIllustrationAutomatic,

    startPreview,
    clearPreview,
    clearAllPreviews,
    normalizePolaroidSettings,

    getAppearancePolaroid,

    setAppearancePolaroid,

    resetAppearancePolaroid,

    resolvePolaroidPresentation,

    getSystemPolaroidPresentation,
    getContrastRatio,
    resolveReadableColor,
    buildAppearanceVariables,

    getSystemPresentation,
    getDesktopPresentation,

    getGallery,

    exportAppearance,
    validateAppearanceImport,
    importAppearance,

    resetAllAppearanceSettings
});

export default sessionAppearance;
