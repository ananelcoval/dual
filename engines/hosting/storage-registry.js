
/* ==================================================
   DUAL.
   Hosting Engine — Storage Registry
   Version 1.2.0
================================================== */

import {
  readRecord,
  write
} from "../../core/storage.js";

import {
  getProviderStates,
  getConnectivityState
} from "../../core/connectivity.js";

import {
  connectGitHubStorage,
  disconnectGitHubStorage,
  getGitHubStorages,
  verifyGitHubStorage,
  getRepositoryInfo
} from "./github-provider.js";

const STORAGE_KEY = "hosting/storage-registry";
const SCHEMA_VERSION = 1;

const INFO_TTL = 60000;
const DEFAULT_MEDIA_LIMIT_KB = 800000;

const repositoryInfo = new Map();
const connectionVersions = new Map();
const writeChecks = new Map();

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
    priority: 10,
    maxSizeKB: DEFAULT_MEDIA_LIMIT_KB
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
    priority: 10,
    maxSizeKB: null
  }
];

function clone(value) {

  return JSON.parse(JSON.stringify(value));

}

function connectionVersion(id) {

  return connectionVersions.get(id) || 0;

}

function invalidateStorageInfo(id) {

  connectionVersions.set(
    id,
    connectionVersion(id) + 1
  );

  repositoryInfo.delete(id);
  writeChecks.delete(id);

}

/* ==================================================
   Validation
================================================== */

function normalizeStorage(input) {

  const purpose = input?.purpose;

  const limit = input?.maxSizeKB === undefined

    ? purpose === "media"
      ? DEFAULT_MEDIA_LIMIT_KB
      : null

    : input.maxSizeKB;

  const storage = {

    id: String(input?.id || "").trim(),

    name: String(input?.name || "").trim(),

    provider: String(
      input?.provider || "github"
    ),

    owner: String(input?.owner || "").trim(),

    repository: String(
      input?.repository || ""
    ).trim(),

    branch: String(
      input?.branch || "main"
    ).trim(),

    purpose,

    visibility: input?.visibility,

    writable: input?.writable === true,

    enabled: input?.enabled !== false,

    acceptUploads:
      input?.acceptUploads !== false,

    priority: Number(
      input?.priority ?? 100
    ),

    maxSizeKB:
      limit === null ? null : Number(limit)

  };

  if (!/^[a-z][a-z0-9-]{0,63}$/.test(storage.id)) {

    throw new Error("Некорректный ID хранилища.");

  }

  if (!storage.name || storage.name.length > 120) {

    throw new Error("Некорректное название.");

  }

  if (storage.provider !== "github") {

    throw new Error("Провайдер не поддерживается.");

  }

  if (!/^[a-zA-Z0-9-]+$/.test(storage.owner)) {

    throw new Error("Некорректный владелец.");

  }

  if (
    !/^[a-zA-Z0-9_.-]+$/.test(
      storage.repository
    )
  ) {

    throw new Error("Некорректный репозиторий.");

  }

  if (
    storage.owner.toLowerCase() === "ananelcoval" &&
    ["dual", "ananel-hosting"].includes(
      storage.repository.toLowerCase()
    )
  ) {

    throw new Error(
      "Системный и прежний репозитории защищены."
    );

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
      "Хранилище данных должно быть приватным."
    );

  }

  if (
    !Number.isInteger(storage.priority) ||
    storage.priority < 0 ||
    storage.priority > 10000
  ) {

    throw new Error("Некорректный приоритет.");

  }

  if (
    storage.maxSizeKB !== null &&
    (
      !Number.isSafeInteger(storage.maxSizeKB) ||
      storage.maxSizeKB <= 0
    )
  ) {

    throw new Error("Некорректный лимит размера.");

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

    throw new Error("Некорректный реестр.");

  }

  const storages = data.storages.map(
    normalizeStorage
  );

  const ids = new Set();
  const destinations = new Set();

  for (const storage of storages) {

    if (ids.has(storage.id)) {

      throw new Error("Повторяющийся ID.");

    }

    ids.add(storage.id);

    const destination = [

      storage.owner.toLowerCase(),

      storage.repository.toLowerCase(),

      storage.branch

    ].join("/");

    if (destinations.has(destination)) {

      throw new Error(
        "Репозиторий уже зарегистрирован."
      );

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

  if (record == null) {

    return {

      revision: 0,

      data: normalizeRegistry({

        version: SCHEMA_VERSION,

        storages: clone(DEFAULT_STORAGES)

      })

    };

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
   Registry access
================================================== */

export async function getStorages() {

  return clone(
    (await loadState()).data.storages
  );

}

export async function getStorage(id) {

  return (await getStorages()).find(
    storage => storage.id === id
  ) || null;

}

export async function getStorageRegistry() {

  return clone((await loadState()).data);

}

export async function addStorage(input) {

  const storage = normalizeStorage(input);
  const state = await loadState();

  state.data.storages.push(storage);

  await saveState(
    state.data,
    state.revision
  );

  return clone(storage);

}

export async function updateStorage(id, changes) {

  const state = await loadState();

  const index = state.data.storages.findIndex(
    storage => storage.id === id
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
      changes.priority ?? current.priority,

    maxSizeKB:
      changes.maxSizeKB === undefined
        ? current.maxSizeKB
        : changes.maxSizeKB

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

    disconnectStorage(id);

  }

  return clone(updated);

}

/* ==================================================
   Remote information
================================================== */

export async function refreshStorageInfo(id) {

  const version = connectionVersion(id);

  const info = await getRepositoryInfo(id);

  if (connectionVersion(id) !== version) {

    throw new Error("Подключение изменилось.");

  }

  const result = {

    sizeKB:
      Number.isFinite(info.sizeKB)
        ? info.sizeKB
        : null,

    checkedAt: Date.now()

  };

  repositoryInfo.set(id, result);

  return clone(result);

}

export function recordStorageWriteCheck(
  id,
  confirmed
) {

  if (
    confirmed !== true &&
    confirmed !== false
  ) {

    throw new Error(
      "Необходимо указать результат проверки."
    );

  }

  if (
    !getGitHubStorages().some(
      storage => storage.id === id
    )
  ) {

    return false;

  }

  writeChecks.set(id, {

    confirmed,

    checkedAt: Date.now()

  });

  if (confirmed === true) {

    repositoryInfo.delete(id);

  }

  return true;

}

/* ==================================================
   Storage availability
================================================== */

export async function getStorageStatuses() {

  const storages = await getStorages();

  const connectedIds = new Set(
    getGitHubStorages().map(
      storage => storage.id
    )
  );

  const providers = new Map(
    getProviderStates().map(
      provider => [provider.id, provider]
    )
  );

  const remotePermitted =
    getConnectivityState()
      .remoteOperationsPermitted;

  return storages.map(storage => {

    const connected =
      connectedIds.has(storage.id);

    const provider = providers.get(
      `hosting.github.${storage.id}`
    );

    const info = repositoryInfo.get(storage.id);

    const sizeKB = info?.sizeKB ?? null;

    const sizeFresh = Boolean(
      info &&
      Date.now() - info.checkedAt <= INFO_TTL
    );

    const capacityReached = Boolean(
      sizeKB !== null &&
      storage.maxSizeKB !== null &&
      sizeKB >= storage.maxSizeKB
    );

    const configuredForUpload = Boolean(
      storage.enabled &&
      storage.writable &&
      storage.acceptUploads
    );

    const writeCheck =
      writeChecks.get(storage.id);

    const writeAccess =

      writeCheck === undefined
        ? "unknown"
        : writeCheck.confirmed
          ? "verified"
          : "denied";

    return {

      ...storage,

      connected,

      status:
        provider?.status || "disconnected",

      sizeKB,

      sizeFresh,

      capacityReached,

      writeAccess,

      configuredForUpload,

      eligibleForUpload: Boolean(

        configuredForUpload &&

        connected &&

        remotePermitted &&

        provider?.remoteOperationsAllowed &&

        writeAccess !== "denied" &&

        !capacityReached &&

        (
          storage.maxSizeKB === null ||
          (sizeFresh && sizeKB !== null)
        )

      )

    };

  });

}

/* ==================================================
   Destination selection
================================================== */

export async function getUploadCandidates({

  purpose = "media",

  visibility = "public",

  preferredStorageId = null,

  estimatedBytes = 0

} = {}) {

  if (
    !Number.isFinite(estimatedBytes) ||
    estimatedBytes < 0
  ) {

    throw new Error(
      "Некорректный размер будущей загрузки."
    );

  }

  if (
    !getConnectivityState()
      .remoteOperationsPermitted
  ) {

    return [];

  }

  const candidates = (
    await getStorageStatuses()
  ).filter(storage =>

    storage.purpose === purpose &&

    storage.visibility === visibility &&

    storage.configuredForUpload &&

    storage.connected

  );

  for (const storage of candidates) {

    try {

      if (storage.status !== "verified") {

        const state =
          await verifyGitHubStorage(storage.id);

        if (state.status !== "verified") {
          continue;
        }

      }

      if (
        storage.maxSizeKB !== null &&
        !storage.sizeFresh
      ) {

        await refreshStorageInfo(storage.id);

      }

    } catch {

      // Unavailable candidates remain ineligible.

    }

  }

  return (await getStorageStatuses())

    .filter(storage =>

      storage.purpose === purpose &&

      storage.visibility === visibility &&

      storage.eligibleForUpload &&

      (
        storage.maxSizeKB === null ||

        (
          storage.sizeKB !== null &&

          storage.sizeKB +
            Math.ceil(estimatedBytes / 1024) <
            storage.maxSizeKB

        )
      )

    )

    .sort((a, b) => {

      if (a.id === b.id) return 0;

      if (a.id === preferredStorageId) return -1;

      if (b.id === preferredStorageId) return 1;

      return (

        a.priority - b.priority ||

        a.id.localeCompare(b.id)

      );

    });

}

export async function selectUploadStorage(
  options = {}
) {

  const candidates =
    await getUploadCandidates(options);

  if (!candidates.length) {

    throw new Error(
      "Нет доступного хранилища для загрузки."
    );

  }

  return candidates[0];

}

/* ==================================================
   Connections
================================================== */

export async function connectStorage(
  id,
  token,
  { isCurrent = () => true } = {}
) {

  const storage = await getStorage(id);

  if (!storage || !storage.enabled) {

    throw new Error("Хранилище недоступно.");

  }

  if (!isCurrent()) {

    throw new Error("Подключение отменено.");

  }

  invalidateStorageInfo(id);

  connectGitHubStorage(storage, token);

  const version = connectionVersion(id);

  try {

    const result =
      await verifyGitHubStorage(id);

    if (
      !isCurrent() ||
      connectionVersion(id) !== version
    ) {

      throw new Error("Подключение изменилось.");

    }

    return result;

  } catch (error) {

    if (connectionVersion(id) === version) {

      disconnectStorage(id);

    }

    throw error;

  }

}

export function disconnectStorage(id) {

  invalidateStorageInfo(id);

  return disconnectGitHubStorage(id);

}

export function disconnectAllStorages() {

  for (const storage of getGitHubStorages()) {

    disconnectStorage(storage.id);

  }

}
