
/* ==================================================
   DUAL.
   Hosting — System Event Bridge
   Version: 1.0.0
================================================== */

import {

  EVENTS,

  emit,

  on

} from "../../core/events.js";

import {

  subscribeChanges

} from "../../core/storage.js";

/* ==================================================
   Configuration
================================================== */

export const HOSTING_EVENTS_VERSION = "1.0.0";

const DEFAULT_PROVIDER = "hosting-metadata";

const MEDIA_ID_PATTERN =
  /^media-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const RECORD_PATTERN =
  /^hosting\/(media|upload-queue|publication-intents)\/([^/]+)$/;

const MEDIA_STATUSES = new Set([

  "local",

  "queued",

  "uploading",

  "verifying",

  "uncertain",

  "published",

  "failed"

]);

const QUEUE_PHASES = new Set([

  "awaiting-file",

  "staged",

  "prepared"

]);

const PUBLICATION_STATUSES = new Set([

  "active",

  "paused",

  "completed",

  "blocked"

]);

const VISIBILITIES = new Set([

  "private",

  "public"

]);

const BINARY_OPERATIONS = new Set([

  "original-saved",

  "processed-saved",

  "processed-removed",

  "removed"

]);

const HOSTING_STATE_REASONS = new Set([

  "initialized",

  "connections-restored",

  "connection-failed",

  "connection-deferred",

  "suspended",

  "resumed",

  "destroyed",

  "authorization-changed",

  "network-changed",

  "storage-changed"

]);

/* ==================================================
   Safe event fields
================================================== */

function nowISO() {

  return new Date().toISOString();

}

function isMediaId(value) {

  return (

    typeof value === "string" &&

    MEDIA_ID_PATTERN.test(value)

  );

}

function safeRevision(value) {

  return (

    Number.isSafeInteger(value) &&

    value >= 0

  ) ? value : null;

}

function safeValue(value, allowed) {

  return allowed.has(value)

    ? value

    : null;

}

function safeStorageId(value) {

  return (

    typeof value === "string" &&

    /^[a-z][a-z0-9-]{0,63}$/.test(value)

  ) ? value : null;

}

function safeOperationId(value) {

  return (

    typeof value === "string" &&

    /^[a-zA-Z0-9:_-]{1,160}$/.test(value)

  ) ? value : null;

}

function getPublicIdentity(record) {

  if (

    !record ||

    record.visibility !== "public" ||

    record.status !== "published" ||

    !record.destination?.verifiedAt

  ) {

    return null;

  }

  const destination = record.destination;

  if (

    !destination.storageId ||

    !destination.path ||

    !destination.sha

  ) {

    return null;

  }

  // Used only for comparison.
  // Never included in event payloads.

  return JSON.stringify([

    destination.storageId,

    destination.path,

    destination.sha

  ]);

}

/* ==================================================
   Event bridge factory
================================================== */

export function createHostingEventBridge({

  provider = DEFAULT_PROVIDER,

  subscribe = subscribeChanges,

  publish = emit,

  listen = on,

  binarySourceConnected = false,

  lifecycleSourceConnected = false

} = {}) {

  let initialized = false;

  let generation = 0;

  let sequence = 0;

  const disposers = [];

  const statistics = {

    receivedStorageChanges: 0,

    acceptedStorageChanges: 0,

    ignoredStorageChanges: 0,

    mediaChanges: 0,

    queueChanges: 0,

    publicationChanges: 0,

    binaryChanges: 0,

    storageChanges: 0,

    stateChanges: 0,

    emittedEvents: 0,

    deliveryFailures: 0

  };

  let lastError = null;

  /* ==============================================
     Event dispatch
  ============================================== */

  function dispatch(eventName, fields = {}) {

    if (!initialized) return false;

    const detail = Object.freeze({

      schemaVersion: 1,

      source: "hosting",

      sequence: ++sequence,

      timestamp: nowISO(),

      ...fields

    });

    try {

      publish(eventName, detail);

      statistics.emittedEvents++;

      return true;

    } catch {

      statistics.deliveryFailures++;

      lastError = {

        code: "HOSTING_EVENT_DELIVERY_FAILED",

        timestamp: nowISO()

      };

      return false;

    }

  }

  /* ==============================================
     Media metadata
  ============================================== */

  function handleMediaChange(

    change,

    id,

    common

  ) {

    const before = change.previous?.data || null;

    const after = change.record?.data || null;

    const previousStatus = safeValue(

      before?.status,

      MEDIA_STATUSES

    );

    const status = safeValue(

      after?.status,

      MEDIA_STATUSES

    );

    const visibility = safeValue(

      after?.visibility || before?.visibility,

      VISIBILITIES

    );

    const detail = {

      ...common,

      mediaId: id,

      reference: `media:${id}`,

      previousStatus,

      status,

      visibility,

      storageId: safeStorageId(

        after?.destination?.storageId ||

        before?.destination?.storageId

      )

    };

    statistics.mediaChanges++;

    dispatch(

      EVENTS.MEDIA_CHANGED,

      detail

    );

    const previousHash =

      before?.processed?.sha256 || null;

    const nextHash =

      after?.processed?.sha256 || null;

    if (

      nextHash &&

      nextHash !== previousHash

    ) {

      dispatch(

        EVENTS.MEDIA_OPTIMIZED,

        detail

      );

    }

    if (

      status === "uploading" &&

      previousStatus !== "uploading"

    ) {

      dispatch(

        EVENTS.MEDIA_UPLOAD_STARTED,

        detail

      );

    }

    if (

      status === "published" &&

      previousStatus !== "published" &&

      after?.destination?.verifiedAt

    ) {

      dispatch(

        EVENTS.MEDIA_UPLOAD_COMPLETED,

        detail

      );

    }

    if (

      status === "failed" &&

      previousStatus !== "failed"

    ) {

      dispatch(

        EVENTS.MEDIA_UPLOAD_FAILED,

        detail

      );

    }

    const previousPublicIdentity =

      getPublicIdentity(before);

    const nextPublicIdentity =

      getPublicIdentity(after);

    if (

      previousPublicIdentity !==

      nextPublicIdentity

    ) {

      dispatch(

        EVENTS.PUBLIC_URL_CHANGED,

        {

          ...detail,

          available:

            nextPublicIdentity !== null

        }

      );

    }

  }

  /* ==============================================
     Upload queue
  ============================================== */

  function handleQueueChange(

    change,

    id,

    common

  ) {

    const before = change.previous?.data || null;

    const after = change.record?.data || null;

    statistics.queueChanges++;

    dispatch(

      EVENTS.UPLOAD_QUEUE_CHANGED,

      {

        ...common,

        mediaId: id,

        previousPhase: safeValue(

          before?.phase,

          QUEUE_PHASES

        ),

        phase: safeValue(

          after?.phase,

          QUEUE_PHASES

        ),

        visibility: safeValue(

          after?.visibility || before?.visibility,

          VISIBILITIES

        )

      }

    );

  }

  /* ==============================================
     Publication permissions
  ============================================== */

  function handlePublicationChange(

    change,

    id,

    common

  ) {

    const before = change.previous?.data || null;

    const after = change.record?.data || null;

    statistics.publicationChanges++;

    dispatch(

      EVENTS.HOSTING_PUBLICATION_CHANGED,

      {

        ...common,

        mediaId: id,

        previousStatus: safeValue(

          before?.status,

          PUBLICATION_STATUSES

        ),

        status: safeValue(

          after?.status,

          PUBLICATION_STATUSES

        ),

        visibility: safeValue(

          after?.visibility || before?.visibility,

          VISIBILITIES

        )

      }

    );

  }

  /* ==============================================
     Storage Gateway subscription
  ============================================== */

  function handleStorageChange(change) {

    if (!initialized) return;

    statistics.receivedStorageChanges++;

    if (

      !change ||

      change.provider !== provider ||

      change.scope !== "system" ||

      typeof change.key !== "string"

    ) {

      statistics.ignoredStorageChanges++;

      return;

    }

    const match = RECORD_PATTERN.exec(

      change.key

    );

    if (

      !match ||

      !isMediaId(match[2]) ||

      !["write", "remove"].includes(change.action)

    ) {

      statistics.ignoredStorageChanges++;

      return;

    }

    const [, kind, id] = match;

    if (

      change.action === "write" &&

      !change.record

    ) {

      statistics.ignoredStorageChanges++;

      return;

    }

    if (

      change.action === "remove" &&

      !change.previous

    ) {

      statistics.ignoredStorageChanges++;

      return;

    }

    const operation =

      change.action === "remove"

        ? "remove"

        : change.previous

          ? "update"

          : "create";

    const common = {

      operation,

      operationId: safeOperationId(

        change.operationId

      ),

      previousRevision: safeRevision(

        change.previous?.revision

      ),

      revision: safeRevision(

        change.record?.revision

      )

    };

    statistics.acceptedStorageChanges++;

    switch (kind) {

      case "media":

        handleMediaChange(

          change,

          id,

          common

        );

        break;

      case "upload-queue":

        handleQueueChange(

          change,

          id,

          common

        );

        break;

      case "publication-intents":

        handlePublicationChange(

          change,

          id,

          common

        );

        break;

    }

  }

  /* ==============================================
     Binary storage notifications
  ============================================== */

  function notifyBinaryChanged({

    mediaId,

    operation,

    revision = null,

    originalAvailable = null,

    processedAvailable = null

  } = {}) {

    if (

      !initialized ||

      !isMediaId(mediaId) ||

      !BINARY_OPERATIONS.has(operation)

    ) {

      return false;

    }

    statistics.binaryChanges++;

    return dispatch(

      EVENTS.HOSTING_BINARY_CHANGED,

      {

        mediaId,

        reference: `media:${mediaId}`,

        operation,

        revision: safeRevision(revision),

        originalAvailable:

          typeof originalAvailable === "boolean"

            ? originalAvailable

            : null,

        processedAvailable:

          typeof processedAvailable === "boolean"

            ? processedAvailable

            : null

      }

    );

  }

  /* ==============================================
     Hosting state
  ============================================== */

  function notifyStateChanged(

    reason,

    state = {}

  ) {

    if (

      !initialized ||

      !HOSTING_STATE_REASONS.has(reason)

    ) {

      return false;

    }

    statistics.stateChanges++;

    return dispatch(

      EVENTS.HOSTING_CHANGED,

      {

        reason,

        initialized:

          state.initialized === true,

        suspended:

          state.suspended === true,

        remoteOperationsPermitted:

          state.remoteOperationsPermitted === true,

        authorized:

          state.authorization?.authorized === true,

        runtimeStarted:

          state.runtime?.started === true

      }

    );

  }

  /* ==============================================
     Existing system notifications
  ============================================== */

  function handleConnectionChange() {

    if (!initialized) return;

    statistics.stateChanges++;

    dispatch(

      EVENTS.HOSTING_CHANGED,

      {

        reason: "network-changed"

      }

    );

  }

  function handleAuthorizationChange() {

    if (!initialized) return;

    statistics.stateChanges++;

    dispatch(

      EVENTS.HOSTING_CHANGED,

      {

        reason: "authorization-changed"

      }

    );

  }

  function handleStorageRegistryChange() {

    if (!initialized) return;

    statistics.storageChanges++;

    dispatch(

      EVENTS.HOSTING_CHANGED,

      {

        reason: "storage-changed"

      }

    );

  }

  /* ==============================================
     Initialization
  ============================================== */

  function initialize() {

    if (initialized) {

      return getDiagnostics();

    }

    initialized = true;

    generation++;

    try {

      disposers.push(

        subscribe(handleStorageChange)

      );

      for (const eventName of [

        EVENTS.CONNECTION_MODE_CHANGED,

        EVENTS.NETWORK_AVAILABILITY_CHANGED

      ]) {

        disposers.push(

          listen(

            eventName,

            handleConnectionChange

          )

        );

      }

      disposers.push(

        listen(

          EVENTS.AUTH_CHANGED,

          handleAuthorizationChange

        )

      );

      for (const eventName of [

        EVENTS.STORAGE_REGISTRY_CHANGED,

        EVENTS.STORAGE_STATUS_CHANGED,

        EVENTS.STORAGE_CAPACITY_CHANGED

      ]) {

        disposers.push(

          listen(

            eventName,

            handleStorageRegistryChange

          )

        );

      }

      return getDiagnostics();

    } catch (error) {

      destroy();

      throw error;

    }

  }

  /* ==============================================
     Cleanup
  ============================================== */

  function destroy() {

    initialized = false;

    generation++;

    while (disposers.length) {

      const dispose = disposers.pop();

      try {

        if (typeof dispose === "function") {

          dispose();

        }

      } catch {

        lastError = {

          code: "HOSTING_EVENT_CLEANUP_FAILED",

          timestamp: nowISO()

        };

      }

    }

  }

  /* ==============================================
     Diagnostics
  ============================================== */

  function getDiagnostics() {

    return {

      version: HOSTING_EVENTS_VERSION,

      initialized,

      provider,

      generation,

      sequence,

      subscriptionCount: disposers.length,

      statistics: {

        ...statistics

      },

      lastError:

        lastError ? { ...lastError } : null,

      capabilities: {

        systemEventBus: true,

        confirmedMetadataChanges: true,

        binaryChangeNotifications: true,

        publicationPermissionNotifications: true,

        sensitivePayloadFiltering: true,

        persistentEventHistory: false,

        crossTabDelivery: false,

        remoteSynchronization: false,

        binarySourceConnected:
          initialized && binarySourceConnected,

        lifecycleSourceConnected:
          initialized && lifecycleSourceConnected

      }

    };

  }

  return Object.freeze({

    initialize,

    destroy,

    notifyBinaryChanged,

    notifyStateChanged,

    getDiagnostics

  });

}

/* ==================================================
   Production singleton
================================================== */

export const hostingEvents =
  createHostingEventBridge({
    binarySourceConnected: true,
    lifecycleSourceConnected: true
  });

export default hostingEvents;
