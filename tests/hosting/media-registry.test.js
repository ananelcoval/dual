
/* ==================================================
   DUAL.
   Hosting — Media Registry Diagnostics
   Version 1.0.0
================================================== */

import {
  createMediaRegistry
} from "../../engines/hosting/media-registry.js";

import {
  createMediaPath,
  MEDIA_STATUS
} from "../../engines/hosting/media-model.js";

import {
  registerAdapter
} from "../../core/storage.js";

export async function runMediaRegistryTests() {

  const results = [];
  const records = new Map();

  const provider =
    `diagnostic-${crypto.randomUUID()}`;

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

  const registry = createMediaRegistry({

    provider,

    resolveStorage: async id => {

      const storages = {

        "media-01": {
          purpose: "media",
          visibility: "public"
        },

        "private-01": {
          purpose: "media",
          visibility: "private"
        },

        "data-01": {
          purpose: "data",
          visibility: "private"
        }

      };

      return storages[id] || null;

    }

  });

  function assert(condition) {

    if (!condition) {
      throw new Error("Assertion failed");
    }

  }

  async function rejects(operation, code) {

    try {

      await operation();

    } catch (error) {

      if (code) {
        assert(error.code === code);
      }

      return;

    }

    throw new Error("Expected rejection");

  }

  async function test(name, operation) {

    records.clear();

    const started = performance.now();

    try {

      await operation();

      results.push({

        group: "Media Registry",

        name,

        status: "PASS",

        duration: performance.now() - started

      });

    } catch (error) {

      results.push({

        group: "Media Registry",

        name,

        status: "FAIL",

        error: error.message,

        duration: performance.now() - started

      });

    }

  }

  const original = {

    mimeType: "image/png",

    width: 800,

    height: 1200,

    size: 500000,

    hasAlpha: true,

    sha256: null

  };

  const processed = {

    ...original,

    mimeType: "image/webp",

    size: 100000

  };

  const fresh = (changes = {}) =>

    registry.registerMedia({

      name: "Test image",

      original,

      ...changes

    });

  const enqueue = async record =>

    registry.transitionMediaRecord(

      record.media.id,

      MEDIA_STATUS.QUEUED,

      {

        expectedRevision: record.revision,

        processed

      }

    );

  await test("Registration / Initial revision", async () => {

    const record = await fresh();

    assert(record.revision === 1);

    assert(record.media.status === "local");

  });

  await test("Registration / Unique identities", async () => {

    const a = await fresh();

    const b = await fresh();

    assert(a.media.id !== b.media.id);

  });

  await test("Registration / Duplicate rejected", async () => {

    const record = await fresh();

    await rejects(() => fresh({

      id: record.media.id

    }));

  });

  await test("Read / Stored metadata", async () => {

    const record = await fresh();

    const saved = await registry.getMediaRecord(
      record.media.id
    );

    assert(saved.media.id === record.media.id);

    assert(saved.media.original.size === 500000);

    assert(saved.revision === record.revision);

  });

  await test("Read / Missing record", async () => {

    assert(

      await registry.getMediaRecord(
        "missing-image"
      ) === null

    );

  });

  await test("Read / Invalid identifier", async () => {

    await rejects(

      () => registry.getMediaRecord("../invalid"),

      "INVALID_ID"

    );

  });

  await test("Privacy / Metadata remains private", async () => {

    await fresh({
      visibility: "public"
    });

    const stored = [...records.values()][0];

    assert(stored.visibility === "private");

  });

  await test("Update / Rename increments revision", async () => {

    const record = await fresh();

    const renamed = await registry.renameMediaRecord(

      record.media.id,

      "Renamed",

      {
        expectedRevision: record.revision
      }

    );

    assert(renamed.revision === 2);

    assert(renamed.media.name === "Renamed");

    assert(renamed.media.id === record.media.id);

  });

  await test("Update / Revision required", async () => {

    const record = await fresh();

    await rejects(

      () => registry.renameMediaRecord(

        record.media.id,

        "Renamed"

      ),

      "REVISION_REQUIRED"

    );

  });

  await test("Update / Stale revision rejected", async () => {

    const record = await fresh();

    await registry.renameMediaRecord(

      record.media.id,

      "First",

      {
        expectedRevision: record.revision
      }

    );

    await rejects(

      () => registry.renameMediaRecord(

        record.media.id,

        "Second",

        {
          expectedRevision: record.revision
        }

      ),

      "MEDIA_REVISION_CONFLICT"

    );

  });

  await test("Update / Concurrent revision conflict", async () => {

    const record = await fresh();

    const outcomes = await Promise.allSettled([

      registry.renameMediaRecord(
        record.media.id,
        "First",
        {
          expectedRevision: record.revision
        }
      ),

      registry.renameMediaRecord(
        record.media.id,
        "Second",
        {
          expectedRevision: record.revision
        }
      )

    ]);

    assert(

      outcomes.filter(
        item => item.status === "fulfilled"
      ).length === 1

    );

    assert(

      outcomes.filter(
        item => item.status === "rejected"
      ).length === 1

    );

  });

  await test("Lifecycle / Queue persistence", async () => {

    const record = await enqueue(await fresh());

    assert(record.media.status === "queued");

    assert(record.revision === 2);

    const saved = await registry.getMediaRecord(
      record.media.id
    );

    assert(saved.media.processed.size === 100000);

  });

  await test("Lifecycle / Invalid transition rejected", async () => {

    const record = await fresh();

    await rejects(

      () => registry.transitionMediaRecord(

        record.media.id,

        MEDIA_STATUS.PUBLISHED,

        {
          expectedRevision: record.revision
        }

      ),

      "INVALID_TRANSITION"

    );

  });

  async function assign(record, storageId) {

    return registry.transitionMediaRecord(

      record.media.id,

      MEDIA_STATUS.UPLOADING,

      {

        expectedRevision: record.revision,

        destination: {

          storageId,

          path: createMediaPath(record.media)

        }

      }

    );

  }

  await test("Destination / Public storage accepted", async () => {

    const record = await enqueue(

      await fresh({
        visibility: "public"
      })

    );

    const assigned = await assign(
      record,
      "media-01"
    );

    assert(assigned.media.status === "uploading");

    assert(

      assigned.media.destination.storageId ===
      "media-01"

    );

  });

  await test("Destination / Private storage accepted", async () => {

    const record = await enqueue(await fresh());

    const assigned = await assign(
      record,
      "private-01"
    );

    assert(assigned.media.status === "uploading");

  });

  await test("Destination / Private image cannot become public", async () => {

    const record = await enqueue(await fresh());

    await rejects(

      () => assign(record, "media-01"),

      "INVALID_MEDIA_STORAGE"

    );

  });

  await test("Destination / Data repository rejected", async () => {

    const record = await enqueue(await fresh());

    await rejects(

      () => assign(record, "data-01"),

      "INVALID_MEDIA_STORAGE"

    );

  });

  await test("Destination / Unknown storage rejected", async () => {

    const record = await enqueue(await fresh());

    await rejects(

      () => assign(record, "missing-01"),

      "INVALID_MEDIA_STORAGE"

    );

  });

  await test("Listing / Stable identifiers", async () => {

    await fresh({ id: "image-b" });

    await fresh({ id: "image-a" });

    const ids = await registry.listMediaIds();

    assert(ids.length === 2);

    assert(ids[0] === "image-a");

    assert(ids[1] === "image-b");

  });

  await test("Listing / Visibility filter", async () => {

    await fresh({
      visibility: "public"
    });

    await fresh();

    const result = await registry.listMediaRecords({

      visibility: "public"

    });

    assert(result.total === 1);

    assert(

      result.items[0].media.visibility === "public"

    );

  });

  await test("Listing / Status filter", async () => {

    await fresh();

    await enqueue(await fresh());

    const result = await registry.listMediaRecords({

      status: "queued"

    });

    assert(result.total === 1);

  });

  await test("Listing / Pagination", async () => {

    await fresh({ id: "image-a" });

    await fresh({ id: "image-b" });

    await fresh({ id: "image-c" });

    const first = await registry.listMediaRecords({

      offset: 0,

      limit: 2

    });

    const second = await registry.listMediaRecords({

      offset: 2,

      limit: 2

    });

    assert(first.total === 3);

    assert(first.items.length === 2);

    assert(first.hasMore === true);

    assert(second.items.length === 1);

    assert(second.hasMore === false);

  });

  await test("Listing / Invalid pagination", async () => {

    await rejects(

      () => registry.listMediaRecords({
        limit: 0
      }),

      "INVALID_PAGINATION"

    );

  });

  await test("Integrity / Returned values are independent", async () => {

    const record = await fresh();

    record.media.name = "Modified externally";

    const saved = await registry.getMediaRecord(
      record.media.id
    );

    assert(saved.media.name === "Test image");

  });

  records.clear();

  const passed = results.filter(
    item => item.status === "PASS"
  ).length;

  const failed = results.length - passed;

  return {

    name: "Media Registry Diagnostics",

    version: "1.0.0",

    foundation: "02.03",

    valid: failed === 0,

    total: results.length,

    passed,

    failed,

    skipped: 0,

    coverage: {

      registration: true,

      revisions: true,

      metadataPrivacy: true,

      destinationValidation: true,

      pagination: true,

      productionWrites: false,

      remoteSynchronization: false

    },

    results

  };

}
