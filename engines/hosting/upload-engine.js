
/* ==================================================
   DUAL.
   Hosting Engine — Publication Engine
   Version 1.1.0
================================================== */

import uploadQueue, {
  UPLOAD_PHASE,
  withUploadLock
} from "./upload-queue.js";

import localMedia from "./local-media.js";

import mediaRegistry from "./media-registry.js";

import {
  MEDIA_STATUS,
  createMediaPath
} from "./media-model.js";

import {
  calculateImageHash,
  PROCESSING_LIMITS
} from "./processing.js";

import {
  getStorage,
  getUploadCandidates,
  recordStorageWriteCheck
} from "./storage-registry.js";

import {
  uploadImage,
  inspectRemoteFile,
  verifyPublicImage,
  verifyGitHubStorage
} from "./github-provider.js";

import {
  getConnectivityState
} from "../../core/connectivity.js";

export const UPLOAD_ENGINE_VERSION = "1.1.0";

/* ==================================================
   Utilities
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

    : "UPLOAD_FAILED";

}

function checkAbort(signal) {

  if (signal?.aborted) {

    fail(
      "Загрузка остановлена.",
      "UPLOAD_ABORTED"
    );

  }

}

function remotePermitted() {

  return getConnectivityState()
    .remoteOperationsPermitted === true;

}

/* ==================================================
   Git binary integrity
================================================== */

export async function calculateGitBlobSHA(blob) {

  if (!(blob instanceof Blob) || !blob.size) {

    fail(
      "Некорректный файл.",
      "INVALID_IMAGE"
    );

  }

  const bytes = new Uint8Array(
    await blob.arrayBuffer()
  );

  const header = new TextEncoder().encode(
    `blob ${bytes.length}\0`
  );

  const content = new Uint8Array(
    header.length + bytes.length
  );

  content.set(header, 0);

  content.set(bytes, header.length);

  const digest = await crypto.subtle.digest(
    "SHA-1",
    content
  );

  return Array.from(
    new Uint8Array(digest),
    byte => byte.toString(16).padStart(2, "0")
  ).join("");

}

/* ==================================================
   Public URL construction
================================================== */

function publicURL(storage, path) {

  if (
    storage?.visibility !== "public" ||
    storage?.purpose !== "media"
  ) {

    return null;

  }

  return (

    "https://raw.githubusercontent.com/" +

    `${encodeURIComponent(storage.owner)}/` +

    `${encodeURIComponent(storage.repository)}/` +

    `${encodeURIComponent(storage.branch)}/` +

    path.split("/").map(
      encodeURIComponent
    ).join("/")

  );

}

/* ==================================================
   Engine factory
================================================== */

export function createUploadEngine({

  queue = uploadQueue,

  media = mediaRegistry,

  files = localMedia,

  lock = withUploadLock,

  permitted = remotePermitted,

  resolveStorage = getStorage,

  candidates = getUploadCandidates,

  verifyStorage = verifyGitHubStorage,

  inspect = inspectRemoteFile,

  upload = uploadImage,

  verifyPublic = verifyPublicImage,

  recordWriteCheck = recordStorageWriteCheck

} = {}) {

  /* ==============================================
     Persistent state
  ============================================== */

  async function updateJob(record, changes) {

    return queue.updateUploadJob(

      record.job.id,

      changes,

      {
        expectedRevision: record.revision
      }

    );

  }

  async function transition(record, status, changes = {}) {

    return media.transitionMediaRecord(

      record.media.id,

      status,

      {

        ...changes,

        expectedRevision: record.revision

      }

    );

  }

  async function saveError(id, error) {

    const record = await queue.getUploadJob(id);

    if (!record) return;

    await updateJob(record, {

      lastError: errorCode(error)

    });

  }

  function requireNetwork() {

    if (!permitted()) {

      fail(
        "Ожидается подключение к сети.",
        "REMOTE_DEFERRED"
      );

    }

  }

  /* ==============================================
     Validate the selected destination
  ============================================== */

  async function requireStorage(item) {

    const storage = await resolveStorage(
      item.destination.storageId
    );

    if (

      !storage ||

      !storage.enabled ||

      storage.purpose !== "media" ||

      storage.visibility !== item.visibility

    ) {

      fail(
        "Хранилище недоступно или не соответствует изображению.",
        "INVALID_MEDIA_STORAGE"
      );

    }

    return storage;

  }

  /* ==============================================
     Validate local upload bytes
  ============================================== */

  async function validateLocal(item) {

    const local = await files.getLocalMedia(
      item.id
    );

    const blob = local?.processed;

    if (

      !(blob instanceof Blob) ||

      !item.processed ||

      local.originalHash !== item.original.sha256 ||

      local.processedHash !== item.processed.sha256 ||

      blob.size !== item.processed.size ||

      blob.type !== item.processed.mimeType

    ) {

      fail(
        "Локальные данные не соответствуют реестру.",
        "LOCAL_MEDIA_INTEGRITY_FAILED"
      );

    }

    if (

      !blob.size ||

      blob.size > PROCESSING_LIMITS.uploadBytes

    ) {

      fail(
        "Превышен лимит загрузки.",
        "IMAGE_UPLOAD_LIMIT"
      );

    }

    if (

      await calculateImageHash(blob) !==

      item.processed.sha256

    ) {

      fail(
        "Контрольная сумма не совпадает.",
        "PROCESSED_HASH_MISMATCH"
      );

    }

    return {

      blob,

      sha: await calculateGitBlobSHA(blob),

      size: blob.size

    };

  }

  /* ==============================================
     Confirmed publication result
  ============================================== */

  async function publicationResult(record) {

    const item = record.media;

    const storage = await resolveStorage(
      item.destination.storageId
    );

    const url =

      item.visibility === "public" &&

      storage?.visibility === "public"

        ? publicURL(storage, item.destination.path)

        : null;

    return {

      id: item.id,

      status: item.status,

      published: true,

      visibility: item.visibility,

      storageId: item.destination.storageId,

      path: item.destination.path,

      sha: item.destination.sha,

      verifiedAt: item.destination.verifiedAt,

      url

    };

  }

  /* ==============================================
     Verify remote content
  ============================================== */

  async function verifyPublication(record, expected) {

    const item = record.media;

    const destination = item.destination;

    await requireStorage(item);

    requireNetwork();

    const state = await verifyStorage(
      destination.storageId
    );

    if (state.status !== "verified") {

      fail(
        "Хранилище не подтверждено.",
        "PROVIDER_NOT_VERIFIED"
      );

    }

    const remote = await inspect(

      destination.storageId,

      destination.path

    );

    if (remote === null) {

      fail(
        "Удалённый файл не найден.",
        "REMOTE_FILE_ABSENT"
      );

    }

    if (

      remote.sha !== expected.sha ||

      remote.size !== expected.size

    ) {

      fail(
        "Содержимое удалённого файла отличается.",
        "REMOTE_CONTENT_MISMATCH"
      );

    }

    if (item.visibility === "public") {

      const verified = await verifyPublic(

        destination.storageId,

        destination.path,

        {

          expectedSha: expected.sha,

          expectedSize: expected.size

        }

      );

      if (

        verified?.verified !== true ||

        verified.sha !== expected.sha ||

        verified.size !== expected.size

      ) {

        fail(
          "Публичная ссылка не подтверждена.",
          "PUBLIC_VERIFICATION_FAILED"
        );

      }

    }

    record = await transition(

      record,

      MEDIA_STATUS.PUBLISHED,

      {

        destination: {

          ...destination,

          sha: expected.sha,

          verifiedAt: new Date().toISOString()

        }

      }

    );

    return publicationResult(record);

  }

  /* ==============================================
     Handle interrupted operations
  ============================================== */

  async function markUncertain(id) {

    const current = await media.getMediaRecord(id);

    if (

      current?.media.status === MEDIA_STATUS.UPLOADING ||

      current?.media.status === MEDIA_STATUS.VERIFYING

    ) {

      return transition(

        current,

        MEDIA_STATUS.UNCERTAIN

      );

    }

    return current;

  }

  async function recoverPublication(record, expected) {

    if (record.media.status === MEDIA_STATUS.UPLOADING) {

      record = await transition(

        record,

        MEDIA_STATUS.UNCERTAIN

      );

    }

    if (record.media.status === MEDIA_STATUS.UNCERTAIN) {

      record = await transition(

        record,

        MEDIA_STATUS.VERIFYING

      );

    }

    try {

      return await verifyPublication(

        record,

        expected

      );

    } catch (error) {

      if (errorCode(error) === "REMOTE_FILE_ABSENT") {

        await transition(

          record,

          MEDIA_STATUS.FAILED

        );

      } else {

        await markUncertain(record.media.id);

      }

      throw error;

    }

  }

  /* ==============================================
     Transparency approval
  ============================================== */

  async function approveOpaque(

    id,

    { confirmed = false } = {}

  ) {

    if (confirmed !== true) {

      fail(
        "Необходимо подтвердить отсутствие прозрачности.",
        "CONFIRMATION_REQUIRED"
      );

    }

    return lock(async () => {

      const record = await queue.getUploadJob(id);

      if (!record) {

        fail(
          "Загрузка не найдена.",
          "UPLOAD_JOB_NOT_FOUND"
        );

      }

      return updateJob(record, {

        allowOpaque: true,

        lastError: null

      });

    });

  }

  /* ==============================================
     Publish one prepared image
  ============================================== */

  async function publish(

    id,

    {

      confirmed = false,

      retryFailed = false,

      signal

    } = {}

  ) {

    checkAbort(signal);

    let job = await queue.getUploadJob(id);

    let record = await media.getMediaRecord(id);

    if (

      !job ||

      job.job.phase !== UPLOAD_PHASE.PREPARED ||

      !record

    ) {

      fail(
        "Изображение не подготовлено.",
        "UPLOAD_NOT_PREPARED"
      );

    }

    if (record.media.status === MEDIA_STATUS.PUBLISHED) {

      return publicationResult(record);

    }

    if (confirmed !== true) {

      fail(
        "Публикация требует подтверждения.",
        "CONFIRMATION_REQUIRED"
      );

    }

    if (record.media.visibility !== job.job.visibility) {

      fail(
        "Видимость изображения не совпадает.",
        "VISIBILITY_MISMATCH"
      );

    }

    if (

      job.job.requireTransparency &&

      !job.job.allowOpaque &&

      record.media.processed?.hasAlpha !== true

    ) {

      fail(
        "Подтвердите изображение без прозрачности.",
        "TRANSPARENCY_CONFIRMATION_REQUIRED"
      );

    }

    requireNetwork();

    const expected = await validateLocal(record.media);

    checkAbort(signal);

    /* --------------------------------------------
       Recovery never repeats the remote write
    -------------------------------------------- */

    if (

      [

        MEDIA_STATUS.UPLOADING,

        MEDIA_STATUS.VERIFYING,

        MEDIA_STATUS.UNCERTAIN

      ].includes(record.media.status)

    ) {

      const result = await recoverPublication(

        record,

        expected

      );

      await updateJob(job, {

        lastError: null

      });

      return result;

    }

    /* --------------------------------------------
       Explicit retry
    -------------------------------------------- */

    if (record.media.status === MEDIA_STATUS.FAILED) {

      if (!retryFailed) {

        fail(
          "Необходимо подтвердить повторную попытку.",
          "RETRY_CONFIRMATION_REQUIRED"
        );

      }

      record = await transition(

        record,

        MEDIA_STATUS.QUEUED

      );

    }

    if (record.media.status !== MEDIA_STATUS.QUEUED) {

      fail(
        "Изображение не находится в очереди.",
        "INVALID_UPLOAD_STATUS"
      );

    }

    /* --------------------------------------------
       Select or reuse the destination
    -------------------------------------------- */

    const available = await candidates({

      purpose: "media",

      visibility: record.media.visibility,

      preferredStorageId:

        job.job.preferredStorageId,

      estimatedBytes: expected.size

    });

    const destination = record.media.destination;

    const storage = destination

      ? available.find(
          item => item.id === destination.storageId
        )

      : available[0];

    if (

      !storage ||

      !storage.enabled ||

      !storage.writable ||

      !storage.acceptUploads ||

      storage.visibility !== record.media.visibility ||

      storage.purpose !== "media"

    ) {

      fail(
        "Нет подходящего хранилища.",
        "NO_UPLOAD_STORAGE"
      );

    }

    const path = createMediaPath(record.media);

    if (destination && destination.path !== path) {

      fail(
        "Назначение загрузки изменилось.",
        "DESTINATION_LOCKED"
      );

    }

    checkAbort(signal);

    requireNetwork();

    const state = await verifyStorage(storage.id);

    if (state.status !== "verified") {

      fail(
        "Хранилище не подтверждено.",
        "PROVIDER_NOT_VERIFIED"
      );

    }

    checkAbort(signal);

    /* --------------------------------------------
       Persist intent before remote mutation
    -------------------------------------------- */

    job = await updateJob(job, {

      attempts: job.job.attempts + 1,

      lastError: null

    });

    record = await transition(

      record,

      MEDIA_STATUS.UPLOADING,

      {

        destination: destination || {

          storageId: storage.id,

          path

        }

      }

    );

    try {

      checkAbort(signal);

      requireNetwork();

      const existing = await inspect(

        storage.id,

        path

      );

      if (existing !== null) {

        if (

          existing.sha !== expected.sha ||

          existing.size !== expected.size

        ) {

          fail(
            "Файл с таким ID уже существует.",
            "REMOTE_CONTENT_MISMATCH"
          );

        }

      } else {

        checkAbort(signal);

        requireNetwork();

        const configuration = await requireStorage(
          record.media
        );

        if (

          !configuration.writable ||

          !configuration.acceptUploads

        ) {

          fail(
            "Запись в хранилище отключена.",
            "STORAGE_READ_ONLY"
          );

        }

        checkAbort(signal);

        const result = await upload(

          storage.id,

          path,

          expected.blob,

          {

            message: `DUAL: publish ${id}`

          }

        );

        if (

          result.sha !== expected.sha ||

          result.size !== expected.size

        ) {

          fail(
            "Результат загрузки не подтверждён.",
            "WRITE_RESULT_UNCERTAIN"
          );

        }

        recordWriteCheck(

          storage.id,

          true,

          expected.size

        );

      }

      record = await transition(

        record,

        MEDIA_STATUS.VERIFYING

      );

      const result = await verifyPublication(

        record,

        expected

      );

      await updateJob(job, {

        lastError: null

      });

      return result;

    } catch (error) {

      await markUncertain(id);

      throw error;

    }

  }

  /* ==============================================
     Safe public operations
  ============================================== */

  async function execute(id, options) {

    try {

      return await publish(id, options);

    } catch (error) {

      await saveError(id, error);

      const record = await media.getMediaRecord(id);

      return {

        id,

        published:

          record?.media.status === MEDIA_STATUS.PUBLISHED,

        status: record?.media.status || "local",

        code: errorCode(error)

      };

    }

  }

  async function publishImage(id, options = {}) {

    return lock(() => execute(id, options));

  }

  /* ==============================================
     Batch publication
  ============================================== */

  async function publishImages(

    ids,

    {

      confirmed = false,

      retryFailed = false,

      signal,

      onProgress = () => {}

    } = {}

  ) {

    if (confirmed !== true) {

      fail(
        "Подтвердите загрузку коллекции.",
        "CONFIRMATION_REQUIRED"
      );

    }

    return lock(async () => {

      if (!Array.isArray(ids)) {

        fail(
          "Необходим список изображений.",
          "INVALID_UPLOAD_LIST"
        );

      }

      const items = [...new Set(ids)];

      const results = [];

      for (const id of items) {

        if (signal?.aborted) break;

        const result = await execute(id, {

          confirmed: true,

          retryFailed,

          signal

        });

        results.push(result);

        onProgress({

          total: items.length,

          completed: results.length,

          published: results.filter(

            item => item.published

          ).length,

          remaining:

            items.length - results.length,

          current: result

        });

      }

      return {

        version: UPLOAD_ENGINE_VERSION,

        total: items.length,

        processed: results.length,

        published: results.filter(

          item => item.published

        ).length,

        pending: results.filter(

          item => !item.published

        ).length,

        remaining:

          items.length - results.length,

        cancelled: signal?.aborted === true,

        results

      };

    });

  }

  /* ==============================================
     Read stored publication information
  ============================================== */

  async function getPublishedImage(id) {

    const record = await media.getMediaRecord(id);

    if (

      record?.media.status !== MEDIA_STATUS.PUBLISHED

    ) {

      return null;

    }

    return publicationResult(record);

  }

  return Object.freeze({

    approveOpaque,

    publishImage,

    publishImages,

    getPublishedImage

  });

}

export const uploadEngine = createUploadEngine();

export const {

  approveOpaque,

  publishImage,

  publishImages,

  getPublishedImage

} = uploadEngine;

export default uploadEngine;
