
/* ==================================================
   DUAL.
   Hosting Engine — System Runtime
   Version 1.3.0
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

export const HOSTING_RUNTIME_VERSION = "1.3.0";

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

    return Promise.resolve({

      deferred: true,

      reason: "REMOTE_DEFERRED"

    });

  }

  if (connectionTask) {

    return connectionTask;

  }

  const expected = generation;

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

      }

    })

    .catch(error => {

      if (isCurrent(expected)) {

        rememberError(error, "authorization");

      }

    });

}

/* ==================================================
   Browser lifecycle
================================================== */

function handlePageHide(event) {

  if (!initialized || destroyed) return;

  if (event.persisted) {

    suspended = true;

    uploadRuntime.stop();

    return;

  }

  destroyHosting();

}

function handlePageShow(event) {

  if (

    !initialized ||

    destroyed ||

    !event.persisted

  ) return;

  suspended = false;

  uploadRuntime.start();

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

    installSubscriptions();

    // Local recovery must not depend on GitHub.

    uploadRuntime.start();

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

  destroyAuthorization();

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
