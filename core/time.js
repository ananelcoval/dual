
// ==================================================
// DUAL. — Time and Timezone Management
// ==================================================

import {
  getActiveProfileId,
  isValidProfile
} from "./profiles.js";

import { storage } from "./storage.js";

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

export const TIME_CONFIG = Object.freeze({

  locale: "ru-RU",

  fallbackTimeZone: "UTC",

  defaultTimeFormat: "24h",

  refreshInterval: 15000,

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

export const TIME_EVENTS = Object.freeze({

  SETTINGS_CHANGED:
    "dual:time-settings-changed",

  TIMEZONE_CHANGED:
    "dual:timezone-changed",

  DATE_CHANGED:
    "dual:date-changed",

  MINUTE_CHANGED:
    "dual:minute-changed",

  CLOCK_REFRESHED:
    "dual:clock-refreshed"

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

const MAX_CONVERSION_CACHE = 5000;

let initialized = false;

let initializationPromise = null;

let monitoringTimer = null;

let monitoringActive = false;

let previousClock = null;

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
// Helpers
// --------------------------------------------------

function clone(value) {

  return structuredClone(value);

}

function pad(value) {

  return String(value).padStart(2, "0");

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

    timezoneCache.set(zone, normalized);

    return normalized;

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

    const zone =

      Intl.DateTimeFormat()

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

export function getTimeZoneLabel(

  timeZone,

  { short = true } = {}

) {

  const zone = normalizeTimeZone(timeZone);

  const common = COMMON_TIME_ZONES.find(

    item =>

      normalizeTimeZone(item.id) === zone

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

export function getSupportedTimeZones({

  commonOnly = false

} = {}) {

  const common = COMMON_TIME_ZONES.map(

    item => ({

      id: normalizeTimeZone(item.id),

      label: item.label,

      shortLabel: item.shortLabel

    })

  );

  if (commonOnly) {

    return common;

  }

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

  const result = new Map(

    common.map(item => [item.id, item])

  );

  for (const value of supported) {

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

  const deviceZone = getDeviceTimeZone();

  if (!result.has(deviceZone)) {

    result.set(deviceZone, {

      id: deviceZone,

      label: getTimeZoneLabel(

        deviceZone,

        { short: false }

      ),

      shortLabel:

        getTimeZoneLabel(deviceZone)

    });

  }

  return [...result.values()];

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

    timeFormat: "24h"

  };

}

// --------------------------------------------------
// Settings validation
// --------------------------------------------------

function normalizeSettings(value, profileId) {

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

  return {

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

    saved || getDefaultTimeSettings(profileId),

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

  await storage.write(

    STORAGE_KEY,

    normalized,

    {

      provider: "local",

      scope: profileId,

      schemaVersion: SCHEMA_VERSION

    }

  );

  settings.set(profileId, normalized);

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

    await initializeTime();

    return operation();

  });

  queues.set(

    profileId,

    result.catch(() => {})

  );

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

function getZonedFormatter(timeZone) {

  const zone = normalizeTimeZone(timeZone);

  if (!formatterCache.has(zone)) {

    formatterCache.set(

      zone,

      new Intl.DateTimeFormat("en-GB", {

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

      })

    );

  }

  return formatterCache.get(zone);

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

  const wallTimestamp = Date.UTC(

    year,

    month - 1,

    day,

    hour,

    minute,

    second

  );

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

  const timestamp = Date.UTC(

    year,

    month - 1,

    day,

    hour,

    minute,

    0

  );

  const check = new Date(timestamp);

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

// A wall-clock time may correspond to:
//
// 0 instants — nonexistent time during DST changes.
//
// 1 instant — ordinary local time.
//
// 2 instants — repeated time during DST changes.
//
// Candidate offsets are sampled around the date,
// then verified against the requested wall time.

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

  if (

    conversionCache.size >=

    MAX_CONVERSION_CACHE

  ) {

    const oldest =

      conversionCache.keys().next().value;

    conversionCache.delete(oldest);

  }

  conversionCache.set(

    cacheKey,

    result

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
// Current local date and time
// --------------------------------------------------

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

  const formatted =

    new Intl.DateTimeFormat(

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

  const date = new Intl.DateTimeFormat(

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

  const month = new Intl.DateTimeFormat(

    TIME_CONFIG.locale,

    {

      timeZone,

      month: "long"

    }

  ).format(new Date(timestamp));

  const weekday = new Intl.DateTimeFormat(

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
// Clock monitoring
// --------------------------------------------------

function getClockSnapshot() {

  const profileId = getActiveProfileId();

  const timestamp = Date.now();

  const deviceTimeZone = getDeviceTimeZone();

  const effectiveTimeZone =

    getEffectiveTimeZone(profileId);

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

    offsetMinutes: local.offsetMinutes

  };

}

export function refreshClock({

  reason = "clock-refresh",

  force = false

} = {}) {

  const current = getClockSnapshot();

  const previous = previousClock;

  previousClock = current;

  const timezoneChanged =

    previous && (

      previous.effectiveTimeZone !==

        current.effectiveTimeZone ||

      previous.deviceTimeZone !==

        current.deviceTimeZone ||

      previous.offsetMinutes !==

        current.offsetMinutes

    );

  const dateChanged =

    previous &&

    previous.date !== current.date;

  const minuteChanged =

    previous &&

    previous.minuteKey !== current.minuteKey;

  if (timezoneChanged) {

    emit(TIME_EVENTS.TIMEZONE_CHANGED, {

      ...current,

      previousTimeZone:

        previous.effectiveTimeZone,

      previousDeviceTimeZone:

        previous.deviceTimeZone,

      reason

    });

  }

  if (dateChanged) {

    emit(TIME_EVENTS.DATE_CHANGED, {

      ...current,

      previousDate: previous.date,

      reason

    });

  }

  if (minuteChanged || force) {

    emit(TIME_EVENTS.MINUTE_CHANGED, {

      ...current,

      reason

    });

  }

  if (

    !previous ||

    timezoneChanged ||

    dateChanged ||

    minuteChanged ||

    force

  ) {

    emit(TIME_EVENTS.CLOCK_REFRESHED, {

      ...current,

      reason

    });

  }

  return clone(current);

}

function handleVisibilityChange() {

  if (document.visibilityState === "visible") {

    refreshClock({

      reason: "visibility-changed",

      force: true

    });

  }

}

function handleWindowFocus() {

  refreshClock({

    reason: "window-focused",

    force: true

  });

}

function handlePageShow() {

  refreshClock({

    reason: "page-shown",

    force: true

  });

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

  refreshClock({

    reason: "monitoring-started",

    force: true

  });

  monitoringTimer = window.setInterval(

    () => refreshClock(),

    TIME_CONFIG.refreshInterval

  );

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

  return true;

}

// --------------------------------------------------
// Stop monitoring
// --------------------------------------------------

export function stopTimeMonitoring() {

  if (!monitoringActive) {

    return false;

  }

  monitoringActive = false;

  if (monitoringTimer !== null) {

    window.clearInterval(monitoringTimer);

    monitoringTimer = null;

  }

  document.removeEventListener(

    "visibilitychange",

    handleVisibilityChange

  );

  window.removeEventListener(

    "focus",

    handleWindowFocus

  );

  window.removeEventListener(

    "pageshow",

    handlePageShow

  );

  return true;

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

      for (const profileId of [

        "ananel",

        "milena"

      ]) {

        await loadSettings(profileId);

      }

      initialized = true;

      return getTimeSettings();

    })().finally(() => {

      initializationPromise = null;

    });

  }

  const result = await initializationPromise;

  if (monitor) {

    startTimeMonitoring();

  }

  return result;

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

  if (profileId === getActiveProfileId()) {

    refreshClock({

      reason,

      force: true

    });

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

    const current = getTimeSettings(profileId);

    const next = normalizeSettings({

      ...current,

      ...changes,

      schemaVersion: SCHEMA_VERSION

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

  initialize: initializeTime,

  reload: reloadTimeSettings,

  getDefaults: getDefaultTimeSettings,

  getSettings: getTimeSettings,

  updateSettings: updateTimeSettings,

  resetSettings: resetTimeSettings,

  normalizeTimeZone,

  isValidTimeZone,

  getDeviceTimeZone,

  getEffectiveTimeZone,

  getDefaultEventTimeZone,

  getTimeZoneLabel,

  getSupportedTimeZones,

  searchTimeZones,

  setAutomaticTimeZone,

  setManualTimeZone,

  setLocalEventTimeZone,

  setDefaultEventTimeZone,

  getTimeFormat,

  setTimeFormat,

  getZonedDateTime,

  getTimeZoneOffset,

  formatUTCOffset,

  getPossibleTimestamps,

  inspectZonedDateTime,

  zonedDateTimeToTimestamp,

  convertTimeZone,

  getLocalDate,

  getLocalTime,

  getLocalDateTime,

  formatTime,

  formatDateTime,

  getSystemDate,

  refreshClock,

  startMonitoring: startTimeMonitoring,

  stopMonitoring: stopTimeMonitoring

});

export default timeManager;
