
/* ==================================================
   DUAL.
   Hosting Engine — Unpublished Import Rollback
   Version 1.0.0
================================================== */

import { remove } from "../../core/storage.js";

import mediaRegistry from "./media-registry.js";
import uploadQueue, {
  withUploadLock
} from "./upload-queue.js";

import uploadRuntime from "./upload-runtime.js";
import localMedia from "./local-media.js";

import {
  calculateImageHash
} from "./processing.js";

import {
  HOSTING_METADATA_PROVIDER
} from "./metadata-storage.js";

export const IMPORT_ROLLBACK_VERSION = "1.0.0";

function fail(message, code) {
  const error = new Error(message);
  error.code = code;
  throw error;
}

function validateEntry(entry) {
  if (
    !entry ||
    typeof entry.id !== "string" ||
    !/^media-[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(entry.id) ||
    !(entry.original instanceof Blob) ||
    !entry.original.size ||
    !["public", "private"].includes(
      entry.visibility
    ) ||
    !["ananel", "milena", "shared"].includes(
      entry.ownerScope
    )
  ) {
    fail(
      "Некорректные данные возврата.",
      "INVALID_IMPORT_ROLLBACK"
    );
  }

  return entry;
}

async function inspect(entry, intents) {
  validateEntry(entry);

  if (intents.has(entry.id)) {
    fail(
      "Для изображения уже выдано разрешение публикации.",
      "PUBLICATION_ALREADY_REQUESTED"
    );
  }

  const job = await uploadQueue.getUploadJob(
    entry.id
  );

  const record =
    await mediaRegistry.getMediaRecord(
      entry.id
    );

  const local = await localMedia.getLocalMedia(
    entry.id
  );

  const hash = await calculateImageHash(
    entry.original
  );

  if (job) {
    if (
      job.job.visibility !== entry.visibility ||
      job.job.ownerScope !== entry.ownerScope ||
      job.job.attempts !== 0
    ) {
      fail(
        "Запись загрузки изменилась.",
        "IMPORT_ROLLBACK_CONFLICT"
      );
    }
  }

  if (record) {
    const image = record.media;

    if (
      !["local", "queued"].includes(image.status) ||
      image.destination !== null ||
      image.visibility !== entry.visibility ||
      image.ownerScope !== entry.ownerScope ||
      image.original.sha256 !== hash
    ) {
      fail(
        "Изображение нельзя безопасно вернуть в черновик.",
        "IMPORT_ROLLBACK_CONFLICT"
      );
    }
  }

  if (local) {
    if (
      !(local.original instanceof Blob) ||
      local.originalHash !== hash ||
      await calculateImageHash(
        local.original
      ) !== hash
    ) {
      fail(
        "Исходные файлы не совпадают.",
        "ORIGINAL_HASH_MISMATCH"
      );
    }
  }

  return {
    id: entry.id,
    job,
    record,
    local
  };
}

async function removeMetadata(
  prefix,
  id,
  revision
) {
  return remove(
    `${prefix}/${id}`,
    {
      scope: "system",
      provider: HOSTING_METADATA_PROVIDER,
      confirmed: true,
      expectedRevision: revision,
      source: "hosting"
    }
  );
}

export async function rollbackUnpublishedImport(
  entries,
  {
    confirmed = false,
    beforeRemoval,
    afterRemoval
  } = {}
) {
  if (confirmed !== true) {
    fail(
      "Возврат требует подтверждения.",
      "CONFIRMATION_REQUIRED"
    );
  }

  if (
    !Array.isArray(entries) ||
    !entries.length ||
    typeof beforeRemoval !== "function" ||
    typeof afterRemoval !== "function"
  ) {
    fail(
      "Некорректная операция возврата.",
      "INVALID_IMPORT_ROLLBACK"
    );
  }

  entries.forEach(validateEntry);

  if (
    new Set(
      entries.map(entry => entry.id)
    ).size !== entries.length
  ) {
    fail(
      "Повторяющиеся идентификаторы.",
      "INVALID_IMPORT_ROLLBACK"
    );
  }

  return withUploadLock(async () => {
    const intents = new Set(
      (
        await uploadRuntime.listPublicationIntents()
      ).map(record => record.intent.id)
    );

    const inspected = [];

    // Validate the complete collection before
    // modifying any Hosting records.

    for (const entry of entries) {
      inspected.push(
        await inspect(entry, intents)
      );
    }

    // Persist rollback state and detach
    // organization metadata first.

    await beforeRemoval();

    // Remove queue jobs before media records.
    // Automatic recovery cannot restart them.

    for (const entry of inspected) {
      if (!entry.job) continue;

      await removeMetadata(
        "hosting/upload-queue",
        entry.id,
        entry.job.revision
      );
    }

    // Registry removal also updates its indexes.

    for (const entry of inspected) {
      if (!entry.record) continue;

      await removeMetadata(
        "hosting/media",
        entry.id,
        entry.record.revision
      );
    }

    // Draft originals remain untouched.

    for (const entry of inspected) {
      if (!entry.local) continue;

      await localMedia.removeLocalMedia(
        entry.id,
        {
          expectedRevision: entry.local.revision,
          confirmed: true
        }
      );
    }

    for (const entry of inspected) {
      if (
        await uploadQueue.getUploadJob(entry.id) ||
        await mediaRegistry.getMediaRecord(entry.id) ||
        await localMedia.getLocalMedia(entry.id)
      ) {
        fail(
          "Возврат не завершён. Исходники сохранены.",
          "IMPORT_ROLLBACK_INCOMPLETE"
        );
      }
    }

    return afterRemoval();
  });
}

export default rollbackUnpublishedImport;
