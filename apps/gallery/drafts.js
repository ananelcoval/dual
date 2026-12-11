
// ==================================================
// DUAL. — Gallery Import Drafts
// Version 1.3.0
// ==================================================

import {
  getActiveProfileId,
  isValidProfile
} from "../../core/profiles.js";

export const GALLERY_DRAFTS_VERSION = "1.3.0";

const SCHEMA_VERSION = 1;

const DATABASE_NAME = "dual.gallery.drafts";

const DATABASE_VERSION = 1;

const DRAFT_STORE = "drafts";

const FILE_STORE = "files";

const MAX_INPUT_BYTES = 30 * 1024 * 1024;

const DRAFT_ID_PATTERN =
  /^draft-[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;

const FILE_ID_PATTERN =
  /^import-[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;


// ==================================================
// Errors and validation
// ==================================================

export class GalleryDraftError extends Error {

  constructor(message, code) {

    super(message);

    this.name = "GalleryDraftError";

    this.code = code;

  }

}

function fail(message, code) {

  throw new GalleryDraftError(message, code);

}

function validateProfile(profileId) {

  if (

    !["ananel", "milena"].includes(profileId) ||

    !isValidProfile(profileId)

  ) {

    fail(

      "Пространство недоступно.",

      "INVALID_PROFILE"

    );

  }

  return profileId;

}

function validateDraftId(id) {

  if (

    typeof id !== "string" ||

    !DRAFT_ID_PATTERN.test(id)

  ) {

    fail(

      "Некорректный ID черновика.",

      "INVALID_DRAFT_ID"

    );

  }

  return id;

}

function validateFileId(id) {

  if (

    typeof id !== "string" ||

    !FILE_ID_PATTERN.test(id)

  ) {

    fail(

      "Некорректный ID фотографии.",

      "INVALID_DRAFT_FILE_ID"

    );

  }

  return id;

}

function validateRevision(revision) {

  if (

    !Number.isSafeInteger(revision) ||

    revision < 1

  ) {

    fail(

      "Необходима текущая ревизия.",

      "DRAFT_REVISION_REQUIRED"

    );

  }

}

function validateName(value) {

  if (

    typeof value !== "string" ||

    !value.trim() ||

    value.trim().length > 180

  ) {

    fail(

      "Некорректное название.",

      "INVALID_DRAFT_NAME"

    );

  }

  return value.trim();

}

function validateFolderId(value) {

  if (value == null) return null;

  if (

    typeof value !== "string" ||

    !/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,159}$/

      .test(value)

  ) {

    fail(

      "Некорректная папка.",

      "INVALID_DRAFT_FOLDER"

    );

  }

  return value;

}

function checkAbort(signal) {

  if (signal?.aborted) {

    throw new DOMException(

      "Операция отменена.",

      "AbortError"

    );

  }

}


// ==================================================
// Import options
// ==================================================

function normalizeOverrides(value = {}) {

  if (

    !value ||

    typeof value !== "object" ||

    Array.isArray(value)

  ) {

    fail(

      "Некорректные параметры импорта.",

      "INVALID_DRAFT_OPTIONS"

    );

  }

  const result = {};

  const validators = {

    import: {

      namingMode: value =>

        ["original", "custom"].includes(value),

      duplicatePolicy: value =>

        ["ask", "reuse", "skip", "allow"]

          .includes(value),

      autoCopyAfterUpload: value =>

        typeof value === "boolean"

    },

    processing: {

      mode: value =>

        ["smart", "detail", "compact", "original"]

          .includes(value),

      preserveTransparency: value =>

        typeof value === "boolean"

    }

  };

  for (const [section, fields] of

    Object.entries(value)

  ) {

    if (

      !Object.hasOwn(validators, section) ||

      !fields ||

      typeof fields !== "object" ||

      Array.isArray(fields)

    ) {

      fail(

        "Недопустимый раздел настроек.",

        "INVALID_DRAFT_OPTIONS"

      );

    }

    result[section] = {};

    for (const [key, option] of

      Object.entries(fields)

    ) {

      if (

        !Object.hasOwn(

          validators[section],

          key

        ) ||

        !validators[section][key](option)

      ) {

        fail(

          "Некорректный параметр импорта.",

          "INVALID_DRAFT_OPTIONS"

        );

      }

      result[section][key] = option;

    }

  }

  return result;

}

function normalizeOptions({

  folderId = null,

  visibility = null,

  overrides = {}

} = {}) {

  if (

    visibility !== null &&

    !["public", "private"].includes(visibility)

  ) {

    fail(

      "Некорректная видимость.",

      "INVALID_VISIBILITY"

    );

  }

  return {

    folderId: validateFolderId(folderId),

    visibility,

    overrides: normalizeOverrides(overrides)

  };

}


// ==================================================
// File normalization
// ==================================================

function normalizeFiles(input) {

  if (!Array.isArray(input)) {

    fail(

      "Некорректный список фотографий.",

      "INVALID_DRAFT_FILES"

    );

  }

  const ids = new Set();

  return input.map(item => {

    const id = validateFileId(item?.id);

    if (ids.has(id)) {

      fail(

        "Повторяющийся ID фотографии.",

        "DUPLICATE_DRAFT_FILE"

      );

    }

    ids.add(id);

    const file = item.file;

    if (

      !(file instanceof Blob) ||

      file.size <= 0 ||

      file.size > MAX_INPUT_BYTES

    ) {

      fail(

        "Недопустимый файл изображения.",

        "INVALID_DRAFT_FILE"

      );

    }

    const originalName = String(

      item.originalName ||

      file.name ||

      "Изображение"

    ).slice(0, 255);

    return {

      id,

      file,

      name: validateName(item.name),

      originalName,

      size: file.size,

      mimeType: file.type,

      lastModified:

        Number.isFinite(file.lastModified)

          ? file.lastModified

          : null

    };

  });

}

function fileDescriptor(item) {

  return {

    id: item.id,

    name: item.name,

    originalName: item.originalName,

    size: item.size,

    mimeType: item.mimeType,

    lastModified: item.lastModified

  };

}

function draftDescriptor(record) {

  if (!record) return null;

  return structuredClone(record);

}

function fileKey(draftId, fileId) {

  return `${draftId}/${fileId}`;

}


// ==================================================
// Draft storage factory
// ==================================================

export function createGalleryDraftStore({

  databaseName = DATABASE_NAME,

  activeProfile = getActiveProfileId

} = {}) {

  let database = null;

  let opening = null;

  let closed = false;


  // ================================================
  // Database initialization
  // ================================================

  async function open() {

    if (closed) {

      fail(

        "Хранилище черновиков закрыто.",

        "DRAFT_STORE_CLOSED"

      );

    }

    if (database) return database;

    if (opening) return opening;

    if (typeof indexedDB === "undefined") {

      fail(

        "Локальное хранилище недоступно.",

        "DRAFT_DATABASE_UNAVAILABLE"

      );

    }

    const task = new Promise(

      (resolve, reject) => {

        const request = indexedDB.open(

          databaseName,

          DATABASE_VERSION

        );

        let blocked = false;

        request.onupgradeneeded = () => {

          const db = request.result;

          if (

            !db.objectStoreNames.contains(

              DRAFT_STORE

            )

          ) {

            const store = db.createObjectStore(

              DRAFT_STORE,

              { keyPath: "id" }

            );

            store.createIndex(

              "profileId",

              "profileId",

              { unique: false }

            );

          }

          if (

            !db.objectStoreNames.contains(

              FILE_STORE

            )

          ) {

            const store = db.createObjectStore(

              FILE_STORE,

              { keyPath: "key" }

            );

            store.createIndex(

              "draftId",

              "draftId",

              { unique: false }

            );

          }

        };

        request.onerror = () => reject(

          request.error ||

          new GalleryDraftError(

            "Ошибка открытия черновиков.",

            "DRAFT_DATABASE_FAILED"

          )

        );

        request.onblocked = () => {

          blocked = true;

          reject(

            new GalleryDraftError(

              "Хранилище открыто в другой вкладке.",

              "DRAFT_DATABASE_BLOCKED"

            )

          );

        };

        request.onsuccess = () => {

          const db = request.result;

          if (blocked || closed) {

            db.close();

            reject(

              new GalleryDraftError(

                "Открытие хранилища отменено.",

                "DRAFT_DATABASE_CLOSED"

              )

            );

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

      }

    );

    opening = task;

    try {

      return await task;

    } finally {

      if (opening === task) {

        opening = null;

      }

    }

  }


  // ================================================
  // Atomic transactions
  // ================================================

  async function transaction(

    mode,

    operation,

    { signal } = {}

  ) {

    checkAbort(signal);

    const db = await open();

    checkAbort(signal);

    return new Promise((resolve, reject) => {

      const tx = db.transaction(

        [DRAFT_STORE, FILE_STORE],

        mode

      );

      const drafts = tx.objectStore(

        DRAFT_STORE

      );

      const files = tx.objectStore(

        FILE_STORE

      );

      let result;

      let failure = null;

      function setResult(value) {

        result = value;

      }

      function abort(error) {

        failure = error;

        try {

          tx.abort();

        } catch {}

      }

      function handleAbort() {

        abort(

          new DOMException(

            "Операция отменена.",

            "AbortError"

          )

        );

      }

      function cleanup() {

        signal?.removeEventListener(

          "abort",

          handleAbort

        );

      }

      tx.oncomplete = () => {

        cleanup();

        resolve(result);

      };

      tx.onabort = () => {

        cleanup();

        reject(

          failure ||

          tx.error ||

          new GalleryDraftError(

            "Сохранение черновика прервано.",

            "DRAFT_TRANSACTION_ABORTED"

          )

        );

      };

      tx.onerror = () => {

        failure ||= tx.error;

      };

      signal?.addEventListener(

        "abort",

        handleAbort,

        { once: true }

      );

      try {

        checkAbort(signal);

        operation({

          drafts,

          files,

          setResult,

          abort

        });

      } catch (error) {

        abort(error);

      }

    });

  }


  // ================================================
  // Ownership and revisions
  // ================================================

  function requireDraft(

    record,

    profileId,

    expectedRevision

  ) {

    if (

      !record ||

      record.profileId !== profileId

    ) {

      fail(

        "Черновик недоступен.",

        "DRAFT_NOT_FOUND"

      );

    }

    if (

      record.schemaVersion !== SCHEMA_VERSION

    ) {

      fail(

        "Версия черновика не поддерживается.",

        "INVALID_DRAFT_SCHEMA"

      );

    }

    if (

      expectedRevision !== undefined &&

      record.revision !== expectedRevision

    ) {

      fail(

        "Черновик изменился в другом окне.",

        "DRAFT_REVISION_CONFLICT"

      );

    }

    return record;

  }


  // ================================================
  // Create a draft
  // ================================================

  async function createDraft({

    profileId = activeProfile(),

    name = "Новый импорт",

    items = [],

    folderId = null,

    visibility = null,

    overrides = {},

    signal

  } = {}) {

    validateProfile(profileId);

    checkAbort(signal);

    const normalized = normalizeFiles(items);

    const options = normalizeOptions({

      folderId,

      visibility,

      overrides

    });

    const id = `draft-${crypto.randomUUID()}`;

    const now = new Date().toISOString();

    const record = {

      schemaVersion: SCHEMA_VERSION,

      id,

      profileId,

      revision: 1,

      name: validateName(name),

      ...options,

      fileCount: normalized.length,

      totalBytes: normalized.reduce(

        (sum, item) => sum + item.size,

        0

      ),

      items: normalized.map(fileDescriptor),

      createdAt: now,

      updatedAt: now

    };

    return transaction(

      "readwrite",

      ({ drafts, files, setResult }) => {

        drafts.add(record);

        for (const item of normalized) {

          files.add({

            key: fileKey(id, item.id),

            draftId: id,

            profileId,

            ...item

          });

        }

        setResult(draftDescriptor(record));

      },

      { signal }

    );

  }


  // ================================================
  // Read metadata without loading binary files
  // ================================================

  async function getDraft(

    id,

    {

      profileId = activeProfile(),

      signal

    } = {}

  ) {

    validateDraftId(id);

    validateProfile(profileId);

    return transaction(

      "readonly",

      ({ drafts, setResult }) => {

        const request = drafts.get(id);

        request.onsuccess = () => {

          const record = request.result;

          setResult(

            record?.profileId === profileId

              ? draftDescriptor(record)

              : null

          );

        };

      },

      { signal }

    );

  }


  // ================================================
  // List current profile drafts
  // ================================================

  async function listDrafts({

    profileId = activeProfile(),

    signal

  } = {}) {

    validateProfile(profileId);

    return transaction(

      "readonly",

      ({ drafts, setResult }) => {

        const request = drafts

          .index("profileId")

          .getAll(

            IDBKeyRange.only(profileId)

          );

        request.onsuccess = () => {

          const records = request.result

            .map(draftDescriptor)

            .sort((a, b) =>

              b.updatedAt.localeCompare(

                a.updatedAt

              )

            );

          setResult(records);

        };

      },

      { signal }

    );

  }


  // ================================================
  // Restore a complete draft
  // ================================================

  async function loadDraft(

    id,

    {

      profileId = activeProfile(),

      signal

    } = {}

  ) {

    validateDraftId(id);

    validateProfile(profileId);

    return transaction(

      "readonly",

      ({ drafts, files, setResult, abort }) => {

        const request = drafts.get(id);

        request.onsuccess = () => {

          try {

            const record = requireDraft(

              request.result,

              profileId

            );

            const loaded = new Map();

            if (!record.items.length) {

              setResult({

                draft: draftDescriptor(record),

                items: []

              });

              return;

            }

            let remaining = record.items.length;

            for (const item of record.items) {

              const read = files.get(

                fileKey(id, item.id)

              );

              read.onsuccess = () => {

                try {

                  const stored = read.result;

                  if (

                    !stored ||

                    stored.draftId !== id ||

                    stored.profileId !== profileId ||

                    !(stored.file instanceof Blob) ||

                    stored.file.size !== item.size ||

                    stored.file.type !== item.mimeType

                  ) {

                    fail(

                      "Файл черновика недоступен или повреждён.",

                      "DRAFT_FILE_INTEGRITY_FAILED"

                    );

                  }

                  const file =

                    stored.file instanceof File

                      ? stored.file

                      : new File(

                          [stored.file],

                          item.originalName,

                          {

                            type: item.mimeType,

                            lastModified:

                              item.lastModified ?? 0

                          }

                        );

                  loaded.set(item.id, {

                    ...item,

                    file

                  });

                  remaining--;

                  if (!remaining) {

                    setResult({

                      draft: draftDescriptor(record),

                      items: record.items.map(

                        entry => loaded.get(entry.id)

                      )

                    });

                  }

                } catch (error) {

                  abort(error);

                }

              };

            }

          } catch (error) {

            abort(error);

          }

        };

      },

      { signal }

    );

  }


  // ================================================
  // Selective draft preview loading
  // ================================================

  async function getDraftPreviews(

    id,

    {

      profileId = activeProfile(),

      limit = 3,

      expectedRevision,

      signal

    } = {}

  ) {

    validateDraftId(id);

    validateProfile(profileId);

    checkAbort(signal);

    if (expectedRevision !== undefined) {

      validateRevision(expectedRevision);

    }

    if (

      !Number.isSafeInteger(limit) ||

      limit < 1 ||

      limit > 5

    ) {

      fail(

        "Некорректное количество миниатюр.",

        "INVALID_PREVIEW_LIMIT"

      );

    }

    return transaction(

      "readonly",

      ({ drafts, files, setResult, abort }) => {

        const request = drafts.get(id);

        request.onsuccess = () => {

          try {

            const record = requireDraft(

              request.result,

              profileId,

              expectedRevision

            );

            const selected = record.items.slice(

              0,

              limit

            );

            if (!selected.length) {

              setResult({

                draftId: id,

                revision: record.revision,

                profileId,

                total: record.fileCount,

                items: []

              });

              return;

            }

            const previews = new Map();

            let remaining = selected.length;

            for (const item of selected) {

              const read = files.get(

                fileKey(id, item.id)

              );

              read.onsuccess = () => {

                try {

                  const stored = read.result;

                  const available = Boolean(

                    stored &&

                    stored.draftId === id &&

                    stored.profileId === profileId &&

                    stored.id === item.id &&

                    stored.file instanceof Blob &&

                    stored.file.size === item.size &&

                    stored.file.type === item.mimeType

                  );

                  previews.set(item.id, {

                    id: item.id,

                    name: item.name,

                    mimeType: item.mimeType,

                    size: item.size,

                    available,

                    blob: available

                      ? stored.file

                      : null

                  });

                  remaining--;

                  if (!remaining) {

                    setResult({

                      draftId: id,

                      revision: record.revision,

                      profileId,

                      total: record.fileCount,

                      items: selected.map(

                        entry => previews.get(entry.id)

                      )

                    });

                  }

                } catch (error) {

                  abort(error);

                }

              };

            }

          } catch (error) {

            abort(error);

          }

        };

      },

      { signal }

    );

  }
  // ================================================
  // Update metadata without rewriting files
  // ================================================

  async function updateDraft(

    id,

    changes,

    {

      profileId = activeProfile(),

      expectedRevision,

      signal

    } = {}

  ) {

    validateDraftId(id);

    validateProfile(profileId);

    validateRevision(expectedRevision);

    const allowed = [

      "name",

      "folderId",

      "visibility",

      "overrides",

      "names"

    ];

    if (

      !changes ||

      typeof changes !== "object" ||

      Array.isArray(changes) ||

      Object.keys(changes).some(

        key => !allowed.includes(key)

      )

    ) {

      fail(

        "Недопустимое изменение черновика.",

        "INVALID_DRAFT_UPDATE"

      );

    }

    return transaction(

      "readwrite",

      ({ drafts, setResult, abort }) => {

        const request = drafts.get(id);

        request.onsuccess = () => {

          try {

            const current = requireDraft(

              request.result,

              profileId,

              expectedRevision

            );
            
            requireEditableDraft(current);
            
            const options = normalizeOptions({

              folderId:

                changes.folderId === undefined

                  ? current.folderId

                  : changes.folderId,

              visibility:

                changes.visibility === undefined

                  ? current.visibility

                  : changes.visibility,

              overrides:

                changes.overrides === undefined

                  ? current.overrides

                  : changes.overrides

            });

            const items = current.items.map(

              item => ({ ...item })

            );

            if (changes.names !== undefined) {

              if (

                !Array.isArray(changes.names) ||

                changes.names.length !== items.length

              ) {

                fail(

                  "Количество названий не совпадает.",

                  "INVALID_DRAFT_NAMES"

                );

              }

              items.forEach((item, index) => {

                item.name = validateName(

                  changes.names[index]

                );

              });

            }

            const updated = {

              ...current,

              ...options,

              name:

                changes.name === undefined

                  ? current.name

                  : validateName(changes.name),

              items,

              revision: current.revision + 1,

              updatedAt: new Date().toISOString()

            };

            drafts.put(updated);

            setResult(

              draftDescriptor(updated)

            );

          } catch (error) {

            abort(error);

          }

        };

      },

      { signal }

    );

  }


  // ================================================
  // Append new photographs
  // ================================================

  async function appendFiles(

    id,

    input,

    {

      profileId = activeProfile(),

      expectedRevision,

      signal

    } = {}

  ) {

    validateDraftId(id);

    validateProfile(profileId);

    validateRevision(expectedRevision);

    const additions = normalizeFiles(input);

    return transaction(

      "readwrite",

      ({ drafts, files, setResult, abort }) => {

        const request = drafts.get(id);

        request.onsuccess = () => {

          try {

            const current = requireDraft(

              request.result,

              profileId,

              expectedRevision

            );
            
            requireEditableDraft(current);
            
            const existing = new Set(

              current.items.map(item => item.id)

            );

            for (const item of additions) {

              if (existing.has(item.id)) {

                fail(

                  "Фотография уже есть в черновике.",

                  "DUPLICATE_DRAFT_FILE"

                );

              }

            }

            const items = [

              ...current.items,

              ...additions.map(fileDescriptor)

            ];

            const updated = {

              ...current,

              items,

              fileCount: items.length,

              totalBytes: items.reduce(

                (sum, item) => sum + item.size,

                0

              ),

              revision: current.revision + 1,

              updatedAt: new Date().toISOString()

            };

            for (const item of additions) {

              files.add({

                key: fileKey(id, item.id),

                draftId: id,

                profileId,

                ...item

              });

            }

            drafts.put(updated);

            setResult(

              draftDescriptor(updated)

            );

          } catch (error) {

            abort(error);

          }

        };

      },

      { signal }

    );

  }


  // ================================================
  // Explicit removal of selected photographs
  // ================================================

  async function removeFiles(

    id,

    ids,

    {

      profileId = activeProfile(),

      expectedRevision,

      confirmed = false,

      signal

    } = {}

  ) {

    validateDraftId(id);

    validateProfile(profileId);

    validateRevision(expectedRevision);

    if (confirmed !== true) {

      fail(

        "Удаление требует подтверждения.",

        "CONFIRMATION_REQUIRED"

      );

    }

    if (!Array.isArray(ids)) {

      fail(

        "Некорректный список фотографий.",

        "INVALID_DRAFT_FILES"

      );

    }

    const selected = new Set(

      ids.map(validateFileId)

    );

    return transaction(

      "readwrite",

      ({ drafts, files, setResult, abort }) => {

        const request = drafts.get(id);

        request.onsuccess = () => {

          try {

            const current = requireDraft(

              request.result,

              profileId,

              expectedRevision

            );
            
            requireEditableDraft(current);
            
            const existing = new Set(

              current.items.map(item => item.id)

            );

            for (const fileId of selected) {

              if (!existing.has(fileId)) {

                fail(

                  "Фотография не найдена.",

                  "DRAFT_FILE_NOT_FOUND"

                );

              }

            }

            if (!selected.size) {

              setResult(

                draftDescriptor(current)

              );

              return;

            }

            const items = current.items.filter(

              item => !selected.has(item.id)

            );

            const updated = {

              ...current,

              items,

              fileCount: items.length,

              totalBytes: items.reduce(

                (sum, item) => sum + item.size,

                0

              ),

              revision: current.revision + 1,

              updatedAt: new Date().toISOString()

            };

            for (const fileId of selected) {

              files.delete(

                fileKey(id, fileId)

              );

            }

            drafts.put(updated);

            setResult(

              draftDescriptor(updated)

            );

          } catch (error) {

            abort(error);

          }

        };

      },

      { signal }

    );

  }


  // ================================================
  // Explicit draft deletion
  // ================================================

  async function removeDraft(

    id,

    {

      profileId = activeProfile(),

      expectedRevision,

      confirmed = false,

      signal

    } = {}

  ) {

    validateDraftId(id);

    validateProfile(profileId);

    validateRevision(expectedRevision);

    if (confirmed !== true) {

      fail(

        "Удаление черновика требует подтверждения.",

        "CONFIRMATION_REQUIRED"

      );

    }

    return transaction(

      "readwrite",

      ({ drafts, files, setResult, abort }) => {

        const request = drafts.get(id);

        request.onsuccess = () => {

          try {

            const current = requireDraft(

              request.result,

              profileId,

              expectedRevision

            );
            
            requireEditableDraft(current);
            
            const keys = files

              .index("draftId")

              .getAllKeys(

                IDBKeyRange.only(id)

              );

            keys.onsuccess = () => {

              try {

                for (const key of keys.result) {

                  files.delete(key);

                }

                drafts.delete(id);

                setResult({

                  id,

                  removed: true,

                  fileCount: current.fileCount,

                  releasedBytes: current.totalBytes

                });

              } catch (error) {

                abort(error);

              }

            };

          } catch (error) {

            abort(error);

          }

        };

      },

      { signal }

    );

  }


  // ================================================
  // Persistent import operation
  // ================================================

  function requireEditableDraft(record) {

    if (record.batch) {

      fail(

        "Черновик передан в очередь обработки.",

        "DRAFT_BATCH_LOCKED"

      );

    }

  }

  function mutateBatch(

    id,

    {

      profileId,

      expectedRevision

    },

    operation

  ) {

    validateDraftId(id);

    validateProfile(profileId);

    validateRevision(expectedRevision);

    return transaction(

      "readwrite",

      ({ drafts, files, setResult, abort }) => {

        const request = drafts.get(id);

        request.onsuccess = () => {

          try {

            const current = requireDraft(

              request.result,

              profileId,

              expectedRevision

            );

            const changes = operation(current, files);

            if (!changes) {

              setResult(draftDescriptor(current));

              return;

            }

            const updated = {

              ...current,

              ...changes,

              revision: current.revision + 1,

              updatedAt: new Date().toISOString()

            };

            drafts.put(updated);

            setResult(draftDescriptor(updated));

          } catch (error) {

            abort(error);

          }

        };

      }

    );

  }

  function requireBatch(record) {

    if (!record.batch || record.batch.version !== 1) {

      fail(

        "Операция импорта недоступна.",

        "IMPORT_BATCH_NOT_FOUND"

      );

    }

    return structuredClone(record.batch);

  }

  function isBatchComplete(batch) {

    return batch.items.every(item =>

      ["ready", "skipped"].includes(item.state)

    );

  }

  async function beginBatch(

    id,

    {

      profileId = activeProfile(),

      expectedRevision,

      folderId = null,

      visibility,

      ownerScope,

      itemIds,

      names,

      settings,

      confirmedDuplicate = false

    } = {}

  ) {

    if (

      ![profileId, "shared"].includes(ownerScope) ||

      !["public", "private"].includes(visibility)

    ) {

      fail(

        "Некорректное назначение импорта.",

        "INVALID_BATCH_DESTINATION"

      );

    }

    const overrides = normalizeOverrides({

      import: {

        namingMode: settings?.namingMode,

        duplicatePolicy: settings?.duplicatePolicy,

        autoCopyAfterUpload:

          settings?.autoCopyAfterUpload

      },

      processing: {

        mode: settings?.mode,

        preserveTransparency:

          settings?.preserveTransparency

      }

    });

    if (

      overrides.import.duplicatePolicy === "allow" &&

      confirmedDuplicate !== true

    ) {

      fail(

        "Подтвердите импорт дубликатов.",

        "CONFIRMATION_REQUIRED"

      );

    }

    return mutateBatch(

      id,

      { profileId, expectedRevision },

      current => {

        requireEditableDraft(current);

        if (

          !current.items.length ||

          folderId !== current.folderId ||

          !Array.isArray(itemIds) ||

          !Array.isArray(names) ||

          itemIds.length !== current.items.length ||

          names.length !== current.items.length ||

          !current.items.every((item, index) =>

            item.id === itemIds[index]

          )

        ) {

          fail(

            "Состав черновика изменился.",

            "IMPORT_DRAFT_MISMATCH"

          );

        }

        const now = new Date().toISOString();

        return {

          batch: {

            version: 1,

            id: current.id,

            profileId,

            folderId,

            visibility,

            ownerScope,

            overrides,

            confirmedDuplicate:

              confirmedDuplicate === true,

            createdAt: now,

            sourcesReleasedAt: null,

            autoCopyAttemptedAt: null,

            items: current.items.map((item, index) => ({

              itemId: item.id,

              mediaId:

                "media-" + item.id.slice(7),

              name: validateName(names[index]),

              originalName: item.originalName,

              originalBytes: item.size,

              state: "pending",

              choice: null,

              resultMediaId: null,

              code: null

            }))

          }

        };

      }

    );

  }

  async function updateBatchItem(

    id,

    itemId,

    changes,

    {

      profileId = activeProfile(),

      expectedRevision

    } = {}

  ) {

    validateFileId(itemId);

    const allowed = [

      "state",

      "choice",

      "resultMediaId",

      "code"

    ];

    if (

      !changes ||

      typeof changes !== "object" ||

      Array.isArray(changes) ||

      Object.keys(changes).some(

        key => !allowed.includes(key)

      )

    ) {

      fail(

        "Некорректный результат обработки.",

        "INVALID_BATCH_RESULT"

      );

    }

    return mutateBatch(

      id,

      { profileId, expectedRevision },

      current => {

        const batch = requireBatch(current);
        
        if (batch.rollbackStartedAt) {

          fail(

            "Выполняется возврат в черновик.",

            "IMPORT_ROLLBACK_PENDING"

          );

        }
        
        const item = batch.items.find(

          entry => entry.itemId === itemId

        );

        if (!item) {

          fail(

            "Фотография не входит в операцию.",

            "BATCH_ITEM_NOT_FOUND"

          );

        }

        if (

          ["ready", "skipped"].includes(item.state)

        ) {

          fail(

            "Обработка фотографии уже завершена.",

            "BATCH_ITEM_COMPLETED"

          );

        }

        const updated = {

          ...item,

          ...changes

        };

        if (

          ![

            "pending",

            "ready",

            "duplicate",

            "skipped",

            "error"

          ].includes(updated.state) ||

          ![null, "reuse", "allow"].includes(updated.choice) ||

          (

            updated.resultMediaId !== null &&

            (

              typeof updated.resultMediaId !== "string" ||

              !/^media-[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i

                .test(updated.resultMediaId)

            )

          ) ||

          (

            ["ready", "duplicate"].includes(updated.state) &&

            !updated.resultMediaId

          ) ||

          (

            updated.code !== null &&

            (

              typeof updated.code !== "string" ||

              updated.code.length > 120

            )

          )

        ) {

          fail(

            "Некорректное состояние фотографии.",

            "INVALID_BATCH_RESULT"

          );

        }

        batch.items = batch.items.map(entry =>

          entry.itemId === itemId

            ? updated

            : entry

        );

        return { batch };

      }

    );

  }

  // Release the temporary sources only after
  // explicit confirmation and completed processing.

  async function releaseBatchSources(

    id,

    {

      profileId = activeProfile(),

      expectedRevision,

      confirmed = false

    } = {}

  ) {

    if (confirmed !== true) {

      fail(

        "Необходимо подтверждение.",

        "CONFIRMATION_REQUIRED"

      );

    }

    return mutateBatch(

      id,

      { profileId, expectedRevision },

      (current, files) => {

        const batch = requireBatch(current);
        
        if (batch.rollbackStartedAt) {

          fail(

            "Выполняется возврат в черновик.",

            "IMPORT_ROLLBACK_PENDING"

          );

        }
        
        if (!isBatchComplete(batch)) {

          fail(

            "Обработка ещё не завершена.",

            "IMPORT_BATCH_INCOMPLETE"

          );

        }

        if (batch.sourcesReleasedAt) {

          return null;

        }

        for (const item of current.items) {

          files.delete(

            fileKey(current.id, item.id)

          );

        }

        batch.sourcesReleasedAt =

          new Date().toISOString();

        return {

          batch,

          items: [],

          fileCount: 0,

          totalBytes: 0

        };

      }

    );

  }

  async function claimBatchAutoCopy(

    id,

    {

      profileId = activeProfile(),

      expectedRevision

    } = {}

  ) {

    return mutateBatch(

      id,

      { profileId, expectedRevision },

      current => {

        const batch = requireBatch(current);

        if (

          batch.visibility !== "public" ||

          !batch.overrides.import.autoCopyAfterUpload ||

          !isBatchComplete(batch) ||

          batch.autoCopyAttemptedAt

        ) {

          fail(

            "Автоматическое копирование недоступно.",

            "AUTO_COPY_UNAVAILABLE"

          );

        }

        batch.autoCopyAttemptedAt =

          new Date().toISOString();

        return { batch };

      }

    );

  }

  // ================================================
  // Persistent rollback transaction
  // ================================================

  async function beginBatchRollback(

    id,

    {

      profileId = activeProfile(),

      expectedRevision,

      confirmed = false

    } = {}

  ) {

    if (confirmed !== true) {

      fail(

        "Возврат требует подтверждения.",

        "CONFIRMATION_REQUIRED"

      );

    }

    return mutateBatch(

      id,

      { profileId, expectedRevision },

      current => {

        const batch = requireBatch(current);

        if (

          batch.sourcesReleasedAt ||

          batch.autoCopyAttemptedAt ||

          !current.items.length

        ) {

          fail(

            "Возврат в черновик недоступен.",

            "IMPORT_ROLLBACK_UNAVAILABLE"

          );

        }

        if (batch.rollbackStartedAt) {

          return null;

        }

        batch.rollbackStartedAt =

          new Date().toISOString();

        return { batch };

      }

    );

  }

  async function finishBatchRollback(

    id,

    {

      profileId = activeProfile(),

      expectedRevision,

      confirmed = false

    } = {}

  ) {

    if (confirmed !== true) {

      fail(

        "Возврат требует подтверждения.",

        "CONFIRMATION_REQUIRED"

      );

    }

    return mutateBatch(

      id,

      { profileId, expectedRevision },

      current => {

        const batch = requireBatch(current);

        if (

          !batch.rollbackStartedAt ||

          batch.sourcesReleasedAt ||

          !current.items.length

        ) {

          fail(

            "Возврат не был подготовлен.",

            "IMPORT_ROLLBACK_UNAVAILABLE"

          );

        }

        return {

          batch: null

        };

      }

    );

  }

  // ================================================
  // Local space information
  // ================================================

  async function getLocalUsage({

    profileId = activeProfile(),

    signal

  } = {}) {

    const records = await listDrafts({

      profileId,

      signal

    });

    return {

      profileId,

      draftCount: records.length,

      fileCount: records.reduce(

        (sum, item) => sum + item.fileCount,

        0

      ),

      totalBytes: records.reduce(

        (sum, item) => sum + item.totalBytes,

        0

      )

    };

  }


  // ================================================
  // Lifecycle
  // ================================================

  async function initialize() {

    await open();

    return getDiagnostics();

  }

  function close() {

    closed = true;

    database?.close();

    database = null;

  }

  function getDiagnostics() {

    return {

      version: GALLERY_DRAFTS_VERSION,

      schemaVersion: SCHEMA_VERSION,

      databaseName,

      initialized: database !== null,

      opening: opening !== null,

      closed,

      capabilities: {

        persistentDrafts: true,

        profileOwnership: true,

        atomicTransactions: true,

        revisionChecks: true,

        metadataOnlyListing: true,
        
        selectivePreviewLoading: true,
        
        separateBinaryStorage: true,

        incrementalFileUpdates: true,

        localRecovery: true,

        remoteWrites: false,

        automaticPublication: false,

        automaticDeletion: false,

        persistsObjectURLs: false,

        storesCredentials: false

      }

    };

  }


  // ================================================
  // Public interface
  // ================================================

  return Object.freeze({

    version: GALLERY_DRAFTS_VERSION,

    initialize,

    createDraft,

    getDraft,

    listDrafts,

    loadDraft,

    getDraftPreviews,
    
    updateDraft,

    appendFiles,

    removeFiles,

    removeDraft,
    
    beginBatch,

    updateBatchItem,

    releaseBatchSources,

    claimBatchAutoCopy,
    
    beginBatchRollback,

    finishBatchRollback,
    
    getLocalUsage,

    getDiagnostics,

    close

  });

}


// ==================================================
// Production interface
// ==================================================

export const galleryDrafts =

  createGalleryDraftStore();

export default galleryDrafts;
