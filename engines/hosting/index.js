
/* ==================================================
   DUAL.
   Hosting Engine — Runtime
   Version 1.2.0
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

import uploadRuntime from "./upload-runtime.js";

const CREDENTIAL_KEY =
  "dual.hosting.github.credential.v1";

let initialized = false;

const cleanup = [];

/* ==================================================
   Connectivity
================================================== */

function handleConnectivityChange() {

  if (!initialized) return;

  if (

    !getConnectivityState()

      .remoteOperationsPermitted

  ) return;

  void restoreHostingConnections({

    force: true

  }).then(() => {

    if (initialized) {

      uploadRuntime.wake();

    }

  }).catch(() => {});

}

/* ==================================================
   Cross-tab authorization
================================================== */

function handleStorageChange(event) {

  if (event.storageArea !== localStorage) {

    return;

  }

  if (

    event.key === null ||

    event.key === CREDENTIAL_KEY

  ) {

    void handleExternalCredentialChange()

      .then(() => {

        if (initialized) {

          uploadRuntime.wake();

        }

      })

      .catch(() => {});

  }

}

/* ==================================================
   Browser lifecycle
================================================== */

function handlePageHide(event) {

  if (event.persisted) {

    uploadRuntime.stop();

  } else {

    destroyHosting();

  }

}

function handlePageShow(event) {

  if (!initialized || !event.persisted) return;

  uploadRuntime.start();

  handleConnectivityChange();

}

function handleVisibilityChange() {

  if (

    initialized &&

    document.visibilityState === "visible"

  ) {

    uploadRuntime.wake();

  }

}

/* ==================================================
   Initialize Hosting
================================================== */

export async function initializeHosting() {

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

    window.addEventListener(

      "pageshow",

      handlePageShow

    );

    document.addEventListener(

      "visibilitychange",

      handleVisibilityChange

    );

  }

  try {

    return await restoreHostingConnections();

  } finally {

    if (initialized) {

      uploadRuntime.start();

      uploadRuntime.wake();

    }

  }

}

/* ==================================================
   Runtime cleanup
================================================== */

export function destroyHosting() {

  if (!initialized) return;

  initialized = false;

  uploadRuntime.stop();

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
