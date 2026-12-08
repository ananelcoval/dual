
/* ==================================================
   DUAL.
   Hosting — Upload Integration Diagnostics
   Version 1.0.0
================================================== */

import {
  registerAdapter
} from "../../core/storage.js";

import {
  createUploadQueue
} from "../../engines/hosting/upload-queue.js";

import {
  createMediaRegistry
} from "../../engines/hosting/media-registry.js";

import {
  createLocalMediaStore
} from "../../engines/hosting/local-media.js";

import {
  createImportEngine
} from "../../engines/hosting/import-engine.js";

import {
  createUploadEngine,
  calculateGitBlobSHA
} from "../../engines/hosting/upload-engine.js";

import {
  calculateImageHash
} from "../../engines/hosting/processing.js";

/* ==================================================
   Test suite
================================================== */

export async function runUploadIntegrationTests() {

  const results = [];

  const runId = crypto.randomUUID();

  const provider = `diagnostic-upload-${runId}`;

  const databaseName = `dual.diagnostics.upload.${runId}`;

  const records = new Map();

  const remote = new Map();

  let writes = 0;

  let online = true;

  let interruptAfterWrite = false;

  let verificationBlocked = false;

  let local = null;

  let queue = null;

  let registry = null;

  let importer = null;

  let uploader = null;

  const ids = {};

  const storage = {

    id: "diagnostic-media",

    name: "Diagnostic Media",

    owner: "diagnostic-owner",

    repository: "diagnostic-repository",

    branch: "main",

    purpose: "media",

    visibility: "public",

    enabled: true,

    writable: true,

    acceptUploads: true

  };

  /* ==============================================
     Assertions
  ============================================== */

  function assert(condition, message = "Assertion failed") {

    if (!condition) {

      throw new Error(message);

    }

  }

  function failure(code) {

    const error = new Error(code);

    error.code = code;

    throw error;

  }

  async function test(name, operation) {

    const started = performance.now();

    try {

      await operation();

      results.push({

        group: "Upload Integration",

        name,

        status: "PASS",

        duration: performance.now() - started

      });

    } catch (error) {

      results.push({

        group: "Upload Integration",

        name,

        status: "FAIL",

        error: error.message,

        duration: performance.now() - started

      });

    }

  }

  /* ==============================================
     Isolated storage adapter
  ============================================== */

  registerAdapter(

    provider,

    {

      async read(key) {

        return structuredClone(

          records.get(key) ?? null

        );

      },

      async write(key, record) {

        records.set(

          key,

          structuredClone(record)

        );

        return structuredClone(record);

      },

      async remove(key) {

        records.delete(key);

      },

      async list(prefix = "") {

        return [...records.keys()].filter(

          key => key.startsWith(prefix)

        );

      }

    },

    {

      visibility: "private",

      writable: true

    }

  );

  /* ==============================================
     Runtime reconstruction
  ============================================== */

  async function initialize() {

    if (local) {

      await local.close();

    }

    local = createLocalMediaStore({

      databaseName

    });

    queue = createUploadQueue({

      provider

    });

    registry = createMediaRegistry({

      provider,

      resolveStorage: async id =>

        id === storage.id ? { ...storage } : null

    });

    importer = createImportEngine({

      queue,

      media: registry,

      files: local

    });

    uploader = createUploadEngine({

      queue,

      media: registry,

      files: local,

      permitted: () => online,

      resolveStorage: async id =>

        id === storage.id ? { ...storage } : null,

      candidates: async options => {

        if (

          !online ||

          options.visibility !== storage.visibility

        ) return [];

        return [{ ...storage }];

      },

      verifyStorage: async id => {

        assert(id === storage.id);

        if (!online) failure("NETWORK_ERROR");

        return { status: "verified" };

      },

      inspect: async (id, path) => {

        assert(id === storage.id);

        if (!online) failure("NETWORK_ERROR");

        const item = remote.get(path);

        return item

          ? { sha: item.sha, size: item.size }

          : null;

      },

      upload: async (id, path, blob) => {

        assert(id === storage.id);

        if (!online) failure("NETWORK_ERROR");

        if (remote.has(path)) {

          failure("VERSION_CONFLICT");

        }

        const sha = await calculateGitBlobSHA(blob);

        const item = {

          sha,

          size: blob.size,

          blob

        };

        remote.set(path, item);

        writes++;

        if (interruptAfterWrite) {

          interruptAfterWrite = false;

          online = false;

          failure("NETWORK_ERROR");

        }

        return {

          sha,

          size: blob.size

        };

      },

      verifyPublic: async (id, path, expected) => {

        assert(id === storage.id);

        if (!online || verificationBlocked) {

          failure("PUBLIC_IMAGE_UNAVAILABLE");

        }

        const item = remote.get(path);

        assert(item);

        assert(item.sha === expected.expectedSha);

        assert(item.size === expected.expectedSize);

        return {

          verified: true,

          sha: item.sha,

          size: item.size

        };

      },

      recordWriteCheck: () => true

    });

    await local.open();

  }

  /* ==============================================
     Actual image fixtures
  ============================================== */

  async function image({

    name = "diagnostic.png",

    alpha = true,

    width = 2000,

    height = 1000

  } = {}) {

    const canvas = document.createElement("canvas");

    canvas.width = width;

    canvas.height = height;

    try {

      const context = canvas.getContext("2d");

      assert(context);

      if (!alpha) {

        context.fillStyle = "#ffffff";

        context.fillRect(0, 0, width, height);

      }

      context.fillStyle = "#102e22";

      context.fillRect(

        width / 4,

        height / 4,

        width / 2,

        height / 2

      );

      if (alpha) {

        context.fillStyle = "rgba(148,19,79,0.5)";

        context.fillRect(

          width / 8,

          height / 8,

          width / 4,

          height / 4

        );

      }

      const blob = await new Promise((resolve, reject) => {

        canvas.toBlob(value => {

          if (value) resolve(value);

          else reject(new Error("Encoding failed"));

        }, "image/png");

      });

      return new File(

        [blob],

        name,

        { type: "image/png" }

      );

    } finally {

      canvas.width = 0;

      canvas.height = 0;

    }

  }

  async function importOne(file, options = {}) {

    const result = await importer.importImages(

      [file],

      {

        visibility: "public",

        mode: "smart",

        ...options

      }

    );

    assert(result.completed === 1);

    assert(result.failed === 0);

    assert(result.results[0].ready);

    return result.results[0].id;

  }

  async function state(id) {

    const record = await registry.getMediaRecord(id);

    assert(record, "Media record missing");

    return record.media;

  }

  async function publish(id, options = {}) {

    return uploader.publishImage(id, {

      confirmed: true,

      ...options

    });

  }

  /* ==============================================
     Integration tests
  ============================================== */

  try {

    await test("Initialization / Isolated runtime", async () => {

      await initialize();

      assert(await local.open());

      assert((await queue.listUploadJobIds()).length === 0);

    });

    await test("Import / Actual transparent image", async () => {

      const file = await image();

      ids.main = await importOne(file);

      const item = await state(ids.main);

      assert(item.status === "queued");

      assert(item.original.hasAlpha === true);

      assert(item.processed.hasAlpha === true);

      assert(item.processed.width <= 1400);

      assert(item.processed.size < item.original.size);

    });

    await test("Import / Original bytes preserved", async () => {

      const item = await state(ids.main);

      const saved = await local.getLocalMedia(ids.main);

      assert(saved.original instanceof Blob);

      assert(

        await calculateImageHash(saved.original) ===

        item.original.sha256

      );

      assert(

        await calculateImageHash(saved.processed) ===

        item.processed.sha256

      );

    });

    await test("Queue / Prepared state persisted", async () => {

      const record = await queue.getUploadJob(ids.main);

      assert(record.job.phase === "prepared");

      assert(record.job.attempts === 0);

      assert(record.job.visibility === "public");

      assert(record.job.lastError === null);

    });

    await test("Queue / Revision conflict protected", async () => {

      const record = await queue.getUploadJob(ids.main);

      let rejected = false;

      try {

        await queue.updateUploadJob(

          ids.main,

          { lastError: null },

          { expectedRevision: record.revision + 1 }

        );

      } catch (error) {

        rejected =

          error.code === "UPLOAD_REVISION_CONFLICT";

      }

      assert(rejected);

    });

    await test("Recovery / Runtime reconstruction", async () => {

      await initialize();

      const item = await state(ids.main);

      const record = await queue.getUploadJob(ids.main);

      const saved = await local.getLocalMedia(ids.main);

      assert(item.status === "queued");

      assert(record.job.phase === "prepared");

      assert(saved.original instanceof Blob);

      assert(saved.processed instanceof Blob);

    });

    await test("Recovery / Original saved before phase update", async () => {

      const record = await queue.createUploadJob({

        name: "Interrupted import",

        visibility: "public"

      });

      ids.interruptedImport = record.job.id;

      await local.stageOriginal(

        ids.interruptedImport,

        await image()

      );

      assert(record.job.phase === "awaiting-file");

      await initialize();

      const result = await importer.recoverImports();

      assert(result.results.some(item =>

        item.id === ids.interruptedImport &&

        item.ready === true

      ));

      assert(

        (await state(ids.interruptedImport)).status ===

        "queued"

      );

    });

    await test("Offline / Prepared queue is retained", async () => {

      online = false;

      const before = writes;

      const result = await publish(ids.main);

      assert(result.code === "REMOTE_DEFERRED");

      assert((await state(ids.main)).status === "queued");

      assert(writes === before);

    });

    await test("Publication / Reconnection resumes prepared image", async () => {

      online = true;

      const before = writes;

      const result = await publish(ids.main);

      assert(result.published);

      assert(Boolean(result.url));

      assert(writes === before + 1);

      assert((await state(ids.main)).status === "published");

    });

    await test("Publication / Remote bytes match local output", async () => {

      const item = await state(ids.main);

      const uploaded = remote.get(item.destination.path);

      assert(uploaded);

      assert(

        await calculateImageHash(uploaded.blob) ===

        item.processed.sha256

      );

      assert(uploaded.sha === item.destination.sha);

    });

    await test("Publication / Repeated request writes nothing", async () => {

      const before = writes;

      const result = await publish(ids.main);

      assert(result.published);

      assert(writes === before);

    });

    await test("Publication / Link survives runtime reconstruction", async () => {

      const before = await uploader.getPublishedImage(ids.main);

      await initialize();

      online = false;

      const after = await uploader.getPublishedImage(ids.main);

      assert(before.url === after.url);

      assert(before.sha === after.sha);

      online = true;

    });

    await test("Recovery / Interrupted remote write", async () => {

      ids.interruptedUpload = await importOne(

        await image({ name: "interrupted.png" })

      );

      interruptAfterWrite = true;

      const before = writes;

      const result = await publish(ids.interruptedUpload);

      assert(!result.published);

      assert(

        (await state(ids.interruptedUpload)).status ===

        "uncertain"

      );

      assert(writes === before + 1);

    });

    await test("Recovery / Confirm existing remote file after restart", async () => {

      const before = writes;

      await initialize();

      online = true;

      const result = await publish(ids.interruptedUpload);

      assert(result.published);

      assert(writes === before);

      assert(

        (await state(ids.interruptedUpload)).status ===

        "published"

      );

    });

    await test("Transparency / Opaque image stays queued", async () => {

      ids.opaque = await importOne(

        await image({ alpha: false })

      );

      const before = writes;

      const result = await publish(ids.opaque);

      assert(

        result.code ===

        "TRANSPARENCY_CONFIRMATION_REQUIRED"

      );

      assert(writes === before);

      assert((await state(ids.opaque)).status === "queued");

    });

    await test("Transparency / Approval survives reconstruction", async () => {

      await uploader.approveOpaque(

        ids.opaque,

        { confirmed: true }

      );

      await initialize();

      const record = await queue.getUploadJob(ids.opaque);

      assert(record.job.allowOpaque === true);

      assert((await publish(ids.opaque)).published);

    });

    await test("Privacy / Private image cannot use public storage", async () => {

      ids.private = await importOne(

        await image(),

        { visibility: "private" }

      );

      const before = writes;

      const result = await publish(ids.private);

      assert(result.code === "NO_UPLOAD_STORAGE");

      assert(writes === before);

      assert((await state(ids.private)).visibility === "private");

    });

    await test("Batch / Invalid image does not stop collection", async () => {

      const result = await importer.importImages(

        [

          await image({ name: "first.png" }),

          new File(["invalid"], "invalid.png"),

          await image({ name: "last.png" })

        ],

        { visibility: "public" }

      );

      assert(result.total === 3);

      assert(result.completed === 2);

      assert(result.failed === 1);

      assert(result.results[0].ready);

      assert(!result.results[1].ready);

      assert(result.results[2].ready);

      ids.batch = result.results.filter(

        item => item.ready

      ).map(item => item.id);

    });

    await test("Batch / Collection publication", async () => {

      const result = await uploader.publishImages(

        ids.batch,

        { confirmed: true }

      );

      assert(result.total === 2);

      assert(result.published === 2);

      assert(result.remaining === 0);

      assert(result.results.every(item => Boolean(item.url)));

    });

    await test("Verification / Unavailable public file blocks result", async () => {

      ids.unverified = await importOne(

        await image()

      );

      verificationBlocked = true;

      const result = await publish(ids.unverified);

      assert(!result.published);

      assert(!result.url);

      assert(

        (await state(ids.unverified)).status === "uncertain"

      );

    });

    await test("Verification / Recovery does not duplicate file", async () => {

      verificationBlocked = false;

      const before = writes;

      const result = await publish(ids.unverified);

      assert(result.published);

      assert(writes === before);

    });

    await test("Integrity / Missing local file blocks publication", async () => {

      const id = await importOne(await image());

      const saved = await local.getLocalMedia(id);

      await local.removeLocalMedia(id, {

        expectedRevision: saved.revision,

        confirmed: true

      });

      const before = writes;

      const result = await publish(id);

      assert(result.code === "LOCAL_MEDIA_INTEGRITY_FAILED");

      assert(writes === before);

    });

    await test("Integrity / Queue contains metadata only", async () => {

      const all = await queue.listUploadJobs({

        limit: 500

      });

      for (const record of all.items) {

        assert(!Object.hasOwn(record.job, "blob"));

        assert(!Object.hasOwn(record.job, "token"));

        assert(!Object.hasOwn(record.job, "original"));

        assert(!Object.hasOwn(record.job, "processed"));

      }

    });

  } finally {

    records.clear();

    remote.clear();

    await test("Cleanup / Temporary database removed", async () => {

      if (local) await local.close();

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

    suite: "hosting-upload-integration",

    name: "Upload Integration Diagnostics",

    version: "1.0.0",

    foundation: "02.05",

    valid: passed === results.length,

    total: results.length,

    passed,

    failed: results.length - passed,

    skipped: 0,

    coverage: {

      actualImageProcessing: true,

      indexedDB: true,

      queueIntegration: true,

      registryIntegration: true,

      revisionControl: true,

      runtimeReconstruction: true,

      offlinePolicy: true,

      transparencyApproval: true,

      privacyProtection: true,

      simulatedRemotePublication: true,

      simulatedInterruptedWrite: true,

      batchIntegration: true,

      binaryIntegrity: true,

      realGitHubUpload: false,

      actualBrowserRestart: false,

      persistentRegistryReload: false

    },

    results

  };

}
