
/* ==================================================
   DUAL.
   Hosting Engine — Duplicate Detection
   Version 1.1.1
================================================== */

import {
  calculateImageHash,
  PROCESSING_LIMITS,
  PROCESSING_POLICIES
} from "./processing.js";

import {
  normalizeMediaOwnerScope
} from "./media-model.js";

import mediaRegistry from "./media-registry.js";

import uploadQueue from "./upload-queue.js";

export const DUPLICATE_DETECTION_VERSION = "1.1.1";

export const DUPLICATE_POLICY = Object.freeze({

  REPORT: "report",

  ALLOW: "allow"

});

/* ==============================================
   Validation
============================================== */

function fail(message, code) {

  const error = new Error(message);

  error.code = code;

  throw error;

}

function validateHash(hash) {

  if (

    typeof hash !== "string" ||

    !/^[a-f0-9]{64}$/i.test(hash)

  ) {

    fail(

      "Некорректная контрольная сумма.",

      "INVALID_HASH_QUERY"

    );

  }

  return hash.toLowerCase();

}

function validateOptions({

  visibility,

  mode,

  requireTransparency

}) {

  if (!["private", "public"].includes(visibility)) {

    fail(

      "Некорректная видимость.",

      "INVALID_VISIBILITY"

    );

  }

  if (!Object.hasOwn(PROCESSING_POLICIES, mode)) {

    fail(

      "Некорректный режим обработки.",

      "INVALID_MODE"

    );

  }

  if (typeof requireTransparency !== "boolean") {

    fail(

      "Некорректная политика прозрачности.",

      "INVALID_TRANSPARENCY_POLICY"

    );

  }

}

function checkAbort(signal) {

  if (signal?.aborted) {

    fail(

      "Проверка отменена.",

      "IMPORT_ABORTED"

    );

  }

}

function priority(status) {

  return {

    published: 0,

    queued: 1,

    verifying: 2,

    uploading: 3,

    uncertain: 4,

    local: 5,

    failed: 6

  }[status] ?? 100;

}

/* ==============================================
   Duplicate detector
============================================== */

export function createDuplicateDetector({

  media = mediaRegistry,

  queue = uploadQueue,

  hashFile = calculateImageHash

} = {}) {

  /* ============================================
     Exact hash inspection
  ============================================ */

  async function inspectHash(

    inputHash,

    {

      visibility = "private",

      ownerScope = "shared",

      mode = "smart",

      requireTransparency = true,

      signal

    } = {}

  ) {

    checkAbort(signal);

    const hash = validateHash(inputHash);

    const owner = normalizeMediaOwnerScope(ownerScope);

    validateOptions({

      visibility,

      mode,

      requireTransparency

    });

    const records = await media.findMediaByHash(

      hash,

      {

        visibility,

        ownerScope: owner,

        type: "original"

      }

    );

    checkAbort(signal);

    const matches = [];

    for (const record of records) {

      checkAbort(signal);

      const item = record.media;

      // Never match records across visibility
      // or ownership boundaries.

      if (

        item.visibility !== visibility ||

        normalizeMediaOwnerScope(

          item.ownerScope

        ) !== owner ||

        item.original?.sha256 !== hash

      ) continue;

      const job = await queue.getUploadJob(item.id);

      checkAbort(signal);

      const sameOwner = Boolean(

        job &&

        normalizeMediaOwnerScope(

          job.job.ownerScope

        ) === owner

      );

      const sameMode = job?.job.mode === mode;

      const prepared =

        job?.job.phase === "prepared" &&

        Boolean(item.processed);

      const transparencyCompatible =

        !requireTransparency ||

        item.processed?.hasAlpha === true;

      const reusable = Boolean(

        sameOwner &&

        sameMode &&

        prepared &&

        transparencyCompatible &&

        ["published", "queued"].includes(item.status)

      );

      matches.push({

        id: item.id,

        name: item.name,

        visibility: item.visibility,

        ownerScope: owner,

        status: item.status,

        mode: job?.job.mode ?? null,

        originalHash: hash,

        processedHash:

          item.processed?.sha256 ?? null,

        originalBytes: item.original.size,

        processedBytes:

          item.processed?.size ?? null,

        sameOwner,

        sameMode,

        prepared,

        transparencyCompatible,

        reusable,

        destination: item.destination

          ? {

              storageId: item.destination.storageId,

              path: item.destination.path,

              verifiedAt: item.destination.verifiedAt

            }

          : null

      });

    }

    checkAbort(signal);

    matches.sort((a, b) =>

      Number(b.reusable) - Number(a.reusable) ||

      priority(a.status) - priority(b.status) ||

      a.id.localeCompare(b.id)

    );

    return {

      version: DUPLICATE_DETECTION_VERSION,

      hash,

      visibility,

      ownerScope: owner,

      mode,

      duplicate: matches.length > 0,

      reusable: matches.some(item => item.reusable),

      recommended: matches.find(

        item => item.reusable

      ) ?? null,

      matches

    };

  }

  /* ============================================
     File inspection
  ============================================ */

  async function inspectFile(file, options = {}) {

    checkAbort(options.signal);

    if (

      !(file instanceof Blob) ||

      file.size === 0 ||

      file.size > PROCESSING_LIMITS.inputBytes

    ) {

      fail(

        "Недопустимый размер изображения.",

        "INVALID_IMAGE_SIZE"

      );

    }

    const hash = await hashFile(file);

    checkAbort(options.signal);

    return inspectHash(hash, options);

  }

  /* ============================================
     Public interface
  ============================================ */

  return Object.freeze({

    inspectHash,

    inspectFile

  });

}

/* ==============================================
   Production detector
============================================== */

export const duplicateDetector =

  createDuplicateDetector();

export const {

  inspectHash: inspectDuplicateHash,

  inspectFile: inspectDuplicateFile

} = duplicateDetector;

export default duplicateDetector;
