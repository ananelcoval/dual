
// ==================================================
// DUAL. — Foundation Lab Data
// Foundation 01.11
// Version: 1.0.0
// ==================================================

import storage from "../../core/storage.js";
import dataLifecycle from "../../core/data-lifecycle.js";
import registry from "../../core/registry.js";

import {
  getActiveProfileId,
  isValidProfile
} from "../../core/profiles.js";

export const LAB_APP_ID = "foundation-lab";
export const LAB_VERSION = "1.0.0";

const PREFIX = "diagnostics/foundation-lab/objects";
const SETTINGS_KEY = "diagnostics/foundation-lab/settings";
const SCHEMA_VERSION = 1;

const STATES = dataLifecycle.states;

let unregisterAdapter = null;

// ==================================================
// 01. VALIDATION
// ==================================================

function fail(message, code) {
  const error = new Error(message);
  error.code = code;
  throw error;
}

function requireProfile(profileId) {
  if (!isValidProfile(profileId)) {
    fail(
      "Тестовый профиль недоступен.",
      "INVALID_PROFILE"
    );
  }

  return profileId;
}

function requireId(id) {
  if (
    typeof id !== "string" ||
    !/^lab-[a-f0-9-]{36}$/.test(id)
  ) {
    fail(
      "Недопустимый тестовый идентификатор.",
      "INVALID_LAB_ID"
    );
  }

  return id;
}

function requireTitle(value) {
  const title = String(value ?? "").trim();

  if (!title || title.length > 160) {
    fail(
      "Название должно содержать от 1 до 160 символов.",
      "INVALID_TITLE"
    );
  }

  return title;
}

function requireRevision(revision) {
  if (
    !Number.isSafeInteger(revision) ||
    revision < 1
  ) {
    fail(
      "Требуется актуальная ревизия.",
      "INVALID_REVISION"
    );
  }

  return revision;
}

function now() {
  return new Date().toISOString();
}

// ==================================================
// 02. STORAGE REFERENCES
// ==================================================

function objectKey(id) {
  return `${PREFIX}/${requireId(id)}`;
}

export function createLabReference(
  id,
  profileId = getActiveProfileId()
) {
  return dataLifecycle.createReference({
    appId: LAB_APP_ID,
    scope: requireProfile(profileId),
    type: "test-object",
    id: requireId(id)
  });
}

function validateReference(reference) {
  const ref =
    dataLifecycle.createReference(reference);

  if (
    ref.appId !== LAB_APP_ID ||
    ref.type !== "test-object"
  ) {
    fail(
      "Объект не принадлежит Foundation Lab.",
      "INVALID_LAB_REFERENCE"
    );
  }

  requireProfile(ref.scope);
  requireId(ref.id);

  return ref;
}

// ==================================================
// 03. PERSISTENT OBJECTS
// ==================================================

function normalizeRecord(record, ref) {
  if (!record) return null;

  const data = record.data;

  if (
    record.schemaVersion !== SCHEMA_VERSION ||
    !data ||
    data.id !== ref.id ||
    data.appId !== LAB_APP_ID ||
    data.profileId !== ref.scope ||
    data.diagnostic !== true ||
    !Object.values(STATES).includes(data.state) ||
    !Array.isArray(data.references)
  ) {
    fail(
      "Нарушена целостность тестовой записи.",
      "INVALID_LAB_RECORD"
    );
  }

  requireRevision(record.revision);
  requireTitle(data.title);

  return {
    ...structuredClone(data),

    ref,

    revision: record.revision,

    createdAt: record.createdAt,

    updatedAt: record.updatedAt
  };
}

async function readObject(reference) {
  const ref = validateReference(reference);

  const record = await storage.readRecord(
    objectKey(ref.id),
    {
      provider: "local",
      scope: ref.scope,
      maxSchemaVersion: SCHEMA_VERSION
    }
  );

  return normalizeRecord(record, ref);
}

async function requireObject(ref, revision) {
  const current = await readObject(ref);

  if (!current) {
    fail(
      "Тестовый объект не найден.",
      "OBJECT_NOT_FOUND"
    );
  }

  if (
    revision !== undefined &&
    current.revision !== revision
  ) {
    fail(
      "Объект был изменён.",
      "REVISION_CONFLICT"
    );
  }

  return current;
}

function toPersistentData(object) {
  const {
    ref,
    revision,
    createdAt,
    updatedAt,
    ...data
  } = object;

  return data;
}

async function saveObject(
  object,
  expectedRevision,
  operationId
) {
  const ref = validateReference(object.ref);

  const saved = await storage.write(
    objectKey(ref.id),
    toPersistentData(object),
    {
      provider: "local",

      scope: ref.scope,

      schemaVersion: SCHEMA_VERSION,

      expectedRevision,

      visibility: "private",

      source: LAB_APP_ID,

      operationId
    }
  );

  return normalizeRecord(saved, ref);
}

// ==================================================
// 04. LIST OBJECTS
// ==================================================

async function listObjects({
  scope,
  state = null
}) {
  requireProfile(scope);

  const keys = await storage.list({
    provider: "local",
    scope,
    prefix: PREFIX
  });

  const items = [];

  for (const key of keys) {

    if (!key.startsWith(`${PREFIX}/`)) {
      continue;
    }

    const id = key.slice(PREFIX.length + 1);

    const ref = createLabReference(
      id,
      scope
    );

    const item = await readObject(ref);

    if (
      item &&
      (state === null || item.state === state)
    ) {
      items.push(item);
    }
  }

  return items.sort((a, b) =>
    a.title.localeCompare(b.title, "ru") ||
    a.id.localeCompare(b.id)
  );
}

export async function getLabObjects({
  profileId = getActiveProfileId(),
  state = null
} = {}) {
  return listObjects({
    scope: profileId,
    state
  });
}

export async function getLabObject(
  id,
  profileId = getActiveProfileId()
) {
  return readObject(
    createLabReference(id, profileId)
  );
}

// ==================================================
// 05. CREATE
// ==================================================

export async function createLabObject({
  profileId = getActiveProfileId(),
  title = "Тестовый объект",
  description = ""
} = {}) {

  requireProfile(profileId);

  const normalizedTitle =
    requireTitle(title);

  return dataLifecycle.withMutation(async () => {

    const id = `lab-${crypto.randomUUID()}`;

    const ref = createLabReference(
      id,
      profileId
    );

    const object = {
      ref,

      id,

      appId: LAB_APP_ID,

      profileId,

      diagnostic: true,

      title: normalizedTitle,

      description:
        String(description).slice(0, 2000),

      state: STATES.ACTIVE,

      previousState: null,

      archivedAt: null,

      trashedAt: null,

      lastOperationId: null,

      references: [],

      testPayload: {
        marker: "foundation-lab",
        preserveUnknownFields: true
      }
    };

    return saveObject(
      object,
      0,
      dataLifecycle.createOperationId()
    );
  });
}

// ==================================================
// 06. EDIT
// ==================================================

export async function updateLabObject(
  reference,
  changes,
  { expectedRevision } = {}
) {
  const ref = validateReference(reference);

  requireRevision(expectedRevision);

  return dataLifecycle.withMutation(async () => {

    const current = await requireObject(
      ref,
      expectedRevision
    );

    if (current.state !== STATES.ACTIVE) {
      fail(
        "Редактировать можно только активные объекты.",
        "INVALID_STATE"
      );
    }

    const next = {
      ...current,

      title:
        changes.title === undefined
          ? current.title
          : requireTitle(changes.title),

      description:
        changes.description === undefined
          ? current.description
          : String(changes.description)
              .slice(0, 2000)
    };

    return saveObject(
      next,
      expectedRevision,
      dataLifecycle.createOperationId()
    );
  });
}

// ==================================================
// 07. OBJECT RELATIONSHIPS
// ==================================================

export async function addLabReference(
  ownerReference,
  targetReference,
  { expectedRevision } = {}
) {
  const owner =
    validateReference(ownerReference);

  const target =
    validateReference(targetReference);

  requireRevision(expectedRevision);

  const targetKey =
    dataLifecycle.getReferenceKey(target);

  if (
    dataLifecycle.getReferenceKey(owner) ===
    targetKey
  ) {
    fail(
      "Объект не может ссылаться на себя.",
      "SELF_REFERENCE"
    );
  }

  if (owner.scope !== target.scope) {
    fail(
      "Связь между приватными профилями запрещена.",
      "PROFILE_MISMATCH"
    );
  }

  return dataLifecycle.withMutation(async () => {

    const current = await requireObject(
      owner,
      expectedRevision
    );

    const destination =
      await requireObject(target);

    if (
      current.state !== STATES.ACTIVE ||
      destination.state !== STATES.ACTIVE
    ) {
      fail(
        "Связи создаются между активными объектами.",
        "INVALID_STATE"
      );
    }

    if (current.references.some(item =>
      dataLifecycle.getReferenceKey(item) ===
      targetKey
    )) {
      return current;
    }

    return saveObject(
      {
        ...current,

        references: [
          ...current.references,
          target
        ]
      },

      expectedRevision,

      dataLifecycle.createOperationId()
    );
  });
}

export async function clearLabReferences(
  reference,
  { expectedRevision } = {}
) {
  const ref = validateReference(reference);

  requireRevision(expectedRevision);

  return dataLifecycle.withMutation(async () => {

    const current = await requireObject(
      ref,
      expectedRevision
    );

    if (current.state !== STATES.ACTIVE) {
      fail(
        "Сначала восстанови объект в активные.",
        "INVALID_STATE"
      );
    }

    return saveObject(
      {
        ...current,
        references: []
      },

      expectedRevision,

      dataLifecycle.createOperationId()
    );
  });
}

// ==================================================
// 08. LIFECYCLE ADAPTER
// ==================================================

function makeAdapter() {

  return {

    scopes: ["ananel", "milena"],

    async get(ref) {
      return readObject(ref);
    },

    async list({ scope, state }) {
      return listObjects({ scope, state });
    },

    async transition({
      ref,
      from,
      to,
      expectedRevision,
      operationId
    }) {

      const current = await requireObject(
        ref,
        expectedRevision
      );

      if (current.state !== from) {
        fail(
          "Состояние объекта изменилось.",
          "INVALID_TRANSITION"
        );
      }

      const next = {
        ...current,

        state: to,

        previousState: from,

        lastOperationId: operationId,

        archivedAt:
          to === STATES.ARCHIVED
            ? now()
            : current.archivedAt,

        trashedAt:
          to === STATES.TRASHED
            ? now()
            : null
      };

      // Lifecycle already owns the mutation lock.
      // Do not acquire it again here.

      return saveObject(
        next,
        expectedRevision,
        operationId
      );
    },

    async purge({
      ref,
      expectedRevision,
      operationId,
      confirmed
    }) {

      const current = await requireObject(
        ref,
        expectedRevision
      );

      if (
        confirmed !== true ||
        current.state !== STATES.TRASHED
      ) {
        fail(
          "Окончательное удаление запрещено.",
          "INVALID_PURGE"
        );
      }

      return storage.remove(
        objectKey(ref.id),
        {
          provider: "local",

          scope: ref.scope,

          expectedRevision,

          confirmed: true,

          source: LAB_APP_ID,

          operationId
        }
      );
    },

    async findReferences(target) {

      const targetKey =
        dataLifecycle.getReferenceKey(target);

      const references = [];

      for (const scope of [
        "ananel",
        "milena"
      ]) {

        // Include archived and trashed owners.
        // Their relationships remain relevant.

        const items = await listObjects({
          scope,
          state: null
        });

        for (const item of items) {

          if (item.references.some(ref =>
            dataLifecycle.getReferenceKey(ref) ===
            targetKey
          )) {

            references.push({
              ref: item.ref,
              relation: "lab-reference"
            });
          }
        }
      }

      return {
        complete: true,
        references
      };
    }
  };
}

// ==================================================
// 09. ADAPTER REGISTRATION
// ==================================================

export function initializeLabData() {

  if (unregisterAdapter) {
    return false;
  }

  const app = registry.getApp(LAB_APP_ID);

  if (
    !app ||
    app.data?.lifecycle !== true
  ) {
    fail(
      "Foundation Lab не зарегистрирован.",
      "LAB_NOT_REGISTERED"
    );
  }

  unregisterAdapter =
    dataLifecycle.registerAdapter(
      LAB_APP_ID,
      makeAdapter()
    );

  return true;
}

export function destroyLabData() {

  if (!unregisterAdapter) {
    return false;
  }

  unregisterAdapter();

  unregisterAdapter = null;

  return true;
}

// ==================================================
// 10. INDEPENDENT APPLICATION SETTINGS
// ==================================================

const DEFAULT_SETTINGS = Object.freeze({
  showArchived: true,
  displayMode: "list",
  label: "Foundation Lab"
});

function normalizeSettings(value) {

  const result = {
    ...DEFAULT_SETTINGS,
    ...(value || {})
  };

  if (
    typeof result.showArchived !== "boolean" ||
    !["list", "compact"].includes(
      result.displayMode
    ) ||
    typeof result.label !== "string" ||
    result.label.length > 80
  ) {
    fail(
      "Некорректные настройки Foundation Lab.",
      "INVALID_LAB_SETTINGS"
    );
  }

  return result;
}

export async function getLabSettings(
  profileId = getActiveProfileId()
) {

  requireProfile(profileId);

  const value = await storage.read(
    SETTINGS_KEY,
    {
      provider: "local",

      scope: profileId,

      fallback: null,

      maxSchemaVersion: SCHEMA_VERSION
    }
  );

  return normalizeSettings(value);
}

export async function setLabSetting(
  name,
  value,
  profileId = getActiveProfileId()
) {

  requireProfile(profileId);

  if (!Object.hasOwn(DEFAULT_SETTINGS, name)) {
    fail(
      "Неизвестная тестовая настройка.",
      "INVALID_SETTING"
    );
  }

  return dataLifecycle.withMutation(async () => {

    const previous =
      await storage.readRecord(
        SETTINGS_KEY,
        {
          provider: "local",

          scope: profileId,

          maxSchemaVersion: SCHEMA_VERSION
        }
      );

    const next = normalizeSettings({
      ...normalizeSettings(previous?.data),

      [name]: value
    });

    const saved = await storage.write(
      SETTINGS_KEY,
      next,
      {
        provider: "local",

        scope: profileId,

        schemaVersion: SCHEMA_VERSION,

        expectedRevision:
          previous?.revision ?? 0,

        visibility: "private",

        source: LAB_APP_ID,

        operationId:
          dataLifecycle.createOperationId()
      }
    );

    return saved.data[name];
  });
}

// ==================================================
// 11. DIAGNOSTICS
// ==================================================

export async function getLabDiagnostics({
  profileId = getActiveProfileId()
} = {}) {

  const objects = await getLabObjects({
    profileId
  });

  return {

    version: LAB_VERSION,

    appId: LAB_APP_ID,

    profileId,

    adapterRegistered:
      unregisterAdapter !== null,

    storage: {
      provider: "local",

      prefix: PREFIX,

      settingsKey: SETTINGS_KEY,

      schemaVersion: SCHEMA_VERSION
    },

    total: objects.length,

    active: objects.filter(item =>
      item.state === STATES.ACTIVE
    ).length,

    archived: objects.filter(item =>
      item.state === STATES.ARCHIVED
    ).length,

    trashed: objects.filter(item =>
      item.state === STATES.TRASHED
    ).length,

    pendingOperations:
      dataLifecycle.getDiagnostics()
        .pendingOperations,

    crossTabLockAvailable:
      dataLifecycle.isLockAvailable()
  };
}

// ==================================================
// 12. PUBLIC API
// ==================================================

export const labData = Object.freeze({

  appId: LAB_APP_ID,

  version: LAB_VERSION,

  initialize: initializeLabData,

  destroy: destroyLabData,

  createReference: createLabReference,

  create: createLabObject,

  update: updateLabObject,

  get: getLabObject,

  list: getLabObjects,

  addReference: addLabReference,

  clearReferences: clearLabReferences,

  getSettings: getLabSettings,

  setSetting: setLabSetting,

  getDiagnostics: getLabDiagnostics
});

export default labData;

 
// ==================================================
// 13. FOUNDATION ACCEPTANCE CLEANUP
// ==================================================

export async function cleanupLabData({
  confirmed = false
} = {}) {

  if (confirmed !== true) {
    fail(
      "Очистка требует подтверждения.",
      "CONFIRMATION_REQUIRED"
    );
  }

  return dataLifecycle.withMutation(async () => {

    const records = [];
    const settings = [];

    for (const scope of ["ananel", "milena"]) {

      const objects = await listObjects({
        scope,
        state: null
      });

      for (const object of objects) {

        if (
          object.diagnostic !== true ||
          object.appId !== LAB_APP_ID ||
          object.profileId !== scope ||
          object.testPayload?.marker !== LAB_APP_ID
        ) {
          fail(
            "Обнаружена неподтверждённая запись.",
            "UNSAFE_CLEANUP"
          );
        }

        records.push({
          key: objectKey(object.id),
          scope,
          revision: object.revision
        });
      }

      const record = await storage.readRecord(
        SETTINGS_KEY,
        {
          provider: "local",
          scope,
          maxSchemaVersion: SCHEMA_VERSION
        }
      );

      if (record) {
        normalizeSettings(record.data);

        settings.push({
          key: SETTINGS_KEY,
          scope,
          revision: record.revision
        });
      }
    }

    const operationId =
      dataLifecycle.createOperationId();

    for (const record of [...records, ...settings]) {

      await storage.remove(record.key, {
        provider: "local",
        scope: record.scope,
        expectedRevision: record.revision,
        confirmed: true,
        source: "foundation-lab-cleanup",
        operationId
      });
    }

    for (const scope of ["ananel", "milena"]) {

      const remaining = await listObjects({
        scope,
        state: null
      });

      const remainingSettings =
        await storage.readRecord(SETTINGS_KEY, {
          provider: "local",
          scope,
          maxSchemaVersion: SCHEMA_VERSION
        });

      if (remaining.length || remainingSettings) {
        fail(
          "Очистка не подтверждена.",
          "CLEANUP_UNVERIFIED"
        );
      }
    }

    return {
      success: true,
      removedObjects: records.length,
      removedSettings: settings.length,
      remainingObjects: 0,
      remainingSettings: 0
    };
  });
}
