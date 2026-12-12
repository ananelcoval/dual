// ==================================================
// DUAL. — Gallery Settings
// Version 1.1.0
// ==================================================

import { storage } from "../../core/storage.js";
import {
  getActiveProfileId,
  isValidProfile
} from "../../core/profiles.js";
import {

  COLUMN_OPTIONS,

  DEFAULT_COLUMNS,

  normalizeColumns,

  normalizeColumnWidths

} from "./query.js";

// ==================================================
// Configuration
// ==================================================

export const GALLERY_SETTINGS_VERSION = "1.1.0";

export const GALLERY_SETTINGS_SCHEMA = 1;

export const GALLERY_SETTINGS_KEY =
  "gallery/settings";


// ==================================================
// Available options
// ==================================================

export const GALLERY_OPTIONS = Object.freeze({

  startupPage: Object.freeze([

    "home",
    "last"

  ]),

  namingMode: Object.freeze([

    "original",
    "custom"

  ]),

  duplicatePolicy: Object.freeze([

    "ask",
    "reuse",
    "skip",
    "allow"

  ]),

  processingMode: Object.freeze([

    "smart",
    "detail",
    "compact",
    "original"

  ]),

  copyFormat: Object.freeze([

    "bbcode",
    "url",
    "bbcode-sized",
    "bbcode-link",
    "html",
    "markdown",
    "custom"

  ]),

  copySeparator: Object.freeze([

    "newline",
    "blank-line",
    "space",
    "none"

  ]),

  photoView: Object.freeze([

    "grid",
    "list"

  ]),

  rowSize: Object.freeze([

    "compact",
    "standard",
    "large"

  ]),

  photoColumns: Object.freeze([

    4, 5, 6, 7, 8

  ]),

  folderColumns: Object.freeze([

    3, 4, 5

  ]),

  sortBy: Object.freeze([

    "name",
    "createdAt",
    "updatedAt",
    "size",
    "format",
    "manual"

  ]),

  sortDirection: Object.freeze([

    "asc",
    "desc"

  ]),

  groupBy: Object.freeze([

    "none",
    "folder",
    "date",
    "format",
    "status"

  ])

});


// ==================================================
// Settings sections
// ==================================================

export const GALLERY_SETTINGS_SECTIONS =
  Object.freeze([

    {

      id: "general",
      title: "Основные",
      icon: "settings"

    },

    {

      id: "import",
      title: "Импорт",
      icon: "image-plus"

    },

    {

      id: "processing",
      title: "Обработка",
      icon: "sliders"

    },

    {

      id: "copy",
      title: "Копирование ссылок",
      icon: "copy"

    },

    {

      id: "appearance",
      title: "Внешний вид",
      icon: "palette"

    },

    {

      id: "folders",
      title: "Папки",
      icon: "folder"

    },

    {

      id: "management",
      title: "Управление файлами",
      icon: "archive"

    },

    {

      id: "storage",
      title: "Хранилища",
      icon: "database",

      route: "storage"

    }

  ].map(item => Object.freeze(item)));


// ==================================================
// Factory defaults
// ==================================================

function createDefaultSettings() {

  return {

    schemaVersion: GALLERY_SETTINGS_SCHEMA,

    general: {

      startupPage: "home",

      rememberFolderView: true

    },

    import: {

      namingMode: "original",

      duplicatePolicy: "ask",

      autoCopyAfterUpload: false

    },

    processing: {

      mode: "smart",

      preserveTransparency: true

    },

    copy: {

      format: "bbcode",

      separator: "newline",

      customTemplate: "[img]{url}[/img]",

      sizedWidth: 250

    },


    appearance: {

      view: "grid",

      photoColumns: 6,

      showNames: true,

      rowSize: "standard",

      checkerboard: false,

      sortBy: "createdAt",

      sortDirection: "desc",

      groupBy: "none",

      listColumns: [...DEFAULT_COLUMNS],

      columnWidths: normalizeColumnWidths()

    },

    folders: {

      columns: 3,

      lightOpacity: 0.07,

      contourOpacity: 0.20

    },

    management: {

      archiveView: "list",

      confirmMassArchive: true

    }

  };

}

function createDefaultNavigation() {

  return {

    sidebarWidth: 205,

    expandedFolderIds: [],

    foldersSectionExpanded: false,

    lastRoute: null

  };

}


function createDefaultFolderView() {

  return {

    view: "grid",

    columns: 6,

    showNames: true,

    rowSize: "standard",

    sortBy: "createdAt",

    sortDirection: "desc",

    groupBy: "none",

    listColumns: [...DEFAULT_COLUMNS],

    columnWidths: normalizeColumnWidths()

  };

}

// ==================================================
// Immutable requirements
// ==================================================

// These are architectural constraints,
// not user-facing preferences.

export const GALLERY_POLICIES = Object.freeze({

  preserveImageProportions: true,

  preserveSelectionBetweenViews: true,

  requireExplicitPublication: true,

  copyVerifiedPublicLinksOnly: true,

  requireConfirmationForBrokenBindings: true,

  requireConfirmationForTrash: true,

  requireConfirmationForRemoteDeletion: true,

  allowAutomaticDeletion: false,

  allowPublicFallbackForPrivateMedia: false,

  inheritSystemTypography: true,

  inheritSystemMotionSettings: true,

  inheritSystemAccessibility: true,

  sidebarDefaultOpen: false,

  sidebarMinimumWidth: 145,

  sidebarMaximumWidth: 290,

  sidebarDefaultWidth: 205

});


// ==================================================
// Errors
// ==================================================

export class GallerySettingsError extends Error {

  constructor(

    message,

    code = "GALLERY_SETTINGS_ERROR",

    details = null

  ) {

    super(message);

    this.name = "GallerySettingsError";

    this.code = code;

    this.details = details;

  }

}

function fail(message, code, details = null) {

  throw new GallerySettingsError(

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

      "Некорректные настройки Gallery.",

      "INVALID_SETTINGS"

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

function validateBoolean(value) {

  if (typeof value !== "boolean") {

    fail(

      "Ожидается логическое значение.",

      "INVALID_BOOLEAN"

    );

  }

  return value;

}

function validateOption(value, options, field) {

  if (!options.includes(value)) {

    fail(

      `Недопустимое значение параметра: ${field}.`,

      "INVALID_OPTION",

      { field, value }

    );

  }

  return value;

}

function validateNumber(

  value,

  minimum,

  maximum,

  {

    integer = false

  } = {}

) {

  if (

    !Number.isFinite(value) ||

    value < minimum ||

    value > maximum ||

    (integer && !Number.isInteger(value))

  ) {

    fail(

      "Значение выходит за допустимые пределы.",

      "INVALID_NUMBER"

    );

  }

  return value;

}

function normalizeTemplate(value) {

  if (

    typeof value !== "string" ||

    !value.trim() ||

    value.length > 10000

  ) {

    fail(

      "Некорректный шаблон копирования.",

      "INVALID_TEMPLATE"

    );

  }

  if (!value.includes("{url}")) {

    fail(

      "Шаблон должен содержать переменную {url}.",

      "URL_PLACEHOLDER_REQUIRED"

    );

  }

  const variables =

    value.matchAll(/\{([^{}]+)\}/g);

  for (const match of variables) {

    if (!["url", "name"].includes(match[1])) {

      fail(

        `Неизвестная переменная: ${match[1]}.`,

        "UNKNOWN_TEMPLATE_VARIABLE"

      );

    }

  }

  return value;

}


// ==================================================
// Table presentation validation
// ==================================================

function validateListColumns(value) {

  if (!Array.isArray(value)) {

    fail(

      "Некорректный список колонок.",

      "INVALID_LIST_COLUMNS"

    );

  }

  const allowed = new Set(

    COLUMN_OPTIONS.map(column => column.id)

  );

  for (const id of value) {

    if (

      typeof id !== "string" ||

      !allowed.has(id)

    ) {

      fail(

        "Неизвестная колонка таблицы.",

        "INVALID_LIST_COLUMN",

        { id }

      );

    }

  }

  return normalizeColumns(value);

}


function validateColumnWidths(value) {

  requireRecord(value);

  const allowed = new Set(

    COLUMN_OPTIONS.map(column => column.id)

  );

  for (const [id, width] of Object.entries(value)) {

    if (!allowed.has(id)) {

      fail(

        "Неизвестная колонка таблицы.",

        "INVALID_LIST_COLUMN",

        { id }

      );

    }

    validateNumber(

      width,

      id === "thumbnail" ? 44 : 65,

      700,

      { integer: true }

    );

  }

  return normalizeColumnWidths(value);

}

// ==================================================
// Field definitions
// ==================================================

const SETTING_VALIDATORS = Object.freeze({

  general: Object.freeze({

    startupPage: value => validateOption(

      value,
      GALLERY_OPTIONS.startupPage,
      "startupPage"

    ),

    rememberFolderView: validateBoolean

  }),

  import: Object.freeze({

    namingMode: value => validateOption(

      value,
      GALLERY_OPTIONS.namingMode,
      "namingMode"

    ),

    duplicatePolicy: value => validateOption(

      value,
      GALLERY_OPTIONS.duplicatePolicy,
      "duplicatePolicy"

    ),

    autoCopyAfterUpload: validateBoolean

  }),

  processing: Object.freeze({

    mode: value => validateOption(

      value,
      GALLERY_OPTIONS.processingMode,
      "processingMode"

    ),

    preserveTransparency: validateBoolean

  }),

  copy: Object.freeze({

    format: value => validateOption(

      value,
      GALLERY_OPTIONS.copyFormat,
      "copyFormat"

    ),

    separator: value => validateOption(

      value,
      GALLERY_OPTIONS.copySeparator,
      "copySeparator"

    ),

    customTemplate: normalizeTemplate,

    sizedWidth: value => validateNumber(

      value,
      1,
      250,
      { integer: true }

    )

  }),


  appearance: Object.freeze({

    view: value => validateOption(

      value,
      GALLERY_OPTIONS.photoView,
      "view"

    ),

    photoColumns: value => validateOption(

      value,
      GALLERY_OPTIONS.photoColumns,
      "photoColumns"

    ),

    showNames: validateBoolean,

    rowSize: value => validateOption(

      value,
      GALLERY_OPTIONS.rowSize,
      "rowSize"

    ),

    checkerboard: validateBoolean,

    sortBy: value => validateOption(

      value,
      GALLERY_OPTIONS.sortBy,
      "sortBy"

    ),

    sortDirection: value => validateOption(

      value,
      GALLERY_OPTIONS.sortDirection,
      "sortDirection"

    ),

    groupBy: value => validateOption(

      value,
      GALLERY_OPTIONS.groupBy,
      "groupBy"

    ),

    listColumns: validateListColumns,

    columnWidths: validateColumnWidths

  }),

  folders: Object.freeze({

    columns: value => validateOption(

      value,
      GALLERY_OPTIONS.folderColumns,
      "columns"

    ),

    lightOpacity: value => validateNumber(

      value,
      0,
      1

    ),

    contourOpacity: value => validateNumber(

      value,
      0,
      1

    )

  }),

  management: Object.freeze({

    archiveView: value => validateOption(

      value,
      GALLERY_OPTIONS.photoView,
      "archiveView"

    ),

    confirmMassArchive: validateBoolean

  })

});


// ==================================================
// Settings normalization
// ==================================================

function normalizeSection(

  sectionId,

  value,

  {

    preserveUnknown = true

  } = {}

) {

  if (!Object.hasOwn(

    SETTING_VALIDATORS,

    sectionId

  )) {

    fail(

      "Неизвестный раздел настроек.",

      "INVALID_SECTION"

    );

  }

  requireRecord(value);

  const validators =
    SETTING_VALIDATORS[sectionId];

  const result = preserveUnknown

    ? clone(value)

    : {};

  for (const [key, fieldValue] of

    Object.entries(value)

  ) {

    if (!Object.hasOwn(validators, key)) {

      if (!preserveUnknown) {

        fail(

          `Неизвестный параметр: ${key}.`,

          "INVALID_SETTING"

        );

      }

      continue;

    }

    result[key] = validators[key](fieldValue);

  }

  return result;

}

export function normalizeGallerySettings(value) {

  const defaults = createDefaultSettings();

  if (value == null) {

    return defaults;

  }

  requireRecord(value);

  if (

    value.schemaVersion !==
      GALLERY_SETTINGS_SCHEMA

  ) {

    fail(

      "Версия настроек Gallery не поддерживается.",

      "UNSUPPORTED_SCHEMA"

    );

  }

  const result = {

    ...clone(value),

    schemaVersion: GALLERY_SETTINGS_SCHEMA

  };

  for (const sectionId of

    Object.keys(SETTING_VALIDATORS)

  ) {

    result[sectionId] = {

      ...defaults[sectionId],

      ...normalizeSection(

        sectionId,

        value[sectionId] ?? {}

      )

    };

  }

  return result;

}


// ==================================================
// Folder view normalization
// ==================================================


const FOLDER_VIEW_VALIDATORS = Object.freeze({

  view: value => validateOption(

    value,
    GALLERY_OPTIONS.photoView,
    "view"

  ),

  columns: value => validateOption(

    value,
    GALLERY_OPTIONS.photoColumns,
    "columns"

  ),

  showNames: validateBoolean,

  rowSize: value => validateOption(

    value,
    GALLERY_OPTIONS.rowSize,
    "rowSize"

  ),

  sortBy: value => validateOption(

    value,
    GALLERY_OPTIONS.sortBy,
    "sortBy"

  ),

  sortDirection: value => validateOption(

    value,
    GALLERY_OPTIONS.sortDirection,
    "sortDirection"

  ),

  groupBy: value => validateOption(

    value,
    GALLERY_OPTIONS.groupBy,
    "groupBy"

  ),

  listColumns: validateListColumns,

  columnWidths: validateColumnWidths

});

function normalizeFolderView(

  value,

  {

    strict = false

  } = {}

) {

  requireRecord(value);

  const result = strict ? {} : clone(value);

  for (const [key, fieldValue] of

    Object.entries(value)

  ) {

    if (!Object.hasOwn(

      FOLDER_VIEW_VALIDATORS,

      key

    )) {

      if (strict) {

        fail(

          `Неизвестная настройка представления: ${key}.`,

          "INVALID_FOLDER_VIEW"

        );

      }

      continue;

    }

    result[key] =

      FOLDER_VIEW_VALIDATORS[key](fieldValue);

  }

  return result;

}


// ==================================================
// Safe navigation restoration
// ==================================================

// Only stable browsing destinations are restored.
//
// Import drafts, viewers and upload operations
// are recovered by their own controllers.

const RESTORABLE_ROUTES = Object.freeze([

  "home",

  "all",

  "favorites",

  "unfiled",

  "folder",

  "archive"

]);

function normalizeLastRoute(value) {

  if (value === null) {

    return null;

  }

  requireRecord(value);

  const route = validateOption(

    value.route,

    RESTORABLE_ROUTES,

    "lastRoute"

  );

  const parameters = {};

  if (route === "folder") {

    parameters.folderId = validateId(

      value.parameters?.folderId

    );

  }

  if (

    route === "archive" &&

    value.parameters?.folderId != null

  ) {

    parameters.folderId = validateId(

      value.parameters.folderId

    );

  }

  return {

    route,

    parameters

  };

}

function normalizeNavigation(value = {}) {

  requireRecord(value);

  const defaults = createDefaultNavigation();

  const result = {

    ...defaults,

    ...clone(value)

  };

  result.sidebarWidth = validateNumber(

    result.sidebarWidth,

    GALLERY_POLICIES.sidebarMinimumWidth,

    GALLERY_POLICIES.sidebarMaximumWidth,

    { integer: true }

  );

  if (!Array.isArray(result.expandedFolderIds)) {

    fail(

      "Некорректный список раскрытых папок.",

      "INVALID_EXPANDED_FOLDERS"

    );

  }

  result.expandedFolderIds = [

    ...new Set(

      result.expandedFolderIds.map(validateId)

    )

  ];

  result.foldersSectionExpanded =

    validateBoolean(

      result.foldersSectionExpanded

    );

  result.lastRoute = normalizeLastRoute(

    result.lastRoute

  );

  return result;

}


// ==================================================
// Persistent document
// ==================================================

function createDefaultDocument() {

  return {

    schemaVersion: GALLERY_SETTINGS_SCHEMA,

    settings: createDefaultSettings(),

    navigation: createDefaultNavigation(),

    folderViews: {}

  };

}

function normalizeDocument(value) {

  if (value == null) {

    return createDefaultDocument();

  }

  requireRecord(value);

  if (

    value.schemaVersion !==
      GALLERY_SETTINGS_SCHEMA

  ) {

    fail(

      "Неподдерживаемая версия документа настроек.",

      "INVALID_DOCUMENT_SCHEMA"

    );

  }

  const result = {

    ...clone(value),

    schemaVersion: GALLERY_SETTINGS_SCHEMA,

    settings:

      normalizeGallerySettings(value.settings),

    navigation:

      normalizeNavigation(value.navigation ?? {}),

    folderViews:

      clone(

        requireRecord(value.folderViews ?? {})

      )

  };

  for (const [folderId, view] of

    Object.entries(result.folderViews)

  ) {

    validateId(folderId);

    result.folderViews[folderId] =

      normalizeFolderView(view);

  }

  return result;

}


// ==================================================
// Copy format descriptions
// ==================================================

export const GALLERY_COPY_FORMATS =
  Object.freeze([

    {

      id: "bbcode",

      label: "BBCode",

      description: "[img]URL[/img]"

    },

    {

      id: "url",

      label: "Прямая ссылка",

      description: "URL"

    },

    {

      id: "bbcode-sized",

      label: "BBCode с размером",

      description: "Изображение заданной ширины"

    },

    {

      id: "bbcode-link",

      label: "Кликабельный BBCode",

      description: "Изображение со ссылкой на оригинал"

    },

    {

      id: "html",

      label: "HTML",

      description: "HTML-разметка изображения"

    },

    {

      id: "markdown",

      label: "Markdown",

      description: "Markdown-разметка изображения"

    },

    {

      id: "custom",

      label: "Свой шаблон",

      description: "Переменные {url} и {name}"

    }

  ].map(item => Object.freeze(item)));

export const GALLERY_COPY_SEPARATORS =
  Object.freeze({

    newline: "\n",

    "blank-line": "\n\n",

    space: " ",

    none: ""

  });


// ==================================================
// Settings service factory
// ==================================================

export function createGallerySettings({

  storageProvider = storage,

  storageKey = GALLERY_SETTINGS_KEY,

  withLock = null

} = {}) {

  const documents = new Map();

  const revisions = new Map();

  const initializationPromises = new Map();

  const queues = new Map();

  const subscribers = new Set();

  let pendingOperations = 0;


  // ------------------------------------------------
  // Persistent access
  // ------------------------------------------------

  async function readDocument(profileId) {

    validateProfile(profileId);

    const record = await storageProvider.readRecord(

      storageKey,

      {

        provider: "local",

        scope: profileId,

        maxSchemaVersion:
          GALLERY_SETTINGS_SCHEMA

      }

    );

    return {

      document:

        normalizeDocument(record?.data),

      revision:

        record?.revision ?? 0

    };

  }

  function applyDocument(profileId, saved) {

    documents.set(

      profileId,

      saved.document

    );

    revisions.set(

      profileId,

      saved.revision

    );

  }

  async function persist(

    profileId,

    document,

    expectedRevision

  ) {

    const normalized = normalizeDocument(document);

    const saved = await storageProvider.write(

      storageKey,

      normalized,

      {

        provider: "local",

        scope: profileId,

        schemaVersion:
          GALLERY_SETTINGS_SCHEMA,

        visibility: "private",

        expectedRevision,

        source: "gallery-settings"

      }

    );

    if (

      !saved ||

      saved.revision !== expectedRevision + 1

    ) {

      fail(

        "Хранилище не подтвердило сохранение настроек.",

        "SAVE_UNVERIFIED"

      );

    }

    applyDocument(profileId, {

      document:

        normalizeDocument(saved.data),

      revision:

        saved.revision

    });

    return getSettings(profileId);

  }


  // ------------------------------------------------
  // Initialization
  // ------------------------------------------------

  async function initialize(

    profileId = getActiveProfileId()

  ) {

    validateProfile(profileId);

    if (documents.has(profileId)) {

      return getSettings(profileId);

    }

    if (!initializationPromises.has(profileId)) {

      const promise = (async () => {

        const saved = await readDocument(profileId);

        applyDocument(profileId, saved);

        return getSettings(profileId);

      })().finally(() => {

        initializationPromises.delete(profileId);

      });

      initializationPromises.set(

        profileId,

        promise

      );

    }

    return initializationPromises.get(profileId);

  }

  function requireDocument(profileId) {

    validateProfile(profileId);

    if (!documents.has(profileId)) {

      fail(

        "Настройки Gallery ещё не загружены.",

        "NOT_INITIALIZED"

      );

    }

    return documents.get(profileId);

  }


  // ------------------------------------------------
  // Subscriptions
  // ------------------------------------------------

  function subscribe(callback) {

    if (typeof callback !== "function") {

      throw new TypeError(

        "Gallery settings subscriber must be a function."

      );

    }

    subscribers.add(callback);

    return () => subscribers.delete(callback);

  }

  function notify(

    profileId,

    reason,

    section = null

  ) {

    const event = Object.freeze({

      profileId,

      reason,

      section,

      revision: revisions.get(profileId) ?? 0

    });

    for (const callback of [...subscribers]) {

      try {

        Promise.resolve(callback(event))

          .catch(error => {

            console.error(

              "Gallery settings subscriber error:",

              error

            );

          });

      } catch (error) {

        console.error(

          "Gallery settings subscriber error:",

          error

        );

      }

    }

  }


  // ------------------------------------------------
  // Write coordination
  // ------------------------------------------------

  async function runExclusive(

    profileId,

    operation

  ) {

    const lockName =

      `dual-gallery-settings:${storageKey}:${profileId}`;

    if (typeof withLock === "function") {

      return withLock(lockName, operation);

    }

    if (

      typeof navigator === "undefined" ||

      typeof navigator.locks?.request !== "function"

    ) {

      fail(

        "Безопасное сохранение настроек недоступно.",

        "LOCK_UNAVAILABLE"

      );

    }

    return navigator.locks.request(

      lockName,

      { mode: "exclusive" },

      operation

    );

  }

  function enqueue(profileId, operation) {

    validateProfile(profileId);

    pendingOperations++;

    const previous = queues.get(profileId)

      ?? Promise.resolve();

    const result = previous.then(async () => {

      await initialize(profileId);

      return operation();

    });

    const tail = result.catch(() => {});

    queues.set(profileId, tail);

    return result.finally(() => {

      pendingOperations--;

      if (queues.get(profileId) === tail) {

        queues.delete(profileId);

      }

    });

  }

  function mutate(

    profileId,

    operation,

    {

      reason = "settings-updated",

      section = null,

      expectedRevision = null

    } = {}

  ) {

    return enqueue(profileId, () =>

      runExclusive(profileId, async () => {

        const saved = await readDocument(profileId);

        if (

          expectedRevision !== null &&

          expectedRevision !== saved.revision

        ) {

          fail(

            "Настройки изменились. Обновите данные и повторите действие.",

            "REVISION_CONFLICT"

          );

        }

        const document = saved.document;

        const value = await operation(document);

        await persist(

          profileId,

          document,

          saved.revision

        );

        notify(

          profileId,

          reason,

          section

        );

        return clone(value);

      })

    );

  }


  // =================================================
  // Read settings
  // ==================================================

  function getSettings(

    profileId = getActiveProfileId()

  ) {

    return clone(

      requireDocument(profileId).settings

    );

  }

  function getSection(

    sectionId,

    profileId = getActiveProfileId()

  ) {

    if (!Object.hasOwn(

      SETTING_VALIDATORS,

      sectionId

    )) {

      fail(

        "Неизвестный раздел настроек.",

        "INVALID_SECTION"

      );

    }

    return clone(

      requireDocument(profileId)

        .settings[sectionId]

    );

  }

  function getDefaults() {

    return createDefaultSettings();

  }

  function getRevision(

    profileId = getActiveProfileId()

  ) {

    validateProfile(profileId);

    return revisions.get(profileId) ?? 0;

  }


  // =================================================
  // Update settings
  // ==================================================

  function updateSection(

    sectionId,

    changes,

    {

      profileId = getActiveProfileId(),

      expectedRevision = null

    } = {}

  ) {

    const patch = normalizeSection(

      sectionId,

      changes,

      { preserveUnknown: false }

    );

    return mutate(

      profileId,

      document => {

        document.settings[sectionId] = {

          ...document.settings[sectionId],

          ...patch

        };

        return document.settings[sectionId];

      },

      {

        reason: "section-updated",

        section: sectionId,

        expectedRevision

      }

    );

  }

  function setSetting(

    sectionId,

    key,

    value,

    options = {}

  ) {

    return updateSection(

      sectionId,

      { [key]: value },

      options

    );

  }


  // =================================================
  // Reset settings
  // ==================================================

  function resetSection(

    sectionId,

    {

      profileId = getActiveProfileId(),

      confirmed = false

    } = {}

  ) {

    if (confirmed !== true) {

      fail(

        "Необходимо подтвердить восстановление настроек.",

        "CONFIRMATION_REQUIRED"

      );

    }

    if (!Object.hasOwn(

      SETTING_VALIDATORS,

      sectionId

    )) {

      fail(

        "Неизвестный раздел настроек.",

        "INVALID_SECTION"

      );

    }

    return mutate(

      profileId,

      document => {

        document.settings[sectionId] = {

          ...document.settings[sectionId],

          ...createDefaultSettings()[sectionId]

        };

        return document.settings[sectionId];

      },

      {

        reason: "section-reset",

        section: sectionId

      }

    );

  }

  function resetAll({

    profileId = getActiveProfileId(),

    confirmed = false

  } = {}) {

    if (confirmed !== true) {

      fail(

        "Необходимо подтвердить восстановление настроек.",

        "CONFIRMATION_REQUIRED"

      );

    }

    return mutate(

      profileId,

      document => {

        const defaults = createDefaultSettings();

        for (const sectionId of

          Object.keys(SETTING_VALIDATORS)

        ) {

          document.settings[sectionId] = {

            ...document.settings[sectionId],

            ...defaults[sectionId]

          };

        }

        return document.settings;

      },

      { reason: "settings-reset" }

    );

  }


  // =================================================
  // Navigation preferences
  // ==================================================

  function getNavigation(

    profileId = getActiveProfileId()

  ) {

    return clone(

      requireDocument(profileId).navigation

    );

  }

  function updateNavigation(

    changes,

    profileId = getActiveProfileId()

  ) {

    requireRecord(changes);

    const allowed = [

      "sidebarWidth",

      "expandedFolderIds",

      "foldersSectionExpanded",

      "lastRoute"

    ];

    for (const key of Object.keys(changes)) {

      if (!allowed.includes(key)) {

        fail(

          `Неизвестный параметр навигации: ${key}.`,

          "INVALID_NAVIGATION_FIELD"

        );

      }

    }

    const patch = clone(changes);

    return mutate(

      profileId,

      document => {

        document.navigation =

          normalizeNavigation({

            ...document.navigation,

            ...patch

          });

        return document.navigation;

      },

      {

        reason: "navigation-updated",

        section: "navigation"

      }

    );

  }

  function setSidebarWidth(

    width,

    profileId = getActiveProfileId()

  ) {

    if (!Number.isFinite(width)) {

      fail(

        "Некорректная ширина панели.",

        "INVALID_SIDEBAR_WIDTH"

      );

    }

    const normalized = Math.max(

      GALLERY_POLICIES.sidebarMinimumWidth,

      Math.min(

        GALLERY_POLICIES.sidebarMaximumWidth,

        Math.round(width)

      )

    );

    return updateNavigation(

      { sidebarWidth: normalized },

      profileId

    );

  }

  function resetSidebarWidth(

    profileId = getActiveProfileId()

  ) {

    return setSidebarWidth(

      GALLERY_POLICIES.sidebarDefaultWidth,

      profileId

    );

  }

  function setFolderExpanded(

    folderId,

    expanded,

    profileId = getActiveProfileId()

  ) {

    validateId(folderId);

    validateBoolean(expanded);

    return mutate(

      profileId,

      document => {

        const ids = new Set(

          document.navigation.expandedFolderIds

        );

        if (expanded) {

          ids.add(folderId);

        } else {

          ids.delete(folderId);

        }

        document.navigation.expandedFolderIds = [

          ...ids

        ];

        return document.navigation;

      },

      {

        reason: "folder-expansion-updated",

        section: "navigation"

      }

    );

  }

  function setFoldersSectionExpanded(

    expanded,

    profileId = getActiveProfileId()

  ) {

    validateBoolean(expanded);

    return updateNavigation(

      { foldersSectionExpanded: expanded },

      profileId

    );

  }

  function rememberRoute(

    route,

    parameters = {},

    profileId = getActiveProfileId()

  ) {

    if (!RESTORABLE_ROUTES.includes(route)) {

      return Promise.resolve(null);

    }

    const value = normalizeLastRoute({

      route,

      parameters

    });

    return updateNavigation(

      { lastRoute: value },

      profileId

    );

  }

  function getStartupRoute(

    profileId = getActiveProfileId()

  ) {

    const document = requireDocument(profileId);

    if (

      document.settings.general.startupPage === "last" &&

      document.navigation.lastRoute

    ) {

      return clone(

        document.navigation.lastRoute

      );

    }

    return {

      route: "home",

      parameters: {}

    };

  }


  // =================================================
  // Per-folder presentation preferences
  // ==================================================

  function getFolderView(

    folderId,

    profileId = getActiveProfileId()

  ) {

    validateId(folderId);

    const document = requireDocument(profileId);

    const appearance = document.settings.appearance;

    const defaults = {

      ...createDefaultFolderView(),

      view: appearance.view,

      columns: appearance.photoColumns,

      showNames: appearance.showNames,

      rowSize: appearance.rowSize,

      sortBy: appearance.sortBy,

      sortDirection: appearance.sortDirection,

      groupBy: appearance.groupBy,

      listColumns: clone(
        appearance.listColumns
      ),

      columnWidths: clone(
        appearance.columnWidths
      )

    };

    if (!document.settings.general.rememberFolderView) {

      return defaults;

    }

    return {

      ...defaults,

      ...clone(

        Object.hasOwn(

          document.folderViews,

          folderId

        )

          ? document.folderViews[folderId]

          : {}

      )

    };

  }

  function setFolderView(

    folderId,

    changes,

    profileId = getActiveProfileId()

  ) {

    validateId(folderId);

    const patch = normalizeFolderView(

      changes,

      { strict: true }

    );

    return mutate(

      profileId,

      document => {

        if (!document.settings.general.rememberFolderView) {

          return null;

        }

        const previous = Object.hasOwn(

          document.folderViews,

          folderId

        )

          ? document.folderViews[folderId]

          : {};

        document.folderViews[folderId] = {

          ...previous,

          ...patch

        };

        return document.folderViews[folderId];

      },

      {

        reason: "folder-view-updated",

        section: "folderViews"

      }

    );

  }

  function resetFolderView(

    folderId,

    profileId = getActiveProfileId()

  ) {

    validateId(folderId);

    return mutate(

      profileId,

      document => {

        delete document.folderViews[folderId];

        return true;

      },

      {

        reason: "folder-view-reset",

        section: "folderViews"

      }

    );

  }


  // =================================================
  // Effective import settings
  // ==================================================

  // Precedence:
  //
  // System constraints
  //   > explicit import options
  //   > folder preferences
  //   > profile defaults
  //
  // Safety policies cannot be overridden.

  function resolveImportSettings({

    profileId = getActiveProfileId(),

    folderSettings = {},

    overrides = {},

    visibility = "public"

  } = {}) {

    const settings = getSettings(profileId);

    requireRecord(folderSettings);

    requireRecord(overrides);

    validateOption(

      visibility,

      ["public", "private"],

      "visibility"

    );

    const folderImport = requireRecord(

      folderSettings.import ?? {}

    );

    const folderProcessing = requireRecord(

      folderSettings.processing ?? {}

    );

    const importOptions = {

      ...settings.import,

      ...normalizeSection(

        "import",

        folderImport,

        { preserveUnknown: false }

      ),

      ...normalizeSection(

        "import",

        overrides.import ?? {},

        { preserveUnknown: false }

      )

    };

    const processingOptions = {

      ...settings.processing,

      ...normalizeSection(

        "processing",

        folderProcessing,

        { preserveUnknown: false }

      ),

      ...normalizeSection(

        "processing",

        overrides.processing ?? {},

        { preserveUnknown: false }

      )

    };

    return {

      profileId,

      visibility,

      ...importOptions,

      ...processingOptions,

      autoCopyAfterUpload:

        visibility === "public" &&

        importOptions.autoCopyAfterUpload,

      preserveProportions: true,

      requireTransparencyApproval: true,

      allowOpaque: false,

      publicationConfirmed: false,

      requireVerifiedPublicLink: true,

      allowPublicFallback: false

    };

  }


  // =================================================
  // Effective copy settings
  // ==================================================

  function resolveCopySettings({

    profileId = getActiveProfileId(),

    overrides = {}

  } = {}) {

    const defaults = getSection(

      "copy",

      profileId

    );

    const patch = normalizeSection(

      "copy",

      overrides,

      { preserveUnknown: false }

    );

    const result = {

      ...defaults,

      ...patch

    };

    return {

      ...result,

      separatorText:

        GALLERY_COPY_SEPARATORS[result.separator],

      verifiedPublicLinksOnly: true

    };

  }


  // =================================================
  // Reload
  // ==================================================

  function reload(

    profileId = getActiveProfileId()

  ) {

    return enqueue(profileId, async () => {

      const saved = await readDocument(profileId);

      applyDocument(profileId, saved);

      notify(

        profileId,

        "settings-reloaded"

      );

      return getSettings(profileId);

    });

  }


  // =================================================
  // Diagnostics
  // ==================================================

  function getState(

    profileId = getActiveProfileId()

  ) {

    validateProfile(profileId);

    return {

      version: GALLERY_SETTINGS_VERSION,

      schemaVersion: GALLERY_SETTINGS_SCHEMA,

      profileId,

      initialized:

        documents.has(profileId),

      revision:

        revisions.get(profileId) ?? 0,

      pendingOperations,

      storageKey

    };

  }

  function getDiagnostics(

    profileId = getActiveProfileId()

  ) {

    const state = getState(profileId);

    if (!state.initialized) {

      return state;

    }

    const document = requireDocument(profileId);

    return {

      ...state,

      subscriberCount:

        subscribers.size,

      settingsSectionCount:

        Object.keys(SETTING_VALIDATORS).length,

      navigation: {

        sidebarWidth:

          document.navigation.sidebarWidth,

        expandedFolderCount:

          document.navigation.expandedFolderIds.length,

        foldersSectionExpanded:

          document.navigation.foldersSectionExpanded,

        lastRoute:

          document.navigation.lastRoute?.route ?? null

      },

      folderViewCount:

        Object.keys(document.folderViews).length,

      policies: {

        independentProfileSettings: true,

        privateLocalStorage: true,

        revisionChecks: true,

        crossTabWriteLock: true,

        preserveUnknownFields: true,

        preserveSelection: true,

        preserveProportions: true,

        directRemoteWrites: false,

        browserTestsCompleted: false

      }

    };

  }


  // =================================================
  // Public interface
  // ==================================================

  return Object.freeze({

    version: GALLERY_SETTINGS_VERSION,

    initialize,

    reload,

    subscribe,

    getState,

    getDiagnostics,

    getDefaults,

    getSettings,

    getSection,

    getRevision,

    updateSection,

    setSetting,

    resetSection,

    resetAll,

    getNavigation,

    updateNavigation,

    setSidebarWidth,

    resetSidebarWidth,

    setFolderExpanded,

    setFoldersSectionExpanded,

    rememberRoute,

    getStartupRoute,

    getFolderView,

    setFolderView,

    resetFolderView,

    resolveImportSettings,

    resolveCopySettings

  });

}


// ==================================================
// Production service
// ==================================================

export const gallerySettings =
  createGallerySettings();

export default gallerySettings;
