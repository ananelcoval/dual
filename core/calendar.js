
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

import {
  normalizeHex
} from "./colors.js";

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

  constructor(
    message,
    code = "CALENDAR_ERROR"
  ) {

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

  if (scope === SHARED_SCOPE) {

    return scope;

  }

  return validateProfile(scope);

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

// Calendar dates are stored as YYYY-MM-DD.
//
// Date-only calculations use UTC internally
// to avoid daylight-saving time errors.
//
// The current calendar day is determined
// using the device's local time.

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
  date = new Date()
) {

  if (

    !(date instanceof Date) ||

    Number.isNaN(date.getTime())

  ) {

    throw new CalendarError(
      "Invalid date object.",
      "INVALID_DATE"
    );

  }

  return [

    date.getFullYear(),

    pad(date.getMonth() + 1),

    pad(date.getDate())

  ].join("-");

}

function dateToUTC(value) {

  const [year, month, day] =

    normalizeDate(value)
      .split("-")
      .map(Number);

  return Date.UTC(
    year,
    month - 1,
    day
  );

}

function utcToDate(value) {

  const date = new Date(value);

  return normalizeDate([

    date.getUTCFullYear(),

    pad(date.getUTCMonth() + 1),

    pad(date.getUTCDate())

  ].join("-"));

}

export function addDays(
  date,
  amount
) {

  if (!Number.isInteger(amount)) {

    throw new CalendarError(
      "Invalid day offset.",
      "INVALID_OFFSET"
    );

  }

  return utcToDate(

    dateToUTC(date) +

    amount * DAY_MS

  );

}

export function daysBetween(
  from,
  to
) {

  return Math.round(

    (

      dateToUTC(to) -

      dateToUTC(from)

    ) / DAY_MS

  );

}

export function getDaysInMonth(
  year,
  month
) {

  validateMonth(year, month);

  return new Date(

    Date.UTC(year, month, 0)

  ).getUTCDate();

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

export function getCurrentMonth(
  date = new Date()
) {

  const today = getToday(date);

  const [year, month] =

    today.split("-").map(Number);

  return {

    year,

    month

  };

}

export function shiftMonth(
  year,
  month,
  amount
) {

  validateMonth(year, month);

  if (!Number.isInteger(amount)) {

    throw new CalendarError(
      "Invalid month offset.",
      "INVALID_OFFSET"
    );

  }

  const date = new Date(

    Date.UTC(
      year,
      month - 1 + amount,
      1
    )

  );

  const result = {

    year: date.getUTCFullYear(),

    month: date.getUTCMonth() + 1

  };

  validateMonth(
    result.year,
    result.month
  );

  return result;

}

export function getMonthLabel(

  year,

  month,

  locale = CALENDAR_CONFIG.locale

) {

  validateMonth(year, month);

  return new Intl.DateTimeFormat(

    locale,

    {

      month: "long",

      timeZone: "UTC"

    }

  ).format(

    new Date(
      Date.UTC(year, month - 1, 1)
    )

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

  ).format(

    new Date(dateToUTC(date))

  );

}

// --------------------------------------------------
// Time utilities
// --------------------------------------------------

function normalizeTime(value) {

  if (

    value == null ||

    value === ""

  ) {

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

// --------------------------------------------------
// Event validation
// --------------------------------------------------

function normalizeRepeat(value) {

  const repeat =
    value ?? EVENT_REPEAT.NONE;

  if (

    !Object.values(EVENT_REPEAT)
      .includes(repeat)

  ) {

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

  const color =
    value ?? EVENT_COLOR.PRIMARY;

  if (

    Object.values(EVENT_COLOR)
      .includes(color)

  ) {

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

function normalizeEvent(
  value,
  scope
) {

  validateScope(scope);

  const startDate =

    normalizeDate(value?.startDate);

  const endDate =

    normalizeDate(

      value?.endDate ?? startDate

    );

  if (endDate < startDate) {

    throw new CalendarError(
      "Event end date precedes its start.",
      "INVALID_DATE_RANGE"
    );

  }

  const allDay =

    value.allDay ?? true;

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

  if (

    startDate === endDate &&

    startTime &&

    endTime &&

    endTime < startTime

  ) {

    throw new CalendarError(
      "Event end time precedes its start.",
      "INVALID_TIME_RANGE"
    );

  }

  const repeat =

    normalizeRepeat(value.repeat);

  // Initial recurrence implementation:
  // yearly events are single-day events.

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

function normalizeLibrary(
  value,
  scope
) {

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

  const library = normalizeLibrary(
    saved,
    scope
  );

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

async function saveLibrary(
  scope,
  library
) {

  const normalized = normalizeLibrary(

    library,

    scope

  );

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

    queues.get(scope) ||

    Promise.resolve();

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

    a.id.localeCompare(b.id)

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

          ...(includeShared
            ? [SHARED_SCOPE]
            : [])

        ]

      : profileId === SHARED_SCOPE

        ? [SHARED_SCOPE]

        : [

            validateProfile(profileId),

            ...(includeShared
              ? [SHARED_SCOPE]
              : [])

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

    includeShared = true

  } = {}

) {

  return getEvents({

    profileId,

    includeShared

  }).find(

    event => event.id === eventId

  ) || null;

}

function requireEventInScope(
  eventId,
  scope
) {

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

function createOccurrence(

  event,

  startDate,

  endDate = startDate

) {

  return {

    ...clone(event),

    eventId: event.id,

    occurrenceId:

      `${event.id}@${startDate}`,

    originalStartDate: event.startDate,

    originalEndDate: event.endDate,

    startDate,

    endDate

  };

}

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

function getOccurrencesInRange(

  event,

  from,

  to

) {

  if (event.repeat === EVENT_REPEAT.NONE) {

    return overlapsRange(

      event.startDate,

      event.endDate,

      from,

      to

    )

      ? [

          createOccurrence(

            event,

            event.startDate,

            event.endDate

          )

        ]

      : [];

  }

  const firstYear = Number(from.slice(0, 4));

  const lastYear = Number(to.slice(0, 4));

  const originalYear =

    Number(event.startDate.slice(0, 4));

  const occurrences = [];

  for (

    let year = Math.max(firstYear, originalYear);

    year <= lastYear;

    year++

  ) {

    const date = getYearlyDate(event, year);

    if (

      date >= from &&

      date <= to &&

      date >= event.startDate

    ) {

      occurrences.push(

        createOccurrence(event, date)

      );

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

  options = {}

) {

  normalizeDate(from);

  normalizeDate(to);

  if (to < from) {

    throw new CalendarError(
      "Invalid calendar range.",
      "INVALID_DATE_RANGE"
    );

  }

  return getEvents(options)

    .flatMap(event =>

      getOccurrencesInRange(

        event,

        from,

        to

      )

    )

    .sort(compareEvents);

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

    today = getToday(),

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

  // Convert Sunday-first indexing
  // into Monday-first indexing.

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

      includeShared

    }

  );

  const cells = [];

  for (let index = 0; index < cellCount; index++) {

    const date = addDays(

      gridStart,

      index

    );

    const [cellYear, cellMonth, day] =

      date.split("-").map(Number);

    const dayEvents = events.filter(

      event =>

        event.startDate <= date &&

        event.endDate >= date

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

  for (let index = 0; index < cells.length; index += 7) {

    weeks.push(

      cells.slice(index, index + 7)

    );

  }

  return {

    year,

    month,

    label: getMonthLabel(year, month),

    weekdays: [

      "Пн",

      "Вт",

      "Ср",

      "Чт",

      "Пт",

      "Сб",

      "Вс"

    ],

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

      label:

        `Через ${days} ${pluralDays(days)}`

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
// Upcoming events
// --------------------------------------------------

function getNextOccurrence(event, from) {

  if (event.repeat === EVENT_REPEAT.NONE) {

    if (event.endDate < from) {

      return null;

    }

    return createOccurrence(

      event,

      event.startDate,

      event.endDate

    );

  }

  const originalYear =

    Number(event.startDate.slice(0, 4));

  let year = Math.max(

    Number(from.slice(0, 4)),

    originalYear

  );

  let date = getYearlyDate(event, year);

  if (date < from) {

    year++;

    if (year > 9999) {

      return null;

    }

    date = getYearlyDate(event, year);

  }

  return createOccurrence(event, date);

}

export function getUpcomingEvents({

  profileId = getActiveProfileId(),

  includeShared = true,

  from = getToday(),

  includeOngoing = true,

  limit = CALENDAR_CONFIG.defaultUpcomingLimit

} = {}) {

  normalizeDate(from);

  if (

    limit !== null &&

    (

      !Number.isInteger(limit) ||

      limit < 0

    )

  ) {

    throw new CalendarError(
      "Invalid upcoming event limit.",
      "INVALID_LIMIT"
    );

  }

  const events = getEvents({

    profileId,

    includeShared

  })

    .map(event =>

      getNextOccurrence(event, from)

    )

    .filter(Boolean)

    .filter(event =>

      includeOngoing ||

      event.startDate >= from

    )

    .sort((a, b) => {

      const aDate =

        a.startDate < from

          ? from

          : a.startDate;

      const bDate =

        b.startDate < from

          ? from

          : b.startDate;

      return (

        aDate.localeCompare(bDate) ||

        compareEvents(a, b)

      );

    })

    .map(event => ({

      ...event,

      countdown: getCountdown(

        event.startDate,

        {

          from,

          endDate: event.endDate

        }

      )

    }));

  return limit === null

    ? events

    : events.slice(0, limit);

}

export function getNextEvent(
  options = {}
) {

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

  emit(EVENTS.CALENDAR_CHANGED, {

    profileId: scope,

    reason,

    event: event ? clone(event) : null

  });

  // Reset ticket ordering only when
  // meaningful calendar data changes.

  if (scope === SHARED_SCOPE) {

    upcomingSelections.clear();

  } else {

    upcomingSelections.delete(scope);

  }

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

    const event = normalizeEvent({

      ...value,

      id: `event-${crypto.randomUUID()}`,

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

    // Moving a single-day event should
    // move both dates together.

    if (

      changes.startDate !== undefined &&

      changes.endDate === undefined &&

      current.startDate === current.endDate

    ) {

      merged.endDate = changes.startDate;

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

  const date =

    startDate ?? source.startDate;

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

      if (selection.eventId === eventId) {

        selections.set(profile, {

          ...selection,

          eventId: null,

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

      getCurrentMonth()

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

  const value = {

    year,

    month

  };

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

  const current = getCurrentMonth();

  return setWidgetMonth(

    current.year,

    current.month,

    profileId

  );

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

    selections.get(profileId) ||

    {

      date: getToday(),

      eventId: null,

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

    occurrenceDate = null,

    source = "calendar"

  } = {}

) {

  validateProfile(profileId);

  const event = getEvent(eventId, {

    profileId,

    includeShared: true

  });

  if (!event) {

    throw new CalendarError(
      "Selected event is unavailable.",
      "EVENT_NOT_FOUND"
    );

  }

  const date =

    occurrenceDate ?? event.startDate;

  normalizeDate(date);

  const occurrences = getOccurrencesInRange(

    event,

    date,

    date

  );

  if (!occurrences.length) {

    throw new CalendarError(
      "Invalid event occurrence.",
      "INVALID_OCCURRENCE"
    );

  }

  const selection = {

    date,

    eventId,

    occurrenceDate:

      occurrences[0].startDate

  };

  selections.set(profileId, selection);

  emit(EVENTS.CALENDAR_EVENT_SELECTED, {

    profileId,

    source,

    ...selection,

    event: clone(event)

  });

  return clone(selection);

}

// --------------------------------------------------
// Upcoming event ticket
// --------------------------------------------------

export function getUpcomingTicket(

  profileId = getActiveProfileId(),

  {

    from = getToday()

  } = {}

) {

  validateProfile(profileId);

  const events = getUpcomingEvents({

    profileId,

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

    event =>

      event.occurrenceId === selectedId

  );

  const index = Math.max(

    0,

    selectedIndex

  );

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

  const events = getUpcomingEvents({

    profileId,

    limit: null

  });

  if (!events.length) {

    return getUpcomingTicket(profileId);

  }

  const current = getUpcomingTicket(profileId);

  const index =

    (

      (

        current.index + amount

      ) % events.length +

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

      occurrenceDate: ticket.event.startDate,

      source: "upcoming-ticket"

    }

  );

}

// --------------------------------------------------
// Cloud synchronization preparation
// --------------------------------------------------

// The GitHub synchronization layer writes validated
// records into local storage before reloading them.
//
// This module never stores access tokens and never
// writes directly into the application repository.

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

    const data =

      typeof value === "string"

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

      // Imported events default to private
      // when moved between scopes.

      const event = normalizeEvent({

        ...value,

        visibility:

          data.scope === scope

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

        // Preserve both versions instead
        // of silently overwriting records.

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
// Date refresh
// --------------------------------------------------

export function refreshCalendarDate() {

  const profileId = getActiveProfileId();

  if (!initialized) {

    return null;

  }

  emit(EVENTS.CALENDAR_CHANGED, {

    profileId,

    reason: "date-refreshed",

    today: getToday()

  });

  return emitUpcomingChanged(

    profileId,

    "date-refreshed"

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

  export: exportCalendar,

  import: importCalendar

});

export default calendarManager;
