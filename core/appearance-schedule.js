/**
 * DUAL.
 * Appearance Schedule
 *
 * Foundation — 01.8
 * Version: 1.0.0
 *
 * Responsibilities:
 * - Calendar date normalization
 * - Annual and one-time calendar rules
 * - Calendar range evaluation
 * - Collection and appearance availability
 * - Manual appearance resolution
 * - Automatic appearance resolution
 * - Conflict resolution
 * - Independent scope resolution
 * - Calendar previews and diagnostics
 *
 * This module is intentionally pure.
 *
 * It does not:
 * - Access storage
 * - Modify user settings
 * - Modify the DOM
 * - Start timers
 * - Change the system clock
 * - Load images
 * - Overwrite profile themes
 */

import {
    APPEARANCE_SCHEMA_VERSION,
    APPEARANCE_SCOPES,
    APPEARANCE_MODES,
    APPEARANCE_PRIORITIES,
    APPEARANCE_COLLECTION_IDS,
    DEFAULT_APPEARANCE_ID,

    isAppearanceScope,
    getAppearancePresets,
    getAppearanceCollections,
    getDefaultScopeSettings
} from "./appearance-presets.js";

export const SCHEDULE_SCHEMA_VERSION = 1;
export const SCHEDULE_ENGINE_VERSION = "1.0.0";

/* =========================================================
   01. CONSTANTS
   ========================================================= */

export const SCHEDULE_RULE_TYPES = Object.freeze({
    ANNUAL_DATE: "annual-date",
    ANNUAL_RANGE: "annual-range",
    ONE_TIME_DATE: "one-time-date",
    ONE_TIME_RANGE: "one-time-range"
});

export const APPEARANCE_RESOLUTION_SOURCES = Object.freeze({
    MANUAL: "manual",
    HOLIDAY: "holiday",
    SEASONAL: "seasonal",
    CUSTOM: "custom",
    BASIC: "basic",
    PROFILE_BASE: "profile-base",
    DISABLED: "disabled",
    NONE: "none"
});

export const AVAILABILITY_REASONS = Object.freeze({
    AVAILABLE: "available",
    SCOPE_DISABLED: "scope-disabled",
    APPEARANCE_MISSING: "appearance-missing",
    APPEARANCE_DISABLED: "appearance-disabled",
    APPEARANCE_SCOPE_DISABLED:
        "appearance-scope-disabled",
    COLLECTION_MISSING: "collection-missing",
    COLLECTION_DISABLED: "collection-disabled",
    COLLECTION_SCOPE_DISABLED:
        "collection-scope-disabled",
    MANUAL_DISABLED: "manual-disabled",
    AUTOMATIC_DISABLED: "automatic-disabled"
});

const ALL_SCOPES = Object.freeze(
    Object.values(APPEARANCE_SCOPES)
);

const MAX_RULE_PRIORITY = 1000000;
const MIN_RULE_PRIORITY = -1000000;

const OWN = (object, key) =>
    Object.prototype.hasOwnProperty.call(
        object,
        key
    );

/* =========================================================
   02. UTILITIES
   ========================================================= */

function isObject(value) {
    return (
        value !== null &&
        typeof value === "object" &&
        !Array.isArray(value)
    );
}

function clone(value) {
    if (
        typeof globalThis.structuredClone === "function"
    ) {
        return globalThis.structuredClone(value);
    }

    return JSON.parse(JSON.stringify(value));
}

function pad(value, size = 2) {
    return String(value).padStart(size, "0");
}

function compareText(a, b) {
    if (a === b) {
        return 0;
    }

    return a < b ? -1 : 1;
}

function assertScope(scope) {
    if (!isAppearanceScope(scope)) {
        throw new RangeError(
            `Unknown appearance scope: ${scope}`
        );
    }
}

function normalizePriority(value, fallback = 0) {
    if (
        typeof value !== "number" ||
        !Number.isFinite(value)
    ) {
        return fallback;
    }

    return Math.min(
        MAX_RULE_PRIORITY,
        Math.max(
            MIN_RULE_PRIORITY,
            value
        )
    );
}

function createIndex(items, label) {
    if (!Array.isArray(items)) {
        throw new TypeError(
            `${label} must be an array.`
        );
    }

    const index = new Map();

    for (const item of items) {
        if (
            !isObject(item) ||
            typeof item.id !== "string" ||
            !item.id.trim()
        ) {
            throw new TypeError(
                `Invalid ${label} entry.`
            );
        }

        if (index.has(item.id)) {
            throw new Error(
                `Duplicate ${label} ID: ${item.id}`
            );
        }

        index.set(item.id, item);
    }

    return index;
}

/* =========================================================
   03. CALENDAR DATE UTILITIES
   ========================================================= */

export function isLeapYear(year) {
    return (
        Number.isInteger(year) &&
        year % 4 === 0 &&
        (
            year % 100 !== 0 ||
            year % 400 === 0
        )
    );
}

export function getDaysInMonth(year, month) {
    if (
        !Number.isInteger(year) ||
        year < 1 ||
        year > 9999
    ) {
        throw new RangeError(
            `Invalid calendar year: ${year}`
        );
    }

    if (
        !Number.isInteger(month) ||
        month < 1 ||
        month > 12
    ) {
        throw new RangeError(
            `Invalid calendar month: ${month}`
        );
    }

    const lengths = [
        31,
        isLeapYear(year) ? 29 : 28,
        31,
        30,
        31,
        30,
        31,
        31,
        30,
        31,
        30,
        31
    ];

    return lengths[month - 1];
}

export function isValidCalendarDate(
    year,
    month,
    day
) {
    if (
        !Number.isInteger(year) ||
        !Number.isInteger(month) ||
        !Number.isInteger(day) ||
        year < 1 ||
        year > 9999 ||
        month < 1 ||
        month > 12 ||
        day < 1
    ) {
        return false;
    }

    return day <= getDaysInMonth(
        year,
        month
    );
}

function createCalendarDate(year, month, day) {
    if (!isValidCalendarDate(year, month, day)) {
        throw new RangeError(
            `Invalid calendar date: ` +
            `${year}-${month}-${day}`
        );
    }

    const iso =
        `${pad(year, 4)}-` +
        `${pad(month)}-` +
        `${pad(day)}`;

    return {
        year,
        month,
        day,

        iso,

        monthDay:
            `${pad(month)}-${pad(day)}`
    };
}

export function parseCalendarDate(value) {
    if (
        typeof value !== "string" ||
        !/^\d{4}-\d{2}-\d{2}$/.test(value)
    ) {
        throw new TypeError(
            "Calendar date must use YYYY-MM-DD."
        );
    }

    const [year, month, day] = value
        .split("-")
        .map(Number);

    return createCalendarDate(
        year,
        month,
        day
    );
}

/* =========================================================
   04. DATE NORMALIZATION
   ========================================================= */

/**
 * A literal YYYY-MM-DD is a calendar date.
 *
 * It must never be converted through UTC or
 * shifted into another time zone.
 *
 * A Date, timestamp or ISO timestamp is
 * an instant and is converted to the selected
 * calendar time zone.
 */

export function getDeviceTimeZone() {
    try {
        return Intl.DateTimeFormat()
            .resolvedOptions()
            .timeZone || null;
    } catch {
        return null;
    }
}

export function normalizeCalendarDate(
    value = Date.now(),
    {
        timeZone = null
    } = {}
) {
    if (
        typeof value === "string" &&
        /^\d{4}-\d{2}-\d{2}$/.test(value)
    ) {
        return parseCalendarDate(value);
    }

    if (
        isObject(value) &&
        !(value instanceof Date)
    ) {
        return createCalendarDate(
            value.year,
            value.month,
            value.day
        );
    }

    if (
        typeof value === "string" &&
        !(
            /^\d{4}-\d{2}-\d{2}T.+(?:Z|[+-]\d{2}:\d{2})$/
                .test(value)
        )
    ) {
        throw new TypeError(
            "Timestamp strings must include " +
            "an explicit UTC offset."
        );
    }

    if (
        typeof value !== "number" &&
        typeof value !== "string" &&
        !(value instanceof Date)
    ) {
        throw new TypeError(
            "Unsupported calendar date input."
        );
    }

    const date = value instanceof Date
        ? new Date(value.getTime())
        : new Date(value);

    if (!Number.isFinite(date.getTime())) {
        throw new RangeError(
            "Invalid calendar timestamp."
        );
    }

    if (!timeZone) {
        return createCalendarDate(
            date.getFullYear(),
            date.getMonth() + 1,
            date.getDate()
        );
    }

    const formatter = new Intl.DateTimeFormat(
        "en-CA",
        {
            calendar: "gregory",
            numberingSystem: "latn",
            timeZone,
            year: "numeric",
            month: "2-digit",
            day: "2-digit"
        }
    );

    const parts = formatter.formatToParts(date);

    const read = type => Number(
        parts.find(part => part.type === type)
            ?.value
    );

    return createCalendarDate(
        read("year"),
        read("month"),
        read("day")
    );
}

export function getCalendarDate(options = {}) {
    return normalizeCalendarDate(
        Date.now(),
        options
    );
}

/* =========================================================
   05. DATE ARITHMETIC
   ========================================================= */

function toDayNumber(date) {
    const normalized =
        normalizeCalendarDate(date);

    // setUTCFullYear avoids Date.UTC's special
    // treatment of years from 0 through 99.

    const utc = new Date(0);

    utc.setUTCFullYear(
        normalized.year,
        normalized.month - 1,
        normalized.day
    );

    utc.setUTCHours(0, 0, 0, 0);

    return Math.floor(
        utc.getTime() / 86400000
    );
}

export function compareCalendarDates(a, b) {
    const first = toDayNumber(a);
    const second = toDayNumber(b);

    return first === second
        ? 0
        : first < second
            ? -1
            : 1;
}

export function addCalendarDays(date, days) {
    if (!Number.isInteger(days)) {
        throw new TypeError(
            "Calendar day offset must be an integer."
        );
    }

    const dayNumber =
        toDayNumber(date) + days;

    const utc = new Date(
        dayNumber * 86400000
    );

    return createCalendarDate(
        utc.getUTCFullYear(),
        utc.getUTCMonth() + 1,
        utc.getUTCDate()
    );
}

export function getCalendarRangeLength(
    start,
    end
) {
    const length =
        toDayNumber(end) -
        toDayNumber(start) +
        1;

    if (length <= 0) {
        throw new RangeError(
            "Calendar range ends before it starts."
        );
    }

    return length;
}

export function isDateWithinRange(
    date,
    start,
    end
) {
    const current = toDayNumber(date);
    const first = toDayNumber(start);
    const last = toDayNumber(end);

    if (last < first) {
        throw new RangeError(
            "Invalid calendar date range."
        );
    }

    return (
        current >= first &&
        current <= last
    );
}

/* =========================================================
   06. ANNUAL DATE TOKENS
   ========================================================= */

/**
 * Supported tokens:
 *
 * 03-09   -> March 9
 * 12-25   -> December 25
 * 02-last -> final day of February
 *
 * MM-last is also supported for custom rules.
 */

export function parseAnnualDateToken(value) {
    if (typeof value !== "string") {
        throw new TypeError(
            "Annual date must be a string."
        );
    }

    const match =
        /^(\d{2})-(\d{2}|last)$/.exec(value);

    if (!match) {
        throw new RangeError(
            `Invalid annual date token: ${value}`
        );
    }

    const month = Number(match[1]);

    if (month < 1 || month > 12) {
        throw new RangeError(
            `Invalid annual month: ${value}`
        );
    }

    if (match[2] === "last") {
        return {
            month,
            day: null,
            lastDay: true,
            token: value
        };
    }

    const day = Number(match[2]);

    // Use a leap year for structural validation.
    // February 29 is a valid annual rule token.

    if (
        !isValidCalendarDate(
            2000,
            month,
            day
        )
    ) {
        throw new RangeError(
            `Invalid annual day: ${value}`
        );
    }

    return {
        month,
        day,
        lastDay: false,
        token: value
    };
}

export function resolveAnnualDateToken(
    value,
    year,
    {
        clampMissingDay = false
    } = {}
) {
    const token =
        parseAnnualDateToken(value);

    const monthLength =
        getDaysInMonth(
            year,
            token.month
        );

    let day = token.lastDay
        ? monthLength
        : token.day;

    if (day > monthLength) {
        if (!clampMissingDay) {
            return null;
        }

        day = monthLength;
    }

    return createCalendarDate(
        year,
        token.month,
        day
    );
}

function compareAnnualTokens(a, b) {
    const first =
        resolveAnnualDateToken(a, 2000);

    const second =
        resolveAnnualDateToken(b, 2000);

    return compareText(
        first.monthDay,
        second.monthDay
    );
}

/* =========================================================
   07. RULE NORMALIZATION
   ========================================================= */

export function normalizeScheduleRule(
    input,
    {
        defaultPriority = 0
    } = {}
) {
    if (!isObject(input)) {
        throw new TypeError(
            "Schedule rule must be an object."
        );
    }

    const type = input.type;

    const base = {
        id:
            typeof input.id === "string" &&
            input.id.trim()
                ? input.id
                : null,

        type,

        enabled: input.enabled !== false,

        priority: normalizePriority(
            input.priority,
            defaultPriority
        )
    };

    switch (type) {
        case SCHEDULE_RULE_TYPES.ANNUAL_DATE: {
            parseAnnualDateToken(
                input.date
            );

            return {
                ...base,

                date: input.date,
                recurrence: "yearly"
            };
        }

        case SCHEDULE_RULE_TYPES.ANNUAL_RANGE: {
            parseAnnualDateToken(input.start);
            parseAnnualDateToken(input.end);

            return {
                ...base,

                start: input.start,
                end: input.end,

                recurrence: "yearly",
                inclusive: true,

                crossesYearBoundary:
                    compareAnnualTokens(
                        input.start,
                        input.end
                    ) > 0
            };
        }

        case SCHEDULE_RULE_TYPES.ONE_TIME_DATE: {
            const date =
                parseCalendarDate(input.date);

            return {
                ...base,

                date: date.iso,
                recurrence: "none"
            };
        }

        case SCHEDULE_RULE_TYPES.ONE_TIME_RANGE: {
            const start =
                parseCalendarDate(input.start);

            const end =
                parseCalendarDate(input.end);

            getCalendarRangeLength(start, end);

            return {
                ...base,

                start: start.iso,
                end: end.iso,

                recurrence: "none",
                inclusive: true
            };
        }

        default:
            throw new RangeError(
                `Unknown schedule rule: ${type}`
            );
    }
}

export function validateScheduleRule(input) {
    try {
        const rule =
            normalizeScheduleRule(input);

        return {
            valid: true,
            rule,
            errors: []
        };
    } catch (error) {
        return {
            valid: false,
            rule: null,
            errors: [error.message]
        };
    }
}

/* =========================================================
   08. RULE MATCHING
   ========================================================= */

function createRuleMatch(
    rule,
    date,
    start,
    end
) {
    return {
        matched: true,
        rule,

        date: date.iso,

        startDate: start.iso,
        endDate: end.iso,

        durationDays:
            getCalendarRangeLength(
                start,
                end
            ),

        priority: rule.priority
    };
}

function createNoMatch(
    rule,
    date,
    reason = "outside-range"
) {
    return {
        matched: false,
        rule,

        date: date.iso,

        startDate: null,
        endDate: null,
        durationDays: null,

        priority: rule.priority,

        reason
    };
}

function evaluateAnnualDate(rule, date) {
    const occurrence =
        resolveAnnualDateToken(
            rule.date,
            date.year
        );

    if (!occurrence) {
        return createNoMatch(
            rule,
            date,
            "date-not-present-this-year"
        );
    }

    if (date.iso !== occurrence.iso) {
        return createNoMatch(rule, date);
    }

    return createRuleMatch(
        rule,
        date,
        occurrence,
        occurrence
    );
}

function evaluateAnnualRange(rule, date) {
    /*
     * Check the range starting in the current
     * year and, if necessary, the previous year.
     *
     * This correctly handles:
     * December 27 — January 7
     * December 1 — February last day
     */

    const candidateYears = rule.crossesYearBoundary
        ? [date.year, date.year - 1]
        : [date.year];

    for (const startYear of candidateYears) {
        const endYear =
            startYear +
            (
                rule.crossesYearBoundary
                    ? 1
                    : 0
            );

        if (
            startYear < 1 ||
            endYear > 9999
        ) {
            continue;
        }

        // Range endpoints on February 29
        // become February 28 in non-leap years.

        const start =
            resolveAnnualDateToken(
                rule.start,
                startYear,
                {
                    clampMissingDay: true
                }
            );

        const end =
            resolveAnnualDateToken(
                rule.end,
                endYear,
                {
                    clampMissingDay: true
                }
            );

        if (
            compareCalendarDates(start, end) > 0
        ) {
            continue;
        }

        if (
            isDateWithinRange(
                date,
                start,
                end
            )
        ) {
            return createRuleMatch(
                rule,
                date,
                start,
                end
            );
        }
    }

    return createNoMatch(rule, date);
}

function evaluateOneTimeDate(rule, date) {
    const occurrence =
        parseCalendarDate(rule.date);

    if (date.iso !== occurrence.iso) {
        return createNoMatch(rule, date);
    }

    return createRuleMatch(
        rule,
        date,
        occurrence,
        occurrence
    );
}

function evaluateOneTimeRange(rule, date) {
    const start =
        parseCalendarDate(rule.start);

    const end =
        parseCalendarDate(rule.end);

    if (
        !isDateWithinRange(
            date,
            start,
            end
        )
    ) {
        return createNoMatch(rule, date);
    }

    return createRuleMatch(
        rule,
        date,
        start,
        end
    );
}

export function evaluateScheduleRule(
    input,
    date = Date.now(),
    options = {}
) {
    const calendarDate =
        normalizeCalendarDate(
            date,
            options
        );

    const rule =
        normalizeScheduleRule(
            input,
            options
        );

    if (!rule.enabled) {
        return createNoMatch(
            rule,
            calendarDate,
            "rule-disabled"
        );
    }

    switch (rule.type) {
        case SCHEDULE_RULE_TYPES.ANNUAL_DATE:
            return evaluateAnnualDate(
                rule,
                calendarDate
            );

        case SCHEDULE_RULE_TYPES.ANNUAL_RANGE:
            return evaluateAnnualRange(
                rule,
                calendarDate
            );

        case SCHEDULE_RULE_TYPES.ONE_TIME_DATE:
            return evaluateOneTimeDate(
                rule,
                calendarDate
            );

        case SCHEDULE_RULE_TYPES.ONE_TIME_RANGE:
            return evaluateOneTimeRange(
                rule,
                calendarDate
            );

        default:
            throw new Error(
                "Unreachable schedule rule type."
            );
    }
}

/* =========================================================
   09. SCOPE SETTINGS
   ========================================================= */

/**
 * The persistence module owns the actual
 * saved scope settings.
 *
 * These helpers only normalize effective
 * scheduling parameters.
 *
 * Explicit scope overrides take precedence
 * over initial registry scope defaults.
 */

function normalizeBooleanMap(value) {
    const result = Object.create(null);

    if (!isObject(value)) {
        return result;
    }

    for (const [key, entry] of Object.entries(value)) {
        if (
            key !== "__proto__" &&
            key !== "constructor" &&
            key !== "prototype" &&
            typeof entry === "boolean"
        ) {
            result[key] = entry;
        }
    }

    return result;
}

function normalizeNullableId(value, fallback) {
    if (value === null) {
        return null;
    }

    if (
        typeof value === "string" &&
        value.trim()
    ) {
        return value;
    }

    return fallback;
}

export function normalizeScopeScheduleSettings(
    scope,
    input = {}
) {
    assertScope(scope);

    const defaults =
        getDefaultScopeSettings(scope);

    const source =
        isObject(input)
            ? input
            : {};

    return {
        schemaVersion:
            APPEARANCE_SCHEMA_VERSION,

        scope,

        enabled:
            typeof source.enabled === "boolean"
                ? source.enabled
                : defaults.enabled,

        mode:
            source.mode === APPEARANCE_MODES.MANUAL
                ? APPEARANCE_MODES.MANUAL
                : APPEARANCE_MODES.AUTO,

        baseAppearanceId:
            normalizeNullableId(
                source.baseAppearanceId,
                defaults.baseAppearanceId
            ),

        manualAppearanceId:
            normalizeNullableId(
                source.manualAppearanceId,
                null
            ),

        collectionAvailability:
            normalizeBooleanMap(
                source.collectionAvailability
            ),

        appearanceAvailability:
            normalizeBooleanMap(
                source.appearanceAvailability
            )
    };
}

/* =========================================================
   10. AVAILABILITY
   ========================================================= */

function resolveScopeFlag(
    overrideMap,
    id,
    registryFlags,
    scope
) {
    if (
        isObject(overrideMap) &&
        OWN(overrideMap, id)
    ) {
        return overrideMap[id] === true;
    }

    return registryFlags?.[scope] !== false;
}

function availabilityResult(
    available,
    reason
) {
    return {
        available,
        reason
    };
}

function evaluateAvailability(
    appearance,
    collection,
    scope,
    settings,
    {
        purpose = "general"
    } = {}
) {
    if (!settings.enabled) {
        return availabilityResult(
            false,
            AVAILABILITY_REASONS.SCOPE_DISABLED
        );
    }

    if (!appearance) {
        return availabilityResult(
            false,
            AVAILABILITY_REASONS.APPEARANCE_MISSING
        );
    }

    if (appearance.enabled === false) {
        return availabilityResult(
            false,
            AVAILABILITY_REASONS.APPEARANCE_DISABLED
        );
    }

    if (!collection) {
        return availabilityResult(
            false,
            AVAILABILITY_REASONS.COLLECTION_MISSING
        );
    }

    if (collection.enabled === false) {
        return availabilityResult(
            false,
            AVAILABILITY_REASONS.COLLECTION_DISABLED
        );
    }

    const collectionAllowed =
        resolveScopeFlag(
            settings.collectionAvailability,
            collection.id,
            collection.scopes,
            scope
        );

    if (!collectionAllowed) {
        return availabilityResult(
            false,
            AVAILABILITY_REASONS
                .COLLECTION_SCOPE_DISABLED
        );
    }

    const appearanceAllowed =
        resolveScopeFlag(
            settings.appearanceAvailability,
            appearance.id,
            appearance.availability,
            scope
        );

    if (!appearanceAllowed) {
        return availabilityResult(
            false,
            AVAILABILITY_REASONS
                .APPEARANCE_SCOPE_DISABLED
        );
    }

    if (
        purpose === "manual" &&
        appearance.activation?.manualAllowed === false
    ) {
        return availabilityResult(
            false,
            AVAILABILITY_REASONS.MANUAL_DISABLED
        );
    }

    if (
        purpose === "automatic" &&
        appearance.activation?.automaticEnabled !== true
    ) {
        return availabilityResult(
            false,
            AVAILABILITY_REASONS.AUTOMATIC_DISABLED
        );
    }

    return availabilityResult(
        true,
        AVAILABILITY_REASONS.AVAILABLE
    );
}

export function getAppearanceAvailability({
    appearance,
    collection,
    scope = APPEARANCE_SCOPES.SYSTEM,
    settings = {},
    purpose = "general"
} = {}) {
    assertScope(scope);

    const normalized =
        normalizeScopeScheduleSettings(
            scope,
            settings
        );

    return evaluateAvailability(
        appearance,
        collection,
        scope,
        normalized,
        {
            purpose
        }
    );
}

/* =========================================================
   11. CALENDAR PRIORITIES
   ========================================================= */

/**
 * Priority tiers cannot accidentally be bypassed
 * by an unusually large rule priority.
 *
 * Tier 3:
 * Holidays, Hogwarts, scheduled custom collections.
 *
 * Tier 2:
 * Seasonal appearances.
 *
 * Tier 1:
 * Scheduled basic appearances.
 *
 * Manual activation is resolved separately
 * before all calendar candidates.
 */

function getCollectionTier(collectionId) {
    switch (collectionId) {
        case APPEARANCE_COLLECTION_IDS.BASIC:
            return 1;

        case APPEARANCE_COLLECTION_IDS.SEASONAL:
            return 2;

        default:
            return 3;
    }
}

function getCollectionDefaultPriority(
    collectionId
) {
    switch (collectionId) {
        case APPEARANCE_COLLECTION_IDS.BASIC:
            return APPEARANCE_PRIORITIES.BASIC;

        case APPEARANCE_COLLECTION_IDS.SEASONAL:
            return APPEARANCE_PRIORITIES.SEASONAL;

        case APPEARANCE_COLLECTION_IDS.HOLIDAY:
            return APPEARANCE_PRIORITIES.HOLIDAY;

        case APPEARANCE_COLLECTION_IDS.HOGWARTS:
            return APPEARANCE_PRIORITIES.HOGWARTS;

        default:
            return APPEARANCE_PRIORITIES.CUSTOM;
    }
}

function getResolutionSource(collectionId) {
    switch (collectionId) {
        case APPEARANCE_COLLECTION_IDS.BASIC:
            return APPEARANCE_RESOLUTION_SOURCES.BASIC;

        case APPEARANCE_COLLECTION_IDS.SEASONAL:
            return APPEARANCE_RESOLUTION_SOURCES
                .SEASONAL;

        case APPEARANCE_COLLECTION_IDS.HOLIDAY:
        case APPEARANCE_COLLECTION_IDS.HOGWARTS:
            return APPEARANCE_RESOLUTION_SOURCES
                .HOLIDAY;

        default:
            return APPEARANCE_RESOLUTION_SOURCES
                .CUSTOM;
    }
}

/* =========================================================
   12. CONFLICT RESOLUTION
   ========================================================= */

/**
 * Deterministic conflict resolution:
 *
 * 1. Higher collection tier
 * 2. Higher explicit rule priority
 * 3. Single-date rule before range rule
 * 4. Shorter matching range
 * 5. Most recent occurrence start
 * 6. Stable appearance ID
 * 7. Stable rule index
 *
 * Collection gallery ordering does not
 * change calendar scheduling priority.
 */

function isSingleDateRule(rule) {
    return (
        rule.type ===
            SCHEDULE_RULE_TYPES.ANNUAL_DATE ||
        rule.type ===
            SCHEDULE_RULE_TYPES.ONE_TIME_DATE
    );
}

export function compareScheduleCandidates(
    a,
    b
) {
    if (a.tier !== b.tier) {
        return b.tier - a.tier;
    }

    if (a.priority !== b.priority) {
        return b.priority - a.priority;
    }

    const aSingle =
        isSingleDateRule(a.rule) ? 1 : 0;

    const bSingle =
        isSingleDateRule(b.rule) ? 1 : 0;

    if (aSingle !== bSingle) {
        return bSingle - aSingle;
    }

    if (a.durationDays !== b.durationDays) {
        return a.durationDays - b.durationDays;
    }

    if (a.startDate !== b.startDate) {
        return compareText(
            b.startDate,
            a.startDate
        );
    }

    const appearanceOrder =
        compareText(
            a.appearanceId,
            b.appearanceId
        );

    if (appearanceOrder !== 0) {
        return appearanceOrder;
    }

    return a.ruleIndex - b.ruleIndex;
}

/* =========================================================
   13. RUNTIME CONTEXT
   ========================================================= */

/**
 * Runtime arrays are required intentionally.
 *
 * The scheduler must never silently reload
 * factory presets if the user has deleted
 * a seed appearance or a collection.
 *
 * Initial presets are used only through
 * the explicit initial-preview helper.
 */

function createResolutionContext({
    scope = APPEARANCE_SCOPES.SYSTEM,
    date = Date.now(),
    timeZone = null,
    appearances,
    collections,
    settings = {}
} = {}) {
    assertScope(scope);

    const appearanceIndex =
        createIndex(
            appearances,
            "appearance"
        );

    const collectionIndex =
        createIndex(
            collections,
            "collection"
        );

    const normalizedSettings =
        normalizeScopeScheduleSettings(
            scope,
            settings
        );

    const calendarDate =
        normalizeCalendarDate(
            date,
            {
                timeZone
            }
        );

    return {
        scope,
        date: calendarDate,

        timeZone:
            timeZone ||
            getDeviceTimeZone(),

        appearances,
        collections,

        appearanceIndex,
        collectionIndex,

        settings: normalizedSettings
    };
}

function getContextAvailability(
    context,
    appearance,
    purpose = "general"
) {
    const collection = appearance
        ? context.collectionIndex.get(
            appearance.collectionId
        )
        : null;

    return evaluateAvailability(
        appearance,
        collection,
        context.scope,
        context.settings,
        {
            purpose
        }
    );
}

/* =========================================================
   14. AUTOMATIC CANDIDATE COLLECTION
   ========================================================= */

function collectCandidates(context) {
    const candidates = [];
    const excluded = [];
    const invalidRules = [];

    for (const appearance of context.appearances) {
        const availability =
            getContextAvailability(
                context,
                appearance,
                "automatic"
            );

        if (!availability.available) {
            excluded.push({
                appearanceId: appearance.id,
                reason: availability.reason
            });

            continue;
        }

        const rules =
            appearance.activation?.rules;

        if (!Array.isArray(rules)) {
            invalidRules.push({
                appearanceId: appearance.id,
                ruleIndex: null,
                error: "Schedule rules must be an array."
            });

            continue;
        }

        const collectionId =
            appearance.collectionId;

        const defaultPriority =
            getCollectionDefaultPriority(
                collectionId
            );

        for (
            let ruleIndex = 0;
            ruleIndex < rules.length;
            ruleIndex += 1
        ) {
            try {
                const match =
                    evaluateScheduleRule(
                        rules[ruleIndex],
                        context.date,
                        {
                            defaultPriority
                        }
                    );

                if (!match.matched) {
                    continue;
                }

                candidates.push({
                    appearanceId:
                        appearance.id,

                    collectionId,

                    tier:
                        getCollectionTier(
                            collectionId
                        ),

                    ruleIndex,

                    rule: match.rule,

                    priority: match.priority,

                    startDate: match.startDate,
                    endDate: match.endDate,

                    durationDays:
                        match.durationDays
                });
            } catch (error) {
                invalidRules.push({
                    appearanceId:
                        appearance.id,

                    ruleIndex,

                    error: error.message
                });
            }
        }
    }

    candidates.sort(
        compareScheduleCandidates
    );

    return {
        candidates,
        excluded,
        invalidRules
    };
}

export function getAutomaticScheduleCandidates(
    options
) {
    const context =
        createResolutionContext(options);

    return {
        scope: context.scope,
        date: context.date.iso,

        ...collectCandidates(context)
    };
}

/* =========================================================
   15. BASE APPEARANCE RESOLUTION
   ========================================================= */

function isBasicAppearance(appearance) {
    return (
        appearance?.collectionId ===
        APPEARANCE_COLLECTION_IDS.BASIC
    );
}

function compareBasicAppearances(a, b) {
    const aOrder =
        Number.isFinite(a.order)
            ? a.order
            : 0;

    const bOrder =
        Number.isFinite(b.order)
            ? b.order
            : 0;

    return (
        aOrder - bOrder ||
        compareText(a.id, b.id)
    );
}

function resolveBaseAppearance(context) {
    const requestedId =
        context.settings.baseAppearanceId;

    if (requestedId) {
        const requested =
            context.appearanceIndex.get(
                requestedId
            );

        const availability =
            getContextAvailability(
                context,
                requested
            );

        if (availability.available) {
            return {
                appearance: requested,
                reason: "configured-base"
            };
        }
    }

    // Desktop profiles use their existing theme
    // when no explicit base decoration is enabled.

    if (
        context.scope !==
        APPEARANCE_SCOPES.SYSTEM
    ) {
        return {
            appearance: null,
            reason: "existing-profile-theme"
        };
    }

    const defaultAppearance =
        context.appearanceIndex.get(
            DEFAULT_APPEARANCE_ID
        );

    const defaultAvailability =
        getContextAvailability(
            context,
            defaultAppearance
        );

    if (defaultAvailability.available) {
        return {
            appearance: defaultAppearance,
            reason: "default-base"
        };
    }

    const availableBasics =
        context.appearances
            .filter(isBasicAppearance)
            .filter(
                appearance =>
                    getContextAvailability(
                        context,
                        appearance
                    ).available
            )
            .sort(compareBasicAppearances);

    if (availableBasics.length) {
        return {
            appearance: availableBasics[0],
            reason: "alternative-base"
        };
    }

    /*
     * Do not reactivate a disabled appearance.
     *
     * The system screen consumer must render
     * its neutral safety styles if no appearance
     * is available.
     */

    return {
        appearance: null,
        reason: "no-available-base"
    };
}

/* =========================================================
   16. RESOLUTION RESULT
   ========================================================= */

function createResolutionResult(
    context,
    {
        appearance = null,
        source,
        reason,

        matchedRule = null,

        manualRejection = null,

        candidates = [],
        excluded = [],
        invalidRules = []
    }
) {
    const resolved =
        appearance
            ? clone(appearance)
            : null;

    return {
        schemaVersion:
            SCHEDULE_SCHEMA_VERSION,

        engineVersion:
            SCHEDULE_ENGINE_VERSION,

        scope: context.scope,

        calendarDate: context.date.iso,
        timeZone: context.timeZone,

        enabled: context.settings.enabled,

        configuredMode:
            context.settings.mode,

        effectiveMode:
            source ===
                APPEARANCE_RESOLUTION_SOURCES.MANUAL
                ? APPEARANCE_MODES.MANUAL
                : APPEARANCE_MODES.AUTO,

        appearanceId:
            resolved?.id || null,

        collectionId:
            resolved?.collectionId || null,

        appearance: resolved,

        source,
        reason,

        requestedManualAppearanceId:
            context.settings.manualAppearanceId,

        manualRejection,

        matchedRule:
            matchedRule
                ? clone(matchedRule)
                : null,

        diagnostics: {
            matchingCandidates:
                clone(candidates),

            excludedAppearances:
                clone(excluded),

            invalidRules:
                clone(invalidRules),

            calendarDateUsed: true,

            workingDayDateUsed: false,

            settingsMutated: false
        }
    };
}

/* =========================================================
   17. PRIMARY APPEARANCE RESOLVER
   ========================================================= */

export function resolveAppearance(options) {
    const context =
        createResolutionContext(options);

    if (!context.settings.enabled) {
        return createResolutionResult(
            context,
            {
                source:
                    APPEARANCE_RESOLUTION_SOURCES
                        .DISABLED,

                reason:
                    "scope-appearance-disabled"
            }
        );
    }

    let manualRejection = null;

    /* -----------------------------------------------------
       17.1 MANUAL APPEARANCE
       ----------------------------------------------------- */

    if (
        context.settings.mode ===
        APPEARANCE_MODES.MANUAL
    ) {
        const requested =
            context.appearanceIndex.get(
                context.settings.manualAppearanceId
            );

        const availability =
            getContextAvailability(
                context,
                requested,
                "manual"
            );

        if (availability.available) {
            return createResolutionResult(
                context,
                {
                    appearance: requested,

                    source:
                        APPEARANCE_RESOLUTION_SOURCES
                            .MANUAL,

                    reason:
                        "manual-selection"
                }
            );
        }

        /*
         * A deleted or disabled manual selection
         * must not leave the interface unusable.
         *
         * Resolve a valid automatic fallback.
         * Do not silently overwrite saved settings.
         */

        manualRejection = {
            appearanceId:
                context.settings.manualAppearanceId,

            reason: availability.reason
        };
    }

    /* -----------------------------------------------------
       17.2 AUTOMATIC CALENDAR APPEARANCE
       ----------------------------------------------------- */

    const {
        candidates,
        excluded,
        invalidRules
    } = collectCandidates(context);

    const winner =
        candidates[0] || null;

    if (winner) {
        const appearance =
            context.appearanceIndex.get(
                winner.appearanceId
            );

        return createResolutionResult(
            context,
            {
                appearance,

                source:
                    getResolutionSource(
                        winner.collectionId
                    ),

                reason:
                    "calendar-rule-matched",

                matchedRule: winner,

                manualRejection,

                candidates,
                excluded,
                invalidRules
            }
        );
    }

    /* -----------------------------------------------------
       17.3 BASE FALLBACK
       ----------------------------------------------------- */

    const base =
        resolveBaseAppearance(context);

    const source = base.appearance
        ? APPEARANCE_RESOLUTION_SOURCES.BASIC
        : context.scope ===
            APPEARANCE_SCOPES.SYSTEM
                ? APPEARANCE_RESOLUTION_SOURCES.NONE
                : APPEARANCE_RESOLUTION_SOURCES
                    .PROFILE_BASE;

    return createResolutionResult(
        context,
        {
            appearance:
                base.appearance,

            source,

            reason:
                base.reason,

            manualRejection,

            candidates,
            excluded,
            invalidRules
        }
    );
}

/* =========================================================
   18. MULTI-SCOPE RESOLUTION
   ========================================================= */

/**
 * Resolve all scopes from a single instant.
 *
 * Individual profile time zones may be supplied
 * explicitly if needed by the time architecture.
 *
 * Without explicit overrides, all scopes use
 * the same calendar date/time zone.
 */

export function resolveAllAppearances({
    appearances,
    collections,

    settingsByScope = {},

    date = Date.now(),
    timeZone = null,

    datesByScope = {},
    timeZonesByScope = {}
} = {}) {
    const result = {};

    for (const scope of ALL_SCOPES) {
        result[scope] = resolveAppearance({
            scope,

            appearances,
            collections,

            settings:
                settingsByScope[scope] || {},

            date:
                datesByScope[scope] ?? date,

            timeZone:
                timeZonesByScope[scope] ??
                timeZone
        });
    }

    return result;
}

/* =========================================================
   19. MANUAL ACTIVATION CONTRACT
   ========================================================= */

/**
 * These functions return proposed settings.
 *
 * They do not persist changes.
 *
 * The appearance controller must validate
 * and save returned settings atomically.
 */

export function createManualAppearanceSettings({
    appearanceId,
    scope = APPEARANCE_SCOPES.SYSTEM,

    appearances,
    collections,

    settings = {}
} = {}) {
    const context =
        createResolutionContext({
            scope,
            appearances,
            collections,
            settings
        });

    const appearance =
        context.appearanceIndex.get(
            appearanceId
        );

    const availability =
        getContextAvailability(
            context,
            appearance,
            "manual"
        );

    if (!availability.available) {
        return {
            accepted: false,

            appearanceId,

            reason:
                availability.reason,

            settings: null
        };
    }

    return {
        accepted: true,

        appearanceId,

        reason:
            "manual-selection-accepted",

        settings: {
            ...clone(settings),

            scope,

            mode:
                APPEARANCE_MODES.MANUAL,

            manualAppearanceId:
                appearanceId
        }
    };
}

export function createAutomaticAppearanceSettings(
    scope,
    settings = {}
) {
    assertScope(scope);

    return {
        ...clone(settings),

        scope,

        mode: APPEARANCE_MODES.AUTO,

        manualAppearanceId: null
    };
}

/* =========================================================
   20. NON-PERSISTENT PREVIEWS
   ========================================================= */

export function previewAppearance({
    appearanceId,

    scope = APPEARANCE_SCOPES.SYSTEM,

    appearances,
    collections,

    settings = {},

    date = Date.now(),
    timeZone = null
} = {}) {
    const context =
        createResolutionContext({
            scope,
            appearances,
            collections,
            settings,
            date,
            timeZone
        });

    const appearance =
        context.appearanceIndex.get(
            appearanceId
        );

    if (!appearance) {
        return {
            available: false,

            preview: true,
            persisted: false,

            appearanceId,

            appearance: null,

            reason:
                AVAILABILITY_REASONS
                    .APPEARANCE_MISSING
        };
    }

    const availability =
        getContextAvailability(
            context,
            appearance,
            "manual"
        );

    /*
     * An existing disabled appearance may
     * still be inspected in the settings gallery.
     *
     * It cannot be activated until enabled.
     */

    return {
        available: true,

        preview: true,
        persisted: false,

        canActivate:
            availability.available,

        activationReason:
            availability.reason,

        scope,

        appearanceId,

        collectionId:
            appearance.collectionId,

        appearance:
            clone(appearance)
    };
}

/* =========================================================
   21. INITIAL REGISTRY PREVIEW
   ========================================================= */

/**
 * This helper is only for initial previews,
 * factory defaults and diagnostics.
 *
 * Do not use it to resolve persisted
 * user appearance settings.
 */

export function resolveInitialAppearance({
    scope = APPEARANCE_SCOPES.SYSTEM,
    date = Date.now(),
    timeZone = null,
    settings = {}
} = {}) {
    return resolveAppearance({
        scope,
        date,
        timeZone,

        appearances:
            getAppearancePresets(),

        collections:
            getAppearanceCollections(),

        settings
    });
}

/* =========================================================
   22. CALENDAR SIMULATION
   ========================================================= */

export function simulateAppearanceCalendar({
    scope = APPEARANCE_SCOPES.SYSTEM,

    appearances,
    collections,

    settings = {},

    startDate,
    endDate,

    maxDays = 3660
} = {}) {
    const start =
        parseCalendarDate(startDate);

    const end =
        parseCalendarDate(endDate);

    const length =
        getCalendarRangeLength(
            start,
            end
        );

    const limit =
        Number.isInteger(maxDays)
            ? Math.min(
                3660,
                Math.max(1, maxDays)
            )
            : 3660;

    if (length > limit) {
        throw new RangeError(
            `Calendar simulation exceeds ${limit} days.`
        );
    }

    const days = [];
    const transitions = [];

    let previousKey = null;

    for (
        let offset = 0;
        offset < length;
        offset += 1
    ) {
        const date =
            addCalendarDays(
                start,
                offset
            );

        const resolution =
            resolveAppearance({
                scope,
                date,

                appearances,
                collections,

                settings
            });

        const entry = {
            date: date.iso,

            appearanceId:
                resolution.appearanceId,

            collectionId:
                resolution.collectionId,

            source:
                resolution.source,

            reason:
                resolution.reason
        };

        days.push(entry);

        const key =
            `${entry.appearanceId}|${entry.source}`;

        if (
            previousKey !== null &&
            key !== previousKey
        ) {
            transitions.push({
                date: date.iso,

                previousAppearanceId:
                    days[days.length - 2]
                        .appearanceId,

                appearanceId:
                    entry.appearanceId,

                source:
                    entry.source
            });
        }

        previousKey = key;
    }

    return {
        scope,

        startDate: start.iso,
        endDate: end.iso,

        totalDays: length,

        totalTransitions:
            transitions.length,

        days,
        transitions,

        simulated: true,

        settingsMutated: false,
        systemClockModified: false
    };
}

/* =========================================================
   23. NEXT CALENDAR CHANGE
   ========================================================= */

/**
 * A pure look-ahead helper.
 *
 * This calculates the next date on which
 * the selected appearance changes.
 *
 * It does not schedule a timer.
 */

export function findNextAppearanceChange({
    scope = APPEARANCE_SCOPES.SYSTEM,

    appearances,
    collections,

    settings = {},

    date = Date.now(),
    timeZone = null,

    maxDays = 366
} = {}) {
    const initialDate =
        normalizeCalendarDate(
            date,
            {
                timeZone
            }
        );

    const current =
        resolveAppearance({
            scope,

            appearances,
            collections,

            settings,

            date: initialDate
        });

    if (
        !current.enabled ||
        current.effectiveMode ===
            APPEARANCE_MODES.MANUAL
    ) {
        return {
            found: false,

            currentAppearanceId:
                current.appearanceId,

            nextDate: null,

            nextAppearanceId: null,

            reason:
                !current.enabled
                    ? "scope-disabled"
                    : "manual-mode"
        };
    }

    const limit =
        Number.isInteger(maxDays)
            ? Math.min(
                3660,
                Math.max(1, maxDays)
            )
            : 366;

    for (
        let offset = 1;
        offset <= limit;
        offset += 1
    ) {
        const candidateDate =
            addCalendarDays(
                initialDate,
                offset
            );

        const next =
            resolveAppearance({
                scope,

                appearances,
                collections,

                settings,

                date: candidateDate
            });

        if (
            next.appearanceId !==
            current.appearanceId
        ) {
            return {
                found: true,

                currentAppearanceId:
                    current.appearanceId,

                nextDate:
                    candidateDate.iso,

                nextAppearanceId:
                    next.appearanceId,

                daysUntilChange:
                    offset,

                reason:
                    "calendar-transition"
            };
        }
    }

    return {
        found: false,

        currentAppearanceId:
            current.appearanceId,

        nextDate: null,
        nextAppearanceId: null,

        searchedDays: limit,

        reason:
            "no-change-in-search-range"
    };
}

/* =========================================================
   24. SCHEDULE ENGINE SELF-CHECK
   ========================================================= */

export function validateScheduleEngine() {
    const tests = [];

    function check(name, callback) {
        try {
            const passed =
                callback() === true;

            tests.push({
                name,

                status:
                    passed
                        ? "PASS"
                        : "FAIL",

                error:
                    passed
                        ? null
                        : "Unexpected result."
            });
        } catch (error) {
            tests.push({
                name,
                status: "FAIL",
                error: error.message
            });
        }
    }

    const initial = (
        date,
        scope = "system",
        settings = {}
    ) => resolveInitialAppearance({
        date,
        scope,
        settings
    });

    // CALENDAR

    check(
        "Leap year 2028",
        () => isLeapYear(2028)
    );

    check(
        "Non-leap year 2027",
        () => !isLeapYear(2027)
    );

    check(
        "Century leap year 2000",
        () => isLeapYear(2000)
    );

    check(
        "Century non-leap year 2100",
        () => !isLeapYear(2100)
    );

    check(
        "Leap February endpoint",
        () =>
            resolveAnnualDateToken(
                "02-last",
                2028
            ).iso === "2028-02-29"
    );

    check(
        "Normal February endpoint",
        () =>
            resolveAnnualDateToken(
                "02-last",
                2027
            ).iso === "2027-02-28"
    );

    check(
        "Invalid date rejected",
        () =>
            !isValidCalendarDate(
                2027,
                2,
                29
            )
    );

    check(
        "Calendar year transition",
        () =>
            addCalendarDays(
                "2026-12-31",
                1
            ).iso === "2027-01-01"
    );

    check(
        "Literal date does not shift",
        () =>
            normalizeCalendarDate(
                "2027-03-09",
                {
                    timeZone:
                        "Pacific/Honolulu"
                }
            ).iso === "2027-03-09"
    );

    check(
        "Timestamp respects time zone",
        () =>
            normalizeCalendarDate(
                "2027-03-08T23:30:00Z",
                {
                    timeZone:
                        "Europe/Zurich"
                }
            ).iso === "2027-03-09"
    );

    // SEASONS

    check(
        "Spring starts March 1",
        () =>
            initial("2027-03-01")
                .appearanceId === "spring"
    );

    check(
        "Summer starts June 1",
        () =>
            initial("2027-06-01")
                .appearanceId === "summer"
    );

    check(
        "Autumn starts September 1",
        () =>
            initial("2027-09-01")
                .appearanceId === "autumn"
    );

    check(
        "Winter starts December 1",
        () =>
            initial("2027-12-01")
                .appearanceId === "winter"
    );

    check(
        "Winter includes leap day",
        () =>
            initial("2028-02-29")
                .appearanceId === "winter"
    );

    // HOLIDAYS

    check(
        "Valentine overrides winter",
        () =>
            initial("2027-02-14")
                .appearanceId === "valentine"
    );

    check(
        "Birthday overrides autumn",
        () =>
            initial("2027-11-06")
                .appearanceId === "birthday"
    );

    check(
        "Halloween range begins",
        () =>
            initial("2027-10-25")
                .appearanceId === "halloween"
    );

    check(
        "Halloween range ends inclusively",
        () =>
            initial("2027-10-31")
                .appearanceId === "halloween"
    );

    check(
        "Autumn restores after Halloween",
        () =>
            initial("2027-11-01")
                .appearanceId === "autumn"
    );

    check(
        "Christmas begins",
        () =>
            initial("2027-12-20")
                .appearanceId === "christmas"
    );

    check(
        "New Year begins",
        () =>
            initial("2027-12-27")
                .appearanceId === "new-year"
    );

    check(
        "New Year crosses calendar year",
        () =>
            initial("2028-01-01")
                .appearanceId === "new-year"
    );

    check(
        "New Year includes January 7",
        () =>
            initial("2028-01-07")
                .appearanceId === "new-year"
    );

    check(
        "Winter restores after New Year",
        () =>
            initial("2028-01-08")
                .appearanceId === "winter"
    );

    // HOGWARTS

    check(
        "Hogwarts Day",
        () =>
            initial("2027-03-09")
                .appearanceId === "hogwarts-day"
    );

    check(
        "Slytherin Day",
        () =>
            initial("2027-04-07")
                .appearanceId === "slytherin-day"
    );

    check(
        "Hufflepuff Day",
        () =>
            initial("2027-05-31")
                .appearanceId === "hufflepuff-day"
    );

    check(
        "Gryffindor Day",
        () =>
            initial("2027-10-10")
                .appearanceId === "gryffindor-day"
    );

    check(
        "Ravenclaw Day",
        () =>
            initial("2027-11-30")
                .appearanceId === "ravenclaw-day"
    );

    check(
        "Hogwarts enabled for Ananel",
        () =>
            initial(
                "2027-04-07",
                "ananel"
            ).appearanceId === "slytherin-day"
    );

    check(
        "Hogwarts disabled for Milena",
        () =>
            initial(
                "2027-04-07",
                "milena"
            ).appearanceId === "spring"
    );

    check(
        "Hogwarts can be enabled for Milena",
        () =>
            initial(
                "2027-04-07",
                "milena",
                {
                    collectionAvailability: {
                        hogwarts: true
                    }
                }
            ).appearanceId === "slytherin-day"
    );

    // MANUAL MODE

    check(
        "New Year manual activation in July",
        () =>
            initial(
                "2027-07-15",
                "system",
                {
                    mode: "manual",
                    manualAppearanceId:
                        "new-year"
                }
            ).appearanceId === "new-year"
    );

    check(
        "Manual selection overrides holiday",
        () =>
            initial(
                "2027-12-25",
                "system",
                {
                    mode: "manual",
                    manualAppearanceId:
                        "coffee"
                }
            ).appearanceId === "coffee"
    );

    check(
        "Disabled manual appearance falls back",
        () => {
            const result = initial(
                "2027-07-15",
                "system",
                {
                    mode: "manual",

                    manualAppearanceId:
                        "new-year",

                    appearanceAvailability: {
                        "new-year": false
                    }
                }
            );

            return (
                result.appearanceId === "summer" &&
                result.manualRejection !== null
            );
        }
    );

    check(
        "Manual selection of disabled collection rejected",
        () => {
            const result = initial(
                "2027-07-15",
                "milena",
                {
                    mode: "manual",
                    manualAppearanceId:
                        "slytherin-day"
                }
            );

            return (
                result.appearanceId === "summer" &&
                result.manualRejection?.reason ===
                    AVAILABILITY_REASONS
                        .COLLECTION_SCOPE_DISABLED
            );
        }
    );

    // AVAILABILITY AND FALLBACKS

    check(
        "Disabled holiday falls back to season",
        () =>
            initial(
                "2027-12-25",
                "system",
                {
                    collectionAvailability: {
                        holiday: false
                    }
                }
            ).appearanceId === "winter"
    );

    check(
        "Disabled seasonal collection restores base",
        () =>
            initial(
                "2027-07-15",
                "system",
                {
                    collectionAvailability: {
                        seasonal: false
                    }
                }
            ).appearanceId === "coffee"
    );

    check(
        "Desktop retains profile base theme",
        () => {
            const result = initial(
                "2027-07-15",
                "ananel",
                {
                    collectionAvailability: {
                        seasonal: false
                    }
                }
            );

            return (
                result.appearanceId === null &&
                result.source === "profile-base"
            );
        }
    );

    check(
        "Disabled scope returns no appearance",
        () => {
            const result = initial(
                "2027-12-25",
                "system",
                {
                    enabled: false
                }
            );

            return (
                result.appearanceId === null &&
                result.source === "disabled"
            );
        }
    );

    check(
        "All collections disabled safely",
        () => {
            const result = initial(
                "2027-07-15",
                "system",
                {
                    collectionAvailability: {
                        basic: false,
                        seasonal: false,
                        holiday: false,
                        hogwarts: false,
                        custom: false
                    }
                }
            );

            return (
                result.appearanceId === null &&
                result.reason === "no-available-base"
            );
        }
    );

    // CUSTOM RULES

    check(
        "One-time date matches once",
        () =>
            evaluateScheduleRule(
                {
                    type: "one-time-date",
                    date: "2027-08-15"
                },
                "2027-08-15"
            ).matched === true
    );

    check(
        "One-time date does not recur",
        () =>
            evaluateScheduleRule(
                {
                    type: "one-time-date",
                    date: "2027-08-15"
                },
                "2028-08-15"
            ).matched === false
    );

    check(
        "Annual February 29 skips normal years",
        () =>
            evaluateScheduleRule(
                {
                    type: "annual-date",
                    date: "02-29"
                },
                "2027-02-28"
            ).matched === false
    );

    check(
        "Annual February 29 matches leap years",
        () =>
            evaluateScheduleRule(
                {
                    type: "annual-date",
                    date: "02-29"
                },
                "2028-02-29"
            ).matched === true
    );

    check(
        "Disabled rule does not match",
        () =>
            evaluateScheduleRule(
                {
                    type: "annual-date",
                    date: "12-25",
                    enabled: false
                },
                "2027-12-25"
            ).matched === false
    );

    check(
        "Invalid annual rule rejected",
        () =>
            validateScheduleRule({
                type: "annual-date",
                date: "04-31"
            }).valid === false
    );

    check(
        "Reversed one-time range rejected",
        () =>
            validateScheduleRule({
                type: "one-time-range",
                start: "2027-08-20",
                end: "2027-08-10"
            }).valid === false
    );

    // USER OVERRIDES

    check(
        "Modified holiday date overrides factory date",
        () => {
            const appearances =
                getAppearancePresets();

            const christmas =
                appearances.find(
                    item =>
                        item.id === "christmas"
                );

            christmas.activation.rules = [
                {
                    type: "annual-range",
                    start: "12-15",
                    end: "12-26",
                    enabled: true,
                    priority: 200
                }
            ];

            return resolveAppearance({
                scope: "system",

                date: "2027-12-15",

                appearances,

                collections:
                    getAppearanceCollections()
            }).appearanceId === "christmas";
        }
    );

    check(
        "Deleted seed is not recreated",
        () => {
            const appearances =
                getAppearancePresets()
                    .filter(
                        item =>
                            item.id !==
                            "slytherin-day"
                    );

            return resolveAppearance({
                scope: "system",

                date: "2027-04-07",

                appearances,

                collections:
                    getAppearanceCollections()
            }).appearanceId === "spring";
        }
    );

    check(
        "Single date wins against equal-priority range",
        () => {
            const appearances =
                getAppearancePresets();

            const halloween =
                appearances.find(
                    item =>
                        item.id === "halloween"
                );

            halloween.activation.rules[0]
                .start = "10-01";

            return resolveAppearance({
                scope: "system",

                date: "2027-10-10",

                appearances,

                collections:
                    getAppearanceCollections()
            }).appearanceId === "gryffindor-day";
        }
    );

    check(
        "Resolver does not mutate input settings",
        () => {
            const settings = {
                mode: "manual",

                manualAppearanceId:
                    "new-year",

                appearanceAvailability: {
                    "new-year": false
                }
            };

            const before =
                JSON.stringify(settings);

            initial(
                "2027-07-15",
                "system",
                settings
            );

            return (
                JSON.stringify(settings) ===
                before
            );
        }
    );

    // PREVIEWS AND SIMULATION

    check(
        "Disabled appearance can be inspected",
        () => {
            const result = previewAppearance({
                scope: "milena",

                appearanceId:
                    "slytherin-day",

                appearances:
                    getAppearancePresets(),

                collections:
                    getAppearanceCollections()
            });

            return (
                result.available === true &&
                result.canActivate === false &&
                result.persisted === false
            );
        }
    );

    check(
        "Calendar simulation detects year transition",
        () => {
            const result =
                simulateAppearanceCalendar({
                    scope: "system",

                    startDate: "2027-12-26",
                    endDate: "2028-01-08",

                    appearances:
                        getAppearancePresets(),

                    collections:
                        getAppearanceCollections()
                });

            return (
                result.totalTransitions === 2 &&
                result.transitions[0].appearanceId ===
                    "new-year" &&
                result.transitions[1].appearanceId ===
                    "winter"
            );
        }
    );

    check(
        "Next appearance change detected",
        () => {
            const result =
                findNextAppearanceChange({
                    scope: "system",

                    date: "2027-12-19",

                    appearances:
                        getAppearancePresets(),

                    collections:
                        getAppearanceCollections()
                });

            return (
                result.found === true &&
                result.nextDate === "2027-12-20" &&
                result.nextAppearanceId === "christmas"
            );
        }
    );

    check(
        "Three scopes resolve independently",
        () => {
            const result =
                resolveAllAppearances({
                    date: "2027-04-07",

                    appearances:
                        getAppearancePresets(),

                    collections:
                        getAppearanceCollections()
                });

            return (
                result.system.appearanceId ===
                    "slytherin-day" &&
                result.ananel.appearanceId ===
                    "slytherin-day" &&
                result.milena.appearanceId ===
                    "spring"
            );
        }
    );

    const passed = tests.filter(
        test => test.status === "PASS"
    ).length;

    const failed = tests.filter(
        test => test.status === "FAIL"
    ).length;

    return {
        valid: failed === 0,

        schemaVersion:
            SCHEDULE_SCHEMA_VERSION,

        engineVersion:
            SCHEDULE_ENGINE_VERSION,

        total: tests.length,
        passed,
        failed,

        tests
    };
}

/* =========================================================
   25. ENGINE DIAGNOSTICS
   ========================================================= */

export function getScheduleEngineInfo() {
    return {
        schemaVersion:
            SCHEDULE_SCHEMA_VERSION,

        engineVersion:
            SCHEDULE_ENGINE_VERSION,

        scopes: [...ALL_SCOPES],

        supportedRuleTypes:
            Object.values(SCHEDULE_RULE_TYPES),

        supportedFeatures: {
            annualDates: true,
            annualRanges: true,

            oneTimeDates: true,
            oneTimeRanges: true,

            crossYearRanges: true,
            leapYears: true,
            lastDayOfMonth: true,

            manualActivation: true,
            manualPriority: true,

            collectionAvailability: true,
            appearanceAvailability: true,

            independentScopes: true,

            userRuleOverrides: true,

            deterministicConflictResolution:
                true,

            calendarSimulation: true,
            nextAppearanceChange: true,

            nonPersistentPreview: true
        },

        priorityOrder: [
            "manual",
            "holiday-or-custom-event",
            "seasonal",
            "basic-or-profile-base"
        ],

        conflictOrder: [
            "collection-tier",
            "rule-priority",
            "single-date-specificity",
            "shortest-duration",
            "most-recent-start",
            "stable-appearance-id",
            "rule-index"
        ],

        workingDayDateUsed: false,

        currentDeviceTimeZone:
            getDeviceTimeZone(),

        storageRequired: false,
        domRequired: false,

        externalDependencies: false,
        externalRequests: false,

        timersManagedInternally: false,

        selfCheck:
            validateScheduleEngine()
    };
}

/* =========================================================
   26. PUBLIC API
   ========================================================= */

const appearanceSchedule = Object.freeze({
    schemaVersion:
        SCHEDULE_SCHEMA_VERSION,

    engineVersion:
        SCHEDULE_ENGINE_VERSION,

    ruleTypes:
        SCHEDULE_RULE_TYPES,

    resolutionSources:
        APPEARANCE_RESOLUTION_SOURCES,

    availabilityReasons:
        AVAILABILITY_REASONS,

    isLeapYear,
    getDaysInMonth,
    isValidCalendarDate,

    parseCalendarDate,
    normalizeCalendarDate,
    getCalendarDate,
    getDeviceTimeZone,

    compareCalendarDates,
    addCalendarDays,
    getCalendarRangeLength,
    isDateWithinRange,

    parseAnnualDateToken,
    resolveAnnualDateToken,

    normalizeScheduleRule,
    validateScheduleRule,
    evaluateScheduleRule,

    normalizeScopeScheduleSettings,

    getAppearanceAvailability,

    compareScheduleCandidates,
    getAutomaticScheduleCandidates,

    resolveAppearance,
    resolveAllAppearances,

    createManualAppearanceSettings,
    createAutomaticAppearanceSettings,

    previewAppearance,

    resolveInitialAppearance,

    simulateAppearanceCalendar,
    findNextAppearanceChange,

    validateScheduleEngine,
    getScheduleEngineInfo
});

export default appearanceSchedule;
