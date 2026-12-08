
/* ==================================================
   DUAL.
   Hosting Engine — Storage Registry
   Version 1.3.0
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

export const STORAGE_REGISTRY_VERSION = "1.3.0";

const STORAGE_KEY = "hosting/storage-registry";

const SCHEMA_VERSION = 1;

const INFO_TTL = 60000;

const DEFAULT_MEDIA_LIMIT_KB = 800000;

/* ==================================================
   Runtime caches
================================================== */

const repositoryInfo = new Map();

const connectionVersions = new Map();

const writeChecks = new Map();

const pendingRefreshes = new Map();

const estimatedSizes = new Map();

/* ==================================================
   Default storage configuration
================================================== */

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

/* ==================================================
   Utilities
================================================== */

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

  pendingRefreshes.delete(id);

  estimatedSizes.delete(id);

}

function isFresh(info) {

  return Boolean(

    info &&

    Date.now() - info.checkedAt <= INFO_TTL

  );

}

function connectedStorage(id) {

  return getGitHubStorages().some(

    storage => storage.id === id

  );

}

function comparePriority(a, b, preferredStorageId) {

  if (a.id === b.id) return 0;

  if (a.id === preferredStorageId) return -1;

  if (b.id === preferredStorageId) return 1;

  return (

    a.priority - b.priority ||

    a.id.localeCompare(b.id)

  );

}

/* ==================================================
   Storage validation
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

/* ==================================================
   Registry validation
================================================== */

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

/* ==================================================
   Add storage
================================================== */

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

/* ==================================================
   Update storage configuration

   Repository identity remains immutable.
   Existing image URLs must not change.
================================================== */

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

    name:

      changes.name ?? current.name,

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
   Capacity estimation

   GitHub repository size is approximate and
   may be updated with a delay.

   Preserve a conservative session estimate
   between remote refreshes.
================================================== */

export function calculateStorageCapacity({

  reportedSizeKB = null,

  estimatedSizeKB = null,

  maxSizeKB = null,

  incomingBytes = 0

} = {}) {

  if (

    !Number.isSafeInteger(incomingBytes) ||

    incomingBytes < 0

  ) {

    throw new Error(

      "Некорректный размер будущей загрузки."

    );

  }

  function validSize(value) {

    return Number.isFinite(value) && value >= 0;

  }

  if (

    maxSizeKB !== null &&

    (

      !Number.isSafeInteger(maxSizeKB) ||

      maxSizeKB <= 0

    )

  ) {

    throw new Error("Некорректный лимит размера.");

  }

  const reported = validSize(reportedSizeKB)

    ? reportedSizeKB

    : null;

  const estimated = validSize(estimatedSizeKB)

    ? estimatedSizeKB

    : null;

  const sizeKB =

    reported === null && estimated === null

      ? null

      : Math.max(

          reported ?? 0,

          estimated ?? 0

        );

  const incomingKB = Math.ceil(

    incomingBytes / 1024

  );

  const remainingKB =

    maxSizeKB === null || sizeKB === null

      ? null

      : Math.max(0, maxSizeKB - sizeKB);

  const projectedSizeKB = sizeKB === null

    ? null

    : sizeKB + incomingKB;

  const capacityReached = Boolean(

    maxSizeKB !== null &&

    sizeKB !== null &&

    sizeKB >= maxSizeKB

  );

  const fits =

    maxSizeKB === null ||

    (

      projectedSizeKB !== null &&

      projectedSizeKB < maxSizeKB

    );

  return {

    reportedSizeKB: reported,

    estimatedSizeKB: estimated,

    sizeKB,

    maxSizeKB,

    incomingKB,

    projectedSizeKB,

    remainingKB,

    capacityReached,

    fits,

    approximate: true

  };

}

/* ==================================================
   Repository information

   Concurrent refresh requests for the same
   connection share one remote operation.
================================================== */

export async function refreshStorageInfo(id) {

  const version = connectionVersion(id);

  const pending = pendingRefreshes.get(id);

  if (pending?.version === version) {

    return clone(await pending.task);

  }

  // Remove freshness while verification is pending.
  // Failed refreshes must not authorize new uploads.

  const previous = repositoryInfo.get(id);

  if (previous) {

    repositoryInfo.set(id, {

      ...previous,

      checkedAt: 0

    });

  }

  const task = (async () => {

    const info = await getRepositoryInfo(id);

    if (connectionVersion(id) !== version) {

      throw new Error("Подключение изменилось.");

    }

    const reportedSizeKB =

      Number.isFinite(info.sizeKB) &&

      info.sizeKB >= 0

        ? info.sizeKB

        : null;

    if (reportedSizeKB !== null) {

      const previousEstimate = estimatedSizes.get(id);

      estimatedSizes.set(

        id,

        Math.max(

          previousEstimate ?? 0,

          reportedSizeKB

        )

      );

    }

    const estimatedSizeKB =

      estimatedSizes.get(id) ?? null;

    const capacity = calculateStorageCapacity({

      reportedSizeKB,

      estimatedSizeKB

    });

    const result = {

      sizeKB: capacity.sizeKB,

      reportedSizeKB,

      estimatedSizeKB,

      checkedAt: Date.now()

    };

    repositoryInfo.set(id, result);

    return result;

  })();

  const entry = {

    version,

    task

  };

  pendingRefreshes.set(id, entry);

  try {

    return clone(await task);

  } finally {

    if (pendingRefreshes.get(id) === entry) {

      pendingRefreshes.delete(id);

    }

  }

}

/* ==================================================
   Confirmed remote write accounting

   Existing calls with two arguments remain valid.

   New image publications provide writtenBytes
   to update the estimated repository size
   without requesting GitHub again.
================================================== */

export function recordStorageWriteCheck(

  id,

  confirmed,

  writtenBytes = null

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

    writtenBytes !== null &&

    (

      !Number.isSafeInteger(writtenBytes) ||

      writtenBytes < 0

    )

  ) {

    throw new Error(

      "Некорректный объём записанных данных."

    );

  }

  if (!connectedStorage(id)) {

    return false;

  }

  writeChecks.set(id, {

    confirmed,

    checkedAt: Date.now()

  });

  if (confirmed !== true) {

    return true;

  }

  const info = repositoryInfo.get(id);

  if (

    writtenBytes === null ||

    pendingRefreshes.has(id)

  ) {

    // Legacy call or concurrent refresh.
    // Require a fresh capacity check.

    repositoryInfo.delete(id);

    // Prevent an older in-flight refresh from
    // restoring stale repository information.

    connectionVersions.set(

      id,

      connectionVersion(id) + 1

    );

    pendingRefreshes.delete(id);

  }

  if (writtenBytes === null) {

    return true;

  }

  const currentEstimate =

    estimatedSizes.get(id) ??

    info?.sizeKB ??

    null;

  if (currentEstimate === null) {

    repositoryInfo.delete(id);

    return true;

  }

  const addedKB = Math.ceil(

    writtenBytes / 1024

  );

  const estimatedSizeKB =

    currentEstimate + addedKB;

  estimatedSizes.set(

    id,

    estimatedSizeKB

  );

  // Do not extend the TTL with local writes.
  // Only a real GitHub response refreshes checkedAt.

  if (

    info &&

    repositoryInfo.has(id)

  ) {

    repositoryInfo.set(id, {

      ...info,

      sizeKB: Math.max(

        info.reportedSizeKB ?? 0,

        estimatedSizeKB

      ),

      estimatedSizeKB

    });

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

    const reportedSizeKB =

      info?.reportedSizeKB ?? null;

    const estimatedSizeKB =

      estimatedSizes.get(storage.id) ?? null;

    const capacity = calculateStorageCapacity({

      reportedSizeKB,

      estimatedSizeKB,

      maxSizeKB: storage.maxSizeKB

    });

    const sizeFresh = Boolean(

      isFresh(info) &&

      reportedSizeKB !== null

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

    const eligibleForUpload = Boolean(

      configuredForUpload &&

      connected &&

      remotePermitted &&

      provider?.remoteOperationsAllowed &&

      writeAccess !== "denied" &&

      !capacity.capacityReached &&

      (

        storage.maxSizeKB === null ||

        (

          sizeFresh &&

          capacity.sizeKB !== null

        )

      )

    );

    return {

      ...storage,

      connected,

      status:

        provider?.status || "disconnected",

      sizeKB: capacity.sizeKB,

      reportedSizeKB,

      estimatedSizeKB,

      remainingKB: capacity.remainingKB,

      capacityReached: capacity.capacityReached,

      capacityApproximate: true,

      sizeCheckedAt:

        info?.checkedAt ?? null,

      sizeFresh,

      writeAccess,

      configuredForUpload,

      eligibleForUpload

    };

  });

}

/* ==================================================
   Destination selection

   Rules:
   1. Correct purpose and visibility.
   2. Enabled and writable.
   3. Verified remote availability.
   4. Sufficient estimated capacity.
   5. Preferred storage, then configured priority.
================================================== */

export async function getUploadCandidates({

  purpose = "media",

  visibility = "public",

  preferredStorageId = null,

  estimatedBytes = 0

} = {}) {

  if (

    !Number.isSafeInteger(estimatedBytes) ||

    estimatedBytes < 0

  ) {

    throw new Error(

      "Некорректный размер будущей загрузки."

    );

  }

  if (!["media", "data"].includes(purpose)) {

    throw new Error(

      "Некорректное назначение хранилища."

    );

  }

  if (!["public", "private"].includes(visibility)) {

    throw new Error(

      "Некорректная видимость."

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

    storage.connected &&

    storage.writeAccess !== "denied"

  ).sort((a, b) =>

    comparePriority(a, b, preferredStorageId)

  );

  const unavailable = new Set();

  for (const storage of candidates) {

    try {

      if (storage.status !== "verified") {

        const state =

          await verifyGitHubStorage(storage.id);

        if (state.status !== "verified") {

          unavailable.add(storage.id);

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

      unavailable.add(storage.id);

    }

  }

  if (

    !getConnectivityState()

      .remoteOperationsPermitted

  ) {

    return [];

  }

  return (await getStorageStatuses())

    .filter(storage => {

      if (

        unavailable.has(storage.id) ||

        storage.purpose !== purpose ||

        storage.visibility !== visibility ||

        !storage.eligibleForUpload

      ) {

        return false;

      }

      const capacity = calculateStorageCapacity({

        reportedSizeKB: storage.reportedSizeKB,

        estimatedSizeKB: storage.estimatedSizeKB,

        maxSizeKB: storage.maxSizeKB,

        incomingBytes: estimatedBytes

      });

      return capacity.fits;

    })

    .sort((a, b) =>

      comparePriority(a, b, preferredStorageId)

    );

}

/* ==================================================
   Select preferred eligible storage
================================================== */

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
