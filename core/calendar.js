
// ==================================================
// DUAL. — Calendar Management System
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

import { normalizeHex } from "./colors.js";

import {
  getEffectiveTimeZone,
  getDefaultEventTimeZone,
  normalizeTimeZone,
  zonedDateTimeToTimestamp,
  getZonedDateTime,
  getTimeZoneLabel
} from "./time.js";

// --------------------------------------------------
// Configuration
// --------------------------------------------------

const STORAGE_KEY = "calendar/events";
const SCHEMA_VERSION = 1;
const SHARED_SCOPE = "shared";
const DAY_MS = 86400000;

export const CALENDAR_CONFIG = Object.freeze({
  maxEventsPerScope: 10000,
  maxTitleLength: 160,
  maxDescriptionLength: 10000,
  maxCategoryLength: 80,
  defaultUpcomingLimit: 20,
  weekStartsOn: 1,
  locale: "ru-RU"
});

export const EVENT_REPEAT = Object.freeze({
  NONE: "none",
  YEARLY: "yearly"
});

export const EVENT_VISIBILITY = Object.freeze({
  PRIVATE: "private",
  PUBLIC: "public"
});

export const EVENT_COLOR = Object.freeze({
  PRIMARY: "primary",
  ACCENT: "accent",
  SECONDARY: "secondary",
  TERTIARY: "tertiary"
});

export const EVENT_CATEGORY = Object.freeze({
  GENERAL: "general",
  BIRTHDAY: "birthday",
  HOLIDAY: "holiday",
  SCHOOL: "school",
  WORK: "work",
  STORE: "store",
  DEADLINE: "deadline",
  PERSONAL: "personal",
  OTHER: "other"
});

// --------------------------------------------------
// State
// --------------------------------------------------

const libraries = new Map();
const queues = new Map();
const selections = new Map();
const widgetMonths = new Map();
const upcomingSelections = new Map();

let initialized = false;
let initializationPromise = null;

// --------------------------------------------------
// Errors
// --------------------------------------------------

export class CalendarError extends Error {

  constructor(message, code = "CALENDAR_ERROR") {

    super(message);

    this.name = "CalendarError";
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
    throw new CalendarError(
      `Invalid calendar profile: ${profileId}`,
      "INVALID_PROFILE"
    );
  }

  return profileId;

}

function validateScope(scope) {

  return scope === SHARED_SCOPE
    ? scope
    : validateProfile(scope);

}

function normalizeText(
  value,
  maxLength,
  field,
  required = false
) {

  if (value == null && !required) {
    return "";
  }

  if (typeof value !== "string") {
    throw new CalendarError(
      `Invalid ${field}.`,
      "INVALID_TEXT"
    );
  }

  const text = value.trim();

  if (
    (required && !text) ||
    text.length > maxLength
  ) {
    throw new CalendarError(
      `Invalid ${field} length.`,
      "INVALID_TEXT"
    );
  }

  return text;

}

function pad(value) {
  return String(value).padStart(2, "0");
}

// --------------------------------------------------
// Date utilities
// --------------------------------------------------

export function isValidDate(value) {

  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value)
  ) {
    return false;
  }

  const [year, month, day] =
    value.split("-").map(Number);

  if (
    year < 1000 ||
    year > 9999 ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31
  ) {
    return false;
  }

  const date = new Date(
    Date.UTC(year, month - 1, day)
  );

  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );

}

export function normalizeDate(value) {

  if (!isValidDate(value)) {
    throw new CalendarError(
      `Invalid calendar date: ${value}`,
      "INVALID_DATE"
    );
  }

  return value;

}

export function getToday(
  date = new Date(),
  timeZone = getEffectiveTimeZone()
) {

  if (
    !(date instanceof Date) ||
    !Number.isFinite(date.getTime())
  ) {
    throw new CalendarError(
      "Invalid date object.",
      "INVALID_DATE"
    );
  }

  return normalizeDate(
    getZonedDateTime(
      date.getTime(),
      timeZone
    ).date
  );

}

function dateToUTC(value) {

  const [year, month, day] =
    normalizeDate(value)
      .split("-")
      .map(Number);

  return Date.UTC(year, month - 1, day);

}

function utcToDate(value) {

  const date = new Date(value);

  return normalizeDate([
    date.getUTCFullYear(),
    pad(date.getUTCMonth() + 1),
    pad(date.getUTCDate())
  ].join("-"));

}

export function addDays(date, amount) {

  if (!Number.isInteger(amount)) {
    throw new CalendarError(
      "Invalid day offset.",
      "INVALID_OFFSET"
    );
  }

  return utcToDate(
    dateToUTC(date) + amount * DAY_MS
  );

}

export function daysBetween(from, to) {

  return Math.round(
    (dateToUTC(to) - dateToUTC(from)) /
    DAY_MS
  );

}

function validateMonth(year, month) {

  if (
    !Number.isInteger(year) ||
    year < 1000 ||
    year > 9999 ||
    !Number.isInteger(month) ||
    month < 1 ||
    month > 12
  ) {
    throw new CalendarError(
      "Invalid calendar month.",
      "INVALID_MONTH"
    );
  }

}

export function getDaysInMonth(year, month) {

  validateMonth(year, month);

  return new Date(
    Date.UTC(year, month, 0)
  ).getUTCDate();

}

export function getCurrentMonth(
  date = new Date(),
  timeZone = getEffectiveTimeZone()
) {

  const [year, month] =
    getToday(date, timeZone)
      .split("-")
      .map(Number);

  return { year, month };

}

export function shiftMonth(year, month, amount) {

  validateMonth(year, month);

  if (!Number.isInteger(amount)) {
    throw new CalendarError(
      "Invalid month offset.",
      "INVALID_OFFSET"
    );
  }

  const date = new Date(
    Date.UTC(year, month - 1 + amount, 1)
  );

  const result = {
    year: date.getUTCFullYear(),
    month: date.getUTCMonth() + 1
  };

  validateMonth(result.year, result.month);

  return result;

}

export function getMonthLabel(
  year,
  month,
  locale = CALENDAR_CONFIG.locale
) {

  validateMonth(year, month);

  return new Intl.DateTimeFormat(locale, {
    month: "long",
    timeZone: "UTC"
  }).format(
    new Date(Date.UTC(year, month - 1, 1))
  );

}

export function formatCalendarDate(
  date,
  {
    locale = CALENDAR_CONFIG.locale,
    includeYear = false,
    includeWeekday = false
  } = {}
) {

  const options = {
    day: "numeric",
    month: "long",
    timeZone: "UTC"
  };

  if (includeYear) {
    options.year = "numeric";
  }

  if (includeWeekday) {
    options.weekday = "long";
  }

  return new Intl.DateTimeFormat(
    locale,
    options
  ).format(new Date(dateToUTC(date)));

}

// --------------------------------------------------
// Time utilities
// --------------------------------------------------

function normalizeTime(value) {

  if (value == null || value === "") {
    return null;
  }

  if (
    typeof value !== "string" ||
    !/^([01]\d|2[0-3]):[0-5]\d$/.test(value)
  ) {
    throw new CalendarError(
      "Invalid event time.",
      "INVALID_TIME"
    );
  }

  return value;

}

function normalizeTimestamp(value) {

  if (
    typeof value !== "string" ||
    !Number.isFinite(Date.parse(value))
  ) {
    throw new CalendarError(
      "Invalid record timestamp.",
      "INVALID_TIMESTAMP"
    );
  }

  return new Date(value).toISOString();

}

function normalizeDisambiguation(value) {

  const result = value ?? "earlier";

  if (!["earlier", "later"].includes(result)) {
    throw new CalendarError(
      "Invalid time disambiguation.",
      "INVALID_DISAMBIGUATION"
    );
  }

  return result;

}

// --------------------------------------------------
// Event validation
// --------------------------------------------------

function normalizeRepeat(value) {

  const repeat = value ?? EVENT_REPEAT.NONE;

  if (!Object.values(EVENT_REPEAT).includes(repeat)) {
    throw new CalendarError(
      "Unsupported event recurrence.",
      "INVALID_REPEAT"
    );
  }

  return repeat;

}

function normalizeVisibility(value) {

  const visibility =
    value ?? EVENT_VISIBILITY.PRIVATE;

  if (
    !Object.values(EVENT_VISIBILITY)
      .includes(visibility)
  ) {
    throw new CalendarError(
      "Invalid event visibility.",
      "INVALID_VISIBILITY"
    );
  }

  return visibility;

}

function normalizeEventColor(value) {

  const color = value ?? EVENT_COLOR.PRIMARY;

  if (Object.values(EVENT_COLOR).includes(color)) {
    return color;
  }

  return normalizeHex(color);

}

function validateEventId(value) {

  if (
    typeof value !== "string" ||
    !/^event-[a-zA-Z0-9-]+$/.test(value)
  ) {
    throw new CalendarError(
      "Invalid event ID.",
      "INVALID_EVENT_ID"
    );
  }

  return value;

}

function normalizeEvent(value, scope) {

  validateScope(scope);

  const startDate =
    normalizeDate(value?.startDate);

  const endDate =
    normalizeDate(value?.endDate ?? startDate);

  if (endDate < startDate) {
    throw new CalendarError(
      "Event end date precedes its start.",
      "INVALID_DATE_RANGE"
    );
  }

  const allDay = value.allDay ?? true;

  if (typeof allDay !== "boolean") {
    throw new CalendarError(
      "Invalid all-day setting.",
      "INVALID_ALL_DAY"
    );
  }

  const startTime = allDay
    ? null
    : normalizeTime(value.startTime);

  const endTime = allDay
    ? null
    : normalizeTime(value.endTime);

  if (!allDay && !startTime) {
    throw new CalendarError(
      "Timed events require a start time.",
      "START_TIME_REQUIRED"
    );
  }

  // Legacy timed events without a timezone
  // remain floating local-time events until edited.

  const timeZone = allDay
    ? null
    : value.timeZone == null
      ? null
      : normalizeTimeZone(value.timeZone);

  const startDisambiguation =
    normalizeDisambiguation(
      value.startDisambiguation
    );

  const endDisambiguation =
    normalizeDisambiguation(
      value.endDisambiguation
    );

  if (
    !allDay &&
    endDate !== startDate &&
    !endTime
  ) {
    throw new CalendarError(
      "Multi-day timed events require an end time.",
      "END_TIME_REQUIRED"
    );
  }

  if (!allDay && timeZone) {

    const startTimestamp =
      zonedDateTimeToTimestamp(
        startDate,
        startTime,
        timeZone,
        {
          disambiguation: startDisambiguation
        }
      );

    if (endTime) {

      const endTimestamp =
        zonedDateTimeToTimestamp(
          endDate,
          endTime,
          timeZone,
          {
            disambiguation: endDisambiguation
          }
        );

      if (endTimestamp < startTimestamp) {
        throw new CalendarError(
          "Event end precedes its start.",
          "INVALID_TIME_RANGE"
        );
      }

    }

  } else if (
    !allDay &&
    startDate === endDate &&
    endTime &&
    endTime < startTime
  ) {
    throw new CalendarError(
      "Event end time precedes its start.",
      "INVALID_TIME_RANGE"
    );
  }

  const repeat = normalizeRepeat(value.repeat);

  if (
    repeat === EVENT_REPEAT.YEARLY &&
    startDate !== endDate
  ) {
    throw new CalendarError(
      "Yearly events must use a single date.",
      "INVALID_RECURRING_RANGE"
    );
  }

  const now = new Date().toISOString();

  return {
    id: validateEventId(value.id),
    profileId: scope,

    title: normalizeText(
      value.title,
      CALENDAR_CONFIG.maxTitleLength,
      "event title",
      true
    ),

    description: normalizeText(
      value.description,
      CALENDAR_CONFIG.maxDescriptionLength,
      "event description"
    ),

    category: normalizeText(
      value.category ?? EVENT_CATEGORY.GENERAL,
      CALENDAR_CONFIG.maxCategoryLength,
      "event category",
      true
    ),

    color: normalizeEventColor(value.color),

    visibility:
      normalizeVisibility(value.visibility),

    startDate,
    endDate,
    allDay,
    startTime,
    endTime,
    timeZone,

    startDisambiguation,
    endDisambiguation,

    repeat,

    createdAt: normalizeTimestamp(
      value.createdAt ?? now
    ),

    updatedAt: normalizeTimestamp(
      value.updatedAt ?? now
    )
  };

}

// --------------------------------------------------
// Library validation
// --------------------------------------------------

function createEmptyLibrary() {

  return {
    schemaVersion: SCHEMA_VERSION,
    events: []
  };

}

function normalizeLibrary(value, scope) {

  if (value == null) {
    return createEmptyLibrary();
  }

  if (
    value.schemaVersion !== SCHEMA_VERSION ||
    !Array.isArray(value.events)
  ) {
    throw new CalendarError(
      "Unsupported calendar data format.",
      "INVALID_SCHEMA"
    );
  }

  if (
    value.events.length >
    CALENDAR_CONFIG.maxEventsPerScope
  ) {
    throw new CalendarError(
      "Calendar event limit exceeded.",
      "EVENT_LIMIT"
    );
  }

  const events = value.events.map(
    event => normalizeEvent(event, scope)
  );

  const ids = new Set(
    events.map(event => event.id)
  );

  if (ids.size !== events.length) {
    throw new CalendarError(
      "Duplicate calendar event IDs.",
      "DUPLICATE_EVENT"
    );
  }

  return {
    schemaVersion: SCHEMA_VERSION,
    events
  };

}

// --------------------------------------------------
// Storage
// --------------------------------------------------

async function loadLibrary(scope) {

  validateScope(scope);

  const saved = await storage.read(
    STORAGE_KEY,
    {
      provider: "local",
      scope,
      fallback: null
    }
  );

  const library =
    normalizeLibrary(saved, scope);

  libraries.set(scope, library);

  return clone(library);

}

function requireLibrary(scope) {

  validateScope(scope);

  const library = libraries.get(scope);

  if (!library) {
    throw new CalendarError(
      "Calendar is not initialized.",
      "NOT_INITIALIZED"
    );
  }

  return library;

}

async function saveLibrary(scope, library) {

  const normalized =
    normalizeLibrary(library, scope);

  await storage.write(
    STORAGE_KEY,
    normalized,
    {
      provider: "local",
      scope,
      schemaVersion: SCHEMA_VERSION
    }
  );

  libraries.set(scope, normalized);

  return clone(normalized);

}

// --------------------------------------------------
// Serialized writes
// --------------------------------------------------

function enqueue(scope, operation) {

  validateScope(scope);

  const previous =
    queues.get(scope) || Promise.resolve();

  const result = previous.then(async () => {

    await initializeCalendar();

    return operation();

  });

  queues.set(
    scope,
    result.catch(() => {})
  );

  return result;

}

// --------------------------------------------------
// Initialization
// --------------------------------------------------

export async function initializeCalendar() {

  if (initialized) {
    return getEvents();
  }

  if (!initializationPromise) {

    initializationPromise = (async () => {

      for (const scope of [
        "ananel",
        "milena",
        SHARED_SCOPE
      ]) {
        await loadLibrary(scope);
      }

      initialized = true;

      return getEvents();

    })().finally(() => {
      initializationPromise = null;
    });

  }

  return initializationPromise;

}

// --------------------------------------------------
// Event lookup
// --------------------------------------------------

function compareEvents(a, b) {

  return (
    a.startDate.localeCompare(b.startDate) ||

    (a.startTime || "")
      .localeCompare(b.startTime || "") ||

    a.createdAt.localeCompare(b.createdAt) ||

    a.profileId.localeCompare(b.profileId) ||

    a.id.localeCompare(b.id)
  );

}

function compareOccurrences(a, b) {

  return (
    a.localStartDate.localeCompare(
      b.localStartDate
    ) ||

    (a.localStartTime || "")
      .localeCompare(b.localStartTime || "") ||

    (
      (a.startTimestamp ?? 0) -
      (b.startTimestamp ?? 0)
    ) ||

    compareEvents(a, b)
  );

}

export function getEvents({
  profileId = getActiveProfileId(),
  includeShared = true,
  category = null,
  visibility = null,
  search = ""
} = {}) {

  const scopes =
    profileId === "all"

      ? [
          "ananel",
          "milena",
          ...(includeShared ? [SHARED_SCOPE] : [])
        ]

      : profileId === SHARED_SCOPE

        ? [SHARED_SCOPE]

        : [
            validateProfile(profileId),
            ...(includeShared ? [SHARED_SCOPE] : [])
          ];

  const query = String(search)
    .normalize("NFKC")
    .trim()
    .toLocaleLowerCase("ru-RU");

  return scopes

    .flatMap(scope =>
      requireLibrary(scope).events
    )

    .filter(event =>
      category === null ||
      event.category === category
    )

    .filter(event =>
      visibility === null ||
      event.visibility === visibility
    )

    .filter(event => {

      if (!query) {
        return true;
      }

      const text = [
        event.title,
        event.description,
        event.category
      ].join(" ")
        .normalize("NFKC")
        .toLocaleLowerCase("ru-RU");

      return query
        .split(/\s+/)
        .every(term => text.includes(term));

    })

    .sort(compareEvents)
    .map(clone);

}

export function getEvent(
  eventId,
  {
    profileId = getActiveProfileId(),
    includeShared = true,
    eventScope = null
  } = {}
) {

  return getEvents({
    profileId,
    includeShared
  }).find(event =>

    event.id === eventId &&

    (
      eventScope === null ||
      event.profileId === eventScope
    )

  ) || null;

}

function requireEventInScope(eventId, scope) {

  const library = requireLibrary(scope);

  const event = library.events.find(
    item => item.id === eventId
  );

  if (!event) {
    throw new CalendarError(
      `Calendar event not found: ${eventId}`,
      "EVENT_NOT_FOUND"
    );
  }

  return event;

}

// --------------------------------------------------
// Yearly recurrence
// --------------------------------------------------

function getYearlyDate(event, year) {

  const [, month, day] =
    event.startDate.split("-").map(Number);

  const validDay = Math.min(
    day,
    getDaysInMonth(year, month)
  );

  return [
    year,
    pad(month),
    pad(validDay)
  ].join("-");

}

// --------------------------------------------------
// Timezone-aware occurrences
// --------------------------------------------------

function createOccurrence(
  event,
  startDate,
  endDate = startDate,
  displayTimeZone = getEffectiveTimeZone()
) {

  const occurrence = {

    ...clone(event),

    eventId: event.id,

    occurrenceId:
      `${event.profileId}:${event.id}@${startDate}`,

    originalStartDate: event.startDate,
    originalEndDate: event.endDate,

    startDate,
    endDate,

    sourceStartDate: startDate,
    sourceEndDate: endDate,

    sourceStartTime: event.startTime,
    sourceEndTime: event.endTime,

    sourceTimeZone: event.timeZone,

    displayTimeZone,

    localStartDate: startDate,
    localEndDate: endDate,

    localStartTime: event.startTime,
    localEndTime: event.endTime,

    startTimestamp: null,
    endTimestamp: null,

    hasDifferentTimeZone: false,
    hasDifferentLocalTime: false,
    hasDifferentLocalDate: false,

    floatingTime:
      !event.allDay && !event.timeZone,

    timeResolutionError: null

  };

  // All-day events always retain their dates.

  if (event.allDay) {
    return occurrence;
  }

  // Legacy floating events use the current
  // display timezone without changing their data.

  const sourceZone =
    event.timeZone || displayTimeZone;

  try {

    const startTimestamp =
      zonedDateTimeToTimestamp(
        startDate,
        event.startTime,
        sourceZone,
        {
          disambiguation:
            event.startDisambiguation
        }
      );

    const endTimestamp = event.endTime

      ? zonedDateTimeToTimestamp(
          endDate,
          event.endTime,
          sourceZone,
          {
            disambiguation:
              event.endDisambiguation
          }
        )

      : startTimestamp;

    if (endTimestamp < startTimestamp) {
      throw new CalendarError(
        "Occurrence end precedes its start.",
        "INVALID_TIME_RANGE"
      );
    }

    const localStart = getZonedDateTime(
      startTimestamp,
      displayTimeZone
    );

    const localEnd = getZonedDateTime(
      endTimestamp,
      displayTimeZone
    );

    occurrence.startTimestamp = startTimestamp;
    occurrence.endTimestamp = endTimestamp;

    occurrence.localStartDate = localStart.date;
    occurrence.localEndDate = localEnd.date;

    occurrence.localStartTime = localStart.time;

    occurrence.localEndTime = event.endTime
      ? localEnd.time
      : null;

    occurrence.hasDifferentTimeZone =
      Boolean(event.timeZone) &&
      event.timeZone !== displayTimeZone;

    occurrence.hasDifferentLocalDate =

      localStart.date !== startDate ||

      localEnd.date !== endDate;

    occurrence.hasDifferentLocalTime =

      localStart.time !== event.startTime ||

      (
        Boolean(event.endTime) &&
        localEnd.time !== event.endTime
      );

  } catch (error) {

    // A yearly occurrence may fall into a DST gap.
    // Preserve the event and expose the error
    // instead of silently shifting its time.

    occurrence.timeResolutionError = {

      code: error.code || "TIME_RESOLUTION_ERROR",

      message: error.message

    };

  }

  return occurrence;

}

// --------------------------------------------------
// Display information
// --------------------------------------------------

export function getEventDisplay(
  event,
  {
    displayTimeZone = getEffectiveTimeZone()
  } = {}
) {

  if (!event) {
    return null;
  }

  const occurrence = createOccurrence(
    event,
    event.startDate,
    event.endDate,
    displayTimeZone
  );

  if (occurrence.allDay) {

    return {

      ...occurrence,

      primaryTime: null,
      secondaryTime: null,

      primaryDate: occurrence.localStartDate,
      secondaryDate: null,

      primaryTimeZoneLabel: null,
      secondaryTimeZoneLabel: null,

      showSecondaryTime: false,

      timeLabel: "Весь день"

    };

  }

  if (occurrence.timeResolutionError) {

    return {

      ...occurrence,

      primaryTime: null,

      secondaryTime: occurrence.sourceStartTime,

      primaryDate: null,

      secondaryDate: occurrence.sourceStartDate,

      primaryTimeZoneLabel: null,

      secondaryTimeZoneLabel:
        occurrence.sourceTimeZone
          ? getTimeZoneLabel(
              occurrence.sourceTimeZone
            )
          : null,

      showSecondaryTime: true,

      timeLabel: "Уточнить время события"

    };

  }

  const showSecondaryTime =

    occurrence.hasDifferentLocalTime ||

    occurrence.hasDifferentLocalDate;

  return {

    ...occurrence,

    primaryTime: occurrence.localStartTime,

    primaryEndTime: occurrence.localEndTime,

    primaryDate: occurrence.localStartDate,

    primaryEndDate: occurrence.localEndDate,

    primaryTimeZoneLabel:
      getTimeZoneLabel(displayTimeZone),

    secondaryTime: showSecondaryTime
      ? occurrence.sourceStartTime
      : null,

    secondaryEndTime: showSecondaryTime
      ? occurrence.sourceEndTime
      : null,

    secondaryDate: showSecondaryTime
      ? occurrence.sourceStartDate
      : null,

    secondaryEndDate: showSecondaryTime
      ? occurrence.sourceEndDate
      : null,

    secondaryTimeZoneLabel:
      showSecondaryTime &&
      occurrence.sourceTimeZone

        ? getTimeZoneLabel(
            occurrence.sourceTimeZone
          )

        : null,

    showSecondaryTime,

    timeLabel: occurrence.localStartTime

  };

}

// --------------------------------------------------
// Date range matching
// --------------------------------------------------

function overlapsRange(
  startDate,
  endDate,
  from,
  to
) {

  return (
    startDate <= to &&
    endDate >= from
  );

}

function occurrenceOverlaps(
  occurrence,
  from,
  to
) {

  return overlapsRange(
    occurrence.localStartDate,
    occurrence.localEndDate,
    from,
    to
  );

}

function getOccurrencesInRange(
  event,
  from,
  to,
  displayTimeZone
) {

  if (event.repeat === EVENT_REPEAT.NONE) {

    const occurrence = createOccurrence(
      event,
      event.startDate,
      event.endDate,
      displayTimeZone
    );

    return occurrenceOverlaps(
      occurrence,
      from,
      to
    )
      ? [occurrence]
      : [];

  }

  // Include adjacent years to account for
  // timezone shifts around New Year's Day.

  const firstYear = Math.max(
    1000,
    Number(from.slice(0, 4)) - 1
  );

  const lastYear = Math.min(
    9999,
    Number(to.slice(0, 4)) + 1
  );

  const originalYear =
    Number(event.startDate.slice(0, 4));

  const occurrences = [];

  for (
    let year = Math.max(firstYear, originalYear);
    year <= lastYear;
    year++
  ) {

    const date = getYearlyDate(event, year);

    if (date < event.startDate) {
      continue;
    }

    const occurrence = createOccurrence(
      event,
      date,
      date,
      displayTimeZone
    );

    if (occurrenceOverlaps(
      occurrence,
      from,
      to
    )) {
      occurrences.push(occurrence);
    }

  }

  return occurrences;

}

// --------------------------------------------------
// Events by date and range
// --------------------------------------------------

export function getEventsInRange(
  from,
  to,
  {
    profileId = getActiveProfileId(),
    displayTimeZone = getEffectiveTimeZone(
      isValidProfile(profileId)
        ? profileId
        : getActiveProfileId()
    ),
    ...options
  } = {}
) {

  normalizeDate(from);
  normalizeDate(to);

  if (to < from) {
    throw new CalendarError(
      "Invalid calendar range.",
      "INVALID_DATE_RANGE"
    );
  }

  return getEvents({
    ...options,
    profileId
  })

    .flatMap(event =>
      getOccurrencesInRange(
        event,
        from,
        to,
        displayTimeZone
      )
    )

    .sort(compareOccurrences);

}

export function getEventsForDate(
  date,
  options = {}
) {

  return getEventsInRange(
    date,
    date,
    options
  );

}

export function getEventsForMonth(
  year,
  month,
  options = {}
) {

  validateMonth(year, month);

  const prefix = `${year}-${pad(month)}`;

  return getEventsInRange(
    `${prefix}-01`,
    `${prefix}-${pad(
      getDaysInMonth(year, month)
    )}`,
    options
  );

}

// --------------------------------------------------
// Calendar grid
// --------------------------------------------------

export function getMonthGrid(
  year,
  month,
  {
    profileId = getActiveProfileId(),
    includeShared = true,
    displayTimeZone = getEffectiveTimeZone(profileId),
    today = getToday(
      new Date(),
      displayTimeZone
    ),
    fixedWeeks = true
  } = {}
) {

  validateMonth(year, month);
  normalizeDate(today);

  const firstDate =
    `${year}-${pad(month)}-01`;

  const weekday = new Date(
    dateToUTC(firstDate)
  ).getUTCDay();

  const offset = (weekday + 6) % 7;

  const gridStart = addDays(
    firstDate,
    -offset
  );

  const daysInMonth =
    getDaysInMonth(year, month);

  const cellCount = fixedWeeks

    ? 42

    : Math.ceil(
        (offset + daysInMonth) / 7
      ) * 7;

  const gridEnd = addDays(
    gridStart,
    cellCount - 1
  );

  const events = getEventsInRange(
    gridStart,
    gridEnd,
    {
      profileId,
      includeShared,
      displayTimeZone
    }
  );

  const cells = [];

  for (let index = 0; index < cellCount; index++) {

    const date = addDays(gridStart, index);

    const [cellYear, cellMonth, day] =
      date.split("-").map(Number);

    const dayEvents = events.filter(
      event => occurrenceOverlaps(
        event,
        date,
        date
      )
    );

    cells.push({

      date,

      year: cellYear,
      month: cellMonth,
      day,

      weekday: index % 7,

      isCurrentMonth:
        cellYear === year &&
        cellMonth === month,

      isToday: date === today,

      isWeekend: index % 7 >= 5,

      hasEvents: dayEvents.length > 0,

      eventCount: dayEvents.length,

      events: dayEvents.map(clone),

      colors: [
        ...new Set(
          dayEvents.map(event => event.color)
        )
      ]

    });

  }

  const weeks = [];

  for (
    let index = 0;
    index < cells.length;
    index += 7
  ) {
    weeks.push(
      cells.slice(index, index + 7)
    );
  }

  return {

    year,
    month,

    label: getMonthLabel(year, month),

    weekdays: [
      "Пн", "Вт", "Ср", "Чт",
      "Пт", "Сб", "Вс"
    ],

    displayTimeZone,

    startDate: gridStart,
    endDate: gridEnd,

    cells,
    weeks

  };

}

// --------------------------------------------------
// Countdown
// --------------------------------------------------

function pluralDays(value) {

  const number = Math.abs(value);

  const lastTwo = number % 100;
  const last = number % 10;

  if (lastTwo >= 11 && lastTwo <= 14) {
    return "дней";
  }

  if (last === 1) {
    return "день";
  }

  if (last >= 2 && last <= 4) {
    return "дня";
  }

  return "дней";

}

export function getCountdown(
  date,
  {
    from = getToday(),
    endDate = date
  } = {}
) {

  normalizeDate(date);
  normalizeDate(from);
  normalizeDate(endDate);

  if (endDate < date) {
    throw new CalendarError(
      "Invalid countdown range.",
      "INVALID_DATE_RANGE"
    );
  }

  const days = daysBetween(from, date);

  if (date < from && endDate >= from) {
    return {
      days,
      status: "ongoing",
      label: "Уже идёт"
    };
  }

  if (days === 0) {
    return {
      days,
      status: "today",
      label: "Сегодня"
    };
  }

  if (days === 1) {
    return {
      days,
      status: "upcoming",
      label: "Завтра"
    };
  }

  if (days === -1) {
    return {
      days,
      status: "past",
      label: "Вчера"
    };
  }

  if (days > 0) {
    return {
      days,
      status: "upcoming",
      label: `Через ${days} ${pluralDays(days)}`
    };
  }

  return {
    days,
    status: "past",
    label:
      `${Math.abs(days)} ${pluralDays(days)} назад`
  };

}

// --------------------------------------------------
// Event status
// --------------------------------------------------

export function getEventStatus(
  occurrence,
  {
    now = new Date(),
    displayTimeZone = getEffectiveTimeZone()
  } = {}
) {

  const timestamp = now.getTime();

  const today = getToday(
    now,
    displayTimeZone
  );

  if (occurrence.timeResolutionError) {
    return "unresolved";
  }

  if (occurrence.allDay) {

    if (occurrence.localEndDate < today) {
      return "past";
    }

    if (occurrence.localStartDate > today) {
      return "upcoming";
    }

    return "ongoing";

  }

  if (occurrence.startTimestamp > timestamp) {
    return "upcoming";
  }

  if (occurrence.endTimestamp >= timestamp) {
    return "ongoing";
  }

  return "past";

}

// --------------------------------------------------
// Upcoming events
// --------------------------------------------------

function isUpcomingOccurrence(
  occurrence,
  from,
  nowTimestamp
) {

  if (occurrence.localEndDate < from) {
    return false;
  }

  if (
    occurrence.allDay ||
    occurrence.timeResolutionError ||
    nowTimestamp === null
  ) {
    return true;
  }

  return occurrence.endTimestamp >= nowTimestamp;

}

function getNextOccurrence(
  event,
  from,
  displayTimeZone,
  nowTimestamp
) {

  if (event.repeat === EVENT_REPEAT.NONE) {

    const occurrence = createOccurrence(
      event,
      event.startDate,
      event.endDate,
      displayTimeZone
    );

    return isUpcomingOccurrence(
      occurrence,
      from,
      nowTimestamp
    )
      ? occurrence
      : null;

  }

  const originalYear =
    Number(event.startDate.slice(0, 4));

  const firstYear = Math.max(
    originalYear,
    Number(from.slice(0, 4)) - 1
  );

  const lastYear = Math.min(
    9999,
    Math.max(
      originalYear,
      Number(from.slice(0, 4)) + 2
    )
  );

  for (
    let year = firstYear;
    year <= lastYear;
    year++
  ) {

    const date = getYearlyDate(event, year);

    const occurrence = createOccurrence(
      event,
      date,
      date,
      displayTimeZone
    );

    if (isUpcomingOccurrence(
      occurrence,
      from,
      nowTimestamp
    )) {
      return occurrence;
    }

  }

  return null;

}

export function getUpcomingEvents({
  profileId = getActiveProfileId(),
  includeShared = true,
  displayTimeZone = getEffectiveTimeZone(profileId),
  now = new Date(),
  from = getToday(now, displayTimeZone),
  includeOngoing = true,
  limit = CALENDAR_CONFIG.defaultUpcomingLimit
} = {}) {

  normalizeDate(from);

  if (
    limit !== null &&
    (!Number.isInteger(limit) || limit < 0)
  ) {
    throw new CalendarError(
      "Invalid upcoming event limit.",
      "INVALID_LIMIT"
    );
  }

  const today = getToday(now, displayTimeZone);

  const nowTimestamp =
    from === today ? now.getTime() : null;

  const events = getEvents({
    profileId,
    includeShared
  })

    .map(event =>
      getNextOccurrence(
        event,
        from,
        displayTimeZone,
        nowTimestamp
      )
    )

    .filter(Boolean)

    .filter(event => {

      if (includeOngoing) {
        return true;
      }

      if (event.localStartDate < from) {
        return false;
      }

      if (
        nowTimestamp !== null &&
        !event.allDay &&
        !event.timeResolutionError
      ) {
        return event.startTimestamp >= nowTimestamp;
      }

      return true;

    })

    .sort((a, b) => {

      const aDate = a.localStartDate < from
        ? from
        : a.localStartDate;

      const bDate = b.localStartDate < from
        ? from
        : b.localStartDate;

      return (
        aDate.localeCompare(bDate) ||
        compareOccurrences(a, b)
      );

    })

    .map(event => {

      const countdown = getCountdown(
        event.localStartDate,
        {
          from,
          endDate: event.localEndDate
        }
      );

      const status = getEventStatus(
        event,
        {
          now,
          displayTimeZone
        }
      );

      if (
        from === today &&
        !event.allDay &&
        status === "ongoing"
      ) {
        countdown.status = "ongoing";
        countdown.label = "Уже идёт";
      }

      return {

        ...event,

        countdown,
        status,

        display: getEventDisplay(
          event,
          { displayTimeZone }
        )

      };

    });

  return limit === null
    ? events
    : events.slice(0, limit);

}

export function getNextEvent(options = {}) {

  return getUpcomingEvents({
    ...options,
    limit: 1
  })[0] || null;

}

// --------------------------------------------------
// System events
// --------------------------------------------------

function emitCalendarChanged(
  scope,
  reason,
  event = null
) {

  if (scope === SHARED_SCOPE) {
    upcomingSelections.clear();
  } else {
    upcomingSelections.delete(scope);
  }

  emit(EVENTS.CALENDAR_CHANGED, {
    profileId: scope,
    reason,
    event: event ? clone(event) : null
  });

  const activeProfileId =
    getActiveProfileId();

  if (
    scope === SHARED_SCOPE ||
    scope === activeProfileId
  ) {
    emitUpcomingChanged(
      activeProfileId,
      reason
    );
  }

}

// --------------------------------------------------
// Create event
// --------------------------------------------------

export function createEvent(
  value,
  {
    profileId = getActiveProfileId()
  } = {}
) {

  const scope = validateScope(profileId);

  return enqueue(scope, async () => {

    const library = clone(
      requireLibrary(scope)
    );

    const now = new Date().toISOString();

    const defaultProfile =
      scope === SHARED_SCOPE
        ? getActiveProfileId()
        : scope;

    const allDay = value.allDay ?? true;

    const timeZone = allDay

      ? null

      : value.timeZone ??
        getDefaultEventTimeZone(defaultProfile);

    const event = normalizeEvent({

      ...value,

      id: `event-${crypto.randomUUID()}`,

      allDay,
      timeZone,

      createdAt: now,
      updatedAt: now

    }, scope);

    library.events.push(event);

    await saveLibrary(scope, library);

    emitCalendarChanged(
      scope,
      "event-created",
      event
    );

    return clone(event);

  });

}

// --------------------------------------------------
// Update event
// --------------------------------------------------

export function updateEvent(
  eventId,
  changes,
  {
    profileId = getActiveProfileId()
  } = {}
) {

  const scope = validateScope(profileId);

  return enqueue(scope, async () => {

    const current = requireEventInScope(
      eventId,
      scope
    );

    const library = clone(
      requireLibrary(scope)
    );

    const index = library.events.findIndex(
      event => event.id === eventId
    );

    const merged = {

      ...current,
      ...changes,

      id: current.id,
      profileId: scope,

      createdAt: current.createdAt,
      updatedAt: new Date().toISOString()

    };

    if (
      changes.startDate !== undefined &&
      changes.endDate === undefined &&
      current.startDate === current.endDate
    ) {
      merged.endDate = changes.startDate;
    }

    if (merged.allDay) {

      merged.timeZone = null;
      merged.startTime = null;
      merged.endTime = null;

    } else if (!merged.timeZone) {

      const defaultProfile =
        scope === SHARED_SCOPE
          ? getActiveProfileId()
          : scope;

      merged.timeZone =
        getDefaultEventTimeZone(defaultProfile);

    }

    const updated = normalizeEvent(
      merged,
      scope
    );

    library.events[index] = updated;

    await saveLibrary(scope, library);

    emitCalendarChanged(
      scope,
      "event-updated",
      updated
    );

    return clone(updated);

  });

}

// --------------------------------------------------
// Duplicate event
// --------------------------------------------------

export function duplicateEvent(
  eventId,
  {
    profileId = getActiveProfileId(),
    startDate = null,
    title = null
  } = {}
) {

  const source = requireEventInScope(
    eventId,
    profileId
  );

  const duration = daysBetween(
    source.startDate,
    source.endDate
  );

  const date = startDate ?? source.startDate;

  return createEvent({

    ...source,

    title: title ?? source.title,

    startDate: date,

    endDate: addDays(date, duration)

  }, {
    profileId
  });

}

// --------------------------------------------------
// Delete event
// --------------------------------------------------

export function deleteEvent(
  eventId,
  {
    profileId = getActiveProfileId(),
    confirmed = false
  } = {}
) {

  const scope = validateScope(profileId);

  return enqueue(scope, async () => {

    if (confirmed !== true) {
      throw new CalendarError(
        "Event deletion requires confirmation.",
        "CONFIRMATION_REQUIRED"
      );
    }

    const library = clone(
      requireLibrary(scope)
    );

    const event = library.events.find(
      item => item.id === eventId
    );

    if (!event) {
      return false;
    }

    library.events = library.events.filter(
      item => item.id !== eventId
    );

    await saveLibrary(scope, library);

    for (const [profile, selection] of selections) {

      if (
        selection.eventId === eventId &&
        selection.eventScope === scope
      ) {

        selections.set(profile, {

          ...selection,

          eventId: null,
          eventScope: null,
          occurrenceDate: null

        });

      }

    }

    emitCalendarChanged(
      scope,
      "event-deleted",
      event
    );

    return true;

  });

}

// --------------------------------------------------
// Calendar widget month
// --------------------------------------------------

export function getWidgetMonth(
  profileId = getActiveProfileId()
) {

  validateProfile(profileId);

  return {
    ...(
      widgetMonths.get(profileId) ||
      getCurrentMonth(
  new Date(),
  getEffectiveTimeZone(profileId)
)
    )
  };

}

export function setWidgetMonth(
  year,
  month,
  profileId = getActiveProfileId()
) {

  validateProfile(profileId);
  validateMonth(year, month);

  const value = { year, month };

  widgetMonths.set(profileId, value);

  emit(EVENTS.CALENDAR_MONTH_CHANGED, {

    profileId,
    year,
    month,

    source: "widget"

  });

  return { ...value };

}

export function moveWidgetMonth(
  amount,
  profileId = getActiveProfileId()
) {

  const current = getWidgetMonth(profileId);

  const next = shiftMonth(
    current.year,
    current.month,
    amount
  );

  return setWidgetMonth(
    next.year,
    next.month,
    profileId
  );

}

export function resetWidgetMonth(
  profileId = getActiveProfileId()
) {

  const current = getCurrentMonth(
  new Date(),
  getEffectiveTimeZone(profileId)
);

  widgetMonths.delete(profileId);

  emit(EVENTS.CALENDAR_MONTH_CHANGED, {

    profileId,

    ...current,

    source: "widget"

  });

  return { ...current };

}

export function getWidgetGrid(
  profileId = getActiveProfileId()
) {

  const { year, month } =
    getWidgetMonth(profileId);

  return getMonthGrid(
    year,
    month,
    { profileId }
  );

}

// --------------------------------------------------
// Calendar application selection
// --------------------------------------------------

export function getCalendarSelection(
  profileId = getActiveProfileId()
) {

  validateProfile(profileId);

  return clone(
    selections.get(profileId) || {
      date: getToday(
        new Date(),
        getEffectiveTimeZone(profileId)
),
      eventId: null,
      eventScope: null,
      occurrenceDate: null
    }
  );

}

export function selectCalendarDate(
  date,
  {
    profileId = getActiveProfileId(),
    source = "calendar"
  } = {}
) {

  validateProfile(profileId);
  normalizeDate(date);

  const selection = {

    date,

    eventId: null,
    eventScope: null,
    occurrenceDate: null

  };

  selections.set(profileId, selection);

  emit(EVENTS.CALENDAR_DATE_SELECTED, {

    profileId,
    source,

    ...selection

  });

  return clone(selection);

}

export function selectCalendarEvent(
  eventId,
  {
    profileId = getActiveProfileId(),
    eventScope = null,
    occurrenceDate = null,
    source = "calendar",
    displayTimeZone = getEffectiveTimeZone(profileId)
  } = {}
) {

  validateProfile(profileId);

  const event = getEvent(
    eventId,
    {
      profileId,
      includeShared: true,
      eventScope
    }
  );

  if (!event) {
    throw new CalendarError(
      "Selected event is unavailable.",
      "EVENT_NOT_FOUND"
    );
  }

  const date = normalizeDate(
    occurrenceDate ?? event.startDate
  );

  let occurrence;

  if (event.repeat === EVENT_REPEAT.YEARLY) {

    const year = Number(date.slice(0, 4));

    if (
      date !== getYearlyDate(event, year) ||
      date < event.startDate
    ) {
      throw new CalendarError(
        "Invalid event occurrence.",
        "INVALID_OCCURRENCE"
      );
    }

    occurrence = createOccurrence(
      event,
      date,
      date,
      displayTimeZone
    );

  } else {

    if (
      date < event.startDate ||
      date > event.endDate
    ) {
      throw new CalendarError(
        "Invalid event occurrence.",
        "INVALID_OCCURRENCE"
      );
    }

    occurrence = createOccurrence(
      event,
      event.startDate,
      event.endDate,
      displayTimeZone
    );

  }

  const selection = {

    date: occurrence.localStartDate,

    eventId,

    eventScope: event.profileId,

    occurrenceDate: occurrence.sourceStartDate

  };

  selections.set(profileId, selection);

  emit(EVENTS.CALENDAR_EVENT_SELECTED, {

    profileId,
    source,

    ...selection,

    event: clone(event),

    occurrence: clone(occurrence)

  });

  return clone(selection);

}

// --------------------------------------------------
// Upcoming event ticket
// --------------------------------------------------

export function getUpcomingTicket(
  profileId = getActiveProfileId(),
  {
    displayTimeZone = getEffectiveTimeZone(profileId),
    now = new Date(),
    from = getToday(now, displayTimeZone)
  } = {}
) {

  validateProfile(profileId);

  const events = getUpcomingEvents({

    profileId,
    displayTimeZone,
    now,
    from,

    limit: null

  });

  if (!events.length) {
    return {
      event: null,
      index: 0,
      position: 0,
      total: 0
    };
  }

  const selectedId =
    upcomingSelections.get(profileId);

  const selectedIndex = events.findIndex(
    event => event.occurrenceId === selectedId
  );

  const index = Math.max(0, selectedIndex);

  return {

    event: clone(events[index]),

    index,

    position: index + 1,

    total: events.length

  };

}

function emitUpcomingChanged(
  profileId,
  reason
) {

  const ticket = getUpcomingTicket(profileId);

  emit(EVENTS.UPCOMING_EVENT_CHANGED, {

    profileId,
    reason,

    ...ticket

  });

  return ticket;

}

export function moveUpcomingTicket(
  amount,
  profileId = getActiveProfileId()
) {

  validateProfile(profileId);

  if (!Number.isInteger(amount)) {
    throw new CalendarError(
      "Invalid ticket offset.",
      "INVALID_OFFSET"
    );
  }

  const now = new Date();

  const events = getUpcomingEvents({

    profileId,
    now,

    limit: null

  });

  if (!events.length) {
    return getUpcomingTicket(profileId, { now });
  }

  const current = getUpcomingTicket(
    profileId,
    { now }
  );

  const index = (

    (
      (current.index + amount) %
      events.length
    ) +

    events.length

  ) % events.length;

  upcomingSelections.set(
    profileId,
    events[index].occurrenceId
  );

  return emitUpcomingChanged(
    profileId,
    "ticket-navigation"
  );

}

export function resetUpcomingTicket(
  profileId = getActiveProfileId()
) {

  validateProfile(profileId);

  upcomingSelections.delete(profileId);

  return emitUpcomingChanged(
    profileId,
    "ticket-reset"
  );

}

export function selectUpcomingEvent(
  profileId = getActiveProfileId()
) {

  const ticket = getUpcomingTicket(profileId);

  if (!ticket.event) {
    return null;
  }

  return selectCalendarEvent(
    ticket.event.eventId,
    {
      profileId,

      eventScope: ticket.event.profileId,

      occurrenceDate:
        ticket.event.sourceStartDate,

      source: "upcoming-ticket"
    }
  );

}

// --------------------------------------------------
// Cloud synchronization preparation
// --------------------------------------------------

export function reloadCalendar(
  scope = getActiveProfileId()
) {

  return enqueue(scope, async () => {

    const library = await loadLibrary(scope);

    emitCalendarChanged(
      scope,
      "library-reloaded"
    );

    return library;

  });

}

// --------------------------------------------------
// Backup and export
// --------------------------------------------------

export function exportCalendar(
  scope = getActiveProfileId()
) {

  validateScope(scope);

  const library = requireLibrary(scope);

  return JSON.stringify({

    format: "dual-calendar",

    version: 1,

    scope,

    exportedAt: new Date().toISOString(),

    events: clone(library.events)

  }, null, 2);

}

// --------------------------------------------------
// Import calendar backup
// --------------------------------------------------

export function importCalendar(
  value,
  {
    profileId = getActiveProfileId(),
    confirmed = false
  } = {}
) {

  const scope = validateScope(profileId);

  return enqueue(scope, async () => {

    if (confirmed !== true) {
      throw new CalendarError(
        "Calendar import requires confirmation.",
        "CONFIRMATION_REQUIRED"
      );
    }

    const data = typeof value === "string"
      ? JSON.parse(value)
      : value;

    if (
      data?.format !== "dual-calendar" ||
      data.version !== 1 ||
      !Array.isArray(data.events)
    ) {
      throw new CalendarError(
        "Unsupported calendar import.",
        "INVALID_IMPORT"
      );
    }

    const library = clone(
      requireLibrary(scope)
    );

    const existing = new Map(
      library.events.map(
        event => [event.id, event]
      )
    );

    let imported = 0;
    let skipped = 0;
    let conflicts = 0;

    for (const value of data.events) {

      const event = normalizeEvent({

        ...value,

        visibility: data.scope === scope
          ? value.visibility
          : EVENT_VISIBILITY.PRIVATE

      }, scope);

      const current = existing.get(event.id);

      if (current) {

        if (
          JSON.stringify(current) ===
          JSON.stringify(event)
        ) {
          skipped++;
          continue;
        }

        // Preserve conflicting versions.

        const copy = {

          ...event,

          id: `event-${crypto.randomUUID()}`,

          visibility: EVENT_VISIBILITY.PRIVATE

        };

        library.events.push(copy);

        existing.set(copy.id, copy);

        conflicts++;
        imported++;

        continue;

      }

      library.events.push(event);

      existing.set(event.id, event);

      imported++;

    }

    if (imported > 0) {

      await saveLibrary(scope, library);

      emitCalendarChanged(
        scope,
        "calendar-imported"
      );

    }

    return {
      imported,
      skipped,
      conflicts
    };

  });

}

// --------------------------------------------------
// Legacy clock event compatibility
// --------------------------------------------------

const lastCalendarClockObservations = new Map();

on("dual:profile-clock-changed", detail => {

  if (

    !initialized ||

    !isValidProfile(detail?.profileId) ||

    !Number.isFinite(detail.timestamp)

  ) {
    return;
  }

  lastCalendarClockObservations.set(

    detail.profileId,

    {

      timestamp: detail.timestamp,

      reason: detail.reason,

      changes: detail.changes

    }

  );

});

function isDuplicateCalendarClockEvent(
  detail,
  profileId,
  change
) {

  const observation =
    lastCalendarClockObservations.get(profileId);

  return Boolean(

    observation &&

    Number.isFinite(detail?.timestamp) &&

    observation.timestamp === detail.timestamp &&

    observation.reason === detail.reason &&

    observation.changes?.[change]

  );

}

on("dual:date-changed", detail => {

  if (

    !initialized ||

    detail?.reason === "profile-changed"

  ) {
    return;
  }

  const profileId =
    detail?.profileId ?? getActiveProfileId();

  if (!isValidProfile(profileId)) {
    return;
  }

  if (

    isDuplicateCalendarClockEvent(
      detail,
      profileId,
      "dateChanged"
    )

  ) {
    return;
  }

  refreshCalendarDate(profileId);

});

on("dual:timezone-changed", detail => {

  if (

    !initialized ||

    detail?.reason === "profile-changed"

  ) {
    return;
  }

  const profileId =
    detail?.profileId ?? getActiveProfileId();

  if (!isValidProfile(profileId)) {
    return;
  }

  if (

    isDuplicateCalendarClockEvent(
      detail,
      profileId,
      "timezoneChanged"
    )

  ) {
    return;
  }

  refreshCalendarTimeZone(profileId);

});

// --------------------------------------------------
// Date and timezone refresh
// --------------------------------------------------

export function refreshCalendarDate(
  profileId = getActiveProfileId()
) {

  validateProfile(profileId);

  if (!initialized) {
    return null;
  }

  const now = new Date();

  const timeZone =
    getEffectiveTimeZone(profileId);

  emit(EVENTS.CALENDAR_CHANGED, {

    profileId,

    reason: "date-refreshed",

    today: getToday(now, timeZone),

    timeZone

  });

  return emitUpcomingChanged(
    profileId,
    "date-refreshed"
  );

}

export function refreshCalendarTimeZone(
  profileId = getActiveProfileId()
) {

  validateProfile(profileId);

  if (!initialized) {
    return null;
  }

  const displayTimeZone =
    getEffectiveTimeZone(profileId);

  const selection = selections.get(profileId);

  // Update only the affected workspace.
  // Preserve stored event records and selection
  // identity across timezone changes.

  if (selection?.eventId) {

    const event = getEvent(
      selection.eventId,
      {
        profileId,
        eventScope: selection.eventScope
      }
    );

    if (!event) {

      selections.delete(profileId);

    } else {

      const startDate =
        selection.occurrenceDate ||
        event.startDate;

      const endDate =
        event.repeat === EVENT_REPEAT.YEARLY
          ? startDate
          : event.endDate;

      const occurrence = createOccurrence(
        event,
        startDate,
        endDate,
        displayTimeZone
      );

      selections.set(profileId, {

        ...selection,

        date: occurrence.localStartDate

      });

    }

  }

  // Preserve the selected upcoming occurrence
  // if it remains available in the new timezone.

  const selectedId =
    upcomingSelections.get(profileId);

  if (selectedId) {

    const events = getUpcomingEvents({

      profileId,

      displayTimeZone,

      limit: null

    });

    if (!events.some(event =>

      event.occurrenceId === selectedId

    )) {

      upcomingSelections.delete(profileId);

    }

  }

  emit(EVENTS.CALENDAR_CHANGED, {

    profileId,

    reason: "timezone-changed",

    timeZone: displayTimeZone,

    today: getToday(
      new Date(),
      displayTimeZone
    )

  });

  return emitUpcomingChanged(
    profileId,
    "timezone-changed"
  );

}

// --------------------------------------------------
// Profile integration
// --------------------------------------------------

on(EVENTS.PROFILE_CHANGED, () => {

  if (!initialized) {
    return;
  }

  const profileId = getActiveProfileId();

  emit(EVENTS.CALENDAR_CHANGED, {

    profileId,

    reason: "profile-changed"

  });

  emitUpcomingChanged(
    profileId,
    "profile-changed"
  );

});

// --------------------------------------------------
// Independent profile clock integration
// --------------------------------------------------

// Time Manager supplies independent observations
// for both workspaces.
//
// The legacy active-profile clock events remain
// available for existing external consumers.
//
// Calendar uses the profile-specific event to
// avoid treating workspace switches as date changes.

on("dual:profile-clock-changed", detail => {

  if (!initialized) {
    return;
  }

  const profileId = detail?.profileId;

  if (!isValidProfile(profileId)) {
    return;
  }

  const changes = detail.changes;

  if (!changes || changes.initial) {
    return;
  }

  // Timezone refresh also updates the calendar
  // date and upcoming events.
  //
  // Do not perform a second date refresh when
  // both changes occur in the same observation.

  if (changes.timezoneChanged) {

    refreshCalendarTimeZone(profileId);

    return;

  }

  if (changes.dateChanged) {

    refreshCalendarDate(profileId);

  }

});

// --------------------------------------------------
// Public interface
// --------------------------------------------------

export const calendarManager = Object.freeze({

  initialize: initializeCalendar,

  reload: reloadCalendar,

  getEvents,
  getEvent,
  getEventsInRange,
  getEventsForDate,
  getEventsForMonth,

  getEventDisplay,
  getEventStatus,

  create: createEvent,
  update: updateEvent,
  duplicate: duplicateEvent,
  remove: deleteEvent,

  getToday,
  isValidDate,
  normalizeDate,
  addDays,
  daysBetween,
  getDaysInMonth,
  getCurrentMonth,
  shiftMonth,
  getMonthLabel,

  formatDate: formatCalendarDate,

  getMonthGrid,
  getCountdown,

  getUpcomingEvents,
  getNextEvent,

  getWidgetMonth,
  setWidgetMonth,
  moveWidgetMonth,
  resetWidgetMonth,
  getWidgetGrid,

  getSelection: getCalendarSelection,

  selectDate: selectCalendarDate,

  selectEvent: selectCalendarEvent,

  getUpcomingTicket,
  moveUpcomingTicket,
  resetUpcomingTicket,
  selectUpcomingEvent,

  refreshDate: refreshCalendarDate,

  refreshTimeZone: refreshCalendarTimeZone,

  export: exportCalendar,

  import: importCalendar

});

export default calendarManager;
