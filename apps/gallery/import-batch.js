
// ==================================================
// DUAL. — Gallery Import Batch
// Version 1.1.0
// ==================================================

import galleryDrafts from "./drafts.js";
import galleryMedia from "./media.js";
import galleryData from "./data.js";

import {
  rollbackUnpublishedImport
} from "../../engines/hosting/import-rollback.js";

export const GALLERY_IMPORT_BATCH_VERSION = "1.1.0";

const activeRuns = new Map();
const recentErrors = new Map();


// ==================================================
// Validation
// ==================================================

function fail(message, code) {
  const error = new Error(message);
  error.code = code;
  throw error;
}

function errorCode(error) {
  return typeof error?.code === "string"
    ? error.code.slice(0, 120)
    : "IMPORT_BATCH_FAILED";
}

function checkAbort(signal) {
  if (signal?.aborted) {
    throw new DOMException(
      "Обработка приостановлена.",
      "AbortError"
    );
  }
}

function validateProfile(profileId) {
  if (!["ananel", "milena"].includes(profileId)) {
    fail(
      "Пространство недоступно.",
      "INVALID_PROFILE"
    );
  }

  return profileId;
}

function validateBatchId(id) {
  if (
    typeof id !== "string" ||
    !/^draft-[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(id)
  ) {
    fail(
      "Некорректный ID операции.",
      "INVALID_BATCH_ID"
    );
  }

  return id;
}

function key(id, profileId) {
  validateProfile(profileId);
  validateBatchId(id);

  return `${profileId}/${id}`;
}

function requireConfirmation(confirmed) {
  if (confirmed !== true) {
    fail(
      "Необходимо подтверждение.",
      "CONFIRMATION_REQUIRED"
    );
  }
}


// ==================================================
// Cross-tab coordination
// ==================================================

async function withBatchLock(id, operation) {
  validateBatchId(id);

  if (!navigator.locks?.request) {
    fail(
      "Безопасная обработка недоступна.",
      "BATCH_LOCK_UNAVAILABLE"
    );
  }

  return navigator.locks.request(
    `dual:gallery:batch:${id}`,
    {
      mode: "exclusive",
      ifAvailable: true
    },
    async lock => {
      if (!lock) {
        fail(
          "Операция выполняется в другой вкладке.",
          "BATCH_LOCK_BUSY"
        );
      }

      return operation();
    }
  );
}


// ==================================================
// Persistent state
// ==================================================

async function requireBatch(id, profileId) {
  const record = await galleryDrafts.getDraft(
    id,
    { profileId }
  );

  if (!record?.batch) {
    fail(
      "Операция импорта недоступна.",
      "IMPORT_BATCH_NOT_FOUND"
    );
  }

  return record;
}

function requireProcessingAvailable(record) {
  if (record.batch.rollbackStartedAt) {
    fail(
      "Сначала завершите возврат в черновик.",
      "IMPORT_ROLLBACK_PENDING"
    );
  }

  if (record.batch.sourcesReleasedAt) {
    fail(
      "Исходники операции уже освобождены.",
      "BATCH_SOURCES_RELEASED"
    );
  }
}

function completed(item) {
  return ["ready", "skipped"].includes(
    item.state
  );
}

export function getBatchSummary(batch) {
  const items = batch.items;

  const ready = items.filter(
    item => item.state === "ready"
  );

  const skipped = items.filter(
    item => item.state === "skipped"
  ).length;

  return {
    total: items.length,

    ready: ready.length,

    skipped,

    pending: items.filter(
      item => item.state === "pending"
    ).length,

    duplicates: items.filter(
      item => item.state === "duplicate"
    ).length,

    failed: items.filter(
      item => item.state === "error"
    ).length,

    complete: items.every(completed),

    rollbackPending:
      Boolean(batch.rollbackStartedAt),

    sourcesReleased:
      Boolean(batch.sourcesReleasedAt),

    mediaIds: [...new Set(
      ready.map(item => item.resultMediaId)
        .filter(Boolean)
    )],

    originalBytes: items.reduce(
      (sum, item) => sum + item.originalBytes,
      0
    )
  };
}


// ==================================================
// Freeze the import destination and settings
// ==================================================

export async function beginImportBatch(
  payload,
  { confirmedDuplicate = false } = {}
) {
  const {
    profileId,
    draftId,
    draftRevision,
    folderId,
    visibility,
    ownerScope,
    itemIds,
    names,
    settings
  } = payload;

  validateProfile(profileId);
  validateBatchId(draftId);

  return withBatchLock(draftId, async () => {
    const effective =
      await galleryMedia.resolveImportContext({
        profileId,
        folderId,
        visibility,

        overrides: {
          import: {
            namingMode: settings.namingMode,

            duplicatePolicy:
              settings.duplicatePolicy,

            autoCopyAfterUpload:
              settings.autoCopyAfterUpload
          },

          processing: {
            mode: settings.mode,

            preserveTransparency:
              settings.preserveTransparency
          }
        }
      });

    if (
      effective.ownerScope !== ownerScope ||
      effective.visibility !== visibility
    ) {
      fail(
        "Назначение импорта изменилось.",
        "IMPORT_DESTINATION_CHANGED"
      );
    }

    return galleryDrafts.beginBatch(
      draftId,
      {
        profileId,

        expectedRevision: draftRevision,

        folderId,

        visibility,

        ownerScope,

        itemIds,

        names,

        settings: effective.settings,

        confirmedDuplicate
      }
    );
  });
}


// ==================================================
// Runtime information
// ==================================================

export function getBatchRuntime(id, profileId) {
  const runtimeKey = key(id, profileId);

  const run = activeRuns.get(runtimeKey);

  return {
    running: Boolean(run),

    stopping:
      run?.controller.signal.aborted === true,

    currentItemId:
      run?.currentItemId ?? null,

    progress: run?.progress
      ? { ...run.progress }
      : null,

    lastError:
      recentErrors.get(runtimeKey) ?? null
  };
}

function rememberError(runtimeKey, error) {
  recentErrors.set(runtimeKey, {
    code: errorCode(error),

    message:
      error?.message ||
      "Не удалось обработать коллекцию."
  });

  while (recentErrors.size > 100) {
    recentErrors.delete(
      recentErrors.keys().next().value
    );
  }
}


// ==================================================
// Process or recover one photograph
// ==================================================

async function processItem(
  record,
  entry,
  source,
  run
) {
  const batch = record.batch;
  const signal = run.controller.signal;

  checkAbort(signal);

  if (!source?.file) {
    fail(
      "Исходная фотография недоступна.",
      "BATCH_SOURCE_MISSING"
    );
  }

  // Reuse an explicitly selected existing image.

  if (entry.choice === "reuse") {
    if (!entry.resultMediaId) {
      fail(
        "Дубликат недоступен.",
        "DUPLICATE_NOT_FOUND"
      );
    }

    const attachment =
      await galleryMedia.attachMedia(
        entry.resultMediaId,
        {
          profileId: batch.profileId,

          folderId: batch.folderId,

          visibility: batch.visibility,

          name: entry.name,

          signal
        }
      );

    if (attachment.archived) {
      return {
        state: "duplicate",

        code: "GALLERY_IMAGE_ARCHIVED"
      };
    }

    return {
      state: "ready",

      resultMediaId: entry.resultMediaId,

      code: attachment.alreadyAttached
        ? "ALREADY_ATTACHED"
        : "DUPLICATE_REUSED"
    };
  }

  const overrides =
    structuredClone(batch.overrides);

  if (entry.choice === "allow") {
    overrides.import.duplicatePolicy = "allow";
  }

  const imported =
    await galleryMedia.importImages(
      [source.file],
      {
        profileId: batch.profileId,

        folderId: batch.folderId,

        visibility: batch.visibility,

        expectedOwnerScope: batch.ownerScope,

        overrides,

        names: [entry.name],

        mediaIds: [entry.mediaId],

        confirmedDuplicate:
          entry.choice === "allow" ||
          batch.confirmedDuplicate,

        signal,

        onProgress: progress => {
          run.progress = {
            phase: progress.phase,

            completed:
              progress.completed ?? 0,

            total:
              progress.total ?? 1
          };
        }
      }
    );

  const result = imported.results[0];

  if (!result) {
    fail(
      "Движок не вернул результат обработки.",
      "IMPORT_RESULT_MISSING"
    );
  }

  if (result.skipped) {
    return {
      state: "skipped",

      resultMediaId: result.id ?? null,

      code: "DUPLICATE_SKIPPED"
    };
  }

  if (
    !result.archived &&
    !result.requiresAttachment &&
    (result.ready || result.reused) &&
    (result.attached || result.alreadyAttached)
  ) {
    return {
      state: "ready",

      resultMediaId: result.id,

      code: result.reused
        ? "DUPLICATE_REUSED"
        : result.alreadyAttached
          ? "ALREADY_ATTACHED"
          : null
    };
  }

  if (result.duplicate && result.id) {
    return {
      state: "duplicate",

      resultMediaId: result.id,

      code:
        result.attachmentError?.code ||
        result.code ||
        "DUPLICATE_DETECTED"
    };
  }

  return {
    state: "error",

    resultMediaId:
      result.id ?? entry.resultMediaId,

    code:
      result.attachmentError?.code ||
      (
        result.archived
          ? "GALLERY_IMAGE_ARCHIVED"
          : result.code || "IMPORT_FAILED"
      )
  };
}


// ==================================================
// Persistent batch execution
// ==================================================

async function executeBatch(
  id,
  profileId,
  run,
  retryErrors
) {
  const signal = run.controller.signal;

  let record = await requireBatch(
    id,
    profileId
  );

  if (record.batch.rollbackStartedAt) {
    requireProcessingAvailable(record);
  }

  if (getBatchSummary(record.batch).complete) {
    return record;
  }

  requireProcessingAvailable(record);

  checkAbort(signal);

  const restored = await galleryDrafts.loadDraft(
    id,
    { profileId, signal }
  );

  record = restored.draft;

  if (!record.batch) {
    fail(
      "Операция больше недоступна.",
      "IMPORT_BATCH_NOT_FOUND"
    );
  }

  requireProcessingAvailable(record);

  const sources = new Map(
    restored.items.map(item => [item.id, item])
  );

  const selected = record.batch.items.filter(
    item =>
      item.state === "pending" ||
      (
        retryErrors &&
        item.state === "error"
      )
  );

  for (const original of selected) {
    checkAbort(signal);

    const entry = record.batch.items.find(
      item => item.itemId === original.itemId
    );

    if (!entry || completed(entry)) continue;

    run.currentItemId = entry.itemId;

    run.progress = {
      phase: "staging"
    };

    let outcome;

    try {
      outcome = await processItem(
        record,
        entry,
        sources.get(entry.itemId),
        run
      );

    } catch (error) {
      if (
        signal.aborted ||
        error?.name === "AbortError" ||
        error?.code === "IMPORT_ABORTED"
      ) {
        break;
      }

      outcome = {
        state: "error",

        code: errorCode(error)
      };
    }

    // Preserve confirmed results even when
    // a pause is requested immediately afterwards.

    record = await galleryDrafts.updateBatchItem(
      id,

      entry.itemId,

      outcome,

      {
        profileId,

        expectedRevision: record.revision
      }
    );

    run.currentItemId = null;
    run.progress = null;

    if (signal.aborted) break;
  }

  return record;
}

export function runImportBatch(
  id,
  {
    profileId,
    retryErrors = false
  } = {}
) {
  const runtimeKey = key(id, profileId);

  const existing = activeRuns.get(runtimeKey);

  if (existing) return existing.task;

  recentErrors.delete(runtimeKey);

  const run = {
    controller: new AbortController(),

    currentItemId: null,

    progress: null,

    task: null
  };

  activeRuns.set(runtimeKey, run);

  run.task = withBatchLock(
    id,

    () => executeBatch(
      id,
      profileId,
      run,
      retryErrors
    )

  ).catch(error => {
    if (
      !run.controller.signal.aborted &&
      error?.name !== "AbortError"
    ) {
      rememberError(runtimeKey, error);
    }

    return null;

  }).finally(() => {
    if (activeRuns.get(runtimeKey) === run) {
      activeRuns.delete(runtimeKey);
    }
  });

  return run.task;
}

export function pauseImportBatch(
  id,
  { profileId } = {}
) {
  const run = activeRuns.get(
    key(id, profileId)
  );

  if (!run) return false;

  run.controller.abort();

  return true;
}


// ==================================================
// Duplicate decisions
// ==================================================

export async function decideBatchDuplicate(
  id,
  itemId,
  decision,
  {
    profileId,
    confirmed = false
  } = {}
) {
  key(id, profileId);

  requireConfirmation(confirmed);

  if (
    !["reuse", "skip", "allow"].includes(
      decision
    )
  ) {
    fail(
      "Некорректное решение для дубликата.",
      "INVALID_DUPLICATE_DECISION"
    );
  }

  const record = await withBatchLock(
    id,

    async () => {
      const current =
        await requireBatch(id, profileId);

      requireProcessingAvailable(current);

      const entry = current.batch.items.find(
        item => item.itemId === itemId
      );

      if (
        !entry ||
        !entry.resultMediaId ||
        !(
          entry.state === "duplicate" ||
          (
            entry.state === "error" &&
            entry.choice === "reuse"
          )
        )
      ) {
        fail(
          "Решение для этой фотографии недоступно.",
          "DUPLICATE_DECISION_UNAVAILABLE"
        );
      }

      const changes = decision === "skip"
        ? {
            state: "skipped",

            code: "DUPLICATE_SKIPPED"
          }
        : {
            state: "pending",

            choice: decision,

            code: null
          };

      return galleryDrafts.updateBatchItem(
        id,

        itemId,

        changes,

        {
          profileId,

          expectedRevision: current.revision
        }
      );
    }
  );

  if (decision !== "skip") {
    void runImportBatch(
      id,
      { profileId }
    );
  }

  return record;
}


// ==================================================
// Publication — operation-level authorization
// ==================================================

export async function publishImportBatch(
  id,
  ids,
  {
    profileId,
    confirmed = false
  } = {}
) {
  key(id, profileId);

  requireConfirmation(confirmed);

  if (!Array.isArray(ids) || !ids.length) {
    fail(
      "Выберите фотографии для публикации.",
      "INVALID_UPLOAD_LIST"
    );
  }

  const requested = [...new Set(ids)];

  return withBatchLock(id, async () => {
    const record =
      await requireBatch(id, profileId);

    requireProcessingAvailable(record);

    const summary =
      getBatchSummary(record.batch);

    if (!summary.complete) {
      fail(
        "Сначала завершите обработку коллекции.",
        "IMPORT_BATCH_INCOMPLETE"
      );
    }

    if (
      requested.some(
        mediaId =>
          !summary.mediaIds.includes(mediaId)
      )
    ) {
      fail(
        "Изображение не входит в операцию.",
        "INVALID_UPLOAD_LIST"
      );
    }

    return galleryMedia.requestPublication(
      requested,
      {
        profileId,

        confirmed: true,

        retryFailed: true
      }
    );
  });
}


// ==================================================
// Rollback eligibility
// ==================================================

function getOwnedMediaIds(batch) {
  return new Set(
    batch.items.map(
      item => item.mediaId
    )
  );
}

function requireRollbackAvailable(record) {
  const batch = record.batch;

  if (
    batch.sourcesReleasedAt ||
    batch.autoCopyAttemptedAt ||
    !record.items.length
  ) {
    fail(
      "Возврат в черновик недоступен.",
      "IMPORT_ROLLBACK_UNAVAILABLE"
    );
  }

  const ownedIds = getOwnedMediaIds(batch);

  // Existing images may belong to independent
  // imports. Do not modify their organization
  // without an explicit attachment history.

  const reusedExternalImage = batch.items.some(
    item =>
      item.resultMediaId &&
      !ownedIds.has(item.resultMediaId) &&
      (
        item.state === "ready" ||
        item.choice === "reuse" ||
        item.code === "DUPLICATE_REUSED"
      )
  );

  if (reusedExternalImage) {
    fail(
      "Операция использует существующие изображения. " +
      "Безопасный автоматический возврат недоступен.",
      "IMPORT_ROLLBACK_REUSED_MEDIA"
    );
  }
}

async function verifyOtherBatches(record) {
  const ownedIds =
    getOwnedMediaIds(record.batch);

  for (const profileId of [
    "ananel",
    "milena"
  ]) {
    const records =
      await galleryDrafts.listDrafts({
        profileId
      });

    for (const other of records) {
      if (
        other.id === record.id ||
        !other.batch
      ) {
        continue;
      }

      if (
        other.batch.items.some(item =>
          ownedIds.has(item.mediaId) ||
          ownedIds.has(item.resultMediaId)
        )
      ) {
        fail(
          "Изображение используется другой операцией импорта.",
          "IMPORT_ROLLBACK_DEPENDENCIES"
        );
      }
    }
  }
}


// ==================================================
// Return to editable draft
// ==================================================

export async function returnImportToDraft(
  id,
  {
    profileId,
    confirmed = false
  } = {}
) {
  const runtimeKey = key(id, profileId);

  requireConfirmation(confirmed);

  if (activeRuns.has(runtimeKey)) {
    fail(
      "Сначала приостановите обработку.",
      "IMPORT_BATCH_RUNNING"
    );
  }

  return withBatchLock(id, async () => {
    let record =
      await requireBatch(id, profileId);

    requireRollbackAvailable(record);

    // Read and validate all originals before
    // modifying the technical import records.

    const restored =
      await galleryDrafts.loadDraft(
        id,
        { profileId }
      );

    record = restored.draft;

    requireRollbackAvailable(record);

    const batch = record.batch;

    const sources = new Map(
      restored.items.map(item => [
        item.id,
        item
      ])
    );

    const entries = [];

    const organizationEntries = [];

    for (const item of batch.items) {
      const source = sources.get(
        item.itemId
      );

      if (
        !(source?.file instanceof Blob) ||
        source.file.size !== item.originalBytes
      ) {
        fail(
          "Исходник недоступен. Возврат отменён.",
          "BATCH_SOURCE_MISSING"
        );
      }

      entries.push({
        id: item.mediaId,

        original: source.file,

        ownerScope: batch.ownerScope,

        visibility: batch.visibility
      });

      organizationEntries.push({
        id: item.mediaId,

        ownerScope: batch.ownerScope,

        folderId: batch.folderId,

        name: item.name,

        createdAfter: batch.createdAt
      });
    }

    // The Hosting lock protects the rollback
    // against concurrent publication requests.

    const result =
      await rollbackUnpublishedImport(
        entries,
        {
          confirmed: true,

          beforeRemoval: async () => {
            await verifyOtherBatches(record);

            await galleryData.initialize();

            // Preserve the rollback marker
            // before changing separate stores.

            record =
              await galleryDrafts.beginBatchRollback(
                id,
                {
                  profileId,

                  expectedRevision:
                    record.revision,

                  confirmed: true
                }
              );

            // Remove only organization records
            // belonging to this import.

            await galleryData.detachUnpublishedImport(
              organizationEntries,
              {
                profileId,

                confirmed: true
              }
            );
          },

          afterRemoval: async () => {
            // Unlock only after Hosting has
            // verified the complete removal.

            return galleryDrafts.finishBatchRollback(
              id,
              {
                profileId,

                expectedRevision:
                  record.revision,

                confirmed: true
              }
            );
          }
        }
      );

    recentErrors.delete(runtimeKey);

    return result;
  });
}


// ==================================================
// Explicit source cleanup
// ==================================================

export async function releaseImportSources(
  id,
  {
    profileId,
    confirmed = false
  } = {}
) {
  key(id, profileId);

  requireConfirmation(confirmed);

  return withBatchLock(id, async () => {
    const record =
      await requireBatch(id, profileId);

    if (record.batch.rollbackStartedAt) {
      fail(
        "Выполняется возврат в черновик.",
        "IMPORT_ROLLBACK_PENDING"
      );
    }

    if (record.batch.sourcesReleasedAt) {
      return record;
    }

    const summary =
      getBatchSummary(record.batch);

    if (!summary.complete) {
      fail(
        "Обработка ещё не завершена.",
        "IMPORT_BATCH_INCOMPLETE"
      );
    }

    // Do not release draft originals while
    // results are available only locally.

    for (const mediaId of summary.mediaIds) {
      const image = await galleryMedia.getImage(
        mediaId,
        { profileId }
      );

      if (
        !image ||
        image.missing ||
        !image.processed ||
        image.status !== "published"
      ) {
        fail(
          "Публикация не завершена. Исходники сохранены.",
          "BATCH_PUBLICATION_INCOMPLETE"
        );
      }

      if (
        image.visibility === "public" &&
        !image.publicLinkAvailable
      ) {
        fail(
          "Публичная ссылка не подтверждена.",
          "VERIFIED_PUBLIC_LINK_REQUIRED"
        );
      }
    }

    return galleryDrafts.releaseBatchSources(
      id,
      {
        profileId,

        expectedRevision: record.revision,

        confirmed: true
      }
    );
  });
}


// ==================================================
// Public interface
// ==================================================

export default Object.freeze({
  version: GALLERY_IMPORT_BATCH_VERSION,

  beginImportBatch,

  getBatchSummary,

  getBatchRuntime,

  runImportBatch,

  pauseImportBatch,

  decideBatchDuplicate,

  publishImportBatch,

  returnImportToDraft,

  releaseImportSources
});
