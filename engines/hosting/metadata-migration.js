
/* ==================================================
   DUAL.
   Hosting Engine — Metadata Migration
   Version 1.0.0
================================================== */

import {
  readRecord,
  write,
  list,
  registerAdapter,
  hasAdapter
} from "../../core/storage.js";

import {
  hostingMetadata,
  HOSTING_METADATA_PROVIDER
} from "./metadata-storage.js";

export const METADATA_MIGRATION_VERSION = "1.0.0";

const MIGRATION_VERSION = 1;

const MARKER_KEY = "hosting/metadata-migration";

const INTERNAL_MARKER =
  "system/hosting/_metadata/migration-v1";

const PREFIXES = Object.freeze([
  "hosting/media",
  "hosting/upload-queue",
  "hosting/publication-intents"
]);

const SCOPE = "system";

const LOCK_NAME =
  "dual:hosting:metadata-migration";

function fail(message, code) {

  const error = new Error(message);

  error.code = code;

  throw error;

}

function canonical(value) {

  if (Array.isArray(value)) {

    return value.map(canonical);

  }

  if (value && typeof value === "object") {

    return Object.fromEntries(

      Object.keys(value)
        .sort()
        .map(key => [
          key,
          canonical(value[key])
        ])

    );

  }

  return value;

}

function equal(a, b) {

  return JSON.stringify(canonical(a)) ===
    JSON.stringify(canonical(b));

}

function isHostingKey(key) {

  return typeof key === "string" &&

    PREFIXES.some(prefix =>

      key.startsWith(`${prefix}/`) &&

      /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}$/
        .test(key.slice(prefix.length + 1))

    );

}

function validateMarker(marker) {

  if (

    marker?.version !== MIGRATION_VERSION ||

    marker.completed !== true ||

    typeof marker.id !== "string" ||

    !marker.id ||

    !Number.isSafeInteger(marker.recordCount) ||

    marker.recordCount < 0 ||

    !Number.isFinite(Date.parse(marker.completedAt))

  ) {

    fail(
      "Некорректная отметка миграции.",
      "INVALID_MIGRATION_MARKER"
    );

  }

  return marker;

}

function validateSourceRecord(key, record) {

  if (

    !isHostingKey(key) ||

    !record ||

    record.scope !== SCOPE ||

    record.schemaVersion !== 1 ||

    record.visibility !== "private" ||

    !Number.isSafeInteger(record.revision) ||

    record.revision < 1 ||

    !record.data ||

    record.data.id !== key.split("/").at(-1) ||

    record.data.schemaVersion !== 1

  ) {

    fail(
      "Некорректная исходная запись.",
      "INVALID_MIGRATION_RECORD"
    );

  }

  return record;

}

/* ==============================================
   Internal migration marker

   Stored in the same IndexedDB database as
   the migrated records, outside media indexes.
============================================== */

async function markerTransaction(
  adapter,
  mode,
  operation
) {

  const db = await adapter.open();

  return new Promise((resolve, reject) => {

    const tx = db.transaction("records", mode);

    const store = tx.objectStore("records");

    let result;

    tx.oncomplete = () => resolve(result);

    tx.onabort = () => reject(

      tx.error || new Error(
        "Migration marker transaction aborted."
      )

    );

    tx.onerror = () => reject(

      tx.error || new Error(
        "Migration marker transaction failed."
      )

    );

    try {

      operation(store, value => {

        result = value;

      });

    } catch (error) {

      try {

        tx.abort();

      } catch {}

      reject(error);

    }

  });

}

export async function readMigrationMarker(adapter) {

  return markerTransaction(

    adapter,

    "readonly",

    (store, setResult) => {

      const request = store.get(INTERNAL_MARKER);

      request.onsuccess = () => {

        setResult(
          request.result?.marker ?? null
        );

      };

    }

  );

}

async function saveMigrationMarker(
  adapter,
  marker
) {

  validateMarker(marker);

  return markerTransaction(

    adapter,

    "readwrite",

    (store, setResult) => {

      store.add({

        key: INTERNAL_MARKER,

        marker: structuredClone(marker)

      });

      setResult(marker);

    }

  );

}

/* ==============================================
   Default source: existing managed local records
============================================== */

function createSource(provider = "local") {

  return {

    async listKeys() {

      const result = [];

      for (const prefix of PREFIXES) {

        const keys = await list({

          provider,

          scope: SCOPE,

          prefix

        });

        result.push(

          ...keys.filter(isHostingKey)

        );

      }

      return [...new Set(result)].sort();

    },

    async read(key) {

      return readRecord(key, {

        provider,

        scope: SCOPE,

        maxSchemaVersion: 1

      });

    },

    async readMarker() {

      const record = await readRecord(

        MARKER_KEY,

        {

          provider,

          scope: SCOPE,

          maxSchemaVersion: 1

        }

      );

      return record?.data ?? null;

    },

    async saveMarker(marker) {

      return write(

        MARKER_KEY,

        marker,

        {

          provider,

          scope: SCOPE,

          schemaVersion: 1,

          expectedRevision: 0,

          visibility: "private",

          source: "hosting-migration"

        }

      );

    }

  };

}

async function migrationLock(operation) {

  if (!navigator.locks?.request) {

    fail(
      "Безопасная миграция недоступна.",
      "MIGRATION_LOCK_UNAVAILABLE"
    );

  }

  return navigator.locks.request(

    LOCK_NAME,

    { mode: "exclusive" },

    operation

  );

}

/* ==============================================
   Controlled migration
============================================== */

export function createMetadataMigration({

  target = hostingMetadata,

  source = createSource(),

  lock = migrationLock

} = {}) {

  let ready = null;

  async function migrate() {

    return lock(async () => {

      const localMarker =
        await source.readMarker();

      const targetMarker =
        await readMigrationMarker(target);

      if (localMarker) {

        validateMarker(localMarker);

      }

      if (targetMarker) {

        validateMarker(targetMarker);

      }

      // A completed migration must never silently
      // restore stale records from the old storage.

      if (localMarker && !targetMarker) {

        fail(
          "Новое хранилище недоступно. " +
          "Требуется контролируемое восстановление.",
          "MIGRATED_DATABASE_MISSING"
        );

      }

      if (targetMarker) {

        if (

          localMarker &&

          !equal(localMarker, targetMarker)

        ) {

          fail(
            "Отметки миграции не совпадают.",
            "MIGRATION_MARKER_CONFLICT"
          );

        }

        // Recover interruption between the two
        // completion markers.

        if (!localMarker) {

          await source.saveMarker(targetMarker);

        }

        return {

          status: "already-completed",

          ...targetMarker

        };

      }

      const keys = await source.listKeys();

      let copied = 0;

      let reused = 0;

      for (const key of keys) {

        const original = validateSourceRecord(

          key,

          await source.read(key)

        );

        const fullKey = `${SCOPE}/${key}`;

        const existing = await target.read(fullKey);

        if (existing) {

          if (!equal(existing, original)) {

            fail(
              "Обнаружен конфликт при миграции.",
              "MIGRATION_RECORD_CONFLICT"
            );

          }

          reused++;

          continue;

        }

        // Preserve the entire managed record,
        // including its original revision.

        await target.write(

          fullKey,

          original,

          {

            previous: null,

            expectedRevision: 0

          }

        );

        copied++;

      }

      // Verify that every source record is present
      // and unchanged before declaring completion.

      const currentKeys = await source.listKeys();

      if (!equal(keys, currentKeys)) {

        fail(
          "Исходные записи изменились.",
          "MIGRATION_SOURCE_CHANGED"
        );

      }

      for (const key of keys) {

        const original = validateSourceRecord(

          key,

          await source.read(key)

        );

        const saved = await target.read(

          `${SCOPE}/${key}`

        );

        if (!equal(original, saved)) {

          fail(
            "Целостность переноса не подтверждена.",
            "MIGRATION_VERIFICATION_FAILED"
          );

        }

      }

      // Refuse unexpected destination records.

      const destinationKeys = (await target.list())

        .filter(key => key !== INTERNAL_MARKER)

        .sort();

      const expectedKeys = keys.map(

        key => `${SCOPE}/${key}`

      ).sort();

      if (!equal(destinationKeys, expectedKeys)) {

        fail(
          "Обнаружены посторонние записи.",
          "MIGRATION_DESTINATION_CONFLICT"
        );

      }

      const marker = {

        version: MIGRATION_VERSION,

        id: crypto.randomUUID(),

        completed: true,

        recordCount: keys.length,

        completedAt: new Date().toISOString()

      };

      // First persist the marker with the new data.
      // The second marker guards against silent
      // restoration of an old backup.

      await saveMigrationMarker(target, marker);

      await source.saveMarker(marker);

      return {

        status: "completed",

        ...marker,

        copied,

        reused

      };

    });

  }

  function ensure() {

    if (!ready) {

      ready = migrate().catch(error => {

        ready = null;

        throw error;

      });

    }

    return ready;

  }

  return Object.freeze({

    ensure

  });

}

/* ==============================================
   Managed Storage gateway

   All operations wait for migration completion.
============================================== */

export function createMetadataGateway({

  target = hostingMetadata,

  migration = createMetadataMigration({ target })

} = {}) {

  async function ensure() {

    return migration.ensure();

  }

  async function read(key) {

    await ensure();

    return target.read(key);

  }

  async function write(key, record, options) {

    await ensure();

    return target.write(key, record, options);

  }

  async function remove(key, options) {

    await ensure();

    return target.remove(key, options);

  }

  async function list(prefix = "") {

    await ensure();

    return (await target.list(prefix))

      .filter(key => key !== INTERNAL_MARKER);

  }

  async function query(options) {

    await ensure();

    return target.query(options);

  }

  async function findByHash(hash, options) {

    await ensure();

    return target.findByHash(hash, options);

  }

  return Object.freeze({

    ensure,

    read,

    write,

    remove,

    list,

    query,

    findByHash

  });

}

export const metadataMigration =
  createMetadataMigration();

export const metadataGateway =
  createMetadataGateway({

    target: hostingMetadata,

    migration: metadataMigration

  });

export function registerMetadataGateway() {

  if (!hasAdapter(HOSTING_METADATA_PROVIDER)) {

    registerAdapter(

      HOSTING_METADATA_PROVIDER,

      metadataGateway,

      {

        type: "indexeddb",

        visibility: "private",

        writable: true,

        capabilities: {

          atomicRevisionCheck: true,

          remote: false,

          binary: false

        }

      }

    );

  }

  return metadataGateway;

}

export default metadataGateway;
