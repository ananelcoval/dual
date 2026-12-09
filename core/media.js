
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

export const CAPTION_MODE = Object.freeze({

  AUTO: "auto",

  CUSTOM: "custom"

});

export const MEDIA_CONFIG = Object.freeze({

  maxFileSize: 20 * 1024 * 1024,

  maxWidth: 1600,

  maxHeight: 1600,

  quality: 0.88,

  outputType: "image/webp",

  maxCaptionLength: 100,

  defaultCaptionMode: CAPTION_MODE.AUTO,

  allowedTypes: Object.freeze([

    "image/jpeg",

    "image/png",

    "image/webp"

  ])

});
// --------------------------------------------------
// Built-in polaroid library
// --------------------------------------------------

export const DEFAULT_POLAROID_LIBRARY = Object.freeze({

  apricot: Object.freeze({
    id: "apricot",
    name: "Apricot",
    filename: "apricot.png",
    source: "builtin",
    url: new URL(
      "../assets/images/polaroids/apricot.png",
      import.meta.url
    ).href
  }),

  coffee: Object.freeze({
    id: "coffee",
    name: "Coffee",
    filename: "coffee.png",
    source: "builtin",
    url: new URL(
      "../assets/images/polaroids/coffee.png",
      import.meta.url
    ).href
  })

});

const DEFAULT_POLAROID_SELECTION = Object.freeze({
  ananel: "apricot",
  milena: "coffee"
});

export function getDefaultPolaroids() {

  return Object.values(DEFAULT_POLAROID_LIBRARY)
    .map(item => ({ ...item }));

}

export function getDefaultPolaroid(
  profileId = getActiveProfileId()
) {

  validateProfile(profileId);

  const imageId =
    DEFAULT_POLAROID_SELECTION[profileId] ??
    "apricot";

  return {
    ...DEFAULT_POLAROID_LIBRARY[imageId]
  };

}

// --------------------------------------------------
// External polaroid presentation provider
// --------------------------------------------------

let polaroidProvider = null;

export function notifyPolaroidPresentationChanged(
  profileId = null
) {
  if (profileId !== null) {
    validateProfile(profileId);
  }

  emit(EVENTS.POLAROID_CHANGED, {
    profileId,
    operation: "presentation",
    persistent: false
  });
}

export function registerPolaroidProvider(provider) {
  if (
    !provider ||
    typeof provider.id !== "string" ||
    !provider.id.trim() ||
    typeof provider.resolve !== "function"
  ) {
    throw new MediaError(
      "Invalid polaroid provider.",
      "INVALID_PROVIDER"
    );
  }

  if (polaroidProvider) {
    throw new MediaError(
      "A polaroid provider is already registered.",
      "PROVIDER_ALREADY_REGISTERED"
    );
  }

  const registered = Object.freeze({
    id: provider.id,
    resolve: provider.resolve.bind(provider)
  });

  polaroidProvider = registered;

  notifyPolaroidPresentationChanged();

  return () => {
    if (polaroidProvider !== registered) {
      return false;
    }

    return unregisterPolaroidProvider(registered.id);
  };
}

export function unregisterPolaroidProvider(id) {
  if (
    !polaroidProvider ||
    polaroidProvider.id !== id
  ) {
    return false;
  }

  polaroidProvider = null;

  notifyPolaroidPresentationChanged();

  return true;
}

async function resolveExternalPolaroid(
  profileId,
  fallback
) {
  const provider = polaroidProvider;

  if (!provider) return null;

  try {
    const result = await provider.resolve({
      profileId,
      fallback: { ...fallback }
    });

    if (provider !== polaroidProvider) {
      return null;
    }

    if (
      !result ||
      typeof result.url !== "string" ||
      !result.url.trim()
    ) {
      return null;
    }

    const url = new URL(
      result.url,
      document.baseURI
    );

    if (
      url.protocol !== "blob:" &&
      (
        !["http:", "https:"].includes(url.protocol) ||
        url.origin !== window.location.origin
      )
    ) {
      return null;
    }

    return {
      source: "appearance",

      providerId: provider.id,

      imageId:
        result.imageId ||
        result.id ||
        url.href,

      url: url.href,

      hasImage: true,

      displayScope:
        result.displayScope ?? null,

      displayRequestId:
        result.displayRequestId ?? null,

      ownedObjectURL:
        result.ownedObjectURL === true
    };

  } catch (error) {
    console.warn(
      "[DUAL.] Polaroid provider unavailable.",
      error
    );

    return null;
  }
}


export async function getDisplayedPolaroid(
  profileId = getActiveProfileId()
) {
  validateProfile(profileId);

  const record = await getPolaroid(profileId);

  // Personal photographs always have priority.
  if (record) {
    return {
      source: "custom",
      imageId: record.imageId,
      url: await getPolaroidUrl(profileId),
      caption: resolveCaption(record),
      mode: getStoredCaptionMode(record),
      hasImage: true
    };
  }

  const fallback = getDefaultPolaroid(profileId);

  const external = await resolveExternalPolaroid(
    profileId,
    fallback
  );

  // A personal photograph may have been uploaded
  // while the external provider was resolving.
  const latestRecord = await getPolaroid(profileId);

  if (latestRecord) {
    return {
      source: "custom",
      imageId: latestRecord.imageId,
      url: await getPolaroidUrl(profileId),
      caption: resolveCaption(latestRecord),
      mode: getStoredCaptionMode(latestRecord),
      hasImage: true
    };
  }

  if (external) {
    return {
      ...external,
      caption: getDefaultCaption(),
      mode: CAPTION_MODE.AUTO
    };
  }

  return {
    ...fallback,
    imageId: fallback.id,
    caption: getDefaultCaption(),
    mode: CAPTION_MODE.AUTO,
    hasImage: true
  };

}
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
// Profile validation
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

// --------------------------------------------------
// Caption validation
// --------------------------------------------------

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

function validateCaptionMode(mode) {

  if (
    mode !== CAPTION_MODE.AUTO &&
    mode !== CAPTION_MODE.CUSTOM
  ) {

    throw new MediaError(

      `Invalid caption mode: ${mode}`,

      "INVALID_CAPTION_MODE"

    );

  }

  return mode;

}

// --------------------------------------------------
// Default monthly caption
// --------------------------------------------------

export function getDefaultCaption(
  date = new Date()
) {

  if (
    !(date instanceof Date) ||
    !Number.isFinite(date.getTime())
  ) {

    throw new MediaError(

      "Invalid caption date.",

      "INVALID_DATE"

    );

  }

  const month = new Intl.DateTimeFormat(

    "en-US",

    { month: "long" }

  ).format(date);

  return `${month.toLowerCase()}.`;

}

// --------------------------------------------------
// Caption compatibility
// --------------------------------------------------

function getStoredCaptionMode(record) {

  if (!record) {

    return CAPTION_MODE.AUTO;

  }

  if (
    record.captionMode === CAPTION_MODE.AUTO ||
    record.captionMode === CAPTION_MODE.CUSTOM
  ) {

    return record.captionMode;

  }

  // Legacy records stored only a caption string.
  // Preserve existing captions, including empty ones.

  if (typeof record.caption === "string") {

    return CAPTION_MODE.CUSTOM;

  }

  return CAPTION_MODE.AUTO;

}

function getStoredCustomCaption(record) {

  if (!record) return "";

  if (typeof record.customCaption === "string") {

    return normalizeCaption(
      record.customCaption
    );

  }

  if (
    getStoredCaptionMode(record) ===
      CAPTION_MODE.CUSTOM &&
    typeof record.caption === "string"
  ) {

    return normalizeCaption(
      record.caption
    );

  }

  return "";

}

// --------------------------------------------------
// Resolve displayed caption
// --------------------------------------------------

export function resolveCaption(
  record,
  date = new Date()
) {

  if (!record) {

    return getDefaultCaption(date);

  }

  const mode = getStoredCaptionMode(record);

  if (mode === CAPTION_MODE.AUTO) {

    return getDefaultCaption(date);

  }

  return getStoredCustomCaption(record);

}

// --------------------------------------------------
// Build caption fields
// --------------------------------------------------

function buildCaptionFields({

  previous = null,

  caption,

  captionMode

} = {}) {

  const mode = captionMode !== undefined

    ? validateCaptionMode(captionMode)

    : caption !== undefined

      ? CAPTION_MODE.CUSTOM

      : getStoredCaptionMode(previous);

  const customCaption = caption !== undefined

    ? normalizeCaption(caption)

    : getStoredCustomCaption(previous);

  return {

    captionMode: mode,

    customCaption,

    caption:

      mode === CAPTION_MODE.AUTO

        ? getDefaultCaption()

        : customCaption

  };

}

// --------------------------------------------------
// Image validation
// --------------------------------------------------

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

        let blocked = false;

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

          if (blocked) {

            database.close();

            return;

          }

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

          blocked = true;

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

      try {

        transaction.abort();

      } catch {

        // Transaction may already be inactive.

      }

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

    if (
  !["image/webp", "image/png"].includes(blob.type)
) {

  throw new MediaError(

    "Supported image encoding is unavailable.",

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

  if (!record) {

    return null;

  }

  return {

    ...record,

    captionMode: getStoredCaptionMode(record),

    customCaption: getStoredCustomCaption(record),

    caption: resolveCaption(record)

  };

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

    caption: resolveCaption(record),

    captionMode: getStoredCaptionMode(record),

    customCaption: getStoredCustomCaption(record),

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
// Caption settings
// --------------------------------------------------

export async function getPolaroidCaptionSettings(

  profileId = getActiveProfileId()

) {

  const record = await getPolaroid(profileId);

  return {

    profileId,

    mode: getStoredCaptionMode(record),

    customCaption: getStoredCustomCaption(record),

    caption: resolveCaption(record),

    defaultCaption: getDefaultCaption(),

    hasImage: Boolean(record)

  };

}

// --------------------------------------------------
// Save or replace polaroid
// --------------------------------------------------

export function setPolaroid(

  file,

  {

    profileId = getActiveProfileId(),

    caption,

    captionMode

  } = {}

) {

  return enqueue(profileId, async () => {

    const previous = await getPolaroid(

      profileId

    );

    const captionFields = buildCaptionFields({

      previous,

      caption,

      captionMode

    });

    const optimized = await optimizeImage(file);

    const now = new Date().toISOString();

    const record = {

      profileId,

      imageId: crypto.randomUUID(),

      filename: "polaroid.webp",

      ...captionFields,

      blob: optimized.blob,

      width: optimized.width,

      height: optimized.height,

      type: optimized.type,

      size: optimized.size,

      originalSize: optimized.originalSize,

      createdAt: now,

      updatedAt: now

    };

    // Replace the previous image only after
    // successful optimization and validation.

    await runTransaction(

      "readwrite",

      store => store.put(record)

    );

    releaseObjectUrl(profileId);

    const metadata = getMetadata(record);

    emit(EVENTS.POLAROID_CHANGED, {

      profileId,

      operation: previous ? "replace" : "create",

      metadata

    });

    return metadata;

  });

}

// --------------------------------------------------
// Update caption settings
// --------------------------------------------------

export function updatePolaroidCaptionSettings(

  {

    caption,

    mode

  } = {},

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

    const captionFields = buildCaptionFields({

      previous: record,

      caption,

      captionMode: mode

    });

    const updated = {

      ...record,

      ...captionFields,

      updatedAt: new Date().toISOString()

    };

    await runTransaction(

      "readwrite",

      store => store.put(updated)

    );

    const metadata = getMetadata(updated);

    emit(EVENTS.POLAROID_CHANGED, {

      profileId,

      operation: "caption",

      metadata

    });

    return metadata;

  });

}

// --------------------------------------------------
// Update custom caption
// --------------------------------------------------

export function updatePolaroidCaption(

  caption,

  profileId = getActiveProfileId()

) {

  return updatePolaroidCaptionSettings(

    {

      caption: normalizeCaption(caption),

      mode: CAPTION_MODE.CUSTOM

    },

    profileId

  );

}

// --------------------------------------------------
// Change caption mode
// --------------------------------------------------

export function setPolaroidCaptionMode(

  mode,

  profileId = getActiveProfileId()

) {

  return updatePolaroidCaptionSettings(

    {

      mode: validateCaptionMode(mode)

    },

    profileId

  );

}

// --------------------------------------------------
// Restore automatic caption
// --------------------------------------------------

export function resetPolaroidCaption(

  profileId = getActiveProfileId()

) {

  return setPolaroidCaptionMode(

    CAPTION_MODE.AUTO,

    profileId

  );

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

    emit(EVENTS.POLAROID_CHANGED, {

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
// Export image for GitHub synchronization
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

  emit(EVENTS.POLAROID_PROFILE_CHANGED, {

    profileId: detail.profileId

  });

});

// --------------------------------------------------
// Resource cleanup
// --------------------------------------------------

window.addEventListener("pagehide", event => {

  // Preserve object URLs when the page is
  // entering the back-forward cache.

  if (event.persisted) {

    return;

  }

  for (const profileId of objectUrls.keys()) {

    releaseObjectUrl(profileId);

  }

});

// --------------------------------------------------
// Public interface
// --------------------------------------------------

export const mediaManager = Object.freeze({

  initialize: initializeMedia,
  
  getDefaultPolaroids,
  
  getDefaultPolaroid,
  
  getDisplayedPolaroid,

  registerPolaroidProvider,

  unregisterPolaroidProvider,

  notifyPolaroidPresentationChanged,
  
  validateImage,

  optimizeImage,

  get: getPolaroid,

  getUrl: getPolaroidUrl,

  getMetadata: getPolaroidMetadata,

  set: setPolaroid,

  getDefaultCaption,

  resolveCaption,

  getCaptionSettings: getPolaroidCaptionSettings,

  updateCaption: updatePolaroidCaption,

  updateCaptionSettings:
    updatePolaroidCaptionSettings,

  setCaptionMode: setPolaroidCaptionMode,

  resetCaption: resetPolaroidCaption,

  remove: deletePolaroid,

  exists: hasPolaroid,

  export: exportPolaroid

});

export default mediaManager;
