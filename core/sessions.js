
// ==================================================
// DUAL. — System Sessions
// Foundation 01.7 — Working Day & Sessions
// ==================================================

import { CONFIG } from "./config.js";

import {
  getActiveProfileId
} from "./profiles.js";

import workingDay from "./working-day.js";

// --------------------------------------------------
// Configuration
// --------------------------------------------------

const config = CONFIG.sessions;

const SCHEMA_VERSION = config.schemaVersion;

const SCOPE = config.scope;

export const SESSION_STATUS = Object.freeze({

  ACTIVE: "active",

  CLOSING: "closing",

  CLOSED: "closed"

});

export const SESSION_CONFIG = Object.freeze({

  schemaVersion: SCHEMA_VERSION,

  scope: SCOPE,

  storageKey: config.storageKey,

  historyStorageKey:
    config.historyStorageKey,

  transitionStorageKey:
    config.transitionStorageKey,

  sharedAcrossWorkspaces: true,

  allowMultipleActiveSessions: false,

  allowMultipleSessionsPerWorkingDay: true,

  allowCrossMidnight: true,

  allowMultipleCalendarDays: true,

  activityTrackingEnabled: false

});

// --------------------------------------------------
// Errors
// --------------------------------------------------

export class SessionError extends Error {

  constructor(
    message,
    code = "SESSION_ERROR"
  ) {

    super(message);

    this.name = "SessionError";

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

  throw new SessionError(
    message,
    code
  );

}

// --------------------------------------------------
// Storage key resolution
// --------------------------------------------------

// Storage adds the scope prefix automatically.
// Configuration uses full logical paths.

function resolveStorageKey(value) {

  const prefix = `${SCOPE}/`;

  if (

    typeof value !== "string" ||

    !value.startsWith(prefix) ||

    value.length <= prefix.length

  ) {

    fail(
      "Invalid session storage key.",
      "INVALID_STORAGE_KEY"
    );

  }

  return value.slice(prefix.length);

}

export const SESSION_KEYS = Object.freeze({

  current: resolveStorageKey(
    config.storageKey
  ),

  history: resolveStorageKey(
    config.historyStorageKey
  ),

  transition: resolveStorageKey(
    config.transitionStorageKey
  )

});

// --------------------------------------------------
// Schema validation
// --------------------------------------------------

function validateSchemaVersion(value) {

  if (value !== SCHEMA_VERSION) {

    fail(
      "Unsupported session schema.",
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
      "Invalid session revision.",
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

export function createSessionId() {

  return `session-${crypto.randomUUID()}`;

}

export function validateSessionId(value) {

  if (

    typeof value !== "string" ||

    !/^session-[a-zA-Z0-9-]+$/
      .test(value) ||

    value.length > 200

  ) {

    fail(
      "Invalid session ID.",
      "INVALID_SESSION_ID"
    );

  }

  return value;

}

export function validateSessionOperationId(value) {

  return workingDay.validateOperationId(
    value
  );

}

function validateOptionalOperationId(value) {

  return value === null

    ? null

    : validateSessionOperationId(value);

}

// --------------------------------------------------
// Session status
// --------------------------------------------------

function validateStatus(value) {

  if (

    !Object.values(SESSION_STATUS)
      .includes(value)

  ) {

    fail(
      "Invalid session status.",
      "INVALID_STATUS"
    );

  }

  return value;

}

// --------------------------------------------------
// Transition reasons
// --------------------------------------------------

export const SESSION_END_REASON = Object.freeze({

  MANUAL: "manual",

  WORKING_DAY_END: "working-day-end"

});

function validateEndReason(value) {

  if (

    !Object.values(SESSION_END_REASON)
      .includes(value)

  ) {

    fail(
      "Invalid session termination reason.",
      "INVALID_END_REASON"
    );

  }

  return value;

}

// --------------------------------------------------
// Session record validation
// --------------------------------------------------

export function normalizeSession(value) {

  if (!isRecord(value)) {

    fail(
      "Invalid session record.",
      "INVALID_SESSION"
    );

  }

  const schemaVersion =
    validateSchemaVersion(
      value.schemaVersion
    );

  const id =
    validateSessionId(value.id);

  const revision =
    validateRevision(value.revision);

  const workingDayId =
    workingDay.validateId(
      value.workingDayId
    );

  const workingDate =
    workingDay.validateDate(
      value.workingDate
    );

  const status =
    validateStatus(value.status);

  const startedAt =
    workingDay.normalizeTimestamp(
      value.startedAt
    );

  const startContext =
    workingDay.normalizeContext(
      value.startContext
    );

  if (startContext.iso !== startedAt) {

    fail(
      "Session start context mismatch.",
      "TEMPORAL_CONTEXT_MISMATCH"
    );

  }

  const startOperationId =
    validateSessionOperationId(
      value.startOperationId
    );

  const endOperationId =
    validateOptionalOperationId(
      value.endOperationId
    );

  const endedAt = value.endedAt === null

    ? null

    : workingDay.normalizeTimestamp(
        value.endedAt
      );

  const endContext = value.endContext === null

    ? null

    : workingDay.normalizeContext(
        value.endContext
      );

  const endReason = value.endReason === null

    ? null

    : validateEndReason(
        value.endReason
      );

  // An active session must not contain
  // termination data.

  if (

    status === SESSION_STATUS.ACTIVE &&

    (

      endedAt !== null ||

      endContext !== null ||

      endOperationId !== null ||

      endReason !== null

    )

  ) {

    fail(
      "Active session has closing data.",
      "INVALID_SESSION_STATE"
    );

  }

  // Closing and closed sessions must retain
  // the original termination request.

  if (status !== SESSION_STATUS.ACTIVE) {

    if (

      endedAt === null ||

      endContext === null ||

      endOperationId === null ||

      endReason === null

    ) {

      fail(
        "Session closing information is required.",
        "INVALID_SESSION_STATE"
      );

    }

    if (endContext.iso !== endedAt) {

      fail(
        "Session end context mismatch.",
        "TEMPORAL_CONTEXT_MISMATCH"
      );

    }

    if (

      startOperationId === endOperationId

    ) {

      fail(
        "Start and end operations must differ.",
        "DUPLICATE_OPERATION_ID"
      );

    }

  }

  // Preserve actual timestamps even when
  // the device clock moves backwards.
  //
  // Never infer productive work duration.

  const clockOrderUncertain =

    endedAt !== null &&

    Date.parse(endedAt) <
      Date.parse(startedAt);

  return {

    ...clone(value),

    schemaVersion,

    id,

    revision,

    workingDayId,

    workingDate,

    status,

    startedAt,

    endedAt,

    startContext,

    endContext,

    startOperationId,

    endOperationId,

    endReason,

    clockOrderUncertain

  };

}

// --------------------------------------------------
// Working day relationship
// --------------------------------------------------

export function validateSessionWorkingDay(

  sessionValue,

  workingDayValue,

  {

    requireActiveDay = false

  } = {}

) {

  const session =
    normalizeSession(
      sessionValue
    );

  const day =
    workingDay.normalize(
      workingDayValue
    );

  if (

    session.workingDayId !== day.id ||

    session.workingDate !== day.workingDate

  ) {

    fail(
      "Session working day relationship mismatch.",
      "WORKING_DAY_MISMATCH"
    );

  }

  if (

    requireActiveDay &&

    day.status !== workingDay.status.ACTIVE

  ) {

    fail(
      "An active working day is required.",
      "ACTIVE_WORKING_DAY_REQUIRED"
    );

  }

  if (

    session.status !== SESSION_STATUS.CLOSED &&

    day.status === workingDay.status.CLOSED

  ) {

    fail(
      "An open session cannot belong to a closed working day.",
      "INVALID_SESSION_RELATIONSHIP"
    );

  }

  if (

    session.status === SESSION_STATUS.ACTIVE &&

    day.status !== workingDay.status.ACTIVE

  ) {

    fail(
      "An active session requires an active working day.",
      "INVALID_SESSION_RELATIONSHIP"
    );

  }

  return {

    session,

    workingDay: day

  };

}

// --------------------------------------------------
// Create session
// --------------------------------------------------

// Explicit working day creation is a separate
// operation.
//
// Starting a session must never automatically
// create a working day.

export function createSession({

  workingDay: workingDayValue,

  operationId,

  profileId = getActiveProfileId(),

  timestamp = Date.now(),

  id = createSessionId()

} = {}) {

  validateSessionOperationId(
    operationId
  );

  if (

    workingDayValue === null ||

    workingDayValue === undefined

  ) {

    fail(
      "A working day must be started first.",
      "ACTIVE_WORKING_DAY_REQUIRED"
    );

  }

  const day = workingDay.normalize(
    workingDayValue
  );

  if (

    day.status !== workingDay.status.ACTIVE

  ) {

    fail(
      "Cannot start a session in a closing or closed working day.",
      "ACTIVE_WORKING_DAY_REQUIRED"
    );

  }

  if (

    day.startOperationId === operationId

  ) {

    fail(
      "Working day and session creation require distinct operations.",
      "DUPLICATE_OPERATION_ID"
    );

  }

  const startContext =
    workingDay.createContext({

      profileId,

      timestamp

    });

  const session = normalizeSession({

    schemaVersion: SCHEMA_VERSION,

    id,

    revision: 1,

    workingDayId: day.id,

    workingDate: day.workingDate,

    status: SESSION_STATUS.ACTIVE,

    startedAt: startContext.iso,

    endedAt: null,

    startContext,

    endContext: null,

    startOperationId: operationId,

    endOperationId: null,

    endReason: null,

    clockOrderUncertain: false

  });

  validateSessionWorkingDay(

    session,

    day,

    {

      requireActiveDay: true

    }

  );

  return session;

}

// --------------------------------------------------
// Resume existing session
// --------------------------------------------------

// Resuming is not a new session.
//
// It must preserve identity, actual start time,
// working date and original start context.
//
// The coordinator may emit a resume event,
// but the domain record does not require
// an artificial revision or activity entry.

export function resumeSession(

  value,

  workingDayValue

) {

  const relationship =
    validateSessionWorkingDay(

      value,

      workingDayValue,

      {

        requireActiveDay: true

      }

    );

  const current = relationship.session;

  if (

    current.status !== SESSION_STATUS.ACTIVE

  ) {

    fail(
      "Only an active session may be resumed.",
      "SESSION_NOT_ACTIVE"
    );

  }

  return clone(current);

}

// --------------------------------------------------
// Begin session closure
// --------------------------------------------------

// Closing stores the original termination request.
//
// Recovery must reuse this request rather than
// calculate a different end timestamp.

export function prepareSessionClosure(

  value,

  {

    operationId,

    profileId = getActiveProfileId(),

    timestamp = Date.now(),

    reason = SESSION_END_REASON.MANUAL

  } = {}

) {

  const current =
    normalizeSession(value);

  validateSessionOperationId(
    operationId
  );

  validateEndReason(reason);

  if (

    current.status === SESSION_STATUS.CLOSING ||

    current.status === SESSION_STATUS.CLOSED

  ) {

    if (

      current.endOperationId === operationId

    ) {

      if (current.endReason !== reason) {

        fail(
          "Session closure reason mismatch.",
          "OPERATION_MISMATCH"
        );

      }

      return clone(current);

    }

    fail(
      "Session already has a closing operation.",
      "SESSION_ALREADY_CLOSING"
    );

  }

  if (

    current.startOperationId === operationId

  ) {

    fail(
      "Operation ID has already been used.",
      "DUPLICATE_OPERATION_ID"
    );

  }

  const endContext =
    workingDay.createContext({

      profileId,

      timestamp

    });

  return normalizeSession({

    ...current,

    revision: nextRevision(
      current.revision
    ),

    status: SESSION_STATUS.CLOSING,

    endedAt: endContext.iso,

    endContext,

    endOperationId: operationId,

    endReason: reason

  });

}

// --------------------------------------------------
// Finalize session closure
// --------------------------------------------------

// Finalization does not close the working day.
//
// Only the lifecycle coordinator may perform
// the separate working day closure operation.

export function finalizeSessionClosure(

  value,

  {

    operationId

  } = {}

) {

  const current =
    normalizeSession(value);

  validateSessionOperationId(
    operationId
  );

  if (

    current.endOperationId !== operationId

  ) {

    fail(
      "Session closure operation mismatch.",
      "OPERATION_MISMATCH"
    );

  }

  if (

    current.status === SESSION_STATUS.CLOSED

  ) {

    return clone(current);

  }

  if (

    current.status !== SESSION_STATUS.CLOSING

  ) {

    fail(
      "Session is not ready to close.",
      "INVALID_SESSION_STATE"
    );

  }

  return normalizeSession({

    ...current,

    revision: nextRevision(
      current.revision
    ),

    status: SESSION_STATUS.CLOSED

  });

}

// --------------------------------------------------
// Current session storage format
// --------------------------------------------------

export function createEmptySessionState() {

  return {

    schemaVersion: SCHEMA_VERSION,

    current: null

  };

}

export function normalizeSessionState(value) {

  if (value === null) {

    return createEmptySessionState();

  }

  if (!isRecord(value)) {

    fail(
      "Invalid current session state.",
      "INVALID_SESSION_STATE"
    );

  }

  validateSchemaVersion(
    value.schemaVersion
  );

  const current = value.current === null

    ? null

    : normalizeSession(value.current);

  if (

    current?.status === SESSION_STATUS.CLOSED

  ) {

    fail(
      "Closed sessions belong to history.",
      "INVALID_SESSION_STATE"
    );

  }

  return {

    ...clone(value),

    schemaVersion: SCHEMA_VERSION,

    current

  };

}

export function setCurrentSession(

  state,

  session

) {

  const currentState =
    normalizeSessionState(state);

  if (

    currentState.current !== null &&

    session !== null &&

    currentState.current.id !== session.id

  ) {

    fail(
      "Another system session is already active.",
      "ACTIVE_SESSION_EXISTS"
    );

  }

  return normalizeSessionState({

    ...currentState,

    current: session

  });

}

// --------------------------------------------------
// Session history
// --------------------------------------------------

export function createEmptySessionHistory() {

  return {

    schemaVersion: SCHEMA_VERSION,

    records: []

  };

}

export function normalizeSessionHistory(value) {

  if (value === null) {

    return createEmptySessionHistory();

  }

  if (

    !isRecord(value) ||

    !Array.isArray(value.records)

  ) {

    fail(
      "Invalid session history.",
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
      normalizeSession(item);

    if (

      record.status !== SESSION_STATUS.CLOSED

    ) {

      fail(
        "Session history contains an open record.",
        "INVALID_HISTORY"
      );

    }

    if (ids.has(record.id)) {

      fail(
        "Duplicate session ID.",
        "DUPLICATE_SESSION"
      );

    }

    for (const operationId of [

      record.startOperationId,

      record.endOperationId

    ]) {

      if (operationIds.has(operationId)) {

        fail(
          "Duplicate session operation.",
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
// Append completed session
// --------------------------------------------------

export function appendSessionHistory(

  history,

  value

) {

  const current =
    normalizeSessionHistory(history);

  const record =
    normalizeSession(value);

  if (

    record.status !== SESSION_STATUS.CLOSED

  ) {

    fail(
      "Only closed sessions may be archived.",
      "INVALID_SESSION_STATE"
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
      "Conflicting session history record.",
      "HISTORY_CONFLICT"
    );

  }

  return normalizeSessionHistory({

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

export function findSessionInHistory(

  history,

  id

) {

  validateSessionId(id);

  const current =
    normalizeSessionHistory(history);

  return clone(

    current.records.find(

      item => item.id === id

    ) || null

  );

}

export function findSessionByOperation(

  history,

  operationId

) {

  validateSessionOperationId(
    operationId
  );

  const current =
    normalizeSessionHistory(history);

  return clone(

    current.records.find(item =>

      item.startOperationId === operationId ||

      item.endOperationId === operationId

    ) || null

  );

}

// --------------------------------------------------
// Sessions by working day
// --------------------------------------------------

export function getSessionsForWorkingDay(

  history,

  workingDayId

) {

  workingDay.validateId(
    workingDayId
  );

  const current =
    normalizeSessionHistory(history);

  return current.records

    .filter(item =>

      item.workingDayId === workingDayId

    )

    .map(clone);

}

// --------------------------------------------------
// Sessions by working date
// --------------------------------------------------

// Several independent working days may share
// the same working date.
//
// Use workingDayId for identity-based grouping.

export function getSessionsForWorkingDate(

  history,

  workingDate

) {

  workingDay.validateDate(
    workingDate
  );

  const current =
    normalizeSessionHistory(history);

  return current.records

    .filter(item =>

      item.workingDate === workingDate

    )

    .map(clone);

}

// --------------------------------------------------
// History relationship validation
// --------------------------------------------------

// Every archived session must belong to
// either the current working day or an existing
// archived working day.
//
// The coordinator calls this after recovery
// and before committing a new transition.

export function validateSessionHistoryRelationships(

  history,

  workingDayState,

  workingDayHistory

) {

  const current =
    normalizeSessionHistory(history);

  const dayState =
    workingDay.normalizeState(
      workingDayState
    );

  const dayHistory =
    workingDay.normalizeHistory(
      workingDayHistory
    );

  const days = new Map(

    dayHistory.records.map(

      item => [item.id, item]

    )

  );

  if (dayState.current) {

    const activeDay = dayState.current;

    if (days.has(activeDay.id)) {

      fail(
        "Working day exists in both current state and history.",
        "WORKING_DAY_STATE_CONFLICT"
      );

    }

    days.set(

      activeDay.id,

      activeDay

    );

  }

  for (const session of current.records) {

    const day = days.get(
      session.workingDayId
    );

    if (!day) {

      fail(
        "Archived session has no related working day.",
        "WORKING_DAY_NOT_FOUND"
      );

    }

    validateSessionWorkingDay(

      session,

      day

    );

  }

  return true;

}

// --------------------------------------------------
// Combined state validation
// --------------------------------------------------

export function validateSessionStateRelationships({

  sessionState,

  sessionHistory,

  workingDayState,

  workingDayHistory

} = {}) {

  const state =
    normalizeSessionState(
      sessionState
    );

  const history =
    normalizeSessionHistory(
      sessionHistory
    );

  const dayState =
    workingDay.normalizeState(
      workingDayState
    );

  const dayHistory =
    workingDay.normalizeHistory(
      workingDayHistory
    );

  validateSessionHistoryRelationships(

    history,

    dayState,

    dayHistory

  );

  if (!state.current) {

    return true;

  }

  const current = state.current;

  if (!dayState.current) {

    fail(
      "Current session has no current working day.",
      "ACTIVE_WORKING_DAY_REQUIRED"
    );

  }

  validateSessionWorkingDay(

    current,

    dayState.current

  );

  for (const record of history.records) {

    if (record.id === current.id) {

      fail(
        "Session exists in both current state and history.",
        "SESSION_STATE_CONFLICT"
      );

    }

    for (const operationId of [

      current.startOperationId,

      current.endOperationId

    ]) {

      if (operationId === null) {

        continue;

      }

      if (

        record.startOperationId === operationId ||

        record.endOperationId === operationId

      ) {

        fail(
          "Current session operation conflicts with history.",
          "DUPLICATE_OPERATION_ID"
        );

      }

    }

  }

  return true;

}

// --------------------------------------------------
// Session display information
// --------------------------------------------------

// Session information describes system state.
//
// It does not measure activity, focus,
// productivity or actual work duration.

export function getSessionInfo(

  value,

  {

    profileId = getActiveProfileId(),

    timestamp = Date.now()

  } = {}

) {

  const context =
    workingDay.createContext({

      profileId,

      timestamp

    });

  if (value === null) {

    return {

      hasSession: false,

      sessionId: null,

      workingDayId: null,

      workingDate: null,

      status: null,

      startedAt: null,

      endedAt: null,

      actualDate: context.date,

      actualTime: context.time,

      differentDates: false,

      active: false,

      canResume: false,

      activityTrackingEnabled: false,

      clockOrderUncertain: false

    };

  }

  const record =
    normalizeSession(value);

  return {

    hasSession: true,

    sessionId: record.id,

    workingDayId: record.workingDayId,

    workingDate: record.workingDate,

    status: record.status,

    startedAt: record.startedAt,

    endedAt: record.endedAt,

    startProfileId:
      record.startContext.profileId,

    startTimeZone:
      record.startContext.effectiveTimeZone,

    endProfileId:
      record.endContext?.profileId ?? null,

    endTimeZone:
      record.endContext?.effectiveTimeZone ?? null,

    actualDate: context.date,

    actualTime: context.time,

    differentDates:

      record.workingDate !== context.date,

    active:

      record.status === SESSION_STATUS.ACTIVE,

    canResume:

      record.status === SESSION_STATUS.ACTIVE,

    activityTrackingEnabled: false,

    clockOrderUncertain:

      record.clockOrderUncertain ||

      (

        record.status === SESSION_STATUS.ACTIVE &&

        context.timestamp <
          Date.parse(record.startedAt)

      ),

    endReason: record.endReason

  };

}

// --------------------------------------------------
// Public interface
// --------------------------------------------------

export const sessions = Object.freeze({

  config: SESSION_CONFIG,

  keys: SESSION_KEYS,

  status: SESSION_STATUS,

  endReason: SESSION_END_REASON,

  createId: createSessionId,

  validateId: validateSessionId,

  validateOperationId:
    validateSessionOperationId,

  normalize:
    normalizeSession,

  validateWorkingDay:
    validateSessionWorkingDay,

  create:
    createSession,

  resume:
    resumeSession,

  prepareClosure:
    prepareSessionClosure,

  finalizeClosure:
    finalizeSessionClosure,

  createEmptyState:
    createEmptySessionState,

  normalizeState:
    normalizeSessionState,

  setCurrent:
    setCurrentSession,

  createEmptyHistory:
    createEmptySessionHistory,

  normalizeHistory:
    normalizeSessionHistory,

  appendHistory:
    appendSessionHistory,

  findInHistory:
    findSessionInHistory,

  findByOperation:
    findSessionByOperation,

  getForWorkingDay:
    getSessionsForWorkingDay,

  getForWorkingDate:
    getSessionsForWorkingDate,

  validateHistoryRelationships:
    validateSessionHistoryRelationships,

  validateStateRelationships:
    validateSessionStateRelationships,

  getInfo:
    getSessionInfo

});

export default sessions;
