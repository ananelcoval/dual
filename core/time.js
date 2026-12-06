
// ==================================================
// DUAL. — Time and Timezone Management
// Foundation 01.6 — Clock Lifecycle
// ==================================================

import {
  getActiveProfileId,
  isValidProfile
} from "./profiles.js";

import { storage } from "./storage.js";
import { CONFIG } from "./config.js";
import {
  emit,
  on,
  EVENTS
} from "./events.js";

// --------------------------------------------------
// Configuration
// --------------------------------------------------

const STORAGE_KEY = "appearance/time";

const SCHEMA_VERSION = 1;

const MINUTE_MS = 60000;
const HOUR_MS = 3600000;
const DAY_MS = 86400000;

const MAX_CONVERSION_CACHE = 5000;
const MAX_FORMATTER_CACHE = 256;
const MAX_TIMEZONE_CACHE = 1024;

const PROFILE_IDS = Object.freeze([
  "ananel",
  "milena"
]);

export const TIME_CONFIG = Object.freeze({

  locale: "ru-RU",

  fallbackTimeZone: "UTC",

  defaultTimeFormat: "24h",

  refreshInterval: 15000,

  minimumRefreshDelay: 25,

  clockDiscontinuityThreshold: 60000,

  clockDriftThreshold: 5000,
  ...CONFIG.time.clock,
  weekStartsOn: 1

});

export const TIME_MODE = Object.freeze({

  AUTO: "auto",

  MANUAL: "manual"

});

export const EVENT_TIME_MODE = Object.freeze({

  LOCAL: "local",

  FIXED: "fixed"

});

// --------------------------------------------------
// Time events
// --------------------------------------------------

export const TIME_EVENTS = Object.freeze({

  // Existing public events

  SETTINGS_CHANGED:
    "dual:time-settings-changed",

  TIMEZONE_CHANGED:
    "dual:timezone-changed",

  DATE_CHANGED:
    "dual:date-changed",

  MINUTE_CHANGED:
    "dual:minute-changed",

  CLOCK_REFRESHED:
    "dual:clock-refreshed",

  // Additional lifecycle events

  PROFILE_CLOCK_CHANGED:
    "dual:profile-clock-changed",

  DEVICE_TIMEZONE_CHANGED:
    "dual:device-timezone-changed",

  CLOCK_DISCONTINUITY:
    "dual:clock-discontinuity",

  CLOCK_RESUMED:
    "dual:clock-resumed",

  MONITORING_STARTED:
    "dual:time-monitoring-started",

  MONITORING_STOPPED:
    "dual:time-monitoring-stopped"

});

// --------------------------------------------------
// Timezone labels
// --------------------------------------------------

export const COMMON_TIME_ZONES = Object.freeze([

  {
    id: "Europe/Moscow",
    label: "Москва",
    shortLabel: "МСК"
  },

  {
    id: "Europe/Zurich",
    label: "Женева / Цюрих",
    shortLabel: "Швейцария"
  },

  {
    id: "Europe/Paris",
    label: "Париж",
    shortLabel: "Париж"
  },

  {
    id: "Europe/London",
    label: "Лондон",
    shortLabel: "Лондон"
  },

  {
    id: "Europe/Berlin",
    label: "Берлин",
    shortLabel: "Берлин"
  },

  {
    id: "Europe/Rome",
    label: "Рим",
    shortLabel: "Рим"
  },

  {
    id: "Europe/Madrid",
    label: "Мадрид",
    shortLabel: "Мадрид"
  },

  {
    id: "Europe/Istanbul",
    label: "Стамбул",
    shortLabel: "Стамбул"
  },

  {
    id: "Europe/Minsk",
    label: "Минск",
    shortLabel: "Минск"
  },

  {
    id: "Europe/Kyiv",
    label: "Киев",
    shortLabel: "Киев"
  },

  {
    id: "Europe/Kaliningrad",
    label: "Калининград",
    shortLabel: "Калининград"
  },

  {
    id: "Asia/Yekaterinburg",
    label: "Екатеринбург",
    shortLabel: "Екатеринбург"
  },

  {
    id: "Asia/Novosibirsk",
    label: "Новосибирск",
    shortLabel: "Новосибирск"
  },

  {
    id: "Asia/Almaty",
    label: "Алматы",
    shortLabel: "Алматы"
  },

  {
    id: "Asia/Dubai",
    label: "Дубай",
    shortLabel: "Дубай"
  },

  {
    id: "Asia/Tbilisi",
    label: "Тбилиси",
    shortLabel: "Тбилиси"
  },

  {
    id: "Asia/Bangkok",
    label: "Бангкок",
    shortLabel: "Бангкок"
  },

  {
    id: "Asia/Singapore",
    label: "Сингапур",
    shortLabel: "Сингапур"
  },

  {
    id: "Asia/Tokyo",
    label: "Токио",
    shortLabel: "Токио"
  },

  {
    id: "Asia/Seoul",
    label: "Сеул",
    shortLabel: "Сеул"
  },

  {
    id: "America/New_York",
    label: "Нью-Йорк",
    shortLabel: "Нью-Йорк"
  },

  {
    id: "America/Los_Angeles",
    label: "Лос-Анджелес",
    shortLabel: "Лос-Анджелес"
  },

  {
    id: "Australia/Sydney",
    label: "Сидней",
    shortLabel: "Сидней"
  },

  {
    id: "UTC",
    label: "Всемирное время",
    shortLabel: "UTC"
  }

].map(item => Object.freeze(item)));

// --------------------------------------------------
// State
// --------------------------------------------------

const settings = new Map();

const queues = new Map();

const formatterCache = new Map();

const timezoneCache = new Map();

const conversionCache = new Map();

const profileClocks = new Map();

let timezoneLibraryCache = null;

let commonTimezoneCache = null;

let initialized = false;

let initializationPromise = null;

// Monitoring lifecycle

let monitoringTimer = null;

let monitoringActive = false;

let monitoringGeneration = 0;

let previousClock = null;

let previousObservation = null;

let previousDeviceTimeZone = null;

let lastRefreshReason = null;

let lastRefreshTimestamp = null;

let lastResumeTimestamp = null;

let lastDiscontinuity = null;

let hiddenAt = null;

let refreshInProgress = false;

let pendingRefresh = null;

// --------------------------------------------------
// Errors
// --------------------------------------------------

export class TimeError extends Error {

  constructor(
    message,
    code = "TIME_ERROR"
  ) {

    super(message);

    this.name = "TimeError";

    this.code = code;

  }

}

// --------------------------------------------------
// General helpers
// --------------------------------------------------

function clone(value) {

  if (typeof structuredClone === "function") {

    return structuredClone(value);

  }

  if (value === undefined) {

    return undefined;

  }

  return JSON.parse(
    JSON.stringify(value)
  );

}

function pad(value) {

  return String(value).padStart(2, "0");

}

function isRecord(value) {

  return Boolean(

    value &&

    typeof value === "object" &&

    !Array.isArray(value) &&

    (
      Object.getPrototypeOf(value) ===
        Object.prototype ||

      Object.getPrototypeOf(value) === null
    )

  );

}

function validateProfile(profileId) {

  if (!isValidProfile(profileId)) {

    throw new TimeError(
      `Invalid profile: ${profileId}`,
      "INVALID_PROFILE"
    );

  }

  return profileId;

}

function normalizeTimestamp(value) {

  const timestamp = value instanceof Date

    ? value.getTime()

    : value;

  if (

    typeof timestamp !== "number" ||

    !Number.isFinite(timestamp) ||

    !Number.isFinite(
      new Date(timestamp).getTime()
    )

  ) {

    throw new TimeError(
      "Invalid timestamp.",
      "INVALID_TIMESTAMP"
    );

  }

  return timestamp;

}

function getMonotonicTime() {

  if (

    typeof performance !== "undefined" &&

    typeof performance.now === "function"

  ) {

    const value = performance.now();

    if (Number.isFinite(value)) {

      return value;

    }

  }

  return null;

}

function setCacheValue(

  cache,

  key,

  value,

  maximum

) {

  if (cache.has(key)) {

    cache.delete(key);

  }

  if (cache.size >= maximum) {

    const oldest = cache.keys().next().value;

    cache.delete(oldest);

  }

  cache.set(key, value);

  return value;

}

function createUTCDate(

  year,

  month,

  day,

  hour = 0,

  minute = 0,

  second = 0

) {

  const date = new Date(0);

  date.setUTCFullYear(
    year,
    month - 1,
    day
  );

  date.setUTCHours(
    hour,
    minute,
    second,
    0
  );

  return date;

}

// --------------------------------------------------
// Timezone validation
// --------------------------------------------------

export function normalizeTimeZone(value) {

  if (

    typeof value !== "string" ||

    !value.trim()

  ) {

    throw new TimeError(
      "Invalid timezone.",
      "INVALID_TIMEZONE"
    );

  }

  const zone = value.trim();

  if (timezoneCache.has(zone)) {

    return timezoneCache.get(zone);

  }

  try {

    const normalized =

      new Intl.DateTimeFormat(

        "en-US",

        { timeZone: zone }

      ).resolvedOptions().timeZone;

    if (!normalized) {

      throw new Error("Missing timezone.");

    }

    return setCacheValue(

      timezoneCache,

      zone,

      normalized,

      MAX_TIMEZONE_CACHE

    );

  } catch {

    throw new TimeError(
      `Unsupported timezone: ${zone}`,
      "INVALID_TIMEZONE"
    );

  }

}

export function isValidTimeZone(value) {

  try {

    normalizeTimeZone(value);

    return true;

  } catch {

    return false;

  }

}

export function getDeviceTimeZone() {

  try {

    const zone = Intl.DateTimeFormat()

      .resolvedOptions()

      .timeZone;

    return normalizeTimeZone(

      zone || TIME_CONFIG.fallbackTimeZone

    );

  } catch {

    return TIME_CONFIG.fallbackTimeZone;

  }

}

// --------------------------------------------------
// Timezone library
// --------------------------------------------------

function getCommonTimeZones() {

  if (commonTimezoneCache) {

    return commonTimezoneCache;

  }

  const zones = new Map();

  for (const item of COMMON_TIME_ZONES) {

    if (!isValidTimeZone(item.id)) {

      continue;

    }

    const id = normalizeTimeZone(item.id);

    if (!zones.has(id)) {

      zones.set(id, {

        id,

        label: item.label,

        shortLabel: item.shortLabel

      });

    }

  }

  commonTimezoneCache = [

    ...zones.values()

  ];

  return commonTimezoneCache;

}

export function getTimeZoneLabel(

  timeZone,

  { short = true } = {}

) {

  const zone = normalizeTimeZone(timeZone);

  const common = getCommonTimeZones().find(

    item => item.id === zone

  );

  if (common) {

    return short

      ? common.shortLabel

      : common.label;

  }

  return zone

    .split("/")

    .at(-1)

    .replaceAll("_", " ");

}

function buildTimezoneLibrary() {

  const result = new Map(

    getCommonTimeZones().map(

      item => [item.id, item]

    )

  );

  let supported = [];

  if (

    typeof Intl.supportedValuesOf === "function"

  ) {

    try {

      supported =

        Intl.supportedValuesOf("timeZone");

    } catch {

      supported = [];

    }

  }

  for (const value of supported) {

    if (!isValidTimeZone(value)) {

      continue;

    }

    const id = normalizeTimeZone(value);

    if (!result.has(id)) {

      result.set(id, {

        id,

        label: getTimeZoneLabel(

          id,

          { short: false }

        ),

        shortLabel: getTimeZoneLabel(id)

      });

    }

  }

  return [...result.values()];

}

export function getSupportedTimeZones({

  commonOnly = false

} = {}) {

  if (commonOnly) {

    return clone(getCommonTimeZones());

  }

  if (!timezoneLibraryCache) {

    timezoneLibraryCache =

      buildTimezoneLibrary();

  }

  const result = clone(

    timezoneLibraryCache

  );

  const deviceZone = getDeviceTimeZone();

  if (

    !result.some(

      item => item.id === deviceZone

    )

  ) {

    result.push({

      id: deviceZone,

      label: getTimeZoneLabel(

        deviceZone,

        { short: false }

      ),

      shortLabel:

        getTimeZoneLabel(deviceZone)

    });

  }

  return result;

}

export function searchTimeZones(query = "") {

  const text = String(query)

    .normalize("NFKC")

    .trim()

    .toLocaleLowerCase("ru-RU");

  return getSupportedTimeZones()

    .filter(zone => {

      if (!text) {

        return true;

      }

      const source = [

        zone.id,

        zone.label,

        zone.shortLabel

      ].join(" ")

        .normalize("NFKC")

        .toLocaleLowerCase("ru-RU");

      return text

        .split(/\s+/)

        .every(term => source.includes(term));

    });

}

// --------------------------------------------------
// Default settings
// --------------------------------------------------

export function getDefaultTimeSettings(

  profileId = getActiveProfileId()

) {

  validateProfile(profileId);

  return {

    schemaVersion: SCHEMA_VERSION,

    displayMode: TIME_MODE.AUTO,

    manualTimeZone: null,

    eventTimeMode:

      profileId === "ananel"

        ? EVENT_TIME_MODE.FIXED

        : EVENT_TIME_MODE.LOCAL,

    eventTimeZone:

      profileId === "ananel"

        ? "Europe/Moscow"

        : null,

    timeFormat:

      TIME_CONFIG.defaultTimeFormat

  };

}

// --------------------------------------------------
// Settings validation
// --------------------------------------------------

function normalizeSettings(value, profileId) {

  validateProfile(profileId);

  if (!isRecord(value)) {

    throw new TimeError(

      "Invalid time settings.",

      "INVALID_SETTINGS"

    );

  }

  const defaults =

    getDefaultTimeSettings(profileId);

  const merged = {

    ...defaults,

    ...value

  };

  if (

    merged.schemaVersion !== SCHEMA_VERSION

  ) {

    throw new TimeError(

      "Unsupported time settings schema.",

      "INVALID_SCHEMA"

    );

  }

  if (

    !Object.values(TIME_MODE)

      .includes(merged.displayMode)

  ) {

    throw new TimeError(

      "Invalid timezone display mode.",

      "INVALID_DISPLAY_MODE"

    );

  }

  if (

    !Object.values(EVENT_TIME_MODE)

      .includes(merged.eventTimeMode)

  ) {

    throw new TimeError(

      "Invalid event timezone mode.",

      "INVALID_EVENT_TIME_MODE"

    );

  }

  if (

    !["24h", "12h"]

      .includes(merged.timeFormat)

  ) {

    throw new TimeError(

      "Invalid time format.",

      "INVALID_TIME_FORMAT"

    );

  }

  const manualTimeZone =

    merged.manualTimeZone == null

      ? null

      : normalizeTimeZone(

          merged.manualTimeZone

        );

  const eventTimeZone =

    merged.eventTimeZone == null

      ? null

      : normalizeTimeZone(

          merged.eventTimeZone

        );

  if (

    merged.displayMode === TIME_MODE.MANUAL &&

    !manualTimeZone

  ) {

    throw new TimeError(

      "Manual timezone is required.",

      "TIMEZONE_REQUIRED"

    );

  }

  if (

    merged.eventTimeMode === EVENT_TIME_MODE.FIXED &&

    !eventTimeZone

  ) {

    throw new TimeError(

      "Default event timezone is required.",

      "EVENT_TIMEZONE_REQUIRED"

    );

  }

  // Preserve unknown compatible fields.
  //
  // Future modules may extend this record.
  // Unsupported schema versions remain rejected.

  return {

    ...clone(merged),

    schemaVersion: SCHEMA_VERSION,

    displayMode: merged.displayMode,

    manualTimeZone,

    eventTimeMode: merged.eventTimeMode,

    eventTimeZone,

    timeFormat: merged.timeFormat

  };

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

  const value = normalizeSettings(

    saved == null

      ? getDefaultTimeSettings(profileId)

      : saved,

    profileId

  );

  settings.set(profileId, value);

  return clone(value);

}

async function saveSettings(profileId, value) {

  const normalized = normalizeSettings(

    value,

    profileId

  );

  // Update memory only after storage succeeds.

  await storage.write(

    STORAGE_KEY,

    normalized,

    {

      provider: "local",

      scope: profileId,

      schemaVersion: SCHEMA_VERSION

    }

  );

  settings.set(

    profileId,

    normalized

  );

  return clone(normalized);

}

// --------------------------------------------------
// Serialized operations
// --------------------------------------------------

function enqueue(profileId, operation) {

  validateProfile(profileId);

  const previous =

    queues.get(profileId) ||

    Promise.resolve();

  const result = previous.then(async () => {

    // Settings operations must not start or
    // restart monitoring implicitly.

    await initializeTime({

      monitor: false

    });

    return operation();

  });

  const settled = result.catch(() => {});

  queues.set(

    profileId,

    settled

  );

  void settled.then(() => {

    if (

      queues.get(profileId) === settled

    ) {

      queues.delete(profileId);

    }

  });

  return result;

}

// --------------------------------------------------
// Settings lookup
// --------------------------------------------------

export function getTimeSettings(

  profileId = getActiveProfileId()

) {

  validateProfile(profileId);

  return clone(

    settings.get(profileId) ||

    getDefaultTimeSettings(profileId)

  );

}

export function getEffectiveTimeZone(

  profileId = getActiveProfileId()

) {

  const value = getTimeSettings(profileId);

  if (

    value.displayMode === TIME_MODE.MANUAL &&

    value.manualTimeZone

  ) {

    return normalizeTimeZone(

      value.manualTimeZone

    );

  }

  return getDeviceTimeZone();

}

function resolveEffectiveTimeZone(

  profileId,

  deviceTimeZone

) {

  const value = getTimeSettings(profileId);

  if (

    value.displayMode === TIME_MODE.MANUAL &&

    value.manualTimeZone

  ) {

    return normalizeTimeZone(

      value.manualTimeZone

    );

  }

  return deviceTimeZone;

}

export function getDefaultEventTimeZone(

  profileId = getActiveProfileId()

) {

  const value = getTimeSettings(profileId);

  if (

    value.eventTimeMode === EVENT_TIME_MODE.FIXED &&

    value.eventTimeZone

  ) {

    return normalizeTimeZone(

      value.eventTimeZone

    );

  }

  return getEffectiveTimeZone(profileId);

}

export function getTimeFormat(

  profileId = getActiveProfileId()

) {

  return getTimeSettings(profileId).timeFormat;

}

// --------------------------------------------------
// Formatter cache
// --------------------------------------------------

function getFormatter(locale, options) {

  const key = JSON.stringify([

    locale,

    options

  ]);

  if (formatterCache.has(key)) {

    return formatterCache.get(key);

  }

  const formatter = new Intl.DateTimeFormat(

    locale,

    options

  );

  return setCacheValue(

    formatterCache,

    key,

    formatter,

    MAX_FORMATTER_CACHE

  );

}

function getZonedFormatter(timeZone) {

  const zone = normalizeTimeZone(timeZone);

  return getFormatter("en-GB", {

    timeZone: zone,

    calendar: "gregory",

    numberingSystem: "latn",

    year: "numeric",

    month: "2-digit",

    day: "2-digit",

    hour: "2-digit",

    minute: "2-digit",

    second: "2-digit",

    hourCycle: "h23"

  });

}

// --------------------------------------------------
// Zoned date and time
// --------------------------------------------------

export function getZonedDateTime(

  value = Date.now(),

  timeZone = getEffectiveTimeZone()

) {

  const timestamp = normalizeTimestamp(value);

  const zone = normalizeTimeZone(timeZone);

  const formatter = getZonedFormatter(zone);

  const parts = Object.fromEntries(

    formatter

      .formatToParts(new Date(timestamp))

      .filter(part => part.type !== "literal")

      .map(part => [

        part.type,

        part.value

      ])

  );

  const year = Number(parts.year);

  const month = Number(parts.month);

  const day = Number(parts.day);

  const hour = Number(parts.hour);

  const minute = Number(parts.minute);

  const second = Number(parts.second);

  const date = [

    String(year).padStart(4, "0"),

    pad(month),

    pad(day)

  ].join("-");

  const time = [

    pad(hour),

    pad(minute)

  ].join(":");

  const wallTimestamp = createUTCDate(

    year,

    month,

    day,

    hour,

    minute,

    second

  ).getTime();

  const wholeSecond =

    Math.floor(timestamp / 1000) * 1000;

  const offsetMilliseconds =

    wallTimestamp - wholeSecond;

  return {

    timestamp,

    timeZone: zone,

    date,

    time,

    timeWithSeconds:

      `${time}:${pad(second)}`,

    year,

    month,

    day,

    hour,

    minute,

    second,

    offsetMilliseconds,

    offsetMinutes:

      offsetMilliseconds / MINUTE_MS

  };

}

export function getTimeZoneOffset(

  timeZone,

  value = Date.now()

) {

  return getZonedDateTime(

    value,

    timeZone

  ).offsetMinutes;

}

export function formatUTCOffset(offsetMinutes) {

  if (!Number.isFinite(offsetMinutes)) {

    throw new TimeError(

      "Invalid timezone offset.",

      "INVALID_OFFSET"

    );

  }

  const sign = offsetMinutes < 0

    ? "-"

    : "+";

  const total = Math.round(

    Math.abs(offsetMinutes)

  );

  const hours = Math.floor(total / 60);

  const minutes = total % 60;

  return `UTC${sign}${pad(hours)}:${pad(minutes)}`;

}

// --------------------------------------------------
// Local wall-time validation
// --------------------------------------------------

function parseWallDateTime(date, time) {

  if (

    typeof date !== "string" ||

    !/^\d{4}-\d{2}-\d{2}$/.test(date)

  ) {

    throw new TimeError(

      "Invalid local date.",

      "INVALID_DATE"

    );

  }

  if (

    typeof time !== "string" ||

    !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)

  ) {

    throw new TimeError(

      "Invalid local time.",

      "INVALID_TIME"

    );

  }

  const [year, month, day] =

    date.split("-").map(Number);

  const [hour, minute] =

    time.split(":").map(Number);

  if (

    year < 1000 ||

    year > 9999 ||

    month < 1 ||

    month > 12 ||

    day < 1 ||

    day > 31

  ) {

    throw new TimeError(

      "Invalid local date.",

      "INVALID_DATE"

    );

  }

  const check = createUTCDate(

    year,

    month,

    day,

    hour,

    minute

  );

  const timestamp = check.getTime();

  if (

    check.getUTCFullYear() !== year ||

    check.getUTCMonth() !== month - 1 ||

    check.getUTCDate() !== day

  ) {

    throw new TimeError(

      "Invalid local date.",

      "INVALID_DATE"

    );

  }

  return {

    date,

    time,

    year,

    month,

    day,

    hour,

    minute,

    timestamp

  };

}

// --------------------------------------------------
// Timezone conversion
// --------------------------------------------------

// Wall-clock time may represent:
// 0 instants — nonexistent local time.
// 1 instant — ordinary local time.
// 2 or more instants — ambiguous local time.
//
// Candidate offsets are verified against
// the requested calendar date and wall time.

export function getPossibleTimestamps(

  date,

  time,

  timeZone

) {

  const wall = parseWallDateTime(date, time);

  const zone = normalizeTimeZone(timeZone);

  const cacheKey =

    `${zone}|${date}|${time}`;

  if (conversionCache.has(cacheKey)) {

    return [

      ...conversionCache.get(cacheKey)

    ];

  }

  const offsets = new Set();

  for (

    let hours = -48;

    hours <= 48;

    hours += 6

  ) {

    const sample =

      wall.timestamp + hours * HOUR_MS;

    const offset = getZonedDateTime(

      sample,

      zone

    ).offsetMilliseconds;

    offsets.add(offset);

  }

  const candidates = [];

  for (const offset of offsets) {

    const candidate =

      wall.timestamp - offset;

    const converted = getZonedDateTime(

      candidate,

      zone

    );

    if (

      converted.date === date &&

      converted.time === time &&

      converted.second === 0

    ) {

      candidates.push(candidate);

    }

  }

  const result = [

    ...new Set(candidates)

  ].sort((a, b) => a - b);

  setCacheValue(

    conversionCache,

    cacheKey,

    result,

    MAX_CONVERSION_CACHE

  );

  return [...result];

}

// --------------------------------------------------
// Inspect local time
// --------------------------------------------------

export function inspectZonedDateTime(

  date,

  time,

  timeZone

) {

  const zone = normalizeTimeZone(timeZone);

  const timestamps = getPossibleTimestamps(

    date,

    time,

    zone

  );

  return {

    date,

    time,

    timeZone: zone,

    status:

      timestamps.length === 0

        ? "nonexistent"

        : timestamps.length > 1

          ? "ambiguous"

          : "valid",

    valid: timestamps.length > 0,

    ambiguous: timestamps.length > 1,

    candidates: timestamps.map(

      (timestamp, index) => {

        const value = getZonedDateTime(

          timestamp,

          zone

        );

        return {

          timestamp,

          iso: new Date(timestamp).toISOString(),

          offsetMinutes: value.offsetMinutes,

          offsetLabel: formatUTCOffset(

            value.offsetMinutes

          ),

          disambiguation:

            index === 0

              ? "earlier"

              : "later"

        };

      }

    )

  };

}

// --------------------------------------------------
// Convert wall time to timestamp
// --------------------------------------------------

export function zonedDateTimeToTimestamp(

  date,

  time,

  timeZone,

  {

    disambiguation = "earlier"

  } = {}

) {

  if (

    !["earlier", "later", "reject"]

      .includes(disambiguation)

  ) {

    throw new TimeError(

      "Invalid time disambiguation.",

      "INVALID_DISAMBIGUATION"

    );

  }

  const candidates = getPossibleTimestamps(

    date,

    time,

    timeZone

  );

  if (!candidates.length) {

    throw new TimeError(

      `Nonexistent local time: ${date} ${time} (${timeZone})`,

      "NONEXISTENT_LOCAL_TIME"

    );

  }

  if (

    candidates.length > 1 &&

    disambiguation === "reject"

  ) {

    throw new TimeError(

      `Ambiguous local time: ${date} ${time} (${timeZone})`,

      "AMBIGUOUS_LOCAL_TIME"

    );

  }

  return disambiguation === "later"

    ? candidates.at(-1)

    : candidates[0];

}

// --------------------------------------------------
// Convert between timezones
// --------------------------------------------------

export function convertTimeZone(

  date,

  time,

  sourceTimeZone,

  targetTimeZone = getEffectiveTimeZone(),

  {

    disambiguation = "earlier"

  } = {}

) {

  const sourceZone = normalizeTimeZone(

    sourceTimeZone

  );

  const targetZone = normalizeTimeZone(

    targetTimeZone

  );

  const timestamp = zonedDateTimeToTimestamp(

    date,

    time,

    sourceZone,

    { disambiguation }

  );

  const source = getZonedDateTime(

    timestamp,

    sourceZone

  );

  const target = getZonedDateTime(

    timestamp,

    targetZone

  );

  const differentDate =

    source.date !== target.date;

  const differentTime =

    source.time !== target.time;

  return {

    timestamp,

    iso: new Date(timestamp).toISOString(),

    source: {

      ...source,

      label: getTimeZoneLabel(sourceZone)

    },

    target: {

      ...target,

      label: getTimeZoneLabel(targetZone)

    },

    differentTimeZone:

      sourceZone !== targetZone,

    differentDate,

    differentTime,

    showSecondaryTime:

      differentDate || differentTime

  };

}

// --------------------------------------------------
// Current calendar date and time
// --------------------------------------------------

// These functions always return actual calendar
// dates and actual timestamps.
//
// Working dates and system sessions must be
// implemented independently.
//
// Midnight does not end a working day or session.

export function getLocalDate(

  profileId = getActiveProfileId(),

  value = Date.now()

) {

  return getZonedDateTime(

    value,

    getEffectiveTimeZone(profileId)

  ).date;

}

export function getLocalTime(

  profileId = getActiveProfileId(),

  value = Date.now()

) {

  return getZonedDateTime(

    value,

    getEffectiveTimeZone(profileId)

  ).time;

}

export function getLocalDateTime(

  profileId = getActiveProfileId(),

  value = Date.now()

) {

  return getZonedDateTime(

    value,

    getEffectiveTimeZone(profileId)

  );

}

// --------------------------------------------------
// Formatting
// --------------------------------------------------

export function formatTime(

  value = Date.now(),

  {

    profileId = getActiveProfileId(),

    timeZone = getEffectiveTimeZone(profileId),

    timeFormat = getTimeFormat(profileId),

    includeSeconds = false,

    includeTimeZone = false,

    locale = TIME_CONFIG.locale

  } = {}

) {

  const timestamp = normalizeTimestamp(value);

  const zone = normalizeTimeZone(timeZone);

  if (!["24h", "12h"].includes(timeFormat)) {

    throw new TimeError(

      "Invalid time format.",

      "INVALID_TIME_FORMAT"

    );

  }

  const options = {

    timeZone: zone,

    hour: "2-digit",

    minute: "2-digit",

    hourCycle:

      timeFormat === "24h"

        ? "h23"

        : "h12"

  };

  if (includeSeconds) {

    options.second = "2-digit";

  }

  const formatted = getFormatter(

    locale,

    options

  ).format(new Date(timestamp));

  return includeTimeZone

    ? `${formatted} ${getTimeZoneLabel(zone)}`

    : formatted;

}

export function formatDateTime(

  value = Date.now(),

  {

    profileId = getActiveProfileId(),

    timeZone = getEffectiveTimeZone(profileId),

    includeYear = true,

    includeWeekday = false,

    includeTimeZone = false,

    locale = TIME_CONFIG.locale

  } = {}

) {

  const timestamp = normalizeTimestamp(value);

  const zone = normalizeTimeZone(timeZone);

  const options = {

    timeZone: zone,

    day: "numeric",

    month: "long"

  };

  if (includeYear) {

    options.year = "numeric";

  }

  if (includeWeekday) {

    options.weekday = "long";

  }

  const date = getFormatter(

    locale,

    options

  ).format(new Date(timestamp));

  const time = formatTime(

    timestamp,

    {

      profileId,

      timeZone: zone,

      includeTimeZone,

      locale

    }

  );

  return `${date}, ${time}`;

}

// --------------------------------------------------
// System date information
// --------------------------------------------------

export function getSystemDate(

  profileId = getActiveProfileId(),

  value = Date.now()

) {

  const timestamp = normalizeTimestamp(value);

  const timeZone = getEffectiveTimeZone(

    profileId

  );

  const local = getZonedDateTime(

    timestamp,

    timeZone

  );

  const month = getFormatter(

    TIME_CONFIG.locale,

    {

      timeZone,

      month: "long"

    }

  ).format(new Date(timestamp));

  const weekday = getFormatter(

    TIME_CONFIG.locale,

    {

      timeZone,

      weekday: "long"

    }

  ).format(new Date(timestamp));

  return {

    ...local,

    dayLabel: pad(local.day),

    monthLabel: month.toLocaleUpperCase("ru-RU"),

    weekdayLabel:

      weekday.toLocaleLowerCase("ru-RU"),

    timeZoneLabel: getTimeZoneLabel(timeZone)

  };

}

// --------------------------------------------------
// Clock snapshots
// --------------------------------------------------

function createClockSnapshot(

  profileId,

  timestamp,

  deviceTimeZone

) {

  validateProfile(profileId);

  const effectiveTimeZone =

    resolveEffectiveTimeZone(

      profileId,

      deviceTimeZone

    );

  const local = getZonedDateTime(

    timestamp,

    effectiveTimeZone

  );

  return {

    profileId,

    timestamp,

    deviceTimeZone,

    effectiveTimeZone,

    date: local.date,

    time: local.time,

    minuteKey:

      Math.floor(timestamp / MINUTE_MS),

    offsetMinutes: local.offsetMinutes,

    timeZoneLabel:

      getTimeZoneLabel(effectiveTimeZone),

    iso: new Date(timestamp).toISOString()

  };

}

export function getClockSnapshot(

  profileId = getActiveProfileId(),

  value = Date.now()

) {

  const timestamp = normalizeTimestamp(value);

  return createClockSnapshot(

    profileId,

    timestamp,

    getDeviceTimeZone()

  );

}

export function getClockSnapshots(

  value = Date.now()

) {

  const timestamp = normalizeTimestamp(value);

  const deviceTimeZone = getDeviceTimeZone();

  const result = {};

  for (const profileId of PROFILE_IDS) {

    if (!isValidProfile(profileId)) {

      continue;

    }

    result[profileId] = createClockSnapshot(

      profileId,

      timestamp,

      deviceTimeZone

    );

  }

  return result;

}

export function getLastClockSnapshot(

  profileId = getActiveProfileId()

) {

  validateProfile(profileId);

  const value = profileClocks.get(profileId);

  return value

    ? clone(value)

    : null;

}

// --------------------------------------------------
// Calendar date distance
// --------------------------------------------------

function getCalendarDayDistance(

  previousDate,

  currentDate

) {

  const previous = parseWallDateTime(

    previousDate,

    "00:00"

  ).timestamp;

  const current = parseWallDateTime(

    currentDate,

    "00:00"

  ).timestamp;

  return Math.round(

    (current - previous) / DAY_MS

  );

}

// --------------------------------------------------
// Clock comparison
// --------------------------------------------------

function compareClockSnapshots(

  previous,

  current

) {

  if (!previous) {

    return {

      initial: true,

      profileChanged: false,

      timezoneChanged: false,

      deviceTimezoneChanged: false,

      offsetChanged: false,

      dateChanged: false,

      minuteChanged: false,

      calendarDayDistance: 0,

      minuteDistance: 0

    };

  }

  const profileChanged =

    previous.profileId !==

    current.profileId;

  const deviceTimezoneChanged =

    previous.deviceTimeZone !==

    current.deviceTimeZone;

  const offsetChanged =

    previous.offsetMinutes !==

    current.offsetMinutes;

  const timezoneChanged =

    previous.effectiveTimeZone !==

      current.effectiveTimeZone ||

    deviceTimezoneChanged ||

    offsetChanged;

  const dateChanged =

    previous.date !== current.date;

  const minuteChanged =

    previous.minuteKey !== current.minuteKey;

  return {

    initial: false,

    profileChanged,

    timezoneChanged,

    deviceTimezoneChanged,

    offsetChanged,

    dateChanged,

    minuteChanged,

    calendarDayDistance:

      dateChanged

        ? getCalendarDayDistance(

            previous.date,

            current.date

          )

        : 0,

    minuteDistance:

      current.minuteKey -

      previous.minuteKey

  };

}

function hasClockChanges(changes) {

  return Boolean(

    changes.initial ||

    changes.profileChanged ||

    changes.timezoneChanged ||

    changes.dateChanged ||

    changes.minuteChanged

  );

}

// --------------------------------------------------
// Clock discontinuity detection
// --------------------------------------------------

// This mechanism detects observable differences
// between clock readings.
//
// It does not attempt to infer actual work time,
// sleep duration or user activity.
//
// A discontinuity does not end a session.

function observeClock(timestamp) {

  const monotonic = getMonotonicTime();

  const current = {

    timestamp,

    monotonic

  };

  const previous = previousObservation;

  previousObservation = current;

  if (!previous) {

    return null;

  }

  const elapsedMilliseconds =

    timestamp - previous.timestamp;

  const monotonicElapsedMilliseconds =

    previous.monotonic !== null &&

    monotonic !== null

      ? monotonic - previous.monotonic

      : null;

  const driftMilliseconds =

    monotonicElapsedMilliseconds !== null

      ? elapsedMilliseconds -

        monotonicElapsedMilliseconds

      : null;

  let kind = null;

  if (elapsedMilliseconds < 0) {

    kind = "clock-backward";

  } else if (

    driftMilliseconds !== null &&

    Math.abs(driftMilliseconds) >=

      TIME_CONFIG.clockDriftThreshold

  ) {

    kind = "clock-drift";

  } else if (

    elapsedMilliseconds >=

      TIME_CONFIG.clockDiscontinuityThreshold

  ) {

    kind = "observation-gap";

  }

  if (!kind) {

    return null;

  }

  return {

    kind,

    timestamp,

    previousTimestamp:

      previous.timestamp,

    elapsedMilliseconds,

    monotonicElapsedMilliseconds,

    driftMilliseconds,

    estimated: true

  };

}

// --------------------------------------------------
// Profile clock events
// --------------------------------------------------

// Existing events are retained for the active
// workspace to preserve compatibility.
//
// PROFILE_CLOCK_CHANGED supplies independent
// observations for both workspaces.
//
// Future modules should use the explicit profileId
// rather than assume that every event is active.

function emitProfileClockChanges(

  snapshots,

  reason,

  force,

  activeProfileId

) {

  const notifications = [];

  for (const [profileId, current] of

    Object.entries(snapshots)

  ) {

    const previous =

      profileClocks.get(profileId) ||

      null;

    const changes = compareClockSnapshots(

      previous,

      current

    );

    // Update all snapshots before delivering
    // notifications to consumers.

    profileClocks.set(

      profileId,

      current

    );

    if (

      force ||

      hasClockChanges(changes)

    ) {

      notifications.push({

        ...current,

        profileId,

        active:

          profileId === activeProfileId,

        previous: clone(previous),

        changes,

        reason,

        force

      });

    }

  }

  for (const detail of notifications) {

    emit(

      TIME_EVENTS.PROFILE_CLOCK_CHANGED,

      detail

    );

  }

}

// --------------------------------------------------
// Existing active-workspace events
// --------------------------------------------------

function emitActiveClockChanges(

  current,

  previous,

  changes,

  reason,

  force

) {

  if (changes.timezoneChanged) {

    emit(TIME_EVENTS.TIMEZONE_CHANGED, {

      ...current,

      previousTimeZone:

        previous.effectiveTimeZone,

      previousDeviceTimeZone:

        previous.deviceTimeZone,

      previousOffsetMinutes:

        previous.offsetMinutes,

      reason

    });

  }

  if (changes.dateChanged) {

    emit(TIME_EVENTS.DATE_CHANGED, {

      ...current,

      previousDate:

        previous.date,

      calendarDayDistance:

        changes.calendarDayDistance,

      reason

    });

  }

  if (

    changes.minuteChanged ||

    force

  ) {

    emit(TIME_EVENTS.MINUTE_CHANGED, {

      ...current,

      minuteDistance:

        changes.minuteDistance,

      reason

    });

  }

  if (

    force ||

    hasClockChanges(changes)

  ) {

    emit(TIME_EVENTS.CLOCK_REFRESHED, {

      ...current,

      changes,

      reason

    });

  }

}

// --------------------------------------------------
// Clock refresh
// --------------------------------------------------

function performClockRefresh({

  reason = "clock-refresh",

  force = false

} = {}) {

  const timestamp = Date.now();

  const activeProfileId =

    getActiveProfileId();

  const snapshots = getClockSnapshots(

    timestamp

  );

  const current =

    snapshots[activeProfileId] ||

    getClockSnapshot(

      activeProfileId,

      timestamp

    );

  const previous = previousClock;

  const changes = compareClockSnapshots(

    previous,

    current

  );

  const deviceTimeZone =

    current.deviceTimeZone;

  const oldDeviceTimeZone =

    previousDeviceTimeZone;

  const discontinuity =

    observeClock(timestamp);

  // Commit system snapshots before dispatch.

  previousClock = current;

  previousDeviceTimeZone =

    deviceTimeZone;

  lastRefreshReason = reason;

  lastRefreshTimestamp = timestamp;

  if (discontinuity) {

    lastDiscontinuity = {

      ...discontinuity,

      reason

    };

  }

  emitProfileClockChanges(

    snapshots,

    reason,

    force,

    activeProfileId

  );

  if (

    oldDeviceTimeZone !== null &&

    oldDeviceTimeZone !== deviceTimeZone

  ) {

    emit(

      TIME_EVENTS.DEVICE_TIMEZONE_CHANGED,

      {

        timestamp,

        previousTimeZone:

          oldDeviceTimeZone,

        timeZone:

          deviceTimeZone,

        activeProfileId,

        reason

      }

    );

  }

  if (discontinuity) {

    emit(

      TIME_EVENTS.CLOCK_DISCONTINUITY,

      {

        ...discontinuity,

        activeProfileId,

        reason

      }

    );

  }

  emitActiveClockChanges(

    current,

    previous,

    changes,

    reason,

    force

  );

  return clone(current);

}

export function refreshClock({

  reason = "clock-refresh",

  force = false

} = {}) {

  // Prevent synchronous event subscribers from
  // recursively entering a clock refresh.

  if (refreshInProgress) {

    if (!pendingRefresh) {

      pendingRefresh = {

        reason,

        force: Boolean(force)

      };

    } else {

      pendingRefresh.force =

        pendingRefresh.force ||

        Boolean(force);

      pendingRefresh.reason = reason;

    }

    return previousClock

      ? clone(previousClock)

      : getClockSnapshot();

  }

  refreshInProgress = true;

  let result;

  try {

    result = performClockRefresh({

      reason,

      force

    });

    // Permit one consolidated follow-up refresh.
    // Repeated synchronous requests from event
    // consumers must not create an infinite loop.

    const followUp = pendingRefresh;

    pendingRefresh = null;

    if (followUp) {

      result = performClockRefresh(followUp);

    }

    return result;

  } finally {

    refreshInProgress = false;

    pendingRefresh = null;

  }

}

// --------------------------------------------------
// Monitoring scheduler
// --------------------------------------------------

// Monitoring checks both profiles at least every
// refreshInterval while browser timers are running.
//
// The next refresh is aligned with the nearest
// minute boundary when it occurs sooner.
//
// Browser suspension and timer throttling are
// handled by resume events and fresh timestamps.

export function getNextClockRefreshDelay(

  value = Date.now()

) {

  const timestamp = normalizeTimestamp(value);

  const remainder =

    (

      (timestamp % MINUTE_MS) +

      MINUTE_MS

    ) % MINUTE_MS;

  const untilNextMinute =

    MINUTE_MS - remainder;

  return Math.max(

    TIME_CONFIG.minimumRefreshDelay,

    Math.min(

      TIME_CONFIG.refreshInterval,

      untilNextMinute

    )

  );

}

function clearMonitoringTimer() {

  if (monitoringTimer !== null) {

    clearTimeout(monitoringTimer);

    monitoringTimer = null;

  }

}

function scheduleNextRefresh() {

  clearMonitoringTimer();

  if (!monitoringActive) {

    return;

  }

  const generation = monitoringGeneration;

  const delay = getNextClockRefreshDelay();

  monitoringTimer = setTimeout(() => {

    monitoringTimer = null;

    if (

      !monitoringActive ||

      generation !== monitoringGeneration

    ) {

      return;

    }

    try {

      refreshClock({

        reason: "monitoring-tick"

      });

    } finally {

      if (

        monitoringActive &&

        generation === monitoringGeneration

      ) {

        scheduleNextRefresh();

      }

    }

  }, delay);

}

// --------------------------------------------------
// Resume handling
// --------------------------------------------------

function resumeClock(reason, extra = {}) {

  if (!monitoringActive) {

    return;

  }

  const timestamp = Date.now();

  const previousTimestamp =

    lastRefreshTimestamp;

  const current = refreshClock({

    reason,

    force: true

  });

  if (!monitoringActive) {

    return current;

  }

  lastResumeTimestamp = timestamp;

  emit(TIME_EVENTS.CLOCK_RESUMED, {

    ...current,

    reason,

    previousTimestamp,

    elapsedSinceRefresh:

      previousTimestamp === null

        ? null

        : timestamp - previousTimestamp,

    ...extra

  });

  scheduleNextRefresh();

  return current;

}

function handleVisibilityChange() {

  if (document.visibilityState === "hidden") {

    hiddenAt = Date.now();

    return;

  }

  if (document.visibilityState === "visible") {

    const previousHiddenAt = hiddenAt;

    hiddenAt = null;

    resumeClock(

      "visibility-changed",

      {

        hiddenAt: previousHiddenAt,

        hiddenDurationMilliseconds:

          previousHiddenAt === null

            ? null

            : Math.max(

                0,

                Date.now() -

                  previousHiddenAt

              )

      }

    );

  }

}

function handleWindowFocus() {

  resumeClock("window-focused");

}

function handlePageShow(event) {

  resumeClock(

    "page-shown",

    {

      restoredFromCache:

        Boolean(event?.persisted)

    }

  );

}

function handlePageHide() {

  hiddenAt = Date.now();

}

// --------------------------------------------------
// Start monitoring
// --------------------------------------------------

export function startTimeMonitoring() {

  if (monitoringActive) {

    return false;

  }

  if (

    typeof window === "undefined" ||

    typeof document === "undefined"

  ) {

    return false;

  }

  monitoringActive = true;

  monitoringGeneration++;

  previousObservation = null;

  hiddenAt =

    document.visibilityState === "hidden"

      ? Date.now()

      : null;

  try {

    refreshClock({

      reason: "monitoring-started",

      force: true

    });

    if (!monitoringActive) {

      return false;

    }

    document.addEventListener(

      "visibilitychange",

      handleVisibilityChange

    );

    window.addEventListener(

      "focus",

      handleWindowFocus

    );

    window.addEventListener(

      "pageshow",

      handlePageShow

    );

    window.addEventListener(

      "pagehide",

      handlePageHide

    );

    scheduleNextRefresh();

    emit(

      TIME_EVENTS.MONITORING_STARTED,

      {

        timestamp: Date.now(),

        profileId: getActiveProfileId()

      }

    );

    return true;

  } catch (error) {

    stopTimeMonitoring();

    throw error;

  }

}

// --------------------------------------------------
// Stop monitoring
// --------------------------------------------------

export function stopTimeMonitoring() {

  if (!monitoringActive) {

    return false;

  }

  monitoringActive = false;

  monitoringGeneration++;

  clearMonitoringTimer();

  if (typeof document !== "undefined") {

    document.removeEventListener(

      "visibilitychange",

      handleVisibilityChange

    );

  }

  if (typeof window !== "undefined") {

    window.removeEventListener(

      "focus",

      handleWindowFocus

    );

    window.removeEventListener(

      "pageshow",

      handlePageShow

    );

    window.removeEventListener(

      "pagehide",

      handlePageHide

    );

  }

  previousObservation = null;

  hiddenAt = null;

  emit(

    TIME_EVENTS.MONITORING_STOPPED,

    {

      timestamp: Date.now(),

      profileId: getActiveProfileId()

    }

  );

  return true;

}

// --------------------------------------------------
// Monitoring state
// --------------------------------------------------

export function isTimeMonitoringActive() {

  return monitoringActive;

}

export function getTimeMonitoringState() {

  return {

    initialized,

    active: monitoringActive,

    scheduled:

      monitoringTimer !== null,

    lastRefreshTimestamp,

    lastRefreshReason,

    lastResumeTimestamp,

    deviceTimeZone:

      previousDeviceTimeZone ||

      getDeviceTimeZone(),

    activeProfileId:

      getActiveProfileId(),

    hiddenAt,

    lastDiscontinuity:

      clone(lastDiscontinuity),

    profiles: Object.fromEntries(

      [...profileClocks.entries()].map(

        ([profileId, value]) => [

          profileId,

          clone(value)

        ]

      )

    )

  };

}

// --------------------------------------------------
// Initialization
// --------------------------------------------------

export async function initializeTime({

  monitor = true

} = {}) {

  if (initialized) {

    if (monitor) {

      startTimeMonitoring();

    }

    return getTimeSettings();

  }

  if (!initializationPromise) {

    initializationPromise = (async () => {

      for (const profileId of PROFILE_IDS) {

        if (!isValidProfile(profileId)) {

          continue;

        }

        await loadSettings(profileId);

      }

      // Initial observations establish independent
      // snapshots without broadcasting synthetic
      // date changes during initialization.

      const timestamp = Date.now();

      const snapshots = getClockSnapshots(

        timestamp

      );

      for (const [profileId, snapshot] of

        Object.entries(snapshots)

      ) {

        profileClocks.set(

          profileId,

          snapshot

        );

      }

      previousClock =

        snapshots[getActiveProfileId()] ||

        null;

      previousDeviceTimeZone =

        previousClock?.deviceTimeZone ||

        getDeviceTimeZone();

      lastRefreshTimestamp = timestamp;

      lastRefreshReason = "initialized";

      initialized = true;

      return getTimeSettings();

    })().finally(() => {

      initializationPromise = null;

    });

  }

  await initializationPromise;

  if (monitor) {

    startTimeMonitoring();

  }

  return getTimeSettings();

}

// --------------------------------------------------
// Settings events
// --------------------------------------------------

function emitSettingsChanged(

  profileId,

  reason

) {

  const value = getTimeSettings(profileId);

  emit(TIME_EVENTS.SETTINGS_CHANGED, {

    profileId,

    reason,

    settings: clone(value),

    effectiveTimeZone:

      getEffectiveTimeZone(profileId),

    defaultEventTimeZone:

      getDefaultEventTimeZone(profileId)

  });

  // Refresh both profile snapshots.
  //
  // Active-workspace events remain compatible
  // with existing UI consumers.

  refreshClock({

    reason,

    force:

      profileId === getActiveProfileId()

  });

  if (monitoringActive) {

    scheduleNextRefresh();

  }

  return value;

}

// --------------------------------------------------
// Update settings
// --------------------------------------------------

export function updateTimeSettings(

  changes,

  profileId = getActiveProfileId()

) {

  return enqueue(profileId, async () => {

    if (!isRecord(changes)) {

      throw new TimeError(

        "Invalid time settings changes.",

        "INVALID_SETTINGS"

      );

    }

    const current = getTimeSettings(profileId);

    const next = normalizeSettings({

      ...current,

      ...changes

    }, profileId);

    if (

      JSON.stringify(current) ===

      JSON.stringify(next)

    ) {

      return clone(current);

    }

    await saveSettings(profileId, next);

    return emitSettingsChanged(

      profileId,

      "settings-updated"

    );

  });

}

// --------------------------------------------------
// Display timezone
// --------------------------------------------------

export function setAutomaticTimeZone(

  profileId = getActiveProfileId()

) {

  return updateTimeSettings({

    displayMode: TIME_MODE.AUTO

  }, profileId);

}

export function setManualTimeZone(

  timeZone,

  profileId = getActiveProfileId()

) {

  return updateTimeSettings({

    displayMode: TIME_MODE.MANUAL,

    manualTimeZone:

      normalizeTimeZone(timeZone)

  }, profileId);

}

// --------------------------------------------------
// Default timezone for new events
// --------------------------------------------------

export function setLocalEventTimeZone(

  profileId = getActiveProfileId()

) {

  return updateTimeSettings({

    eventTimeMode: EVENT_TIME_MODE.LOCAL

  }, profileId);

}

export function setDefaultEventTimeZone(

  timeZone,

  profileId = getActiveProfileId()

) {

  return updateTimeSettings({

    eventTimeMode: EVENT_TIME_MODE.FIXED,

    eventTimeZone:

      normalizeTimeZone(timeZone)

  }, profileId);

}

// --------------------------------------------------
// Time format
// --------------------------------------------------

export function setTimeFormat(

  timeFormat,

  profileId = getActiveProfileId()

) {

  return updateTimeSettings({

    timeFormat

  }, profileId);

}

// --------------------------------------------------
// Reset settings
// --------------------------------------------------

export function resetTimeSettings(

  profileId = getActiveProfileId()

) {

  // Reset known time settings.
  // Preserve unknown compatible extension fields.

  return updateTimeSettings(

    getDefaultTimeSettings(profileId),

    profileId

  );

}

// --------------------------------------------------
// Cloud synchronization preparation
// --------------------------------------------------

export function reloadTimeSettings(

  profileId = getActiveProfileId()

) {

  return enqueue(profileId, async () => {

    await loadSettings(profileId);

    return emitSettingsChanged(

      profileId,

      "settings-reloaded"

    );

  });

}

// --------------------------------------------------
// Profile integration
// --------------------------------------------------

on(EVENTS.PROFILE_CHANGED, () => {

  if (!initialized) {

    return;

  }

  const profileId = getActiveProfileId();

  emitSettingsChanged(

    profileId,

    "profile-changed"

  );

});

// --------------------------------------------------
// Public interface
// --------------------------------------------------

export const timeManager = Object.freeze({

  // Initialization and settings

  initialize: initializeTime,

  reload: reloadTimeSettings,

  getDefaults: getDefaultTimeSettings,

  getSettings: getTimeSettings,

  updateSettings: updateTimeSettings,

  resetSettings: resetTimeSettings,

  // Timezone library

  normalizeTimeZone,

  isValidTimeZone,

  getDeviceTimeZone,

  getEffectiveTimeZone,

  getDefaultEventTimeZone,

  getTimeZoneLabel,

  getSupportedTimeZones,

  searchTimeZones,

  // User settings

  setAutomaticTimeZone,

  setManualTimeZone,

  setLocalEventTimeZone,

  setDefaultEventTimeZone,

  getTimeFormat,

  setTimeFormat,

  // Time conversion

  getZonedDateTime,

  getTimeZoneOffset,

  formatUTCOffset,

  getPossibleTimestamps,

  inspectZonedDateTime,

  zonedDateTimeToTimestamp,

  convertTimeZone,

  // Actual calendar time

  getLocalDate,

  getLocalTime,

  getLocalDateTime,

  formatTime,

  formatDateTime,

  getSystemDate,

  // Existing clock lifecycle

  refreshClock,

  startMonitoring: startTimeMonitoring,

  stopMonitoring: stopTimeMonitoring,

  // Extended clock lifecycle

  getClockSnapshot,

  getClockSnapshots,

  getLastClockSnapshot,

  getNextClockRefreshDelay,

  isMonitoring: isTimeMonitoringActive,

  getMonitoringState: getTimeMonitoringState

});

export default timeManager;
