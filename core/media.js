
// ==================================================
// DUAL. — Media Management
// ==================================================

import { CONFIG } from "./config.js";

import {
  getActiveProfileId,
  isValidProfile
} from "./profiles.js";

import {
  EVENTS,
  emit,
  on
} from "./events.js";

// --------------------------------------------------
// Configuration
// --------------------------------------------------

const DATABASE_NAME =
  `${CONFIG.storage.local.namespace}-media`;

const DATABASE_VERSION = 1;

const STORE_NAME = "polaroids";

export const MEDIA_CONFIG = Object.freeze({

  maxFileSize: 20 * 1024 * 1024,

  maxWidth: 1600,

  maxHeight: 1600,

  quality: 0.88,

  outputType: "image/webp",

  maxCaptionLength: 100,

  allowedTypes: Object.freeze([

    "image/jpeg",

    "image/png",

    "image/webp"

  ])

});

// --------------------------------------------------
// State
// --------------------------------------------------

let databasePromise = null;

const objectUrls = new Map();

const queues = new Map();

// --------------------------------------------------
// Errors
// --------------------------------------------------

export class MediaError extends Error {

  constructor(
    message,
    code = "MEDIA_ERROR"
  ) {

    super(message);

    this.name = "MediaError";

    this.code = code;

  }

}

// --------------------------------------------------
// Validation
// --------------------------------------------------

function validateProfile(profileId) {

  if (!isValidProfile(profileId)) {

    throw new MediaError(

      `Invalid profile: ${profileId}`,

      "INVALID_PROFILE"

    );

  }

  return profileId;

}

function normalizeCaption(value = "") {

  if (typeof value !== "string") {

    throw new MediaError(

      "Invalid caption.",

      "INVALID_CAPTION"

    );

  }

  const caption = value.trim();

  if (
    caption.length >
    MEDIA_CONFIG.maxCaptionLength
  ) {

    throw new MediaError(

      "Caption is too long.",

      "CAPTION_TOO_LONG"

    );

  }

  return caption;

}

export function validateImage(file) {

  if (!(file instanceof Blob)) {

    throw new MediaError(

      "Invalid image file.",

      "INVALID_FILE"

    );

  }

  if (

    !MEDIA_CONFIG.allowedTypes.includes(
      file.type
    )

  ) {

    throw new MediaError(

      "Only JPEG, PNG and WebP are supported.",

      "UNSUPPORTED_TYPE"

    );

  }

  if (file.size === 0) {

    throw new MediaError(

      "Image file is empty.",

      "EMPTY_FILE"

    );

  }

  if (
    file.size > MEDIA_CONFIG.maxFileSize
  ) {

    throw new MediaError(

      "Image exceeds the 20 MB limit.",

      "FILE_TOO_LARGE"

    );

  }

  return true;

}

// --------------------------------------------------
// IndexedDB
// --------------------------------------------------

function openDatabase() {

  if (!databasePromise) {

    databasePromise = new Promise(

      (resolve, reject) => {

        if (!window.indexedDB) {

          reject(new MediaError(

            "IndexedDB is unavailable.",

            "STORAGE_UNAVAILABLE"

          ));

          return;

        }

        const request = indexedDB.open(

          DATABASE_NAME,

          DATABASE_VERSION

        );

        request.onupgradeneeded = () => {

          const database = request.result;

          if (

            !database.objectStoreNames.contains(
              STORE_NAME
            )

          ) {

            database.createObjectStore(

              STORE_NAME,

              { keyPath: "profileId" }

            );

          }

        };

        request.onsuccess = () => {

          const database = request.result;

          database.onversionchange = () => {

            database.close();

            databasePromise = null;

          };

          resolve(database);

        };

        request.onerror = () => {

          reject(new MediaError(

            request.error?.message ||

              "Cannot open media database.",

            "DATABASE_ERROR"

          ));

        };

        request.onblocked = () => {

          reject(new MediaError(

            "Media database is blocked.",

            "DATABASE_BLOCKED"

          ));

        };

      }

    ).catch(error => {

      databasePromise = null;

      throw error;

    });

  }

  return databasePromise;

}

// --------------------------------------------------
// Database transactions
// --------------------------------------------------

async function runTransaction(
  mode,
  operation
) {

  const database = await openDatabase();

  return new Promise((resolve, reject) => {

    const transaction = database.transaction(

      STORE_NAME,

      mode

    );

    const store = transaction.objectStore(

      STORE_NAME

    );

    let request;

    let result;

    transaction.oncomplete = () => {

      resolve(result);

    };

    transaction.onerror = () => {

      reject(new MediaError(

        transaction.error?.message ||

          "Media transaction failed.",

        "TRANSACTION_ERROR"

      ));

    };

    transaction.onabort = () => {

      reject(new MediaError(

        transaction.error?.message ||

          "Media transaction aborted.",

        "TRANSACTION_ABORTED"

      ));

    };

    try {

      request = operation(store);

      request.onsuccess = () => {

        result = request.result;

      };

      request.onerror = () => {

        reject(new MediaError(

          request.error?.message ||

            "Media request failed.",

          "REQUEST_ERROR"

        ));

      };

    } catch (error) {

      transaction.abort();

      reject(error);

    }

  });

}

// --------------------------------------------------
// Serialize profile operations
// --------------------------------------------------

function enqueue(profileId, operation) {

  validateProfile(profileId);

  const previous =

    queues.get(profileId) || Promise.resolve();

  const result = previous.then(operation);

  queues.set(

    profileId,

    result.catch(() => {})

  );

  return result;

}

// --------------------------------------------------
// Image decoding
// --------------------------------------------------

async function decodeImage(file) {

  const url = URL.createObjectURL(file);

  try {

    const image = new Image();

    image.src = url;

    await image.decode();

    if (
      !image.naturalWidth ||
      !image.naturalHeight
    ) {

      throw new Error(
        "Invalid image dimensions."
      );

    }

    return {

      image,

      width: image.naturalWidth,

      height: image.naturalHeight,

      release() {

        URL.revokeObjectURL(url);

      }

    };

  } catch (error) {

    URL.revokeObjectURL(url);

    throw new MediaError(

      "Cannot decode image.",

      "IMAGE_DECODE_ERROR"

    );

  }

}

// --------------------------------------------------
// Image optimization
// --------------------------------------------------

export async function optimizeImage(file) {

  validateImage(file);

  const decoded = await decodeImage(file);

  try {

    const scale = Math.min(

      1,

      MEDIA_CONFIG.maxWidth / decoded.width,

      MEDIA_CONFIG.maxHeight / decoded.height

    );

    const width = Math.max(

      1,

      Math.round(decoded.width * scale)

    );

    const height = Math.max(

      1,

      Math.round(decoded.height * scale)

    );

    const canvas = document.createElement(

      "canvas"

    );

    canvas.width = width;

    canvas.height = height;

    const context = canvas.getContext("2d");

    if (!context) {

      throw new MediaError(

        "Cannot create image canvas.",

        "CANVAS_ERROR"

      );

    }

    context.imageSmoothingEnabled = true;

    context.imageSmoothingQuality = "high";

    context.drawImage(

      decoded.image,

      0,

      0,

      width,

      height

    );

    const blob = await new Promise(

      (resolve, reject) => {

        canvas.toBlob(

          result => {

            if (!result) {

              reject(new MediaError(

                "Cannot optimize image.",

                "ENCODING_ERROR"

              ));

              return;

            }

            resolve(result);

          },

          MEDIA_CONFIG.outputType,

          MEDIA_CONFIG.quality

        );

      }

    );

    if (blob.type !== MEDIA_CONFIG.outputType) {

      throw new MediaError(

        "WebP encoding is unavailable.",

        "ENCODING_UNSUPPORTED"

      );

    }

    return {

      blob,

      width,

      height,

      type: blob.type,

      size: blob.size,

      originalSize: file.size

    };

  } finally {

    decoded.release();

  }

}

// --------------------------------------------------
// Read stored polaroid
// --------------------------------------------------

export async function getPolaroid(

  profileId = getActiveProfileId()

) {

  validateProfile(profileId);

  const record = await runTransaction(

    "readonly",

    store => store.get(profileId)

  );

  return record || null;

}

// --------------------------------------------------
// Object URL management
// --------------------------------------------------

function releaseObjectUrl(profileId) {

  const current = objectUrls.get(profileId);

  if (current) {

    URL.revokeObjectURL(current.url);

    objectUrls.delete(profileId);

  }

}

export async function getPolaroidUrl(

  profileId = getActiveProfileId()

) {

  validateProfile(profileId);

  const record = await getPolaroid(profileId);

  if (!record) {

    releaseObjectUrl(profileId);

    return null;

  }

  const cached = objectUrls.get(profileId);

  if (

    cached &&

    cached.imageId === record.imageId

  ) {

    return cached.url;

  }

  releaseObjectUrl(profileId);

  const url = URL.createObjectURL(record.blob);

  objectUrls.set(profileId, {

    url,

    imageId: record.imageId

  });

  return url;

}

// --------------------------------------------------
// Public metadata
// --------------------------------------------------

function getMetadata(record) {

  if (!record) return null;

  return {

    profileId: record.profileId,

    imageId: record.imageId,

    filename: record.filename,

    caption: record.caption,

    width: record.width,

    height: record.height,

    type: record.type,

    size: record.size,

    originalSize: record.originalSize,

    createdAt: record.createdAt,

    updatedAt: record.updatedAt

  };

}

export async function getPolaroidMetadata(

  profileId = getActiveProfileId()

) {

  return getMetadata(

    await getPolaroid(profileId)

  );

}

// --------------------------------------------------
// Save or replace polaroid
// --------------------------------------------------

export function setPolaroid(

  file,

  {

    profileId = getActiveProfileId(),

    caption

  } = {}

) {

  return enqueue(profileId, async () => {

    const optimized = await optimizeImage(file);

    const previous = await getPolaroid(

      profileId

    );

    const now = new Date().toISOString();

    const record = {

      profileId,

      imageId: crypto.randomUUID(),

      filename: "polaroid.webp",

      caption: normalizeCaption(

        caption ?? previous?.caption ?? ""

      ),

      blob: optimized.blob,

      width: optimized.width,

      height: optimized.height,

      type: optimized.type,

      size: optimized.size,

      originalSize: optimized.originalSize,

      createdAt: now,

      updatedAt: now

    };

    // A successful transaction replaces the old
    // image for this profile. No duplicate records.

    await runTransaction(

      "readwrite",

      store => store.put(record)

    );

    releaseObjectUrl(profileId);

    const metadata = getMetadata(record);

    emit("dual:polaroid-changed", {

      profileId,

      operation: previous ? "replace" : "create",

      metadata

    });

    return metadata;

  });

}

// --------------------------------------------------
// Update caption
// --------------------------------------------------

export function updatePolaroidCaption(

  caption,

  profileId = getActiveProfileId()

) {

  return enqueue(profileId, async () => {

    const record = await getPolaroid(profileId);

    if (!record) {

      throw new MediaError(

        "Polaroid does not exist.",

        "POLAROID_NOT_FOUND"

      );

    }

    const updated = {

      ...record,

      caption: normalizeCaption(caption),

      updatedAt: new Date().toISOString()

    };

    await runTransaction(

      "readwrite",

      store => store.put(updated)

    );

    const metadata = getMetadata(updated);

    emit("dual:polaroid-changed", {

      profileId,

      operation: "caption",

      metadata

    });

    return metadata;

  });

}

// --------------------------------------------------
// Delete polaroid
// --------------------------------------------------

export function deletePolaroid(

  {

    profileId = getActiveProfileId(),

    confirmed = false

  } = {}

) {

  return enqueue(profileId, async () => {

    if (confirmed !== true) {

      throw new MediaError(

        "Deletion requires confirmation.",

        "CONFIRMATION_REQUIRED"

      );

    }

    const record = await getPolaroid(profileId);

    if (!record) {

      return false;

    }

    await runTransaction(

      "readwrite",

      store => store.delete(profileId)

    );

    releaseObjectUrl(profileId);

    emit("dual:polaroid-changed", {

      profileId,

      operation: "delete",

      metadata: null

    });

    return true;

  });

}

// --------------------------------------------------
// Check existence
// --------------------------------------------------

export async function hasPolaroid(

  profileId = getActiveProfileId()

) {

  return Boolean(

    await getPolaroid(profileId)

  );

}

// --------------------------------------------------
// Export image for future GitHub synchronization
// --------------------------------------------------

export async function exportPolaroid(

  profileId = getActiveProfileId()

) {

  const record = await getPolaroid(profileId);

  if (!record) {

    return null;

  }

  return {

    filename: record.filename,

    blob: record.blob,

    metadata: getMetadata(record)

  };

}

// --------------------------------------------------
// Initialization
// --------------------------------------------------

export async function initializeMedia() {

  await openDatabase();

  return getPolaroidMetadata();

}

// --------------------------------------------------
// Profile integration
// --------------------------------------------------

on(EVENTS.PROFILE_CHANGED, detail => {

  emit("dual:polaroid-profile-changed", {

    profileId: detail.profileId

  });

});

// --------------------------------------------------
// Resource cleanup
// --------------------------------------------------

window.addEventListener("pagehide", () => {

  for (const profileId of objectUrls.keys()) {

    releaseObjectUrl(profileId);

  }

});

// --------------------------------------------------
// Public interface
// --------------------------------------------------

export const mediaManager = Object.freeze({

  initialize: initializeMedia,

  validateImage,

  optimizeImage,

  get: getPolaroid,

  getUrl: getPolaroidUrl,

  getMetadata: getPolaroidMetadata,

  set: setPolaroid,

  updateCaption: updatePolaroidCaption,

  remove: deletePolaroid,

  exists: hasPolaroid,

  export: exportPolaroid

});

export default mediaManager;
