
/* ==================================================
   DUAL.
   Hosting — Media Model Diagnostics
   Version 1.2.0
================================================== */

import {
  createMedia,
  normalizeMedia,
  createMediaPath,
  transitionMedia,
  renameMedia,
  canTransitionMedia,
  getMediaStatistics,
  MEDIA_STATUS
} from "../../engines/hosting/media-model.js";

/* ==================================================
   Diagnostic suite
================================================== */

export async function runMediaTests() {

  const results = [];

  function assert(condition, message = "Assertion failed") {

    if (!condition) {

      throw new Error(message);

    }

  }

  function rejects(operation, code) {

    try {

      operation();

    } catch (error) {

      assert(
        error.code === code,
        `Expected ${code}, received ${error.code}`
      );

      return;

    }

    throw new Error("Expected rejection");

  }

  async function test(name, operation) {

    const started = performance.now();

    try {

      await operation();

      results.push({

        group: "Media Model",

        name,

        status: "PASS",

        duration: performance.now() - started

      });

    } catch (error) {

      results.push({

        group: "Media Model",

        name,

        status: "FAIL",

        error: error.message,

        duration: performance.now() - started

      });

    }

  }

  /* ==============================================
     Diagnostic fixtures
  ============================================== */

  const original = {

    mimeType: "image/png",

    width: 1200,

    height: 1600,

    size: 1000000,

    hasAlpha: true,

    sha256: null

  };

  const processed = {

    ...original,

    mimeType: "image/webp",

    size: 200000

  };

  const fresh = () => createMedia({

    name: "Diagnostic image",

    original

  });

  const queued = () => transitionMedia(

    fresh(),

    MEDIA_STATUS.QUEUED,

    { processed }

  );

  function uploading() {

    const item = queued();

    return transitionMedia(

      item,

      MEDIA_STATUS.UPLOADING,

      {

        destination: {

          storageId: "media-01",

          path: createMediaPath(item)

        }

      }

    );

  }

  /* ==============================================
     01. Creation and identity
  ============================================== */

  await test("Creation / Stable unique IDs", () => {

    assert(fresh().id !== fresh().id);

  });

  await test("Creation / Initial local status", () => {

    assert(fresh().status === "local");

  });

  await test("Privacy / Private by default", () => {

    assert(fresh().visibility === "private");

  });

  await test("Creation / No remote destination", () => {

    assert(fresh().destination === null);

  });

  await test("Creation / Original metadata preserved", () => {

    const item = fresh();

    assert(item.original.width === 1200);

    assert(item.original.height === 1600);

    assert(item.original.hasAlpha === true);

  });

  /* ==============================================
     02. Validation
  ============================================== */

  await test("Validation / Invalid ID", () => {

    rejects(

      () => createMedia({

        id: "../invalid",

        name: "Test",

        original

      }),

      "INVALID_ID"

    );

  });

  await test("Validation / Empty name", () => {

    rejects(

      () => createMedia({

        name: "",

        original

      }),

      "INVALID_TEXT"

    );

  });

  await test("Validation / Invalid visibility", () => {

    rejects(

      () => normalizeMedia({

        ...fresh(),

        visibility: "unknown"

      }),

      "INVALID_VISIBILITY"

    );

  });

  await test("Validation / Invalid format", () => {

    rejects(

      () => createMedia({

        name: "Test",

        original: {

          ...original,

          mimeType: "image/svg+xml"

        }

      }),

      "INVALID_FORMAT"

    );

  });

  await test("Validation / Invalid dimensions", () => {

    rejects(

      () => createMedia({

        name: "Test",

        original: {

          ...original,

          width: 0

        }

      }),

      "INVALID_NUMBER"

    );

  });

  await test("Validation / Empty image", () => {

    rejects(

      () => createMedia({

        name: "Test",

        original: {

          ...original,

          size: 0

        }

      }),

      "INVALID_NUMBER"

    );

  });

  await test("Validation / Invalid hash", () => {

    rejects(

      () => createMedia({

        name: "Test",

        original: {

          ...original,

          sha256: "incorrect"

        }

      }),

      "INVALID_HASH"

    );

  });

  /* ==============================================
     03. Processing metadata
  ============================================== */

  await test("Processing / Transparency protected", () => {

    rejects(

      () => transitionMedia(

        fresh(),

        MEDIA_STATUS.QUEUED,

        {

          processed: {

            ...processed,

            hasAlpha: false

          }

        }

      ),

      "ALPHA_LOST"

    );

  });

  await test("Processing / Original remains unchanged", () => {

    const item = queued();

    assert(item.original.size === 1000000);

    assert(item.processed.size === 200000);

  });

  await test("Processing / Stable destination path", () => {

    const item = queued();

    const shard = item.id.slice(6, 8).toLowerCase();

    const expected = `images/${shard}/${item.id}.webp`;

    assert(createMediaPath(item) === expected);

    assert(
      createMediaPath(structuredClone(item)) === expected
    );

  });

  await test("Processing / Unprepared path rejected", () => {

    rejects(

      () => createMediaPath(fresh()),

      "PROCESSING_REQUIRED"

    );

  });

  /* ==============================================
     04. Statistics
  ============================================== */

  await test("Statistics / Saved bytes", () => {

    assert(

      getMediaStatistics(queued()).savedBytes ===

      800000

    );

  });

  await test("Statistics / Compression percentage", () => {

    assert(

      getMediaStatistics(queued()).savedPercent === 80

    );

  });

  await test("Statistics / Unprocessed image", () => {

    assert(

      getMediaStatistics(fresh()).savedPercent === null

    );

  });

  /* ==============================================
     05. Upload lifecycle
  ============================================== */

  await test("Lifecycle / Local to queued", () => {

    assert(queued().status === "queued");

  });

  await test("Lifecycle / Queued to uploading", () => {

    assert(uploading().status === "uploading");

  });

  await test("Lifecycle / Direct publication rejected", () => {

    rejects(

      () => transitionMedia(

        fresh(),

        MEDIA_STATUS.PUBLISHED

      ),

      "INVALID_TRANSITION"

    );

  });

  await test("Lifecycle / Upload requires destination", () => {

    rejects(

      () => transitionMedia(

        queued(),

        MEDIA_STATUS.UPLOADING

      ),

      "DESTINATION_REQUIRED"

    );

  });

  await test("Lifecycle / Upload failure", () => {

    assert(

      transitionMedia(

        uploading(),

        MEDIA_STATUS.FAILED

      ).status === "failed"

    );

  });

  await test("Lifecycle / Uncertain result", () => {

    assert(

      transitionMedia(

        uploading(),

        MEDIA_STATUS.UNCERTAIN

      ).status === "uncertain"

    );

  });

  await test("Lifecycle / Uncertain result verification", () => {

    const item = transitionMedia(

      uploading(),

      MEDIA_STATUS.UNCERTAIN

    );

    assert(

      transitionMedia(

        item,

        MEDIA_STATUS.VERIFYING

      ).status === "verifying"

    );

  });

  await test("Lifecycle / Retry failed upload", () => {

    const item = transitionMedia(

      uploading(),

      MEDIA_STATUS.FAILED

    );

    assert(

      transitionMedia(

        item,

        MEDIA_STATUS.QUEUED

      ).status === "queued"

    );

  });

  /* ==============================================
     06. Publication and destination integrity
  ============================================== */

  await test("Publication / Verification required", () => {

    const item = transitionMedia(

      uploading(),

      MEDIA_STATUS.VERIFYING

    );

    rejects(

      () => transitionMedia(

        item,

        MEDIA_STATUS.PUBLISHED

      ),

      "VERIFICATION_REQUIRED"

    );

  });

  await test("Publication / Confirmed publication", () => {

    const item = transitionMedia(

      uploading(),

      MEDIA_STATUS.VERIFYING

    );

    const published = transitionMedia(

      item,

      MEDIA_STATUS.PUBLISHED,

      {

        destination: {

          ...item.destination,

          sha: "a".repeat(40),

          verifiedAt: new Date().toISOString()

        }

      }

    );

    assert(published.status === "published");

    assert(published.destination.sha === "a".repeat(40));

    assert(published.destination.verifiedAt !== null);

  });

  await test("Publication / Destination cannot change", () => {

    const item = uploading();

    rejects(

      () => transitionMedia(

        item,

        MEDIA_STATUS.VERIFYING,

        {

          destination: {

            ...item.destination,

            storageId: "media-02"

          }

        }

      ),

      "DESTINATION_LOCKED"

    );

  });

  await test("Publication / Published state protected", () => {

    assert(

      !canTransitionMedia("published", "uploading")

    );

  });

  /* ==============================================
     07. Naming
  ============================================== */

  await test("Naming / Rename preserves identity", () => {

    const item = fresh();

    const renamed = renameMedia(item, "New name");

    assert(renamed.id === item.id);

    assert(renamed.name === "New name");

    assert(renamed.originalName === item.originalName);

  });

  await test("Naming / Rename preserves physical path", () => {

    const item = uploading();

    const renamed = renameMedia(item, "New name");

    assert(

      renamed.destination.path ===

      item.destination.path

    );

  });

  /* ==============================================
     08. Integrity
  ============================================== */

  await test("Integrity / Input remains unchanged", () => {

    const item = fresh();

    transitionMedia(

      item,

      MEDIA_STATUS.QUEUED,

      { processed }

    );

    assert(item.status === "local");

    assert(item.processed === null);

  });

  await test("Integrity / Unsupported schema rejected", () => {

    rejects(

      () => normalizeMedia({

        ...fresh(),

        schemaVersion: 99

      }),

      "INVALID_MEDIA"

    );

  });

  /* ==============================================
     09. Diagnostic report
  ============================================== */

  const passed = results.filter(

    item => item.status === "PASS"

  ).length;

  const failed = results.filter(

    item => item.status === "FAIL"

  ).length;

  return {

    suite: "hosting-media-model",

    name: "Media Model Diagnostics",

    version: "1.2.0",

    foundation: "02.03",

    valid: failed === 0,

    total: results.length,

    passed,

    failed,

    skipped: 0,

    coverage: {

      identity: true,

      validation: true,

      metadataPrivacy: true,

      originalMetadata: true,

      transparencyPolicy: true,

      processingMetadata: true,

      compressionStatistics: true,

      uploadLifecycle: true,

      destinationIntegrity: true,

      publicationPolicy: true,

      naming: true,

      inputIntegrity: true,

      schemaValidation: true,

      actualImageProcessing: false,

      persistentRegistry: false,

      remoteUpload: false

    },

    results

  };

}
