
// ==================================================
// DUAL. — Working Day and Session Lifecycle
// Foundation 01.7 — Working Day & Sessions
// ==================================================

import { CONFIG } from "./config.js";

import {
  getActiveProfileId
} from "./profiles.js";

import { storage } from "./storage.js";

import {
  EVENTS,
  emit
} from "./events.js";

import workingDay from "./working-day.js";

import sessions from "./sessions.js";

// --------------------------------------------------
// Configuration
// --------------------------------------------------

const SCHEMA_VERSION =
  CONFIG.sessions.schemaVersion;

const SCOPE =
  CONFIG.sessions.scope;

const NAMESPACE =
  CONFIG.storage.local.namespace;

const SOURCE =
  "session-lifecycle";

const LOCK_NAME =
  `${NAMESPACE}:system:session-lifecycle`;

const KEYS = Object.freeze({

  workingDay:
    workingDay.keys.current,

  workingDayHistory:
    workingDay.keys.history,

  session:
    sessions.keys.current,

  sessionHistory:
    sessions.keys.history,

  transition:
    sessions.keys.transition

});

const STATE_KEYS = Object.freeze([

  "workingDay",

  "workingDayHistory",

  "session",

  "sessionHistory"

]);

export const SESSION_ACTIONS = Object.freeze({

  START_WORKING_DAY:
    "start-working-day",

  START_SESSION:
    "start-session",

  END_SESSION:
    "end-session",

  END_WORKING_DAY:
    "end-working-day"

});

export const TRANSITION_STATUS = Object.freeze({

  PREPARED: "prepared",

  APPLYING: "applying",

  COMMITTED: "committed"

});

// --------------------------------------------------
// Errors
// --------------------------------------------------

export class SessionLifecycleError extends Error {

  constructor(
    message,
    code = "SESSION_LIFECYCLE_ERROR",
    cause = null
  ) {

    super(message);

    this.name =
      "SessionLifecycleError";

    this.code = code;

    this.cause = cause;

  }

}

function fail(message, code) {

  throw new SessionLifecycleError(
    message,
    code
  );

}

// --------------------------------------------------
// Runtime state
// --------------------------------------------------

let initialized = false;

let initializationPromise = null;

let operationQueue = Promise.resolve();

let storageListenerInstalled = false;

let externalRefreshPending = false;

let lifecycleGeneration = 0;

let lastState = null;

let lastError = null;

let recovering = false;

let transitioning = false;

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

function canonicalize(value) {

  if (Array.isArray(value)) {

    return value.map(canonicalize);

  }

  if (isRecord(value)) {

    return Object.fromEntries(

      Object.keys(value)

        .sort()

        .map(key => [

          key,

          canonicalize(value[key])

        ])

    );

  }

  return value;

}

function equalData(left, right) {

  return (

    JSON.stringify(
      canonicalize(left)
    ) ===

    JSON.stringify(
      canonicalize(right)
    )

  );

}

function validateRevision(value) {

  if (

    !Number.isSafeInteger(value) ||

    value < 0

  ) {

    fail(
      "Invalid storage revision.",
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

function validateAction(action) {

  if (

    !Object.values(SESSION_ACTIONS)
      .includes(action)

  ) {

    fail(
      "Unsupported session action.",
      "INVALID_ACTION"
    );

  }

  return action;

}

function validateOperationId(value) {

  return workingDay.validateOperationId(
    value
  );

}

export function createSessionOperationId() {

  return `session-operation-${crypto.randomUUID()}`;

}

function validateConfirmation(confirmed) {

  if (confirmed !== true) {

    fail(
      "Explicit confirmation is required.",
      "CONFIRMATION_REQUIRED"
    );

  }

}

function safeEmit(eventName, detail = {}) {

  if (typeof eventName !== "string") {

    return;

  }

  try {

    emit(
      eventName,
      clone(detail)
    );

  } catch {

    // Event delivery must not invalidate
    // an already committed local transition.

  }

}

function rememberError(error) {

  lastError = {

    code:
      error?.code ||
      "SESSION_LIFECYCLE_ERROR",

    timestamp:
      new Date().toISOString()

  };

}

// --------------------------------------------------
// Cross-tab coordination
// --------------------------------------------------

// A per-tab queue is not enough to prevent
// duplicate sessions across browser tabs.
//
// All lifecycle operations must use the same
// exclusive Web Lock for this storage namespace.
//
// No unsafe write fallback is provided.

export function isSessionLockAvailable() {

  return Boolean(

    typeof navigator !== "undefined" &&

    navigator.locks &&

    typeof navigator.locks.request === "function"

  );

}

function enqueue(operation) {

  const result = operationQueue.then(
    operation
  );

  operationQueue = result.catch(
    () => {}
  );

  return result;

}

function withExclusiveLock(operation) {

  return enqueue(async () => {

    if (!isSessionLockAvailable()) {

      fail(
        "Safe cross-tab coordination is unavailable.",
        "SESSION_LOCK_UNAVAILABLE"
      );

    }

    return navigator.locks.request(

      LOCK_NAME,

      {

        mode: "exclusive"

      },

      async lock => {

        if (!lock) {

          fail(
            "Session operation lock is unavailable.",
            "SESSION_LOCK_UNAVAILABLE"
          );

        }

        return operation();

      }

    );

  });

}

// --------------------------------------------------
// Storage helpers
// --------------------------------------------------

function storageOptions(extra = {}) {

  return {

    provider: "local",

    scope: SCOPE,

    ...extra

  };

}

async function readEnvelope(key) {

  const record = await storage.readRecord(

    key,

    storageOptions({

      maxSchemaVersion:
        SCHEMA_VERSION

    })

  );

  if (record === null) {

    return {

      revision: 0,

      data: null

    };

  }

  if (

    record.schemaVersion !==
      SCHEMA_VERSION

  ) {

    fail(
      "Unsupported lifecycle storage schema.",
      "INVALID_SCHEMA"
    );

  }

  const revision =
    validateRevision(
      record.revision ?? 0
    );

  return {

    revision,

    data: clone(record.data)

  };

}

async function writeEnvelope(

  key,

  data,

  expectedRevision,

  operationId

) {

  validateRevision(expectedRevision);

  validateOperationId(operationId);

  const saved = await storage.write(

    key,

    clone(data),

    storageOptions({

      schemaVersion:
        SCHEMA_VERSION,

      expectedRevision,

      visibility: "private",

      source: SOURCE,

      operationId

    })

  );

  const expectedNext =
    nextRevision(expectedRevision);

  if (

    saved.revision !== expectedNext ||

    !equalData(saved.data, data)

  ) {

    fail(
      "Lifecycle write returned unexpected data.",
      "WRITE_VERIFICATION_FAILED"
    );

  }

  const verified =
    await readEnvelope(key);

  if (

    verified.revision !== expectedNext ||

    !equalData(verified.data, data)

  ) {

    fail(
      "Lifecycle write could not be verified.",
      "WRITE_VERIFICATION_FAILED"
    );

  }

  return verified;

}

// --------------------------------------------------
// State validation
// --------------------------------------------------

function normalizeStateValue(name, value) {

  switch (name) {

    case "workingDay":

      return workingDay.normalizeState(
        value
      );

    case "workingDayHistory":

      return workingDay.normalizeHistory(
        value
      );

    case "session":

      return sessions.normalizeState(
        value
      );

    case "sessionHistory":

      return sessions.normalizeHistory(
        value
      );

    default:

      fail(
        "Unknown lifecycle state key.",
        "INVALID_STATE_KEY"
      );

  }

}

function normalizeState(values) {

  if (!isRecord(values)) {

    fail(
      "Invalid lifecycle state.",
      "INVALID_STATE"
    );

  }

  const state = {};

  for (const name of STATE_KEYS) {

    state[name] =
      normalizeStateValue(

        name,

        values[name]

      );

  }

  sessions.validateStateRelationships({

    sessionState:
      state.session,

    sessionHistory:
      state.sessionHistory,

    workingDayState:
      state.workingDay,

    workingDayHistory:
      state.workingDayHistory

  });

  const currentDay =
    state.workingDay.current;

  const currentSession =
    state.session.current;

  // Closing records are permitted only
  // during a recoverable transition.

  if (

    currentDay?.status ===
      workingDay.status.CLOSING ||

    currentSession?.status ===
      sessions.status.CLOSING

  ) {

    fail(
      "Unfinished closing state requires recovery.",
      "SESSION_RECOVERY_REQUIRED"
    );

  }

  // Validate identity and operation uniqueness
  // across current records and history.

  const dayRecords = [

    ...state.workingDayHistory.records,

    ...(currentDay ? [currentDay] : [])

  ];

  const sessionRecords = [

    ...state.sessionHistory.records,

    ...(currentSession ? [currentSession] : [])

  ];

  const dayIds = new Set();

  const sessionIds = new Set();

  const dayOperations = new Map();

  const sessionOperations = new Map();

  for (const day of dayRecords) {

    if (dayIds.has(day.id)) {

      fail(
        "Duplicate working day identity.",
        "WORKING_DAY_STATE_CONFLICT"
      );

    }

    dayIds.add(day.id);

    for (const operationId of [

      day.startOperationId,

      day.endOperationId

    ]) {

      if (operationId === null) {

        continue;

      }

      if (dayOperations.has(operationId)) {

        fail(
          "Duplicate working day operation.",
          "DUPLICATE_OPERATION_ID"
        );

      }

      dayOperations.set(
        operationId,
        day
      );

    }

  }

  for (const session of sessionRecords) {

    if (sessionIds.has(session.id)) {

      fail(
        "Duplicate session identity.",
        "SESSION_STATE_CONFLICT"
      );

    }

    sessionIds.add(session.id);

    for (const operationId of [

      session.startOperationId,

      session.endOperationId

    ]) {

      if (operationId === null) {

        continue;

      }

      if (
        sessionOperations.has(operationId)
      ) {

        fail(
          "Duplicate session operation.",
          "DUPLICATE_OPERATION_ID"
        );

      }

      sessionOperations.set(
        operationId,
        session
      );

      const day =
        dayOperations.get(operationId);

      if (!day) {

        continue;

      }

      // Ending a working day may close its
      // active session using the same operation.

      const validSharedOperation =

        day.endOperationId === operationId &&

        session.endOperationId === operationId &&

        session.workingDayId === day.id &&

        session.endReason ===
          sessions.endReason.WORKING_DAY_END;

      if (!validSharedOperation) {

        fail(
          "Conflicting lifecycle operation identity.",
          "DUPLICATE_OPERATION_ID"
        );

      }

    }

  }

  return state;

}

// --------------------------------------------------
// Read complete state
// --------------------------------------------------

async function readStateEnvelopes() {

  const result = {};

  for (const name of STATE_KEYS) {

    result[name] = await readEnvelope(

      KEYS[name]

    );

  }

  return result;

}

function stateFromEnvelopes(envelopes) {

  const values = {};

  for (const name of STATE_KEYS) {

    values[name] =
      envelopes[name].data;

  }

  return normalizeState(values);

}

function createPublicState(

  state,

  envelopes

) {

  return {

    schemaVersion:
      SCHEMA_VERSION,

    workingDay:
      clone(state.workingDay.current),

    session:
      clone(state.session.current),

    workingDayHistory:
      clone(
        state.workingDayHistory.records
      ),

    sessionHistory:
      clone(
        state.sessionHistory.records
      ),

    revisions:
      Object.fromEntries(

        STATE_KEYS.map(name => [

          name,

          envelopes[name].revision

        ])

      ),

    hasWorkingDay:
      state.workingDay.current !== null,

    hasSession:
      state.session.current !== null,

    activityTrackingEnabled:
      false

  };

}

async function readStableState() {

  const envelopes =
    await readStateEnvelopes();

  const state =
    stateFromEnvelopes(envelopes);

  lastState =
    createPublicState(

      state,

      envelopes

    );

  return {

    envelopes,

    state,

    publicState: clone(lastState)

  };

}

// --------------------------------------------------
// Operation identity lookup
// --------------------------------------------------

function findExistingOperation(

  state,

  operationId

) {

  const days = [

    ...state.workingDayHistory.records,

    ...(state.workingDay.current

      ? [state.workingDay.current]

      : [])

  ];

  const sessionRecords = [

    ...state.sessionHistory.records,

    ...(state.session.current

      ? [state.session.current]

      : [])

  ];

  for (const day of days) {

    if (

      day.startOperationId === operationId

    ) {

      return {

        action:
          SESSION_ACTIONS.START_WORKING_DAY,

        record: clone(day)

      };

    }

    if (

      day.endOperationId === operationId

    ) {

      return {

        action:
          SESSION_ACTIONS.END_WORKING_DAY,

        record: clone(day)

      };

    }

  }

  for (const session of sessionRecords) {

    if (

      session.startOperationId === operationId

    ) {

      return {

        action:
          SESSION_ACTIONS.START_SESSION,

        record: clone(session)

      };

    }

    if (

      session.endOperationId === operationId

    ) {

      return {

        action:

          session.endReason ===
            sessions.endReason.WORKING_DAY_END

            ? SESSION_ACTIONS.END_WORKING_DAY

            : SESSION_ACTIONS.END_SESSION,

        record: clone(session)

      };

    }

  }

  return null;

}

function validateReplay(

  existing,

  action,

  options

) {

  if (existing.action !== action) {

    fail(
      "Operation ID belongs to another action.",
      "OPERATION_ID_CONFLICT"
    );

  }

  const record = existing.record;

  if (

    action ===
      SESSION_ACTIONS.END_SESSION &&

    options.sessionId !== record.id

  ) {

    fail(
      "Operation belongs to another session.",
      "OPERATION_ID_CONFLICT"
    );

  }

  if (

    action ===
      SESSION_ACTIONS.END_WORKING_DAY &&

    options.workingDayId !== record.id

  ) {

    fail(
      "Operation belongs to another working day.",
      "OPERATION_ID_CONFLICT"
    );

  }

  if (

    action ===
      SESSION_ACTIONS.START_SESSION &&

    options.workingDayId !==
      record.workingDayId

  ) {

    fail(
      "Operation belongs to another working day.",
      "OPERATION_ID_CONFLICT"
    );

  }

  if (

    action ===
      SESSION_ACTIONS.START_WORKING_DAY &&

    options.workingDate !== undefined &&

    options.workingDate !== record.workingDate

  ) {

    fail(
      "Operation belongs to another working date.",
      "OPERATION_ID_CONFLICT"
    );

  }

  return clone(record);

}

// --------------------------------------------------
// Target identity and revision protection
// --------------------------------------------------

function requireCurrentDay(

  state,

  workingDayId

) {

  workingDay.validateId(
    workingDayId
  );

  const day =
    state.workingDay.current;

  if (!day) {

    fail(
      "There is no active working day.",
      "ACTIVE_WORKING_DAY_REQUIRED"
    );

  }

  if (day.id !== workingDayId) {

    fail(
      "Working day identity has changed.",
      "STALE_WORKING_DAY"
    );

  }

  return day;

}

function requireCurrentSession(

  state,

  sessionId

) {

  sessions.validateId(
    sessionId
  );

  const session =
    state.session.current;

  if (!session) {

    fail(
      "There is no active session.",
      "ACTIVE_SESSION_REQUIRED"
    );

  }

  if (session.id !== sessionId) {

    fail(
      "Session identity has changed.",
      "STALE_SESSION"
    );

  }

  return session;

}

function checkExpectedRevision(

  record,

  expectedRevision

) {

  if (expectedRevision === undefined) {

    return;

  }

  validateRevision(expectedRevision);

  if (

    record.revision !== expectedRevision

  ) {

    fail(
      "Lifecycle record revision has changed.",
      "REVISION_CONFLICT"
    );

  }

}

// --------------------------------------------------
// Transaction plan builder
// --------------------------------------------------

// A plan contains all writes in their exact
// required order.
//
// Each step records its expected revision,
// previous data and target data.
//
// During recovery, an already applied step
// is recognized by its revision and content.

function createPlanBuilder(envelopes) {

  const simulated =
    clone(envelopes);

  const steps = [];

  function add(name, value) {

    if (!STATE_KEYS.includes(name)) {

      fail(
        "Invalid transition state key.",
        "INVALID_STATE_KEY"
      );

    }

    const previous = simulated[name];

    const target =
      normalizeStateValue(
        name,
        value
      );

    if (equalData(previous.data, target)) {

      return;

    }

    steps.push({

      name,

      expectedRevision:
        previous.revision,

      before:
        clone(previous.data),

      after:
        clone(target)

    });

    simulated[name] = {

      revision:
        nextRevision(previous.revision),

      data:
        clone(target)

    };

  }

  function finish() {

    // Validate the final combined state.
    // Intermediate closing states may exist
    // only while the durable journal is present.

    stateFromEnvelopes(simulated);

    return {

      steps:
        clone(steps),

      target:
        clone(simulated)

    };

  }

  return {

    add,

    finish

  };

}

// --------------------------------------------------
// Session closure planning
// --------------------------------------------------

function planSessionClosure(

  builder,

  state,

  session,

  options

) {

  const closing =
    sessions.prepareClosure(

      session,

      options

    );

  const closed =
    sessions.finalizeClosure(

      closing,

      {

        operationId:
          options.operationId

      }

    );

  builder.add(

    "session",

    sessions.setCurrent(

      state.session,

      closing

    )

  );

  builder.add(

    "sessionHistory",

    sessions.appendHistory(

      state.sessionHistory,

      closed

    )

  );

  builder.add(

    "session",

    sessions.setCurrent(

      state.session,

      null

    )

  );

  return closed;

}

// --------------------------------------------------
// Working day closure planning
// --------------------------------------------------

function planWorkingDayClosure(

  builder,

  state,

  day,

  options

) {

  const closing =
    workingDay.prepareClosure(

      day,

      options

    );

  const closed =
    workingDay.finalizeClosure(

      closing,

      {

        operationId:
          options.operationId,

        // The transaction plan ensures that
        // session closure is committed first.

        activeSession: null

      }

    );

  builder.add(

    "workingDay",

    workingDay.setCurrent(

      state.workingDay,

      closing

    )

  );

  builder.add(

    "workingDayHistory",

    workingDay.appendHistory(

      state.workingDayHistory,

      closed

    )

  );

  builder.add(

    "workingDay",

    workingDay.setCurrent(

      state.workingDay,

      null

    )

  );

  return closed;

}

// --------------------------------------------------
// Create transition plan
// --------------------------------------------------

function createTransition(

  action,

  options,

  stable

) {

  validateAction(action);

  const operationId =
    validateOperationId(
      options.operationId
    );

  const state = stable.state;

  const builder =
    createPlanBuilder(
      stable.envelopes
    );

  const timestamp =
    Date.now();

  const profileId =
    getActiveProfileId();

  let result = null;

  let affectedSession = null;

  switch (action) {

    // ----------------------------------------------
    // Start working day
    // ----------------------------------------------

    case SESSION_ACTIONS.START_WORKING_DAY: {

      if (state.workingDay.current) {

        fail(
          "A working day is already active.",
          "ACTIVE_WORKING_DAY_EXISTS"
        );

      }

      if (state.session.current) {

        fail(
          "Unexpected active session.",
          "SESSION_STATE_CONFLICT"
        );

      }

      result =
        workingDay.create({

          operationId,

          workingDate:
            options.workingDate,

          timestamp,

          profileId

        });

      builder.add(

        "workingDay",

        workingDay.setCurrent(

          state.workingDay,

          result

        )

      );

      break;

    }

    // ----------------------------------------------
    // Start session
    // ----------------------------------------------

    case SESSION_ACTIONS.START_SESSION: {

      const day =
        requireCurrentDay(

          state,

          options.workingDayId

        );

      if (state.session.current) {

        fail(
          "A session is already active. Resume it instead.",
          "ACTIVE_SESSION_EXISTS"
        );

      }

      result =
        sessions.create({

          workingDay: day,

          operationId,

          timestamp,

          profileId

        });

      builder.add(

        "session",

        sessions.setCurrent(

          state.session,

          result

        )

      );

      break;

    }

    // ----------------------------------------------
    // End session
    // ----------------------------------------------

    case SESSION_ACTIONS.END_SESSION: {

      validateConfirmation(
        options.confirmed
      );

      const session =
        requireCurrentSession(

          state,

          options.sessionId

        );

      checkExpectedRevision(

        session,

        options.expectedRevision

      );

      result =
        planSessionClosure(

          builder,

          state,

          session,

          {

            operationId,

            timestamp,

            profileId,

            reason:
              sessions.endReason.MANUAL

          }

        );

      break;

    }

    // ----------------------------------------------
    // End working day
    // ----------------------------------------------

    case SESSION_ACTIONS.END_WORKING_DAY: {

      validateConfirmation(
        options.confirmed
      );

      const day =
        requireCurrentDay(

          state,

          options.workingDayId

        );

      checkExpectedRevision(

        day,

        options.expectedRevision

      );

      const activeSession =
        state.session.current;

      if (activeSession) {

        // Never silently close an unexpected
        // session from a stale interface.

        if (

          options.endActiveSession !== true ||

          options.sessionId !== activeSession.id

        ) {

          fail(
            "The active session requires explicit closure confirmation.",
            "ACTIVE_SESSION_CONFIRMATION_REQUIRED"
          );

        }

        affectedSession =
          planSessionClosure(

            builder,

            state,

            activeSession,

            {

              operationId,

              timestamp,

              profileId,

              reason:
                sessions.endReason.WORKING_DAY_END

            }

          );

      }

      result =
        planWorkingDayClosure(

          builder,

          state,

          day,

          {

            operationId,

            timestamp,

            profileId

          }

        );

      break;

    }

    default:

      fail(
        "Unsupported lifecycle action.",
        "INVALID_ACTION"
      );

  }

  const plan =
    builder.finish();

  if (!plan.steps.length) {

    fail(
      "Transition has no state changes.",
      "EMPTY_TRANSITION"
    );

  }

  return {

    schemaVersion:
      SCHEMA_VERSION,

    operationId,

    action,

    status:
      TRANSITION_STATUS.PREPARED,

    createdAt:
      new Date(timestamp).toISOString(),

    completedSteps: 0,

    before:
      clone(stable.envelopes),

    target:
      plan.target,

    steps:
      plan.steps,

    result:
      clone(result),

    affectedSession:
      clone(affectedSession)

  };

}

// --------------------------------------------------
// Validate stored envelopes
// --------------------------------------------------

function normalizeStoredEnvelopes(value) {

  if (!isRecord(value)) {

    fail(
      "Invalid transition state snapshot.",
      "INVALID_TRANSITION"
    );

  }

  const result = {};

  for (const name of STATE_KEYS) {

    const envelope = value[name];

    if (

      !isRecord(envelope) ||

      !Object.hasOwn(envelope, "data")

    ) {

      fail(
        "Invalid transition envelope.",
        "INVALID_TRANSITION"
      );

    }

    const revision =
      validateRevision(
        envelope.revision
      );

    normalizeStateValue(

      name,

      envelope.data

    );

    result[name] = {

      revision,

      data:
        clone(envelope.data)

    };

  }

  return result;

}

// --------------------------------------------------
// Transition structure validation
// --------------------------------------------------

function normalizeTransition(value) {

  if (

    !isRecord(value) ||

    value.schemaVersion !==
      SCHEMA_VERSION ||

    !Array.isArray(value.steps) ||

    value.steps.length < 1 ||

    value.steps.length > 6

  ) {

    fail(
      "Invalid lifecycle transition.",
      "INVALID_TRANSITION"
    );

  }

  const action =
    validateAction(value.action);

  const operationId =
    validateOperationId(
      value.operationId
    );

  if (

    !Object.values(TRANSITION_STATUS)
      .includes(value.status)

  ) {

    fail(
      "Invalid transition status.",
      "INVALID_TRANSITION"
    );

  }

  const completedSteps =
    value.completedSteps;

  if (

    !Number.isSafeInteger(completedSteps) ||

    completedSteps < 0 ||

    completedSteps > value.steps.length

  ) {

    fail(
      "Invalid transition progress.",
      "INVALID_TRANSITION"
    );

  }

  if (

    value.status ===
      TRANSITION_STATUS.PREPARED &&

    completedSteps !== 0

  ) {

    fail(
      "Prepared transition has invalid progress.",
      "INVALID_TRANSITION"
    );

  }

  if (

    value.status ===
      TRANSITION_STATUS.COMMITTED &&

    completedSteps !== value.steps.length

  ) {

    fail(
      "Committed transition is incomplete.",
      "INVALID_TRANSITION"
    );

  }

  const before =
    normalizeStoredEnvelopes(
      value.before
    );

  const target =
    normalizeStoredEnvelopes(
      value.target
    );

  stateFromEnvelopes(before);

  stateFromEnvelopes(target);

  const simulated =
    clone(before);

  const steps = value.steps.map(step => {

    if (

      !isRecord(step) ||

      !STATE_KEYS.includes(step.name)

    ) {

      fail(
        "Invalid transition step.",
        "INVALID_TRANSITION"
      );

    }

    const previous =
      simulated[step.name];

    if (

      previous.revision !==
        step.expectedRevision ||

      !equalData(previous.data, step.before)

    ) {

      fail(
        "Transition step chain is inconsistent.",
        "INVALID_TRANSITION"
      );

    }

    const after =
      normalizeStateValue(

        step.name,

        step.after

      );

    if (

      !equalData(after, step.after) ||

      equalData(step.before, after)

    ) {

      fail(
        "Invalid transition step target.",
        "INVALID_TRANSITION"
      );

    }

    simulated[step.name] = {

      revision:
        nextRevision(
          previous.revision
        ),

      data:
        clone(after)

    };

    return {

      ...clone(step),

      name:
        step.name,

      expectedRevision:
        previous.revision,

      before:
        clone(previous.data),

      after

    };

  });

  if (!equalData(simulated, target)) {

    fail(
      "Transition target does not match its steps.",
      "INVALID_TRANSITION"
    );

  }

  const result =

    action === SESSION_ACTIONS.START_WORKING_DAY ||

    action === SESSION_ACTIONS.END_WORKING_DAY

      ? workingDay.normalize(value.result)

      : sessions.normalize(value.result);

  const affectedSession =

    value.affectedSession === null

      ? null

      : sessions.normalize(
          value.affectedSession
        );

  const transition = {

    ...clone(value),

    schemaVersion:
      SCHEMA_VERSION,

    operationId,

    action,

    status:
      value.status,

    createdAt:
      workingDay.normalizeTimestamp(
        value.createdAt
      ),

    completedSteps,

    before,

    target,

    steps,

    result,

    affectedSession

  };

  validateTransitionMeaning(transition);

  return transition;

}

// --------------------------------------------------
// Validate transition semantics
// --------------------------------------------------

// A syntactically valid journal is not enough.
//
// Recovery must also verify that the plan
// describes the declared operation and does
// not silently alter unrelated records.

function validateTransitionMeaning(transition) {

  const before =
    stateFromEnvelopes(
      transition.before
    );

  const target =
    stateFromEnvelopes(
      transition.target
    );

  const expected =
    clone(before);

  const builder =
    createPlanBuilder(
      transition.before
    );

  const result =
    transition.result;

  const operationId =
    transition.operationId;

  function validateClosure(

    original,

    closed,

    domain

  ) {

    if (

      !original ||

      original.status !==
        domain.status.ACTIVE ||

      original.id !== closed.id ||

      closed.status !==
        domain.status.CLOSED ||

      closed.revision !==
        original.revision + 2 ||

      closed.endOperationId !==
        operationId ||

      closed.endedAt !==
        transition.createdAt

    ) {

      fail(
        "Invalid stored closure result.",
        "INVALID_TRANSITION"
      );

    }

    const reconstructed = {

      ...original,

      revision:
        closed.revision,

      status:
        domain.status.CLOSED,

      endedAt:
        closed.endedAt,

      endContext:
        closed.endContext,

      endOperationId:
        closed.endOperationId,

      clockOrderUncertain:
        closed.clockOrderUncertain

    };

    if (domain === sessions) {

      reconstructed.endReason =
        closed.endReason;

    }

    if (

      !equalData(

        domain.normalize(reconstructed),

        closed

      )

    ) {

      fail(
        "Closure modifies unrelated record data.",
        "INVALID_TRANSITION"
      );

    }

  }

  function addSessionClosure(closed, reason) {

    const original =
      before.session.current;

    validateClosure(

      original,

      closed,

      sessions

    );

    if (closed.endReason !== reason) {

      fail(
        "Invalid session closure reason.",
        "INVALID_TRANSITION"
      );

    }

    const closing =
      sessions.normalize({

        ...closed,

        status:
          sessions.status.CLOSING,

        revision:
          closed.revision - 1

      });

    builder.add(

      "session",

      sessions.setCurrent(

        before.session,

        closing

      )

    );

    expected.sessionHistory =
      sessions.appendHistory(

        before.sessionHistory,

        closed

      );

    builder.add(

      "sessionHistory",

      expected.sessionHistory

    );

    expected.session =
      sessions.setCurrent(

        before.session,

        null

      );

    builder.add(

      "session",

      expected.session

    );

  }

  switch (transition.action) {

    case SESSION_ACTIONS.START_WORKING_DAY: {

      if (

        before.workingDay.current ||

        before.session.current ||

        result.status !==
          workingDay.status.ACTIVE ||

        result.startOperationId !==
          operationId ||

        result.startedAt !==
          transition.createdAt ||

        result.revision !== 1 ||

        transition.affectedSession !== null

      ) {

        fail(
          "Invalid working day start transition.",
          "INVALID_TRANSITION"
        );

      }

      expected.workingDay =
        workingDay.setCurrent(

          before.workingDay,

          result

        );

      builder.add(

        "workingDay",

        expected.workingDay

      );

      break;

    }

    case SESSION_ACTIONS.START_SESSION: {

      if (

        !before.workingDay.current ||

        before.session.current ||

        result.status !==
          sessions.status.ACTIVE ||

        result.startOperationId !==
          operationId ||

        result.startedAt !==
          transition.createdAt ||

        result.revision !== 1 ||

        transition.affectedSession !== null

      ) {

        fail(
          "Invalid session start transition.",
          "INVALID_TRANSITION"
        );

      }

      sessions.validateWorkingDay(

        result,

        before.workingDay.current,

        {

          requireActiveDay: true

        }

      );

      expected.session =
        sessions.setCurrent(

          before.session,

          result

        );

      builder.add(

        "session",

        expected.session

      );

      break;

    }

    case SESSION_ACTIONS.END_SESSION: {

      if (transition.affectedSession !== null) {

        fail(
          "Unexpected secondary session closure.",
          "INVALID_TRANSITION"
        );

      }

      addSessionClosure(

        result,

        sessions.endReason.MANUAL

      );

      break;

    }

    case SESSION_ACTIONS.END_WORKING_DAY: {

      validateClosure(

        before.workingDay.current,

        result,

        workingDay

      );

      if (before.session.current) {

        if (!transition.affectedSession) {

          fail(
            "Working day closure omits its active session.",
            "INVALID_TRANSITION"
          );

        }

        addSessionClosure(

          transition.affectedSession,

          sessions.endReason.WORKING_DAY_END

        );

      } else if (transition.affectedSession) {

        fail(
          "Unexpected session in day closure.",
          "INVALID_TRANSITION"
        );

      }

      const closing =
        workingDay.normalize({

          ...result,

          revision:
            result.revision - 1,

          status:
            workingDay.status.CLOSING

        });

      builder.add(

        "workingDay",

        workingDay.setCurrent(

          before.workingDay,

          closing

        )

      );

      expected.workingDayHistory =
        workingDay.appendHistory(

          before.workingDayHistory,

          result

        );

      builder.add(

        "workingDayHistory",

        expected.workingDayHistory

      );

      expected.workingDay =
        workingDay.setCurrent(

          before.workingDay,

          null

        );

      builder.add(

        "workingDay",

        expected.workingDay

      );

      break;

    }

  }

  if (!equalData(expected, target)) {

    fail(
      "Transition changes unrelated lifecycle state.",
      "INVALID_TRANSITION"
    );

  }

  const expectedPlan =
    builder.finish();

  if (

    !equalData(
      expectedPlan.steps,
      transition.steps
    ) ||

    !equalData(
      expectedPlan.target,
      transition.target
    )

  ) {

    fail(
      "Transition steps do not match the declared operation.",
      "INVALID_TRANSITION"
    );

  }

  return true;

}

// --------------------------------------------------
// Durable journal
// --------------------------------------------------

async function readTransition() {

  const envelope =
    await readEnvelope(
      KEYS.transition
    );

  return {

    revision:
      envelope.revision,

    data:

      envelope.data === null

        ? null

        : normalizeTransition(
            envelope.data
          )

  };

}

async function saveTransition(

  transition,

  expectedRevision

) {

  const normalized =
    normalizeTransition(transition);

  const saved =
    await writeEnvelope(

      KEYS.transition,

      normalized,

      expectedRevision,

      normalized.operationId

    );

  return {

    revision:
      saved.revision,

    data:
      normalized

  };

}

async function clearTransition(

  journalRevision,

  operationId

) {

  // Keep a null tombstone instead of deleting
  // the journal key.
  //
  // This preserves monotonic storage revisions
  // across successive operations.

  return writeEnvelope(

    KEYS.transition,

    null,

    journalRevision,

    operationId

  );

}

// --------------------------------------------------
// Validate recovery position
// --------------------------------------------------

function getExpectedEnvelopes(

  transition,

  completedSteps

) {

  const expected =
    clone(transition.before);

  for (

    let index = 0;

    index < completedSteps;

    index++

  ) {

    const step =
      transition.steps[index];

    expected[step.name] = {

      revision:
        nextRevision(
          step.expectedRevision
        ),

      data:
        clone(step.after)

    };

  }

  return expected;

}

async function verifyRecoveryPosition(

  transition

) {

  const current =
    await readStateEnvelopes();

  const expected =
    getExpectedEnvelopes(

      transition,

      transition.completedSteps

    );

  if (equalData(current, expected)) {

    return;

  }

  // A crash may occur after a state write,
  // but before its journal progress is saved.
  //
  // At most one additional write can exist
  // beyond the recorded progress.

  if (

    transition.completedSteps <
      transition.steps.length

  ) {

    const oneStepAhead =
      getExpectedEnvelopes(

        transition,

        transition.completedSteps + 1

      );

    if (

      equalData(
        current,
        oneStepAhead
      )

    ) {

      return;

    }

  }

  fail(
    "Stored lifecycle state conflicts with the recovery journal.",
    "SESSION_STATE_CONFLICT"
  );

}

// --------------------------------------------------
// Apply individual transition step
// --------------------------------------------------

async function applyTransitionStep(

  step,

  operationId

) {

  const current =
    await readEnvelope(
      KEYS[step.name]
    );

  const expectedNext =
    nextRevision(
      step.expectedRevision
    );

  // The previous attempt may have committed
  // this step before it was interrupted.

  if (

    current.revision === expectedNext &&

    equalData(current.data, step.after)

  ) {

    return {

      alreadyApplied: true

    };

  }

  if (

    current.revision !==
      step.expectedRevision ||

    !equalData(
      current.data,
      step.before
    )

  ) {

    fail(
      "Transition step conflicts with saved state.",
      "SESSION_STATE_CONFLICT"
    );

  }

  await writeEnvelope(

    KEYS[step.name],

    step.after,

    step.expectedRevision,

    operationId

  );

  return {

    alreadyApplied: false

  };

}

// --------------------------------------------------
// Lifecycle event payload
// --------------------------------------------------

function transitionDetail(

  transition,

  state,

  {

    recovered = false

  } = {}

) {

  return {

    operationId:
      transition.operationId,

    action:
      transition.action,

    timestamp:
      Date.parse(
        transition.createdAt
      ),

    recovered,

    result:
      clone(transition.result),

    affectedSession:
      clone(transition.affectedSession),

    workingDay:
      clone(state.workingDay),

    session:
      clone(state.session)

  };

}

// --------------------------------------------------
// Committed state events
// --------------------------------------------------

// Events are emitted after verified persistence.
//
// They are not a durable delivery queue.
// Future participants must use operation IDs
// and persisted state for idempotent processing.

function emitCommittedEvents(

  transition,

  state,

  options = {}

) {

  const detail =
    transitionDetail(

      transition,

      state,

      options

    );

  switch (transition.action) {

    case SESSION_ACTIONS.START_WORKING_DAY:

      safeEmit(

        EVENTS.WORKING_DAY_STARTED,

        {

          ...detail,

          workingDate:
            transition.result.workingDate

        }

      );

      safeEmit(

        EVENTS.WORKING_DAY_CHANGED,

        detail

      );

      safeEmit(

        EVENTS.WORKING_DATE_CHANGED,

        {

          ...detail,

          workingDate:
            transition.result.workingDate

        }

      );

      break;

    case SESSION_ACTIONS.START_SESSION:

      safeEmit(

        EVENTS.SESSION_STARTED,

        detail

      );

      safeEmit(

        EVENTS.SESSION_CHANGED,

        detail

      );

      break;

    case SESSION_ACTIONS.END_SESSION:

      safeEmit(

        EVENTS.SESSION_ENDED,

        {

          ...detail,

          endedSession:
            clone(transition.result)

        }

      );

      safeEmit(

        EVENTS.SESSION_HISTORY_CHANGED,

        detail

      );

      safeEmit(

        EVENTS.SESSION_CHANGED,

        detail

      );

      break;

    case SESSION_ACTIONS.END_WORKING_DAY:

      if (transition.affectedSession) {

        safeEmit(

          EVENTS.SESSION_ENDED,

          {

            ...detail,

            endedSession:
              clone(
                transition.affectedSession
              )

          }

        );

        safeEmit(

          EVENTS.SESSION_HISTORY_CHANGED,

          detail

        );

        safeEmit(

          EVENTS.SESSION_CHANGED,

          detail

        );

      }

      safeEmit(

        EVENTS.WORKING_DAY_FINISHED,

        {

          ...detail,

          endedWorkingDay:
            clone(transition.result)

        }

      );

      safeEmit(

        EVENTS.WORKING_DAY_HISTORY_CHANGED,

        detail

      );

      safeEmit(

        EVENTS.WORKING_DAY_CHANGED,

        detail

      );

      safeEmit(

        EVENTS.WORKING_DATE_CHANGED,

        {

          ...detail,

          workingDate: null

        }

      );

      break;

  }

  safeEmit(

    EVENTS.SESSION_TRANSITION_COMPLETED,

    detail

  );

}

// --------------------------------------------------
// Execute or recover transition
// --------------------------------------------------

async function completeTransition(

  journal,

  {

    recovered = false

  } = {}

) {

  let transition =
    normalizeTransition(
      journal.data
    );

  let journalRevision =
    journal.revision;

  await verifyRecoveryPosition(
    transition
  );

  // The journal already exists at this point.
  // Every subsequent state change is recoverable.

  for (

    let index = transition.completedSteps;

    index < transition.steps.length;

    index++

  ) {

    const step =
      transition.steps[index];

    await applyTransitionStep(

      step,

      transition.operationId

    );

    transition = {

      ...transition,

      status:
        TRANSITION_STATUS.APPLYING,

      completedSteps:
        index + 1

    };

    const saved =
      await saveTransition(

        transition,

        journalRevision

      );

    journalRevision =
      saved.revision;

    transition =
      saved.data;

    safeEmit(

      EVENTS.SESSION_TRANSITION_CHANGED,

      {

        operationId:
          transition.operationId,

        action:
          transition.action,

        completedSteps:
          transition.completedSteps,

        totalSteps:
          transition.steps.length,

        recovered

      }

    );

  }

  // Verify all four state records before
  // acknowledging completion.

  const actual =
    await readStateEnvelopes();

  if (!equalData(actual, transition.target)) {

    fail(
      "Final lifecycle state verification failed.",
      "WRITE_VERIFICATION_FAILED"
    );

  }

  const state =
    stateFromEnvelopes(actual);

  const publicState =
    createPublicState(

      state,

      actual

    );

  if (

    transition.status !==
      TRANSITION_STATUS.COMMITTED

  ) {

    transition = {

      ...transition,

      status:
        TRANSITION_STATUS.COMMITTED

    };

    const committed =
      await saveTransition(

        transition,

        journalRevision

      );

    journalRevision =
      committed.revision;

    transition =
      committed.data;

  }

  // Clear the journal only after the final
  // state and committed marker are verified.

  await clearTransition(

    journalRevision,

    transition.operationId

  );

  lastState =
    clone(publicState);

  lastError = null;

  emitCommittedEvents(

    transition,

    publicState,

    {

      recovered

    }

  );

  return {

    operationId:
      transition.operationId,

    action:
      transition.action,

    record:
      clone(transition.result),

    affectedSession:
      clone(transition.affectedSession),

    recovered,

    replayed: false,

    state:
      clone(publicState)

  };

}

// --------------------------------------------------
// Recovery under exclusive lock
// --------------------------------------------------

async function recoverInternal() {

  let journal;

  try {

    journal =
      await readTransition();

  } catch (error) {

    rememberError(error);

    safeEmit(

      EVENTS.SESSION_RECOVERY_FAILED,

      {

        code:
          lastError.code

      }

    );

    throw error;

  }

  if (journal.data === null) {

    return null;

  }

  recovering = true;

  const operationId =
    journal.data.operationId;

  const action =
    journal.data.action;

  safeEmit(

    EVENTS.SESSION_RECOVERY_REQUIRED,

    {

      operationId,

      action

    }

  );

  safeEmit(

    EVENTS.SESSION_RECOVERY_STARTED,

    {

      operationId,

      action,

      completedSteps:
        journal.data.completedSteps

    }

  );

  try {

    const result =
      await completeTransition(

        journal,

        {

          recovered: true

        }

      );

    safeEmit(

      EVENTS.SESSION_RECOVERY_COMPLETED,

      {

        operationId,

        action,

        state:
          clone(result.state)

      }

    );

    return result;

  } catch (error) {

    rememberError(error);

    safeEmit(

      EVENTS.SESSION_RECOVERY_FAILED,

      {

        operationId,

        action,

        code:
          lastError.code

      }

    );

    // Preserve the unfinished journal.
    // Never automatically discard conflicting data.

    throw error;

  } finally {

    recovering = false;

  }

}

// --------------------------------------------------
// Execute explicit lifecycle action
// --------------------------------------------------

function executeAction(

  action,

  options = {}

) {

  return withExclusiveLock(async () => {

    validateAction(action);

    const operationId =
      validateOperationId(
        options.operationId
      );

    transitioning = true;

    try {

      // Recovery always precedes new mutations.

      await recoverInternal();

      const stable =
        await readStableState();

      const existing =
        findExistingOperation(

          stable.state,

          operationId

        );

      if (existing) {

        const record =
          validateReplay(

            existing,

            action,

            options

          );

        return {

          operationId,

          action,

          record,

          recovered: false,

          replayed: true,

          state:
            clone(stable.publicState)

        };

      }

      const journal =
        await readTransition();

      if (journal.data !== null) {

        fail(
          "An unfinished transition already exists.",
          "SESSION_RECOVERY_REQUIRED"
        );

      }

      const transition =
        createTransition(

          action,

          options,

          stable

        );

      // This is the durable transaction intent.
      // No current state or history is modified
      // until this write is confirmed.

      const saved =
        await saveTransition(

          transition,

          journal.revision

        );

      safeEmit(

        EVENTS.SESSION_TRANSITION_STARTED,

        {

          operationId,

          action,

          totalSteps:
            transition.steps.length

        }

      );

      if (

        action ===
          SESSION_ACTIONS.END_SESSION ||

        transition.affectedSession

      ) {

        safeEmit(

          EVENTS.SESSION_CLOSING,

          {

            operationId,

            sessionId:

              transition.affectedSession?.id ||

              transition.result.id

          }

        );

      }

      if (

        action ===
          SESSION_ACTIONS.END_WORKING_DAY

      ) {

        safeEmit(

          EVENTS.WORKING_DAY_CLOSING,

          {

            operationId,

            workingDayId:
              transition.result.id

          }

        );

      }

      return await completeTransition(
        saved
      );

    } catch (error) {

      rememberError(error);

      safeEmit(

        EVENTS.SESSION_TRANSITION_FAILED,

        {

          operationId,

          action,

          code:
            lastError.code

        }

      );

      if (

        [

          "SESSION_STATE_CONFLICT",

          "REVISION_CONFLICT",

          "HISTORY_CONFLICT",

          "WORKING_DAY_STATE_CONFLICT"

        ].includes(error?.code)

      ) {

        safeEmit(

          EVENTS.SESSION_STATE_CONFLICT,

          {

            operationId,

            action,

            code:
              lastError.code

          }

        );

      }

      throw error;

    } finally {

      transitioning = false;

    }

  });

}

// --------------------------------------------------
// Public mutations
// --------------------------------------------------

export function startWorkingDay(

  options = {}

) {

  return executeAction(

    SESSION_ACTIONS.START_WORKING_DAY,

    clone(options)

  );

}

export function startSession(

  options = {}

) {

  return executeAction(

    SESSION_ACTIONS.START_SESSION,

    clone(options)

  );

}

export function endSession(

  options = {}

) {

  return executeAction(

    SESSION_ACTIONS.END_SESSION,

    clone(options)

  );

}

export function endWorkingDay(

  options = {}

) {

  return executeAction(

    SESSION_ACTIONS.END_WORKING_DAY,

    clone(options)

  );

}

// --------------------------------------------------
// Resume existing session
// --------------------------------------------------

// Resuming does not create a new session,
// rewrite the start time or update activity.

export function resumeCurrentSession({

  sessionId

} = {}) {

  return withExclusiveLock(async () => {

    await recoverInternal();

    const stable =
      await readStableState();

    const current =
      requireCurrentSession(

        stable.state,

        sessionId

      );

    const record =
      sessions.resume(

        current,

        stable.state.workingDay.current

      );

    safeEmit(

      EVENTS.SESSION_RESUMED,

      {

        sessionId:
          record.id,

        workingDayId:
          record.workingDayId,

        session:
          clone(record),

        timestamp:
          Date.now()

      }

    );

    return {

      record,

      state:
        clone(stable.publicState)

    };

  });

}

// --------------------------------------------------
// Public recovery
// --------------------------------------------------

export function recoverSessionTransition() {

  return withExclusiveLock(async () => {

    const recovered =
      await recoverInternal();

    const stable =
      await readStableState();

    return {

      recovered:
        recovered !== null,

      transition:
        recovered,

      state:
        clone(stable.publicState)

    };

  });

}

// --------------------------------------------------
// Public state queries
// --------------------------------------------------

export function getSessionLifecycleState() {

  return withExclusiveLock(async () => {

    await recoverInternal();

    const stable =
      await readStableState();

    return clone(stable.publicState);

  });

}

export function getLastSessionLifecycleState() {

  return clone(lastState);

}

export async function getCurrentWorkingDay() {

  const state =
    await getSessionLifecycleState();

  return state.workingDay;

}

export async function getCurrentSession() {

  const state =
    await getSessionLifecycleState();

  return state.session;

}

export async function getWorkingDayHistory() {

  const state =
    await getSessionLifecycleState();

  return state.workingDayHistory;

}

export async function getSessionHistory() {

  const state =
    await getSessionLifecycleState();

  return state.sessionHistory;

}

export async function getSessionsForDay(

  workingDayId

) {

  workingDay.validateId(
    workingDayId
  );

  const state =
    await getSessionLifecycleState();

  const records =
    state.sessionHistory.filter(

      item =>
        item.workingDayId === workingDayId

    );

  if (

    state.session?.workingDayId ===
      workingDayId

  ) {

    records.push(
      state.session
    );

  }

  return clone(records);

}

// --------------------------------------------------
// Working date and session information
// --------------------------------------------------

export async function getSessionLifecycleInfo({

  profileId = getActiveProfileId()

} = {}) {

  const state =
    await getSessionLifecycleState();

  const timestamp =
    Date.now();

  return {

    timestamp,

    workingDay:
      workingDay.getInfo(

        state.workingDay,

        {

          profileId,

          timestamp

        }

      ),

    session:
      sessions.getInfo(

        state.session,

        {

          profileId,

          timestamp

        }

      ),

    state

  };

}

// --------------------------------------------------
// Local storage event handling
// --------------------------------------------------

// Storage events are delivered to other tabs.
//
// Refresh under the same lock so consumers
// do not observe intermediate transaction steps.

const PHYSICAL_KEYS = new Set(

  Object.values(KEYS).map(

    key =>

      `${NAMESPACE}:${SCOPE}/${key}`

  )

);

function handleExternalStorageChange(event) {

  if (!initialized) {

    return;

  }

  if (

    event.storageArea &&

    event.storageArea !== localStorage

  ) {

    return;

  }

  if (

    event.key !== null &&

    !PHYSICAL_KEYS.has(event.key)

  ) {

    return;

  }

  if (externalRefreshPending) {

    return;

  }

  externalRefreshPending = true;

  const generation =
    lifecycleGeneration;

  void withExclusiveLock(async () => {

    if (

      !initialized ||

      generation !== lifecycleGeneration

    ) {

      return;

    }

    const previous =
      clone(lastState);

    await recoverInternal();

    const stable =
      await readStableState();

    if (

      !initialized ||

      generation !== lifecycleGeneration

    ) {

      return;

    }

    if (

      !equalData(
        previous,
        stable.publicState
      )

    ) {

      safeEmit(

        EVENTS.SESSION_EXTERNAL_STATE_CHANGED,

        {

          previous,

          state:
            clone(stable.publicState)

        }

      );

    }

  }).catch(error => {

    rememberError(error);

    safeEmit(

      EVENTS.SESSION_STATE_CONFLICT,

      {

        source:
          "external-storage-change",

        code:
          lastError.code

      }

    );

  }).finally(() => {

    externalRefreshPending = false;

  });

}

function installStorageListener() {

  if (

    storageListenerInstalled ||

    typeof window === "undefined"

  ) {

    return;

  }

  window.addEventListener(

    "storage",

    handleExternalStorageChange

  );

  storageListenerInstalled = true;

}

function removeStorageListener() {

  if (

    !storageListenerInstalled ||

    typeof window === "undefined"

  ) {

    return;

  }

  window.removeEventListener(

    "storage",

    handleExternalStorageChange

  );

  storageListenerInstalled = false;

}

// --------------------------------------------------
// Initialization
// --------------------------------------------------

// Initialization never creates a working day
// or a session implicitly.
//
// Existing records are restored without
// changing their original temporal context.

export function initializeSessionLifecycle() {

  if (initialized) {

    return getSessionLifecycleState();

  }

  if (initializationPromise) {

    return initializationPromise;

  }

  const generation =
    lifecycleGeneration;

  const promise =
    withExclusiveLock(async () => {

      await recoverInternal();

      const stable =
        await readStableState();

      if (

        generation !== lifecycleGeneration

      ) {

        fail(
          "Session lifecycle initialization was stopped.",
          "INITIALIZATION_CANCELLED"
        );

      }

      initialized = true;

      lastError = null;

      installStorageListener();

      if (stable.publicState.workingDay) {

        safeEmit(

          EVENTS.WORKING_DAY_RESTORED,

          {

            workingDay:
              clone(
                stable.publicState.workingDay
              )

          }

        );

      }

      if (stable.publicState.session) {

        safeEmit(

          EVENTS.SESSION_RESTORED,

          {

            session:
              clone(
                stable.publicState.session
              ),

            workingDay:
              clone(
                stable.publicState.workingDay
              )

          }

        );

      }

      return clone(stable.publicState);

    });

  initializationPromise =

    promise.catch(error => {

      rememberError(error);

      throw error;

    }).finally(() => {

      initializationPromise = null;

    });

  return initializationPromise;

}

// --------------------------------------------------
// Runtime diagnostics
// --------------------------------------------------

export function getSessionLifecycleStatus() {

  return {

    initialized,

    initializing:
      initializationPromise !== null,

    transitioning,

    recovering,

    crossTabLockAvailable:
      isSessionLockAvailable(),

    storageScope:
      SCOPE,

    storageProvider:
      "local",

    lastError:
      clone(lastError),

    lastKnownWorkingDayId:
      lastState?.workingDay?.id ?? null,

    lastKnownSessionId:
      lastState?.session?.id ?? null,

    activityTrackingEnabled:
      false

  };

}

export function inspectSessionTransition() {

  return withExclusiveLock(async () => {

    const journal =
      await readTransition();

    return clone(journal);

  });

}

// --------------------------------------------------
// Cleanup
// --------------------------------------------------

// Destroying the runtime does not terminate
// an active working day or session.
//
// An operation already committed to its journal
// may finish safely or be recovered next time.

export function destroySessionLifecycle() {

  lifecycleGeneration++;

  initialized = false;

  removeStorageListener();

}

// --------------------------------------------------
// Public interface
// --------------------------------------------------

export const sessionLifecycle = Object.freeze({

  actions:
    SESSION_ACTIONS,

  transitionStatus:
    TRANSITION_STATUS,

  keys:
    KEYS,

  initialize:
    initializeSessionLifecycle,

  destroy:
    destroySessionLifecycle,

  createOperationId:
    createSessionOperationId,

  isLockAvailable:
    isSessionLockAvailable,

  startWorkingDay,

  startSession,

  resumeSession:
    resumeCurrentSession,

  endSession,

  endWorkingDay,

  recover:
    recoverSessionTransition,

  getState:
    getSessionLifecycleState,

  getLastState:
    getLastSessionLifecycleState,

  getCurrentWorkingDay,

  getCurrentSession,

  getWorkingDayHistory,

  getSessionHistory,

  getSessionsForDay,

  getInfo:
    getSessionLifecycleInfo,

  getStatus:
    getSessionLifecycleStatus,

  inspectTransition:
    inspectSessionTransition

});

export default sessionLifecycle;
