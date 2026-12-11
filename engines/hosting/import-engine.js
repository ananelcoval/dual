
/* ==================================================
   DUAL.
   Hosting Engine — Import Engine
   Version 1.4.1
================================================== */

import {

  processImage,

  PROCESSING_LIMITS,

  calculateImageHash

} from "./processing.js";

import localMedia from "./local-media.js";

import mediaRegistry from "./media-registry.js";

import {

  MEDIA_STATUS,

  normalizeMediaOwnerScope

} from "./media-model.js";

import uploadQueue, {

  UPLOAD_PHASE,

  withUploadLock

} from "./upload-queue.js";

import {
  createDuplicateDetector
} from "./duplicates.js";

export const IMPORT_ENGINE_VERSION = "1.4.1";

function fail(message, code) {

  const error = new Error(message);

  error.code = code;

  throw error;

}

function checkAbort(signal) {

  if (signal?.aborted) {

    fail(
      "Импорт отменён.",
      "IMPORT_ABORTED"
    );

  }

}

function errorCode(error) {

  const code = error?.code;

  return typeof code === "string" &&
    /^[A-Z0-9_]{1,100}$/.test(code)

    ? code

    : "IMPORT_FAILED";

}

/* ==================================================
   Engine factory
================================================== */

export function createImportEngine({

  queue = uploadQueue,

  media = mediaRegistry,

  files = localMedia,

  process = processImage,

  lock = withUploadLock,

  detector = createDuplicateDetector({ media, queue }),

  defaultDuplicatePolicy = "allow"

} = {}) {

  async function update(record, changes) {

    return queue.updateUploadJob(

      record.job.id,

      changes,

      {

        expectedRevision: record.revision

      }

    );

  }

  /* ==============================================
     Save original before processing
  ============================================== */


  async function stageFile(

    file,

    {

      visibility = "private",

      mode = "smart",

      ownerScope = "shared",

      requireTransparency = true,

      allowOpaque = false,

      preferredStorageId = null,

      mediaId = undefined,

      signal

    } = {}

  ) {

    checkAbort(signal);

    if (

      !(file instanceof Blob) ||

      file.size === 0 ||

      file.size > PROCESSING_LIMITS.inputBytes

    ) {

      fail(

        "Недопустимый размер файла.",

        "INVALID_IMAGE_SIZE"

      );

    }

    const originalName = String(

      file.name || "Untitled image"

    ).trim().slice(0, 255) || "Untitled image";

    const name = originalName

      .replace(/\.[^.]+$/, "")

      .trim() || originalName;

    const owner = normalizeMediaOwnerScope(ownerScope);

    let record = mediaId

      ? await queue.getUploadJob(mediaId)

      : null;

    let originalSaved = false;

    if (record) {

      const job = record.job;

      if (

        job.visibility !== visibility ||

        normalizeMediaOwnerScope(job.ownerScope) !== owner ||

        job.mode !== mode ||

        job.requireTransparency !== requireTransparency ||

        job.preferredStorageId !== preferredStorageId ||

        job.originalName !== originalName

      ) {

        fail(

          "Параметры сохранённой операции не совпадают.",

          "IMPORT_IDENTITY_CONFLICT"

        );

      }

      const originalHash =

        await calculateImageHash(file);

      const registered =

        await media.getMediaRecord(mediaId);

      const local =

        await files.getLocalMedia(mediaId);

      if (

        registered &&

        (

          registered.media.original?.sha256 !== originalHash ||

          registered.media.visibility !== visibility ||

          normalizeMediaOwnerScope(

            registered.media.ownerScope

          ) !== owner

        )

      ) {

        fail(

          "Изображение относится к другой операции.",

          "IMPORT_IDENTITY_CONFLICT"

        );

      }

      if (local?.original) {

        if (

          local.originalHash !== originalHash ||

          await calculateImageHash(local.original) !==

            originalHash

        ) {

          fail(

            "Содержимое исходного файла не совпадает.",

            "ORIGINAL_HASH_MISMATCH"

          );

        }

        originalSaved = true;

      }

      if (job.phase === UPLOAD_PHASE.PREPARED) {

        return record;

      }

      if (

        !originalSaved &&

        (

          registered ||

          local ||

          job.phase !== UPLOAD_PHASE.AWAITING_FILE

        )

      ) {

        fail(

          "Сохранённый оригинал недоступен.",

          "ORIGINAL_FILE_MISSING"

        );

      }

    } else {

      if (

        mediaId &&

        (

          await media.getMediaRecord(mediaId) ||

          await files.getLocalMedia(mediaId)

        )

      ) {

        fail(

          "Идентификатор изображения уже используется.",

          "IMPORT_IDENTITY_CONFLICT"

        );

      }

      checkAbort(signal);

      record = await queue.createUploadJob({

        ...(mediaId ? { id: mediaId } : {}),

        name,

        originalName,

        visibility,

        ownerScope: owner,

        mode,

        requireTransparency,

        allowOpaque,

        preferredStorageId

      });

    }

    try {

      checkAbort(signal);

      if (!originalSaved) {

        await files.stageOriginal(

          record.job.id,

          file

        );

      }

      record = await update(record, {

        phase: UPLOAD_PHASE.STAGED,

        lastError: null

      });

      return record;

    } catch (error) {

      await update(record, {

        lastError: errorCode(error)

      });

      return queue.getUploadJob(record.job.id);

    }

  }

  /* ==============================================
     Validate persisted local files
  ============================================== */

  async function validatePrepared(record, local) {

    const item = record.media;

    if (

      !local?.processed ||

      !item.processed ||

      local.originalHash !== item.original.sha256 ||

      local.processedHash !== item.processed.sha256 ||

      local.processed.size !== item.processed.size ||

      local.processed.type !== item.processed.mimeType

    ) {

      fail(
        "Локальные файлы не соответствуют реестру.",
        "LOCAL_MEDIA_INTEGRITY_FAILED"
      );

    }

    const actual = await calculateImageHash(

      local.processed

    );

    if (actual !== item.processed.sha256) {

      fail(
        "Контрольная сумма файла не совпадает.",
        "PROCESSED_HASH_MISMATCH"
      );

    }

  }

  /* ==============================================
     Prepare one image
  ============================================== */

  async function prepare(id, { signal } = {}) {

    checkAbort(signal);

    let job = await queue.getUploadJob(id);

    if (!job) {

      fail(
        "Загрузка не найдена.",
        "UPLOAD_JOB_NOT_FOUND"
      );

    }

    try {


      let record = await media.getMediaRecord(id);

      // A completed remote publication does not
      // require the original to remain cached.

      if (

        job.job.phase === UPLOAD_PHASE.PREPARED &&

        record?.media.status === "published" &&

        record.media.processed &&

        record.media.destination?.verifiedAt &&

        record.media.visibility === job.job.visibility &&

        normalizeMediaOwnerScope(

          record.media.ownerScope

        ) === normalizeMediaOwnerScope(

          job.job.ownerScope

        )

      ) {

        return {

          id,

          job,

          media: record,

          ready: true,

          recovered: true

        };

      }

      let local = await files.getLocalMedia(id);

      if (!local?.original) {

        fail(

          "Исходный файл не сохранён.",

          "ORIGINAL_FILE_MISSING"

        );

      }

      if (job.job.phase === UPLOAD_PHASE.AWAITING_FILE) {

        job = await update(job, {

          phase: UPLOAD_PHASE.STAGED

        });

      }

      if (

        record &&

        record.media.visibility !== job.job.visibility

      ) {

        fail(
          "Видимость записи не совпадает.",
          "VISIBILITY_MISMATCH"
        );

      }

      // Recover an already completed preparation.

      if (

        record &&

        normalizeMediaOwnerScope(

          record.media.ownerScope

        ) !== normalizeMediaOwnerScope(

          job.job.ownerScope

        )

      ) {

        fail(

          "Принадлежность изображения не совпадает.",

          "MEDIA_OWNER_SCOPE_MISMATCH"

        );

      }       

      if (record && record.media.status !== MEDIA_STATUS.LOCAL) {

        await validatePrepared(record, local);

        if (job.job.phase !== UPLOAD_PHASE.PREPARED) {

          job = await update(job, {

            phase: UPLOAD_PHASE.PREPARED,

            lastError: null

          });

        }

        return {

          id,

          job,

          media: record,

          ready: true,

          recovered: true

        };

      }

      const result = await process(

        local.original,

        {

          mode: job.job.mode,

          requireTransparency:

            job.job.requireTransparency,

          signal

        }

      );

      checkAbort(signal);

      if (

        local.originalHash !== result.original.sha256

      ) {

        fail(
          "Оригинал не соответствует записи.",
          "ORIGINAL_HASH_MISMATCH"
        );

      }

      job = await update(job, {

        warnings: [

          ...result.warnings,

          `PROCESSING_RESULT_${result.reason}`

        ],

        lastError: null

      });

      if (!result.uploadable) {

        fail(
          "Изображение превышает лимит загрузки.",
          "IMAGE_UPLOAD_LIMIT"
        );

      }

      if (

        !local.processed ||

        local.processedHash !== result.processed.sha256 ||

        local.processed.size !== result.processed.size ||

        local.processed.type !== result.processed.mimeType

      ) {

        await files.saveProcessed(

          id,

          result,

          {

            expectedRevision: local.revision

          }

        );

        local = await files.getLocalMedia(id);

      }

      checkAbort(signal);

      if (!record) {

        record = await media.registerMedia({

          id,

          name: job.job.name,

          originalName: job.job.originalName,

          visibility: job.job.visibility,

          ownerScope: normalizeMediaOwnerScope(
            job.job.ownerScope
          ),

          original: result.original

        });

      }

      if (

        record.media.original.sha256 !==

        result.original.sha256

      ) {

        fail(
          "Медиаобъект относится к другому файлу.",
          "ORIGINAL_HASH_MISMATCH"
        );

      }

      record = await media.transitionMediaRecord(

        id,

        MEDIA_STATUS.QUEUED,

        {

          expectedRevision: record.revision,

          processed: result.processed

        }

      );

      await validatePrepared(record, local);

      job = await update(job, {

        phase: UPLOAD_PHASE.PREPARED,

        lastError: null

      });

      return {

        id,

        job,

        media: record,

        ready: true,

        recovered: false

      };

    } catch (error) {

      job = await queue.getUploadJob(id);

      if (job) {

        await update(job, {

          lastError: errorCode(error)

        });

      }

      if (signal?.aborted) throw error;

      return {

        id,

        ready: false,

        code: errorCode(error)

      };

    }

  }

  /* ==============================================
     Collection import
  ============================================== */

  async function importImages(

    input,

    {

      visibility = "private",

      ownerScope = "shared",
       
      mode = "smart",

      requireTransparency = true,

      allowOpaque = false,

      preferredStorageId = null,

      signal,

      duplicatePolicy = defaultDuplicatePolicy,
       
      mediaIds = null,
       
      onProgress = () => {}

    } = {}

  ) {

    return lock(async () => {

      const items = Array.from(input || []);
       
      if (

        mediaIds !== null &&

        (

          !Array.isArray(mediaIds) ||

          mediaIds.length !== items.length ||

          new Set(mediaIds).size !== mediaIds.length ||

          mediaIds.some(id =>

            typeof id !== "string" ||

            !/^media-[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(id)

          )

        )

      ) {

        fail(

          "Некорректные идентификаторы импорта.",

          "INVALID_IMPORT_IDENTITIES"

        );

      }
       
      const staged = [];

      const results = [];

      let failed = 0;
      const seen = new Map();

      const owner = normalizeMediaOwnerScope(ownerScope);
       
      if (!["report", "allow"].includes(duplicatePolicy)) {

        fail(

          "Некорректная политика дубликатов.",

          "INVALID_DUPLICATE_POLICY"

        );

      }
      // Stage the collection before optimization.

      for (let index = 0; index < items.length; index++) {

        checkAbort(signal);

        try {


          // A known identity must be recovered before
          // ordinary duplicate detection.

          if (

            mediaIds &&

            await queue.getUploadJob(mediaIds[index])

          ) {

            const record = await stageFile(

              items[index],

              {

                visibility,

                ownerScope: owner,

                mode,

                requireTransparency,

                allowOpaque,

                preferredStorageId,

                mediaId: mediaIds[index],

                signal

              }

            );

            staged.push({

              index,

              id: record.job.id

            });

            if (

              record.job.phase !==

                UPLOAD_PHASE.AWAITING_FILE

            ) {

              seen.set(

                await calculateImageHash(items[index]),

                { id: record.job.id }

              );

            }

          } else if (duplicatePolicy === "report") {

            const inspection = await detector.inspectFile(

              items[index],

              {

                visibility,

                ownerScope: owner,
                 
                mode,

                requireTransparency,

                signal

              }

            );

            const existing = inspection.recommended;

            const earlier = seen.get(inspection.hash);

            if (existing || earlier) {

              results.push({

                index,

                id: existing?.id || earlier.id,

                ready: false,

                duplicate: true,

                duplicateSource: existing
                  ? "registry"
                  : "collection",

                existingStatus: existing?.status || null,

                hash: inspection.hash,

                code: "DUPLICATE_DETECTED"

              });

              onProgress({

                phase: "staging",

                total: items.length,

                completed: index + 1,

                failed,

                duplicates: results.filter(
                  item => item.duplicate === true
                ).length

              });

              continue;

            }

            const record = await stageFile(

              items[index],

              {

                visibility,

                ownerScope: owner,
                 
                mode,

                requireTransparency,

                allowOpaque,

                preferredStorageId,

                mediaId: mediaIds?.[index],

                signal

              }

            );

            staged.push({

              index,

              id: record.job.id

            });

            if (record.job.phase === UPLOAD_PHASE.STAGED) {

              seen.set(inspection.hash, {

                id: record.job.id

              });

            }

          } else {

            const record = await stageFile(

              items[index],

              {

                visibility,
                 
                ownerScope: owner,
                 
                mode,

                requireTransparency,

                allowOpaque,

                preferredStorageId,

                mediaId: mediaIds?.[index],

                signal

              }

            );

            staged.push({

              index,

              id: record.job.id

            });

          }

        } catch (error) {

          if (signal?.aborted) throw error;

          failed++;

          results.push({

            index,

            ready: false,

            code: errorCode(error)

          });

        }

        onProgress({

          phase: "staging",

          total: items.length,

          completed: index + 1,

          failed

        });

      }

      // Process saved files one at a time.

      let completed = 0;

      for (const item of staged) {

        checkAbort(signal);

        let result;

        try {

          result = await prepare(item.id, { signal });

        } catch (error) {

          if (signal?.aborted) throw error;

          result = {

            id: item.id,

            ready: false,

            code: errorCode(error)

          };

        }

        results.push({

          index: item.index,

          id: item.id,

          ready: result.ready === true,

          code: result.code || null

        });

        if (result.ready) completed++;

        else failed++;

        onProgress({

          phase: "processing",

          total: items.length,

          completed,

          failed,

          remaining:

            items.length - completed - failed -
              results.filter(
                item => item.duplicate === true
              ).length

        });

      }

      return {

        version: IMPORT_ENGINE_VERSION,

        total: items.length,

        completed,

        failed,

        duplicates: results.filter(
          item => item.duplicate === true
        ).length,

        results: results.sort(

          (a, b) => a.index - b.index

        )

      };

    });

  }

  /* ==============================================
     Recover incomplete imports
  ============================================== */

  async function recoverImports({

    signal,

    onProgress = () => {}

  } = {}) {

    return lock(async () => {

          const incomplete =

        typeof queue.listIncompleteUploadJobs === "function"

          ? await queue.listIncompleteUploadJobs()

          : null;

      const ids = incomplete !== null

        ? incomplete.map(record => record.job.id)

        : await queue.listUploadJobIds();

      const results = [];

      for (const id of ids) {

        checkAbort(signal);

        const job = await queue.getUploadJob(id);

        if (!job) continue;

        if (job.job.phase === UPLOAD_PHASE.PREPARED) {

          continue;

        }

        const result = await prepare(id, { signal });

        results.push({

          id,

          ready: result.ready === true,

          code: result.code || null

        });

        onProgress({

          phase: "recovery",

          inspected: results.length

        });

      }

      return {

        total: results.length,

        recovered: results.filter(

          item => item.ready

        ).length,

        failed: results.filter(

          item => !item.ready

        ).length,

        results

      };

    });

  }

  async function prepareUpload(id, options = {}) {

    return lock(() => prepare(id, options));

  }

  return Object.freeze({

    importImages,

    recoverImports,

    prepareUpload

  });

}

export const importEngine = createImportEngine({

  defaultDuplicatePolicy: "report"

});

export const {

  importImages,

  recoverImports,

  prepareUpload

} = importEngine;

export default importEngine;
