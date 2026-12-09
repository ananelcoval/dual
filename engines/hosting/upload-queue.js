
/* ==================================================
   DUAL.
   Hosting Engine — Persistent Upload Queue
   Version 1.2.0
================================================== */

import {
  readRecord,
  write,
  list
} from "../../core/storage.js";

import {
  PROCESSING_POLICIES
} from "./processing.js";

import {
  normalizeMediaOwnerScope
} from "./media-model.js";

import {
  HOSTING_METADATA_PROVIDER
} from "./metadata-storage.js";

import {
  registerMetadataGateway
} from "./metadata-migration.js";

export const UPLOAD_QUEUE_VERSION = "1.2.0";

export const UPLOAD_QUEUE_SCHEMA = 1;

export const UPLOAD_PHASE = Object.freeze({

  AWAITING_FILE: "awaiting-file",

  STAGED: "staged",

  PREPARED: "prepared"

});

const PREFIX = "hosting/upload-queue";

const SCOPE = "system";

const LOCK_NAME = "dual:hosting:upload-engine";

function fail(message, code) {

  const error = new Error(message);

  error.code = code;

  throw error;

}

function identifier(value) {

  if (

    typeof value !== "string" ||

    !/^media-[a-f0-9-]{36}$/i.test(value)

  ) {

    fail(

      "Некорректный ID загрузки.",

      "INVALID_UPLOAD_ID"

    );

  }

  return value;

}

function normalizeText(value, max = 255) {

  if (

    typeof value !== "string" ||

    !value.trim() ||

    value.trim().length > max

  ) {

    fail(

      "Некорректное текстовое поле.",

      "INVALID_UPLOAD_TEXT"

    );

  }

  return value.trim();

}

function normalizeDate(value) {

  if (

    typeof value !== "string" ||

    !Number.isFinite(Date.parse(value))

  ) {

    fail(

      "Некорректная дата.",

      "INVALID_UPLOAD_DATE"

    );

  }

  return new Date(value).toISOString();

}

function normalizeJob(value) {

  if (

    !value ||

    value.schemaVersion !== UPLOAD_QUEUE_SCHEMA

  ) {

    fail(

      "Некорректная запись очереди.",

      "INVALID_UPLOAD_JOB"

    );

  }

  const id = identifier(value.id);

  if (!["public", "private"].includes(value.visibility)) {

    fail(

      "Некорректная видимость.",

      "INVALID_VISIBILITY"

    );

  }

  if (!Object.hasOwn(PROCESSING_POLICIES, value.mode)) {

    fail(

      "Некорректный режим обработки.",

      "INVALID_MODE"

    );

  }

  if (!Object.values(UPLOAD_PHASE).includes(value.phase)) {

    fail(

      "Некорректная стадия импорта.",

      "INVALID_UPLOAD_PHASE"

    );

  }

  if (

    typeof value.requireTransparency !== "boolean" ||

    typeof value.allowOpaque !== "boolean"

  ) {

    fail(

      "Некорректная политика прозрачности.",

      "INVALID_TRANSPARENCY_POLICY"

    );

  }

  if (

    !Number.isSafeInteger(value.attempts) ||

    value.attempts < 0

  ) {

    fail(

      "Некорректное количество попыток.",

      "INVALID_UPLOAD_ATTEMPTS"

    );

  }

  const createdAt = normalizeDate(value.createdAt);

  const updatedAt = normalizeDate(value.updatedAt);

  if (updatedAt < createdAt) {

    fail(

      "Нарушена хронология очереди.",

      "INVALID_UPLOAD_DATE"

    );

  }

  const preferredStorageId =
    value.preferredStorageId ?? null;

  if (

    preferredStorageId !== null &&

    (

      typeof preferredStorageId !== "string" ||

      !/^[a-z][a-z0-9-]{0,63}$/.test(preferredStorageId)

    )

  ) {

    fail(

      "Некорректное хранилище.",

      "INVALID_STORAGE_ID"

    );

  }

  return {

    schemaVersion: UPLOAD_QUEUE_SCHEMA,

    id,

    name: normalizeText(value.name),

    originalName: normalizeText(value.originalName),

    visibility: value.visibility,
     
    ownerScope: normalizeMediaOwnerScope(
      value.ownerScope
    ),
     
    mode: value.mode,

    requireTransparency: value.requireTransparency,

    allowOpaque: value.allowOpaque,

    preferredStorageId,

    phase: value.phase,

    attempts: value.attempts,

    lastError: value.lastError == null

      ? null

      : normalizeText(value.lastError, 120),

    warnings: Array.isArray(value.warnings)

      ? [...new Set(

          value.warnings.filter(item =>

            typeof item === "string" &&

            /^[A-Z0-9_]{1,100}$/.test(item)

          )

        )]

      : [],

    createdAt,

    updatedAt

  };

}

function key(id) {

  return `${PREFIX}/${identifier(id)}`;

}

function descriptor(record) {

  if (!record) return null;

  return {

    job: normalizeJob(record.data),

    revision: record.revision

  };

}

/* ==============================================
   Cross-tab coordination
============================================== */

export async function withUploadLock(operation) {

  if (!navigator.locks?.request) {

    fail(

      "Безопасная очередь недоступна.",

      "UPLOAD_LOCK_UNAVAILABLE"

    );

  }

  return navigator.locks.request(

    LOCK_NAME,

    {

      mode: "exclusive",

      ifAvailable: true

    },

    async lock => {

      if (!lock) {

        fail(

          "Загрузка выполняется в другой вкладке.",

          "UPLOAD_LOCK_BUSY"

        );

      }

      return operation();

    }

  );

}

/* ==============================================
   Queue factory
============================================== */

export function createUploadQueue({

  provider = "local",

  index = null

} = {}) {

  async function persist(job, expectedRevision) {

    const normalized = normalizeJob(job);

    const record = await write(

      key(normalized.id),

      normalized,

      {

        scope: SCOPE,

        provider,

        visibility: "private",

        schemaVersion: UPLOAD_QUEUE_SCHEMA,

        expectedRevision,

        source: "hosting"

      }

    );

    return descriptor(record);

  }

  async function createUploadJob({

    id = `media-${crypto.randomUUID()}`,

    name,

    originalName = name,

    visibility = "private",

    ownerScope = "shared",

    mode = "smart",

    requireTransparency = true,

    allowOpaque = false,

    preferredStorageId = null

  } = {}) {

    const now = new Date().toISOString();

    return persist({

      schemaVersion: UPLOAD_QUEUE_SCHEMA,

      id,

      name,

      originalName,

      visibility,
       
      ownerScope,
       
      mode,

      requireTransparency,

      allowOpaque,

      preferredStorageId,

      phase: UPLOAD_PHASE.AWAITING_FILE,

      attempts: 0,

      lastError: null,

      warnings: [],

      createdAt: now,

      updatedAt: now

    }, 0);

  }

  async function getUploadJob(id) {

    const record = await readRecord(

      key(id),

      {

        scope: SCOPE,

        provider,

        maxSchemaVersion: UPLOAD_QUEUE_SCHEMA

      }

    );

    const result = descriptor(record);

    if (result && result.job.id !== id) {

      fail(

        "Идентификатор записи не совпадает.",

        "UPLOAD_ID_MISMATCH"

      );

    }

    return result;

  }

  async function requireJob(id, expectedRevision) {

    if (

      !Number.isSafeInteger(expectedRevision) ||

      expectedRevision < 1

    ) {

      fail(

        "Необходима текущая ревизия.",

        "REVISION_REQUIRED"

      );

    }

    const record = await getUploadJob(id);

    if (!record) {

      fail(

        "Загрузка не найдена.",

        "UPLOAD_JOB_NOT_FOUND"

      );

    }

    if (record.revision !== expectedRevision) {

      fail(

        "Запись очереди изменилась.",

        "UPLOAD_REVISION_CONFLICT"

      );

    }

    return record;

  }

  async function updateUploadJob(

    id,

    changes,

    { expectedRevision } = {}

  ) {

    const record = await requireJob(

      id,

      expectedRevision

    );

    const current = record.job;

    const phase = changes.phase ?? current.phase;

    const allowed = {

      "awaiting-file": ["awaiting-file", "staged"],

      staged: ["staged", "prepared"],

      prepared: ["prepared"]

    };

    if (!allowed[current.phase].includes(phase)) {

      fail(

        "Переход стадии запрещён.",

        "INVALID_UPLOAD_PHASE_TRANSITION"

      );

    }

    const attempts =
      changes.attempts ?? current.attempts;

    if (

      attempts < current.attempts ||

      attempts > current.attempts + 1

    ) {

      fail(

        "Некорректное изменение счётчика.",

        "INVALID_UPLOAD_ATTEMPTS"

      );

    }

    return persist({

      ...current,

      phase,

      attempts,

      allowOpaque:

        changes.allowOpaque ?? current.allowOpaque,

      lastError:

        changes.lastError === undefined

          ? current.lastError

          : changes.lastError,

      warnings:

        changes.warnings === undefined

          ? current.warnings

          : changes.warnings,

      updatedAt: new Date().toISOString()

    }, expectedRevision);

  }

  async function listUploadJobIds() {

    const keys = await list({

      scope: SCOPE,

      provider,

      prefix: PREFIX

    });

    return keys

      .filter(value =>

        value.startsWith(`${PREFIX}/`)

      )

      .map(value =>

        value.slice(PREFIX.length + 1)

      )

      .filter(value =>

        /^media-[a-f0-9-]{36}$/i.test(value)

      )

      .sort();

  }

  /* ==============================================
     Indexed queue listing
  ============================================== */

  async function listUploadJobs({

    phase = null,

    offset = 0,

    limit = 100

  } = {}) {

    if (

      !Number.isSafeInteger(offset) ||

      offset < 0 ||

      !Number.isSafeInteger(limit) ||

      limit < 1 ||

      limit > 500

    ) {

      fail(

        "Некорректная пагинация.",

        "INVALID_PAGINATION"

      );

    }

    if (

      phase !== null &&

      !Object.values(UPLOAD_PHASE).includes(phase)

    ) {

      fail(

        "Некорректная стадия очереди.",

        "INVALID_UPLOAD_PHASE"

      );

    }

    if (index?.query) {

      const result = await index.query({

        kind: "queue",

        status: phase,

        offset,

        limit

      });

      return {

        ...result,

        items: result.items.map(descriptor)

      };

    }

    const ids = await listUploadJobIds();

    const items = [];

    if (phase === null) {

      for (const id of ids.slice(offset, offset + limit)) {

        const record = await getUploadJob(id);

        if (record) items.push(record);

      }

      return {

        items,

        total: ids.length,

        offset,

        limit,

        hasMore: offset + limit < ids.length

      };

    }

    let matched = 0;

    for (const id of ids) {

      const record = await getUploadJob(id);

      if (record?.job.phase !== phase) continue;

      if (

        matched >= offset &&

        items.length < limit

      ) {

        items.push(record);

      }

      matched++;

    }

    return {

      items,

      total: matched,

      offset,

      limit,

      hasMore: offset + items.length < matched

    };

  }

  /* ==============================================
     Incomplete imports
  ============================================== */

  async function listIncompleteUploadJobs() {

    const result = [];

    for (const phase of [

      UPLOAD_PHASE.AWAITING_FILE,

      UPLOAD_PHASE.STAGED

    ]) {

      let offset = 0;

      while (true) {

        const page = await listUploadJobs({

          phase,

          offset,

          limit: 500

        });

        result.push(...page.items);

        if (!page.hasMore || !page.items.length) break;

        offset += page.items.length;

      }

    }

    return result.sort((a, b) =>

      a.job.createdAt.localeCompare(b.job.createdAt)

    );

  }

  return Object.freeze({

    createUploadJob,

    getUploadJob,

    updateUploadJob,

    listUploadJobIds,

    listUploadJobs,

    listIncompleteUploadJobs

  });

}

const metadata = registerMetadataGateway();

export const uploadQueue = createUploadQueue({

  provider: HOSTING_METADATA_PROVIDER,

  index: metadata

});

export const {

  createUploadJob,

  getUploadJob,

  updateUploadJob,

  listUploadJobIds,

  listUploadJobs,

  listIncompleteUploadJobs

} = uploadQueue;

export default uploadQueue;
