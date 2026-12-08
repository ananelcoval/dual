
/* ==================================================
   DUAL.
   Hosting — Upload Engine Diagnostics
   Version 1.0.0
================================================== */

import {
  createUploadEngine,
  calculateGitBlobSHA
} from "../../engines/hosting/upload-engine.js";

import {
  createMedia,
  transitionMedia,
  MEDIA_STATUS
} from "../../engines/hosting/media-model.js";

import {
  calculateImageHash
} from "../../engines/hosting/processing.js";

export async function runUploadEngineTests() {

  const results = [];

  function assert(condition, message = "Assertion failed") {

    if (!condition) throw new Error(message);

  }

  async function test(name, operation) {

    const started = performance.now();

    try {

      await operation();

      results.push({

        group: "Upload Engine",

        name,

        status: "PASS",

        duration: performance.now() - started

      });

    } catch (error) {

      results.push({

        group: "Upload Engine",

        name,

        status: "FAIL",

        error: error.message,

        duration: performance.now() - started

      });

    }

  }

  function failure(code) {

    const error = new Error(code);

    error.code = code;

    throw error;

  }

  /* ==============================================
     Isolated fixture
  ============================================== */

  async function fixture({

    visibility = "public",

    hasAlpha = true,

    online = true,

    storageAvailable = true,

    interruptAfterWrite = false,

    publicVerificationFails = false

  } = {}) {

    const id = `media-${crypto.randomUUID()}`;

    const blob = new Blob(

      ["DUAL diagnostic binary fixture"],

      { type: "image/png" }

    );

    const sha256 = await calculateImageHash(blob);

    const gitSHA = await calculateGitBlobSHA(blob);

    const metadata = {

      mimeType: "image/png",

      width: 32,

      height: 32,

      size: blob.size,

      hasAlpha,

      sha256

    };

    let record = {

      revision: 2,

      media: transitionMedia(

        createMedia({

          id,

          name: "Diagnostic",

          visibility,

          original: metadata

        }),

        MEDIA_STATUS.QUEUED,

        { processed: metadata }

      )

    };

    let job = {

      revision: 3,

      job: {

        id,

        phase: "prepared",

        visibility,

        requireTransparency: true,

        allowOpaque: false,

        attempts: 0,

        preferredStorageId: null,

        lastError: null

      }

    };

    const storage = {

      id: "diagnostic-storage",

      owner: "diagnostic-owner",

      repository: "diagnostic-media",

      branch: "main",

      purpose: "media",

      visibility,

      enabled: true,

      writable: true,

      acceptUploads: true

    };

    let local = {

      processed: blob,

      processedHash: sha256,

      originalHash: sha256

    };

    let remote = null;

    let writes = 0;

    let reads = 0;

    let publicChecks = 0;

    const queue = {

      async getUploadJob(value) {

        return value === id
          ? structuredClone(job)
          : null;

      },

      async updateUploadJob(value, changes, options) {

        assert(value === id);

        assert(options.expectedRevision === job.revision);

        job = {

          revision: job.revision + 1,

          job: {

            ...job.job,

            ...changes

          }

        };

        return structuredClone(job);

      }

    };

    const media = {

      async getMediaRecord(value) {

        return value === id
          ? structuredClone(record)
          : null;

      },

      async transitionMediaRecord(value, status, options) {

        assert(value === id);

        assert(options.expectedRevision === record.revision);

        record = {

          revision: record.revision + 1,

          media: transitionMedia(

            record.media,

            status,

            options

          )

        };

        return structuredClone(record);

      }

    };

    const engine = createUploadEngine({

      queue,

      media,

      files: {

        async getLocalMedia() {

          return local;

        }

      },

      lock: operation => operation(),

      permitted: () => online,

      resolveStorage: async () => storage,

      candidates: async options => {

        if (

          !storageAvailable ||

          options.visibility !== storage.visibility

        ) return [];

        return [storage];

      },

      verifyStorage: async () => ({

        status: "verified"

      }),

      inspect: async () => {

        reads++;

        return remote;

      },

      upload: async (storageId, path, uploaded) => {

        writes++;

        assert(storageId === storage.id);

        assert(uploaded === blob);

        remote = {

          sha: gitSHA,

          size: blob.size

        };

        if (interruptAfterWrite) {

          interruptAfterWrite = false;

          failure("NETWORK_ERROR");

        }

        return remote;

      },

      verifyPublic: async (storageId, path, expected) => {

        publicChecks++;

        if (publicVerificationFails) {

          failure("PUBLIC_IMAGE_UNAVAILABLE");

        }

        return {

          verified: true,

          sha: expected.expectedSha,

          size: expected.expectedSize

        };

      },

      recordWriteCheck: () => true

    });

    return {

      id,

      engine,

      publish: options => engine.publishImage(id, {

        confirmed: true,

        ...options

      }),

      state: () => record.media.status,

      job: () => structuredClone(job.job),

      writes: () => writes,

      reads: () => reads,

      publicChecks: () => publicChecks,

      setOnline(value) {

        online = value;

      },

      setStorageVisibility(value) {

        storage.visibility = value;

      },

      setRemote(value) {

        remote = value;

      },

      setLocal(value) {

        local = value;

      },

      setPublicVerificationFails(value) {

        publicVerificationFails = value;

      }

    };

  }

  /* ==============================================
     Integrity
  ============================================== */

  await test("Integrity / Git empty-text fixture", async () => {

    const sha = await calculateGitBlobSHA(

      new Blob(["hello\n"])

    );

    assert(

      sha === "ce013625030ba8dba906f756967f9e9ca394464a"

    );

  });

  await test("Integrity / Missing local binary rejected", async () => {

    const item = await fixture();

    item.setLocal(null);

    const result = await item.publish();

    assert(result.code === "LOCAL_MEDIA_INTEGRITY_FAILED");

    assert(item.writes() === 0);

  });

  /* ==============================================
     Confirmation and privacy
  ============================================== */

  await test("Safety / Publication requires confirmation", async () => {

    const item = await fixture();

    const result = await item.engine.publishImage(item.id);

    assert(result.code === "CONFIRMATION_REQUIRED");

    assert(item.writes() === 0);

  });

  await test("Privacy / Private media has no public URL", async () => {

    const item = await fixture({

      visibility: "private"

    });

    const result = await item.publish();

    assert(result.published);

    assert(result.url === null);

    assert(item.publicChecks() === 0);

  });

  await test("Privacy / Wrong storage visibility rejected", async () => {

    const item = await fixture({

      visibility: "private"

    });

    item.setStorageVisibility("public");

    const result = await item.publish();

    assert(!result.published);

    assert(item.writes() === 0);

  });

  await test("Transparency / Opaque image requires approval", async () => {

    const item = await fixture({

      hasAlpha: false

    });

    const result = await item.publish();

    assert(

      result.code === "TRANSPARENCY_CONFIRMATION_REQUIRED"

    );

    assert(item.writes() === 0);

  });

  await test("Transparency / Explicit approval permits publication", async () => {

    const item = await fixture({

      hasAlpha: false

    });

    await item.engine.approveOpaque(item.id, {

      confirmed: true

    });

    const result = await item.publish();

    assert(result.published);

    assert(item.writes() === 1);

  });

  /* ==============================================
     Offline and storage routing
  ============================================== */

  await test("Offline / Queued image remains local", async () => {

    const item = await fixture({

      online: false

    });

    const result = await item.publish();

    assert(result.code === "REMOTE_DEFERRED");

    assert(item.state() === "queued");

    assert(item.writes() === 0);

    assert(item.reads() === 0);

  });

  await test("Offline / Publication after reconnection", async () => {

    const item = await fixture({

      online: false

    });

    await item.publish();

    item.setOnline(true);

    const result = await item.publish();

    assert(result.published);

    assert(item.writes() === 1);

  });

  await test("Routing / No eligible storage", async () => {

    const item = await fixture({

      storageAvailable: false

    });

    const result = await item.publish();

    assert(result.code === "NO_UPLOAD_STORAGE");

    assert(item.state() === "queued");

    assert(item.writes() === 0);

  });

  /* ==============================================
     Verified publication
  ============================================== */

  await test("Publication / Verified public image", async () => {

    const item = await fixture();

    const result = await item.publish();

    assert(result.published);

    assert(item.state() === "published");

    assert(item.writes() === 1);

    assert(item.publicChecks() === 1);

    assert(result.url.startsWith(

      "https://raw.githubusercontent.com/"

    ));

    assert(Boolean(result.verifiedAt));

  });

  await test("Publication / Repeated publication is idempotent", async () => {

    const item = await fixture();

    const first = await item.publish();

    const second = await item.publish();

    assert(first.url === second.url);

    assert(item.writes() === 1);

  });

  await test("Publication / Stored URL remains readable offline", async () => {

    const item = await fixture();

    const first = await item.publish();

    item.setOnline(false);

    const saved = await item.engine.getPublishedImage(

      item.id

    );

    assert(saved.url === first.url);

    assert(item.writes() === 1);

  });

  /* ==============================================
     Recovery
  ============================================== */

  await test("Recovery / Interrupted write becomes uncertain", async () => {

    const item = await fixture({

      interruptAfterWrite: true

    });

    const result = await item.publish();

    assert(!result.published);

    assert(item.state() === "uncertain");

    assert(item.writes() === 1);

  });

  await test("Recovery / Existing content is not uploaded twice", async () => {

    const item = await fixture({

      interruptAfterWrite: true

    });

    await item.publish();

    const result = await item.publish();

    assert(result.published);

    assert(item.writes() === 1);

    assert(item.state() === "published");

  });

  await test("Recovery / Absent remote file requires retry", async () => {

    const item = await fixture({

      interruptAfterWrite: true

    });

    await item.publish();

    item.setRemote(null);

    const result = await item.publish();

    assert(result.code === "REMOTE_FILE_ABSENT");

    assert(item.state() === "failed");

    const blocked = await item.publish();

    assert(blocked.code === "RETRY_CONFIRMATION_REQUIRED");

    assert(item.writes() === 1);

  });

  await test("Recovery / Explicit retry uses original destination", async () => {

    const item = await fixture({

      interruptAfterWrite: true

    });

    await item.publish();

    item.setRemote(null);

    await item.publish();

    const result = await item.publish({

      retryFailed: true

    });

    assert(result.published);

    assert(item.writes() === 2);

  });

  await test("Conflict / Existing different content never overwritten", async () => {

    const item = await fixture();

    item.setRemote({

      sha: "0".repeat(40),

      size: 100

    });

    const result = await item.publish();

    assert(result.code === "REMOTE_CONTENT_MISMATCH");

    assert(item.writes() === 0);

    assert(item.state() === "uncertain");

  });

  await test("Verification / Unconfirmed public URL is not returned", async () => {

    const item = await fixture({

      publicVerificationFails: true

    });

    const result = await item.publish();

    assert(!result.published);

    assert(!result.url);

    assert(item.state() === "uncertain");

  });

  await test("Verification / Public URL recovery without another write", async () => {

    const item = await fixture({

      publicVerificationFails: true

    });

    await item.publish();

    item.setPublicVerificationFails(false);

    const result = await item.publish();

    assert(result.published);

    assert(item.writes() === 1);

  });

  /* ==============================================
     Batch control
  ============================================== */

  await test("Batch / Duplicate IDs are processed once", async () => {

    const item = await fixture();

    const result = await item.engine.publishImages(

      [item.id, item.id],

      { confirmed: true }

    );

    assert(result.total === 1);

    assert(result.published === 1);

    assert(item.writes() === 1);

  });

  await test("Batch / Pre-aborted operation writes nothing", async () => {

    const item = await fixture();

    const controller = new AbortController();

    controller.abort();

    const result = await item.engine.publishImages(

      [item.id],

      {

        confirmed: true,

        signal: controller.signal

      }

    );

    assert(result.cancelled);

    assert(result.remaining === 1);

    assert(item.writes() === 0);

  });

  /* ==============================================
     Report
  ============================================== */

  const passed = results.filter(

    item => item.status === "PASS"

  ).length;

  return {

    suite: "hosting-upload-engine",

    name: "Upload Engine Diagnostics",

    version: "1.0.0",

    foundation: "02.05",

    valid: passed === results.length,

    total: results.length,

    passed,

    failed: results.length - passed,

    skipped: 0,

    coverage: {

      confirmation: true,

      transparencyApproval: true,

      destinationPrivacy: true,

      binaryIntegrity: true,

      offlinePolicy: true,

      publicationLifecycle: true,

      uncertainWriteRecovery: true,

      duplicateProtection: true,

      remoteConflictProtection: true,

      batchControl: true,

      realGitHubUpload: false,

      persistentQueueIntegration: false,

      browserRestart: false

    },

    results

  };

}
