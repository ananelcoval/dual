
/* ==================================================
   DUAL.
   Hosting Engine — Credentials Controller
   Version 1.0.0
================================================== */

import {
  getConnectivityState
} from "../../core/connectivity.js";

import {
  getStorageStatuses,
  connectStorage,
  disconnectAllStorages,
  addStorage,
  updateStorage
} from "./storage-registry.js";

import {
  verifyGitHubStorage,
  getRememberedGitHubToken,
  rememberGitHubToken,
  forgetGitHubToken
} from "./github-provider.js";

let runtimeToken = "";
let generation = 0;
let automaticBlocked = false;
let queue = Promise.resolve();
let restoreTask = null;

function enqueue(operation) {

  const task = queue.then(operation, operation);

  queue = task.catch(() => {});

  return task;

}

function invalidateConnections() {

  generation++;
  restoreTask = null;

  disconnectAllStorages();

}

function isCurrent(expected) {

  return expected === generation;

}

function remotePermitted() {

  return getConnectivityState()
    .remoteOperationsPermitted === true;

}

export function getAuthorizationState() {

  return {

    authorized: Boolean(runtimeToken),

    remembered: Boolean(
      getRememberedGitHubToken()
    ),

    automaticBlocked

  };

}

async function verifyConnections(
  expected,
  token,
  { force = false } = {}
) {

  const results = [];

  if (
    !isCurrent(expected) ||
    !token ||
    !remotePermitted()
  ) {

    return {
      restored: 0,
      failed: 0,
      deferred: true,
      results
    };

  }

  const storages =
    await getStorageStatuses();

  for (const storage of storages) {

    if (!storage.enabled) continue;

    if (
      !isCurrent(expected) ||
      !remotePermitted()
    ) break;

    try {

      let state;

      if (storage.connected) {

        state =
          !force && storage.status === "verified"
            ? { status: "verified" }
            : await verifyGitHubStorage(
                storage.id
              );

      } else {

        state = await connectStorage(
          storage.id,
          token,
          {
            isCurrent: () =>
              isCurrent(expected)
          }
        );

      }

      if (!isCurrent(expected)) break;

      results.push({

        id: storage.id,

        name: storage.name,

        status: state.status

      });

    } catch (error) {

      if (!isCurrent(expected)) break;

      results.push({

        id: storage.id,

        name: storage.name,

        status: "error",

        code: error?.code || "CONNECTION_FAILED"

      });

    }

  }

  return {

    restored: results.filter(
      item => item.status === "verified"
    ).length,

    failed: results.filter(
      item => item.status !== "verified"
    ).length,

    total: storages.filter(
      storage => storage.enabled
    ).length,

    deferred: !remotePermitted(),

    cancelled: !isCurrent(expected),

    results

  };

}

/* ==================================================
   Explicit authorization
================================================== */

export function connectHosting(
  token,
  { remember = false } = {}
) {

  const secret =
    String(token || "").trim() ||
    runtimeToken ||
    getRememberedGitHubToken();

  if (!secret) {

    throw new Error("Введите токен GitHub.");

  }

  if (!remotePermitted()) {

    throw new Error(
      "Для подключения необходим режим AUTO и сеть."
    );

  }

  if (!forgetGitHubToken()) {

    throw new Error(
      "Не удалось очистить прежнюю авторизацию."
    );

  }

  invalidateConnections();

  runtimeToken = secret;
  automaticBlocked = false;

  const expected = generation;

  return enqueue(async () => {

    const result = await verifyConnections(
      expected,
      secret,
      { force: true }
    );

    let remembered = false;

    if (
      isCurrent(expected) &&
      remember &&
      result.total > 0 &&
      result.restored === result.total
    ) {

      remembered = rememberGitHubToken(secret);

    }

    return {
      ...result,
      remembered
    };

  });

}

/* ==================================================
   Automatic restoration
================================================== */

export function restoreHostingConnections({
  force = false
} = {}) {

  if (automaticBlocked) {

    return Promise.resolve({
      restored: 0,
      failed: 0,
      results: []
    });

  }

  if (!runtimeToken) {

    runtimeToken =
      getRememberedGitHubToken();

  }

  if (!runtimeToken) {

    return Promise.resolve({
      restored: 0,
      failed: 0,
      reason: "NO_CREDENTIAL",
      results: []
    });

  }

  if (restoreTask && !force) {

    return restoreTask;

  }

  const expected = generation;
  const token = runtimeToken;

  const task = enqueue(() =>
    verifyConnections(
      expected,
      token,
      { force }
    )
  );

  restoreTask = task;

  task.then(
    () => {
      if (restoreTask === task) {
        restoreTask = null;
      }
    },
    () => {
      if (restoreTask === task) {
        restoreTask = null;
      }
    }
  );

  return task;

}

/* ==================================================
   Disconnect and persistence
================================================== */

export function disconnectHosting() {

  automaticBlocked = true;
  runtimeToken = "";

  invalidateConnections();

  return forgetGitHubToken();

}

export function forgetRememberedAuthorization() {

  return forgetGitHubToken();

}

export function handleExternalCredentialChange() {

  invalidateConnections();

  runtimeToken =
    getRememberedGitHubToken();

  automaticBlocked = !runtimeToken;

  return restoreHostingConnections();

}

/* ==================================================
   Storage configuration
================================================== */

export function addHostingStorage(input) {

  return enqueue(async () => {

    const storage = await addStorage(input);

    if (runtimeToken && !automaticBlocked) {

      await verifyConnections(
        generation,
        runtimeToken
      );

    }

    return storage;

  });

}

export function updateHostingStorage(id, changes) {

  return enqueue(async () => {

    const storage = await updateStorage(
      id,
      changes
    );

    if (runtimeToken && !automaticBlocked) {

      await verifyConnections(
        generation,
        runtimeToken
      );

    }

    return storage;

  });

}

/* ==================================================
   Runtime cleanup
================================================== */

export function destroyAuthorization() {

  automaticBlocked = true;
  runtimeToken = "";

  invalidateConnections();

  // Saved credentials are intentionally preserved.
  // Runtime shutdown is not an explicit logout.

}
