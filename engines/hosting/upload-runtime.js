
/* ==================================================
   DUAL.
   Hosting Engine — Upload Runtime & Recovery
   Version 1.2.0
================================================== */

import {
  readRecord,
  write,
  list
} from "../../core/storage.js";

import {
  getConnectivityState
} from "../../core/connectivity.js";

import uploadQueue, {
  UPLOAD_PHASE,
  withUploadLock
} from "./upload-queue.js";

import mediaRegistry from "./media-registry.js";

import {
  createUploadEngine
} from "./upload-engine.js";

import {
  recoverImports
} from "./import-engine.js";

import {
  HOSTING_METADATA_PROVIDER
} from "./metadata-storage.js";

import {
  registerMetadataGateway
} from "./metadata-migration.js";

export const UPLOAD_RUNTIME_VERSION = "1.2.0";

const PREFIX = "hosting/publication-intents";

const SCOPE = "system";

const SCHEMA_VERSION = 1;

const CHECK_INTERVAL = 15000;

const MAX_RETRY_DELAY = 300000;

const RETRYABLE_CODES = new Set([

  "REMOTE_DEFERRED",

  "NO_UPLOAD_STORAGE",

  "NETWORK_ERROR",

  "NETWORK_UNAVAILABLE",

  "FORCED_OFFLINE",

  "STORAGE_NOT_CONNECTED",

  "STORAGE_CONNECTION_CHANGED",

  "CONNECTIVITY_CONTEXT_CHANGED",

  "CONNECTIVITY_STATE_UNAVAILABLE",

  "PROVIDER_NOT_VERIFIED",

  "PROVIDER_PROBE_ABORTED",

  "PROVIDER_PROBE_TIMEOUT",

  "REQUEST_ABORTED",

  "WRITE_RESULT_UNCERTAIN",

  "REMOTE_OPERATION_RESULT_UNCERTAIN",

  "PUBLIC_IMAGE_UNAVAILABLE",

  "RATE_LIMIT",

  "GITHUB_ERROR",

  "PUBLIC_VERIFICATION_FAILED",

  "UPLOAD_ABORTED"

]);

/* ==================================================
   Validation
================================================== */

function fail(message, code) {

  const error = new Error(message);

  error.code = code;

  throw error;

}

function errorCode(error) {

  return typeof error?.code === "string" &&
    /^[A-Z0-9_]{1,100}$/.test(error.code)

    ? error.code

    : "RUNTIME_FAILED";

}

function validateId(id) {

  if (

    typeof id !== "string" ||

    !/^media-[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(id)

  ) {

    fail(
      "Некорректный ID изображения.",
      "INVALID_UPLOAD_ID"
    );

  }

  return id;

}
const ERROR_HISTORY_LIMIT = 20;

function normalizeErrorHistory(value) {

  if (!Array.isArray(value)) return [];

  return value.filter(item =>

    item &&
    typeof item.code === "string" &&
    /^[A-Z0-9_]{1,100}$/.test(item.code) &&
    ["deferred", "blocked"].includes(item.action) &&
    Number.isFinite(Date.parse(item.timestamp))

  ).slice(-ERROR_HISTORY_LIMIT).map(item => ({

    code: item.code,
    action: item.action,
    timestamp: item.timestamp

  }));

}

function appendError(intent, code, action, timestamp) {

  return normalizeErrorHistory([

    ...(intent.errorHistory || []),

    {
      code,
      action,
      timestamp: new Date(timestamp).toISOString()
    }

  ]);

}
function normalizeIntent(value) {

  if (

    value?.schemaVersion !== SCHEMA_VERSION ||

    !["active", "paused", "blocked", "completed"]

      .includes(value.status) ||

    !["public", "private"].includes(value.visibility) ||

    typeof value.retryFailed !== "boolean" ||

    typeof value.sha256 !== "string" ||

    !/^[a-f0-9]{64}$/i.test(value.sha256) ||

    !Number.isSafeInteger(value.failures) ||

    value.failures < 0 ||

    !Number.isSafeInteger(value.nextAttemptAt) ||

    value.nextAttemptAt < 0 ||

    !Number.isFinite(Date.parse(value.confirmedAt)) ||

    !Number.isFinite(Date.parse(value.updatedAt))

  ) {

    fail(
      "Некорректное разрешение публикации.",
      "INVALID_PUBLICATION_INTENT"
    );

  }

  return {

    schemaVersion: SCHEMA_VERSION,

    id: validateId(value.id),

    visibility: value.visibility,

    sha256: value.sha256.toLowerCase(),

    status: value.status,

    retryFailed: value.retryFailed,

    failures: value.failures,

    nextAttemptAt: value.nextAttemptAt,

    lastError: value.lastError ?? null,

    errorHistory: normalizeErrorHistory(
      value.errorHistory
    ),

    confirmedAt: value.confirmedAt,

    updatedAt: value.updatedAt

  };

}

function key(id) {

  return `${PREFIX}/${validateId(id)}`;

}

/* ==================================================
   Persistent publication permissions
================================================== */

export function createPublicationStore({

  provider = "local",

  index = null

} = {}) {

  async function get(id) {

    const record = await readRecord(

      key(id),

      {

        scope: SCOPE,

        provider,

        maxSchemaVersion: SCHEMA_VERSION

      }

    );

    if (!record) return null;

    const intent = normalizeIntent(record.data);

    if (intent.id !== id) {

      fail(
        "Идентификатор разрешения не совпадает.",
        "PUBLICATION_ID_MISMATCH"
      );

    }

    return {

      intent,

      revision: record.revision

    };

  }

  async function save(intent, expectedRevision) {

    const normalized = normalizeIntent(intent);

    const record = await write(

      key(normalized.id),

      normalized,

      {

        scope: SCOPE,

        provider,

        visibility: "private",

        schemaVersion: SCHEMA_VERSION,

        expectedRevision,

        source: "hosting"

      }

    );

    return {

      intent: normalizeIntent(record.data),

      revision: record.revision

    };

  }

  async function all() {

    const keys = await list({

      scope: SCOPE,

      provider,

      prefix: PREFIX

    });

    const records = [];

    for (const value of keys) {

      if (!value.startsWith(`${PREFIX}/`)) {

        continue;

      }

      const id = value.slice(PREFIX.length + 1);

      const record = await get(id);

      if (record) records.push(record);

    }

    return records.sort((a, b) =>

      a.intent.confirmedAt.localeCompare(

        b.intent.confirmedAt

      )

    );

  }

  async function active() {

    if (!index?.query) {

      return (await all()).filter(

        record => record.intent.status === "active"

      );

    }

    const records = [];

    let offset = 0;

    while (true) {

      const page = await index.query({

        kind: "intent",

        status: "active",

        offset,

        limit: 500

      });

      for (const record of page.items) {

        const intent = normalizeIntent(record.data);

        if (intent.status === "active") {

          records.push({

            intent,

            revision: record.revision

          });

        }

      }

      if (!page.hasMore || !page.items.length) break;

      offset += page.items.length;

    }

    return records.sort((a, b) =>

      a.intent.confirmedAt.localeCompare(

        b.intent.confirmedAt

      )

    );

  }

  return Object.freeze({

    get,

    save,

    all,

    active

  });

}

/* ==================================================
   Runtime factory
================================================== */

export function createUploadRuntime({

  store = createPublicationStore(),

  queue = uploadQueue,

  media = mediaRegistry,

  lock = withUploadLock,

  engine = createUploadEngine({

    queue,

    media,

    // Runtime owns the outer upload lock.
    lock: operation => operation()

  }),

  recover = recoverImports,

  permitted = () =>

    getConnectivityState()

      .remoteOperationsPermitted === true,

  clock = () => Date.now()

} = {}) {

  let started = false;

  let timer = null;

  let running = null;

  let controller = null;

  let wakeRequested = false;

  let recoveryRequired = true;

  let lastRuntimeError = null;

  /* ==============================================
     Intent state
  ============================================== */

  async function update(record, changes) {

    return store.save({

      ...record.intent,

      ...changes,

      updatedAt: new Date(clock()).toISOString()

    }, record.revision);

  }

  async function block(record, code) {

    return update(record, {

      status: "blocked",

      lastError: code,

      nextAttemptAt: 0,

      errorHistory: appendError(
        record.intent,
        code,
        "blocked",
        clock()
      )

    });

  }

  async function complete(record) {

    return update(record, {

      status: "completed",

      lastError: null,

      failures: 0,

      nextAttemptAt: 0

    });

  }

  async function defer(record, code) {

    const failures = Math.min(
      record.intent.failures + 1,
      Number.MAX_SAFE_INTEGER
    );

    const delay = Math.min(
      MAX_RETRY_DELAY,
      CHECK_INTERVAL * 2 ** Math.min(failures - 1, 5)
    );

    return update(record, {

      failures,

      nextAttemptAt: clock() + delay,

      lastError: code,

      errorHistory: appendError(
        record.intent,
        code,
        "deferred",
        clock()
      )

    });

  }

  /* ==============================================
     Explicit publication authorization
  ============================================== */

  async function requestPublication(

    ids,

    {

      confirmed = false,

      retryFailed = false

    } = {}

  ) {

    if (confirmed !== true) {

      fail(
        "Публикация требует подтверждения.",
        "CONFIRMATION_REQUIRED"
      );

    }

    if (!Array.isArray(ids) || !ids.length) {

      fail(
        "Необходим список изображений.",
        "INVALID_UPLOAD_LIST"
      );

    }

    const result = await lock(async () => {

      const selected = [];

      // Validate the entire selection first.

      for (const id of [...new Set(ids)]) {

        validateId(id);

        const job = await queue.getUploadJob(id);

        const record = await media.getMediaRecord(id);

        if (

          !job ||

          job.job.phase !== UPLOAD_PHASE.PREPARED ||

          !record?.media.processed

        ) {

          fail(
            "Изображение не подготовлено.",
            "UPLOAD_NOT_PREPARED"
          );

        }

        const item = record.media;

        if (item.status === "published") {

          continue;

        }

        if (item.visibility !== job.job.visibility) {

          fail(
            "Видимость изображения не совпадает.",
            "VISIBILITY_MISMATCH"
          );

        }

        if (

          job.job.requireTransparency &&

          !job.job.allowOpaque &&

          item.processed.hasAlpha !== true

        ) {

          fail(
            "Подтвердите отсутствие прозрачности.",
            "TRANSPARENCY_CONFIRMATION_REQUIRED"
          );

        }

        if (

          !["queued", "failed", "uncertain",

            "uploading", "verifying"].includes(item.status)

        ) {

          fail(
            "Изображение не готово к загрузке.",
            "INVALID_UPLOAD_STATUS"
          );

        }

        if (

          item.status === "failed" &&

          retryFailed !== true

        ) {

          fail(
            "Подтвердите повторную попытку.",
            "RETRY_CONFIRMATION_REQUIRED"
          );

        }

        selected.push({

          item,

          previous: await store.get(id)

        });

      }

      const authorized = [];

      for (const { item, previous } of selected) {

        const now = new Date(clock()).toISOString();

        await store.save({

          schemaVersion: SCHEMA_VERSION,

          id: item.id,

          visibility: item.visibility,

          sha256: item.processed.sha256,

          status: "active",

          retryFailed: retryFailed === true,

          failures: 0,

          nextAttemptAt: 0,

          lastError: null,

          errorHistory: previous?.intent.errorHistory || [],

          confirmedAt: now,

          updatedAt: now

        }, previous?.revision ?? 0);

        authorized.push(item.id);

      }

      return {

        authorized,

        total: authorized.length

      };

    });

    wake();

    return result;

  }

  /* ==============================================
     Pause publication permissions
  ============================================== */

  async function pausePublications(ids = null) {

    if (ids !== null && !Array.isArray(ids)) {

      fail(
        "Некорректный список загрузок.",
        "INVALID_UPLOAD_LIST"
      );

    }

    return lock(async () => {

      const records = await store.active();

      let paused = 0;

      for (const record of records) {

        if (record.intent.status !== "active") {

          continue;

        }

        if (ids && !ids.includes(record.intent.id)) {

          continue;

        }

        await update(record, {

          status: "paused"

        });

        paused++;

      }

      return { paused };

    });

  }

  /* ==============================================
     Publication eligibility
  ============================================== */

  async function executeIntent(record, signal) {

    const intent = record.intent;

    const id = intent.id;

    const current = await media.getMediaRecord(id);

    const job = await queue.getUploadJob(id);

    if (

      !current ||

      !job ||

      job.job.phase !== UPLOAD_PHASE.PREPARED

    ) {

      await block(record, "UPLOAD_NOT_PREPARED");

      return "blocked";

    }

    const item = current.media;

    if (

      item.visibility !== intent.visibility ||

      item.visibility !== job.job.visibility ||

      item.processed?.sha256 !== intent.sha256

    ) {

      await block(record, "PUBLICATION_PERMISSION_MISMATCH");

      return "blocked";

    }

    if (item.status === "published") {

      await complete(record);

      return "completed";

    }

    if (item.status === "failed" && !intent.retryFailed) {

      await block(record, "RETRY_CONFIRMATION_REQUIRED");

      return "blocked";

    }

    if (signal?.aborted || !permitted()) {

      return "deferred";

    }


    // Consume retry permission before execution.
    // A browser restart must not grant another retry.

    if (intent.retryFailed) {

      record = await update(record, {

        retryFailed: false

      });

    }

    let result;

    try {

      result = await engine.publishImage(id, {

        confirmed: true,

        retryFailed: intent.retryFailed,

        signal

      });

    } catch (error) {

      result = {

        published: false,

        code: errorCode(error)

      };

    }

    const after = await media.getMediaRecord(id);

    if (after?.media.status === "published") {

      await complete(record);

      return "completed";

    }

    const code = result?.code || "UPLOAD_FAILED";

    // A failed write needs renewed explicit approval.
    // Automatic recovery is verification-only.

    if (after?.media.status === "failed") {

      await block(record, code);

      return "blocked";

    }

    if (RETRYABLE_CODES.has(code)) {

      await defer(record, code);

      return "deferred";

    }

    await block(record, code);

    return "blocked";

  }

  /* ==============================================
     Process authorized queue
  ============================================== */

  async function runOnce({ signal } = {}) {

    const summary = {

      inspected: 0,

      completed: 0,

      blocked: 0,

      deferred: 0,

      errors: 0

    };

    if (signal?.aborted || !permitted()) {

      return {

        ...summary,

        offline: true

      };

    }

    const records = await store.active();

    for (const entry of records) {

      if (signal?.aborted || !permitted()) break;

      if (

        entry.intent.status !== "active" ||

        entry.intent.nextAttemptAt > clock()

      ) continue;

      try {

        // Acquire a separate lock for each image.
        // Other tabs can pause between operations.

        const result = await lock(async () => {

          const current = await store.get(

            entry.intent.id

          );

          if (

            !current ||

            current.intent.status !== "active" ||

            current.intent.nextAttemptAt > clock() ||

            signal?.aborted ||

            !permitted()

          ) return null;

          return executeIntent(current, signal);

        });

        if (!result) continue;

        summary.inspected++;

        summary[result]++;

      } catch (error) {

        if (errorCode(error) === "UPLOAD_LOCK_BUSY") {

          break;

        }

        summary.errors++;

        lastRuntimeError = errorCode(error);

      }

    }

    return summary;

  }

  /* ==============================================
     Browser lifecycle
  ============================================== */

  function schedule(delay = CHECK_INTERVAL) {

    if (!started) return;

    clearTimeout(timer);

    timer = setTimeout(() => {

      timer = null;

      void tick();

    }, delay);

  }

  async function tick() {

    if (!started || running) return;

    controller = new AbortController();

    const signal = controller.signal;

    const task = (async () => {

      if (recoveryRequired) {

        try {

          await recover({ signal });

          recoveryRequired = false;

        } catch (error) {

          lastRuntimeError = errorCode(error);

          // Try local recovery again after lock release.

        }

      }

      if (!signal.aborted && permitted()) {

        await runOnce({ signal });

      }

    })();

    running = task;

    try {

      await task;

    } catch (error) {

      lastRuntimeError = errorCode(error);

    } finally {

      running = null;

      controller = null;

      const immediate = wakeRequested;

      wakeRequested = false;

      if (started) {

        schedule(immediate ? 0 : CHECK_INTERVAL);

      }

    }

  }

  function wake() {

    if (!started) return;

    if (running) {

      wakeRequested = true;

      return;

    }

    schedule(0);

  }

  function start() {

    if (started) return;

    started = true;

    recoveryRequired = true;

    wake();

  }

  function stop() {

    started = false;

    wakeRequested = false;

    clearTimeout(timer);

    timer = null;

    controller?.abort();

  }

  function getRuntimeState() {

    return {

      started,

      running: Boolean(running),

      recoveryRequired,

      lastRuntimeError

    };

  }

  return Object.freeze({

    start,

    stop,

    wake,

    runOnce,

    requestPublication,

    pausePublications,

    listPublicationIntents: store.all,

    getRuntimeState

  });

}

export const uploadRuntime = createUploadRuntime({

  store: createPublicationStore({

    provider: HOSTING_METADATA_PROVIDER,

    index: registerMetadataGateway()

  })

});

export const {

  requestPublication,

  pausePublications,

  listPublicationIntents

} = uploadRuntime;

export default uploadRuntime;
