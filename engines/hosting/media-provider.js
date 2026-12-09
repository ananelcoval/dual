
/* ==================================================
   DUAL.
   Hosting Engine — Illustration Media Provider
   Version 1.1.0
================================================== */

import illustrationResolver
  from "../../core/illustration-resolver.js";

import mediaService
  from "./service.js";

import {
  canAccessMediaFromScope
} from "./media-model.js";

export const HOSTING_MEDIA_PROVIDER_VERSION = "1.1.0";

const PROVIDER_ID = "hosting-local-media";

const SUPPORTED_TYPES = new Set([

  "image/png",

  "image/jpeg",

  "image/webp",

  "image/avif"

]);

const SUPPORTED_SCOPES = new Set([

  "system",

  "ananel",

  "milena"

]);

/* ==================================================
   Provider factory
================================================== */

export function createHostingMediaProvider({

  resolver = illustrationResolver,

  service = mediaService

} = {}) {

  let initialized = false;

  let generation = 0;

  let unregister = null;

  const pending = new Set();

  const statistics = {

    requests: 0,

    resolved: 0,

    missing: 0,

    rejected: 0,

    cancelled: 0,

    failures: 0

  };

  let lastError = null;

  /* ==============================================
     Validation
  ============================================== */

  function isValidId(id) {

    return typeof id === "string" &&

      /^media-[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i

        .test(id);

  }

  function isCurrent(expected) {

    return initialized &&

      generation === expected;

  }

  function cancellationError() {

    return new DOMException(

      "Получение изображения отменено.",

      "AbortError"

    );

  }

  function checkActive(expected, signal) {

    if (

      !isCurrent(expected) ||

      signal?.aborted

    ) {

      throw cancellationError();

    }

  }

  function rememberError(error) {

    lastError = {

      code:

        typeof error?.code === "string" &&

        /^[A-Z0-9_]{1,100}$/.test(error.code)

          ? error.code

          : "MEDIA_PROVIDER_FAILED",

      timestamp: new Date().toISOString()

    };

  }

  /* ==============================================
     Resolve local illustration bytes
  ============================================== */

  async function resolveBlob({

    mediaId,

    scope,

    signal

  } = {}) {

    statistics.requests++;

    if (!initialized || signal?.aborted) {

      statistics.cancelled++;

      throw cancellationError();

    }

    if (

      !isValidId(mediaId) ||

      !SUPPORTED_SCOPES.has(scope)

    ) {

      statistics.rejected++;

      return null;

    }

    const expected = generation;

    const controller = new AbortController();

    const forwardAbort = () =>

      controller.abort();

    signal?.addEventListener(

      "abort",

      forwardAbort,

      { once: true }

    );

    if (signal?.aborted) {

      controller.abort();

    }

    pending.add(controller);

    try {

      checkActive(

        expected,

        controller.signal

      );

      const result = await service.getLocalImage(

        mediaId,

        {

          variant: "preview",

          verifyIntegrity: true,

          scope,

          signal: controller.signal

        }

      );

      checkActive(

        expected,

        controller.signal

      );

      if (!result) {

        statistics.missing++;

        return null;

      }

      /* ==========================================
         Appearance media must remain private,
         local and accessible from the requesting
         workspace.
      ========================================== */

      if (

        result.visibility !== "private" ||

        result.source !== "local" ||

        !canAccessMediaFromScope(

          result,

          scope

        )

      ) {

        statistics.rejected++;

        return null;

      }

      const blob = result.blob;

      if (

        !(blob instanceof Blob) ||

        blob.size <= 0 ||

        !SUPPORTED_TYPES.has(

          blob.type.toLowerCase()

        )

      ) {

        statistics.rejected++;

        return null;

      }

      statistics.resolved++;

      lastError = null;

      // URL ownership belongs to the resolver.
      // The provider returns verified bytes only.

      return blob;

    } catch (error) {

      if (

        controller.signal.aborted ||

        !isCurrent(expected) ||

        error?.name === "AbortError"

      ) {

        statistics.cancelled++;

        throw cancellationError();

      }

      statistics.failures++;

      rememberError(error);

      throw error;

    } finally {

      pending.delete(controller);

      signal?.removeEventListener(

        "abort",

        forwardAbort

      );

    }

  }

  /* ==============================================
     Initialization
  ============================================== */

  function initialize() {

    if (initialized) {

      return getDiagnostics();

    }

    if (!resolver.getState().initialized) {

      const error = new Error(

        "Системный резолвер изображений не запущен."

      );

      error.code = "ILLUSTRATION_RESOLVER_REQUIRED";

      throw error;

    }

    if (resolver.hasMediaProvider()) {

      const error = new Error(

        "Медиапровайдер уже зарегистрирован."

      );

      error.code = "MEDIA_PROVIDER_ALREADY_REGISTERED";

      throw error;

    }

    generation++;

    initialized = true;

    try {

      unregister = resolver.registerMediaProvider({

        id: PROVIDER_ID,

        resolveBlob

      });

      resolver.invalidateAll({

        reason: "hosting-media-provider-registered"

      });

      lastError = null;

      return getDiagnostics();

    } catch (error) {

      destroy();

      rememberError(error);

      throw error;

    }

  }

  /* ==============================================
     Cleanup
  ============================================== */

  function destroy() {

    initialized = false;

    generation++;

    for (const controller of pending) {

      controller.abort();

    }

    pending.clear();

    const dispose = unregister;

    unregister = null;

    if (typeof dispose === "function") {

      dispose();

    }

  }

  /* ==============================================
     Diagnostics
  ============================================== */

  function getDiagnostics() {

    return {

      version: HOSTING_MEDIA_PROVIDER_VERSION,

      providerId: PROVIDER_ID,

      initialized,

      registered:

        initialized &&

        unregister !== null &&

        resolver.hasMediaProvider(),

      pendingRequests: pending.size,

      statistics: {

        ...statistics

      },

      lastError:

        lastError

          ? { ...lastError }

          : null,

      capabilities: {

        stableMediaReferences: true,

        localBinaryResolution: true,

        integrityVerification: true,

        privateMediaOnly: true,

        remoteRequests: false,

        publicURLResolution: false,

        createsObjectURLs: false,

        requestCancellation: true,

        profileOwnershipEnforced: true,

        modifiesStoredPhotographs: false

      }

    };

  }

  return Object.freeze({

    version: HOSTING_MEDIA_PROVIDER_VERSION,

    initialize,

    destroy,

    resolveBlob,

    getDiagnostics

  });

}

/* ==================================================
   Production provider
================================================== */

export const hostingMediaProvider =

  createHostingMediaProvider();

export default hostingMediaProvider;
