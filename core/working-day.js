
// ==================================================
// DUAL. — Working Day
// Foundation 01.7 — Working Day & Sessions
// ==================================================

import { CONFIG } from "./config.js";

import {
  getActiveProfileId,
  isValidProfile
} from "./profiles.js";

import {
  getClockSnapshot,
  getZonedDateTime,
  normalizeTimeZone
} from "./time.js";

// --------------------------------------------------
// Configuration
// --------------------------------------------------

const config = CONFIG.time.workingDay;

const SCHEMA_VERSION = config.schemaVersion;

const SCOPE = config.scope;

export const WORKING_DAY_STATUS = Object.freeze({
  ACTIVE: "active",
  CLOSING: "closing",
  CLOSED: "closed"
});

export const WORKING_DAY_CONFIG = Object.freeze({

  schemaVersion: SCHEMA_VERSION,

  scope: SCOPE,

  storageKey: config.storageKey,

  historyStorageKey: config.historyStorageKey,

  mode: "manual",

  allowCrossMidnight: true,

  allowMultipleCalendarDays: true,

  allowMultipleSessions: true

});

// --------------------------------------------------
// Errors
// --------------------------------------------------

export class WorkingDayError extends Error {

  constructor(message, code = "WORKING_DAY_ERROR") {

    super(message);

    this.name = "WorkingDayError";

    this.code = code;

  }

}

// --------------------------------------------------
// General helpers
// --------------------------------------------------

function clone(value) {

  return structuredClone(value);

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

function fail(message, code) {

  throw new WorkingDayError(
    message,
    code
  );

}

// --------------------------------------------------
// Storage key resolution
// --------------------------------------------------

// Storage adds its own scope prefix.
// Configuration contains full logical paths.

function resolveStorageKey(value) {

  const prefix = `${SCOPE}/`;

  if (

    typeof value !== "string" ||

    !value.startsWith(prefix) ||

    value.length <= prefix.length

  ) {

    fail(
      "Invalid working day storage key.",
      "INVALID_STORAGE_KEY"
    );

  }

  return value.slice(prefix.length);

}

export const WORKING_DAY_KEYS = Object.freeze({

  current: resolveStorageKey(
    config.storageKey
  ),

  history: resolveStorageKey(
    config.historyStorageKey
  )

});

// --------------------------------------------------
// Schema validation
// --------------------------------------------------

function validateSchemaVersion(value) {

  if (value !== SCHEMA_VERSION) {

    fail(
      "Unsupported working day schema.",
      "INVALID_SCHEMA"
    );

  }

  return value;

}

function validateRevision(value) {

  if (

    !Number.isSafeInteger(value) ||

    value < 1

  ) {

    fail(
      "Invalid working day revision.",
      "INVALID_REVISION"
    );

  }

  return value;

}

function nextRevision(value) {

  return validateRevision(
    validateRevision(value) + 1
  );

}

// --------------------------------------------------
// Identity
// --------------------------------------------------

export function createWorkingDayId() {

  return `working-day-${crypto.randomUUID()}`;

}

export function validateWorkingDayId(value) {

  if (

    typeof value !== "string" ||

    !/^working-day-[a-zA-Z0-9-]+$/.test(value) ||

    value.length > 200

  ) {

    fail(
      "Invalid working day ID.",
      "INVALID_WORKING_DAY_ID"
    );

  }

  return value;

}

export function validateWorkingDayOperationId(value) {

  if (

    typeof value !== "string" ||

    !/^[a-zA-Z0-9][a-zA-Z0-9._:-]*$/.test(value) ||

    value.length > 200

  ) {

    fail(
      "Invalid operation ID.",
      "INVALID_OPERATION_ID"
    );

  }

  return value;

}

function validateOptionalOperationId(value) {

  return value === null

    ? null

    : validateWorkingDayOperationId(value);

}

// --------------------------------------------------
// Actual timestamps
// --------------------------------------------------

export function normalizeWorkingDayTimestamp(value) {

  const timestamp = value instanceof Date

    ? value.getTime()

    : typeof value === "string"

      ? Date.parse(value)

      : value;

  if (

    typeof timestamp !== "number" ||

    !Number.isFinite(timestamp) ||

    !Number.isFinite(
      new Date(timestamp).getTime()
    )

  ) {

    fail(
      "Invalid working day timestamp.",
      "INVALID_TIMESTAMP"
    );

  }

  return new Date(timestamp).toISOString();

}

// --------------------------------------------------
// Working date
// --------------------------------------------------

// Working date is a logical calendar label.
// It is not recalculated after creation.

export function validateWorkingDate(value) {

  if (

    typeof value !== "string" ||

    !/^\d{4}-\d{2}-\d{2}$/.test(value)

  ) {

    fail(
      "Invalid working date.",
      "INVALID_WORKING_DATE"
    );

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

    fail(
      "Invalid working date.",
      "INVALID_WORKING_DATE"
    );

  }

  const date = new Date(
    Date.UTC(year, month - 1, day)
  );

  if (

    date.getUTCFullYear() !== year ||

    date.getUTCMonth() !== month - 1 ||

    date.getUTCDate() !== day

  ) {

    fail(
      "Invalid working date.",
      "INVALID_WORKING_DATE"
    );

  }

  return value;

}

// --------------------------------------------------
// Temporal context
// --------------------------------------------------

function validateProfile(profileId) {

  if (!isValidProfile(profileId)) {

    fail(
      "Invalid temporal context profile.",
      "INVALID_PROFILE"
    );

  }

  return profileId;

}

export function createWorkingDayContext({

  profileId = getActiveProfileId(),

  timestamp = Date.now()

} = {}) {

  validateProfile(profileId);

  const iso =
    normalizeWorkingDayTimestamp(timestamp);

  const snapshot = getClockSnapshot(

    profileId,

    Date.parse(iso)

  );

  return {

    profileId: snapshot.profileId,

    timestamp: snapshot.timestamp,

    iso: snapshot.iso,

    deviceTimeZone: snapshot.deviceTimeZone,

    effectiveTimeZone:
      snapshot.effectiveTimeZone,

    date: snapshot.date,

    time: snapshot.time,

    offsetMinutes: snapshot.offsetMinutes

  };

}

export function normalizeWorkingDayContext(value) {

  if (!isRecord(value)) {

    fail(
      "Invalid temporal context.",
      "INVALID_TEMPORAL_CONTEXT"
    );

  }

  const profileId =
    validateProfile(value.profileId);

  if (!Number.isSafeInteger(value.timestamp)) {

    fail(
      "Invalid temporal context timestamp.",
      "INVALID_TIMESTAMP"
    );

  }

  const iso =
    normalizeWorkingDayTimestamp(
      value.timestamp
    );

  if (value.iso !== iso) {

    fail(
      "Temporal context timestamp mismatch.",
      "TEMPORAL_CONTEXT_MISMATCH"
    );

  }

  const deviceTimeZone =
    normalizeTimeZone(
      value.deviceTimeZone
    );

  const effectiveTimeZone =
    normalizeTimeZone(
      value.effectiveTimeZone
    );

  const date =
    validateWorkingDate(value.date);

  if (

    typeof value.time !== "string" ||

    !/^([01]\d|2[0-3]):[0-5]\d$/
      .test(value.time)

  ) {

    fail(
      "Invalid temporal context time.",
      "INVALID_TEMPORAL_CONTEXT"
    );

  }

  if (

    !Number.isFinite(value.offsetMinutes) ||

    Math.abs(value.offsetMinutes) > 1440

  ) {

    fail(
      "Invalid temporal context offset.",
      "INVALID_TEMPORAL_CONTEXT"
    );

  }

  // Validate the historical wall time against
  // its stored UTC offset, not current timezone
  // rules, which may change in future.

  const wall = getZonedDateTime(

    value.timestamp +
      value.offsetMinutes * 60000,

    "UTC"

  );

  if (

    wall.date !== date ||

    wall.time !== value.time

  ) {

    fail(
      "Temporal context wall time mismatch.",
      "TEMPORAL_CONTEXT_MISMATCH"
    );

  }

  return {

    ...clone(value),

    profileId,

    timestamp: value.timestamp,

    iso,

    deviceTimeZone,

    effectiveTimeZone,

    date,

    time: value.time,

    offsetMinutes: value.offsetMinutes

  };

}

// --------------------------------------------------
// Working day status
// --------------------------------------------------

function validateStatus(value) {

  if (

    !Object.values(WORKING_DAY_STATUS)
      .includes(value)

  ) {

    fail(
      "Invalid working day status.",
      "INVALID_STATUS"
    );

  }

  return value;

}

// --------------------------------------------------
// Working day record validation
// --------------------------------------------------

export function normalizeWorkingDay(value) {

  if (!isRecord(value)) {

    fail(
      "Invalid working day record.",
      "INVALID_WORKING_DAY"
    );

  }

  const schemaVersion =
    validateSchemaVersion(
      value.schemaVersion
    );

  const id =
    validateWorkingDayId(value.id);

  const revision =
    validateRevision(value.revision);

  const workingDate =
    validateWorkingDate(value.workingDate);

  const status =
    validateStatus(value.status);

  const startedAt =
    normalizeWorkingDayTimestamp(
      value.startedAt
    );

  const startContext =
    normalizeWorkingDayContext(
      value.startContext
    );

  if (startContext.iso !== startedAt) {

    fail(
      "Working day start context mismatch.",
      "TEMPORAL_CONTEXT_MISMATCH"
    );

  }

  const startOperationId =
    validateWorkingDayOperationId(
      value.startOperationId
    );

  const endOperationId =
    validateOptionalOperationId(
      value.endOperationId
    );

  const endedAt = value.endedAt === null

    ? null

    : normalizeWorkingDayTimestamp(
        value.endedAt
      );

  const endContext = value.endContext === null

    ? null

    : normalizeWorkingDayContext(
        value.endContext
      );

  if (

    value.dateSource !== "calendar-date-at-start" &&

    value.dateSource !== "explicit"

  ) {

    fail(
      "Invalid working date source.",
      "INVALID_DATE_SOURCE"
    );

  }

  if (

    value.dateSource === "calendar-date-at-start" &&

    workingDate !== startContext.date

  ) {

    fail(
      "Assigned working date mismatch.",
      "WORKING_DATE_MISMATCH"
    );

  }

  if (

    status === WORKING_DAY_STATUS.ACTIVE &&

    (
      endedAt !== null ||

      endContext !== null ||

      endOperationId !== null
    )

  ) {

    fail(
      "Active working day has closing data.",
      "INVALID_WORKING_DAY_STATE"
    );

  }

  if (status !== WORKING_DAY_STATUS.ACTIVE) {

    if (

      endedAt === null ||

      endContext === null ||

      endOperationId === null

    ) {

      fail(
        "Closing information is required.",
        "INVALID_WORKING_DAY_STATE"
      );

    }

    if (endContext.iso !== endedAt) {

      fail(
        "Working day end context mismatch.",
        "TEMPORAL_CONTEXT_MISMATCH"
      );

    }

    if (startOperationId === endOperationId) {

      fail(
        "Start and end operations must differ.",
        "DUPLICATE_OPERATION_ID"
      );

    }

  }

  // Device clocks can move backwards.
  // Preserve original observations instead of
  // inventing a corrected timestamp.

  const clockOrderUncertain =

    endedAt !== null &&

    Date.parse(endedAt) < Date.parse(startedAt);

  return {

    ...clone(value),

    schemaVersion,

    id,

    revision,

    workingDate,

    dateSource: value.dateSource,

    status,

    startedAt,

    endedAt,

    startContext,

    endContext,

    startOperationId,

    endOperationId,

    clockOrderUncertain

  };

}

// --------------------------------------------------
// Create working day
// --------------------------------------------------

// Pure record creation.
// Persistence belongs to the lifecycle coordinator.

export function createWorkingDay({

  operationId,

  workingDate,

  profileId = getActiveProfileId(),

  timestamp = Date.now(),

  id = createWorkingDayId()

} = {}) {

  validateWorkingDayOperationId(
    operationId
  );

  const startContext =
    createWorkingDayContext({

      profileId,

      timestamp

    });

  const explicitDate =
    workingDate !== undefined;

  const assignedDate = explicitDate

    ? validateWorkingDate(workingDate)

    : startContext.date;

  return normalizeWorkingDay({

    schemaVersion: SCHEMA_VERSION,

    id,

    revision: 1,

    workingDate: assignedDate,

    dateSource: explicitDate

      ? "explicit"

      : "calendar-date-at-start",

    status: WORKING_DAY_STATUS.ACTIVE,

    startedAt: startContext.iso,

    endedAt: null,

    startContext,

    endContext: null,

    startOperationId: operationId,

    endOperationId: null,

    clockOrderUncertain: false

  });

}

// --------------------------------------------------
// Begin working day closure
// --------------------------------------------------

// The coordinator must resolve the active
// system session before committing day closure.

export function prepareWorkingDayClosure(

  value,

  {

    operationId,

    profileId = getActiveProfileId(),

    timestamp = Date.now()

  } = {}

) {

  const current =
    normalizeWorkingDay(value);

  validateWorkingDayOperationId(
    operationId
  );

  if (

    current.status ===
      WORKING_DAY_STATUS.CLOSING ||

    current.status ===
      WORKING_DAY_STATUS.CLOSED

  ) {

    if (

      current.endOperationId ===
        operationId

    ) {

      return clone(current);

    }

    fail(
      "Working day already has a closing operation.",
      "WORKING_DAY_ALREADY_CLOSING"
    );

  }

  if (

    current.startOperationId ===
      operationId

  ) {

    fail(
      "Operation ID has already been used.",
      "DUPLICATE_OPERATION_ID"
    );

  }

  const endContext =
    createWorkingDayContext({

      profileId,

      timestamp

    });

  return normalizeWorkingDay({

    ...current,

    revision: nextRevision(
      current.revision
    ),

    status:
      WORKING_DAY_STATUS.CLOSING,

    endedAt: endContext.iso,

    endContext,

    endOperationId: operationId

  });

}

// --------------------------------------------------
// Finalize working day closure
// --------------------------------------------------

export function finalizeWorkingDayClosure(

  value,

  {

    operationId,

    activeSession = null

  } = {}

) {

  const current =
    normalizeWorkingDay(value);

  validateWorkingDayOperationId(
    operationId
  );

  if (activeSession !== null) {

    fail(
      "Active session must be resolved before day closure.",
      "ACTIVE_SESSION_EXISTS"
    );

  }

  if (

    current.endOperationId !== operationId

  ) {

    fail(
      "Working day closure operation mismatch.",
      "OPERATION_MISMATCH"
    );

  }

  if (

    current.status ===
      WORKING_DAY_STATUS.CLOSED

  ) {

    return clone(current);

  }

  if (

    current.status !==
      WORKING_DAY_STATUS.CLOSING

  ) {

    fail(
      "Working day is not ready to close.",
      "INVALID_WORKING_DAY_STATE"
    );

  }

  return normalizeWorkingDay({

    ...current,

    revision: nextRevision(
      current.revision
    ),

    status:
      WORKING_DAY_STATUS.CLOSED

  });

}

// --------------------------------------------------
// Current working day storage format
// --------------------------------------------------

export function createEmptyWorkingDayState() {

  return {

    schemaVersion: SCHEMA_VERSION,

    current: null

  };

}

export function normalizeWorkingDayState(value) {

  if (value === null) {

    return createEmptyWorkingDayState();

  }

  if (!isRecord(value)) {

    fail(
      "Invalid current working day state.",
      "INVALID_WORKING_DAY_STATE"
    );

  }

  validateSchemaVersion(
    value.schemaVersion
  );

  const current = value.current === null

    ? null

    : normalizeWorkingDay(value.current);

  if (

    current?.status ===
      WORKING_DAY_STATUS.CLOSED

  ) {

    fail(
      "Closed working days belong to history.",
      "INVALID_WORKING_DAY_STATE"
    );

  }

  return {

    ...clone(value),

    schemaVersion: SCHEMA_VERSION,

    current

  };

}

export function setCurrentWorkingDay(

  state,

  workingDay

) {

  const currentState =
    normalizeWorkingDayState(state);

  if (

    currentState.current !== null &&

    workingDay !== null &&

    currentState.current.id !==
      workingDay.id

  ) {

    fail(
      "Another working day is already active.",
      "ACTIVE_WORKING_DAY_EXISTS"
    );

  }

  return normalizeWorkingDayState({

    ...currentState,

    current: workingDay

  });

}

// --------------------------------------------------
// Working day history
// --------------------------------------------------

export function createEmptyWorkingDayHistory() {

  return {

    schemaVersion: SCHEMA_VERSION,

    records: []

  };

}

export function normalizeWorkingDayHistory(value) {

  if (value === null) {

    return createEmptyWorkingDayHistory();

  }

  if (

    !isRecord(value) ||

    !Array.isArray(value.records)

  ) {

    fail(
      "Invalid working day history.",
      "INVALID_HISTORY"
    );

  }

  validateSchemaVersion(
    value.schemaVersion
  );

  const ids = new Set();

  const operationIds = new Set();

  const records = value.records.map(item => {

    const record =
      normalizeWorkingDay(item);

    if (

      record.status !==
        WORKING_DAY_STATUS.CLOSED

    ) {

      fail(
        "Working day history contains an open record.",
        "INVALID_HISTORY"
      );

    }

    if (ids.has(record.id)) {

      fail(
        "Duplicate working day ID.",
        "DUPLICATE_WORKING_DAY"
      );

    }

    for (const operationId of [

      record.startOperationId,

      record.endOperationId

    ]) {

      if (operationIds.has(operationId)) {

        fail(
          "Duplicate working day operation.",
          "DUPLICATE_OPERATION_ID"
        );

      }

      operationIds.add(operationId);

    }

    ids.add(record.id);

    return record;

  });

  return {

    ...clone(value),

    schemaVersion: SCHEMA_VERSION,

    records

  };

}

// --------------------------------------------------
// Append completed working day
// --------------------------------------------------

export function appendWorkingDayHistory(

  history,

  value

) {

  const current =
    normalizeWorkingDayHistory(history);

  const record =
    normalizeWorkingDay(value);

  if (

    record.status !==
      WORKING_DAY_STATUS.CLOSED

  ) {

    fail(
      "Only closed working days may be archived.",
      "INVALID_WORKING_DAY_STATE"
    );

  }

  const existing =
    current.records.find(

      item => item.id === record.id

    );

  if (existing) {

    if (

      JSON.stringify(existing) ===
      JSON.stringify(record)

    ) {

      return clone(current);

    }

    fail(
      "Conflicting working day history record.",
      "HISTORY_CONFLICT"
    );

  }

  return normalizeWorkingDayHistory({

    ...current,

    records: [

      ...current.records,

      record

    ]

  });

}

// --------------------------------------------------
// History lookup
// --------------------------------------------------

export function findWorkingDayInHistory(

  history,

  id

) {

  validateWorkingDayId(id);

  const current =
    normalizeWorkingDayHistory(history);

  return clone(

    current.records.find(

      item => item.id === id

    ) || null

  );

}

export function findWorkingDayByOperation(

  history,

  operationId

) {

  validateWorkingDayOperationId(
    operationId
  );

  const current =
    normalizeWorkingDayHistory(history);

  return clone(

    current.records.find(item =>

      item.startOperationId === operationId ||

      item.endOperationId === operationId

    ) || null

  );

}

export function getWorkingDaysForDate(

  history,

  workingDate

) {

  validateWorkingDate(workingDate);

  const current =
    normalizeWorkingDayHistory(history);

  return current.records

    .filter(item =>

      item.workingDate === workingDate

    )

    .map(clone);

}

// --------------------------------------------------
// Working day display information
// --------------------------------------------------

export function getWorkingDayInfo(

  value,

  {

    profileId = getActiveProfileId(),

    timestamp = Date.now()

  } = {}

) {

  const context =
    createWorkingDayContext({

      profileId,

      timestamp

    });

  if (value === null) {

    return {

      hasWorkingDay: false,

      workingDayId: null,

      workingDate: null,

      actualDate: context.date,

      actualTime: context.time,

      differentDates: false,

      status: null,

      calendarDayDistance: null

    };

  }

  const record =
    normalizeWorkingDay(value);

  const calendarDayDistance = Math.round(

    (

      Date.parse(`${context.date}T00:00:00Z`) -

      Date.parse(
        `${record.workingDate}T00:00:00Z`
      )

    ) / 86400000

  );

  return {

    hasWorkingDay: true,

    workingDayId: record.id,

    workingDate: record.workingDate,

    actualDate: context.date,

    actualTime: context.time,

    differentDates:

      record.workingDate !== context.date,

    status: record.status,

    calendarDayDistance,

    startedAt: record.startedAt,

    endedAt: record.endedAt,

    clockOrderUncertain:
      record.clockOrderUncertain

  };

}

// --------------------------------------------------
// Public interface
// --------------------------------------------------

export const workingDay = Object.freeze({

  config: WORKING_DAY_CONFIG,

  keys: WORKING_DAY_KEYS,

  status: WORKING_DAY_STATUS,

  createId: createWorkingDayId,

  validateId: validateWorkingDayId,

  validateOperationId:
    validateWorkingDayOperationId,

  validateDate: validateWorkingDate,

  normalizeTimestamp:
    normalizeWorkingDayTimestamp,

  createContext:
    createWorkingDayContext,

  normalizeContext:
    normalizeWorkingDayContext,

  normalize:
    normalizeWorkingDay,

  create:
    createWorkingDay,

  prepareClosure:
    prepareWorkingDayClosure,

  finalizeClosure:
    finalizeWorkingDayClosure,

  createEmptyState:
    createEmptyWorkingDayState,

  normalizeState:
    normalizeWorkingDayState,

  setCurrent:
    setCurrentWorkingDay,

  createEmptyHistory:
    createEmptyWorkingDayHistory,

  normalizeHistory:
    normalizeWorkingDayHistory,

  appendHistory:
    appendWorkingDayHistory,

  findInHistory:
    findWorkingDayInHistory,

  findByOperation:
    findWorkingDayByOperation,

  getForDate:
    getWorkingDaysForDate,

  getInfo:
    getWorkingDayInfo

});

export default workingDay;
