// ==================================================
// DUAL. — Gallery Data
// Version 1.1.0
// ==================================================

import { storage } from "../../core/storage.js";

import {
  getActiveProfileId,
  isValidProfile
} from "../../core/profiles.js";


// ==================================================
// Configuration
// ==================================================

export const GALLERY_DATA_VERSION = "1.1.0";

export const GALLERY_SCHEMA_VERSION = 1;

export const GALLERY_STORAGE_KEY =
  "gallery/library";

export const GALLERY_OWNER_SCOPES =
  Object.freeze([

    "ananel",
    "milena",
    "shared",
    "system"

  ]);

export const GALLERY_VISIBILITY =
  Object.freeze({

    PUBLIC: "public",

    PRIVATE: "private"

  });

export const GALLERY_RECORD_STATES =
  Object.freeze({

    ACTIVE: "active",

    ARCHIVED: "archived"

  });

export const GALLERY_DATA_CONFIG =
  Object.freeze({

    maxNameLength: 180,

    maxTagLength: 60,

    maxTagsPerImage: 100,

    maxPublicationNameLength: 180,

    maxPublicationURLLength: 4096,

    defaultFolderColor: "#799B99",

    defaultFolderIcon: "folder",

    coverContourCount: 16,

    coverLightCount: 8,

    defaultVisibility: "public"

  });


// ==================================================
// Errors
// ==================================================

export class GalleryDataError extends Error {

  constructor(
    message,
    code = "GALLERY_DATA_ERROR",
    details = null
  ) {

    super(message);

    this.name = "GalleryDataError";

    this.code = code;

    this.details = details;

  }

}

function fail(message, code, details = null) {

  throw new GalleryDataError(
    message,
    code,
    details
  );

}


// ==================================================
// Utilities
// ==================================================

function clone(value) {

  return structuredClone(value);

}

function now() {

  return new Date().toISOString();

}

function createId(prefix) {

  return `${prefix}-${crypto.randomUUID()}`;

}

function isRecord(value) {

  return Boolean(

    value &&

    typeof value === "object" &&

    !Array.isArray(value) &&

    (

      Object.getPrototypeOf(value) === Object.prototype ||

      Object.getPrototypeOf(value) === null

    )

  );

}

function requireRecord(value) {

  if (!isRecord(value)) {

    fail(

      "Некорректная запись Gallery.",

      "INVALID_RECORD"

    );

  }

  return value;

}

function validateId(value) {

  if (

    typeof value !== "string" ||

    !/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,159}$/
      .test(value) ||

    [

      "constructor",
      "prototype",
      "__proto__"

    ].includes(value)

  ) {

    fail(

      "Некорректный идентификатор.",

      "INVALID_ID"

    );

  }

  return value;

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

function validateOwnerScope(scope) {

  if (!GALLERY_OWNER_SCOPES.includes(scope)) {

    fail(

      "Некорректная область владения.",

      "INVALID_OWNER_SCOPE"

    );

  }

  return scope;

}

function validateVisibility(value) {

  if (!["public", "private"].includes(value)) {

    fail(

      "Некорректная видимость изображения.",

      "INVALID_VISIBILITY"

    );

  }

  return value;

}

function normalizeName(value) {

  if (

    typeof value !== "string" ||

    !value.trim() ||

    value.trim().length >
      GALLERY_DATA_CONFIG.maxNameLength

  ) {

    fail(

      "Укажите корректное название.",

      "INVALID_NAME"

    );

  }

  return value.trim();

}

function normalizeColor(value) {

  if (

    typeof value !== "string" ||

    !/^#[0-9a-f]{6}$/i.test(value)

  ) {

    fail(

      "Используйте цвет в формате #RRGGBB.",

      "INVALID_COLOR"

    );

  }

  return value.toUpperCase();

}

function normalizeIcon(value) {

  if (

    typeof value !== "string" ||

    !/^[a-z0-9][a-z0-9-]{0,79}$/.test(value)

  ) {

    fail(

      "Некорректная иконка папки.",

      "INVALID_ICON"

    );

  }

  return value;

}

function normalizeTimestamp(value) {

  if (

    typeof value !== "string" ||

    !Number.isFinite(Date.parse(value))

  ) {

    fail(

      "Некорректная дата записи.",

      "INVALID_TIMESTAMP"

    );

  }

  return new Date(value).toISOString();

}

function normalizeOptionalId(value) {

  return value == null

    ? null

    : validateId(value);

}

function normalizeIds(values = []) {

  if (!Array.isArray(values)) {

    fail(

      "Некорректный список объектов.",

      "INVALID_ID_LIST"

    );

  }

  return [...new Set(values.map(validateId))];

}

function normalizeTag(value) {

  if (

    typeof value !== "string" ||

    !value.trim() ||

    value.trim().length >
      GALLERY_DATA_CONFIG.maxTagLength

  ) {

    fail(

      "Некорректный тег.",

      "INVALID_TAG"

    );

  }

  return value.trim();

}

function normalizeTags(values = []) {

  if (!Array.isArray(values)) {

    fail(

      "Некорректный список тегов.",

      "INVALID_TAGS"

    );

  }

  const tags = new Map();

  for (const value of values) {

    const tag = normalizeTag(value);

    const key = tag.toLocaleLowerCase("ru");

    if (!tags.has(key)) {

      tags.set(key, tag);

    }

  }

  if (

    tags.size >
    GALLERY_DATA_CONFIG.maxTagsPerImage

  ) {

    fail(

      "Превышено количество тегов изображения.",

      "TAG_LIMIT"

    );

  }

  return [...tags.values()];

}

function normalizeRecordState(value) {

  if (!["active", "archived"].includes(value)) {

    fail(

      "Некорректное состояние объекта.",

      "INVALID_RECORD_STATE"

    );

  }

  return value;

}


// ==================================================
// Ownership
// ==================================================

export function canAccessGalleryObject(

  object,

  profileId = getActiveProfileId()

) {

  validateProfile(profileId);

  return Boolean(

    object &&

    (

      object.ownerScope === profileId ||

      object.ownerScope === "shared"

    )

  );

}

export function canModifyGalleryObject(

  object,

  profileId = getActiveProfileId()

) {

  return canAccessGalleryObject(

    object,

    profileId

  );

}

function requireAccess(object, profileId) {

  if (!canAccessGalleryObject(object, profileId)) {

    fail(

      "Объект недоступен в этом пространстве.",

      "ACCESS_DENIED"

    );

  }

  return object;

}

function requireActive(object) {

  if (object.state !== "active") {

    fail(

      "Объект находится в архиве.",

      "OBJECT_ARCHIVED"

    );

  }

  return object;

}

function requireCompatibleOwnership(

  object,

  folder

) {

  if (

    folder &&

    object.ownerScope !== folder.ownerScope

  ) {

    fail(

      "Перемещение между областями владения требует отдельного переноса.",

      "OWNER_SCOPE_MISMATCH"

    );

  }

}


// ==================================================
// Folder cover configuration
// ==================================================

function normalizeCover(value = {}) {

  requireRecord(value);

  const contour = value.contour ?? 0;

  const light = value.light ?? 0;

  if (

    !Number.isInteger(contour) ||

    contour < 0 ||

    contour >=
      GALLERY_DATA_CONFIG.coverContourCount ||

    !Number.isInteger(light) ||

    light < 0 ||

    light >=
      GALLERY_DATA_CONFIG.coverLightCount

  ) {

    fail(

      "Некорректное оформление обложки.",

      "INVALID_COVER"

    );

  }

  return {

    ...clone(value),

    contour,

    light

  };

}

function createCover(

  folders,

  excludeId = null,

  previous = null

) {

  const used = new Set(

    folders

      .filter(folder =>

        folder.id !== excludeId &&

        folder.parentId === null &&

        folder.state === "active"

      )

      .map(folder =>

        `${folder.cover.contour}:${folder.cover.light}`

      )

  );

  const previousKey = previous

    ? `${previous.contour}:${previous.light}`

    : null;

  const combinations = [];

  const available = [];

  for (

    let contour = 0;

    contour < GALLERY_DATA_CONFIG.coverContourCount;

    contour++

  ) {

    for (

      let light = 0;

      light < GALLERY_DATA_CONFIG.coverLightCount;

      light++

    ) {

      const key = `${contour}:${light}`;

      if (key === previousKey) {

        continue;

      }

      const pair = { contour, light };

      combinations.push(pair);

      if (!used.has(key)) {

        available.push(pair);

      }

    }

  }

  const pool = available.length

    ? available

    : combinations;

  return clone(

    pool[Math.floor(Math.random() * pool.length)]

  );

}


// ==================================================
// Folder model
// ==================================================

function normalizeFolder(value) {

  requireRecord(value);

  return {

    ...clone(value),

    id: validateId(value.id),

    name: normalizeName(value.name),

    parentId: normalizeOptionalId(value.parentId),

    ownerScope:
      validateOwnerScope(value.ownerScope),

    state:
      normalizeRecordState(value.state),

    color:
      normalizeColor(
        value.color ??
        GALLERY_DATA_CONFIG.defaultFolderColor
      ),

    icon:
      normalizeIcon(
        value.icon ??
        GALLERY_DATA_CONFIG.defaultFolderIcon
      ),

    cover:
      normalizeCover(value.cover ?? {}),

    defaultVisibility:

      value.defaultVisibility == null

        ? null

        : validateVisibility(value.defaultVisibility),

    settings:

      requireRecord(
        clone(value.settings ?? {})
      ),

    archivedAt:

      value.archivedAt == null

        ? null

        : normalizeTimestamp(value.archivedAt),

    archiveBatchId:

      normalizeOptionalId(value.archiveBatchId),

    createdAt:

      normalizeTimestamp(value.createdAt),

    updatedAt:

      normalizeTimestamp(value.updatedAt)

  };

}


// ==================================================
// Publication places
// ==================================================

function normalizePublication(value) {

  requireRecord(value);

  const name = normalizeName(value.name);

  if (

    typeof value.url !== "string" ||

    value.url.length >
      GALLERY_DATA_CONFIG.maxPublicationURLLength

  ) {

    fail(

      "Некорректная ссылка публикации.",

      "INVALID_PUBLICATION_URL"

    );

  }

  let url;

  try {

    url = new URL(value.url);

  } catch {

    fail(

      "Укажите полную ссылку публикации.",

      "INVALID_PUBLICATION_URL"

    );

  }

  if (

    !["https:", "http:"].includes(url.protocol) ||

    url.username ||

    url.password

  ) {

    fail(

      "Недопустимая ссылка публикации.",

      "INVALID_PUBLICATION_URL"

    );

  }

  return {

    ...clone(value),

    id: validateId(value.id),

    name,

    url: url.href,

    createdAt:
      normalizeTimestamp(value.createdAt),

    updatedAt:
      normalizeTimestamp(value.updatedAt)

  };

}


// ==================================================
// Application bindings
// ==================================================

function normalizeBinding(value) {

  requireRecord(value);

  return {

    ...clone(value),

    id: validateId(value.id),

    appId: validateId(value.appId),

    cardId: validateId(value.cardId),

    sourceId: validateId(value.sourceId),

    createdAt:
      normalizeTimestamp(value.createdAt)

  };

}


// ==================================================
// Image organization model
// ==================================================

// The media ID belongs to Hosting Engine.
//
// Gallery owns organization metadata only.
//
// No binary files, upload status, hashes,
// storage paths or verified public URLs
// are duplicated here.

function normalizeImage(value) {

  requireRecord(value);

  if (

    !Array.isArray(value.publications ?? []) ||

    !Array.isArray(value.bindings ?? [])

  ) {

    fail(

      "Некорректные связи изображения.",

      "INVALID_IMAGE_RELATIONS"

    );

  }

  return {

    ...clone(value),

    id: validateId(value.id),

    ownerScope:
      validateOwnerScope(value.ownerScope),

    folderId:
      normalizeOptionalId(value.folderId),

    name:

      value.name == null

        ? null

        : normalizeName(value.name),

    state:
      normalizeRecordState(value.state),

    favorite:
      value.favorite === true,

    tags:
      normalizeTags(value.tags ?? []),

    stackId:
      normalizeOptionalId(value.stackId),

    publications:

      (value.publications ?? [])
        .map(normalizePublication),

    bindings:

      (value.bindings ?? [])
        .map(normalizeBinding),

    archivedAt:

      value.archivedAt == null

        ? null

        : normalizeTimestamp(value.archivedAt),

    archiveBatchId:

      normalizeOptionalId(value.archiveBatchId),

    createdAt:
      normalizeTimestamp(value.createdAt),

    updatedAt:
      normalizeTimestamp(value.updatedAt)

  };

}


// ==================================================
// Stack model
// ==================================================

function normalizeStack(value) {

  requireRecord(value);

  const mediaIds = normalizeIds(

    value.mediaIds

  );

  const coverId = validateId(value.coverId);

  if (

    mediaIds.length < 2 ||

    !mediaIds.includes(coverId)

  ) {

    fail(

      "Стопка должна содержать минимум два изображения.",

      "INVALID_STACK"

    );

  }

  return {

    ...clone(value),

    id: validateId(value.id),

    name: normalizeName(value.name),

    ownerScope:
      validateOwnerScope(value.ownerScope),

    folderId:
      normalizeOptionalId(value.folderId),

    mediaIds,

    coverId,

    createdAt:
      normalizeTimestamp(value.createdAt),

    updatedAt:
      normalizeTimestamp(value.updatedAt)

  };

}


// ==================================================
// Library document
// ==================================================

export function createEmptyGalleryLibrary() {

  return {

    schemaVersion:
      GALLERY_SCHEMA_VERSION,

    folders: [],

    images: [],

    stacks: []

  };

}

function indexRecords(records) {

  const index = new Map();

  for (const record of records) {

    if (index.has(record.id)) {

      fail(

        "Обнаружен повторяющийся идентификатор.",

        "DUPLICATE_ID",

        { id: record.id }

      );

    }

    index.set(record.id, record);

  }

  return index;

}

function validateRelationships(document) {

  const folders = indexRecords(document.folders);

  const images = indexRecords(document.images);

  const stacks = indexRecords(document.stacks);

  const assignedImages = new Set();

  // Folder hierarchy validation.

  for (const folder of document.folders) {

    let parentId = folder.parentId;

    const visited = new Set([folder.id]);

    while (parentId !== null) {

      if (visited.has(parentId)) {

        fail(

          "Обнаружен цикл в структуре папок.",

          "FOLDER_CYCLE"

        );

      }

      visited.add(parentId);

      const parent = folders.get(parentId);

      if (!parent) {

        fail(

          "Родительская папка отсутствует.",

          "PARENT_FOLDER_NOT_FOUND"

        );

      }

      requireCompatibleOwnership(folder, parent);

      if (

        folder.state === "active" &&

        parent.state !== "active"

      ) {

        fail(

          "Активная папка не может находиться в архивной папке.",

          "INVALID_FOLDER_STATE"

        );

      }

      parentId = parent.parentId;

    }

  }

  // Image folder relationships.

  for (const image of document.images) {

    if (image.folderId !== null) {

      const folder = folders.get(image.folderId);

      if (!folder) {

        fail(

          "Папка изображения отсутствует.",

          "IMAGE_FOLDER_NOT_FOUND"

        );

      }

      requireCompatibleOwnership(image, folder);

      if (

        image.state === "active" &&

        folder.state !== "active"

      ) {

        fail(

          "Активное изображение находится в архивной папке.",

          "INVALID_IMAGE_STATE"

        );

      }

    }

    if (

      image.stackId !== null &&

      !stacks.has(image.stackId)

    ) {

      fail(

        "Стопка изображения отсутствует.",

        "IMAGE_STACK_NOT_FOUND"

      );

    }

    indexRecords(image.publications);

    indexRecords(image.bindings);

  }

  // Stack relationships.

  for (const stack of document.stacks) {

    const cover = images.get(stack.coverId);

    if (!cover) {

      fail(

        "Обложка стопки отсутствует.",

        "STACK_COVER_NOT_FOUND"

      );

    }

    for (const mediaId of stack.mediaIds) {

      const image = images.get(mediaId);

      if (

        !image ||

        image.stackId !== stack.id ||

        image.folderId !== stack.folderId ||

        image.ownerScope !== stack.ownerScope ||

        image.state !== cover.state ||

        assignedImages.has(mediaId)

      ) {

        fail(

          "Нарушена целостность стопки.",

          "INVALID_STACK_RELATION"

        );

      }

      assignedImages.add(mediaId);

    }

  }

  for (const image of document.images) {

    if (

      image.stackId !== null &&

      !assignedImages.has(image.id)

    ) {

      fail(

        "Изображение отсутствует в своей стопке.",

        "INVALID_STACK_MEMBERSHIP"

      );

    }

  }

  return document;

}

export function normalizeGalleryLibrary(value) {

  if (value == null) {

    return createEmptyGalleryLibrary();

  }

  requireRecord(value);

  if (

    value.schemaVersion !== GALLERY_SCHEMA_VERSION ||

    !Array.isArray(value.folders) ||

    !Array.isArray(value.images) ||

    !Array.isArray(value.stacks)

  ) {

    fail(

      "Неподдерживаемая версия медиатеки.",

      "INVALID_LIBRARY_SCHEMA"

    );

  }

  const document = {

    ...clone(value),

    schemaVersion:
      GALLERY_SCHEMA_VERSION,

    folders:
      value.folders.map(normalizeFolder),

    images:
      value.images.map(normalizeImage),

    stacks:
      value.stacks.map(normalizeStack)

  };

  return validateRelationships(document);

}


// ==================================================
// Storage factory
// ==================================================

export function createGalleryData({

  storageProvider = storage,

  storageKey = GALLERY_STORAGE_KEY,

  withLock = null

} = {}) {

  let initialized = false;

  let initializationPromise = null;

  let current = null;

  let revision = 0;

  let queue = Promise.resolve();

  let pendingOperations = 0;

  const subscribers = new Set();

  const lockName = `dual-gallery:${storageKey}`;


  // ------------------------------------------------
  // Storage access
  // ------------------------------------------------

  async function readLibrary() {

    const record = await storageProvider.readRecord(

      storageKey,

      {

        provider: "local",

        scope: "system",

        maxSchemaVersion:
          GALLERY_SCHEMA_VERSION

      }

    );

    return {

      document:
        normalizeGalleryLibrary(record?.data),

      revision:
        record?.revision ?? 0

    };

  }

  async function persist(document, expectedRevision) {

    const normalized =
      normalizeGalleryLibrary(document);

    const record = await storageProvider.write(

      storageKey,

      normalized,

      {

        provider: "local",

        scope: "system",

        visibility: "private",

        schemaVersion:
          GALLERY_SCHEMA_VERSION,

        expectedRevision,

        source: "gallery"

      }

    );

    if (

      !record ||

      record.revision !== expectedRevision + 1

    ) {

      fail(

        "Хранилище не подтвердило запись медиатеки.",

        "SAVE_UNVERIFIED"

      );

    }

    current =
      normalizeGalleryLibrary(record.data);

    revision =
      record.revision;

    return clone(current);

  }


  // ------------------------------------------------
  // Initialization
  // ------------------------------------------------

  async function initialize() {

    if (initialized) {

      return getState();

    }

    if (!initializationPromise) {

      initializationPromise = (async () => {

        const saved = await readLibrary();

        current = saved.document;

        revision = saved.revision;

        initialized = true;

        return getState();

      })().finally(() => {

        initializationPromise = null;

      });

    }

    return initializationPromise;

  }

  function requireInitialized() {

    if (!initialized || !current) {

      fail(

        "Медиатека ещё не загружена.",

        "NOT_INITIALIZED"

      );

    }

  }


  // ------------------------------------------------
  // Cross-tab write coordination
  // ------------------------------------------------

  async function runExclusive(operation) {

    if (typeof withLock === "function") {

      return withLock(lockName, operation);

    }

    if (

      typeof navigator === "undefined" ||

      typeof navigator.locks?.request !== "function"

    ) {

      fail(

        "Безопасное сохранение медиатеки недоступно в этом браузере.",

        "LOCK_UNAVAILABLE"

      );

    }

    return navigator.locks.request(

      lockName,

      { mode: "exclusive" },

      operation

    );

  }


  // ------------------------------------------------
  // Subscriptions
  // ------------------------------------------------

  function subscribe(callback) {

    if (typeof callback !== "function") {

      throw new TypeError(

        "Gallery subscriber must be a function."

      );

    }

    subscribers.add(callback);

    return () => subscribers.delete(callback);

  }

  function notify(reason, profileId = null) {

    const event = Object.freeze({

      reason,

      profileId,

      revision

    });

    for (const callback of [...subscribers]) {

      try {

        Promise.resolve(callback(event))

          .catch(error => {

            console.error(

              "Gallery subscriber error:",

              error

            );

          });

      } catch (error) {

        console.error(

          "Gallery subscriber error:",

          error

        );

      }

    }

  }


  // ------------------------------------------------
  // Serialized mutations
  // ------------------------------------------------

  function mutate(

    reason,

    profileId,

    operation,

    expectedRevision = null

  ) {

    validateProfile(profileId);

    pendingOperations++;

    const result = queue.then(async () => {

      await initialize();

      return runExclusive(async () => {

        const saved = await readLibrary();

        if (

          expectedRevision !== null &&

          saved.revision !== expectedRevision

        ) {

          fail(

            "Медиатека была изменена. Обновите данные и повторите действие.",

            "REVISION_CONFLICT"

          );

        }

        const document = saved.document;

        const value = await operation(document);

        await persist(

          document,

          saved.revision

        );

        notify(reason, profileId);

        return clone(value);

      });

    });

    queue = result.catch(() => {});

    return result.finally(() => {

      pendingOperations--;

    });

  }

  async function reload() {

    await initialize();

    const result = queue.then(async () => {

      const saved = await readLibrary();

      current = saved.document;

      revision = saved.revision;

      notify("library-reloaded");

      return getState();

    });

    queue = result.catch(() => {});

    return result;

  }


  // ------------------------------------------------
  // Internal lookup
  // ------------------------------------------------

  function requireFolder(document, id, profileId) {

    validateId(id);

    const folder = document.folders.find(

      item => item.id === id

    );

    if (!folder) {

      fail(

        "Папка не найдена.",

        "FOLDER_NOT_FOUND"

      );

    }

    return requireAccess(folder, profileId);

  }

  function requireImage(document, id, profileId) {

    validateId(id);

    const image = document.images.find(

      item => item.id === id

    );

    if (!image) {

      fail(

        "Изображение не найдено.",

        "IMAGE_NOT_FOUND"

      );

    }

    return requireAccess(image, profileId);

  }

  function requireStack(document, id, profileId) {

    validateId(id);

    const stack = document.stacks.find(

      item => item.id === id

    );

    if (!stack) {

      fail(

        "Стопка не найдена.",

        "STACK_NOT_FOUND"

      );

    }

    return requireAccess(stack, profileId);

  }

  function getDescendantIds(document, folderId) {

    const children = new Map();

    for (const folder of document.folders) {

      if (!children.has(folder.parentId)) {

        children.set(folder.parentId, []);

      }

      children.get(folder.parentId).push(folder.id);

    }

    const result = new Set();

    const pending = [folderId];

    while (pending.length) {

      const id = pending.pop();

      for (const child of children.get(id) ?? []) {

        if (result.has(child)) continue;

        result.add(child);

        pending.push(child);

      }

    }

    return result;

  }


  // ------------------------------------------------
  // Scoped library reads
  // ------------------------------------------------

  function getLibrary(

    profileId = getActiveProfileId(),

    { archived = false } = {}

  ) {

    requireInitialized();

    validateProfile(profileId);

    const desiredState = archived

      ? "archived"

      : "active";

    const folders = current.folders.filter(

      folder =>

        folder.state === desiredState &&

        canAccessGalleryObject(folder, profileId)

    );

    const images = current.images.filter(

      image =>

        image.state === desiredState &&

        canAccessGalleryObject(image, profileId)

    );

    const imageIds = new Set(

      images.map(image => image.id)

    );

    const stacks = current.stacks.filter(

      stack =>

        canAccessGalleryObject(stack, profileId) &&

        stack.mediaIds.every(id => imageIds.has(id))

    );

    return clone({

      schemaVersion: GALLERY_SCHEMA_VERSION,

      revision,

      profileId,

      folders,

      images,

      stacks

    });

  }

  function getFolder(

    id,

    profileId = getActiveProfileId()

  ) {

    requireInitialized();

    const folder = current.folders.find(

      item => item.id === id

    );

    return canAccessGalleryObject(folder, profileId)

      ? clone(folder)

      : null;

  }

  function getImage(

    id,

    profileId = getActiveProfileId()

  ) {

    requireInitialized();

    const image = current.images.find(

      item => item.id === id

    );

    return canAccessGalleryObject(image, profileId)

      ? clone(image)

      : null;

  }

  function getFolderChildren(

    folderId = null,

    profileId = getActiveProfileId()

  ) {

    return getLibrary(profileId).folders.filter(

      folder => folder.parentId === folderId

    );

  }

  function getFolderImages(

    folderId = null,

    {

      profileId = getActiveProfileId(),

      includeDescendants = false

    } = {}

  ) {

    const library = getLibrary(profileId);

    const ids = new Set([folderId]);

    if (includeDescendants && folderId !== null) {

      requireFolder(current, folderId, profileId);

      for (const id of

        getDescendantIds(current, folderId)

      ) {

        ids.add(id);

      }

    }

    return library.images.filter(

      image => ids.has(image.folderId)

    );

  }

  function getBreadcrumbs(

    folderId,

    profileId = getActiveProfileId()

  ) {

    requireInitialized();

    const result = [];

    let id = folderId;

    while (id !== null) {

      const folder = requireFolder(

        current,

        id,

        profileId

      );

      result.unshift(clone(folder));

      id = folder.parentId;

    }

    return result;

  }


  // ------------------------------------------------
  // Folder visibility inheritance
  // ------------------------------------------------

  function resolveFolderVisibility(

    folderId,

    profileId = getActiveProfileId()

  ) {

    const folders = getBreadcrumbs(

      folderId,

      profileId

    ).reverse();

    for (const folder of folders) {

      if (folder.defaultVisibility !== null) {

        return folder.defaultVisibility;

      }

    }

    return GALLERY_DATA_CONFIG.defaultVisibility;

  }


  // =================================================
  // Folder creation
  // =================================================

  function createFolder({

    name,

    parentId = null,

    color = GALLERY_DATA_CONFIG.defaultFolderColor,

    icon = GALLERY_DATA_CONFIG.defaultFolderIcon,

    cover = null,

    ownerScope = null,

    defaultVisibility = null,

    settings = {},

    profileId = getActiveProfileId()

  } = {}) {

    return mutate(

      "folder-created",

      profileId,

      document => {

        const parent = parentId === null

          ? null

          : requireActive(

              requireFolder(

                document,

                parentId,

                profileId

              )

            );

        const resolvedOwner =

          ownerScope ??

          parent?.ownerScope ??

          profileId;

        if (

          resolvedOwner !== profileId &&

          resolvedOwner !== "shared"

        ) {

          fail(

            "Недопустимая область владения папкой.",

            "ACCESS_DENIED"

          );

        }

        const timestamp = now();

        const folder = normalizeFolder({

          id: createId("folder"),

          name,

          parentId,

          ownerScope: resolvedOwner,

          state: "active",

          color,

          icon,

          cover:

            parentId !== null

              ? normalizeCover({})

              : cover === null

                ? createCover(document.folders)

                : normalizeCover(cover),

          defaultVisibility,

          settings,

          archivedAt: null,

          archiveBatchId: null,

          createdAt: timestamp,

          updatedAt: timestamp

        });

        requireCompatibleOwnership(

          folder,

          parent

        );

        document.folders.push(folder);

        return folder;

      }

    );

  }


  // ------------------------------------------------
  // Folder editing
  // ------------------------------------------------

  function updateFolder(

    id,

    changes,

    {

      profileId = getActiveProfileId(),

      expectedRevision = null

    } = {}

  ) {

    requireRecord(changes);

    const allowed = [

      "name",

      "color",

      "icon",

      "cover",

      "defaultVisibility",

      "settings"

    ];

    for (const key of Object.keys(changes)) {

      if (!allowed.includes(key)) {

        fail(

          `Недопустимый параметр папки: ${key}`,

          "INVALID_FOLDER_FIELD"

        );

      }

    }

    const patch = clone(changes);

    return mutate(

      "folder-updated",

      profileId,

      document => {

        const folder = requireActive(

          requireFolder(document, id, profileId)

        );

        if (Object.hasOwn(patch, "cover")) {

          if (folder.parentId !== null) {

            fail(

              "Декоративные обложки доступны только корневым папкам.",

              "ROOT_FOLDER_REQUIRED"

            );

          }

          patch.cover = normalizeCover(patch.cover);

        }
        
        const updated = normalizeFolder({

          ...folder,

          ...patch,

          settings: {

            ...folder.settings,

            ...(patch.settings ?? {})

          },

          updatedAt: now()

        });

        Object.assign(folder, updated);

        return folder;

      },

      expectedRevision

    );

  }


  // ------------------------------------------------
  // Regenerate root cover
  // ------------------------------------------------

  function rerollFolderCover(

    id,

    profileId = getActiveProfileId()

  ) {

    return mutate(

      "folder-cover-updated",

      profileId,

      document => {

        const folder = requireActive(

          requireFolder(document, id, profileId)

        );

        if (folder.parentId !== null) {

          fail(

            "Декоративные обложки доступны только корневым папкам.",

            "ROOT_FOLDER_REQUIRED"

          );

        }

        folder.cover = createCover(

          document.folders,

          folder.id,

          folder.cover

        );

        folder.updatedAt = now();

        return folder;

      }

    );

  }


  // =================================================
  // Attach Hosting media organization metadata
  // ==================================================

  // Called by the Gallery integration layer only
  // after verifying the actual Hosting media record.
  //
  // This method does not create or import a file.

  function attachImage(

    mediaRecord,

    {

      folderId = null,

      name = null,

      tags = [],

      profileId = getActiveProfileId()

    } = {}

  ) {

    requireRecord(mediaRecord);

    const mediaId = validateId(mediaRecord.id);

    const ownerScope =
      validateOwnerScope(mediaRecord.ownerScope);

    requireAccess({ ownerScope }, profileId);

    return mutate(

      "image-attached",

      profileId,

      document => {

        const existing = document.images.find(

          image => image.id === mediaId

        );

        if (existing) {

          requireAccess(existing, profileId);

          if (existing.ownerScope !== ownerScope) {

            fail(

              "Владелец изображения не совпадает.",

              "MEDIA_OWNER_MISMATCH"

            );

          }

          return existing;

        }

        const folder = folderId === null

          ? null

          : requireActive(

              requireFolder(

                document,

                folderId,

                profileId

              )

            );

        const timestamp = now();

        const image = normalizeImage({

          id: mediaId,

          ownerScope,

          folderId,

          name,

          state: "active",

          favorite: false,

          tags,

          stackId: null,

          publications: [],

          bindings: [],

          archivedAt: null,

          archiveBatchId: null,

          createdAt: timestamp,

          updatedAt: timestamp

        });

        requireCompatibleOwnership(

          image,

          folder

        );

        document.images.push(image);

        return image;

      }

    );

  }

  // ================================================
  // Rollback of unpublished import organization
  // ================================================

  function detachUnpublishedImport(

    entries,

    {

      profileId = getActiveProfileId(),

      confirmed = false

    } = {}

  ) {

    if (confirmed !== true) {

      fail(

        "Возврат импорта требует подтверждения.",

        "CONFIRMATION_REQUIRED"

      );

    }

    if (!Array.isArray(entries)) {

      fail(

        "Некорректный состав операции.",

        "INVALID_IMPORT_ROLLBACK"

      );

    }

    const selected = entries.map(entry => ({

      id: validateId(entry.id),

      ownerScope: validateOwnerScope(entry.ownerScope),

      folderId: normalizeOptionalId(entry.folderId),

      name: normalizeName(entry.name),

      createdAfter: normalizeTimestamp(entry.createdAfter)

    }));

    return mutate(

      "unpublished-import-detached",

      profileId,

      document => {

        const removable = new Set();

        for (const entry of selected) {

          requireAccess(entry, profileId);

          const image = document.images.find(

            item => item.id === entry.id

          );

          if (!image) continue;

          requireAccess(image, profileId);

          if (

            image.ownerScope !== entry.ownerScope ||

            image.folderId !== entry.folderId ||

            image.name !== entry.name ||

            image.createdAt < entry.createdAfter ||

            image.updatedAt !== image.createdAt ||

            image.state !== "active" ||

            image.favorite ||

            image.stackId !== null ||

            image.tags.length ||

            image.publications.length ||

            image.bindings.length ||

            document.stacks.some(stack =>

              stack.mediaIds.includes(image.id)

            )

          ) {

            fail(

              "Изображение уже изменено или используется. Возврат невозможен.",

              "IMPORT_ROLLBACK_DEPENDENCIES",

              { id: image.id }

            );

          }

          removable.add(image.id);

        }

        document.images = document.images.filter(

          image => !removable.has(image.id)

        );

        return {

          detached: [...removable]

        };

      }

    );

  }

  // ------------------------------------------------
  // Edit image metadata
  // ------------------------------------------------

  function updateImage(

    id,

    changes,

    {

      profileId = getActiveProfileId(),

      expectedRevision = null

    } = {}

  ) {

    requireRecord(changes);

    const allowed = [

      "name",

      "favorite",

      "tags"

    ];

    for (const key of Object.keys(changes)) {

      if (!allowed.includes(key)) {

        fail(

          `Недопустимый параметр изображения: ${key}`,

          "INVALID_IMAGE_FIELD"

        );

      }

    }

    const patch = clone(changes);

    return mutate(

      "image-updated",

      profileId,

      document => {

        const image = requireActive(

          requireImage(document, id, profileId)

        );

        Object.assign(

          image,

          normalizeImage({

            ...image,

            ...patch,

            updatedAt: now()

          })

        );

        return image;

      },

      expectedRevision

    );

  }


  // ------------------------------------------------
  // Favorites and tags
  // ------------------------------------------------

  function setFavorite(

    ids,

    favorite,

    profileId = getActiveProfileId()

  ) {

    const selected = normalizeIds(ids);

    return mutate(

      "favorites-updated",

      profileId,

      document => {

        const result = [];

        for (const id of selected) {

          const image = requireActive(

            requireImage(document, id, profileId)

          );

          image.favorite = favorite === true;

          image.updatedAt = now();

          result.push(image);

        }

        return result;

      }

    );

  }

  function updateTags(

    ids,

    {

      add = [],

      remove = [],

      profileId = getActiveProfileId()

    } = {}

  ) {

    const selected = normalizeIds(ids);

    const additions = normalizeTags(add);

    const removals = new Set(

      normalizeTags(remove).map(

        tag => tag.toLocaleLowerCase("ru")

      )

    );

    return mutate(

      "tags-updated",

      profileId,

      document => {

        const result = [];

        for (const id of selected) {

          const image = requireActive(

            requireImage(document, id, profileId)

          );

          image.tags = normalizeTags([

            ...image.tags.filter(

              tag => !removals.has(

                tag.toLocaleLowerCase("ru")

              )

            ),

            ...additions

          ]);

          image.updatedAt = now();

          result.push(image);

        }

        return result;

      }

    );

  }


  // =================================================
  // Stack creation
  // =================================================

  function createStack({

    name,

    mediaIds,

    coverId = null,

    profileId = getActiveProfileId()

  } = {}) {

    const selected = normalizeIds(mediaIds);

    if (selected.length < 2) {

      fail(

        "Выберите минимум два изображения.",

        "STACK_MINIMUM"

      );

    }

    return mutate(

      "stack-created",

      profileId,

      document => {

        const images = selected.map(

          id => requireActive(

            requireImage(document, id, profileId)

          )

        );

        const first = images[0];

        for (const image of images) {

          if (

            image.stackId !== null ||

            image.folderId !== first.folderId ||

            image.ownerScope !== first.ownerScope

          ) {

            fail(

              "В стопку можно объединить свободные изображения одной папки и области владения.",

              "INCOMPATIBLE_STACK_IMAGES"

            );

          }

        }

        const timestamp = now();

        const stack = normalizeStack({

          id: createId("stack"),

          name,

          ownerScope: first.ownerScope,

          folderId: first.folderId,

          mediaIds: selected,

          coverId: coverId ?? selected[0],

          createdAt: timestamp,

          updatedAt: timestamp

        });

        document.stacks.push(stack);

        for (const image of images) {

          image.stackId = stack.id;

          image.updatedAt = timestamp;

        }

        return stack;

      }

    );

  }


  // ------------------------------------------------
  // Stack editing
  // ------------------------------------------------

  function updateStack(

    id,

    changes,

    profileId = getActiveProfileId()

  ) {

    requireRecord(changes);

    for (const key of Object.keys(changes)) {

      if (!["name", "coverId"].includes(key)) {

        fail(

          "Недопустимый параметр стопки.",

          "INVALID_STACK_FIELD"

        );

      }

    }

    const patch = clone(changes);

    return mutate(

      "stack-updated",

      profileId,

      document => {

        const stack = requireStack(

          document,

          id,

          profileId

        );

        Object.assign(

          stack,

          normalizeStack({

            ...stack,

            ...patch,

            updatedAt: now()

          })

        );

        return stack;

      }

    );

  }


  // ------------------------------------------------
  // Ungroup stack
  // ------------------------------------------------

  function ungroupStack(

    id,

    profileId = getActiveProfileId()

  ) {

    return mutate(

      "stack-ungrouped",

      profileId,

      document => {

        const stack = requireStack(

          document,

          id,

          profileId

        );

        for (const mediaId of stack.mediaIds) {

          const image = requireImage(

            document,

            mediaId,

            profileId

          );

          image.stackId = null;

          image.updatedAt = now();

        }

        document.stacks = document.stacks.filter(

          item => item.id !== id

        );

        return {

          id,

          mediaIds: [...stack.mediaIds]

        };

      }

    );

  }


  // =================================================
  // Publication places
  // =================================================

  function addPublication(

    mediaId,

    { name, url },

    profileId = getActiveProfileId()

  ) {

    return mutate(

      "publication-added",

      profileId,

      document => {

        const image = requireActive(

          requireImage(

            document,

            mediaId,

            profileId

          )

        );

        const timestamp = now();

        const publication = normalizePublication({

          id: createId("publication"),

          name,

          url,

          createdAt: timestamp,

          updatedAt: timestamp

        });

        image.publications.push(publication);

        image.updatedAt = timestamp;

        return publication;

      }

    );

  }

  function updatePublication(

    mediaId,

    publicationId,

    changes,

    profileId = getActiveProfileId()

  ) {

    requireRecord(changes);

    for (const key of Object.keys(changes)) {

      if (!["name", "url"].includes(key)) {

        fail(

          "Недопустимый параметр публикации.",

          "INVALID_PUBLICATION_FIELD"

        );

      }

    }

    const patch = clone(changes);

    return mutate(

      "publication-updated",

      profileId,

      document => {

        const image = requireImage(

          document,

          mediaId,

          profileId

        );

        const publication = image.publications.find(

          item => item.id === publicationId

        );

        if (!publication) {

          fail(

            "Место публикации не найдено.",

            "PUBLICATION_NOT_FOUND"

          );

        }

        Object.assign(

          publication,

          normalizePublication({

            ...publication,

            ...patch,

            updatedAt: now()

          })

        );

        image.updatedAt = now();

        return publication;

      }

    );

  }

  function removePublication(

    mediaId,

    publicationId,

    profileId = getActiveProfileId()

  ) {

    return mutate(

      "publication-removed",

      profileId,

      document => {

        const image = requireImage(

          document,

          mediaId,

          profileId

        );

        image.publications =

          image.publications.filter(

            item => item.id !== publicationId

          );

        image.updatedAt = now();

        return image;

      }

    );

  }


  // =================================================
  // Diagnostics
  // ==================================================

  function getState() {

    return {

      initialized,

      version: GALLERY_DATA_VERSION,

      schemaVersion: GALLERY_SCHEMA_VERSION,

      revision,

      pendingOperations,

      storageKey

    };

  }

  function getDiagnostics(

    profileId = getActiveProfileId()

  ) {

    const state = getState();

    if (!initialized) {

      return state;

    }

    const active = getLibrary(profileId);

    const archived = getLibrary(

      profileId,

      { archived: true }

    );

    return {

      ...state,

      profileId,

      subscriberCount: subscribers.size,

      active: {

        folders: active.folders.length,

        images: active.images.length,

        stacks: active.stacks.length,

        favorites:

          active.images.filter(
            image => image.favorite
          ).length

      },

      archived: {

        folders: archived.folders.length,

        images: archived.images.length,

        stacks: archived.stacks.length

      },

      policies: {

        storesBinaryFiles: false,

        duplicatesHostingRegistry: false,

        privateMetadata: true,

        revisionChecks: true,

        crossTabWriteLock: true,

        preservesUnknownFields: true,

        validatesFolderCycles: true,

        validatesStackMembership: true,

        remoteFileDeletion: false,

        browserTestsCompleted: false

      }

    };

  }


  // =================================================
  // Public interface
  // ==================================================

  return Object.freeze({

    version: GALLERY_DATA_VERSION,

    initialize,

    reload,

    subscribe,

    getState,

    getDiagnostics,

    getLibrary,

    getFolder,

    getImage,

    getFolderChildren,

    getFolderImages,

    getBreadcrumbs,

    resolveFolderVisibility,

    createFolder,

    updateFolder,

    rerollFolderCover,

    attachImage,
    
    detachUnpublishedImport,
    
    updateImage,

    setFavorite,

    updateTags,

    createStack,

    updateStack,

    ungroupStack,

    addPublication,

    updatePublication,

    removePublication

  });

}


// ==================================================
// Production interface
// ==================================================

export const galleryData = createGalleryData();

export default galleryData;
