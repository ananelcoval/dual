/**
 * DUAL.
 * Appearance Presets
 *
 * Foundation — 01.8
 * Version: 1.0.0
 *
 * Responsibilities:
 * - Default appearance definitions
 * - Appearance collection definitions
 * - Default scope availability
 * - Default calendar rules
 * - Desktop decoration defaults
 * - Illustration references
 *
 * This module does not:
 * - Access storage
 * - Modify the DOM
 * - Resolve calendar conflicts
 * - Activate appearances
 * - Load images
 * - Modify profile themes
 */

export const APPEARANCE_SCHEMA_VERSION = 1;

export const APPEARANCE_REGISTRY_VERSION = "1.1.0";

/* =========================================================
   01. IMMUTABILITY
   ========================================================= */

function deepFreeze(value) {
    if (
        value === null ||
        typeof value !== "object" ||
        Object.isFrozen(value)
    ) {
        return value;
    }

    Object.values(value).forEach(deepFreeze);

    return Object.freeze(value);
}

function clone(value) {
    if (typeof globalThis.structuredClone === "function") {
        return globalThis.structuredClone(value);
    }

    return JSON.parse(JSON.stringify(value));
}

/* =========================================================
   02. CONSTANTS
   ========================================================= */

export const APPEARANCE_SCOPES = deepFreeze({
    SYSTEM: "system",
    ANANEL: "ananel",
    MILENA: "milena"
});

export const APPEARANCE_COLLECTION_IDS = deepFreeze({
    BASIC: "basic",
    SEASONAL: "seasonal",
    HOLIDAY: "holiday",
    HOGWARTS: "hogwarts",
    CUSTOM: "custom"
});

export const APPEARANCE_ORIGINS = deepFreeze({
    BUILTIN: "builtin",
    USER_SEED: "user-seed",
    USER: "user"
});

export const APPEARANCE_MODES = deepFreeze({
    AUTO: "auto",
    MANUAL: "manual"
});

export const DESKTOP_APPEARANCE_LEVELS = deepFreeze({
    NONE: "none",
    LIGHT: "light",
    MEDIUM: "medium",
    FULL: "full",
    CUSTOM: "custom"
});

export const APPEARANCE_PRIORITIES = deepFreeze({
    BASIC: 0,
    SEASONAL: 100,
    HOLIDAY: 200,
    HOGWARTS: 200,
    CUSTOM: 200
});

export const DEFAULT_APPEARANCE_ID = "coffee";

export const DEFAULT_PATTERN_OPACITY = 0.15;

export const DEFAULT_SYSTEM_ILLUSTRATION =
    "assets/graphics/session/default.png";

export const DEFAULT_ILLUSTRATION_FORMATS = deepFreeze({
    SYSTEM: {
        aspectRatio: "16:9",
        width: 1600,
        height: 900
    },

    ANANEL: {
        aspectRatio: "1:1",
        width: 1000,
        height: 1000
    },

    MILENA: {
        aspectRatio: "1:1",
        width: 1000,
        height: 1000
    }
});

/* =========================================================
   03. COLLECTIONS
   ========================================================= */

export const APPEARANCE_COLLECTIONS = deepFreeze([
    {
        id: APPEARANCE_COLLECTION_IDS.BASIC,
        name: "Basic",
        label: "Базовые",
        description: "Основные оформления DUAL.",
        order: 10,
        origin: APPEARANCE_ORIGINS.BUILTIN,
        enabled: true,
        removable: false,
        scopes: {
            system: true,
            ananel: true,
            milena: true
        }
    },

    {
        id: APPEARANCE_COLLECTION_IDS.SEASONAL,
        name: "Seasonal",
        label: "Сезонные",
        description: "Оформления времён года.",
        order: 20,
        origin: APPEARANCE_ORIGINS.BUILTIN,
        enabled: true,
        removable: false,
        scopes: {
            system: true,
            ananel: true,
            milena: true
        }
    },

    {
        id: APPEARANCE_COLLECTION_IDS.HOLIDAY,
        name: "Holiday",
        label: "Праздничные",
        description: "Праздничные оформления.",
        order: 30,
        origin: APPEARANCE_ORIGINS.BUILTIN,
        enabled: true,
        removable: false,
        scopes: {
            system: true,
            ananel: true,
            milena: true
        }
    },

    {
        id: APPEARANCE_COLLECTION_IDS.HOGWARTS,
        name: "Hogwarts",
        label: "Hogwarts",
        description: "Дни факультетов и школы.",
        order: 40,
        origin: APPEARANCE_ORIGINS.USER_SEED,
        enabled: true,
        removable: true,
        scopes: {
            system: true,
            ananel: true,
            milena: false
        }
    },

    {
        id: APPEARANCE_COLLECTION_IDS.CUSTOM,
        name: "Custom",
        label: "Мои оформления",
        description: "Пользовательские оформления.",
        order: 50,
        origin: APPEARANCE_ORIGINS.BUILTIN,
        enabled: true,
        removable: false,
        scopes: {
            system: true,
            ananel: true,
            milena: true
        }
    }
]);

/* =========================================================
   04. DESKTOP DECORATION
   ========================================================= */

function createDesktopLevel({
    pattern = false,
    background = false,
    systemBar = false,
    signature = false,
    widgetAccents = false,
    systemIcons = false
} = {}) {
    return {
        pattern,
        background,
        systemBar,
        signature,
        widgetAccents,
        systemIcons,

        patternOpacity: DEFAULT_PATTERN_OPACITY,

        // The following elements must remain protected.
        dock: false,
        typography: false,
        layout: false,
        applicationBranding: false,
        userPhotographs: false
    };
}

export const DESKTOP_DECORATION_PRESETS = deepFreeze({
    [DESKTOP_APPEARANCE_LEVELS.NONE]:
        createDesktopLevel(),

    [DESKTOP_APPEARANCE_LEVELS.LIGHT]:
        createDesktopLevel({
            pattern: true
        }),

    [DESKTOP_APPEARANCE_LEVELS.MEDIUM]:
        createDesktopLevel({
            pattern: true,
            signature: true,
            widgetAccents: true
        }),

    [DESKTOP_APPEARANCE_LEVELS.FULL]:
        createDesktopLevel({
            pattern: true,
            background: true,
            systemBar: true,
            signature: true,
            widgetAccents: true,
            systemIcons: true
        })
});

/* =========================================================
   05. ILLUSTRATION POLICY
   ========================================================= */

/**
 * Illustration references are optional.
 *
 * null means that the resolver must use
 * the appropriate default illustration.
 *
 * Existing profile polaroid placeholders are owned
 * by the current desktop implementation.
 *
 * They must not be replaced with new hardcoded paths.
 */

export const DEFAULT_ILLUSTRATION_POLICY = deepFreeze({
    priority: [
        "user-photograph",
        "active-appearance",
        "default-illustration"
    ],

    system: {
        enabled: true,
        automatic: true,
        defaultSource: DEFAULT_SYSTEM_ILLUSTRATION,
        hideOnMobile: true,
        loadOnMobile: false,
        preserveUserPhoto: true
    },

    ananel: {
        enabled: true,
        automatic: true,
        defaultSource: null,
        fallback: "existing-profile-placeholder",
        preserveUserPhoto: true
    },

    milena: {
        enabled: true,
        automatic: true,
        defaultSource: null,
        fallback: "existing-profile-placeholder",
        preserveUserPhoto: true
    }
});

function createIllustrations({
    system = null,
    ananel = null,
    milena = null,
    systemAutomatic = true,
    desktopAutomatic = true
} = {}) {
    return {
        system: {
            source: system,
            automatic: systemAutomatic,
            aspectRatio: "16:9"
        },

        ananel: {
            source: ananel,
            automatic: desktopAutomatic,
            aspectRatio: "1:1"
        },

        milena: {
            source: milena,
            automatic: desktopAutomatic,
            aspectRatio: "1:1"
        }
    };
}

/* =========================================================
   05A. SYSTEM POLAROID
   ========================================================= */

/**
 * The system illustration uses a horizontal
 * collectible polaroid frame.
 *
 * Footer composition:
 *
 * YEAR. | APPEARANCE TEXT       ICON
 *
 * Year is derived from the current calendar date.
 * It is not a user-editable or persisted value.
 *
 * The system polaroid is independent of existing
 * Ananel and Milena desktop polaroid widgets.
 */

export const DEFAULT_POLAROID_SETTINGS = deepFreeze({

    enabled: true,

    // Footer visibility

    showFooter: true,

    showText: true,

    showIcon: true,

    showDivider: true,

    // The year is always dynamic.

    yearMode: "calendar",

    // User-editable appearance caption.

    text: "",

    uppercase: true,

    // Icon registry identifier.

    iconId: "none",

    // Automatic colors are resolved from
    // the current appearance palette.

    colorMode: "auto",

    colors: {

        paper: null,

        year: null,

        text: null,

        divider: null,

        icon: null

    },

    // Geometry

    frameWidth: 9,

    footerHeight: 42,

    iconSize: 28,

    dividerHeight: 26,

    shadowOpacity: 0.08

});


/* =========================================================
   05B. COLLECTIBLE POLAROID PRESETS
   ========================================================= */

export const POLAROID_PRESETS = deepFreeze({

    // -----------------------------------------------------
    // Basic Collection
    // -----------------------------------------------------

    coffee: {

        text: "Coffee & Bordeaux",

        iconId: "coffee"

    },

    ivory: {

        text: "Ivory",

        iconId: "sparkles"

    },

    sage: {

        text: "Sage",

        iconId: "botanical"

    },

    "dusty-rose": {

        text: "Dusty Rose",

        iconId: "rose"

    },

    stone: {

        text: "Stone",

        iconId: "stones"

    },


    // -----------------------------------------------------
    // Seasonal Collection
    // -----------------------------------------------------

    spring: {

        text: "Spring",

        iconId: "flower"

    },

    summer: {

        text: "Summer",

        iconId: "sun"

    },

    autumn: {

        text: "Autumn",

        iconId: "maple-leaf"

    },

    winter: {

        text: "Winter",

        iconId: "snowflake"

    },


    // -----------------------------------------------------
    // Holiday Collection
    // -----------------------------------------------------

    valentine: {

        text: "Saint Valentine",

        iconId: "heart"

    },

    birthday: {

        text: "Birthday",

        iconId: "birthday-cake"

    },

    halloween: {

        text: "Halloween",

        iconId: "pumpkin"

    },

    "new-year": {

        text: "New Year",

        iconId: "fireworks"

    },

    christmas: {

        text: "Christmas",

        iconId: "christmas-tree"

    },


    // -----------------------------------------------------
    // Hogwarts Collection
    // -----------------------------------------------------

    "slytherin-day": {

        text: "Slytherin",

        iconId: "snake"

    },

    "gryffindor-day": {

        text: "Gryffindor",

        iconId: "lion"

    },

    "ravenclaw-day": {

        text: "Ravenclaw",

        iconId: "eagle"

    },

    "hufflepuff-day": {

        text: "Hufflepuff",

        iconId: "badger"

    },

    "hogwarts-day": {

        text: "Hogwarts",

        iconId: "castle"

    }

});


/* =========================================================
   05C. POLAROID PRESET ACCESS
   ========================================================= */

export function getDefaultPolaroidSettings() {

    return clone(

        DEFAULT_POLAROID_SETTINGS

    );

}


export function getPolaroidPreset(

    appearanceId,

    fallbackName = ""

) {

    const defaults =

        getDefaultPolaroidSettings();

    const preset =

        Object.hasOwn(

            POLAROID_PRESETS,

            appearanceId

        )

            ? POLAROID_PRESETS[appearanceId]

            : null;

    const safeFallback =

        typeof fallbackName === "string"

            ? fallbackName.trim().slice(0, 80)

            : "";

    return {

        ...defaults,

        text:

            preset?.text ??

            safeFallback,

        iconId:

            preset?.iconId ??

            "none"

    };

}

/* =========================================================
   06. CALENDAR RULE DEFINITIONS
   ========================================================= */

/**
 * Dates are annual calendar dates in MM-DD format.
 *
 * Range boundaries are inclusive.
 * Ranges may cross the end of the calendar year.
 *
 * The scheduler must evaluate calendar dates,
 * not working-day dates.
 */

function annualDate(date, priority) {
    return {
        type: "annual-date",
        date,
        recurrence: "yearly",
        priority,
        enabled: true
    };
}

function annualRange(start, end, priority) {
    return {
        type: "annual-range",
        start,
        end,
        recurrence: "yearly",
        inclusive: true,
        priority,
        enabled: true
    };
}

/* =========================================================
   07. APPEARANCE FACTORY
   ========================================================= */

function createAppearance({
    id,
    name,
    label,
    collectionId,

    origin = APPEARANCE_ORIGINS.BUILTIN,
    order = 0,

    palette,
    pattern,

    schedule = null,
    illustrations = null,

    desktopLevel = DESKTOP_APPEARANCE_LEVELS.MEDIUM
}) {
    const isBasic =
        collectionId === APPEARANCE_COLLECTION_IDS.BASIC;

    const isSeasonal =
        collectionId === APPEARANCE_COLLECTION_IDS.SEASONAL;

    const isUserSeed =
        origin === APPEARANCE_ORIGINS.USER_SEED;

    const desktop =
        DESKTOP_DECORATION_PRESETS[desktopLevel] ||
        DESKTOP_DECORATION_PRESETS.medium;

    return {
        schemaVersion: APPEARANCE_SCHEMA_VERSION,

        id,
        name,
        label,
        collectionId,
        origin,
        order,

        enabled: true,

        removable: isUserSeed,
        editable: true,
        restorable: true,

        palette: {
            background: palette.background,
            panel: palette.panel,
            text: palette.text,
            muted: palette.muted,
            accent: palette.accent,
            border: palette.border,

            clock: palette.clock || palette.text,

            onAccent: palette.onAccent || null,

            details: palette.details || palette.muted
        },

        background: {
            type: "pattern",

            image: {
                source: null,
                fit: "cover",
                position: "center"
            },

            pattern: {
                id: pattern.id,

                colors: [...pattern.colors],

                opacity:
                    pattern.opacity ??
                    DEFAULT_PATTERN_OPACITY,

                scale: pattern.scale ?? 1,
                density: pattern.density ?? 1,
                rotation: pattern.rotation ?? 0,

                animated: false
            }
        },

        availability: {
            system: true,
            ananel: true,
            milena: true
        },

        activation: {
            manualAllowed: true,

            automaticEnabled: Boolean(schedule),

            rules: schedule
                ? [clone(schedule)]
                : []
        },

        desktop: {
            ananel: {
                level: desktopLevel,
                ...clone(desktop)
            },

            milena: {
                level: desktopLevel,
                ...clone(desktop)
            }
        },
        polaroid: getPolaroidPreset(id, name),
        illustrations: createIllustrations({
            system: isBasic
                ? DEFAULT_SYSTEM_ILLUSTRATION
                : null,

            // Seasonal desktop illustrations
            // will be introduced in a later release.
            desktopAutomatic:
                !isBasic && !isSeasonal,

            ...illustrations
        })
    };
}

/* =========================================================
   08. BASIC COLLECTION
   ========================================================= */

const BASIC_APPEARANCES = [
    createAppearance({
        id: "coffee",
        name: "Coffee & Bordeaux",
        label: "Coffee",
        collectionId: "basic",
        order: 10,

        palette: {
            background: "#E4D5C6",
            panel: "#F8F2EA",
            text: "#483B32",
            muted: "#776457",
            accent: "#722D38",
            border: "#A68F7C",
            details: "#917D6C",
            onAccent: "#FFFFFF"
        },

        pattern: {
            id: "stripes",
            colors: ["#F7EFE5"],
            opacity: 0.65,
            rotation: 0
        }
    }),

    createAppearance({
        id: "ivory",
        name: "Ivory",
        label: "Ivory",
        collectionId: "basic",
        order: 20,

        palette: {
            background: "#E9E5D9",
            panel: "#FAF8F2",
            text: "#49453D",
            muted: "#777267",
            accent: "#706B60",
            border: "#C4BFB2",
            onAccent: "#FFFFFF"
        },

        pattern: {
            id: "stripes",
            colors: ["#FCF9F1"],
            opacity: 0.65
        }
    }),

    createAppearance({
        id: "sage",
        name: "Sage",
        label: "Sage",
        collectionId: "basic",
        order: 30,

        palette: {
            background: "#D2D9CB",
            panel: "#F3F5ED",
            text: "#3D493C",
            muted: "#667361",
            accent: "#526D4C",
            border: "#A5B09F",
            onAccent: "#FFFFFF"
        },

        pattern: {
            id: "stripes",
            colors: ["#EBEFE4"],
            opacity: 0.65
        }
    }),

    createAppearance({
        id: "dusty-rose",
        name: "Dusty Rose",
        label: "Dusty Rose",
        collectionId: "basic",
        order: 40,

        palette: {
            background: "#DFCBC9",
            panel: "#FAF1EE",
            text: "#594344",
            muted: "#80686A",
            accent: "#9C4658",
            border: "#BFA2A4",
            onAccent: "#FFFFFF"
        },

        pattern: {
            id: "stripes",
            colors: ["#F4E7E3"],
            opacity: 0.65
        }
    }),

    createAppearance({
        id: "stone",
        name: "Stone",
        label: "Stone",
        collectionId: "basic",
        order: 50,

        palette: {
            background: "#D3D2D0",
            panel: "#F5F4F2",
            text: "#414141",
            muted: "#73716E",
            accent: "#545454",
            border: "#AAA8A5",
            onAccent: "#FFFFFF"
        },

        pattern: {
            id: "stripes",
            colors: ["#ECEBE9"],
            opacity: 0.65
        }
    })
];

/* =========================================================
   09. SEASONAL COLLECTION
   ========================================================= */

const SEASONAL_APPEARANCES = [
    createAppearance({
        id: "spring",
        name: "Botanical Bloom",
        label: "Spring",
        collectionId: "seasonal",
        order: 10,

        palette: {
            background: "#E8E6CC",
            panel: "#FAF4E5",
            text: "#483B32",
            muted: "#776457",
            accent: "#B93465",
            border: "#B8BA9E",
            details: "#42613C",
            onAccent: "#FFFFFF"
        },

        pattern: {
            id: "flowers",
            colors: ["#B93465", "#42613C"],
            opacity: 0.15
        },

        schedule: annualRange(
            "03-01",
            "05-31",
            APPEARANCE_PRIORITIES.SEASONAL
        )
    }),

    createAppearance({
        id: "summer",
        name: "Citrus Club",
        label: "Summer",
        collectionId: "seasonal",
        order: 20,

        palette: {
            background: "#F4E7BA",
            panel: "#FFF8E9",
            text: "#483B32",
            muted: "#776457",
            accent: "#687D4A",
            border: "#D7C58C",
            details: "#E5B73F",
            onAccent: "#FFFFFF"
        },

        pattern: {
            id: "citrus",
            colors: ["#E5B73F", "#687D4A"],
            opacity: 0.15
        },

        schedule: annualRange(
            "06-01",
            "08-31",
            APPEARANCE_PRIORITIES.SEASONAL
        )
    }),

    createAppearance({
        id: "autumn",
        name: "Amber Leaves",
        label: "Autumn",
        collectionId: "seasonal",
        order: 30,

        palette: {
            background: "#D8B38B",
            panel: "#F8E7D2",
            text: "#483B32",
            muted: "#776457",
            accent: "#923D2B",
            border: "#B78E69",
            details: "#77432E",
            onAccent: "#FFFFFF"
        },

        pattern: {
            id: "leaves",
            colors: [
                "#923D2B",
                "#77432E",
                "#B96E42",
                "#C88E4D"
            ],
            opacity: 0.15
        },

        schedule: annualRange(
            "09-01",
            "11-30",
            APPEARANCE_PRIORITIES.SEASONAL
        )
    }),

    createAppearance({
        id: "winter",
        name: "First Snow",
        label: "Winter",
        collectionId: "seasonal",
        order: 40,

        palette: {
            background: "#DFE3E7",
            panel: "#F4F6F8",
            text: "#483B32",
            muted: "#66717C",
            accent: "#526C83",
            border: "#B6C0CB",
            details: "#8495A6",
            onAccent: "#FFFFFF"
        },

        pattern: {
            id: "snowflakes",
            colors: ["#8495A6", "#526C83"],
            opacity: 0.15
        },

        // The scheduler must interpret "02-last"
        // as the final day of February.
        schedule: annualRange(
            "12-01",
            "02-last",
            APPEARANCE_PRIORITIES.SEASONAL
        )
    })
];

/* =========================================================
   10. HOLIDAY COLLECTION
   ========================================================= */

const HOLIDAY_APPEARANCES = [
    createAppearance({
        id: "valentine",
        name: "Love Letters",
        label: "Valentine",
        collectionId: "holiday",
        order: 10,

        palette: {
            background: "#EBD5D3",
            panel: "#FAEEEA",
            text: "#594344",
            muted: "#80686A",
            accent: "#9C4658",
            border: "#CBA5A9",
            details: "#C77C89",
            onAccent: "#FFFFFF"
        },

        pattern: {
            id: "hearts",
            colors: [
                "#9C4658",
                "#C77C89",
                "#DDB3BA"
            ],
            opacity: 0.30
        },

        schedule: annualDate(
            "02-14",
            APPEARANCE_PRIORITIES.HOLIDAY
        )
    }),

    createAppearance({
        id: "birthday",
        name: "Birthday Celebration",
        label: "Birthday",
        collectionId: "holiday",
        order: 20,

        palette: {
            background: "#F3DDBD",
            panel: "#FFF5E6",
            text: "#483B32",
            muted: "#806B55",
            accent: "#B32B52",
            border: "#DAB98F",
            details: "#D79B25",
            onAccent: "#FFFFFF"
        },

        pattern: {
            id: "confetti",
            colors: [
                "#B32B52",
                "#D79B25",
                "#577B52",
                "#D95F72",
                "#785082"
            ],
            opacity: 0.30
        },

        schedule: annualDate(
            "11-06",
            APPEARANCE_PRIORITIES.HOLIDAY
        )
    }),

    createAppearance({
        id: "halloween",
        name: "Pumpkin Hour",
        label: "Halloween",
        collectionId: "holiday",
        order: 30,

        palette: {
            background: "#DB8A3F",
            panel: "#F4CB93",
            text: "#492B20",
            muted: "#68412C",
            accent: "#492B20",
            border: "#BF5924",
            details: "#9F471E",
            onAccent: "#FFFFFF"
        },

        pattern: {
            id: "pumpkins",
            colors: [
                "#BF5924",
                "#9F471E",
                "#492B20"
            ],
            opacity: 0.30
        },

        schedule: annualRange(
            "10-25",
            "10-31",
            APPEARANCE_PRIORITIES.HOLIDAY
        )
    }),

    createAppearance({
        id: "new-year",
        name: "Golden Midnight",
        label: "New Year",
        collectionId: "holiday",
        order: 40,

        palette: {
            background: "#184D35",
            panel: "#FAE2A2",
            text: "#382C23",
            clock: "#FAE2A2",
            muted: "#79603A",
            accent: "#AC2335",
            border: "#E5B94D",
            details: "#E5B94D",
            onAccent: "#FFFFFF"
        },

        pattern: {
            id: "ornaments",
            colors: [
                "#E5B94D",
                "#AC2335",
                "#FAE2A2",
                "#28734B"
            ],
            opacity: 0.75
        },

        schedule: annualRange(
            "12-27",
            "01-07",
            APPEARANCE_PRIORITIES.HOLIDAY
        )
    }),

    createAppearance({
        id: "christmas",
        name: "Holly & Ivory",
        label: "Christmas",
        collectionId: "holiday",
        order: 50,

        palette: {
            background: "#F0E7DA",
            panel: "#FAF5ED",
            text: "#483B32",
            muted: "#776457",
            accent: "#AF626A",
            border: "#D5C4AF",
            details: "#849B7F",
            onAccent: "#24201D"
        },

        pattern: {
            id: "holly",
            colors: [
                "#AF626A",
                "#C98A8B",
                "#849B7F",
                "#A0B399"
            ],
            opacity: 0.30
        },

        schedule: annualRange(
            "12-20",
            "12-26",
            APPEARANCE_PRIORITIES.HOLIDAY
        )
    })
];

/* =========================================================
   11. HOGWARTS COLLECTION
   ========================================================= */

/**
 * These appearances are initial user presets.
 *
 * They are not permanent built-in appearances.
 *
 * The persistence layer must seed them once.
 * A deleted user seed must not be recreated
 * automatically on every application startup.
 *
 * Collection availability disables Hogwarts for
 * Milena by default. Individual presets remain
 * available if the collection is enabled later.
 */

const HOGWARTS_APPEARANCES = [
    createAppearance({
        id: "slytherin-day",
        name: "Slytherin Day",
        label: "Slytherin",
        collectionId: "hogwarts",
        origin: APPEARANCE_ORIGINS.USER_SEED,
        order: 10,

        palette: {
            background: "#102E22",
            panel: "#EDF0E8",
            text: "#102E22",
            clock: "#F8F2E6",
            muted: "#5C7163",
            accent: "#426B50",
            border: "#B8C5BA",
            details: "#B8C5BA",
            onAccent: "#FFFFFF"
        },

        pattern: {
            id: "serpents",
            colors: ["#B8C5BA", "#54785D"],
            opacity: 0.15
        },

        schedule: annualDate(
            "04-07",
            APPEARANCE_PRIORITIES.HOGWARTS
        )
    }),

    createAppearance({
        id: "gryffindor-day",
        name: "Gryffindor Day",
        label: "Gryffindor",
        collectionId: "hogwarts",
        origin: APPEARANCE_ORIGINS.USER_SEED,
        order: 20,

        palette: {
            background: "#701E29",
            panel: "#F8EBD8",
            text: "#701E29",
            clock: "#F8F2E6",
            muted: "#87645D",
            accent: "#701E29",
            border: "#DFBA70",
            details: "#DFBA70",
            onAccent: "#FFFFFF"
        },

        pattern: {
            id: "flames",
            colors: ["#DFBA70", "#A74B40"],
            opacity: 0.15
        },

        schedule: annualDate(
            "10-10",
            APPEARANCE_PRIORITIES.HOGWARTS
        )
    }),

    createAppearance({
        id: "ravenclaw-day",
        name: "Ravenclaw Day",
        label: "Ravenclaw",
        collectionId: "hogwarts",
        origin: APPEARANCE_ORIGINS.USER_SEED,
        order: 30,

        palette: {
            background: "#263D5B",
            panel: "#E9EEF3",
            text: "#263D5B",
            clock: "#F8F2E6",
            muted: "#64768B",
            accent: "#263D5B",
            border: "#C6A17A",
            details: "#C6A17A",
            onAccent: "#FFFFFF"
        },

        pattern: {
            id: "feathers",
            colors: ["#C6A17A", "#7892AB"],
            opacity: 0.15
        },

        schedule: annualDate(
            "11-30",
            APPEARANCE_PRIORITIES.HOGWARTS
        )
    }),

    createAppearance({
        id: "hufflepuff-day",
        name: "Hufflepuff Day",
        label: "Hufflepuff",
        collectionId: "hogwarts",
        origin: APPEARANCE_ORIGINS.USER_SEED,
        order: 40,

        palette: {
            background: "#E5BE55",
            panel: "#FFF2CF",
            text: "#483B32",
            muted: "#776457",
            accent: "#493B29",
            border: "#946B27",
            details: "#F7E3A2",
            onAccent: "#FFFFFF"
        },

        pattern: {
            id: "honeycomb",
            colors: ["#493B29"],
            opacity: 0.15,
            rotation: 0
        },

        schedule: annualDate(
            "05-31",
            APPEARANCE_PRIORITIES.HOGWARTS
        )
    }),

    createAppearance({
        id: "hogwarts-day",
        name: "Hogwarts Day",
        label: "Hogwarts",
        collectionId: "hogwarts",
        origin: APPEARANCE_ORIGINS.USER_SEED,
        order: 50,

        palette: {
            background: "#DED4C2",
            panel: "#F8F2E6",
            text: "#483B32",
            muted: "#776457",
            accent: "#483B32",
            border: "#B6A487",
            details: "#826747",
            onAccent: "#FFFFFF"
        },

        pattern: {
            id: "castles",
            colors: ["#826747", "#483B32"],
            opacity: 0.15
        },

        schedule: annualDate(
            "03-09",
            APPEARANCE_PRIORITIES.HOGWARTS
        )
    })
];

/* =========================================================
   12. PUBLIC REGISTRY
   ========================================================= */

export const BUILTIN_APPEARANCES = deepFreeze([
    ...BASIC_APPEARANCES,
    ...SEASONAL_APPEARANCES,
    ...HOLIDAY_APPEARANCES
]);

export const USER_SEED_APPEARANCES = deepFreeze([
    ...HOGWARTS_APPEARANCES
]);

export const APPEARANCE_PRESETS = deepFreeze([
    ...BUILTIN_APPEARANCES,
    ...USER_SEED_APPEARANCES
]);

const PRESET_INDEX = new Map(
    APPEARANCE_PRESETS.map(
        appearance => [appearance.id, appearance]
    )
);

const COLLECTION_INDEX = new Map(
    APPEARANCE_COLLECTIONS.map(
        collection => [collection.id, collection]
    )
);

/* =========================================================
   13. DEFAULT SCOPE SETTINGS
   ========================================================= */

/**
 * Profile themes are independent of this registry.
 *
 * baseAppearanceId = null for desktop profiles:
 * use the existing profile theme as the base.
 */

export const DEFAULT_SCOPE_APPEARANCE_SETTINGS = deepFreeze({
    system: {
        schemaVersion: APPEARANCE_SCHEMA_VERSION,

        scope: APPEARANCE_SCOPES.SYSTEM,

        enabled: true,

        mode: APPEARANCE_MODES.AUTO,
        baseAppearanceId: DEFAULT_APPEARANCE_ID,
        manualAppearanceId: null,

        collectionAvailability: {
            basic: true,
            seasonal: true,
            holiday: true,
            hogwarts: true,
            custom: true
        },

        appearanceAvailability: {},

        illustration: {
            automatic: true,
            userSource: null,
            defaultSource: DEFAULT_SYSTEM_ILLUSTRATION
        }
    },

    ananel: {
        schemaVersion: APPEARANCE_SCHEMA_VERSION,

        scope: APPEARANCE_SCOPES.ANANEL,

        enabled: true,

        mode: APPEARANCE_MODES.AUTO,
        baseAppearanceId: null,
        manualAppearanceId: null,

        collectionAvailability: {
            basic: true,
            seasonal: true,
            holiday: true,
            hogwarts: true,
            custom: true
        },

        appearanceAvailability: {},

        desktop: {
            level: DESKTOP_APPEARANCE_LEVELS.MEDIUM,
            ...clone(DESKTOP_DECORATION_PRESETS.medium)
        },

        illustration: {
            automatic: true,
            userSource: null,
            defaultSource: null,
            fallback: "existing-profile-placeholder"
        }
    },

    milena: {
        schemaVersion: APPEARANCE_SCHEMA_VERSION,

        scope: APPEARANCE_SCOPES.MILENA,

        enabled: true,

        mode: APPEARANCE_MODES.AUTO,
        baseAppearanceId: null,
        manualAppearanceId: null,

        collectionAvailability: {
            basic: true,
            seasonal: true,
            holiday: true,
            hogwarts: false,
            custom: true
        },

        appearanceAvailability: {},

        desktop: {
            level: DESKTOP_APPEARANCE_LEVELS.MEDIUM,
            ...clone(DESKTOP_DECORATION_PRESETS.medium)
        },

        illustration: {
            automatic: true,
            userSource: null,
            defaultSource: null,
            fallback: "existing-profile-placeholder"
        }
    }
});

/* =========================================================
   14. REGISTRY ACCESS
   ========================================================= */

export function isAppearanceScope(scope) {
    return Object.values(APPEARANCE_SCOPES)
        .includes(scope);
}

export function hasAppearancePreset(id) {
    return PRESET_INDEX.has(id);
}

export function getAppearancePreset(id) {
    const appearance = PRESET_INDEX.get(id);

    return appearance
        ? clone(appearance)
        : null;
}

export function getDefaultAppearancePreset() {
    return getAppearancePreset(DEFAULT_APPEARANCE_ID);
}

export function getAppearancePresets() {
    return clone(APPEARANCE_PRESETS);
}

export function getBuiltinAppearances() {
    return clone(BUILTIN_APPEARANCES);
}

export function getUserSeedAppearances() {
    return clone(USER_SEED_APPEARANCES);
}

export function getAppearanceCollection(id) {
    const collection = COLLECTION_INDEX.get(id);

    return collection
        ? clone(collection)
        : null;
}

export function getAppearanceCollections() {
    return clone(APPEARANCE_COLLECTIONS);
}

export function getCollectionAppearances(collectionId) {
    return clone(
        APPEARANCE_PRESETS.filter(
            appearance =>
                appearance.collectionId === collectionId
        )
    );
}

export function getDefaultScopeSettings(scope) {
    if (!isAppearanceScope(scope)) {
        throw new RangeError(
            `Unknown appearance scope: ${scope}`
        );
    }

    return clone(
        DEFAULT_SCOPE_APPEARANCE_SETTINGS[scope]
    );
}

export function getDesktopDecorationPreset(level) {
    const preset = DESKTOP_DECORATION_PRESETS[level];

    return preset
        ? clone(preset)
        : null;
}

/* =========================================================
   15. DEFAULT AVAILABILITY
   ========================================================= */

/**
 * This function describes initial registry availability.
 *
 * Runtime availability must additionally evaluate
 * user settings, disabled collections, deleted seeds
 * and individual appearance overrides.
 */

export function isPresetAvailableByDefault(id, scope) {
    if (!isAppearanceScope(scope)) {
        return false;
    }

    const appearance = PRESET_INDEX.get(id);

    if (!appearance || !appearance.enabled) {
        return false;
    }

    const collection = COLLECTION_INDEX.get(
        appearance.collectionId
    );

    if (!collection || !collection.enabled) {
        return false;
    }

    return (
        collection.scopes[scope] === true &&
        appearance.availability[scope] === true
    );
}

export function getDefaultAvailableAppearances(scope) {
    if (!isAppearanceScope(scope)) {
        throw new RangeError(
            `Unknown appearance scope: ${scope}`
        );
    }

    return clone(
        APPEARANCE_PRESETS.filter(
            appearance =>
                isPresetAvailableByDefault(
                    appearance.id,
                    scope
                )
        )
    );
}

/* =========================================================
   16. USER SEED PACKAGE
   ========================================================= */

/**
 * Returns an initial package for the persistence layer.
 *
 * The consumer is responsible for:
 * - Recording successful installation
 * - Version-aware migrations
 * - Preserving user changes
 * - Preserving deleted seed identifiers
 * - Avoiding duplicate installation
 */

export function createAppearanceSeedPackage() {
    return {
        schemaVersion: APPEARANCE_SCHEMA_VERSION,
        registryVersion: APPEARANCE_REGISTRY_VERSION,

        collections: getAppearanceCollections(),

        userAppearances: getUserSeedAppearances(),

        scopeSettings: {
            system: getDefaultScopeSettings("system"),
            ananel: getDefaultScopeSettings("ananel"),
            milena: getDefaultScopeSettings("milena")
        }
    };
}

/* =========================================================
   17. REGISTRY VALIDATION
   ========================================================= */

function isHexColor(value) {
    return (
        typeof value === "string" &&
        /^#[0-9a-f]{6}$/i.test(value)
    );
}

function isUnitInterval(value) {
    return (
        Number.isFinite(value) &&
        value >= 0 &&
        value <= 1
    );
}

function isAnnualDateToken(value) {
    if (value === "02-last") {
        return true;
    }

    if (
        typeof value !== "string" ||
        !/^\d{2}-\d{2}$/.test(value)
    ) {
        return false;
    }

    const [month, day] = value
        .split("-")
        .map(Number);

    const monthLengths = [
        31, 29, 31, 30, 31, 30,
        31, 31, 30, 31, 30, 31
    ];

    return (
        month >= 1 &&
        month <= 12 &&
        day >= 1 &&
        day <= monthLengths[month - 1]
    );
}

export function validateAppearanceRegistry() {
    const errors = [];

    const appearanceIds = new Set();
    const collectionIds = new Set();

    for (const collection of APPEARANCE_COLLECTIONS) {
        if (
            typeof collection.id !== "string" ||
            !collection.id.trim()
        ) {
            errors.push("Collection has an invalid ID.");
        }

        if (collectionIds.has(collection.id)) {
            errors.push(
                `Duplicate collection: ${collection.id}`
            );
        }

        collectionIds.add(collection.id);

        if (!collection.name?.trim()) {
            errors.push(
                `Missing collection name: ${collection.id}`
            );
        }

        for (const scope of Object.values(APPEARANCE_SCOPES)) {
            if (
                typeof collection.scopes[scope] !== "boolean"
            ) {
                errors.push(
                    `Invalid collection scope: ` +
                    `${collection.id}/${scope}`
                );
            }
        }
    }

    for (const appearance of APPEARANCE_PRESETS) {
        const id = appearance.id;

        if (
            typeof id !== "string" ||
            !id.trim()
        ) {
            errors.push("Appearance has an invalid ID.");
        }

        if (appearanceIds.has(id)) {
            errors.push(`Duplicate appearance: ${id}`);
        }

        appearanceIds.add(id);

        if (!appearance.name?.trim()) {
            errors.push(`Missing appearance name: ${id}`);
        }

        if (!collectionIds.has(appearance.collectionId)) {
            errors.push(`Unknown collection: ${id}`);
        }

        if (
            appearance.schemaVersion !==
            APPEARANCE_SCHEMA_VERSION
        ) {
            errors.push(`Invalid schema version: ${id}`);
        }

        for (const [key, value] of Object.entries(
            appearance.palette
        )) {
            if (key === "onAccent" && value === null) {
                continue;
            }

            if (!isHexColor(value)) {
                errors.push(
                    `Invalid palette color: ${id}/${key}`
                );
            }
        }

        const pattern = appearance.background.pattern;

        if (!pattern.id?.trim()) {
            errors.push(`Missing pattern ID: ${id}`);
        }

        if (
            !Array.isArray(pattern.colors) ||
            !pattern.colors.length ||
            !pattern.colors.every(isHexColor)
        ) {
            errors.push(`Invalid pattern colors: ${id}`);
        }

        if (!isUnitInterval(pattern.opacity)) {
            errors.push(`Invalid pattern opacity: ${id}`);
        }

        for (const key of ["scale", "density"]) {
            if (
                !Number.isFinite(pattern[key]) ||
                pattern[key] <= 0
            ) {
                errors.push(
                    `Invalid pattern ${key}: ${id}`
                );
            }
        }

        if (!Number.isFinite(pattern.rotation)) {
            errors.push(`Invalid pattern rotation: ${id}`);
        }

        for (const rule of appearance.activation.rules) {
            if (
                rule.type === "annual-date" &&
                !isAnnualDateToken(rule.date)
            ) {
                errors.push(`Invalid annual date: ${id}`);
            } else if (
                rule.type === "annual-range" &&
                (
                    !isAnnualDateToken(rule.start) ||
                    !isAnnualDateToken(rule.end)
                )
            ) {
                errors.push(`Invalid annual range: ${id}`);
            } else if (
                !["annual-date", "annual-range"]
                    .includes(rule.type)
            ) {
                errors.push(`Unknown calendar rule: ${id}`);
            }

            if (!Number.isFinite(rule.priority)) {
                errors.push(`Invalid rule priority: ${id}`);
            }

            if (rule.recurrence !== "yearly") {
                errors.push(`Invalid recurrence: ${id}`);
            }
        }

        for (const scope of Object.values(APPEARANCE_SCOPES)) {
            if (
                typeof appearance.availability[scope] !==
                "boolean"
            ) {
                errors.push(
                    `Invalid appearance scope: ${id}/${scope}`
                );
            }

            const illustration =
                appearance.illustrations[scope];

            const expectedRatio =
                scope === "system" ? "16:9" : "1:1";

            if (illustration.aspectRatio !== expectedRatio) {
                errors.push(
                    `Invalid illustration ratio: ${id}/${scope}`
                );
            }
        }
        // System polaroid validation

        const polaroid = appearance.polaroid;

        if (!polaroid) {

            errors.push(
                `Missing polaroid settings: ${id}`
            );

        } else {

            for (const key of [
                "enabled",
                "showFooter",
                "showText",
                "showIcon",
                "showDivider",
                "uppercase"
            ]) {

                if (
                    typeof polaroid[key] !== "boolean"
                ) {

                    errors.push(
                        `Invalid polaroid flag: ${id}/${key}`
                    );

                }

            }

            if (
                typeof polaroid.text !== "string" ||
                polaroid.text.length > 80
            ) {

                errors.push(
                    `Invalid polaroid text: ${id}`
                );

            }

            if (
                typeof polaroid.iconId !== "string" ||
                !/^[a-z][a-z0-9-]{0,63}$/.test(
                    polaroid.iconId
                )
            ) {

                errors.push(
                    `Invalid polaroid icon: ${id}`
                );

            }

            if (
                !["auto", "custom"].includes(
                    polaroid.colorMode
                )
            ) {

                errors.push(
                    `Invalid polaroid color mode: ${id}`
                );

            }

            for (const key of [
                "paper",
                "year",
                "text",
                "divider",
                "icon"
            ]) {

                const value =
                    polaroid.colors?.[key];

                if (
                    value !== null &&
                    !isHexColor(value)
                ) {

                    errors.push(
                        `Invalid polaroid color: ${id}/${key}`
                    );

                }

            }

            for (const [key, min, max] of [
                ["frameWidth", 4, 18],
                ["footerHeight", 30, 60],
                ["iconSize", 16, 40],
                ["dividerHeight", 18, 40],
                ["shadowOpacity", 0, 0.25]
            ]) {

                const value =
                    polaroid[key];

                if (
                    !Number.isFinite(value) ||
                    value < min ||
                    value > max
                ) {

                    errors.push(
                        `Invalid polaroid geometry: ${id}/${key}`
                    );

                }

            }

            if (
                polaroid.yearMode !== "calendar" ||
                Object.hasOwn(polaroid, "year")
            ) {

                errors.push(
                    `Protected polaroid year: ${id}`
                );

            }

        }

        for (const scope of ["ananel", "milena"]) {
            const desktop = appearance.desktop[scope];

            if (!isUnitInterval(desktop.patternOpacity)) {
                errors.push(
                    `Invalid desktop opacity: ${id}/${scope}`
                );
            }

            for (const key of [
                "dock",
                "typography",
                "layout",
                "applicationBranding",
                "userPhotographs"
            ]) {
                if (desktop[key] !== false) {
                    errors.push(
                        `Protected desktop property: ` +
                        `${id}/${scope}/${key}`
                    );
                }
            }
        }
    }

    if (!appearanceIds.has(DEFAULT_APPEARANCE_ID)) {
        errors.push("Default appearance is missing.");
    }

    if (
        getCollectionAppearances("basic").length !== 5
    ) {
        errors.push("Expected 5 basic appearances.");
    }

    if (
        getCollectionAppearances("seasonal").length !== 4
    ) {
        errors.push("Expected 4 seasonal appearances.");
    }

    if (
        getCollectionAppearances("holiday").length !== 5
    ) {
        errors.push("Expected 5 holiday appearances.");
    }

    if (
        getCollectionAppearances("hogwarts").length !== 5
    ) {
        errors.push("Expected 5 Hogwarts appearances.");
    }

    return {
        valid: errors.length === 0,
        schemaVersion: APPEARANCE_SCHEMA_VERSION,
        registryVersion: APPEARANCE_REGISTRY_VERSION,

        totalAppearances: APPEARANCE_PRESETS.length,
        builtinAppearances: BUILTIN_APPEARANCES.length,
        userSeedAppearances: USER_SEED_APPEARANCES.length,

        totalCollections: APPEARANCE_COLLECTIONS.length,

        errors
    };
}

/* =========================================================
   18. DIAGNOSTICS
   ========================================================= */

export function getAppearanceRegistryInfo() {
    return {
        ...validateAppearanceRegistry(),

        defaultAppearanceId: DEFAULT_APPEARANCE_ID,

        defaultSystemIllustration:
            DEFAULT_SYSTEM_ILLUSTRATION,

        collections: APPEARANCE_COLLECTIONS.map(
            collection => ({
                id: collection.id,
                name: collection.name,

                count: APPEARANCE_PRESETS.filter(
                    appearance =>
                        appearance.collectionId === collection.id
                ).length
            })
        ),

        scopes: Object.values(APPEARANCE_SCOPES).map(
            scope => ({
                id: scope,

                availableAppearances:
                    getDefaultAvailableAppearances(scope).length,

                mode:
                    DEFAULT_SCOPE_APPEARANCE_SETTINGS[scope].mode
            })
        ),

        defaultDesktopLevel:
            DESKTOP_APPEARANCE_LEVELS.MEDIUM,

        defaultDesktopPatternOpacity:
            DEFAULT_PATTERN_OPACITY,
        systemPolaroid: {
            enabled: true,

            totalPresets:
                Object.keys(POLAROID_PRESETS).length,

            defaultSettings:
                getDefaultPolaroidSettings(),

            dynamicYear: true,

            editableYear: false,

            editableText: true,

            selectableIcon: true,

            inheritsAppearancePalette: true,

            independentDesktopPolaroids: true
        },
        persistenceImplemented: false,
        schedulerImplemented: false,
        patternRenderingImplemented: false,
        illustrationResolverImplemented: false
    };
}

/* =========================================================
   19. DEFAULT EXPORT
   ========================================================= */

const appearancePresets = Object.freeze({
    schemaVersion: APPEARANCE_SCHEMA_VERSION,
    registryVersion: APPEARANCE_REGISTRY_VERSION,

    scopes: APPEARANCE_SCOPES,
    collectionIds: APPEARANCE_COLLECTION_IDS,
    origins: APPEARANCE_ORIGINS,
    modes: APPEARANCE_MODES,
    desktopLevels: DESKTOP_APPEARANCE_LEVELS,
    priorities: APPEARANCE_PRIORITIES,

    defaultAppearanceId: DEFAULT_APPEARANCE_ID,

    defaultPatternOpacity: DEFAULT_PATTERN_OPACITY,

    defaultSystemIllustration:
        DEFAULT_SYSTEM_ILLUSTRATION,

    illustrationFormats:
        DEFAULT_ILLUSTRATION_FORMATS,

    illustrationPolicy:
        DEFAULT_ILLUSTRATION_POLICY,
    defaultPolaroidSettings:
        DEFAULT_POLAROID_SETTINGS,

    polaroidPresets:
        POLAROID_PRESETS,

    getDefaultPolaroidSettings,

    getPolaroidPreset,
    isAppearanceScope,
    hasAppearancePreset,

    getAppearancePreset,
    getDefaultAppearancePreset,
    getAppearancePresets,

    getBuiltinAppearances,
    getUserSeedAppearances,

    getAppearanceCollection,
    getAppearanceCollections,
    getCollectionAppearances,

    getDefaultScopeSettings,
    getDesktopDecorationPreset,

    isPresetAvailableByDefault,
    getDefaultAvailableAppearances,

    createAppearanceSeedPackage,

    validateAppearanceRegistry,
    getAppearanceRegistryInfo
});

export default appearancePresets;
