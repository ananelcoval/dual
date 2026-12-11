
/* ==================================================
   DUAL.
   Hosting Engine — Media Service
   Version 1.2.0
================================================== */

import {
  getConnectivityState
} from "../../core/connectivity.js";

import mediaRegistry
  from "./media-registry.js";

import localMedia
  from "./local-media.js";

import uploadQueue
  from "./upload-queue.js";

import importEngine
  from "./import-engine.js";

import uploadEngine
  from "./upload-engine.js";

import uploadRuntime
  from "./upload-runtime.js";

import {

  normalizeMediaOwnerScope,

  canAccessMediaFromScope

} from "./media-model.js";

import {
  calculateImageHash
} from "./processing.js";

export const MEDIA_SERVICE_VERSION = "1.2.0";

/* ==================================================
   Validation
================================================== */

export class MediaServiceError extends Error {

  constructor(message, code) {

    super(message);

    this.name = "MediaServiceError";

    this.code = code;

  }

}

function fail(message, code) {

  throw new MediaServiceError(message, code);

}

function validateId(id) {

  if (

    typeof id !== "string" ||

    !/^media-[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(id)

  ) {

    fail(

      "Некорректный ID изображения.",

      "INVALID_MEDIA_ID"

    );

  }

  return id;

}

function requireConfirmation(confirmed) {

  if (confirmed !== true) {

    fail(

      "Операция требует подтверждения.",

      "CONFIRMATION_REQUIRED"

    );

  }

}

function checkAbort(signal) {

  if (signal?.aborted) {

    throw new DOMException(

      "Операция отменена.",

      "AbortError"

    );

  }

}

/* ==================================================
   Stable media references
================================================== */

export function createMediaReference(id) {

  return `media:${validateId(id)}`;

}

export function parseMediaReference(reference) {

  if (

    typeof reference !== "string" ||

    !reference.startsWith("media:")

  ) {

    fail(

      "Некорректная ссылка на изображение.",

      "INVALID_MEDIA_REFERENCE"

    );

  }

  return validateId(reference.slice(6));

}

/* ==================================================
   Service factory
================================================== */

export function createMediaService({

  registry = mediaRegistry,

  files = localMedia,

  queue = uploadQueue,

  importer = importEngine,

  uploader = uploadEngine,

  runtime = uploadRuntime,

  hash = calculateImageHash,

  remotePermitted = () =>

    getConnectivityState()
      .remoteOperationsPermitted === true

} = {}) {

  /* ==============================================
     Metadata
  ============================================== */

  async function getMedia(id, {

    scope = null

  } = {}) {

    validateId(id);

    const accessScope = scope === null

      ? null

      : normalizeMediaOwnerScope(scope);

    const record = await registry.getMediaRecord(id);

    if (

      !record ||

      (

        accessScope !== null &&

        !canAccessMediaFromScope(

          record.media,

          accessScope

        )

      )

    ) {

      return null;

    }

    return record;

  }

  async function listMedia(options = {}) {

    return registry.listMediaRecords(options);

  }

  async function getMediaState(id, {

    scope = null

  } = {}) {

    const record = await getMedia(id, { scope });

    if (!record) return null;

    const job = await queue.getUploadJob(id);

    const publication =

      record.media.status === "published"

        ? await uploader.getPublishedImage(id)

        : null;

    return {

      id,

      reference: createMediaReference(id),

      media: record.media,

      revision: record.revision,

      job: job?.job ?? null,

      jobRevision: job?.revision ?? null,

      publication,

      published:

        record.media.status === "published"

    };

  }

  /* ==============================================
     Import
  ============================================== */

  async function importImages(input, {

    visibility = "private",
     
    ownerScope = "shared",
     
    mode = "smart",

    requireTransparency = true,

    allowOpaque = false,

    preferredStorageId = null,

    duplicatePolicy = "report",

    confirmedDuplicate = false,
     
    mediaIds = null,
     
    signal,

    onProgress = () => {}

  } = {}) {

    checkAbort(signal);

    if (!["public", "private"].includes(visibility)) {

      fail(

        "Некорректная видимость изображения.",

        "INVALID_VISIBILITY"

      );

    }

    if (!["report", "allow"].includes(duplicatePolicy)) {

      fail(

        "Некорректная политика дубликатов.",

        "INVALID_DUPLICATE_POLICY"

      );

    }

    if (duplicatePolicy === "allow") {

      requireConfirmation(confirmedDuplicate);

    }

    if (allowOpaque === true) {

      fail(

        "Подтвердите отсутствие прозрачности после импорта.",

        "TRANSPARENCY_CONFIRMATION_REQUIRED"

      );

    }

    const items = Array.from(input || []);

    if (!items.length) {

      fail(

        "Выберите изображения.",

        "EMPTY_IMPORT"

      );

    }

    const result = await importer.importImages(

      items,

      {

        visibility,
         
        ownerScope: normalizeMediaOwnerScope(ownerScope),
         
        mode,

        requireTransparency,

        allowOpaque: false,

        preferredStorageId,

        duplicatePolicy,
         
        mediaIds,
         
        signal,

        onProgress

      }

    );

    return {

      ...result,

      results: result.results.map(item => ({

        ...item,

        reference: item.id

          ? createMediaReference(item.id)

          : null

      }))

    };

  }

  async function recoverImports(options = {}) {

    return importer.recoverImports(options);

  }

  async function prepareImage(id, options = {}) {

    validateId(id);

    return importer.prepareUpload(id, options);

  }

  /* ==============================================
     Local binary access
  ============================================== */

  async function getLocalImage(id, {

    variant = "preview",

    verifyIntegrity = true,
     
    scope = null,
     
    signal

  } = {}) {

    validateId(id);

    checkAbort(signal);

    if (

      !["preview", "original", "processed"]

        .includes(variant)

    ) {

      fail(

        "Неизвестный вариант изображения.",

        "INVALID_MEDIA_VARIANT"

      );

    }

    const record = await getMedia(id, { scope });

    if (!record) return null;

    const item = record.media;

    const local = await files.getLocalMedia(id);

    checkAbort(signal);

    if (!local) return null;

    let selectedVariant = variant;

    if (variant === "preview") {

      selectedVariant =

        local.processed instanceof Blob

          ? "processed"

          : "original";

    }

    const blob = local[selectedVariant];

    const metadata = item[selectedVariant];

    if (!(blob instanceof Blob)) {

      return null;

    }

    if (

      !metadata ||

      blob.size !== metadata.size ||

      blob.type !== metadata.mimeType ||

      local[`${selectedVariant}Hash`] !==

        metadata.sha256

    ) {

      fail(

        "Локальное изображение не соответствует реестру.",

        "LOCAL_MEDIA_INTEGRITY_FAILED"

      );

    }

    if (

      verifyIntegrity &&

      await hash(blob) !== metadata.sha256

    ) {

      fail(

        "Контрольная сумма изображения не совпадает.",

        "LOCAL_MEDIA_HASH_MISMATCH"

      );

    }

    checkAbort(signal);

    return {

      id,

      reference: createMediaReference(id),

      source: "local",

      variant: selectedVariant,

      visibility: item.visibility,

      ownerScope: normalizeMediaOwnerScope(
        item.ownerScope
      ),
       
      blob,

      metadata: { ...metadata },

      revision: record.revision

    };

  }

  /* ==============================================
     Previously verified public links
  ============================================== */

  async function getPublicLink(id, {

    scope = null

  } = {}) {

    const record = await getMedia(id, { scope });

    if (

      !record ||

      record.media.visibility !== "public" ||

      record.media.status !== "published"

    ) {

      return null;

    }

    const publication =

      await uploader.getPublishedImage(id);

    if (

      !publication?.url ||

      !publication.sha ||

      !publication.verifiedAt ||

      publication.visibility !== "public"

    ) {

      return null;

    }

    return {

      id,

      reference: createMediaReference(id),

      url: publication.url,

      sha: publication.sha,

      verifiedAt: publication.verifiedAt,

      visibility: "public",

      ownerScope: normalizeMediaOwnerScope(
        record.media.ownerScope
      ),
       
      verifiedAtPublication: true,

      liveVerified: false

    };

  }

  /* ==============================================
     Resolve image source
  ============================================== */

  async function resolveImage(id, {

    variant = "preview",

    preferLocal = true,

    allowRemote = true,

    scope = null,
     
    signal

  } = {}) {

    validateId(id);

    checkAbort(signal);

    if (

      !["preview", "original", "processed"]

        .includes(variant)

    ) {

      fail(

        "Неизвестный вариант изображения.",

        "INVALID_MEDIA_VARIANT"

      );

    }

    async function resolveRemote() {

      // Published links represent processed bytes,
      // never the original file.

      if (

        variant === "original" ||

        !allowRemote ||

        !remotePermitted()

      ) return null;

      const publication = await getPublicLink(id, { scope });

      checkAbort(signal);

      if (!publication || !remotePermitted()) {

        return null;

      }

      return {

        ...publication,

        source: "remote",

        variant: "processed"

      };

    }

    if (preferLocal) {

      const local = await getLocalImage(id, {

        variant,
         
        scope,
         
        signal

      });

      if (local) return local;

      return resolveRemote();

    }

    const remote = await resolveRemote();

    if (remote) return remote;

    return getLocalImage(id, {

      variant,
       
      scope,
       
      signal

    });

  }

  async function resolveReference(reference, options = {}) {

    return resolveImage(

      parseMediaReference(reference),

      options

    );

  }

  /* ==============================================
     Temporary display resources
  ============================================== */

  async function acquireImage(id, options = {}) {

    const result = await resolveImage(id, options);

    if (!result) return null;

    if (result.source === "remote") {

      return {

        ...result,

        release: () => {}

      };

    }

    const { blob, ...metadata } = result;

    const url = URL.createObjectURL(blob);

    let released = false;

    return {

      ...metadata,

      url,

      release() {

        if (released) return;

        released = true;

        URL.revokeObjectURL(url);

      }

    };

  }

  /* ==============================================
     Explicit transparency approval
  ============================================== */

  async function approveOpaque(id, {

    confirmed = false

  } = {}) {

    validateId(id);

    requireConfirmation(confirmed);

    return uploader.approveOpaque(id, {

      confirmed: true

    });

  }

  /* ==============================================
     Persistent publication permission
  ============================================== */

  async function requestPublication(ids, {

    confirmed = false,

    retryFailed = false

  } = {}) {

    requireConfirmation(confirmed);

    if (!Array.isArray(ids) || !ids.length) {

      fail(

        "Выберите изображения для публикации.",

        "INVALID_UPLOAD_LIST"

      );

    }

    const selected = [...new Set(ids)];

    selected.forEach(validateId);

    return runtime.requestPublication(selected, {

      confirmed: true,

      retryFailed: retryFailed === true

    });

  }

  async function pausePublications(ids = null) {

    if (ids !== null) {

      if (!Array.isArray(ids)) {

        fail(

          "Некорректный список изображений.",

          "INVALID_UPLOAD_LIST"

        );

      }

      ids.forEach(validateId);

    }

    return runtime.pausePublications(ids);

  }

  /* ==============================================
     Public interface
  ============================================== */

  return Object.freeze({

    version: MEDIA_SERVICE_VERSION,

    createReference: createMediaReference,

    parseReference: parseMediaReference,

    getMedia,

    listMedia,

    getMediaState,

    importImages,

    recoverImports,

    prepareImage,

    getLocalImage,

    getPublicLink,

    resolveImage,

    resolveReference,

    acquireImage,

    approveOpaque,

    requestPublication,

    pausePublications,

    listPublicationIntents:

      () => runtime.listPublicationIntents(),

    getRuntimeState:

      () => runtime.getRuntimeState()

  });

}

/* ==================================================
   Production service
================================================== */

export const mediaService = createMediaService();

export default mediaService;
