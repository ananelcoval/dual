
/* ==================================================
   DUAL.
   Hosting Engine — Runtime
   Version 1.1.0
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
  destroyAuthorization
} from "./credentials.js";

const CREDENTIAL_KEY =
  "dual.hosting.github.credential.v1";

let initialized = false;

const cleanup = [];

function handleConnectivityChange() {

  if (!initialized) return;

  if (
    !getConnectivityState()
      .remoteOperationsPermitted
  ) return;

  void restoreHostingConnections({

    force: true

  }).catch(() => {});

}

function handleStorageChange(event) {

  if (
    event.storageArea !== localStorage ||
    (
      event.key !== null &&
      event.key !== CREDENTIAL_KEY
    )
  ) return;

  void handleExternalCredentialChange()
    .catch(() => {});

}

function handlePageHide(event) {

  if (!event.persisted) {

    destroyHosting();

  }

}

export function initializeHosting() {

  if (!initialized) {

    initialized = true;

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

  }

  return restoreHostingConnections();

}

export function destroyHosting() {

  if (!initialized) return;

  initialized = false;

  for (const dispose of cleanup.splice(0)) {

    if (typeof dispose === "function") {

      dispose();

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

  destroyAuthorization();

}
