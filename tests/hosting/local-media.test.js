
/* ==================================================
   DUAL.
   Hosting — Local Media Diagnostics
   Version 1.0.0
================================================== */

import {

  createLocalMediaStore

} from "../../engines/hosting/local-media.js";

import {

  processImage,

  calculateImageHash

} from "../../engines/hosting/processing.js";

export async function runLocalMediaTests() {

  const results = [];

  const databaseName =

    `dual.diagnostics.media.${crypto.randomUUID()}`;

  let store = createLocalMediaStore({

    databaseName

  });

  function assert(condition, message = "Assertion failed") {

    if (!condition) throw new Error(message);

  }

  async function rejects(operation, code) {

    try {

      await operation();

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

        group: "Local Media",

        name,

        status: "PASS",

        duration: performance.now() - started

      });

    } catch (error) {

      results.push({

        group: "Local Media",

        name,

        status: "FAIL",

        error: error.message,

        duration: performance.now() - started

      });

    }

  }

  async function createImage(color = "#102e22") {

    const canvas = document.createElement("canvas");

    canvas.width = 64;

    canvas.height = 64;

    try {

      const context = canvas.getContext("2d");

      assert(context);

      context.fillStyle = color;

      context.fillRect(16, 16, 32, 32);

      return await new Promise((resolve, reject) => {

        canvas.toBlob(

          blob => blob

            ? resolve(blob)

            : reject(new Error("Encoding failed")),

          "image/png"

        );

      });

    } finally {

      canvas.width = 0;

      canvas.height = 0;

    }

  }

  async function fixture() {

    const id = `media-${crypto.randomUUID()}`;

    const blob = await createImage();

    const staged = await store.stageOriginal(id, blob);

    return { id, blob, staged };

  }

  async function processedFixture() {

    const item = await fixture();

    const result = await processImage(item.blob, {

      mode: "original"

    });

    const saved = await store.saveProcessed(

      item.id,

      result,

      {

        expectedRevision: item.staged.revision

      }

    );

    return { ...item, result, saved };

  }

  try {

    await test("Database / Initialization", async () => {

      assert(await store.open());

    });

    await test("Original / Initial revision", async () => {

      const item = await fixture();

      assert(item.staged.revision === 1);

    });

    await test("Original / Exact binary content", async () => {

      const item = await fixture();

      const saved = await store.getLocalMedia(item.id);

      assert(saved.original instanceof Blob);

      assert(

        await calculateImageHash(saved.original) ===

        await calculateImageHash(item.blob)

      );

    });

    await test("Original / Duplicate rejected", async () => {

      const item = await fixture();

      await rejects(

        () => store.stageOriginal(item.id, item.blob),

        "LOCAL_MEDIA_EXISTS"

      );

    });

    await test("Original / Empty file rejected", async () => {

      await rejects(

        () => store.stageOriginal(

          "empty-image",

          new Blob()

        ),

        "INVALID_IMAGE"

      );

    });

    await test("Read / Missing record", async () => {

      assert(

        await store.getLocalMedia("missing-image") === null

      );

    });

    await test("Read / Invalid identity rejected", async () => {

      await rejects(

        () => store.getLocalMedia("../invalid"),

        "INVALID_ID"

      );

    });

    await test("Processed / Revision incremented", async () => {

      const item = await processedFixture();

      assert(item.saved.revision === 2);

    });

    await test("Processed / Original remains unchanged", async () => {

      const item = await processedFixture();

      const saved = await store.getLocalMedia(item.id);

      assert(saved.originalHash === item.result.original.sha256);

      assert(

        await calculateImageHash(saved.original) ===

        item.result.original.sha256

      );

      assert(saved.processedHash === item.result.processed.sha256);

    });

    await test("Processed / Incorrect metadata rejected", async () => {

      const item = await fixture();

      const result = await processImage(item.blob);

      await rejects(

        () => store.saveProcessed(

          item.id,

          {

            ...result,

            processed: {

              ...result.processed,

              size: result.processed.size + 1

            }

          },

          { expectedRevision: 1 }

        ),

        "PROCESSED_METADATA_MISMATCH"

      );

    });

    await test("Processed / Incorrect hash rejected", async () => {

      const item = await fixture();

      const result = await processImage(item.blob);

      await rejects(

        () => store.saveProcessed(

          item.id,

          {

            ...result,

            processed: {

              ...result.processed,

              sha256: "0".repeat(64)

            }

          },

          { expectedRevision: 1 }

        ),

        "PROCESSED_HASH_MISMATCH"

      );

    });

    await test("Processed / Different original rejected", async () => {

      const item = await fixture();

      const result = await processImage(

        await createImage("#94134f")

      );

      await rejects(

        () => store.saveProcessed(

          item.id,

          result,

          { expectedRevision: 1 }

        ),

        "ORIGINAL_HASH_MISMATCH"

      );

    });

    await test("Revision / Missing revision rejected", async () => {

      const item = await fixture();

      const result = await processImage(item.blob);

      await rejects(

        () => store.saveProcessed(item.id, result),

        "REVISION_REQUIRED"

      );

    });

    await test("Revision / Stale revision rejected", async () => {

      const item = await processedFixture();

      await rejects(

        () => store.saveProcessed(

          item.id,

          item.result,

          { expectedRevision: 1 }

        ),

        "LOCAL_REVISION_CONFLICT"

      );

    });

    await test("Revision / Concurrent updates serialized", async () => {

      const item = await fixture();

      const result = await processImage(item.blob);

      const outcomes = await Promise.allSettled([

        store.saveProcessed(

          item.id,

          result,

          { expectedRevision: 1 }

        ),

        store.saveProcessed(

          item.id,

          result,

          { expectedRevision: 1 }

        )

      ]);

      assert(

        outcomes.filter(

          outcome => outcome.status === "fulfilled"

        ).length === 1

      );

      assert(

        outcomes.filter(

          outcome => outcome.status === "rejected"

        ).length === 1

      );

    });

    await test("Persistence / Reopen database", async () => {

      const item = await processedFixture();

      await store.close();

      store = createLocalMediaStore({ databaseName });

      const saved = await store.getLocalMedia(item.id);

      assert(saved.revision === 2);

      assert(saved.original instanceof Blob);

      assert(saved.processed instanceof Blob);

      assert(saved.processedHash === item.saved.processedHash);

    });

    await test("Listing / Stored IDs available", async () => {

      const item = await fixture();

      const ids = await store.listLocalMediaIds();

      assert(ids.includes(item.id));

    });

    await test("Cleanup / Confirmation required", async () => {

      const item = await fixture();

      await rejects(

        () => store.removeLocalMedia(item.id, {

          expectedRevision: 1

        }),

        "CONFIRMATION_REQUIRED"

      );

      assert(await store.getLocalMedia(item.id));

    });

    await test("Cleanup / Stale revision rejected", async () => {

      const item = await processedFixture();

      await rejects(

        () => store.removeLocalMedia(item.id, {

          expectedRevision: 1,

          confirmed: true

        }),

        "LOCAL_REVISION_CONFLICT"

      );

    });

    await test("Cleanup / Confirmed removal", async () => {

      const item = await fixture();

      assert(

        await store.removeLocalMedia(item.id, {

          expectedRevision: 1,

          confirmed: true

        })

      );

      assert(await store.getLocalMedia(item.id) === null);

    });

  } finally {

    await store.close();

    await test("Diagnostics / Temporary database removed", async () => {

      await new Promise((resolve, reject) => {

        const request = indexedDB.deleteDatabase(

          databaseName

        );

        request.onsuccess = resolve;

        request.onerror = () => reject(request.error);

        request.onblocked = () => reject(

          new Error("Diagnostic database cleanup blocked")

        );

      });

    });

  }

  const passed = results.filter(

    item => item.status === "PASS"

  ).length;

  return {

    suite: "hosting-local-media",

    name: "Local Media Diagnostics",

    version: "1.0.0",

    foundation: "02.04",

    valid: passed === results.length,

    total: results.length,

    passed,

    failed: results.length - passed,

    skipped: 0,

    coverage: {

      indexedDB: true,

      binaryStorage: true,

      originalIntegrity: true,

      processedIntegrity: true,

      revisionControl: true,

      databaseReopen: true,

      explicitCleanup: true,

      productionWrites: false,

      remoteUpload: false,

      browserRestart: false

    },

    results

  };

}
