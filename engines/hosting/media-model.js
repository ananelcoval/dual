
/* ==================================================
   DUAL.
   Hosting Engine — Media Data Model
   Version 1.0.0
================================================== */

export const MEDIA_SCHEMA_VERSION = 1;

export const MEDIA_STATUS = Object.freeze({

  LOCAL: "local",

  QUEUED: "queued",

  UPLOADING: "uploading",

  VERIFYING: "verifying",

  PUBLISHED: "published",

  FAILED: "failed",

  UNCERTAIN: "uncertain"

});

export const MEDIA_VISIBILITY = Object.freeze({

  PUBLIC: "public",

  PRIVATE: "private"

});

export const MEDIA_FORMATS = Object.freeze({

  "image/png": "png",

  "image/jpeg": "jpg",

  "image/webp": "webp",

  "image/gif": "gif",

  "image/avif": "avif"

});

const TRANSITIONS = Object.freeze({

  local: ["queued"],

  queued: ["local", "uploading"],

  uploading: ["verifying", "failed", "uncertain"],

  verifying: ["published", "failed", "uncertain"],

  published: [],

  failed: ["queued", "local"],

  uncertain: ["verifying", "failed"]

});

export class MediaModelError extends Error {

  constructor(message, code) {

    super(message);

    this.name = "MediaModelError";

    this.code = code;

  }

}

function fail(message, code) {

  throw new MediaModelError(message, code);

}

function text(value, max, required = false) {

  if (typeof value !== "string") {

    fail("Некорректное текстовое поле.", "INVALID_TEXT");

  }

  const result = value.trim();

  if (

    result.length > max ||

    (required && !result)

  ) {

    fail("Недопустимая длина поля.", "INVALID_TEXT");

  }

  return result;

}

function identifier(value) {

  if (

    typeof value !== "string" ||

    !/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}$/.test(value)

  ) {

    fail("Некорректный ID.", "INVALID_ID");

  }

  return value;

}

function integer(value, min = 0) {

  if (!Number.isSafeInteger(value) || value < min) {

    fail("Некорректное число.", "INVALID_NUMBER");

  }

  return value;

}

function timestamp(value) {

  if (

    typeof value !== "string" ||

    !Number.isFinite(Date.parse(value))

  ) {

    fail("Некорректная дата.", "INVALID_TIMESTAMP");

  }

  return new Date(value).toISOString();

}

function normalizeSHA(value, length) {

  if (

    typeof value !== "string" ||

    !new RegExp(`^[a-f0-9]{${length}}$`, "i").test(value)

  ) {

    fail("Некорректная контрольная сумма.", "INVALID_HASH");

  }

  return value.toLowerCase();

}

function normalizeImage(value) {

  if (!Object.hasOwn(MEDIA_FORMATS, value?.mimeType)) {

    fail("Формат не поддерживается.", "INVALID_FORMAT");

  }

  if (

    value.hasAlpha !== null &&

    typeof value.hasAlpha !== "boolean"

  ) {

    fail("Некорректная прозрачность.", "INVALID_ALPHA");

  }

  return {

    mimeType: value.mimeType,

    width: integer(value.width, 1),

    height: integer(value.height, 1),

    size: integer(value.size, 1),

    hasAlpha: value.hasAlpha,

    sha256: value.sha256 == null

      ? null

      : normalizeSHA(value.sha256, 64)

  };

}

function normalizeDestination(value, visibility, id, mimeType) {

  if (value == null) return null;

  const storageId = identifier(value.storageId);

  const extension = MEDIA_FORMATS[mimeType];

  const expectedPath = `images/${id}.${extension}`;

  if (value.path !== expectedPath) {

    fail("Недопустимый путь.", "INVALID_MEDIA_PATH");

  }

  return {

    storageId,

    path: expectedPath,

    visibility,

    sha: value.sha == null

      ? null

      : normalizeSHA(value.sha, 40),

    verifiedAt: value.verifiedAt == null

      ? null

      : timestamp(value.verifiedAt)

  };

}

export function createMediaId() {

  return `media-${crypto.randomUUID()}`;

}

export function normalizeMedia(value) {

  if (

    !value ||

    typeof value !== "object" ||

    Array.isArray(value) ||

    value.schemaVersion !== MEDIA_SCHEMA_VERSION

  ) {

    fail("Некорректная модель.", "INVALID_MEDIA");

  }

  const id = identifier(value.id);

  if (

    !Object.values(MEDIA_VISIBILITY)

      .includes(value.visibility)

  ) {

    fail("Некорректная видимость.", "INVALID_VISIBILITY");

  }

  if (

    !Object.values(MEDIA_STATUS)

      .includes(value.status)

  ) {

    fail("Некорректный статус.", "INVALID_STATUS");

  }

  const original = normalizeImage(value.original);

  const processed = value.processed == null

    ? null

    : normalizeImage(value.processed);

  if (value.destination != null && !processed) {

    fail(

      "Изображение не подготовлено.",

      "PROCESSING_REQUIRED"

    );

  }

  const destination = normalizeDestination(

    value.destination,

    value.visibility,

    id,

    processed?.mimeType

  );

  if (

    original.hasAlpha === true &&

    processed?.hasAlpha === false

  ) {

    fail(

      "Прозрачность изображения потеряна.",

      "ALPHA_LOST"

    );

  }

  if (

    ["uploading", "verifying", "published", "uncertain"]

      .includes(value.status) &&

    (!processed || !destination)

  ) {

    fail(

      "Отсутствует назначение загрузки.",

      "DESTINATION_REQUIRED"

    );

  }

  if (

    value.status === MEDIA_STATUS.PUBLISHED &&

    (!destination.sha || !destination.verifiedAt)

  ) {

    fail(

      "Публикация не подтверждена.",

      "VERIFICATION_REQUIRED"

    );

  }

  const createdAt = timestamp(value.createdAt);

  const updatedAt = timestamp(value.updatedAt);

  if (updatedAt < createdAt) {

    fail("Нарушена хронология.", "INVALID_TIMESTAMP");

  }

  return {

    schemaVersion: MEDIA_SCHEMA_VERSION,

    id,

    originalName: text(value.originalName, 255, true),

    name: text(value.name, 255, true),

    visibility: value.visibility,

    status: value.status,

    original,

    processed,

    destination,

    createdAt,

    updatedAt

  };

}

export function createMedia({

  id = createMediaId(),

  name,

  originalName = name,

  visibility = MEDIA_VISIBILITY.PRIVATE,

  original

} = {}) {

  const now = new Date().toISOString();

  return normalizeMedia({

    schemaVersion: MEDIA_SCHEMA_VERSION,

    id,

    name,

    originalName,

    visibility,

    status: MEDIA_STATUS.LOCAL,

    original,

    processed: null,

    destination: null,

    createdAt: now,

    updatedAt: now

  });

}

export function createMediaPath(media) {

  const item = normalizeMedia(media);

  if (!item.processed) {

    fail(

      "Изображение не подготовлено.",

      "PROCESSING_REQUIRED"

    );

  }

  return `images/${item.id}.${MEDIA_FORMATS[item.processed.mimeType]}`;

}

export function canTransitionMedia(from, to) {

  return TRANSITIONS[from]?.includes(to) === true;

}

export function transitionMedia(media, status, changes = {}) {

  const current = normalizeMedia(media);

  if (!canTransitionMedia(current.status, status)) {

    fail(

      "Переход статуса запрещён.",

      "INVALID_TRANSITION"

    );

  }

  if (

    current.destination &&

    changes.destination !== undefined &&

    (

      !changes.destination ||

      changes.destination.storageId !==

        current.destination.storageId ||

      changes.destination.path !==

        current.destination.path

    )

  ) {

    fail(

      "Назначение загрузки уже зафиксировано.",

      "DESTINATION_LOCKED"

    );

  }

  return normalizeMedia({

    ...current,

    processed: changes.processed === undefined

      ? current.processed

      : changes.processed,

    destination: changes.destination === undefined

      ? current.destination

      : changes.destination,

    status,

    updatedAt: new Date().toISOString()

  });

}

export function renameMedia(media, name) {

  return normalizeMedia({

    ...normalizeMedia(media),

    name,

    updatedAt: new Date().toISOString()

  });

}

export function getMediaStatistics(media) {

  const item = normalizeMedia(media);

  const originalBytes = item.original.size;

  const processedBytes = item.processed?.size ?? null;

  return {

    originalBytes,

    processedBytes,

    savedBytes: processedBytes === null

      ? null

      : originalBytes - processedBytes,

    savedPercent: processedBytes === null

      ? null

      : Number(

          (

            (1 - processedBytes / originalBytes) * 100

          ).toFixed(2)

        )

  };

}
