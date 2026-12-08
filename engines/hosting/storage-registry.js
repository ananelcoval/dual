
/* ==================================================
   DUAL
   Hosting Engine — Storage Registry
   Version 1.0.0
================================================== */

import {
  readRecord,
  write
} from "../../core/storage.js";

import {
  connectGitHubStorage,
  disconnectGitHubStorage,
  getGitHubStorages,
  verifyGitHubStorage
} from "./github-provider.js";

/* ==================================================
   Configuration
================================================== */

const STORAGE_KEY = "hosting/storage-registry";
const SCHEMA_VERSION = 1;

const DEFAULT_STORAGES = [
  {
    id: "media-01",
    name: "DUAL Media 01",
    provider: "github",
    owner: "ananelcoval",
    repository: "dual-media-01",
    branch: "main",
    purpose: "media",
    visibility: "public",
    writable: true,
    enabled: true,
    acceptUploads: true,
    priority: 10
  },
  {
    id: "data-01",
    name: "DUAL Data",
    provider: "github",
    owner: "ananelcoval",
    repository: "dual-data",
    branch: "main",
    purpose: "data",
    visibility: "private",
    writable: true,
    enabled: true,
    acceptUploads: true,
    priority: 10
  }
];

function clone(value) {

  return JSON.parse(JSON.stringify(value));

}

/* ==================================================
   Validation
================================================== */

function normalizeStorage(input) {

  const storage = {
    id: String(input?.id || "").trim(),
    name: String(input?.name || "").trim(),
    provider: String(input?.provider || "github"),
    owner: String(input?.owner || "").trim(),
    repository: String(input?.repository || "").trim(),
    branch: String(input?.branch || "main").trim(),
    purpose: input?.purpose,
    visibility: input?.visibility,
    writable: input?.writable === true,
    enabled: input?.enabled !== false,
    acceptUploads: input?.acceptUploads !== false,
    priority: Number(input?.priority ?? 100)
  };

  if (!/^[a-z][a-z0-9-]{0,63}$/.test(storage.id)) {

    throw new Error("Некорректный ID хранилища.");

  }

  if (!storage.name || storage.name.length > 120) {

    throw new Error("Некорректное название хранилища.");

  }

  if (storage.provider !== "github") {

    throw new Error("Провайдер пока не поддерживается.");

  }

  if (!/^[a-zA-Z0-9-]+$/.test(storage.owner)) {

    throw new Error("Некорректный владелец репозитория.");

  }

  if (!/^[a-zA-Z0-9_.-]+$/.test(storage.repository)) {

    throw new Error("Некорректное имя репозитория.");

  }

  if (!storage.branch || /[\r\n]/.test(storage.branch)) {

    throw new Error("Некорректная ветка.");

  }

  if (!["media", "data"].includes(storage.purpose)) {

    throw new Error("Некорректное назначение.");

  }

  if (!["public", "private"].includes(storage.visibility)) {

    throw new Error("Некорректная видимость.");

  }

  if (
    storage.purpose === "data" &&
    storage.visibility !== "private"
  ) {

    throw new Error(
      "Хранилище пользовательских данных должно быть приватным."
    );

  }

  if (
    !Number.isInteger(storage.priority) ||
    storage.priority < 0 ||
    storage.priority > 10000
  ) {

    throw new Error("Некорректный приоритет.");

  }

  if (!storage.enabled || !storage.writable) {

    storage.acceptUploads = false;

  }

  return storage;

}

function normalizeRegistry(data) {

  if (
    data?.version !== SCHEMA_VERSION ||
    !Array.isArray(data.storages)
  ) {

    throw new Error("Некорректная структура реестра.");

  }

  const storages = data.storages.map(normalizeStorage);

  const ids = new Set();
  const destinations = new Set();

  for (const storage of storages) {

    if (ids.has(storage.id)) {

      throw new Error("Повторяющийся ID хранилища.");

    }

    ids.add(storage.id);

    const destination = [
      storage.owner.toLowerCase(),
      storage.repository.toLowerCase(),
      storage.branch
    ].join("/");

    if (destinations.has(destination)) {

      throw new Error("Репозиторий уже зарегистрирован.");

    }

    destinations.add(destination);

  }

  return {
    version: SCHEMA_VERSION,
    storages
  };

}

/* ==================================================
   Local persistence
================================================== */

async function loadState() {

  const record = await readRecord(
    STORAGE_KEY,
    {
      scope: "system",
      provider: "local"
    }
  );

  if (record === null) {

    return {
      revision: 0,
      data: {
        version: SCHEMA_VERSION,
        storages: clone(DEFAULT_STORAGES)
      }
    };

  }

  if (!record || typeof record !== "object") {

    throw new Error("Не удалось прочитать реестр.");

  }

  return {
    revision: record.revision,
    data: normalizeRegistry(record.data)
  };

}

async function saveState(data, expectedRevision) {

  const normalized = normalizeRegistry(data);

  await write(
    STORAGE_KEY,
    normalized,
    {
      scope: "system",
      provider: "local",
      schemaVersion: SCHEMA_VERSION,
      expectedRevision,
      visibility: "private",
      source: "hosting"
    }
  );

  return clone(normalized);

}

/* ==================================================
   Public registry access
================================================== */

export async function getStorages() {

  const state = await loadState();

  return clone(state.data.storages);

}

export async function getStorage(storageId) {

  const storages = await getStorages();

  return storages.find(
    storage => storage.id === storageId
  ) || null;

}

export async function getStorageRegistry() {

  const state = await loadState();

  return clone(state.data);

}

/* ==================================================
   Register new storage
================================================== */

export async function addStorage(input) {

  const storage = normalizeStorage(input);
  const state = await loadState();

  if (
    state.data.storages.some(
      item => item.id === storage.id
    )
  ) {

    throw new Error("Хранилище уже существует.");

  }

  state.data.storages.push(storage);

  await saveState(
    state.data,
    state.revision
  );

  return clone(storage);

}

/* ==================================================
   Update storage settings
================================================== */

export async function updateStorage(storageId, changes) {

  const state = await loadState();

  const index = state.data.storages.findIndex(
    item => item.id === storageId
  );

  if (index < 0) {

    throw new Error("Хранилище не найдено.");

  }

  const current = state.data.storages[index];

  const updated = normalizeStorage({
    ...current,

    name: changes.name ?? current.name,

    enabled:
      changes.enabled ?? current.enabled,

    writable:
      changes.writable ?? current.writable,

    acceptUploads:
      changes.acceptUploads ?? current.acceptUploads,

    priority:
      changes.priority ?? current.priority
  });

  state.data.storages[index] = updated;

  await saveState(
    state.data,
    state.revision
  );

  if (
    current.enabled !== updated.enabled ||
    current.writable !== updated.writable
  ) {

    disconnectGitHubStorage(storageId);

  }

  return clone(updated);

}

/* ==================================================
   Storage availability
================================================== */

export async function getStorageStatuses() {

  const storages = await getStorages();

  const connectedIds = new Set(
    getGitHubStorages().map(storage => storage.id)
  );

  return storages.map(storage => ({

    ...storage,

    connected: connectedIds.has(storage.id),

    eligibleForUpload:
      storage.enabled &&
      storage.writable &&
      storage.acceptUploads &&
      connectedIds.has(storage.id)

  }));

}

/* ==================================================
   Destination selection
================================================== */

export async function getUploadCandidates({

  purpose = "media",
  visibility = "public",
  preferredStorageId = null

} = {}) {

  const storages = await getStorageStatuses();

  const candidates = storages.filter(storage =>

    storage.purpose === purpose &&
    storage.visibility === visibility &&
    storage.eligibleForUpload

  );

  return candidates.sort((a, b) => {

    if (a.id === preferredStorageId) return -1;

    if (b.id === preferredStorageId) return 1;

    return (
      a.priority - b.priority ||
      a.id.localeCompare(b.id)
    );

  });

}

export async function selectUploadStorage(options = {}) {

  const candidates = await getUploadCandidates(options);

  if (!candidates.length) {

    throw new Error(
      "Нет подключённых хранилищ для новой загрузки."
    );

  }

  return candidates[0];

}

/* ==================================================
   Connections
================================================== */

export async function connectStorage(storageId, token) {

  const storage = await getStorage(storageId);

  if (!storage) {

    throw new Error("Хранилище не найдено.");

  }

  if (!storage.enabled) {

    throw new Error("Хранилище отключено.");

  }

  connectGitHubStorage(storage, token);

  try {

    return await verifyGitHubStorage(storageId);

  } catch (error) {

    disconnectGitHubStorage(storageId);

    throw error;

  }

}

export function disconnectStorage(storageId) {

  return disconnectGitHubStorage(storageId);

}

export function disconnectAllStorages() {

  for (const storage of getGitHubStorages()) {

    disconnectGitHubStorage(storage.id);

  }

}
