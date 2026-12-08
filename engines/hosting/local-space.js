
/* ==================================================
   DUAL.
   Hosting Engine — Local Space Management
   Version 1.1.0
================================================== */

import localMedia from "./local-media.js";

import mediaRegistry from "./media-registry.js";

import {
  withUploadLock
} from "./upload-queue.js";

import {
  calculateImageHash
} from "./processing.js";

import {
  calculateGitBlobSHA
} from "./upload-engine.js";

import {
  verifyGitHubStorage,
  inspectRemoteFile,
  verifyPublicImage
} from "./github-provider.js";

import {
  getConnectivityState
} from "../../core/connectivity.js";

export const LOCAL_SPACE_VERSION = "1.1.0";

function fail(message, code) {

  const error = new Error(message);

  error.code = code;

  throw error;

}

function bytes(value) {

  return value instanceof Blob ? value.size : 0;

}

function checkAbort(signal) {

  if (signal?.aborted) {

    fail(
      "Операция отменена.",
      "LOCAL_SPACE_ABORTED"
    );

  }

}

export function createLocalSpaceManager({

  files = localMedia,

  media = mediaRegistry,

  lock = withUploadLock,

  verifyStorage = verifyGitHubStorage,

  inspect = inspectRemoteFile,

  verifyPublic = verifyPublicImage,

  permitted = () =>
    getConnectivityState().remoteOperationsPermitted === true

} = {}) {

  /* ==============================================
     Local usage inspection
  ============================================== */

  async function getLocalSpaceUsage({

    signal,

    onProgress = () => {}

  } = {}) {

    const ids = await files.listLocalMediaIds();

    const result = {

      version: LOCAL_SPACE_VERSION,

      total: 0,

      originalBytes: 0,

      processedBytes: 0,

      totalBytes: 0,

      protectedBytes: 0,

      potentiallyReclaimableBytes: 0,

      reclaimableProcessedBytes: 0,

      reclaimableOriginalBytes: 0,

      publishedCount: 0,

      protectedCount: 0,

      browserUsage: null,

      browserQuota: null,

      persistent: null

    };

    for (const id of ids) {

      checkAbort(signal);

      const local = await files.getLocalMedia(id);

      if (!local) continue;

      const record = await media.getMediaRecord(id);

      const originalBytes = bytes(local.original);

      const processedBytes = bytes(local.processed);

      const totalBytes = originalBytes + processedBytes;

      result.total++;

      result.originalBytes += originalBytes;

      result.processedBytes += processedBytes;

      result.totalBytes += totalBytes;

      if (

        record?.media.status === "published" &&

        record.media.destination?.sha &&

        record.media.destination?.verifiedAt

      ) {

        result.publishedCount++;

        result.potentiallyReclaimableBytes += totalBytes;

        result.reclaimableProcessedBytes += processedBytes;

        result.reclaimableOriginalBytes += originalBytes;

      } else {

        result.protectedCount++;

        result.protectedBytes += totalBytes;

      }

      onProgress({

        inspected: result.total,

        total: ids.length

      });

      if (result.total % 32 === 0) {

        await new Promise(resolve => setTimeout(resolve, 0));

      }

    }

    try {

      const estimate = await navigator.storage?.estimate?.();

      result.browserUsage = estimate?.usage ?? null;

      result.browserQuota = estimate?.quota ?? null;

      result.persistent =
        await navigator.storage?.persisted?.() ?? null;

    } catch {

      // Browser estimates are optional.

    }

    return result;

  }

  /* ==============================================
     Verify published copy before local removal

     discardOriginal = false:
     Release processed copy, preserve original.

     discardOriginal = true:
     Release both local copies.
  ============================================== */

  async function releasePublishedLocalMedia(

    id,

    {

      confirmed = false,

      discardOriginal = false,

      expectedRevision,

      signal

    } = {}

  ) {

    if (confirmed !== true) {

      fail(

        "Очистка требует подтверждения.",

        "CONFIRMATION_REQUIRED"

      );

    }

    if (typeof discardOriginal !== "boolean") {

      fail(

        "Некорректный режим очистки.",

        "INVALID_CLEANUP_MODE"

      );

    }

    if (

      !Number.isSafeInteger(expectedRevision) ||

      expectedRevision < 1

    ) {

      fail(

        "Необходима текущая ревизия.",

        "REVISION_REQUIRED"

      );

    }

    return lock(async () => {

      checkAbort(signal);

      const record = await media.getMediaRecord(id);

      const item = record?.media;

      if (

        item?.status !== "published" ||

        !item.destination?.sha ||

        !item.destination?.verifiedAt ||

        !item.processed

      ) {

        fail(

          "Неопубликованные файлы защищены от очистки.",

          "LOCAL_MEDIA_PROTECTED"

        );

      }

      const local = await files.getLocalMedia(id);

      if (!local) {

        return {

          id,

          removed: false,

          alreadyAbsent: true,

          releasedBytes: 0

        };

      }

      if (local.revision !== expectedRevision) {

        fail(

          "Локальная запись изменилась.",

          "LOCAL_REVISION_CONFLICT"

        );

      }

      /* ==========================================
         Original integrity
      ========================================== */

      if (

        !(local.original instanceof Blob) ||

        local.original.size !== item.original.size ||

        local.originalHash !== item.original.sha256 ||

        await calculateImageHash(local.original) !==
          item.original.sha256

      ) {

        fail(

          "Целостность оригинала не подтверждена.",

          "ORIGINAL_HASH_MISMATCH"

        );

      }

      /* ==========================================
         Processed copy integrity
      ========================================== */

      if (local.processed instanceof Blob) {

        if (

          local.processed.size !== item.processed.size ||

          local.processedHash !== item.processed.sha256 ||

          await calculateImageHash(local.processed) !==
            item.processed.sha256 ||

          await calculateGitBlobSHA(local.processed) !==
            item.destination.sha

        ) {

          fail(

            "Целостность локальной копии не подтверждена.",

            "LOCAL_MEDIA_INTEGRITY_FAILED"

          );

        }

      } else {

        if (

          local.processed !== null ||

          local.processedHash !== null ||

          local.processedMetadata !== null

        ) {

          fail(

            "Некорректное состояние локальной копии.",

            "LOCAL_MEDIA_INTEGRITY_FAILED"

          );

        }

        if (!discardOriginal) {

          return {

            id,

            removed: false,

            alreadyAbsent: true,

            releasedBytes: 0,

            revision: local.revision,

            originalDiscarded: false,

            originalRetained: true

          };

        }

      }

      /* ==========================================
         Remote verification
      ========================================== */

      checkAbort(signal);

      if (!permitted()) {

        fail(

          "Для проверки удалённой копии требуется интернет.",

          "REMOTE_DEFERRED"

        );

      }

      const destination = item.destination;

      const state = await verifyStorage(

        destination.storageId

      );

      if (state?.status !== "verified") {

        fail(

          "Хранилище не подтверждено.",

          "PROVIDER_NOT_VERIFIED"

        );

      }

      const remote = await inspect(

        destination.storageId,

        destination.path

      );

      if (

        !remote ||

        remote.sha !== destination.sha ||

        remote.size !== item.processed.size

      ) {

        fail(

          "Удалённая копия не соответствует реестру.",

          "REMOTE_CONTENT_MISMATCH"

        );

      }

      if (item.visibility === "public") {

        const verified = await verifyPublic(

          destination.storageId,

          destination.path,

          {

            expectedSha: destination.sha,

            expectedSize: item.processed.size

          }

        );

        if (

          verified?.verified !== true ||

          verified.sha !== destination.sha ||

          verified.size !== item.processed.size

        ) {

          fail(

            "Публичная копия не подтверждена.",

            "PUBLIC_VERIFICATION_FAILED"

          );

        }

      }

      /* ==========================================
         Final state verification
      ========================================== */

      checkAbort(signal);

      if (!permitted()) {

        fail(

          "Подключение изменилось.",

          "REMOTE_DEFERRED"

        );

      }

      const current = await media.getMediaRecord(id);

      if (

        current?.revision !== record.revision ||

        current.media.status !== "published"

      ) {

        fail(

          "Запись изображения изменилась.",

          "MEDIA_REVISION_CONFLICT"

        );

      }

      const originalBytes = bytes(local.original);

      const processedBytes = bytes(local.processed);

      let removed;

      let releasedBytes;

      let revision = null;

      checkAbort(signal);

      if (!permitted()) {

        fail(

          "Подключение изменилось.",

          "REMOTE_DEFERRED"

        );

      }

      /* ==========================================
         Atomic local cleanup
      ========================================== */

      if (discardOriginal) {

        removed = await files.removeLocalMedia(id, {

          expectedRevision: local.revision,

          confirmed: true

        });

        releasedBytes = removed

          ? originalBytes + processedBytes

          : 0;

      } else {

        const result = await files.removeProcessed(id, {

          expectedRevision: local.revision,

          confirmed: true

        });

        removed = result.removed;

        releasedBytes = result.releasedBytes;

        revision = result.revision;

      }

      return {

        id,

        removed,

        alreadyAbsent: false,

        releasedBytes,

        originalBytes,

        processedBytes,

        revision,

        originalDiscarded: removed && discardOriginal,

        originalRetained: !discardOriginal,

        destination: {

          storageId: destination.storageId,

          path: destination.path

        }

      };

    });

  }

  return Object.freeze({

    getLocalSpaceUsage,

    releasePublishedLocalMedia

  });

}

export const localSpaceManager = createLocalSpaceManager();

export const {

  getLocalSpaceUsage,

  releasePublishedLocalMedia

} = localSpaceManager;

export default localSpaceManager;
