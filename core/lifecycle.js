
// ==================================================
// DUAL. — System Lifecycle Controller
// Foundation 01.8
// ==================================================

import CONFIG from "./config.js";

import { storage } from "./storage.js";

import { EVENTS, emit, on } from "./events.js";

import sessionLifecycle from "./session-lifecycle.js";

import connectivity from "./connectivity.js";

// ==================================================
// Configuration
// ==================================================

const SETTINGS = CONFIG.lifecycle;

const NAMESPACE = CONFIG.storage.local.namespace;

const SCHEMA_VERSION = SETTINGS.schemaVersion;

const SCOPE = SETTINGS.scope;

const STATE_KEY = SETTINGS.storageKey.replace(
  /^system\//,
  ""
);

const TRANSITION_KEY =
  SETTINGS.transitionStorageKey.replace(
    /^system\//,
    ""
  );

const LOCK_NAME =
  `${NAMESPACE}:system:lifecycle`;

const PHYSICAL_STATE_KEY =
  `${NAMESPACE}:${SCOPE}/${STATE_KEY}`;

const PHYSICAL_TRANSITION_KEY =
  `${NAMESPACE}:${SCOPE}/${TRANSITION_KEY}`;

export const LIFECYCLE_STATES = Object.freeze({

  STARTING: "starting",

  ENTRY: "entry",

  ACTIVE: "active",

  LOCKED: "locked",

  TRANSITIONING: "transitioning",

  RECOVERING: "recovering",

  ERROR: "error"

});

export const LIFECYCLE_ACTIONS = Object.freeze({

  ENTER: "enter",

  RESUME_SESSION: "resume-session",

  LOCK: "lock",

  END_SESSION: "end-session",

  END_WORKING_DAY: "end-working-day",

  REPLACE_SESSION: "replace-session",

  REPLACE_WORKING_DAY: "replace-working-day",

  CHANGE_CONNECTION_MODE: "change-connection-mode"

});

const TRANSITION_STATES = Object.freeze({

  PREPARED: "prepared",

  APPLYING: "applying",

  COMMITTED: "committed"

});

const MAX_COMPLETED_OPERATIONS = 128;

// ==================================================
// Runtime state
// ==================================================

let initialized = false;

let initializationPromise = null;

let generation = 0;

let runtimeState =
  LIFECYCLE_STATES.STARTING;

let persistentState = null;

let stateRevision = 0;

let transitionRevision = 0;

let activeTransition = null;

let activeOperationCount = 0;

let recoveryRequired = false;

let lastError = null;

let refreshPromise = null;

let refreshRequested = false;

let sessionSnapshot = null;

const participants = new Map();

const cleanup = [];

// ==================================================
// Errors
// ==================================================

export class LifecycleError extends Error {

  constructor(
    message,
    code = "LIFECYCLE_ERROR"
  ) {

    super(message);

    this.name = "LifecycleError";

    this.code = code;

  }

}

function fail(message, code) {

  return new LifecycleError(message, code);

}

function rememberError(error) {

  lastError = {

    code:

      typeof error?.code === "string"

        ? error.code

        : "LIFECYCLE_ERROR",

    timestamp: new Date().toISOString()

  };

}

// ==================================================
// Helpers
// ==================================================

function clone(value) {

  return structuredClone(value);

}

function now() {

  return new Date().toISOString();

}

function isObject(value) {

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

function requireObject(value, field) {

  if (!isObject(value)) {

    throw fail(

      `Некорректный объект: ${field}.`,

      "INVALID_LIFECYCLE_OBJECT"

    );

  }

  return value;

}

function normalizeId(value, field) {

  if (

    typeof value !== "string" ||

    !value.trim() ||

    value.length > 200

  ) {

    throw fail(

      `Некорректный идентификатор: ${field}.`,

      "INVALID_LIFECYCLE_ID"

    );

  }

  return value.trim();

}

function normalizeOptionalId(value, field) {

  return value == null

    ? null

    : normalizeId(value, field);

}

function normalizeTimestamp(value) {

  if (

    typeof value !== "string" ||

    !Number.isFinite(Date.parse(value))

  ) {

    throw fail(

      "Некорректная временная отметка.",

      "INVALID_TIMESTAMP"

    );

  }

  return new Date(value).toISOString();

}

function normalizeRevision(value) {

  if (

    !Number.isSafeInteger(value) ||

    value < 0

  ) {

    throw fail(

      "Некорректная ревизия.",

      "INVALID_REVISION"

    );

  }

  return value;

}

function normalizeOptionalRevision(value) {

  return value == null

    ? null

    : normalizeRevision(value);

}

function normalizeAction(value) {

  if (

    !Object.values(
      LIFECYCLE_ACTIONS
    ).includes(value)

  ) {

    throw fail(

      "Неизвестное системное действие.",

      "INVALID_LIFECYCLE_ACTION"

    );

  }

  return value;

}

function normalizeStableState(value) {

  if (

    ![

      LIFECYCLE_STATES.ENTRY,

      LIFECYCLE_STATES.ACTIVE,

      LIFECYCLE_STATES.LOCKED

    ].includes(value)

  ) {

    throw fail(

      "Недопустимое сохранённое состояние.",

      "INVALID_LIFECYCLE_STATE"

    );

  }

  return value;

}

function normalizeConnectionMode(value) {

  if (

    value !== connectivity.modes.AUTO &&

    value !== connectivity.modes.OFFLINE

  ) {

    throw fail(

      "Некорректный режим подключения.",

      "INVALID_CONNECTION_MODE"

    );

  }

  return value;

}

function normalizeWorkingDate(value) {

  if (value == null) return null;

  if (

    typeof value !== "string" ||

    !/^\d{4}-\d{2}-\d{2}$/.test(value)

  ) {

    throw fail(

      "Некорректная рабочая дата.",

      "INVALID_WORKING_DATE"

    );

  }

  const date = new Date(

    `${value}T00:00:00.000Z`

  );

  if (

    !Number.isFinite(date.getTime()) ||

    date.toISOString().slice(0, 10) !==
      value

  ) {

    throw fail(

      "Рабочая дата не существует.",

      "INVALID_WORKING_DATE"

    );

  }

  return value;

}
function getLocalCalendarDate(

  value = new Date()

) {

  const date =

    value instanceof Date

      ? value

      : new Date(value);

  if (

    !Number.isFinite(date.getTime())

  ) {

    throw fail(

      "Не удалось определить календарную дату.",

      "INVALID_CALENDAR_DATE"

    );

  }

  const year =

    String(date.getFullYear())

      .padStart(4, "0");

  const month =

    String(date.getMonth() + 1)

      .padStart(2, "0");

  const day =

    String(date.getDate())

      .padStart(2, "0");

  return normalizeWorkingDate(

    `${year}-${month}-${day}`

  );

}

function normalizeRequiredParticipantIds(

  value

) {

  if (value == null) {

    return [];

  }

  if (!Array.isArray(value)) {

    throw fail(

      "Некорректный список обязательных участников.",

      "INVALID_REQUIRED_PARTICIPANTS"

    );

  }

  const ids =

    value.map(

      item => normalizeId(

        item,

        "participantId"

      )

    );

  if (

    new Set(ids).size !== ids.length

  ) {

    throw fail(

      "Обязательные участники повторяются.",

      "DUPLICATE_REQUIRED_PARTICIPANT"

    );

  }

  return ids;

}

export function createLifecycleOperationId() {

  return `lifecycle-${crypto.randomUUID()}`;

}

function createChildOperationId(
  operationId,
  step
) {

  // Child identifiers are deterministic,
  // including after an interrupted transition.

  return `${operationId}:${step}`;

}

function assertGeneration(expected) {

  if (generation !== expected) {

    throw fail(

      "Системный контроллер остановлен.",

      "LIFECYCLE_STOPPED"

    );

  }

}

function canonicalize(value) {

  if (Array.isArray(value)) {

    return value.map(canonicalize);

  }

  if (isObject(value)) {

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

function equals(left, right) {

  return JSON.stringify(

    canonicalize(left)

  ) === JSON.stringify(

    canonicalize(right)

  );

}

// ==================================================
// Cross-tab coordination
// ==================================================

export function isLifecycleLockAvailable() {

  return Boolean(

    typeof navigator !== "undefined" &&

    navigator.locks &&

    typeof navigator.locks.request ===
      "function"

  );

}

async function withExclusiveLock(operation) {

  if (!isLifecycleLockAvailable()) {

    throw fail(

      "Безопасный системный переход недоступен.",

      "LIFECYCLE_LOCK_UNAVAILABLE"

    );

  }

  return navigator.locks.request(

    LOCK_NAME,

    { mode: "exclusive" },

    operation

  );

}

// ==================================================
// Persistent state
// ==================================================

function createDefaultState() {

  return {

    schemaVersion: SCHEMA_VERSION,

    state: LIFECYCLE_STATES.ENTRY,

    workingDayId: null,

    sessionId: null,

    updatedAt: null,

    lastOperationId: null,

    completedOperations: []

  };

}

function normalizeCompletedOperation(value) {

  requireObject(
    value,
    "completed-operation"
  );

  return {

    ...clone(value),

    operationId: normalizeId(

      value.operationId,

      "operationId"

    ),

    action: normalizeAction(value.action),

    completedAt: normalizeTimestamp(

      value.completedAt

    ),

    request: normalizeRequest(

      value.action,

      value.request

    ),

    state: normalizeStableState(

      value.state

    )

  };

}

function normalizePersistentState(value) {

  if (value == null) {

    return createDefaultState();

  }

  requireObject(value, "lifecycle-state");

  if (

    value.schemaVersion !== SCHEMA_VERSION

  ) {

    throw fail(

      "Неподдерживаемая версия жизненного цикла.",

      "UNSUPPORTED_LIFECYCLE_SCHEMA"

    );

  }

  if (

    !Array.isArray(value.completedOperations)

  ) {

    throw fail(

      "История системных операций повреждена.",

      "INVALID_OPERATION_HISTORY"

    );

  }

  const completedOperations =

    value.completedOperations.map(

      normalizeCompletedOperation

    );

  const ids = new Set(

    completedOperations.map(

      item => item.operationId

    )

  );

  if (

    ids.size !== completedOperations.length

  ) {

    throw fail(

      "Обнаружены повторяющиеся операции.",

      "DUPLICATE_LIFECYCLE_OPERATION"

    );

  }

  const state = normalizeStableState(

    value.state

  );

  const workingDayId = normalizeOptionalId(

    value.workingDayId,

    "workingDayId"

  );

  const sessionId = normalizeOptionalId(

    value.sessionId,

    "sessionId"

  );

  if (sessionId && !workingDayId) {

    throw fail(

      "Сессия не связана с рабочим днём.",

      "INVALID_SESSION_RELATIONSHIP"

    );

  }

  if (

    state === LIFECYCLE_STATES.ACTIVE &&

    !sessionId

  ) {

    throw fail(

      "Активное состояние требует сессию.",

      "ACTIVE_SESSION_REQUIRED"

    );

  }

  return {

    ...clone(value),

    schemaVersion: SCHEMA_VERSION,

    state,

    workingDayId,

    sessionId,

    updatedAt:

      value.updatedAt == null

        ? null

        : normalizeTimestamp(

          value.updatedAt

        ),

    lastOperationId: normalizeOptionalId(

      value.lastOperationId,

      "lastOperationId"

    ),

    completedOperations

  };

}

// ==================================================
// Request contracts
// ==================================================

function normalizeRequest(
  action,
  value = {}
) {

  normalizeAction(action);

  requireObject(value, "request");

  switch (action) {

    case LIFECYCLE_ACTIONS.ENTER:

      return {

        connectionMode:

          normalizeConnectionMode(

            value.connectionMode

          ),

        startNewWorkingDay:

          value.startNewWorkingDay === true,

        workingDate:

          normalizeWorkingDate(

            value.workingDate

          ),

        expectedWorkingDayId:

          normalizeOptionalId(

            value.expectedWorkingDayId,

            "expectedWorkingDayId"

          )

      };

    case LIFECYCLE_ACTIONS.RESUME_SESSION:

      return {

        sessionId: normalizeId(

          value.sessionId,

          "sessionId"

        ),

        connectionMode:

          normalizeConnectionMode(

            value.connectionMode

          )

      };

    case LIFECYCLE_ACTIONS.LOCK:

      return {

        sessionId: normalizeId(

          value.sessionId,

          "sessionId"

        )

      };

    case LIFECYCLE_ACTIONS.END_SESSION:

      return {

        sessionId: normalizeId(

          value.sessionId,

          "sessionId"

        ),

        expectedRevision:

          normalizeOptionalRevision(

            value.expectedRevision

          )

      };

    case LIFECYCLE_ACTIONS.END_WORKING_DAY:

      return {

        workingDayId: normalizeId(

          value.workingDayId,

          "workingDayId"

        ),

        sessionId:

          normalizeOptionalId(

            value.sessionId,

            "sessionId"

          ),

        endActiveSession:

          value.endActiveSession === true,

        expectedRevision:

          normalizeOptionalRevision(

            value.expectedRevision

          )

      };
    case LIFECYCLE_ACTIONS.REPLACE_SESSION:

      return {

        workingDayId:

          normalizeId(

            value.workingDayId,

            "workingDayId"

          ),

        sessionId:

          normalizeId(

            value.sessionId,

            "sessionId"

          ),

        expectedWorkingDayRevision:

          normalizeRevision(

            value.expectedWorkingDayRevision

          ),

        expectedSessionRevision:

          normalizeRevision(

            value.expectedSessionRevision

          ),

        connectionMode:

          normalizeConnectionMode(

            value.connectionMode

          )

      };

    case LIFECYCLE_ACTIONS.REPLACE_WORKING_DAY: {

      const workingDate =

        normalizeWorkingDate(

          value.workingDate

        );

      if (workingDate === null) {

        throw fail(

          "Для нового рабочего дня необходимо указать дату.",

          "WORKING_DATE_REQUIRED"

        );

      }

      const sessionId =

        normalizeOptionalId(

          value.sessionId,

          "sessionId"

        );

      const expectedSessionRevision =

        normalizeOptionalRevision(

          value.expectedSessionRevision

        );

      if (

        sessionId !== null &&

        expectedSessionRevision === null

      ) {

        throw fail(

          "Необходимо указать ревизию исходной сессии.",

          "SESSION_REVISION_REQUIRED"

        );

      }

      if (

        sessionId === null &&

        expectedSessionRevision !== null

      ) {

        throw fail(

          "Ревизия указана для отсутствующей сессии.",

          "INVALID_SESSION_CONTEXT"

        );

      }

      return {

        workingDayId:

          normalizeId(

            value.workingDayId,

            "workingDayId"

          ),

        sessionId,

        expectedWorkingDayRevision:

          normalizeRevision(

            value.expectedWorkingDayRevision

          ),

        expectedSessionRevision,

        workingDate,

        connectionMode:

          normalizeConnectionMode(

            value.connectionMode

          )

      };

    }
      
    case LIFECYCLE_ACTIONS.CHANGE_CONNECTION_MODE:

      return {

        connectionMode:

          normalizeConnectionMode(

            value.connectionMode

          )

      };

    default:

      throw fail(

        "Неизвестное системное действие.",

        "INVALID_LIFECYCLE_ACTION"

      );

  }

}

// ==================================================
// Session snapshots
// ==================================================

async function readSessionState() {

  const value =

    await sessionLifecycle.getState();

  sessionSnapshot = {

    workingDay:

      value.workingDay

        ? clone(value.workingDay)

        : null,

    session:

      value.session

        ? clone(value.session)

        : null

  };

  return clone(sessionSnapshot);

}

function normalizeSessionContext(value) {

  requireObject(
    value,
    "session-context"
  );

  const workingDayId = normalizeOptionalId(

    value.workingDayId,

    "workingDayId"

  );

  const sessionId = normalizeOptionalId(

    value.sessionId,

    "sessionId"

  );

  if (sessionId && !workingDayId) {

    throw fail(

      "Нарушена связь рабочего дня и сессии.",

      "INVALID_SESSION_CONTEXT"

    );

  }

  return {

    workingDayId,

    sessionId,

    workingDayRevision:

      normalizeOptionalRevision(

        value.workingDayRevision

      ),

    sessionRevision:

      normalizeOptionalRevision(

        value.sessionRevision

      )

  };

}

function createSessionContext(snapshot) {

  return normalizeSessionContext({

    workingDayId:

      snapshot.workingDay?.id ?? null,

    sessionId:

      snapshot.session?.id ?? null,

    workingDayRevision:

      snapshot.workingDay?.revision ?? null,

    sessionRevision:

      snapshot.session?.revision ?? null

  });

}

// ==================================================
// Transition journal
// ==================================================

function normalizeTransition(value) {

  if (value == null) return null;

  requireObject(
    value,
    "lifecycle-transition"
  );

  if (

    value.schemaVersion !== SCHEMA_VERSION

  ) {

    throw fail(

      "Версия журнала перехода не поддерживается.",

      "UNSUPPORTED_TRANSITION_SCHEMA"

    );

  }

  if (

    !Object.values(

      TRANSITION_STATES

    ).includes(value.status)

  ) {

    throw fail(

      "Некорректное состояние перехода.",

      "INVALID_TRANSITION_STATUS"

    );

  }

  const action = normalizeAction(

    value.action

  );

  const operationId = normalizeId(

    value.operationId,

    "operationId"

  );

  const result =

    value.result == null

      ? null

      : normalizePersistentState(

        value.result

      );

  if (

    value.status ===
      TRANSITION_STATES.COMMITTED &&

    result === null

  ) {

    throw fail(

      "Подтверждённый переход не содержит результата.",

      "INVALID_COMMITTED_TRANSITION"

    );

  }

  return {

    ...clone(value),

    schemaVersion: SCHEMA_VERSION,

    operationId,

    action,

    status: value.status,

    createdAt:

      normalizeTimestamp(value.createdAt),
    
    preparedWorkingDate:

      normalizeWorkingDate(

        value.preparedWorkingDate

      ),

    requiredParticipantIds:

      normalizeRequiredParticipantIds(

        value.requiredParticipantIds

      ),
    
    request:

      normalizeRequest(

        action,

        value.request

      ),

    beforeState:

      normalizePersistentState(

        value.beforeState

      ),

    beforeStateRevision:

      normalizeRevision(

        value.beforeStateRevision

      ),

    beforeSession:

      normalizeSessionContext(

        value.beforeSession

      ),

    beforeConnectionMode:

      normalizeConnectionMode(

        value.beforeConnectionMode

      ),

    beforeConnectionRevision:

      normalizeRevision(

        value.beforeConnectionRevision

      ),

    result

  };

}

// ==================================================
// Storage
// ==================================================

async function readRecord(key) {

  return storage.readRecord(

    key,

    {

      provider: "local",

      scope: SCOPE,

      maxSchemaVersion: SCHEMA_VERSION

    }

  );

}

async function loadPersistentRecords() {

  const stateRecord =

    await readRecord(STATE_KEY);

  const transitionRecord =

    await readRecord(TRANSITION_KEY);

  persistentState =

    normalizePersistentState(

      stateRecord?.data ?? null

    );

  stateRevision =

    stateRecord?.revision ?? 0;

  activeTransition =

    normalizeTransition(

      transitionRecord?.data ?? null

    );

  transitionRevision =

    transitionRecord?.revision ?? 0;

  recoveryRequired =

    activeTransition !== null;

}

async function savePersistentState(

  value,

  operationId

) {

  const normalized =

    normalizePersistentState(value);

  const saved = await storage.write(

    STATE_KEY,

    normalized,

    {

      provider: "local",

      scope: SCOPE,

      schemaVersion: SCHEMA_VERSION,

      expectedRevision: stateRevision,

      source: "system-lifecycle",

      visibility: "private",

      operationId

    }

  );

  persistentState =

    normalizePersistentState(

      saved.data

    );

  stateRevision = saved.revision;

  return clone(persistentState);

}

async function saveTransition(value) {

  const normalized =

    normalizeTransition(value);

  const saved = await storage.write(

    TRANSITION_KEY,

    normalized,

    {

      provider: "local",

      scope: SCOPE,

      schemaVersion: SCHEMA_VERSION,

      expectedRevision:

        transitionRevision,

      source: "system-lifecycle",

      visibility: "private",

      operationId:

        normalized?.operationId ??

        activeTransition?.operationId ??

        createLifecycleOperationId()

    }

  );

  activeTransition =

    normalizeTransition(saved.data);

  transitionRevision = saved.revision;

  recoveryRequired =

    activeTransition !== null;

  return activeTransition

    ? clone(activeTransition)

    : null;

}

// ==================================================
// Public state
// ==================================================

export function getLifecycleState() {

  return {

    schemaVersion: SCHEMA_VERSION,

    initialized,

    initializing:

      initializationPromise !== null,

    state: runtimeState,

    persistedState:

      persistentState?.state ?? null,

    stateRevision,

    transitionRevision,

    recoveryRequired,

    transitioning:

      activeOperationCount > 0,

    workingDay:

      sessionSnapshot?.workingDay

        ? clone(sessionSnapshot.workingDay)

        : null,

    session:

      sessionSnapshot?.session

        ? clone(sessionSnapshot.session)

        : null,

    connection:

      connectivity.getState(),

    activeTransition:

      activeTransition

        ? {

          operationId:

            activeTransition.operationId,

          action:

            activeTransition.action,

          status:

            activeTransition.status,

          createdAt:

            activeTransition.createdAt

        }

        : null,

    workspaceAccessible:

      initialized &&

      runtimeState ===

        LIFECYCLE_STATES.ACTIVE &&

      !recoveryRequired &&

      activeOperationCount === 0 &&

      Boolean(sessionSnapshot?.session),

    authenticationEnabled: false,

    visualLockOnly: true,

    lastError:

      lastError

        ? clone(lastError)

        : null

  };

}

function setRuntimeState(

  next,

  reason = "state-changed"

) {

  const previous = runtimeState;

  runtimeState = next;

  if (previous === next) return;

  emit(EVENTS.LIFECYCLE_STATE_CHANGED, {

    previous,

    state: next,

    reason,

    timestamp: now(),

    lifecycle: getLifecycleState()

  });

}

export function isWorkspaceAccessible() {

  return getLifecycleState()
    .workspaceAccessible;

}

// ==================================================
// Lifecycle participants
// ==================================================
//
// Participants are optional local save/review
// integrations.
//
// They never create or complete system sessions
// directly. Daily and Compass are not required.
//
// prepare() must be idempotent and must not
// perform irreversible task mutations.
//
// ==================================================

export function registerLifecycleParticipant(

  definition

) {

  requireObject(

    definition,

    "participant"

  );

  const id = normalizeId(

    definition.id,

    "participantId"

  );

  if (participants.has(id)) {

    throw fail(

      "Участник уже зарегистрирован.",

      "DUPLICATE_PARTICIPANT"

    );

  }

  if (

    definition.prepare !== undefined &&

    typeof definition.prepare !== "function"

  ) {

    throw fail(

      "Некорректный обработчик сохранения.",

      "INVALID_PARTICIPANT_HANDLER"

    );

  }

  if (

    definition.afterCommit !== undefined &&

    typeof definition.afterCommit !==
      "function"

  ) {

    throw fail(

      "Некорректный обработчик завершения.",

      "INVALID_PARTICIPANT_HANDLER"

    );

  }

  const actions =

    definition.actions == null

      ? Object.values(LIFECYCLE_ACTIONS)

      : definition.actions;

  if (!Array.isArray(actions)) {

    throw fail(

      "Некорректный список действий участника.",

      "INVALID_PARTICIPANT_ACTIONS"

    );

  }

  participants.set(id, {

    id,

    actions: new Set(

      actions.map(normalizeAction)

    ),

    requiredForLocalSave:

      definition.requiredForLocalSave === true,

    prepare:

      definition.prepare ?? null,

    afterCommit:

      definition.afterCommit ?? null

  });

  emit(

    EVENTS.LIFECYCLE_PARTICIPANT_REGISTERED,

    {

      participantId: id,

      timestamp: now()

    }

  );

  return () => {

    participants.delete(id);

  };

}

async function prepareParticipants(

  transition

) {

  const results = [];

  for (

    const participant of

      [...participants.values()]

  ) {

    if (

      !participant.actions.has(

        transition.action

      )

    ) {

      continue;

    }

    if (!participant.prepare) {

      if (

        participant.requiredForLocalSave

      ) {

        throw fail(

          "Обязательный участник не подтвердил сохранение.",

          "PARTICIPANT_SAVE_REQUIRED"

        );

      }

      continue;

    }

    try {

      const result =

        await participant.prepare({

          operationId:

            transition.operationId,

          action:

            transition.action,

          request:

            clone(transition.request),

          session:

            clone(transition.beforeSession),

          phase: "prepare"

        });

      if (

        participant.requiredForLocalSave &&

        result?.localSaved !== true

      ) {

        throw fail(

          "Локальное сохранение не подтверждено.",

          "PARTICIPANT_SAVE_FAILED"

        );

      }

      results.push({

        participantId: participant.id,

        completed: true,

        localSaved:

          result?.localSaved === true

      });

    } catch (error) {

      emit(

        EVENTS.LIFECYCLE_PARTICIPANT_FAILED,

        {

          participantId: participant.id,

          operationId:

            transition.operationId,

          phase: "prepare",

          timestamp: now()

        }

      );

      if (

        participant.requiredForLocalSave

      ) {

        throw fail(

          "Не удалось сохранить локальные данные.",

          "REQUIRED_PARTICIPANT_FAILED"

        );

      }

      results.push({

        participantId: participant.id,

        completed: false,

        localSaved: false

      });

    }

  }

  return results;

}

async function notifyParticipants(

  transition,

  recovered

) {

  const results = [];

  for (

    const participant of

      [...participants.values()]

  ) {

    if (

      !participant.actions.has(

        transition.action

      ) ||

      !participant.afterCommit

    ) {

      continue;

    }

    try {

      await participant.afterCommit({

        operationId:

          transition.operationId,

        action: transition.action,

        request:

          clone(transition.request),

        recovered,

        phase: "committed"

      });

      results.push({

        participantId: participant.id,

        completed: true

      });

      emit(

        EVENTS.LIFECYCLE_PARTICIPANT_COMPLETED,

        {

          participantId: participant.id,

          operationId:

            transition.operationId,

          timestamp: now()

        }

      );

    } catch {

      results.push({

        participantId: participant.id,

        completed: false

      });

      emit(

        EVENTS.LIFECYCLE_PARTICIPANT_FAILED,

        {

          participantId: participant.id,

          operationId:

            transition.operationId,

          phase: "committed",

          timestamp: now()

        }

      );

    }

  }

  return results;

}

// ==================================================
// Action validation
// ==================================================

function validateActionAgainstSession(

  action,

  request,

  snapshot

) {

  const day = snapshot.workingDay;

  const session = snapshot.session;

  switch (action) {

    case LIFECYCLE_ACTIONS.ENTER:

      if (session) {

        throw fail(

          "Существует активная сессия. Возобновите её.",

          "SESSION_ALREADY_ACTIVE"

        );

      }

      if (

        request.startNewWorkingDay && day

      ) {

        throw fail(

          "Рабочий день уже открыт.",

          "WORKING_DAY_ALREADY_ACTIVE"

        );

      }

      if (

        !request.startNewWorkingDay &&

        !day

      ) {

        throw fail(

          "Необходимо явно начать рабочий день.",

          "WORKING_DAY_REQUIRED"

        );

      }

      if (

        !request.startNewWorkingDay &&

        request.expectedWorkingDayId !== day.id

      ) {

        throw fail(

          "Рабочий день изменился.",

          "STALE_WORKING_DAY"

        );

      }

      if (

        !request.startNewWorkingDay &&

        request.workingDate !== null

      ) {

        throw fail(

          "Дата существующего рабочего дня не изменяется.",

          "WORKING_DATE_ALREADY_ASSIGNED"

        );

      }

      break;

    case LIFECYCLE_ACTIONS.RESUME_SESSION:

    case LIFECYCLE_ACTIONS.LOCK:

    case LIFECYCLE_ACTIONS.END_SESSION:

      if (

        !session ||

        session.id !== request.sessionId

      ) {

        throw fail(

          "Активная сессия изменилась.",

          "STALE_SESSION"

        );

      }

      if (

        action ===

          LIFECYCLE_ACTIONS.END_SESSION &&

        request.expectedRevision !== null &&

        session.revision !==

          request.expectedRevision

      ) {

        throw fail(

          "Ревизия сессии изменилась.",

          "SESSION_REVISION_CONFLICT"

        );

      }

      break;

    case LIFECYCLE_ACTIONS.END_WORKING_DAY:

      if (

        !day ||

        day.id !== request.workingDayId

      ) {

        throw fail(

          "Активный рабочий день изменился.",

          "STALE_WORKING_DAY"

        );

      }

      if (

        request.expectedRevision !== null &&

        day.revision !==

          request.expectedRevision

      ) {

        throw fail(

          "Ревизия рабочего дня изменилась.",

          "WORKING_DAY_REVISION_CONFLICT"

        );

      }

      if (

        session &&

        (

          request.endActiveSession !== true ||

          request.sessionId !== session.id

        )

      ) {

        throw fail(

          "Необходимо подтвердить завершение активной сессии.",

          "ACTIVE_SESSION_CONFIRMATION_REQUIRED"

        );

      }

      if (

        !session && request.sessionId

      ) {

        throw fail(

          "Состояние сессии изменилось.",

          "STALE_SESSION"

        );

      }

      break;
    case LIFECYCLE_ACTIONS.REPLACE_SESSION:

      if (

        !day ||

        day.id !== request.workingDayId

      ) {

        throw fail(

          "Исходный рабочий день изменился.",

          "STALE_WORKING_DAY"

        );

      }

      if (

        !session ||

        session.id !== request.sessionId ||

        session.workingDayId !== day.id

      ) {

        throw fail(

          "Исходная сессия изменилась.",

          "STALE_SESSION"

        );

      }

      assertRecordRevision(

        day,

        request.expectedWorkingDayRevision,

        "WORKING_DAY_REVISION_CONFLICT"

      );

      assertRecordRevision(

        session,

        request.expectedSessionRevision,

        "SESSION_REVISION_CONFLICT"

      );

      break;

    case LIFECYCLE_ACTIONS.REPLACE_WORKING_DAY:

      if (

        !day ||

        day.id !== request.workingDayId

      ) {

        throw fail(

          "Исходный рабочий день изменился.",

          "STALE_WORKING_DAY"

        );

      }

      if (

        (session?.id ?? null) !==
          request.sessionId

      ) {

        throw fail(

          "Исходная сессия изменилась.",

          "STALE_SESSION"

        );

      }

      assertRecordRevision(

        day,

        request.expectedWorkingDayRevision,

        "WORKING_DAY_REVISION_CONFLICT"

      );

      if (session) {

        if (

          session.workingDayId !==
            day.id

        ) {

          throw fail(

            "Нарушена связь сессии с рабочим днём.",

            "INVALID_SESSION_RELATIONSHIP"

          );

        }

        assertRecordRevision(

          session,

          request.expectedSessionRevision,

          "SESSION_REVISION_CONFLICT"

        );

      }

      break;


    case LIFECYCLE_ACTIONS.CHANGE_CONNECTION_MODE:

      break;

  }

}

// ==================================================
// Connection step
// ==================================================

async function applyConnectionStep(

  transition,

  mode

) {

  await connectivity.reload();

  const current = connectivity.getState();

  const operationId =

    createChildOperationId(

      transition.operationId,

      "connection"

    );

  if (current.mode === mode) {

    return current;

  }

  if (

    current.revision !==

      transition.beforeConnectionRevision

  ) {

    throw fail(

      "Режим подключения изменён другой операцией.",

      "CONNECTION_TRANSITION_CONFLICT"

    );

  }

  const result = await connectivity.setMode(

    mode,

    {

      confirmed: true,

      operationId,

      expectedRevision:

        transition.beforeConnectionRevision

    }

  );

  return result.state;

}

// ==================================================
// Recovery helpers
// ==================================================

function hasOperation(record, operationId) {

  return Boolean(

    record &&

    (

      record.startOperationId ===

        operationId ||

      record.endOperationId ===

        operationId

    )

  );

}

function assertSameDay(

  snapshot,

  expectedId

) {

  if (

    snapshot.workingDay?.id !== expectedId

  ) {

    throw fail(

      "Рабочий день изменился во время перехода.",

      "LIFECYCLE_DAY_CONFLICT"

    );

  }

}

function assertSameSession(

  snapshot,

  expectedId

) {

  if (

    snapshot.session?.id !== expectedId

  ) {

    throw fail(

      "Сессия изменилась во время перехода.",

      "LIFECYCLE_SESSION_CONFLICT"

    );

  }

}

// ==================================================
// Execute entry
// ==================================================

async function applyEntry(transition) {

  const request = transition.request;

  const dayOperationId =

    createChildOperationId(

      transition.operationId,

      "day"

    );

  const sessionOperationId =

    createChildOperationId(

      transition.operationId,

      "session"

    );

  await applyConnectionStep(

    transition,

    request.connectionMode

  );

  let snapshot = await readSessionState();

  if (request.startNewWorkingDay) {

    if (!snapshot.workingDay) {

      const options = {

        operationId: dayOperationId

      };

      const workingDate =

        request.workingDate ??

        transition.preparedWorkingDate ??

        null;

      if (workingDate !== null) {

        options.workingDate =
          workingDate;

      }

      await sessionLifecycle.startWorkingDay(

        options

      );

      snapshot = await readSessionState();

    }

    if (

      !hasOperation(

        snapshot.workingDay,

        dayOperationId

      )

    ) {

      throw fail(

        "Обнаружен другой активный рабочий день.",

        "LIFECYCLE_DAY_CONFLICT"

      );

    }

  } else {

    assertSameDay(

      snapshot,

      request.expectedWorkingDayId

    );

  }

  if (!snapshot.session) {

    await sessionLifecycle.startSession({

      operationId: sessionOperationId,

      workingDayId:

        snapshot.workingDay.id

    });

    snapshot = await readSessionState();

  }

  if (

    !hasOperation(

      snapshot.session,

      sessionOperationId

    )

  ) {

    throw fail(

      "Обнаружена другая активная сессия.",

      "LIFECYCLE_SESSION_CONFLICT"

    );

  }

  return {

    state: LIFECYCLE_STATES.ACTIVE,

    snapshot

  };

}

// ==================================================
// Execute session resume
// ==================================================

async function applyResume(transition) {

  let snapshot = await readSessionState();

  assertSameSession(

    snapshot,

    transition.request.sessionId

  );

  await applyConnectionStep(

    transition,

    transition.request.connectionMode

  );

  await sessionLifecycle.resumeSession({

    sessionId:

      transition.request.sessionId

  });

  snapshot = await readSessionState();

  assertSameSession(

    snapshot,

    transition.request.sessionId

  );

  return {

    state: LIFECYCLE_STATES.ACTIVE,

    snapshot

  };

}

// ==================================================
// Execute visual lock
// ==================================================

async function applyLock(transition) {

  const snapshot =

    await readSessionState();

  assertSameSession(

    snapshot,

    transition.request.sessionId

  );

  return {

    state: LIFECYCLE_STATES.LOCKED,

    snapshot

  };

}

// ==================================================
// Execute session completion
// ==================================================

async function applyEndSession(

  transition

) {

  const operationId =

    createChildOperationId(

      transition.operationId,

      "end-session"

    );

  const request = transition.request;

  let snapshot = await readSessionState();

  if (snapshot.session) {

    assertSameSession(

      snapshot,

      request.sessionId

    );

    const options = {

      operationId,

      sessionId: request.sessionId,

      confirmed: true

    };

    if (

      request.expectedRevision !== null

    ) {

      options.expectedRevision =

        request.expectedRevision;

    }

    await sessionLifecycle.endSession(

      options

    );

  } else {

    // Verify that this exact operation
    // already completed the original session.

    const history =

      await sessionLifecycle.getSessionHistory();

    const completed = history.find(

      item =>

        item.id === request.sessionId &&

        item.endOperationId === operationId

    );

    if (!completed) {

      throw fail(

        "Завершение исходной сессии не подтверждено.",

        "SESSION_COMPLETION_CONFLICT"

      );

    }

  }

  snapshot = await readSessionState();

  if (snapshot.session) {

    throw fail(

      "Активная сессия не завершена.",

      "SESSION_COMPLETION_UNCONFIRMED"

    );

  }

  assertSameDay(

    snapshot,

    transition.beforeSession.workingDayId

  );

  return {

    state: LIFECYCLE_STATES.ENTRY,

    snapshot

  };

}

// ==================================================
// Execute working day completion
// ==================================================

async function applyEndWorkingDay(

  transition

) {

  const operationId =

    createChildOperationId(

      transition.operationId,

      "end-day"

    );

  const request = transition.request;

  let snapshot = await readSessionState();

  if (snapshot.workingDay) {

    assertSameDay(

      snapshot,

      request.workingDayId

    );

    const options = {

      operationId,

      workingDayId:

        request.workingDayId,

      confirmed: true,

      endActiveSession:

        request.endActiveSession

    };

    if (request.sessionId) {

      options.sessionId =

        request.sessionId;

    }

    if (

      request.expectedRevision !== null

    ) {

      options.expectedRevision =

        request.expectedRevision;

    }

    await sessionLifecycle.endWorkingDay(

      options

    );

  } else {

    const history =

      await sessionLifecycle.getWorkingDayHistory();

    const completed = history.find(

      item =>

        item.id === request.workingDayId &&

        item.endOperationId === operationId

    );

    if (!completed) {

      throw fail(

        "Завершение исходного рабочего дня не подтверждено.",

        "DAY_COMPLETION_CONFLICT"

      );

    }

  }

  snapshot = await readSessionState();

  if (

    snapshot.workingDay ||

    snapshot.session

  ) {

    throw fail(

      "Завершение рабочего дня не подтверждено.",

      "DAY_COMPLETION_UNCONFIRMED"

    );

  }

  return {

    state: LIFECYCLE_STATES.ENTRY,

    snapshot

  };

}

// ==================================================
// Execute connection mode change
// ==================================================

async function applyConnectionChange(

  transition

) {

  await applyConnectionStep(

    transition,

    transition.request.connectionMode

  );

  const snapshot =

    await readSessionState();

  const context =

    createSessionContext(snapshot);

  if (

    context.workingDayId !==

      transition.beforeSession.workingDayId ||

    context.sessionId !==

      transition.beforeSession.sessionId

  ) {

    throw fail(

      "Рабочий цикл изменился во время переключения режима.",

      "LIFECYCLE_SESSION_CONFLICT"

    );

  }

  return {

    state:

      snapshot.session

        ? LIFECYCLE_STATES.LOCKED

        : LIFECYCLE_STATES.ENTRY,

    snapshot

  };

}

// ==================================================
// Replacement recovery helpers
// ==================================================

async function recoverSessionDomain() {

  await sessionLifecycle.recover();

  return sessionLifecycle.getState();

}

function assertRecordRevision(

  record,

  expectedRevision,

  code

) {

  if (

    !record ||

    record.revision !== expectedRevision

  ) {

    throw fail(

      "Исходная ревизия записи изменилась.",

      code

    );

  }

}

function findCompletedSession(

  state,

  sessionId,

  operationId

) {

  return state.sessionHistory.find(

    item =>

      item.id === sessionId &&

      item.endOperationId === operationId

  ) ?? null;

}

function findCompletedWorkingDay(

  state,

  workingDayId,

  operationId

) {

  return state.workingDayHistory.find(

    item =>

      item.id === workingDayId &&

      item.endOperationId === operationId

  ) ?? null;

}

function assertSessionNotAlreadyConsumed(

  state,

  operationId

) {

  const completed = state.sessionHistory.find(

    item =>

      item.startOperationId === operationId

  );

  if (completed) {

    throw fail(

      "Новая сессия уже была создана и завершена другой операцией.",

      "REPLACEMENT_SESSION_ALREADY_CONSUMED"

    );

  }

}

function assertDayNotAlreadyConsumed(

  state,

  operationId

) {

  const completed = state.workingDayHistory.find(

    item =>

      item.startOperationId === operationId

  );

  if (completed) {

    throw fail(

      "Новый рабочий день уже был создан и завершён другой операцией.",

      "REPLACEMENT_DAY_ALREADY_CONSUMED"

    );

  }

}

// ==================================================
// Replace active session
// ==================================================

async function applySessionReplacement(

  transition

) {

  const request = transition.request;

  const closeOperationId =
    createChildOperationId(

      transition.operationId,

      "replace-close-session"

    );

  const startOperationId =
    createChildOperationId(

      transition.operationId,

      "replace-start-session"

    );

  let state = await recoverSessionDomain();

  // A replacement session must stay
  // inside the original working day.

  assertSameDay(

    state,

    request.workingDayId

  );

  assertRecordRevision(

    state.workingDay,

    request.expectedWorkingDayRevision,

    "WORKING_DAY_REVISION_CONFLICT"

  );

  // First close the original session,
  // or verify that this exact operation
  // has already closed it.

  if (

    state.session?.id === request.sessionId

  ) {

    assertRecordRevision(

      state.session,

      request.expectedSessionRevision,

      "SESSION_REVISION_CONFLICT"

    );

    await applyConnectionStep(

      transition,

      request.connectionMode

    );

    await sessionLifecycle.endSession({

      operationId: closeOperationId,

      sessionId: request.sessionId,

      expectedRevision:
        request.expectedSessionRevision,

      confirmed: true

    });

    state = await recoverSessionDomain();

  }

  const closedSession =

    findCompletedSession(

      state,

      request.sessionId,

      closeOperationId

    );

  if (!closedSession) {

    throw fail(

      "Завершение предыдущей сессии не подтверждено.",

      "REPLACEMENT_SESSION_CLOSE_CONFLICT"

    );

  }

  assertSameDay(

    state,

    request.workingDayId

  );

  assertRecordRevision(

    state.workingDay,

    request.expectedWorkingDayRevision,

    "WORKING_DAY_REVISION_CONFLICT"

  );

  // The new session may already exist
  // after recovery from an interrupted write.

  if (state.session) {

    if (

      state.session.startOperationId !==
        startOperationId ||

      state.session.workingDayId !==
        request.workingDayId

    ) {

      throw fail(

        "Обнаружена другая активная сессия.",

        "REPLACEMENT_SESSION_START_CONFLICT"

      );

    }

  } else {

    assertSessionNotAlreadyConsumed(

      state,

      startOperationId

    );

    await applyConnectionStep(

      transition,

      request.connectionMode

    );

    await sessionLifecycle.startSession({

      operationId: startOperationId,

      workingDayId: request.workingDayId

    });

  }

  const snapshot =
    await readSessionState();

  assertSameDay(

    snapshot,

    request.workingDayId

  );

  if (

    !snapshot.session ||

    snapshot.session.startOperationId !==
      startOperationId ||

    snapshot.session.workingDayId !==
      request.workingDayId

  ) {

    throw fail(

      "Создание новой сессии не подтверждено.",

      "REPLACEMENT_SESSION_UNCONFIRMED"

    );

  }

  return {

    state: LIFECYCLE_STATES.ACTIVE,

    snapshot

  };

}

// ==================================================
// Replace active working day
// ==================================================

async function applyWorkingDayReplacement(

  transition

) {

  const request = transition.request;

  const closeDayOperationId =
    createChildOperationId(

      transition.operationId,

      "replace-close-day"

    );

  const startDayOperationId =
    createChildOperationId(

      transition.operationId,

      "replace-start-day"

    );

  const startSessionOperationId =
    createChildOperationId(

      transition.operationId,

      "replace-start-session"

    );

  let state =
    await recoverSessionDomain();

  // Complete the original working day.
  //
  // Session Lifecycle owns the actual day
  // and session termination transaction.

  if (

    state.workingDay?.id ===
      request.workingDayId

  ) {

    assertRecordRevision(

      state.workingDay,

      request.expectedWorkingDayRevision,

      "WORKING_DAY_REVISION_CONFLICT"

    );

    if (

      (state.session?.id ?? null) !==
        request.sessionId

    ) {

      throw fail(

        "Состояние исходной сессии изменилось.",

        "REPLACEMENT_SESSION_CONTEXT_CONFLICT"

      );

    }

    if (state.session) {

      assertRecordRevision(

        state.session,

        request.expectedSessionRevision,

        "SESSION_REVISION_CONFLICT"

      );

    }

    await applyConnectionStep(

      transition,

      request.connectionMode

    );

    const options = {

      operationId:
        closeDayOperationId,

      workingDayId:
        request.workingDayId,

      expectedRevision:
        request.expectedWorkingDayRevision,

      endActiveSession:
        request.sessionId !== null,

      confirmed: true

    };

    if (request.sessionId !== null) {

      options.sessionId =
        request.sessionId;

    }

    await sessionLifecycle.endWorkingDay(

      options

    );

    state =
      await recoverSessionDomain();

  }

  // The original day must be present
  // in history under the exact child operation.

  const closedDay =

    findCompletedWorkingDay(

      state,

      request.workingDayId,

      closeDayOperationId

    );

  if (!closedDay) {

    throw fail(

      "Завершение предыдущего рабочего дня не подтверждено.",

      "REPLACEMENT_DAY_CLOSE_CONFLICT"

    );

  }

  // If the old day contained an active
  // session, verify that it is also closed.
  //
  // The child endWorkingDay transaction
  // determines its session end operation ID.

  if (request.sessionId !== null) {

    const closedSession =

      state.sessionHistory.find(

        item =>

          item.id === request.sessionId &&

          item.workingDayId ===
            request.workingDayId &&

          item.status === "closed" &&

          item.endReason === "working-day-end"

      );

    if (!closedSession) {

      throw fail(

        "Завершение сессии предыдущего дня не подтверждено.",

        "REPLACEMENT_OLD_SESSION_UNCONFIRMED"

      );

    }

  }

  // Start the new working day,
  // unless this operation already created it.

  if (state.workingDay) {

    if (

      state.workingDay.startOperationId !==
        startDayOperationId ||

      state.workingDay.workingDate !==
        request.workingDate

    ) {

      throw fail(

        "Обнаружен другой активный рабочий день.",

        "REPLACEMENT_DAY_START_CONFLICT"

      );

    }

  } else {

    if (state.session) {

      throw fail(

        "Обнаружена сессия без рабочего дня.",

        "INVALID_SESSION_RELATIONSHIP"

      );

    }

    assertDayNotAlreadyConsumed(

      state,

      startDayOperationId

    );

    await applyConnectionStep(

      transition,

      request.connectionMode

    );

    await sessionLifecycle.startWorkingDay({

      operationId:
        startDayOperationId,

      workingDate:
        request.workingDate

    });

    state =
      await recoverSessionDomain();

  }

  if (

    !state.workingDay ||

    state.workingDay.startOperationId !==
      startDayOperationId ||

    state.workingDay.workingDate !==
      request.workingDate

  ) {

    throw fail(

      "Создание нового рабочего дня не подтверждено.",

      "REPLACEMENT_DAY_UNCONFIRMED"

    );

  }

  const newWorkingDayId =
    state.workingDay.id;

  // Start the first session of the new day.

  if (state.session) {

    if (

      state.session.startOperationId !==
        startSessionOperationId ||

      state.session.workingDayId !==
        newWorkingDayId

    ) {

      throw fail(

        "Обнаружена другая активная сессия нового дня.",

        "REPLACEMENT_NEW_SESSION_CONFLICT"

      );

    }

  } else {

    assertSessionNotAlreadyConsumed(

      state,

      startSessionOperationId

    );

    await applyConnectionStep(

      transition,

      request.connectionMode

    );

    await sessionLifecycle.startSession({

      operationId:
        startSessionOperationId,

      workingDayId:
        newWorkingDayId

    });

  }

  const snapshot =
    await readSessionState();

  if (

    snapshot.workingDay?.id !==
      newWorkingDayId ||

    snapshot.workingDay.startOperationId !==
      startDayOperationId ||

    snapshot.session?.startOperationId !==
      startSessionOperationId ||

    snapshot.session.workingDayId !==
      newWorkingDayId

  ) {

    throw fail(

      "Новый рабочий цикл не подтверждён.",

      "REPLACEMENT_WORKING_CYCLE_UNCONFIRMED"

    );

  }

  return {

    state: LIFECYCLE_STATES.ACTIVE,

    snapshot

  };

}

// ==================================================
// Dispatch persistent action
// ==================================================

async function applyAction(transition) {

  switch (transition.action) {

    case LIFECYCLE_ACTIONS.ENTER:

      return applyEntry(transition);

    case LIFECYCLE_ACTIONS.RESUME_SESSION:

      return applyResume(transition);

    case LIFECYCLE_ACTIONS.LOCK:

      return applyLock(transition);

    case LIFECYCLE_ACTIONS.END_SESSION:

      return applyEndSession(transition);

    case LIFECYCLE_ACTIONS.END_WORKING_DAY:

      return applyEndWorkingDay(transition);
      
    case LIFECYCLE_ACTIONS.REPLACE_SESSION:

      return applySessionReplacement(transition);

    case LIFECYCLE_ACTIONS.REPLACE_WORKING_DAY:

      return applyWorkingDayReplacement(transition);
      
    case LIFECYCLE_ACTIONS.CHANGE_CONNECTION_MODE:

      return applyConnectionChange(transition);

    default:

      throw fail(

        "Неизвестное системное действие.",

        "INVALID_LIFECYCLE_ACTION"

      );

  }

}

// ==================================================
// Completed operation history
// ==================================================

function findCompletedOperation(operationId) {

  return persistentState

    ?.completedOperations

    .find(

      item => item.operationId === operationId

    ) ?? null;

}

function createCompletedState(

  transition,

  result

) {

  const completedAt = now();

  const record = {

    operationId:

      transition.operationId,

    action:

      transition.action,

    request:

      clone(transition.request),

    completedAt,

    state:

      normalizeStableState(result.state)

  };

  const completedOperations = [

    ...persistentState.completedOperations,

    record

  ].slice(-MAX_COMPLETED_OPERATIONS);

  return normalizePersistentState({

    ...persistentState,

    schemaVersion: SCHEMA_VERSION,

    state: result.state,

    workingDayId:

      result.snapshot.workingDay?.id ?? null,

    sessionId:

      result.snapshot.session?.id ?? null,

    updatedAt: completedAt,

    lastOperationId:

      transition.operationId,

    completedOperations

  });

}

// ==================================================
// Transition consistency
// ==================================================

function assertTransitionBase(transition) {

  const completed = findCompletedOperation(

    transition.operationId

  );

  if (completed) {

    if (

      completed.action !== transition.action ||

      !equals(

        completed.request,

        transition.request

      )

    ) {

      throw fail(

        "Конфликт идентификатора системной операции.",

        "LIFECYCLE_OPERATION_COLLISION"

      );

    }

    return completed;

  }

  if (

    stateRevision !==

      transition.beforeStateRevision ||

    !equals(

      persistentState,

      transition.beforeState

    )

  ) {

    throw fail(

      "Системное состояние изменилось.",

      "LIFECYCLE_STATE_CONFLICT"

    );

  }

  return null;

}

// ==================================================
// Transition execution and recovery
// ==================================================

async function completeTransition(

  transition,

  {

    recovered = false,

    expectedGeneration = generation

  } = {}

) {

  assertGeneration(expectedGeneration);

  const existing =

    assertTransitionBase(transition);

  let journal = transition;

  let participantResults = [];

  if (

    journal.status ===

      TRANSITION_STATES.COMMITTED

  ) {

    if (

      !existing ||

      !equals(

        persistentState,

        journal.result

      )

    ) {

      throw fail(

        "Результат подтверждённого перехода не совпадает с хранилищем.",

        "COMMITTED_TRANSITION_CONFLICT"

      );

    }

  } else if (existing) {

    journal = await saveTransition({

      ...journal,

      status:

        TRANSITION_STATES.COMMITTED,

      result: clone(persistentState)

    });

  } else {

    if (

      journal.status ===

        TRANSITION_STATES.PREPARED

    ) {
      const currentSnapshot =
        await readSessionState();

      if (

        !equals(

          createSessionContext(currentSnapshot),

          journal.beforeSession

        )

      ) {

        throw fail(

          "Исходная сессия или рабочий день изменились.",

          "PREPARED_SESSION_CONTEXT_CONFLICT"

        );

      }

      await connectivity.reload();

      const currentConnection =
        connectivity.getState();

      if (

        currentConnection.revision !==
          journal.beforeConnectionRevision ||

        currentConnection.mode !==
          journal.beforeConnectionMode

      ) {

        throw fail(

          "Исходный режим подключения изменился.",

          "PREPARED_CONNECTION_CONFLICT"

        );

      }

      for (const participantId of

        journal.requiredParticipantIds ?? []

      ) {

        const participant =
          participants.get(participantId);

        if (

          !participant ||

          participant.requiredForLocalSave !== true ||

          !participant.actions.has(journal.action) ||

          typeof participant.prepare !== "function"

        ) {

          throw fail(

            "Обязательный участник сохранения недоступен.",

            "REQUIRED_PARTICIPANT_UNAVAILABLE"

          );

        }

      }

      assertGeneration(expectedGeneration);

      // Save participants before any persistent
      // changes to the working day or session.

      participantResults =

        await prepareParticipants(journal);

      assertGeneration(expectedGeneration);

      journal = await saveTransition({

        ...journal,

        status:

          TRANSITION_STATES.APPLYING

      });

    }

    const result = await applyAction(journal);

    assertGeneration(expectedGeneration);

    const nextState =

      createCompletedState(

        journal,

        result

      );

    await savePersistentState(

      nextState,

      journal.operationId

    );

    assertGeneration(expectedGeneration);

    journal = await saveTransition({

      ...journal,

      status:

        TRANSITION_STATES.COMMITTED,

      result: clone(persistentState)

    });

  }

  assertGeneration(expectedGeneration);

  // Cleanup occurs only after the final
  // persistent state has been confirmed.

  await saveTransition(null);

  await readSessionState();

  assertGeneration(expectedGeneration);

  recoveryRequired = false;

  lastError = null;

  const nextRuntimeState = recovered

    ? LIFECYCLE_STATES.ENTRY

    : persistentState.state;

  setRuntimeState(

    nextRuntimeState,

    recovered

      ? "transition-recovered"

      : "transition-completed"

  );

  return {

    operationId:

      journal.operationId,

    action: journal.action,

    recovered,

    replayed: false,

    participantResults,

    completedTransition: clone(journal),

    state: getLifecycleState()

  };

}

async function recoverUnderLock(

  expectedGeneration

) {

  if (!activeTransition) {

    return null;

  }

  recoveryRequired = true;

  setRuntimeState(

    LIFECYCLE_STATES.RECOVERING,

    "recovery-started"

  );

  return completeTransition(

    clone(activeTransition),

    {

      recovered: true,

      expectedGeneration

    }

  );

}

// ==================================================
// Transition notifications
// ==================================================

async function publishCompleted(result) {

  if (!result?.completedTransition) {

    return result;

  }

  const transition =

    result.completedTransition;

  const participantResults =

    await notifyParticipants(

      transition,

      result.recovered

    );

  emit(

    EVENTS.LIFECYCLE_TRANSITION_COMPLETED,

    {

      operationId: result.operationId,

      action: result.action,

      recovered: result.recovered,

      timestamp: now(),

      lifecycle: getLifecycleState()

    }

  );

  if (

    runtimeState ===

      LIFECYCLE_STATES.ACTIVE

  ) {

    emit(EVENTS.SESSION_ENTRY_CLOSED, {

      operationId: result.operationId,

      timestamp: now()

    });

  } else {

    emit(EVENTS.SESSION_ENTRY_OPENED, {

      operationId: result.operationId,

      timestamp: now(),

      state: runtimeState

    });

  }

  const {

    completedTransition,

    ...publicResult

  } = result;

  return {

    ...publicResult,

    afterCommitResults:

      participantResults,

    state: getLifecycleState()

  };

}

// ==================================================
// Execute new transition
// ==================================================

export async function executeLifecycleAction(

  action,

  request,

  {

    confirmed = false,

    operationId =

      createLifecycleOperationId()

  } = {}

) {

  const normalizedAction =

    normalizeAction(action);

  const normalizedRequest =

    normalizeRequest(

      normalizedAction,

      request

    );

  const id = normalizeId(

    operationId,

    "operationId"

  );

  if (id.length > 120) {

    throw fail(

      "Идентификатор системной операции слишком длинный.",

      "INVALID_OPERATION_ID"

    );

  }

  if (confirmed !== true) {

    throw fail(

      "Системное действие требует подтверждения.",

      "CONFIRMATION_REQUIRED"

    );

  }

  await initializeLifecycle();

  if (activeOperationCount > 0) {

    throw fail(

      "Другая системная операция уже выполняется.",

      "LIFECYCLE_BUSY"

    );

  }

  const expectedGeneration = generation;

  const previousRuntimeState = runtimeState;

  activeOperationCount += 1;

  let result;

  let recoveredResult = null;

  let transitionStarted = false;

  try {

    result = await withExclusiveLock(async () => {

      assertGeneration(expectedGeneration);

      await loadPersistentRecords();

      assertGeneration(expectedGeneration);

      if (activeTransition) {

        recoveredResult =

          await recoverUnderLock(

            expectedGeneration

          );

      }

      const existing =

        findCompletedOperation(id);

      if (existing) {

        if (

          existing.action !== normalizedAction ||

          !equals(

            existing.request,

            normalizedRequest

          )

        ) {

          throw fail(

            "Идентификатор уже принадлежит другой операции.",

            "LIFECYCLE_OPERATION_COLLISION"

          );

        }

        await readSessionState();

        return {

          operationId: id,

          action: normalizedAction,

          replayed: true,

          recovered: false,

          state: getLifecycleState()

        };

      }

      const snapshot =

        await readSessionState();

      await connectivity.reload();

      assertGeneration(expectedGeneration);

      validateActionAgainstSession(

        normalizedAction,

        normalizedRequest,

        snapshot

      );

      const connection =

        connectivity.getState();

      if (

        !connection.initialized ||

        !connection.storageHealthy

      ) {

        throw fail(

          "Режим подключения не подтверждён.",

          "CONNECTIVITY_STATE_UNAVAILABLE"

        );

      }
    const preparedWorkingDate =

        normalizedAction ===
          LIFECYCLE_ACTIONS.ENTER &&

        normalizedRequest.startNewWorkingDay

          ? normalizedRequest.workingDate ??

            getLocalCalendarDate()

          : normalizedAction ===
              LIFECYCLE_ACTIONS.REPLACE_WORKING_DAY

            ? normalizedRequest.workingDate

            : null;
      
      const transition =

        normalizeTransition({

          schemaVersion: SCHEMA_VERSION,

          operationId: id,

          action: normalizedAction,

          request: normalizedRequest,

          status:

            TRANSITION_STATES.PREPARED,

          createdAt: now(),

          preparedWorkingDate,

          requiredParticipantIds:

            [...participants.values()]

              .filter(participant =>

                participant.requiredForLocalSave &&

                participant.actions.has(
                  normalizedAction
                )

              )

              .map(participant => participant.id),

          beforeState:

            clone(persistentState),

          beforeStateRevision:

            stateRevision,

          beforeSession:

            createSessionContext(snapshot),

          beforeConnectionMode:

            connection.mode,

          beforeConnectionRevision:

            connection.revision,

          result: null

        });

      setRuntimeState(

        LIFECYCLE_STATES.TRANSITIONING,

        "transition-started"

      );

      transitionStarted = true;

      emit(

        EVENTS.LIFECYCLE_TRANSITION_STARTED,

        {

          operationId: id,

          action: normalizedAction,

          timestamp: now()

        }

      );

      await saveTransition(transition);

      return completeTransition(

        clone(activeTransition),

        { expectedGeneration }

      );

    });

  } catch (error) {

    if (generation === expectedGeneration) {

      rememberError(error);

      if (transitionStarted || activeTransition) {

        // Do not erase an uncertain transition.
        // The next recovery rereads storage.

        recoveryRequired = true;

        setRuntimeState(

          LIFECYCLE_STATES.ERROR,

          "transition-failed"

        );

      } else if (!recoveredResult) {

        setRuntimeState(

          previousRuntimeState,

          "request-rejected"

        );

      }

      emit(

        EVENTS.LIFECYCLE_TRANSITION_FAILED,

        {

          operationId: id,

          action: normalizedAction,

          code:

            lastError?.code,

          recoveryRequired,

          timestamp: now()

        }

      );

    }

    throw error;

  } finally {

    if (generation === expectedGeneration) {

      activeOperationCount = Math.max(

        0,

        activeOperationCount - 1

      );
  if (

    generation === expectedGeneration &&

    refreshRequested &&

    initialized &&

    activeOperationCount === 0

  ) {

    void requestExternalRefresh();

  }
    }

  }

  assertGeneration(expectedGeneration);

  if (recoveredResult) {

    await publishCompleted(recoveredResult);

  }

  return publishCompleted(result);

}

// ==================================================
// Explicit cancellation before applying
// ==================================================

export async function cancelPreparedTransition({

  operationId,

  confirmed = false

} = {}) {

  const id = normalizeId(

    operationId,

    "operationId"

  );

  if (confirmed !== true) {

    throw fail(

      "Отмена требует подтверждения.",

      "CONFIRMATION_REQUIRED"

    );

  }

  if (activeOperationCount > 0) {

    throw fail(

      "Системная операция ещё выполняется.",

      "LIFECYCLE_BUSY"

    );

  }

  return withExclusiveLock(async () => {

    await loadPersistentRecords();

    if (

      !activeTransition ||

      activeTransition.operationId !== id

    ) {

      throw fail(

        "Незавершённая операция не найдена.",

        "TRANSITION_NOT_FOUND"

      );

    }

    if (

      activeTransition.status !==

        TRANSITION_STATES.PREPARED

    ) {

      throw fail(

        "Начатый переход требует восстановления.",

        "TRANSITION_CANNOT_BE_CANCELLED"

      );

    }

    assertTransitionBase(activeTransition);

    const snapshot =

      await readSessionState();

    const connection =

      await connectivity.reload();

    if (

      !equals(

        createSessionContext(snapshot),

        activeTransition.beforeSession

      ) ||

      connection.revision !==

        activeTransition.beforeConnectionRevision

    ) {

      throw fail(

        "Исходное состояние изменилось. Требуется проверка.",

        "TRANSITION_CANCEL_CONFLICT"

      );

    }

    await saveTransition(null);

    recoveryRequired = false;

    lastError = null;

    setRuntimeState(

      LIFECYCLE_STATES.ENTRY,

      "transition-cancelled"

    );

    emit(EVENTS.SESSION_EXIT_CANCELLED, {

      operationId: id,

      timestamp: now()

    });

    return getLifecycleState();

  });

}

// ==================================================
// Explicit recovery
// ==================================================

export async function recoverLifecycle() {

  if (

    initializationPromise !== null

  ) {

    await initializationPromise;

  }

  if (activeOperationCount > 0) {

    throw fail(

      "Системная операция уже выполняется.",

      "LIFECYCLE_BUSY"

    );

  }

  const expectedGeneration = generation;

  activeOperationCount += 1;

  let result;

  try {

    await sessionLifecycle.initialize();

    await connectivity.initialize();

    result = await withExclusiveLock(

      async () => {

        assertGeneration(expectedGeneration);

        await loadPersistentRecords();

        if (activeTransition) {

          return recoverUnderLock(

            expectedGeneration

          );

        }

        await readSessionState();

        recoveryRequired = false;

        lastError = null;

        setRuntimeState(

          LIFECYCLE_STATES.ENTRY,

          "recovery-not-required"

        );

        return null;

      }

    );

  } catch (error) {

    if (generation === expectedGeneration) {

      rememberError(error);

      recoveryRequired = true;

      setRuntimeState(

        LIFECYCLE_STATES.ERROR,

        "recovery-failed"

      );

    }

    throw error;

  } finally {

    if (generation === expectedGeneration) {

      activeOperationCount = Math.max(

        0,

        activeOperationCount - 1

      );

    }

  }

  if (result) {

    return publishCompleted(result);

  }

  return getLifecycleState();

}

// ==================================================
// Convenience actions
// ==================================================

export function enterWorkspace({

  connectionMode,

  startNewWorkingDay = false,

  workingDate = null,

  expectedWorkingDayId = null,

  confirmed = false,

  operationId =

    createLifecycleOperationId()

} = {}) {

  return executeLifecycleAction(

    LIFECYCLE_ACTIONS.ENTER,

    {

      connectionMode,

      startNewWorkingDay,

      workingDate,

      expectedWorkingDayId

    },

    { confirmed, operationId }

  );

}

export function resumeWorkspace({

  sessionId,

  connectionMode,

  confirmed = false,

  operationId =

    createLifecycleOperationId()

} = {}) {

  return executeLifecycleAction(

    LIFECYCLE_ACTIONS.RESUME_SESSION,

    { sessionId, connectionMode },

    { confirmed, operationId }

  );

}

export function lockWorkspace({

  sessionId,

  confirmed = false,

  operationId =

    createLifecycleOperationId()

} = {}) {

  return executeLifecycleAction(

    LIFECYCLE_ACTIONS.LOCK,

    { sessionId },

    { confirmed, operationId }

  );

}

export function finishSession({

  sessionId,

  expectedRevision = null,

  confirmed = false,

  operationId =

    createLifecycleOperationId()

} = {}) {

  return executeLifecycleAction(

    LIFECYCLE_ACTIONS.END_SESSION,

    {

      sessionId,

      expectedRevision

    },

    { confirmed, operationId }

  );

}

export function finishWorkingDay({

  workingDayId,

  sessionId = null,

  endActiveSession = false,

  expectedRevision = null,

  confirmed = false,

  operationId =

    createLifecycleOperationId()

} = {}) {

  return executeLifecycleAction(

    LIFECYCLE_ACTIONS.END_WORKING_DAY,

    {

      workingDayId,

      sessionId,

      endActiveSession,

      expectedRevision

    },

    { confirmed, operationId }

  );

}

export function changeConnectionMode({

  connectionMode,

  confirmed = false,

  operationId =

    createLifecycleOperationId()

} = {}) {

  return executeLifecycleAction(

    LIFECYCLE_ACTIONS.CHANGE_CONNECTION_MODE,

    { connectionMode },

    { confirmed, operationId }

  );

}
// ==================================================
// Explicit session and working day replacement
// ==================================================

export function replaceWorkspaceSession({

  sessionId,

  workingDayId,

  expectedSessionRevision,

  expectedWorkingDayRevision,

  connectionMode,

  confirmed = false,

  operationId =
    createLifecycleOperationId()

} = {}) {

  return executeLifecycleAction(

    LIFECYCLE_ACTIONS.REPLACE_SESSION,

    {
      sessionId,
      workingDayId,
      expectedSessionRevision,
      expectedWorkingDayRevision,
      connectionMode
    },

    { confirmed, operationId }

  );

}

export function replaceWorkspaceWorkingDay({

  workingDayId,

  sessionId = null,

  expectedWorkingDayRevision,

  expectedSessionRevision = null,

  workingDate,

  connectionMode,

  confirmed = false,

  operationId =
    createLifecycleOperationId()

} = {}) {

  return executeLifecycleAction(

    LIFECYCLE_ACTIONS.REPLACE_WORKING_DAY,

    {
      workingDayId,
      sessionId,
      expectedWorkingDayRevision,
      expectedSessionRevision,
      workingDate,
      connectionMode
    },

    { confirmed, operationId }

  );

}

// ==================================================
// External state synchronization
// ==================================================

async function refreshExternalState() {

  if (

    !initialized ||

    activeOperationCount > 0

  ) {

    return getLifecycleState();

  }

  const expectedGeneration = generation;

  return withExclusiveLock(async () => {

    assertGeneration(expectedGeneration);

    const previousStateRevision =

      stateRevision;

    const previousSessionId =

      sessionSnapshot?.session?.id ?? null;

    const previousWorkingDayId =

      sessionSnapshot?.workingDay?.id ?? null;

    await loadPersistentRecords();

    const snapshot =

      await readSessionState();

    assertGeneration(expectedGeneration);

    if (activeTransition) {

      recoveryRequired = true;

      setRuntimeState(

        LIFECYCLE_STATES.RECOVERING,

        "external-transition-detected"

      );

    } else {

      const contextChanged =

        previousSessionId !==

          (snapshot.session?.id ?? null) ||

        previousWorkingDayId !==

          (snapshot.workingDay?.id ?? null);

      if (

        contextChanged ||

        previousStateRevision !== stateRevision

      ) {

        setRuntimeState(

          LIFECYCLE_STATES.ENTRY,

          "external-state-changed"

        );

      } else if (

        runtimeState ===

          LIFECYCLE_STATES.ACTIVE &&

        !snapshot.session

      ) {

        setRuntimeState(

          LIFECYCLE_STATES.ENTRY,

          "session-no-longer-active"

        );

      }

    }

    return getLifecycleState();

  });

}

function requestExternalRefresh() {

  refreshRequested = true;

  if (refreshPromise) {

    return refreshPromise;

  }

  const expectedGeneration = generation;

  const task = (async () => {

    while (

      refreshRequested &&

      initialized &&

      activeOperationCount === 0 &&

      generation === expectedGeneration

    ) {

      refreshRequested = false;

      await refreshExternalState();

    }

  })();

  refreshPromise = task;

  task.catch(error => {

    if (generation === expectedGeneration) {

      rememberError(error);

      setRuntimeState(

        LIFECYCLE_STATES.ERROR,

        "external-refresh-failed"

      );

    }

  }).finally(() => {

    if (refreshPromise === task) {

      refreshPromise = null;

    }

    if (

      refreshRequested &&

      initialized &&

      activeOperationCount === 0 &&

      generation === expectedGeneration

    ) {

      void requestExternalRefresh();

    }

  });

  return task;

}

// ==================================================
// Browser and system subscriptions
// ==================================================

function addListener(

  target,

  eventName,

  handler

) {

  target.addEventListener(

    eventName,

    handler

  );

  cleanup.push(() => {

    target.removeEventListener(

      eventName,

      handler

    );

  });

}

function subscribe(eventName, handler) {

  if (typeof eventName !== "string") {

    return;

  }

  const unsubscribe = on(

    eventName,

    handler

  );

  if (

    typeof unsubscribe === "function"

  ) {

    cleanup.push(unsubscribe);

  }

}

function installListeners() {

  addListener(window, "storage", event => {

    if (

      event.storageArea !== localStorage

    ) {

      return;

    }

    const relevant =

      event.key === null ||

      event.key === PHYSICAL_STATE_KEY ||

      event.key === PHYSICAL_TRANSITION_KEY ||

      event.key ===

        `${NAMESPACE}:system/working-day` ||

      event.key ===

        `${NAMESPACE}:system/session` ||

      event.key ===

        `${NAMESPACE}:system/session-transition`;

    if (relevant) {

      void requestExternalRefresh();

    }

  });

  subscribe(

    EVENTS.SESSION_EXTERNAL_STATE_CHANGED,

    () => {

      void requestExternalRefresh();

    }

  );

  subscribe(

    EVENTS.SESSION_CHANGED,

    () => {

      if (activeOperationCount === 0) {

        void requestExternalRefresh();

      }

    }

  );

  subscribe(

    EVENTS.WORKING_DAY_CHANGED,

    () => {

      if (activeOperationCount === 0) {

        void requestExternalRefresh();

      }

    }

  );

  subscribe(

    EVENTS.CONNECTION_MODE_CHANGED,

    () => {

      // Connection changes never terminate
      // the working day or session.

      emit(

        EVENTS.LIFECYCLE_STATE_CHANGED,

        {

          previous: runtimeState,

          state: runtimeState,

          reason: "connection-state-changed",

          timestamp: now(),

          lifecycle: getLifecycleState()

        }

      );

    }

  );

  addListener(window, "pageshow", () => {

    void requestExternalRefresh();

  });

  addListener(

    document,

    "visibilitychange",

    () => {

      if (!document.hidden) {

        void requestExternalRefresh();

      }

    }

  );

}

function removeListeners() {

  for (const dispose of cleanup.splice(0)) {

    dispose();

  }

}

// ==================================================
// Initialization
// ==================================================

export function initializeLifecycle() {

  if (initialized) {

    return Promise.resolve(

      getLifecycleState()

    );

  }

  if (initializationPromise) {

    return initializationPromise;

  }

  const expectedGeneration = generation;

  const task = (async () => {

    let recoveredResult = null;

    try {

      setRuntimeState(

        LIFECYCLE_STATES.STARTING,

        "initialization"

      );

      await sessionLifecycle.initialize();

      assertGeneration(expectedGeneration);

      await connectivity.initialize();

      assertGeneration(expectedGeneration);

      await withExclusiveLock(async () => {

        assertGeneration(expectedGeneration);

        await loadPersistentRecords();

        await readSessionState();

        if (activeTransition) {

          recoveredResult =

            await recoverUnderLock(

              expectedGeneration

            );

        }

        assertGeneration(expectedGeneration);

        installListeners();

        initialized = true;

        recoveryRequired = false;

        lastError = null;

        // Every application startup begins
        // at the independent entry screen.
        //
        // A saved session remains active,
        // but does not bypass visual entry.

        setRuntimeState(

          LIFECYCLE_STATES.ENTRY,

          "initialized"

        );

      });

      if (recoveredResult) {

        await publishCompleted(

          recoveredResult

        );

      } else {

        emit(EVENTS.SESSION_ENTRY_OPENED, {

          timestamp: now(),

          state:

            LIFECYCLE_STATES.ENTRY,

          reason: "startup"

        });

      }

      return getLifecycleState();

    } catch (error) {

      if (generation === expectedGeneration) {

        initialized = false;

        removeListeners();

        rememberError(error);

        recoveryRequired = true;

        setRuntimeState(

          LIFECYCLE_STATES.ERROR,

          "initialization-failed"

        );

      }

      throw error;

    }

  })();

  initializationPromise = task;

  task.then(

    () => {

      if (

        initializationPromise === task

      ) {

        initializationPromise = null;

      }

    },

    () => {

      if (

        initializationPromise === task

      ) {

        initializationPromise = null;

      }

    }

  );

  return task;

}

// ==================================================
// Read-only transition inspection
// ==================================================

export async function inspectLifecycleTransition() {

  const record =

    await readRecord(TRANSITION_KEY);

  const transition =

    normalizeTransition(

      record?.data ?? null

    );

  if (!transition) return null;

  return {

    operationId:

      transition.operationId,

    action:

      transition.action,

    status:

      transition.status,

    createdAt:

      transition.createdAt,

    revision:

      record.revision,

    cancellable:

      transition.status ===

        TRANSITION_STATES.PREPARED

  };

}

// ==================================================
// Diagnostics
// ==================================================

export function getLifecycleDiagnostics() {

  return {

    initialized,

    initializing:

      initializationPromise !== null,

    state: runtimeState,

    persistedState:

      persistentState?.state ?? null,

    stateRevision,

    transitionRevision,

    activeOperationCount,

    recoveryRequired,

    hasWorkingDay:

      Boolean(sessionSnapshot?.workingDay),

    hasSession:

      Boolean(sessionSnapshot?.session),

    hasPendingTransition:

      Boolean(activeTransition),

    completedOperationCount:

      persistentState

        ?.completedOperations.length ?? 0,

    completedOperationLimit:

      MAX_COMPLETED_OPERATIONS,

    participantCount:

      participants.size,

    participants:

      [...participants.values()].map(

        participant => ({

          id: participant.id,

          actions:

            [...participant.actions],

          requiredForLocalSave:

            participant.requiredForLocalSave

        })

      ),

    storageScope: SCOPE,

    storageProvider: "local",

    crossTabLockAvailable:

      isLifecycleLockAvailable(),

    workspaceAccessible:

      isWorkspaceAccessible(),

    lastError:

      lastError

        ? clone(lastError)

        : null,

    guarantees: {

      explicitSessionTransitions: true,

      startupEntryRequired: true,

      preserveSessionOnLock: true,

      preserveWorkingDayOnLock: true,

      preserveSessionOnConnectionLoss: true,

      preserveWorkingDayOnConnectionLoss: true,

      automaticSessionCreation: false,

      automaticWorkingDayCreation: false,

      automaticSessionCompletion: false,

      remoteSyncRequiredForExit: false,

      authenticationImplemented: false,

      visualLockOnly: true,

      durableParticipantDelivery: false,

      dailyRequired: false,

      compassRequired: false,

      recoverableSessionReplacement: true,

      recoverableWorkingDayReplacement: true,

      explicitReplacementConfirmation: true,

      deterministicReplacementOperationIds: true,

      replacementHistoryVerification: true,

      automaticOldSessionCompletion: false

    }

  };

}

// ==================================================
// Destroy
// ==================================================

export function destroyLifecycle() {

  generation += 1;

  initialized = false;

  initializationPromise = null;

  activeOperationCount = 0;

  refreshRequested = false;

  refreshPromise = null;

  removeListeners();

  runtimeState =

    LIFECYCLE_STATES.STARTING;

  persistentState = null;

  sessionSnapshot = null;

  activeTransition = null;

  stateRevision = 0;

  transitionRevision = 0;

  recoveryRequired = false;

  lastError = null;

  // Never close the working day or session.
  // Never clear the durable transition journal.
  //
  // The owners of Connectivity Manager and
  // Session Lifecycle stop those controllers
  // independently during application cleanup.

}

// ==================================================
// Public interface
// ==================================================

export const lifecycle = Object.freeze({

  states: LIFECYCLE_STATES,

  actions: LIFECYCLE_ACTIONS,

  initialize: initializeLifecycle,

  destroy: destroyLifecycle,

  createOperationId:

    createLifecycleOperationId,

  isLockAvailable:

    isLifecycleLockAvailable,

  getState: getLifecycleState,

  getDiagnostics:

    getLifecycleDiagnostics,

  isWorkspaceAccessible,

  execute: executeLifecycleAction,

  enter: enterWorkspace,

  resume: resumeWorkspace,

  lock: lockWorkspace,

  endSession: finishSession,

  endWorkingDay: finishWorkingDay,

  replaceSession: replaceWorkspaceSession,

  replaceWorkingDay: replaceWorkspaceWorkingDay,

  changeConnectionMode,

  recover: recoverLifecycle,

  cancelPreparedTransition,

  inspectTransition:

    inspectLifecycleTransition,

  registerParticipant:

    registerLifecycleParticipant

});

export default lifecycle;
