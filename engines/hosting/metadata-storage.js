
/* ==================================================
   DUAL.
   Hosting Engine — Indexed Metadata Storage
   Version 1.0.0
================================================== */

import {
  registerAdapter,
  hasAdapter,
  StorageError
} from "../../core/storage.js";

export const HOSTING_METADATA_VERSION = "1.0.0";

export const HOSTING_METADATA_PROVIDER =
  "hosting-metadata";

const DATABASE_NAME = "dual.hosting.metadata";

const DATABASE_VERSION = 1;

const STORE_NAME = "records";

const PREFIXES = [
  "system/hosting/media/",
  "system/hosting/upload-queue/",
  "system/hosting/publication-intents/"
];

function fail(message, code) {

  return new StorageError(message, { code });

}

function validateKey(key) {

  if (
    typeof key !== "string" ||
    !/^[a-zA-Z0-9][a-zA-Z0-9._/-]*$/.test(key) ||
    !PREFIXES.some(prefix => key.startsWith(prefix))
  ) {

    throw fail(
      "Некорректный ключ Hosting.",
      "INVALID_HOSTING_KEY"
    );

  }

  return key;

}

function indexFields(key, record) {

  const data = record.data || {};

  const kind = key.startsWith(PREFIXES[0])
    ? "media"
    : key.startsWith(PREFIXES[1])
      ? "queue"
      : "intent";

  return {

    key,

    record,

    kind,

    visibility: data.visibility || "",

    status: data.status || data.phase || "",

    originalHash:
      data.original?.sha256 || "",

    processedHash:
      data.processed?.sha256 || ""

  };

}

export function createHostingMetadataAdapter({

  databaseName = DATABASE_NAME

} = {}) {

  let database = null;

  let opening = null;

  async function open() {

    if (database) return database;

    if (opening) return opening;

    if (typeof indexedDB === "undefined") {

      throw fail(
        "IndexedDB недоступен.",
        "METADATA_DATABASE_UNAVAILABLE"
      );

    }

    const task = new Promise((resolve, reject) => {

      const request = indexedDB.open(
        databaseName,
        DATABASE_VERSION
      );

      let blocked = false;

      request.onupgradeneeded = () => {

        const db = request.result;

        if (!db.objectStoreNames.contains(STORE_NAME)) {

          const store = db.createObjectStore(
            STORE_NAME,
            { keyPath: "key" }
          );

          store.createIndex(
            "kind",
            "kind",
            { unique: false }
          );

          store.createIndex(
            "kindStatus",
            ["kind", "status"],
            { unique: false }
          );

          store.createIndex(
            "kindVisibility",
            ["kind", "visibility"],
            { unique: false }
          );

          store.createIndex(
            "kindVisibilityStatus",
            ["kind", "visibility", "status"],
            { unique: false }
          );

          store.createIndex(
            "originalHash",
            ["kind", "visibility", "originalHash"],
            { unique: false }
          );

          store.createIndex(
            "processedHash",
            ["kind", "visibility", "processedHash"],
            { unique: false }
          );

        }

      };

      request.onerror = () => reject(

        request.error || fail(
          "Ошибка базы метаданных.",
          "METADATA_DATABASE_FAILED"
        )

      );

      request.onblocked = () => {

        blocked = true;

        reject(fail(
          "База открыта в другой вкладке.",
          "METADATA_DATABASE_BLOCKED"
        ));

      };

      request.onsuccess = () => {

        const db = request.result;

        if (blocked) {

          db.close();

          return;

        }

        database = db;

        db.onversionchange = () => {

          db.close();

          if (database === db) database = null;

        };

        db.onclose = () => {

          if (database === db) database = null;

        };

        resolve(db);

      };

    });

    opening = task;

    try {

      return await task;

    } finally {

      if (opening === task) opening = null;

    }

  }

  async function transaction(mode, operation) {

    const db = await open();

    return new Promise((resolve, reject) => {

      const tx = db.transaction(STORE_NAME, mode);

      const store = tx.objectStore(STORE_NAME);

      let result;

      let failure = null;

      function setResult(value) {

        result = value;

      }

      function abort(error) {

        failure = error;

        try {

          tx.abort();

        } catch {

          reject(error);

        }

      }

      tx.oncomplete = () => resolve(result);

      tx.onerror = () => {

        failure ||= tx.error;

      };

      tx.onabort = () => reject(

        failure ||
        tx.error ||
        fail(
          "Операция прервана.",
          "METADATA_TRANSACTION_ABORTED"
        )

      );

      try {

        operation(store, setResult, abort);

      } catch (error) {

        abort(error);

      }

    });

  }

  async function read(key) {

    validateKey(key);

    return transaction(
      "readonly",
      (store, setResult) => {

        const request = store.get(key);

        request.onsuccess = () => {

          setResult(
            request.result?.record ?? null
          );

        };

      }
    );

  }

  function checkRevision(current, options) {

    const revision = current?.revision ?? 0;

    if (

      options.expectedRevision !== undefined &&
      options.expectedRevision !== revision

    ) {

      throw fail(
        "Ревизия записи изменилась.",
        "REVISION_CONFLICT"
      );

    }

    if (

      options.previous !== undefined &&
      JSON.stringify(current) !==
        JSON.stringify(options.previous)

    ) {

      throw fail(
        "Запись изменилась.",
        "REVISION_CONFLICT"
      );

    }

  }

  async function write(key, record, options = {}) {

    validateKey(key);

    if (
      !record ||
      !Number.isSafeInteger(record.revision) ||
      record.revision < 1
    ) {

      throw fail(
        "Некорректная запись.",
        "INVALID_RECORD"
      );

    }

    const entry = indexFields(
      key,
      structuredClone(record)
    );

    return transaction(
      "readwrite",
      (store, setResult, abort) => {

        const request = store.get(key);

        request.onsuccess = () => {

          try {

            checkRevision(
              request.result?.record ?? null,
              options
            );

            store.put(entry);

            setResult(entry.record);

          } catch (error) {

            abort(error);

          }

        };

      }
    );

  }

  async function remove(key, options = {}) {

    validateKey(key);

    return transaction(
      "readwrite",
      (store, setResult, abort) => {

        const request = store.get(key);

        request.onsuccess = () => {

          try {

            checkRevision(
              request.result?.record ?? null,
              options
            );

            store.delete(key);

            setResult(true);

          } catch (error) {

            abort(error);

          }

        };

      }
    );

  }

  async function list(prefix = "") {

    return transaction(
      "readonly",
      (store, setResult) => {

        const range = prefix

          ? IDBKeyRange.bound(
              prefix,
              prefix + "\uffff"
            )

          : undefined;

        const request = store.getAllKeys(range);

        request.onsuccess = () => {

          setResult(

            request.result.filter(key =>

              typeof key === "string" &&
              key.startsWith(prefix)

            ).sort()

          );

        };

      }
    );

  }

  /* ==============================================
     Indexed queries
  ============================================== */

  async function query({

    kind = "media",

    visibility = null,

    status = null,

    offset = 0,

    limit = 100

  } = {}) {

    if (

      !["media", "queue", "intent"].includes(kind) ||

      !Number.isSafeInteger(offset) ||
      offset < 0 ||

      !Number.isSafeInteger(limit) ||
      limit < 1 ||
      limit > 500

    ) {

      throw fail(
        "Некорректный запрос.",
        "INVALID_METADATA_QUERY"
      );

    }

    let indexName = "kind";

    let value = kind;

    if (visibility !== null && status !== null) {

      indexName = "kindVisibilityStatus";

      value = [kind, visibility, status];

    } else if (visibility !== null) {

      indexName = "kindVisibility";

      value = [kind, visibility];

    } else if (status !== null) {

      indexName = "kindStatus";

      value = [kind, status];

    }

    return transaction(
      "readonly",
      (store, setResult) => {

        const index = store.index(indexName);

        const range = IDBKeyRange.only(value);

        const items = [];

        let total = 0;

        const count = index.count(range);

        count.onsuccess = () => {

          total = count.result;

        };

        const request = index.openCursor(range);

        let skipped = false;

        request.onsuccess = () => {

          const cursor = request.result;

          if (!cursor || items.length >= limit) {

            setResult({

              items,

              total,

              offset,

              limit,

              hasMore: offset + items.length < total

            });

            return;

          }

          if (!skipped && offset > 0) {

            skipped = true;

            cursor.advance(offset);

            return;

          }

          skipped = true;

          items.push(cursor.value.record);

          cursor.continue();

        };

      }
    );

  }

  async function findByHash(

    hash,

    {

      visibility = "private",

      type = "original"

    } = {}

  ) {

    if (

      typeof hash !== "string" ||
      !/^[a-f0-9]{64}$/i.test(hash) ||

      !["private", "public"].includes(visibility) ||

      !["original", "processed"].includes(type)

    ) {

      throw fail(
        "Некорректный поиск дубликатов.",
        "INVALID_HASH_QUERY"
      );

    }

    return transaction(
      "readonly",
      (store, setResult) => {

        const index = store.index(

          type === "original"

            ? "originalHash"

            : "processedHash"

        );

        const request = index.getAll(

          IDBKeyRange.only([

            "media",

            visibility,

            hash.toLowerCase()

          ])

        );

        request.onsuccess = () => {

          setResult(

            request.result.map(
              item => item.record
            )

          );

        };

      }
    );

  }

  async function close() {

    if (opening) {

      try {

        await opening;

      } catch {

        return;

      }

    }

    database?.close();

    database = null;

  }

  return Object.freeze({

    open,

    read,

    write,

    remove,

    list,

    query,

    findByHash,

    close

  });

}

export const hostingMetadata =
  createHostingMetadataAdapter();

export function registerHostingMetadata() {

  if (!hasAdapter(HOSTING_METADATA_PROVIDER)) {

    registerAdapter(

      HOSTING_METADATA_PROVIDER,

      hostingMetadata,

      {

        type: "indexeddb",

        visibility: "private",

        writable: true,

        capabilities: {

          remote: false,

          binary: false,

          atomicRevisionCheck: true

        }

      }

    );

  }

  return hostingMetadata;

}

export default hostingMetadata;
