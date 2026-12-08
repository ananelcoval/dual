
/* ==================================================
   DUAL.
   Hosting Engine — Initialization
   Version 1.0.0
================================================== */

import {
  getStorageStatuses,
  connectStorage,
  disconnectStorage
} from "./storage-registry.js";

import {
  getRememberedGitHubToken
} from "./github-provider.js";

let initialization = null;

async function restoreConnections() {

  const token = getRememberedGitHubToken();

  if (!token) {

    return {
      restored: 0,
      failed: 0,
      reason: "NO_REMEMBERED_TOKEN"
    };

  }

  const storages = await getStorageStatuses();

  let restored = 0;
  let failed = 0;

  for (const storage of storages) {

    if (!storage.enabled) continue;

    if (storage.connected) continue;

    try {

      const result = await connectStorage(
        storage.id,
        token
      );

      if (result.status !== "verified") {

        disconnectStorage(storage.id);

        failed++;

        continue;

      }

      restored++;

    } catch {

      disconnectStorage(storage.id);

      failed++;

    }

  }

  return {
    restored,
    failed
  };

}

export function initializeHosting() {

  if (initialization) {

    return initialization;

  }

  initialization = restoreConnections()
    .finally(() => {

      initialization = null;

    });

  return initialization;

}
