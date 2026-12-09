
/* ==================================================
   DUAL.
   Hosting Engine — Media Data Model
   Version 1.2.0
================================================== */

export const MEDIA_MODEL_VERSION = "1.2.0";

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

export const MEDIA_OWNER_SCOPE = Object.freeze({

  SYSTEM: "system",

  ANANEL: "ananel",

  MILENA: "milena",

  SHARED: "shared"

});

export function normalizeMediaOwnerScope(value) {

  // Existing records have no ownership field.
  // Preserve compatibility without rewriting them.

  const scope = value === undefined

    ? MEDIA_OWNER_SCOPE.SHARED

    : value;

  if (!Object.values(MEDIA_OWNER_SCOPE).includes(scope)) {

    fail(

      "Некорректная принадлежность изображения.",

      "INVALID_MEDIA_OWNER_SCOPE"

    );

  }

  return scope;

}

export function canAccessMediaFromScope(media, scope) {

  if (!Object.values(MEDIA_OWNER_SCOPE).includes(scope)) {

    return false;

  }

  const ownerScope = normalizeMediaOwnerScope(

    media?.ownerScope

  );

  return (

    Boolean(media) &&

    (

      ownerScope === MEDIA_OWNER_SCOPE.SHARED ||

      ownerScope === scope

    )

  );

}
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

/* ==================================================
   Validation
================================================== */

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

/* ==================================================
   Deterministic media paths

   Legacy:
   images/media-UUID.png

   Sharded:
   images/ab/media-UUID.png
================================================== */

function buildMediaPaths(id, mimeType) {

  const safeId = identifier(id);

  if (!Object.hasOwn(MEDIA_FORMATS, mimeType)) {

    fail("Формат не поддерживается.", "INVALID_FORMAT");

  }

  const extension = MEDIA_FORMATS[mimeType];

  const filename = `${safeId}.${extension}`;

  const legacy = `images/${filename}`;

  const uuid = /^media-([a-f0-9]{2})[a-f0-9]{6}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i

    .exec(safeId);

  let shard;

  if (uuid) {

    shard = uuid[1].toLowerCase();

  } else {

    // Stable fallback for custom and legacy IDs.
    // FNV-1a, reduced to 256 possible folders.

    let hash = 2166136261;

    for (let index = 0; index < safeId.length; index++) {

      hash = Math.imul(

        hash ^ safeId.charCodeAt(index),

        16777619

      );

    }

    shard = ((hash >>> 0) & 255)

      .toString(16)

      .padStart(2, "0");

  }

  return {

    legacy,

    sharded: `images/${shard}/${filename}`,

    shard

  };

}

/* ==================================================
   Destination normalization
================================================== */

function normalizeDestination(

  value,

  visibility,

  id,

  mimeType

) {

  if (value == null) return null;

  const storageId = identifier(value.storageId);

  const paths = buildMediaPaths(id, mimeType);

  // Existing destinations remain valid.
  // Only the exact legacy or deterministic
  // sharded path is accepted.

  if (

    value.path !== paths.legacy &&

    value.path !== paths.sharded

  ) {

    fail("Недопустимый путь.", "INVALID_MEDIA_PATH");

  }

  return {

    storageId,

    path: value.path,

    visibility,

    sha: value.sha == null

      ? null

      : normalizeSHA(value.sha, 40),

    verifiedAt: value.verifiedAt == null

      ? null

      : timestamp(value.verifiedAt)

  };

}

/* ==================================================
   Media identity
================================================== */

export function createMediaId() {

  return `media-${crypto.randomUUID()}`;

}

/* ==================================================
   Media normalization
================================================== */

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
     
    ownerScope: normalizeMediaOwnerScope(
      value.ownerScope
    ),
     
    status: value.status,

    original,

    processed,

    destination,

    createdAt,

    updatedAt

  };

}

/* ==================================================
   Create media record
================================================== */

export function createMedia({

  id = createMediaId(),

  name,

  originalName = name,

  visibility = MEDIA_VISIBILITY.PRIVATE,

  ownerScope = MEDIA_OWNER_SCOPE.SHARED,

  original

} = {}) {

  const now = new Date().toISOString();

  return normalizeMedia({

    schemaVersion: MEDIA_SCHEMA_VERSION,

    id,

    name,

    originalName,
     
    ownerScope,
     
    visibility,

    status: MEDIA_STATUS.LOCAL,

    original,

    processed: null,

    destination: null,

    createdAt: now,

    updatedAt: now

  });

}

/* ==================================================
   Publication path
================================================== */

export function createMediaPath(media) {

  const item = normalizeMedia(media);

  if (!item.processed) {

    fail(

      "Изображение не подготовлено.",

      "PROCESSING_REQUIRED"

    );

  }

  // Never change a previously assigned destination.

  if (item.destination) {

    return item.destination.path;

  }

  return buildMediaPaths(

    item.id,

    item.processed.mimeType

  ).sharded;

}

/* ==================================================
   Lifecycle transitions
================================================== */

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

/* ==================================================
   Rename without changing identity or URL
================================================== */

export function renameMedia(media, name) {

  return normalizeMedia({

    ...normalizeMedia(media),

    name,

    updatedAt: new Date().toISOString()

  });

}

/* ==================================================
   Media statistics
================================================== */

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
