
/* ==================================================
   DUAL.
   Hosting Engine — System Runtime
   Version 1.4.0
================================================== */

import {
  EVENTS,
  on
} from "../../core/events.js";

import {
  getConnectivityState
} from "../../core/connectivity.js";

import {
  restoreHostingConnections,
  handleExternalCredentialChange,
  getAuthorizationState,
  destroyAuthorization
} from "./credentials.js";

import uploadRuntime from "./upload-runtime.js";

import hostingEvents from "./events.js";

export const HOSTING_RUNTIME_VERSION = "1.4.0";

const CREDENTIAL_KEY =
  "dual.hosting.github.credential.v1";

let initialized = false;

let destroyed = false;

let suspended = false;

let generation = 0;

let connectionTask = null;

let lastConnectionResult = null;

let lastError = null;

let initializedAt = null;

const cleanup = [];

/* ==================================================
   Internal state
================================================== */

function isCurrent(expected) {

  return initialized &&
    !destroyed &&
    generation === expected;

}

function remotePermitted() {

  return getConnectivityState()
    .remoteOperationsPermitted === true;

}

function rememberError(error, source) {

  lastError = {

    source,

    code:
      typeof error?.code === "string" &&
      /^[A-Z0-9_]{1,100}$/.test(error.code)

        ? error.code

        : "HOSTING_RUNTIME_FAILED",

    timestamp: new Date().toISOString()

  };

}

/* ==================================================
   System event integration
================================================== */

function notifyState(reason) {

  try {

    hostingEvents.notifyStateChanged(

      reason,

      getHostingState()

    );

  } catch {

    // System notifications must never interrupt

    // local recovery or connection restoration.

    console.warn(

      "[DUAL Hosting] State notification failed."

    );

  }

}

function getConnectionReason(result) {

  if (

    !result ||

    result.cancelled === true

  ) {

    return "connection-deferred";

  }

  if (

    Number.isFinite(result.failed) &&

    result.failed > 0

  ) {

    return "connection-failed";

  }

  if (result.deferred === true) {

    return "connection-deferred";

  }

  if (

    Number.isFinite(result.restored) &&

    result.restored > 0

  ) {

    return "connections-restored";

  }

  return "connection-deferred";

}

/* ==================================================
   Connection restoration
================================================== */

export function refreshHostingConnections({
  force = false
} = {}) {

  if (!initialized || destroyed || suspended) {

    return Promise.resolve({

      deferred: true,

      reason: "HOSTING_INACTIVE"

    });

  }

  if (!remotePermitted()) {

    notifyState("connection-deferred");

    return Promise.resolve({

      deferred: true,

      reason: "REMOTE_DEFERRED"

    });

  }

  if (connectionTask) {

    return connectionTask;

  }

  const expected = generation;

  let outcome = null;

  const task = Promise.resolve()

    .then(() => {

      if (!isCurrent(expected) || suspended) {

        return {

          deferred: true,

          reason: "HOSTING_INACTIVE"

        };

      }

      return restoreHostingConnections({

        force

      });

    })

    .then(result => {

      outcome = getConnectionReason(result);

      if (isCurrent(expected)) {

        lastConnectionResult = structuredClone(result);

        lastError = null;

        if (!suspended) {

          uploadRuntime.wake();

        }

      }

      return result;

    })

    .catch(error => {

      outcome = "connection-failed";

      if (isCurrent(expected)) {

        rememberError(error, "connection");

      }

      return {

        restored: 0,

        failed: 1,

        deferred: true,

        code: "HOSTING_CONNECTION_FAILED"

      };

    })

    .finally(() => {

      if (connectionTask === task) {

        connectionTask = null;

      }

      if (

        isCurrent(expected) &&

        !suspended &&

        outcome

      ) {

        notifyState(outcome);

      }

    });

  connectionTask = task;

  return task;

}

/* ==================================================
   Connectivity events
================================================== */

function handleConnectivityChange() {

  if (

    !initialized ||

    destroyed ||

    suspended

  ) return;

  if (!remotePermitted()) {

    return;

  }

  void refreshHostingConnections({

    force: true

  });

}

/* ==================================================
   Cross-tab authorization
================================================== */

function handleStorageChange(event) {

  if (

    !initialized ||

    destroyed ||

    event.storageArea !== localStorage

  ) return;

  if (

    event.key !== null &&

    event.key !== CREDENTIAL_KEY

  ) return;

  const expected = generation;

  void Promise.resolve()

    .then(() => {

      if (!isCurrent(expected)) return null;

      return handleExternalCredentialChange();

    })

    .then(result => {

      if (!isCurrent(expected) || !result) return;

      lastConnectionResult = structuredClone(result);

      lastError = null;

      if (!suspended) {

        uploadRuntime.wake();

        notifyState(

          getConnectionReason(result)

        );

      }

    })

    .catch(error => {

      if (isCurrent(expected)) {

        rememberError(error, "authorization");

        if (!suspended) {

          notifyState("connection-failed");

        }

      }

    });

}

/* ==================================================
   Browser lifecycle
================================================== */

function handlePageHide(event) {

  if (!initialized || destroyed) return;

  if (event.persisted) {

    if (suspended) return;

    suspended = true;

    uploadRuntime.stop();

    notifyState("suspended");

    return;

  }

  destroyHosting();

}

function handlePageShow(event) {

  if (

    !initialized ||

    destroyed ||

    !event.persisted ||

    !suspended

  ) return;

  suspended = false;

  uploadRuntime.start();

  notifyState("resumed");

  handleConnectivityChange();

}

function handleVisibilityChange() {

  if (

    initialized &&

    !destroyed &&

    !suspended &&

    document.visibilityState === "visible"

  ) {

    uploadRuntime.wake();

  }

}

/* ==================================================
   System subscriptions
================================================== */

function installSubscriptions() {

  cleanup.push(

    on(

      EVENTS.CONNECTION_MODE_CHANGED,

      handleConnectivityChange

    ),

    on(

      EVENTS.NETWORK_AVAILABILITY_CHANGED,

      handleConnectivityChange

    )

  );

  window.addEventListener(

    "storage",

    handleStorageChange

  );

  window.addEventListener(

    "pagehide",

    handlePageHide

  );

  window.addEventListener(

    "pageshow",

    handlePageShow

  );

  document.addEventListener(

    "visibilitychange",

    handleVisibilityChange

  );

}

/* ==================================================
   Initialize Hosting
================================================== */

export function initializeHosting({

  waitForConnection = true

} = {}) {

  if (destroyed) {

    return Promise.reject(

      Object.assign(

        new Error("Фотохостинг остановлен."),

        { code: "HOSTING_DESTROYED" }

      )

    );

  }

  if (initialized) {

    return waitForConnection && connectionTask

      ? connectionTask

      : Promise.resolve(getHostingState());

  }

  generation++;

  initialized = true;

  initializedAt = new Date().toISOString();

  try {

    // Subscribe before starting recovery.

    hostingEvents.initialize();

    installSubscriptions();

    // Local recovery must not depend on GitHub.

    uploadRuntime.start();

    notifyState("initialized");

    const task = refreshHostingConnections();

    return waitForConnection

      ? task

      : Promise.resolve(getHostingState());

  } catch (error) {

    rememberError(error, "initialization");

    destroyHosting();

    return Promise.reject(error);

  }

}

/* ==================================================
   Safe system diagnostics
================================================== */

export function getHostingState() {

  const runtime = uploadRuntime.getRuntimeState();

  let authorization = null;

  try {

    authorization = getAuthorizationState();

  } catch {

    // Credential storage can be unavailable.

  }

  return {

    version: HOSTING_RUNTIME_VERSION,

    initialized,

    destroyed,

    suspended,

    initializedAt,

    reconnecting: Boolean(connectionTask),

    remoteOperationsPermitted: remotePermitted(),

    authorization,

    runtime,

    eventBridge:

      hostingEvents.getDiagnostics(),

    lastConnectionResult:

      lastConnectionResult

        ? structuredClone(lastConnectionResult)

        : null,

    lastError:

      lastError

        ? { ...lastError }

        : null

  };

}

/* ==================================================
   Runtime cleanup
================================================== */

export function destroyHosting() {

  if (destroyed) return;

  destroyed = true;

  initialized = false;

  suspended = false;

  generation++;

  connectionTask = null;

  lastConnectionResult = null;

  uploadRuntime.stop();

  for (const dispose of cleanup.splice(0)) {

    if (typeof dispose === "function") {

      try {

        dispose();

      } catch (error) {

        rememberError(error, "cleanup");

      }

    }

  }

  window.removeEventListener(

    "storage",

    handleStorageChange

  );

  window.removeEventListener(

    "pagehide",

    handlePageHide

  );

  window.removeEventListener(

    "pageshow",

    handlePageShow

  );

  document.removeEventListener(

    "visibilitychange",

    handleVisibilityChange

  );

  try {

    destroyAuthorization();

  } catch (error) {

    rememberError(error, "authorization-cleanup");

  } finally {

    // Publish the terminal state before removing

    // the event bridge subscriptions.

    notifyState("destroyed");

    hostingEvents.destroy();

  }

}

/* ==================================================
   Public interface
================================================== */

export default Object.freeze({

  version: HOSTING_RUNTIME_VERSION,

  initialize: initializeHosting,

  refreshConnections: refreshHostingConnections,

  getState: getHostingState,

  destroy: destroyHosting

});
