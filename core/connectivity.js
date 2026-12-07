
// ==================================================
// DUAL. — Connectivity Manager
// Foundation 01.8 — System Lifecycle
// ==================================================

import CONFIG from "./config.js";

import { storage } from "./storage.js";

import { EVENTS, emit } from "./events.js";

// ==================================================
// Configuration
// ==================================================

const SETTINGS = CONFIG.connectivity;

const NAMESPACE = CONFIG.storage.local.namespace;

const SCHEMA_VERSION = SETTINGS.schemaVersion;

const SCOPE = SETTINGS.scope;

const STORAGE_KEY = SETTINGS.storageKey.replace(
  /^system\//,
  ""
);

const LOCK_NAME =
  `${NAMESPACE}:system:connectivity`;

const PHYSICAL_STORAGE_KEY =
  `${NAMESPACE}:${SCOPE}/${STORAGE_KEY}`;

export const CONNECTION_MODES = Object.freeze({

  AUTO: SETTINGS.modes.auto,

  OFFLINE: SETTINGS.modes.offline

});

export const NETWORK_AVAILABILITY = Object.freeze({

  UNKNOWN: "unknown",

  ONLINE: "online",

  OFFLINE: "offline"

});

export const PROVIDER_AVAILABILITY = Object.freeze({

  UNKNOWN: "unknown",

  CHECKING: "checking",

  VERIFIED: "verified",

  UNAVAILABLE: "unavailable",

  BLOCKED: "blocked"

});

const DEFAULT_PROBE_TIMEOUT = 10000;

const DEFAULT_VERIFICATION_TTL = 30000;

// ==================================================
// Runtime state
// ==================================================

let initialized = false;

let initializationPromise = null;

let generation = 0;

let networkGeneration = 0;

let currentRecord = null;

let currentRevision = 0;

let storageHealthy = false;

let networkAvailability =
  NETWORK_AVAILABILITY.UNKNOWN;

let networkChangedAt = null;

let lastError = null;

let externalRefreshPromise = null;

let externalRefreshRequested = false;

const providers = new Map();

const activeOperations = new Set();

const cleanup = [];

// ==================================================
// Errors
// ==================================================

export class ConnectivityError extends Error {

  constructor(
    message,
    code = "CONNECTIVITY_ERROR"
  ) {

    super(message);

    this.name = "ConnectivityError";

    this.code = code;

  }

}

function rememberError(error) {

  lastError = {

    code:
      typeof error?.code === "string"
        ? error.code
        : "CONNECTIVITY_ERROR",

    timestamp: new Date().toISOString()

  };

}

function fail(message, code) {

  return new ConnectivityError(
    message,
    code
  );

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

function normalizeMode(mode) {

  if (

    mode !== CONNECTION_MODES.AUTO &&

    mode !== CONNECTION_MODES.OFFLINE

  ) {

    throw fail(

      "Неизвестный режим подключения.",

      "INVALID_CONNECTION_MODE"

    );

  }

  return mode;

}

function normalizeProviderId(providerId) {

  if (

    typeof providerId !== "string" ||

    !/^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,127}$/
      .test(providerId)

  ) {

    throw fail(

      "Некорректный идентификатор хранилища.",

      "INVALID_PROVIDER_ID"

    );

  }

  return providerId;

}

function normalizePositiveInteger(
  value,
  field
) {

  if (

    !Number.isSafeInteger(value) ||

    value <= 0

  ) {

    throw fail(

      `Некорректное значение: ${field}.`,

      "INVALID_CONFIGURATION"

    );

  }

  return value;

}

function normalizeTimestamp(value) {

  if (

    typeof value !== "string" ||

    !Number.isFinite(Date.parse(value))

  ) {

    throw fail(

      "Некорректная временная отметка подключения.",

      "INVALID_TIMESTAMP"

    );

  }

  return new Date(value).toISOString();

}

function createOperationId() {

  return `connection-${crypto.randomUUID()}`;

}

function normalizeOperationId(value) {

  if (

    typeof value !== "string" ||

    !value.trim() ||

    value.length > 200

  ) {

    throw fail(

      "Некорректный идентификатор операции.",

      "INVALID_OPERATION_ID"

    );

  }

  return value.trim();

}

function assertGeneration(expected) {

  if (generation !== expected) {

    throw fail(

      "Контроллер подключения был остановлен.",

      "CONNECTIVITY_STOPPED"

    );

  }

}

// ==================================================
// Persistent record
// ==================================================

function createDefaultRecord() {

  return {

    schemaVersion: SCHEMA_VERSION,

    mode: normalizeMode(
      SETTINGS.defaultMode
    ),

    updatedAt: null,

    operationId: null

  };

}

function normalizeRecord(value) {

  if (value === null || value === undefined) {

    return createDefaultRecord();

  }

  if (!isObject(value)) {

    throw fail(

      "Некорректная запись подключения.",

      "INVALID_CONNECTIVITY_RECORD"

    );

  }

  if (value.schemaVersion !== SCHEMA_VERSION) {

    throw fail(

      "Неподдерживаемая версия настроек подключения.",

      "UNSUPPORTED_CONNECTIVITY_SCHEMA"

    );

  }

  const mode = normalizeMode(value.mode);

  const updatedAt =

    value.updatedAt === null

      ? null

      : normalizeTimestamp(value.updatedAt);

  const operationId =

    value.operationId === null

      ? null

      : normalizeOperationId(value.operationId);

  if (

    (updatedAt === null) !==
      (operationId === null)

  ) {

    throw fail(

      "Нарушена целостность записи подключения.",

      "INVALID_CONNECTIVITY_RECORD"

    );

  }

  return {

    ...clone(value),

    schemaVersion: SCHEMA_VERSION,

    mode,

    updatedAt,

    operationId

  };

}

// ==================================================
// Cross-tab coordination
// ==================================================

export function isConnectivityLockAvailable() {

  return Boolean(

    typeof navigator !== "undefined" &&

    navigator.locks &&

    typeof navigator.locks.request ===
      "function"

  );

}

async function withExclusiveLock(operation) {

  if (!isConnectivityLockAvailable()) {

    throw fail(

      "Безопасное изменение режима подключения недоступно.",

      "CONNECTIVITY_LOCK_UNAVAILABLE"

    );

  }

  return navigator.locks.request(

    LOCK_NAME,

    { mode: "exclusive" },

    operation

  );

}

async function readPersistentRecord() {

  const record = await storage.readRecord(

    STORAGE_KEY,

    {

      provider: "local",

      scope: SCOPE,

      maxSchemaVersion: SCHEMA_VERSION

    }

  );

  return {

    record: normalizeRecord(
      record?.data ?? null
    ),

    revision: record?.revision ?? 0

  };

}

async function writePersistentRecord({

  record,

  expectedRevision,

  operationId

}) {

  const saved = await storage.write(

    STORAGE_KEY,

    normalizeRecord(record),

    {

      provider: "local",

      scope: SCOPE,

      schemaVersion: SCHEMA_VERSION,

      expectedRevision,

      visibility: "private",

      source: "connectivity",

      operationId

    }

  );

  return {

    record: normalizeRecord(saved.data),

    revision: saved.revision

  };

}

// ==================================================
// Browser network state
// ==================================================

function detectNetworkAvailability() {

  if (typeof navigator === "undefined") {

    return NETWORK_AVAILABILITY.UNKNOWN;

  }

  if (navigator.onLine === true) {

    return NETWORK_AVAILABILITY.ONLINE;

  }

  if (navigator.onLine === false) {

    return NETWORK_AVAILABILITY.OFFLINE;

  }

  return NETWORK_AVAILABILITY.UNKNOWN;

}

function getSelectedMode() {

  return currentRecord?.mode ?? null;

}

function getNetworkPermission() {

  return Boolean(

    initialized &&

    storageHealthy &&

    getSelectedMode() ===
      CONNECTION_MODES.AUTO &&

    networkAvailability ===
      NETWORK_AVAILABILITY.ONLINE

  );

}

// ==================================================
// Cancel remote operations
// ==================================================

function abortActiveOperations() {

  for (const controller of activeOperations) {

    controller.abort();

  }

}

function invalidateProvider(provider) {

  provider.generation += 1;

  provider.controller?.abort();

  provider.controller = null;

  provider.promise = null;

  provider.checkedAt = null;

  provider.checkedAtMs = null;

  provider.verifiedAtMonotonic = null;

  provider.lastErrorCode = null;

  provider.status =

    getNetworkPermission()

      ? PROVIDER_AVAILABILITY.UNKNOWN

      : PROVIDER_AVAILABILITY.BLOCKED;

}

function invalidateProviders() {

  for (const provider of providers.values()) {

    invalidateProvider(provider);

  }

}

function invalidateNetworkContext() {

  networkGeneration += 1;

  abortActiveOperations();

  invalidateProviders();

}

// ==================================================
// Persistent state application
// ==================================================

function applyPersistentState(

  snapshot,

  {

    reason = "record-loaded",

    notify = true

  } = {}

) {

  const previousMode = getSelectedMode();

  const previousRevision = currentRevision;

  const previouslyHealthy = storageHealthy;

  currentRecord = clone(snapshot.record);

  currentRevision = snapshot.revision;

  storageHealthy = true;

  const modeChanged =

    previousMode !== currentRecord.mode;

  if (

    modeChanged ||

    !previouslyHealthy

  ) {

    invalidateNetworkContext();

  }

  if (

    notify &&

    (

      modeChanged ||

      previousRevision !== currentRevision ||

      !previouslyHealthy

    )

  ) {

    emit(EVENTS.CONNECTION_MODE_CHANGED, {

      previousMode,

      mode: currentRecord.mode,

      revision: currentRevision,

      timestamp: now(),

      reason,

      state: getConnectivityState()

    });

  }

}

function markStorageUnavailable(error) {

  storageHealthy = false;

  rememberError(error);

  invalidateNetworkContext();

  emit(EVENTS.CONNECTION_MODE_CHANGED, {

    mode: getSelectedMode(),

    reason: "storage-unavailable",

    timestamp: now(),

    state: getConnectivityState()

  });

}

// ==================================================
// Network refresh
// ==================================================

export function refreshNetworkAvailability({

  reason = "manual"

} = {}) {

  const previous = networkAvailability;

  const next = detectNetworkAvailability();

  if (previous !== next) {

    networkAvailability = next;

    networkChangedAt = now();

    invalidateNetworkContext();

    emit(EVENTS.NETWORK_AVAILABILITY_CHANGED, {

      previous,

      availability: next,

      mode: getSelectedMode(),

      timestamp: networkChangedAt,

      reason,

      state: getConnectivityState()

    });

  }

  return networkAvailability;

}

// ==================================================
// Public state
// ==================================================

export function getConnectionMode() {

  return getSelectedMode();

}

export function getNetworkAvailability() {

  return networkAvailability;

}

export function getConnectivityState() {

  return {

    schemaVersion: SCHEMA_VERSION,

    initialized,

    initializing:
      initializationPromise !== null,

    mode: getSelectedMode(),

    availability: networkAvailability,

    networkChangedAt,

    updatedAt:
      currentRecord?.updatedAt ?? null,

    revision: currentRevision,

    storageHealthy,

    forcedOffline:

      getSelectedMode() ===
        CONNECTION_MODES.OFFLINE,

    localOperationsAllowed: true,

    remoteOperationsPermitted:
      getNetworkPermission(),

    backgroundSyncPermitted:

      getNetworkPermission() &&

      SETTINGS.auto
        .resumePendingOperationsWhenAvailable
        === true,

    automaticRemoteRetriesPermitted:
      getNetworkPermission(),

    providerVerificationRequired: true,

    registeredProviderCount: providers.size,

    activeRemoteOperationCount:
      activeOperations.size,

    crossTabLockAvailable:
      isConnectivityLockAvailable(),

    offlineApplicationStartupVerified: false,

    durableSynchronizationImplemented: false,

    lastError: lastError
      ? clone(lastError)
      : null

  };

}

// ==================================================
// Synchronize persistent mode across tabs
// ==================================================

export async function reloadConnectivity({

  reason = "manual-reload"

} = {}) {

  if (!initialized) {

    return initializeConnectivity();

  }

  const expectedGeneration = generation;

  try {

    return await withExclusiveLock(async () => {

      assertGeneration(expectedGeneration);

      const snapshot =

        await readPersistentRecord();

      assertGeneration(expectedGeneration);

      applyPersistentState(snapshot, {

        reason

      });

      refreshNetworkAvailability({

        reason

      });

      return getConnectivityState();

    });

  } catch (error) {

    if (generation === expectedGeneration) {

      markStorageUnavailable(error);

    }

    throw error;

  }

}

function requestExternalRefresh() {

  externalRefreshRequested = true;

  if (externalRefreshPromise) {

    return externalRefreshPromise;

  }

  const expectedGeneration = generation;

  const task = (async () => {

    while (

      externalRefreshRequested &&

      initialized &&

      generation === expectedGeneration

    ) {

      externalRefreshRequested = false;

      await reloadConnectivity({

        reason: "external-storage-change"

      });

    }

  })();

  externalRefreshPromise = task;

  task.catch(error => {

    if (generation === expectedGeneration) {

      rememberError(error);

    }

  }).finally(() => {

    if (externalRefreshPromise === task) {

      externalRefreshPromise = null;

    }

    if (

      externalRefreshRequested &&

      initialized &&

      generation === expectedGeneration

    ) {

      void requestExternalRefresh();

    }

  });

  return task;

}

// ==================================================
// Browser subscriptions
// ==================================================

function addListener(

  target,

  eventName,

  listener

) {

  target.addEventListener(

    eventName,

    listener

  );

  cleanup.push(() => {

    target.removeEventListener(

      eventName,

      listener

    );

  });

}

function installListeners() {

  addListener(window, "online", () => {

    refreshNetworkAvailability({

      reason: "browser-online"

    });

  });

  addListener(window, "offline", () => {

    refreshNetworkAvailability({

      reason: "browser-offline"

    });

  });

  function handleResume(reason) {

    refreshNetworkAvailability({

      reason

    });

    // Provider availability must be checked
    // again after resuming the application.

    invalidateNetworkContext();

    void requestExternalRefresh();

  }

  addListener(window, "pageshow", () => {

    handleResume("page-show");

  });

  addListener(window, "focus", () => {

    handleResume("window-focus");

  });

  addListener(

    document,

    "visibilitychange",

    () => {

      if (!document.hidden) {

        handleResume("visibility-restored");

      }

    }

  );

  addListener(window, "storage", event => {

    if (

      event.storageArea !== localStorage ||

      (

        event.key !== null &&

        event.key !== PHYSICAL_STORAGE_KEY

      )

    ) {

      return;

    }

    // Deny remote operations immediately
    // until the new mode is verified.

    storageHealthy = false;

    invalidateNetworkContext();

    void requestExternalRefresh();

  });

}

function removeListeners() {

  for (const dispose of cleanup.splice(0)) {

    dispose();

  }

}

// ==================================================
// Initialization
// ==================================================

export function initializeConnectivity() {

  if (initialized) {

    return Promise.resolve(

      getConnectivityState()

    );

  }

  if (initializationPromise) {

    return initializationPromise;

  }

  const expectedGeneration = generation;

  const task = (async () => {

    try {

      await withExclusiveLock(async () => {

        assertGeneration(expectedGeneration);

        const snapshot =

          await readPersistentRecord();

        assertGeneration(expectedGeneration);

        applyPersistentState(snapshot, {

          reason: "initialization",

          notify: false

        });

        networkAvailability =

          detectNetworkAvailability();

        networkChangedAt = now();

        installListeners();

        initialized = true;

        lastError = null;

        invalidateProviders();

      });

      assertGeneration(expectedGeneration);

      emit(EVENTS.CONNECTION_MODE_CHANGED, {

        mode: getSelectedMode(),

        revision: currentRevision,

        timestamp: now(),

        reason: "initialized",

        state: getConnectivityState()

      });

      return getConnectivityState();

    } catch (error) {

      if (generation === expectedGeneration) {

        initialized = false;

        removeListeners();

        storageHealthy = false;

        rememberError(error);

        invalidateNetworkContext();

      }

      throw error;

    }

  })();

  initializationPromise = task;

  task.then(

    () => {

      if (initializationPromise === task) {

        initializationPromise = null;

      }

    },

    () => {

      if (initializationPromise === task) {

        initializationPromise = null;

      }

    }

  );

  return task;

}

// ==================================================
// Explicit connection mode selection
// ==================================================

export async function setConnectionMode(

  mode,

  {

    confirmed = false,

    operationId = createOperationId(),

    expectedRevision = null

  } = {}

) {

  const requestedMode = normalizeMode(mode);

  const id = normalizeOperationId(operationId);

  if (confirmed !== true) {

    throw fail(

      "Изменение режима требует подтверждения.",

      "CONFIRMATION_REQUIRED"

    );

  }

  if (

    expectedRevision !== null &&

    (

      !Number.isSafeInteger(expectedRevision) ||

      expectedRevision < 0

    )

  ) {

    throw fail(

      "Некорректная ревизия подключения.",

      "INVALID_REVISION"

    );

  }

  await initializeConnectivity();

  const expectedGeneration = generation;

  try {

    return await withExclusiveLock(async () => {

      assertGeneration(expectedGeneration);

      const snapshot =

        await readPersistentRecord();

      assertGeneration(expectedGeneration);

      const previous = snapshot.record;

      if (previous.operationId === id) {

        if (previous.mode !== requestedMode) {

          throw fail(

            "Идентификатор уже использован другой операцией.",

            "OPERATION_ID_COLLISION"

          );

        }

        applyPersistentState(snapshot, {

          reason: "operation-replayed"

        });

        return {

          changed: false,

          replayed: true,

          operationId: id,

          state: getConnectivityState()

        };

      }

      if (

        expectedRevision !== null &&

        snapshot.revision !== expectedRevision

      ) {

        throw fail(

          "Режим подключения изменился. Обновите состояние.",

          "CONNECTIVITY_REVISION_CONFLICT"

        );

      }

      if (previous.mode === requestedMode) {

        applyPersistentState(snapshot, {

          reason: "mode-unchanged"

        });

        return {

          changed: false,

          replayed: false,

          operationId: id,

          state: getConnectivityState()

        };

      }

      // Suspend remote access while saving
      // an explicit connection mode change.

      storageHealthy = false;

      invalidateNetworkContext();

      const next = {

        ...previous,

        schemaVersion: SCHEMA_VERSION,

        mode: requestedMode,

        updatedAt: now(),

        operationId: id

      };

      const saved =

        await writePersistentRecord({

          record: next,

          expectedRevision: snapshot.revision,

          operationId: id

        });

      assertGeneration(expectedGeneration);

      applyPersistentState(saved, {

        reason: "explicit-mode-change"

      });

      lastError = null;

      return {

        changed: true,

        replayed: false,

        operationId: id,

        state: getConnectivityState()

      };

    });

  } catch (error) {

    if (generation === expectedGeneration) {

      markStorageUnavailable(error);

      // Restore only confirmed persisted state.
      // Never assume that a failed write succeeded.

      try {

        await reloadConnectivity({

          reason: "mode-change-recovery"

        });

      } catch {

        // Remote operations remain blocked.

      }

    }

    throw error;

  }

}

// ==================================================
// Provider registry
// ==================================================

export function registerConnectivityProvider(

  providerId,

  {

    probe,

    timeoutMs = DEFAULT_PROBE_TIMEOUT,

    verificationTtlMs =
      DEFAULT_VERIFICATION_TTL

  } = {}

) {

  const id = normalizeProviderId(providerId);

  if (typeof probe !== "function") {

    throw fail(

      "Хранилищу необходима функция проверки доступности.",

      "INVALID_PROVIDER_PROBE"

    );

  }

  if (providers.has(id)) {

    throw fail(

      "Хранилище уже зарегистрировано.",

      "DUPLICATE_PROVIDER"

    );

  }

  const provider = {

    id,

    probe,

    timeoutMs:

      normalizePositiveInteger(

        timeoutMs,

        "timeoutMs"

      ),

    verificationTtlMs:

      normalizePositiveInteger(

        verificationTtlMs,

        "verificationTtlMs"

      ),

    generation: 0,

    status:

      getNetworkPermission()

        ? PROVIDER_AVAILABILITY.UNKNOWN

        : PROVIDER_AVAILABILITY.BLOCKED,

    checkedAt: null,

    checkedAtMs: null,

    verifiedAtMonotonic: null,

    lastErrorCode: null,

    controller: null,

    promise: null

  };

  providers.set(id, provider);

  return getProviderState(id);

}

export function unregisterConnectivityProvider(
  providerId
) {

  const id = normalizeProviderId(providerId);

  const provider = providers.get(id);

  if (!provider) return false;

  invalidateProvider(provider);

  providers.delete(id);

  // Abort running operations whose provider
  // authorization may no longer be valid.

  abortActiveOperations();

  return true;

}

function requireProvider(providerId) {

  const id = normalizeProviderId(providerId);

  const provider = providers.get(id);

  if (!provider) {

    throw fail(

      "Хранилище не зарегистрировано.",

      "PROVIDER_NOT_REGISTERED"

    );

  }

  return provider;

}

// ==================================================
// Provider verification freshness
// ==================================================

function isProviderVerificationFresh(provider) {

  if (

    provider.status !==
      PROVIDER_AVAILABILITY.VERIFIED ||

    provider.checkedAtMs === null ||

    provider.verifiedAtMonotonic === null

  ) {

    return false;

  }

  const wallAge =

    Date.now() - provider.checkedAtMs;

  const monotonicAge =

    performance.now() -
      provider.verifiedAtMonotonic;

  return Boolean(

    wallAge >= 0 &&

    monotonicAge >= 0 &&

    wallAge <= provider.verificationTtlMs &&

    monotonicAge <= provider.verificationTtlMs

  );

}

export function getProviderState(providerId) {

  const provider = requireProvider(providerId);

  const fresh =

    isProviderVerificationFresh(provider);

  const permitted = getNetworkPermission();

  const status =

    !permitted

      ? PROVIDER_AVAILABILITY.BLOCKED

      : (

        provider.status ===
          PROVIDER_AVAILABILITY.VERIFIED &&

        !fresh

      )

        ? PROVIDER_AVAILABILITY.UNKNOWN

        : provider.status;

  return {

    id: provider.id,

    status,

    checkedAt: provider.checkedAt,

    verificationFresh: fresh && permitted,

    remoteOperationsAllowed:

      permitted && fresh,

    timeoutMs: provider.timeoutMs,

    verificationTtlMs:
      provider.verificationTtlMs,

    lastErrorCode: provider.lastErrorCode

  };

}

export function getProviderStates() {

  return [...providers.keys()].map(

    getProviderState

  );

}

// ==================================================
// Remote operation permission
// ==================================================

export function canUseRemote(providerId) {

  if (!getNetworkPermission()) {

    return false;

  }

  const provider = providers.get(providerId);

  if (!provider) {

    return false;

  }

  return isProviderVerificationFresh(provider);

}

function assertNetworkPermission() {

  if (!initialized || !storageHealthy) {

    throw fail(

      "Режим подключения не подтверждён.",

      "CONNECTIVITY_STATE_UNAVAILABLE"

    );

  }

  if (

    getSelectedMode() ===
      CONNECTION_MODES.OFFLINE

  ) {

    throw fail(

      "Удалённые операции запрещены в режиме OFFLINE.",

      "FORCED_OFFLINE"

    );

  }

  if (

    networkAvailability !==
      NETWORK_AVAILABILITY.ONLINE

  ) {

    throw fail(

      "Подключение к сети недоступно.",

      "NETWORK_UNAVAILABLE"

    );

  }

}

export function assertRemoteAllowed(providerId) {

  assertNetworkPermission();

  const provider = requireProvider(providerId);

  if (!isProviderVerificationFresh(provider)) {

    throw fail(

      "Доступность хранилища не подтверждена.",

      "PROVIDER_NOT_VERIFIED"

    );

  }

  return true;

}

// ==================================================
// Abort-aware provider probe
// ==================================================

function executeProbe(provider, controller) {

  return new Promise((resolve, reject) => {

    let settled = false;

    let timeout = null;

    function settle(callback, value) {

      if (settled) return;

      settled = true;

      clearTimeout(timeout);

      controller.signal.removeEventListener(

        "abort",

        handleAbort

      );

      callback(value);

    }

    function handleAbort() {

      settle(

        reject,

        fail(

          "Проверка хранилища остановлена.",

          "PROVIDER_PROBE_ABORTED"

        )

      );

    }

    controller.signal.addEventListener(

      "abort",

      handleAbort,

      { once: true }

    );

    if (controller.signal.aborted) {

      handleAbort();

      return;

    }

    timeout = setTimeout(() => {

      settle(

        reject,

        fail(

          "Превышено время проверки хранилища.",

          "PROVIDER_PROBE_TIMEOUT"

        )

      );

      controller.abort();

    }, provider.timeoutMs);

    Promise.resolve().then(() => {

      if (controller.signal.aborted) {

        throw fail(

          "Проверка хранилища остановлена.",

          "PROVIDER_PROBE_ABORTED"

        );

      }

      return provider.probe({

        providerId: provider.id,

        signal: controller.signal

      });

    }).then(

      result => settle(resolve, result),

      error => settle(reject, error)

    );

  });

}

// ==================================================
// Verify remote provider
// ==================================================

export async function verifyProvider(

  providerId,

  { force = false } = {}

) {

  await initializeConnectivity();

  await reloadConnectivity({

    reason: "before-provider-verification"

  });

  assertNetworkPermission();

  const provider = requireProvider(providerId);

  if (provider.promise) {

    return provider.promise;

  }

  if (

    !force &&

    isProviderVerificationFresh(provider)

  ) {

    return getProviderState(provider.id);

  }

  const controller = new AbortController();

  const expectedGeneration = generation;

  const expectedNetworkGeneration =
    networkGeneration;

  const expectedProviderGeneration =
    ++provider.generation;

  provider.controller = controller;

  provider.status =
    PROVIDER_AVAILABILITY.CHECKING;

  provider.lastErrorCode = null;

  provider.checkedAt = null;

  provider.checkedAtMs = null;

  provider.verifiedAtMonotonic = null;

  function isCurrent() {

    return Boolean(

      generation === expectedGeneration &&

      networkGeneration ===
        expectedNetworkGeneration &&

      provider.generation ===
        expectedProviderGeneration &&

      providers.get(provider.id) === provider

    );

  }

  const task = (async () => {

    try {

      const result = await executeProbe(

        provider,

        controller

      );

      if (!isCurrent()) {

        throw fail(

          "Условия подключения изменились.",

          "CONNECTIVITY_CONTEXT_CHANGED"

        );

      }

      assertNetworkPermission();

      // Only an explicit positive result
      // confirms provider availability.

      const verified =

        result === true ||

        (

          isObject(result) &&

          result.available === true

        );

      provider.status =

        verified

          ? PROVIDER_AVAILABILITY.VERIFIED

          : PROVIDER_AVAILABILITY.UNAVAILABLE;

      provider.checkedAt = now();

      provider.checkedAtMs = Date.now();

      provider.verifiedAtMonotonic =

        verified

          ? performance.now()

          : null;

      return getProviderState(provider.id);

    } catch (error) {

      if (!isCurrent()) {

        throw fail(

          "Проверка потеряла актуальность.",

          "CONNECTIVITY_CONTEXT_CHANGED"

        );

      }

      provider.status =

        getNetworkPermission()

          ? PROVIDER_AVAILABILITY.UNAVAILABLE

          : PROVIDER_AVAILABILITY.BLOCKED;

      provider.checkedAt = now();

      provider.checkedAtMs = Date.now();

      provider.verifiedAtMonotonic = null;

      // Do not persist arbitrary provider errors.
      // They may contain URLs or credentials.

      provider.lastErrorCode =

        error?.code === "PROVIDER_PROBE_TIMEOUT"

          ? "PROVIDER_PROBE_TIMEOUT"

          : error?.code ===
              "PROVIDER_PROBE_ABORTED"

            ? "PROVIDER_PROBE_ABORTED"

            : "PROVIDER_PROBE_FAILED";

      return getProviderState(provider.id);

    } finally {

      if (

        provider.generation ===
          expectedProviderGeneration

      ) {

        provider.controller = null;

        provider.promise = null;

      }

    }

  })();

  provider.promise = task;

  return task;

}

// ==================================================
// Guarded remote operations
// ==================================================

export async function runRemoteOperation(

  providerId,

  operation,

  {

    verify = true

  } = {}

) {

  if (typeof operation !== "function") {

    throw fail(

      "Некорректная удалённая операция.",

      "INVALID_REMOTE_OPERATION"

    );

  }

  await initializeConnectivity();

  await reloadConnectivity({

    reason: "before-remote-operation"

  });

  assertNetworkPermission();

  if (

    verify &&

    !canUseRemote(providerId)

  ) {

    await verifyProvider(providerId);

  }

  // Recheck persisted permission immediately
  // before handing control to the provider.

  const context = await withExclusiveLock(

    async () => {

      const expectedGeneration = generation;

      const snapshot =

        await readPersistentRecord();

      assertGeneration(expectedGeneration);

      applyPersistentState(snapshot, {

        reason: "remote-operation-permission"

      });

      refreshNetworkAvailability({

        reason: "remote-operation-permission"

      });

      assertRemoteAllowed(providerId);

      const controller = new AbortController();

      activeOperations.add(controller);

      return {

        controller,

        generation,

        networkGeneration

      };

    }

  );

  try {

    if (

      context.controller.signal.aborted ||

      context.generation !== generation ||

      context.networkGeneration !==
        networkGeneration

    ) {

      throw fail(

        "Условия подключения изменились.",

        "CONNECTIVITY_CONTEXT_CHANGED"

      );

    }

    assertRemoteAllowed(providerId);

    const result = await operation({

      providerId,

      signal: context.controller.signal

    });

    if (

      context.controller.signal.aborted ||

      context.generation !== generation ||

      context.networkGeneration !==
        networkGeneration

    ) {

      // A remote write may already have reached
      // the provider. Its result is uncertain.
      // Future synchronization must reconcile it.

      throw fail(

        "Результат удалённой операции требует проверки.",

        "REMOTE_OPERATION_RESULT_UNCERTAIN"

      );

    }

    return result;

  } finally {

    activeOperations.delete(

      context.controller

    );

  }

}

// ==================================================
// Provider invalidation
// ==================================================

export function invalidateProviderVerification(
  providerId
) {

  const provider = requireProvider(providerId);

  invalidateProvider(provider);

  abortActiveOperations();

  return getProviderState(providerId);

}

export function invalidateAllProviderVerifications() {

  invalidateNetworkContext();

  return getProviderStates();

}

// ==================================================
// Diagnostics
// ==================================================

export function getConnectivityDiagnostics() {

  return {

    ...getConnectivityState(),

    storageScope: SCOPE,

    storageProvider: "local",

    storageKey: STORAGE_KEY,

    lockName: LOCK_NAME,

    providers: getProviderStates(),

    guarantees: {

      explicitModeSelection: true,

      persistedConnectionMode: true,

      providerIndependent: true,

      providerVerificationRequired: true,

      automaticExternalProbes: false,

      automaticRemoteRetries: false,

      automaticSynchronization: false,

      sessionTerminationOnNetworkLoss: false,

      workingDayTerminationOnNetworkLoss: false,

      remoteCancellationCooperative: true,

      offlineResourceCacheImplemented: false

    }

  };

}

// ==================================================
// Destroy
// ==================================================

export function destroyConnectivity() {

  generation += 1;

  initialized = false;

  initializationPromise = null;

  externalRefreshRequested = false;

  externalRefreshPromise = null;

  removeListeners();

  storageHealthy = false;

  invalidateNetworkContext();

  activeOperations.clear();

  currentRecord = null;

  currentRevision = 0;

  networkAvailability =
    NETWORK_AVAILABILITY.UNKNOWN;

  networkChangedAt = null;

  lastError = null;

  // The persisted mode is intentionally
  // preserved. No working day or session
  // is created, modified or terminated.

}

// ==================================================
// Public interface
// ==================================================

export const connectivity = Object.freeze({

  modes: CONNECTION_MODES,

  availability: NETWORK_AVAILABILITY,

  providerAvailability: PROVIDER_AVAILABILITY,

  initialize: initializeConnectivity,

  destroy: destroyConnectivity,

  reload: reloadConnectivity,

  createOperationId,

  isLockAvailable:
    isConnectivityLockAvailable,

  getMode: getConnectionMode,

  setMode: setConnectionMode,

  getNetworkAvailability,

  refreshNetwork: refreshNetworkAvailability,

  getState: getConnectivityState,

  registerProvider:
    registerConnectivityProvider,

  unregisterProvider:
    unregisterConnectivityProvider,

  getProviderState,

  getProviderStates,

  verifyProvider,

  canUseRemote,

  assertRemoteAllowed,

  runRemoteOperation,

  invalidateProvider:
    invalidateProviderVerification,

  invalidateAllProviders:
    invalidateAllProviderVerifications,

  getDiagnostics:
    getConnectivityDiagnostics

});

export default connectivity;
