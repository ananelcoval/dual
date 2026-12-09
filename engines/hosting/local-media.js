
/* ==================================================
   DUAL.
   Hosting Engine — Local Media Storage
   Version 1.2.0
================================================== */

import {

  calculateImageHash,

  PROCESSING_LIMITS

} from "./processing.js";
import hostingEvents from "./events.js";

const DATABASE_NAME = "dual.hosting.media";

const DATABASE_VERSION = 1;

const STORE_NAME = "images";

function fail(message, code) {

  const error = new Error(message);

  error.code = code;

  return error;

}

function validateId(id) {

  if (

    typeof id !== "string" ||

    !/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}$/.test(id)

  ) {

    throw fail(

      "Некорректный ID изображения.",

      "INVALID_ID"

    );

  }

  return id;

}

function validateBlob(blob) {

  if (

    !(blob instanceof Blob) ||

    blob.size === 0 ||

    blob.size > PROCESSING_LIMITS.inputBytes

  ) {

    throw fail(

      "Некорректный файл изображения.",

      "INVALID_IMAGE"

    );

  }

}

function validateRevision(revision) {

  if (

    !Number.isSafeInteger(revision) ||

    revision < 1

  ) {

    throw fail(

      "Необходима текущая ревизия.",

      "REVISION_REQUIRED"

    );

  }

}

export function createLocalMediaStore({

  databaseName = DATABASE_NAME,

  onChange = null

} = {}) {

  let database = null;

  let opening = null;
  /* ==============================================
     Confirmed binary change notification
  ============================================== */

  function notifyCommittedChange(detail) {

    if (typeof onChange !== "function") return;

    try {

      const result = onChange(

        Object.freeze({ ...detail })

      );

      if (

        result &&

        typeof result.then === "function"

      ) {

        Promise.resolve(result).catch(() => {

          console.warn(

            "[DUAL Hosting] Binary change notification failed."

          );

        });

      }

    } catch {

      // A notification failure must never

      // invalidate a committed transaction.

      console.warn(

        "[DUAL Hosting] Binary change notification failed."

      );

    }

  }
  /* ==============================================
     Database initialization
  ============================================== */

  async function open() {

    if (database) return database;

    if (opening) return opening;

    if (typeof indexedDB === "undefined") {

      throw fail(

        "IndexedDB недоступен.",

        "LOCAL_MEDIA_UNAVAILABLE"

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

          db.createObjectStore(STORE_NAME, {

            keyPath: "id"

          });

        }

      };

      request.onerror = () => reject(

        request.error ||

        fail("Ошибка открытия базы.", "DATABASE_FAILED")

      );

      request.onblocked = () => {

        blocked = true;

        reject(fail(

          "База открыта в другой вкладке.",

          "DATABASE_BLOCKED"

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

          if (database === db) {

            database = null;

          }

        };

        db.onclose = () => {

          if (database === db) {

            database = null;

          }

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

  /* ==============================================
     Atomic transactions
  ============================================== */

  async function transaction(mode, operation) {

    const db = await open();

    return new Promise((resolve, reject) => {

      const tx = db.transaction(

        STORE_NAME,

        mode

      );

      const store = tx.objectStore(STORE_NAME);

      let result;

      let failure = null;

      let committedChange = null;

      function setResult(value, change = null) {

        result = value;

        committedChange = change;

      }

      function abort(error) {

        failure = error;

        try {

          tx.abort();

        } catch {

          reject(error);

        }

      }

      tx.oncomplete = () => {

        resolve(result);

        if (

          mode === "readwrite" &&

          committedChange

        ) {

          notifyCommittedChange(committedChange);

        }

      };

      tx.onabort = () => reject(

        failure ||

        tx.error ||

        fail(

          "Локальная операция прервана.",

          "LOCAL_TRANSACTION_ABORTED"

        )

      );

      tx.onerror = () => {

        failure = failure || tx.error;

      };

      try {

        operation(store, setResult, abort);

      } catch (error) {

        abort(error);

      }

    });

  }

  /* ==============================================
     Preserve original
  ============================================== */

  async function stageOriginal(id, blob) {

    validateId(id);

    validateBlob(blob);

    const hash = await calculateImageHash(blob);

    const now = new Date().toISOString();

    const record = {

      id,

      revision: 1,

      original: blob,

      originalHash: hash,

      originalName: blob.name || null,

      processed: null,

      processedMetadata: null,

      processedHash: null,

      createdAt: now,

      updatedAt: now

    };

    return transaction(

      "readwrite",

      (store, setResult, abort) => {

        const request = store.get(id);

        request.onsuccess = () => {

          if (request.result) {

            abort(fail(

              "Оригинал уже сохранён.",

              "LOCAL_MEDIA_EXISTS"

            ));

            return;

          }

          store.add(record);

          setResult({

            id,

            revision: 1,

            originalHash: hash

          }, {

            mediaId: id,

            operation: "original-saved",

            revision: 1,

            originalAvailable: true,

            processedAvailable: false

          });

        };

      }

    );

  }

  /* ==============================================
     Read local media
  ============================================== */

  async function getLocalMedia(id) {

    validateId(id);

    return transaction(

      "readonly",

      (store, setResult) => {

        const request = store.get(id);

        request.onsuccess = () => {

          setResult(request.result || null);

        };

      }

    );

  }

  /* ==============================================
     Save processed version
  ============================================== */

  async function saveProcessed(

    id,

    result,

    { expectedRevision } = {}

  ) {

    validateId(id);

    validateRevision(expectedRevision);

    validateBlob(result?.blob);

    if (

      result.processed?.size !== result.blob.size ||

      result.processed?.mimeType !== result.blob.type

    ) {

      throw fail(

        "Метаданные результата не совпадают.",

        "PROCESSED_METADATA_MISMATCH"

      );

    }

    const hash = await calculateImageHash(result.blob);

    if (hash !== result.processed.sha256) {

      throw fail(

        "Контрольная сумма не совпадает.",

        "PROCESSED_HASH_MISMATCH"

      );

    }

    return transaction(

      "readwrite",

      (store, setResult, abort) => {

        const request = store.get(id);

        request.onsuccess = () => {

          const current = request.result;

          if (!current) {

            abort(fail(

              "Оригинал не найден.",

              "LOCAL_MEDIA_NOT_FOUND"

            ));

            return;

          }

          if (current.revision !== expectedRevision) {

            abort(fail(

              "Локальная запись изменилась.",

              "LOCAL_REVISION_CONFLICT"

            ));

            return;

          }

          if (

            current.originalHash !==

            result.original?.sha256

          ) {

            abort(fail(

              "Результат относится к другому оригиналу.",

              "ORIGINAL_HASH_MISMATCH"

            ));

            return;

          }

          const updated = {

            ...current,

            revision: current.revision + 1,

            processed: result.blob,

            processedMetadata: structuredClone(

              result.processed

            ),

            processedHash: hash,

            updatedAt: new Date().toISOString()

          };

          store.put(updated);

          setResult({

            id,

            revision: updated.revision,

            processedHash: hash

          }, {

            mediaId: id,

            operation: "processed-saved",

            revision: updated.revision,

            originalAvailable:

              updated.original instanceof Blob,

            processedAvailable: true

          });

        };

      }

    );

  }

  /* ==============================================
     Local storage inspection
  ============================================== */

  async function listLocalMediaIds() {

    return transaction(

      "readonly",

      (store, setResult) => {

        const request = store.getAllKeys();

        request.onsuccess = () => {

          setResult(

            request.result

              .filter(key => typeof key === "string")

              .sort()

          );

        };

      }

    );

  }

  /* ==============================================
     Explicit local cleanup
  ============================================== */

  async function removeLocalMedia(

    id,

    {

      expectedRevision,

      confirmed = false

    } = {}

  ) {

    validateId(id);

    if (confirmed !== true) {

      throw fail(

        "Удаление требует подтверждения.",

        "CONFIRMATION_REQUIRED"

      );

    }

    validateRevision(expectedRevision);

    return transaction(

      "readwrite",

      (store, setResult, abort) => {

        const request = store.get(id);

        request.onsuccess = () => {

          const current = request.result;

          if (!current) {

            setResult(false);

            return;

          }

          if (current.revision !== expectedRevision) {

            abort(fail(

              "Локальная запись изменилась.",

              "LOCAL_REVISION_CONFLICT"

            ));

            return;

          }

          store.delete(id);

          setResult(true, {

            mediaId: id,

            operation: "removed",

            revision: null,

            originalAvailable: false,

            processedAvailable: false

          });

        };

      }

    );

  }
   
  /* ==============================================
     Release processed version only
  ============================================== */


  async function removeProcessed(

    id,

    {

      expectedRevision,

      confirmed = false

    } = {}

  ) {

    validateId(id);

    if (confirmed !== true) {

      throw fail(

        "Удаление требует подтверждения.",

        "CONFIRMATION_REQUIRED"

      );

    }

    validateRevision(expectedRevision);

    /* ==========================================
       Read and detach the original binary
       before replacing the IndexedDB record.
    ========================================== */

    const snapshot = await getLocalMedia(id);

    if (!snapshot) {

      throw fail(

        "Локальная запись не найдена.",

        "LOCAL_MEDIA_NOT_FOUND"

      );

    }

    if (snapshot.revision !== expectedRevision) {

      throw fail(

        "Локальная запись изменилась.",

        "LOCAL_REVISION_CONFLICT"

      );

    }

    if (

      !(snapshot.original instanceof Blob) ||

      snapshot.original.size === 0

    ) {

      throw fail(

        "Оригинал отсутствует.",

        "ORIGINAL_FILE_MISSING"

      );

    }

    if (!snapshot.processed) {

      return {

        id,

        removed: false,

        alreadyAbsent: true,

        revision: snapshot.revision,

        releasedBytes: 0

      };

    }

    /* ==========================================
       Materialize an independent binary copy.
       Do not retain a reference to an IndexedDB
       Blob that may be invalidated by replacement.
    ========================================== */

    let original;

    try {

      const buffer = await snapshot.original.arrayBuffer();

      if (snapshot.original instanceof File) {

        original = new File(

          [buffer],

          snapshot.original.name,

          {

            type: snapshot.original.type,

            lastModified: snapshot.original.lastModified

          }

        );

      } else {

        original = new Blob(

          [buffer],

          {

            type: snapshot.original.type

          }

        );

      }

    } catch (error) {

      throw fail(

        "Не удалось подготовить независимую копию оригинала.",

        "ORIGINAL_COPY_FAILED"

      );

    }

    if (

      original.size !== snapshot.original.size ||

      await calculateImageHash(original) !==

        snapshot.originalHash

    ) {

      throw fail(

        "Контрольная сумма оригинала не совпадает.",

        "ORIGINAL_HASH_MISMATCH"

      );

    }

    /* ==========================================
       Atomic replacement with revision control
    ========================================== */

    return transaction(

      "readwrite",

      (store, setResult, abort) => {

        const request = store.get(id);

        request.onsuccess = () => {

          const current = request.result;

          if (!current) {

            abort(fail(

              "Локальная запись не найдена.",

              "LOCAL_MEDIA_NOT_FOUND"

            ));

            return;

          }

          if (

            current.revision !== expectedRevision ||

            current.originalHash !== snapshot.originalHash

          ) {

            abort(fail(

              "Локальная запись изменилась.",

              "LOCAL_REVISION_CONFLICT"

            ));

            return;

          }

          if (!current.processed) {

            setResult({

              id,

              removed: false,

              alreadyAbsent: true,

              revision: current.revision,

              releasedBytes: 0

            });

            return;

          }

          const releasedBytes = current.processed.size;

          const updated = {

            ...current,

            revision: current.revision + 1,

            original,

            processed: null,

            processedMetadata: null,

            processedHash: null,

            updatedAt: new Date().toISOString()

          };

          store.put(updated);

          setResult({

            id,

            removed: true,

            alreadyAbsent: false,

            revision: updated.revision,

            releasedBytes

          }, {

            mediaId: id,

            operation: "processed-removed",

            revision: updated.revision,

            originalAvailable: true,

            processedAvailable: false

          });

        };

      }

    );

  }
   
  /* ==============================================
     Runtime lifecycle
  ============================================== */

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

    stageOriginal,

    getLocalMedia,

    saveProcessed,

    listLocalMediaIds,

    removeLocalMedia,

    removeProcessed,

    close

  });

}

export const localMedia = createLocalMediaStore({

  onChange: detail =>

    hostingEvents.notifyBinaryChanged(detail)

});

export default localMedia;
