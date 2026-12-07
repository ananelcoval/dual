
// ==================================================
// DUAL. — Universal Storage System
// ==================================================

import { CONFIG } from "./config.js";

import {
  getActiveProfileId,
  isValidProfile
} from "./profiles.js";

import {
  EVENTS,
  emit
} from "./events.js";

// --------------------------------------------------
// Configuration
// --------------------------------------------------

const NAMESPACE =
  CONFIG.storage.local.namespace;

const SCHEMA_VERSION =
  CONFIG.storage.local.schemaVersion;

const BACKUP_FORMAT = "dual-storage";

const BACKUP_VERSION = 1;

const adapters = new Map();

const adapterMetadata = new Map();

const operationQueues = new Map();

const changeListeners = new Set();

const schemaRegistry = new Map();

// --------------------------------------------------
// Storage error
// --------------------------------------------------

export class StorageError extends Error {

  constructor(message, options = {}) {

    super(message);

    this.name = "StorageError";

    this.code =
      options.code || "STORAGE_ERROR";

    this.provider =
      options.provider || null;

    this.key =
      options.key || null;

    this.cause = options.cause;

  }

}

// --------------------------------------------------
// General utilities
// --------------------------------------------------

function clone(value) {

  return structuredClone(value);

}

function normalizeJSON(value) {

  try {

    const serialized = JSON.stringify(value);

    if (serialized === undefined) {

      throw new Error(
        "Value is not JSON serializable."
      );

    }

    return JSON.parse(serialized);

  } catch (error) {

    throw new StorageError(
      "Data must be JSON serializable.",
      {
        code: "INVALID_DATA",
        cause: error
      }
    );

  }

}

function createOperationId() {

  return `storage-${crypto.randomUUID()}`;

}

function nowISO() {

  return new Date().toISOString();

}

function isObject(value) {

  return (
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value)
  );

}

function validateSchemaVersion(version) {

  if (
    !Number.isInteger(version) ||
    version < 1
  ) {

    throw new StorageError(
      "Invalid schema version.",
      {
        code: "INVALID_SCHEMA_VERSION"
      }
    );

  }

  return version;

}

function validateRevision(revision) {

  if (
    !Number.isSafeInteger(revision) ||
    revision < 0
  ) {

    throw new StorageError(
      "Invalid record revision.",
      {
        code: "INVALID_REVISION"
      }
    );

  }

  return revision;

}

// --------------------------------------------------
// Key validation
// --------------------------------------------------

function validateKey(key) {

  if (
    typeof key !== "string" ||
    !/^[a-zA-Z0-9][a-zA-Z0-9._/-]*$/.test(key) ||
    key.split("/").some(
      part =>
        !part ||
        part === "." ||
        part === ".."
    )
  ) {

    throw new StorageError(
      "Invalid storage key.",
      {
        code: "INVALID_KEY"
      }
    );

  }

  return key;

}

function resolveScope(scope = "profile") {

  if (scope === "profile") {

    return getActiveProfileId();

  }

  if (
    scope === "shared" ||
    scope === "system"
  ) {

    return scope;

  }

  if (isValidProfile(scope)) {

    return scope;

  }

  throw new StorageError(
    `Invalid storage scope: ${scope}`,
    {
      code: "INVALID_SCOPE"
    }
  );

}

function buildKey(key, scope) {

  return (
    `${resolveScope(scope)}/` +
    validateKey(key)
  );

}

function splitFullKey(fullKey) {

  if (typeof fullKey !== "string") {

    throw new StorageError(
      "Invalid full storage key.",
      {
        code: "INVALID_KEY"
      }
    );

  }

  const separator = fullKey.indexOf("/");

  if (separator < 1) {

    throw new StorageError(
      "Invalid full storage key.",
      {
        code: "INVALID_KEY"
      }
    );

  }

  const scope = fullKey.slice(
    0,
    separator
  );

  const key = fullKey.slice(
    separator + 1
  );

  if (
    !/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/
      .test(scope) ||
    scope === "." ||
    scope === ".."
  ) {

    throw new StorageError(
      "Invalid storage scope.",
      {
        code: "INVALID_SCOPE"
      }
    );

  }

  validateKey(key);

  return {
    scope,
    key
  };

}

// --------------------------------------------------
// Record validation
// --------------------------------------------------

function validateRecord(
  record,
  {
    provider = null,
    key = null
  } = {}
) {

  if (
    !isObject(record) ||
    !Object.hasOwn(record, "data") ||
    !Number.isInteger(record.schemaVersion) ||
    record.schemaVersion < 1
  ) {

    throw new StorageError(
      "Invalid stored record.",
      {
        code: "INVALID_RECORD",
        provider,
        key
      }
    );

  }

  if (record.revision !== undefined) {

    validateRevision(record.revision);

  }

  if (
    key &&
    record.scope !== undefined &&
    record.scope !== splitFullKey(key).scope
  ) {

    throw new StorageError(
      "Stored record scope mismatch.",
      {
        code: "SCOPE_MISMATCH",
        provider,
        key
      }
    );

  }

  return record;

}

// --------------------------------------------------
// Local storage adapter
// --------------------------------------------------

const localAdapter = {

  async read(key) {

    const raw = localStorage.getItem(
      `${NAMESPACE}:${key}`
    );

    if (raw === null) {

      return null;

    }

    try {

      return JSON.parse(raw);

    } catch (error) {

      throw new StorageError(
        "Stored record contains invalid JSON.",
        {
          code: "CORRUPTED_RECORD",
          provider: "local",
          key,
          cause: error
        }
      );

    }

  },

  async write(
    key,
    record,
    {
      previous
    } = {}
  ) {

    const physicalKey =
      `${NAMESPACE}:${key}`;

    // Detect changes between the initial read
    // and the actual local write.

    if (previous !== undefined) {

      const current = await this.read(key);

      if (
        JSON.stringify(current) !==
        JSON.stringify(previous)
      ) {

        throw new StorageError(
          "Storage revision conflict.",
          {
            code: "REVISION_CONFLICT",
            provider: "local",
            key
          }
        );

      }

    }

    const serialized =
      JSON.stringify(record);

    localStorage.setItem(
      physicalKey,
      serialized
    );

    const saved =
      localStorage.getItem(physicalKey);

    if (saved !== serialized) {

      throw new StorageError(
        "Local write could not be verified.",
        {
          code: "WRITE_VERIFICATION_FAILED",
          provider: "local",
          key
        }
      );

    }

    return record;

  },

  async remove(
    key,
    {
      previous
    } = {}
  ) {

    const physicalKey =
      `${NAMESPACE}:${key}`;

    if (previous !== undefined) {

      const current = await this.read(key);

      if (
        JSON.stringify(current) !==
        JSON.stringify(previous)
      ) {

        throw new StorageError(
          "Storage revision conflict.",
          {
            code: "REVISION_CONFLICT",
            provider: "local",
            key
          }
        );

      }

    }

    localStorage.removeItem(physicalKey);

    if (
      localStorage.getItem(physicalKey) !== null
    ) {

      throw new StorageError(
        "Local deletion could not be verified.",
        {
          code: "DELETE_VERIFICATION_FAILED",
          provider: "local",
          key
        }
      );

    }

  },

  async list(prefix = "") {

    const result = [];

    const fullPrefix =
      `${NAMESPACE}:${prefix}`;

    for (
      let index = 0;
      index < localStorage.length;
      index++
    ) {

      const key = localStorage.key(index);

      if (
        key &&
        key.startsWith(fullPrefix)
      ) {

        result.push(
          key.slice(NAMESPACE.length + 1)
        );

      }

    }

    return result.sort();

  }

};

// --------------------------------------------------
// Provider registration
// --------------------------------------------------

export function registerAdapter(
  name,
  adapter,
  metadata = {}
) {

  if (
    typeof name !== "string" ||
    !/^[a-z][a-z0-9-]*$/.test(name)
  ) {

    throw new StorageError(
      "Invalid storage provider name.",
      {
        code: "INVALID_PROVIDER"
      }
    );

  }

  if (adapters.has(name)) {

    throw new StorageError(
      `Provider already registered: ${name}`,
      {
        code: "DUPLICATE_PROVIDER"
      }
    );

  }

  const methods = [
    "read",
    "write",
    "remove",
    "list"
  ];

  for (const method of methods) {

    if (
      typeof adapter?.[method] !== "function"
    ) {

      throw new StorageError(
        `Adapter must implement ${method}().`,
        {
          code: "INVALID_ADAPTER"
        }
      );

    }

  }

  const visibility =
    metadata.visibility ?? "private";

  if (
    !["private", "public"].includes(visibility)
  ) {

    throw new StorageError(
      "Invalid provider visibility.",
      {
        code: "INVALID_VISIBILITY"
      }
    );

  }

  adapters.set(name, adapter);

  adapterMetadata.set(name, {

    id: name,

    type:
      metadata.type || "custom",

    visibility,

    writable:
      metadata.writable !== false,

    capabilities: {

      read: true,
      write: true,
      remove: true,
      list: true,

      binary: false,
      remote: false,
      atomicRevisionCheck: false,

      ...normalizeJSON(
        metadata.capabilities || {}
      )

    }

  });

  return adapter;

}

export function hasAdapter(name) {

  return adapters.has(name);

}

export function getProviders() {

  return [...adapters.keys()];

}

export function getProviderInfo(name) {

  const metadata =
    adapterMetadata.get(name);

  return metadata
    ? clone(metadata)
    : null;

}

export function getProviderDetails() {

  return getProviders().map(
    getProviderInfo
  );

}

function getAdapter(provider) {

  const adapter = adapters.get(provider);

  if (!adapter) {

    throw new StorageError(
      `Storage provider unavailable: ${provider}`,
      {
        code: "PROVIDER_UNAVAILABLE",
        provider
      }
    );

  }

  return adapter;

}

function requireWritableProvider(provider) {

  const adapter = getAdapter(provider);

  const metadata =
    adapterMetadata.get(provider);

  if (metadata?.writable === false) {

    throw new StorageError(
      "Storage provider is read-only.",
      {
        code: "PROVIDER_READ_ONLY",
        provider
      }
    );

  }

  return adapter;

}

// --------------------------------------------------
// Privacy policy
// --------------------------------------------------

function validateVisibility(value) {

  if (
    value !== "private" &&
    value !== "public"
  ) {

    throw new StorageError(
      "Invalid data visibility.",
      {
        code: "INVALID_VISIBILITY"
      }
    );

  }

  return value;

}

function resolveVisibility(
  requested,
  previous
) {

  return validateVisibility(

    requested ??
    previous?.visibility ??
    CONFIG.storage.policy?.defaultVisibility ??
    "private"

  );

}

function requireSafeDestination(
  provider,
  visibility,
  {
    publicConfirmed = false
  } = {}
) {

  const metadata =
    adapterMetadata.get(provider);

  if (metadata?.visibility !== "public") {

    return;

  }

  if (visibility !== "public") {

    throw new StorageError(
      "Private data cannot be written to public storage.",
      {
        code: "PRIVATE_DATA_PROTECTION",
        provider
      }
    );

  }

  if (publicConfirmed !== true) {

    throw new StorageError(
      "Public publication requires confirmation.",
      {
        code: "PUBLICATION_CONFIRMATION_REQUIRED",
        provider
      }
    );

  }

}

// --------------------------------------------------
// Error handling
// --------------------------------------------------

function handleError(
  error,
  provider,
  key
) {

  let storageError;

  if (error instanceof StorageError) {

    storageError = error;

  } else {

    const quotaExceeded =

      error?.name === "QuotaExceededError" ||

      error?.name ===
        "NS_ERROR_DOM_QUOTA_REACHED";

    storageError = new StorageError(

      quotaExceeded

        ? "Storage capacity exceeded."

        : "Storage operation failed.",

      {
        code: quotaExceeded

          ? "QUOTA_EXCEEDED"

          : "STORAGE_ERROR",

        provider,
        key,
        cause: error
      }

    );

  }

  try {

    emit(EVENTS.STORAGE_ERROR, {
      provider,
      key,
      code: storageError.code
    });

  } catch {

    // A diagnostic listener must not
    // replace the original storage error.

  }

  throw storageError;

}

// --------------------------------------------------
// Safe event delivery
// --------------------------------------------------

function safeEmit(event, detail) {

  if (!event) {

    return;

  }

  try {

    emit(event, detail);

  } catch {

    // A listener failure must not make
    // a committed write appear unsuccessful.

  }

}

// --------------------------------------------------
// Serialized operations
// --------------------------------------------------

// --------------------------------------------------
// Cross-tab storage coordination
// --------------------------------------------------

async function withStorageLock(
  provider,
  fullKey,
  operation
) {
  // Remote providers must implement their own
  // atomic revision checks.

  if (provider !== "local") {
    return operation();
  }

  const locks = globalThis.navigator?.locks;

  if (typeof locks?.request !== "function") {
    // Compatibility fallback.
    // In-memory serialization and revision checks
    // remain available, but cross-tab atomicity
    // is not guaranteed.

    return operation();
  }

  const lockName =
    `${NAMESPACE}:storage:${provider}:${fullKey}`;

  return locks.request(
    lockName,
    { mode: "exclusive" },
    operation
  );
}

function enqueueOperation(
  provider,
  fullKey,
  operation
) {

  const queueKey =
    `${provider}:${fullKey}`;

  const previous =

    operationQueues.get(queueKey) ||

    Promise.resolve();

  const result = previous.then(() =>
    withStorageLock(
      provider,
      fullKey,
      operation
    )
  );

  const tail = result.catch(
    () => {}
  );

  operationQueues.set(
    queueKey,
    tail
  );

  tail.then(() => {

    if (
      operationQueues.get(queueKey) === tail
    ) {

      operationQueues.delete(queueKey);

    }

  });

  return result;

}

// --------------------------------------------------
// Change subscriptions
// --------------------------------------------------

// Future History, Sync and other modules
// may subscribe to confirmed changes.
//
// This is an in-memory integration point.
// It is not a durable synchronization queue.

export function subscribeChanges(listener) {

  if (typeof listener !== "function") {

    throw new StorageError(
      "Invalid storage change listener.",
      {
        code: "INVALID_LISTENER"
      }
    );

  }

  changeListeners.add(listener);

  return () => {

    changeListeners.delete(listener);

  };

}

function notifyChange(change) {

  for (const listener of changeListeners) {

    try {

      const result = listener(
        clone(change)
      );

      if (
        result &&
        typeof result.then === "function"
      ) {

        Promise.resolve(result).catch(
          () => {

            safeEmit(
              EVENTS.STORAGE_ERROR,
              {
                provider: change.provider,
                key: change.key,
                code: "CHANGE_LISTENER_FAILED"
              }
            );

          }
        );

      }

    } catch {

      safeEmit(
        EVENTS.STORAGE_ERROR,
        {
          provider: change.provider,
          key: change.key,
          code: "CHANGE_LISTENER_FAILED"
        }
      );

    }

  }

}

// --------------------------------------------------
// Schema registry
// --------------------------------------------------

// Registration does not automatically migrate
// or rewrite existing records.

export function registerSchema(
  key,
  {
    version,
    validate = null
  } = {}
) {

  validateKey(key);

  validateSchemaVersion(version);

  if (
    validate !== null &&
    typeof validate !== "function"
  ) {

    throw new StorageError(
      "Invalid schema validator.",
      {
        code: "INVALID_SCHEMA_VALIDATOR"
      }
    );

  }

  if (schemaRegistry.has(key)) {

    throw new StorageError(
      `Schema already registered: ${key}`,
      {
        code: "DUPLICATE_SCHEMA"
      }
    );

  }

  schemaRegistry.set(key, {
    version,
    validate
  });

  return {
    key,
    version
  };

}

export function getSchemaInfo(key) {

  validateKey(key);

  const schema = schemaRegistry.get(key);

  return schema

    ? {
        key,
        version: schema.version,
        hasValidator:
          typeof schema.validate === "function"
      }

    : null;

}

function validateSchemaData(
  key,
  data,
  version
) {

  const schema = schemaRegistry.get(key);

  if (!schema) {

    return;

  }

  if (version !== schema.version) {

    throw new StorageError(
      "Data schema requires a compatible version.",
      {
        code: "SCHEMA_VERSION_MISMATCH",
        key
      }
    );

  }

  if (
    schema.validate &&
    schema.validate(clone(data)) === false
  ) {

    throw new StorageError(
      "Data failed schema validation.",
      {
        code: "SCHEMA_VALIDATION_FAILED",
        key
      }
    );

  }

}

// --------------------------------------------------
// Read record
// --------------------------------------------------

export async function readRecord(
  key,
  {
    provider = "local",
    scope = "profile",
    maxSchemaVersion
  } = {}
) {

  const fullKey = buildKey(
    key,
    scope
  );

  try {

    const adapter = getAdapter(provider);

    const record = await adapter.read(
      fullKey
    );

    if (record === null) {

      return null;

    }

    validateRecord(record, {
      provider,
      key: fullKey
    });

    const supportedVersion =

      maxSchemaVersion ??

      schemaRegistry.get(key)?.version;

    if (
      supportedVersion !== undefined
    ) {

      validateSchemaVersion(
        supportedVersion
      );

      if (
        record.schemaVersion >
        supportedVersion
      ) {

        throw new StorageError(
          "Stored data uses a newer schema.",
          {
            code: "UNSUPPORTED_NEWER_SCHEMA",
            provider,
            key: fullKey
          }
        );

      }

    }

    return clone(record);

  } catch (error) {

    return handleError(
      error,
      provider,
      fullKey
    );

  }

}

// --------------------------------------------------
// Read data
// --------------------------------------------------

export async function read(
  key,
  {
    provider = "local",
    scope = "profile",
    fallback = null,
    maxSchemaVersion
  } = {}
) {

  const record = await readRecord(
    key,
    {
      provider,
      scope,
      maxSchemaVersion
    }
  );

  return record === null

    ? fallback

    : record.data;

}

// --------------------------------------------------
// Write data
// --------------------------------------------------

export async function write(
  key,
  data,
  {
    provider = "local",
    scope = "profile",
    schemaVersion = SCHEMA_VERSION,
    expectedRevision,
    visibility,
    publicConfirmed = false,
    source = "application",
    operationId
  } = {}
) {

  const resolvedScope =
    resolveScope(scope);

  const fullKey = buildKey(
    key,
    resolvedScope
  );

  let normalizedData;

  try {

    validateSchemaVersion(
      schemaVersion
    );

    if (
      expectedRevision !== undefined
    ) {

      validateRevision(
        expectedRevision
      );

    }

    normalizedData = normalizeJSON(data);

    validateSchemaData(
      key,
      normalizedData,
      schemaVersion
    );

  } catch (error) {

    return handleError(
      error,
      provider,
      fullKey
    );

  }

  return enqueueOperation(

    provider,

    fullKey,

    async () => {

      try {

        const adapter =
          requireWritableProvider(provider);

        const previous =
          await readRecord(key, {
            provider,
            scope: resolvedScope
          });

        const currentRevision =
          previous?.revision ?? 0;

        if (
          previous &&
          previous.schemaVersion > schemaVersion
        ) {

          throw new StorageError(
            "A newer schema cannot be overwritten.",
            {
              code: "UNSUPPORTED_NEWER_SCHEMA",
              provider,
              key: fullKey
            }
          );

        }

        if (
          previous &&
          previous.schemaVersion < schemaVersion
        ) {

          throw new StorageError(
            "Schema upgrade requires a controlled migration.",
            {
              code: "MIGRATION_REQUIRED",
              provider,
              key: fullKey
            }
          );

        }

        if (
          expectedRevision !== undefined &&
          expectedRevision !== currentRevision
        ) {

          throw new StorageError(
            "Storage revision conflict.",
            {
              code: "REVISION_CONFLICT",
              provider,
              key: fullKey
            }
          );

        }

        const resolvedVisibility =
          resolveVisibility(
            visibility,
            previous
          );

        requireSafeDestination(

          provider,

          resolvedVisibility,

          {
            publicConfirmed
          }

        );

        const now = nowISO();

        const revision =
          currentRevision + 1;

        validateRevision(revision);

        // Preserve unknown envelope fields.
        // Existing application data is still
        // replaced according to the original API.

        const record = {

          ...(previous || {}),

          schemaVersion,

          revision,

          scope: resolvedScope,

          createdAt:
            previous?.createdAt || now,

          updatedAt: now,

          data: normalizedData

        };

        // Keep the original record format
        // unless explicit visibility metadata
        // is required.

        if (
          visibility !== undefined ||
          previous?.visibility !== undefined
        ) {

          record.visibility =
            resolvedVisibility;

        }

        const resolvedOperationId =

          operationId ||

          createOperationId();

        await adapter.write(

          fullKey,

          record,

          {
            previous,
            expectedRevision:
              currentRevision,
            operationId:
              resolvedOperationId
          }

        );

        safeEmit(
          EVENTS.DATA_SAVED,
          {
            provider,
            key,
            scope: resolvedScope,
            revision: record.revision
          }
        );

        safeEmit(
          EVENTS.DATA_CHANGED,
          {
            provider,
            key,
            scope: resolvedScope,
            action: "write"
          }
        );

        notifyChange({

          operationId:
            resolvedOperationId,

          provider,

          key,

          fullKey,

          scope:
            resolvedScope,

          action: "write",

          source,

          visibility:
            resolvedVisibility,

          timestamp: now,

          previous:
            previous ? clone(previous) : null,

          record: clone(record)

        });

        return clone(record);

      } catch (error) {

        return handleError(
          error,
          provider,
          fullKey
        );

      }

    }

  );

}

// --------------------------------------------------
// Remove data
// --------------------------------------------------

export async function remove(
  key,
  {
    provider = "local",
    scope = "profile",
    confirmed = false,
    expectedRevision,
    source = "application",
    operationId
  } = {}
) {

  const resolvedScope =
    resolveScope(scope);

  const fullKey = buildKey(
    key,
    resolvedScope
  );

  return enqueueOperation(

    provider,

    fullKey,

    async () => {

      try {

        if (
          CONFIG.security.requireConfirmationForDelete &&
          confirmed !== true
        ) {

          throw new StorageError(
            "Deletion requires confirmation.",
            {
              code: "CONFIRMATION_REQUIRED"
            }
          );

        }

        const adapter =
          requireWritableProvider(provider);

        const previous =
          await readRecord(key, {
            provider,
            scope: resolvedScope
          });

        const revision =
          previous?.revision ?? 0;

        if (
          expectedRevision !== undefined
        ) {

          validateRevision(
            expectedRevision
          );

          if (
            expectedRevision !== revision
          ) {

            throw new StorageError(
              "Storage revision conflict.",
              {
                code: "REVISION_CONFLICT",
                provider,
                key: fullKey
              }
            );

          }

        }

        const resolvedOperationId =

          operationId ||

          createOperationId();

        await adapter.remove(

          fullKey,

          {
            previous,
            expectedRevision: revision,
            operationId:
              resolvedOperationId
          }

        );

        safeEmit(
          EVENTS.DATA_DELETED,
          {
            provider,
            key,
            scope: resolvedScope
          }
        );

        safeEmit(
          EVENTS.DATA_CHANGED,
          {
            provider,
            key,
            scope: resolvedScope,
            action: "remove"
          }
        );

        notifyChange({

          operationId:
            resolvedOperationId,

          provider,

          key,

          fullKey,

          scope:
            resolvedScope,

          action: "remove",

          source,

          timestamp: nowISO(),

          previous:
            previous ? clone(previous) : null,

          record: null

        });

        return true;

      } catch (error) {

        return handleError(
          error,
          provider,
          fullKey
        );

      }

    }

  );

}

// --------------------------------------------------
// Check existence
// --------------------------------------------------

export async function exists(
  key,
  options = {}
) {

  return (

    await readRecord(key, options)

  ) !== null;

}

// --------------------------------------------------
// List records
// --------------------------------------------------

export async function list(
  {
    provider = "local",
    scope = "profile",
    prefix = ""
  } = {}
) {

  const resolvedScope =
    resolveScope(scope);

  const fullPrefix = prefix

    ? `${resolvedScope}/${validateKey(prefix)}`

    : `${resolvedScope}/`;

  try {

    const adapter = getAdapter(provider);

    const keys = await adapter.list(
      fullPrefix
    );

    if (!Array.isArray(keys)) {

      throw new StorageError(
        "Invalid provider list response.",
        {
          code: "INVALID_LIST_RESPONSE",
          provider
        }
      );

    }

    return [

      ...new Set(

        keys

          .filter(key =>

            typeof key === "string" &&

            key.startsWith(
              `${resolvedScope}/`
            ) &&

            key.startsWith(fullPrefix)

          )

          .map(key =>

            key.slice(
              resolvedScope.length + 1
            )

          )

      )

    ].sort();

  } catch (error) {

    return handleError(
      error,
      provider,
      fullPrefix
    );

  }

}

// --------------------------------------------------
// Backup helpers
// --------------------------------------------------

function isSensitiveKey(fullKey) {

  return fullKey

    .toLowerCase()

    .split(/[\/._-]+/)

    .some(part => [

      "token",
      "tokens",
      "pat",
      "password",
      "passwords",
      "credential",
      "credentials",
      "secret",
      "secrets",
      "auth",
      "authentication",
      "sessionkey",
      "privatekey"

    ].includes(part));

}

function containsSensitiveFields(value) {

  if (Array.isArray(value)) {

    return value.some(
      containsSensitiveFields
    );

  }

  if (!isObject(value)) {

    return false;

  }

  return Object.entries(value).some(
    ([key, child]) => {

      const normalized = key

        .toLowerCase()

        .replace(/[^a-z0-9]/g, "");

      const sensitive = [

        "token",
        "accesstoken",
        "refreshtoken",
        "githubtoken",
        "pat",
        "password",
        "masterpassword",
        "credentials",
        "secret",
        "clientsecret",
        "privatekey",
        "encryptionkey",
        "sessionkey",
        "authorization"

      ].includes(normalized);

      return (

        sensitive ||

        containsSensitiveFields(child)

      );

    }
  );

}

async function calculateChecksum(value) {

  if (!globalThis.crypto?.subtle) {

    throw new StorageError(
      "Integrity verification is unavailable.",
      {
        code: "CHECKSUM_UNAVAILABLE"
      }
    );

  }

  const bytes = new TextEncoder().encode(
    JSON.stringify(value)
  );

  const digest = await crypto.subtle.digest(
    "SHA-256",
    bytes
  );

  return Array.from(

    new Uint8Array(digest),

    byte =>
      byte.toString(16).padStart(2, "0")

  ).join("");

}

// --------------------------------------------------
// Export storage records
// --------------------------------------------------

// This exports compatible JSON records managed
// by this Storage service.
//
// IndexedDB, binary media, direct legacy keys
// and application source files require their
// own registered backup integrations.

export async function exportRecords(
  {
    provider = "local",
    scope = null,
    prefix = ""
  } = {}
) {

  const adapter = getAdapter(provider);

  const resolvedScope =

    scope === null

      ? null

      : resolveScope(scope);

  if (prefix) {

    validateKey(prefix);

  }

  const fullPrefix = resolvedScope

    ? `${resolvedScope}/${prefix}`

    : "";

  const records = [];

  const excluded = [];

  const errors = [];

  const keys = await adapter.list(
    fullPrefix
  );

  if (!Array.isArray(keys)) {

    throw new StorageError(
      "Invalid provider list response.",
      {
        code: "INVALID_LIST_RESPONSE",
        provider
      }
    );

  }

  for (
    const fullKey of [...new Set(keys)].sort()
  ) {

    try {

      const parsed = splitFullKey(
        fullKey
      );

      if (
        resolvedScope &&
        parsed.scope !== resolvedScope
      ) {

        continue;

      }

      if (
        prefix &&
        !parsed.key.startsWith(prefix)
      ) {

        continue;

      }

      if (isSensitiveKey(fullKey)) {

        excluded.push({
          key: fullKey,
          reason: "SENSITIVE_KEY"
        });

        continue;

      }

      const record =
        await adapter.read(fullKey);

      if (record === null) {

        errors.push({
          key: fullKey,
          code: "RECORD_DISAPPEARED"
        });

        continue;

      }

      validateRecord(record, {
        provider,
        key: fullKey
      });

      if (
        containsSensitiveFields(record)
      ) {

        excluded.push({
          key: fullKey,
          reason: "SENSITIVE_FIELDS"
        });

        continue;

      }

      records.push({

        key: fullKey,

        record: clone(record),

        checksum:
          await calculateChecksum(record)

      });

    } catch (error) {

      errors.push({

        key: fullKey,

        code:
          error?.code ||
          "EXPORT_RECORD_FAILED"

      });

    }

  }

  const payload = {

    format: BACKUP_FORMAT,

    version: BACKUP_VERSION,

    exportedAt: nowISO(),

    provider,

    scope: resolvedScope,

    prefix,

    namespace: NAMESPACE,

    coverage: "managed-json-records",

    consistentSnapshot: false,

    complete:

      errors.length === 0 &&

      excluded.length === 0,

    records,

    excluded,

    errors

  };

  return {

    ...payload,

    checksum:
      await calculateChecksum(payload)

  };

}

// --------------------------------------------------
// Backup validation
// --------------------------------------------------

export async function validateBackup(value) {

  const backup = typeof value === "string"

    ? JSON.parse(value)

    : clone(value);

  if (

    !isObject(backup) ||

    backup.format !== BACKUP_FORMAT ||

    backup.version !== BACKUP_VERSION ||

    !Array.isArray(backup.records) ||

    typeof backup.checksum !== "string"

  ) {

    throw new StorageError(
      "Unsupported storage backup.",
      {
        code: "INVALID_BACKUP"
      }
    );

  }

  const {
    checksum,
    ...payload
  } = backup;

  const calculated =
    await calculateChecksum(payload);

  if (calculated !== checksum) {

    throw new StorageError(
      "Backup integrity check failed.",
      {
        code: "BACKUP_CHECKSUM_MISMATCH"
      }
    );

  }

  const keys = new Set();

  for (const entry of backup.records) {

    splitFullKey(entry.key);

    if (keys.has(entry.key)) {

      throw new StorageError(
        "Backup contains duplicate keys.",
        {
          code: "DUPLICATE_BACKUP_KEY",
          key: entry.key
        }
      );

    }

    keys.add(entry.key);

    validateRecord(entry.record, {
      key: entry.key
    });

    if (

      isSensitiveKey(entry.key) ||

      containsSensitiveFields(entry.record)

    ) {

      throw new StorageError(
        "Backup contains restricted credentials.",
        {
          code: "SENSITIVE_BACKUP_CONTENT",
          key: entry.key
        }
      );

    }

    const recordChecksum =
      await calculateChecksum(
        entry.record
      );

    if (
      recordChecksum !== entry.checksum
    ) {

      throw new StorageError(
        "Backup record integrity check failed.",
        {
          code: "RECORD_CHECKSUM_MISMATCH",
          key: entry.key
        }
      );

    }

  }

  return {

    valid: true,

    format: backup.format,

    version: backup.version,

    recordCount:
      backup.records.length,

    complete:
      backup.complete === true,

    consistentSnapshot:
      backup.consistentSnapshot === true,

    backup

  };

}

// --------------------------------------------------
// Restore preview
// --------------------------------------------------

// Preview is deliberately non-destructive.
// A complete transactional restore mechanism
// will be implemented by Backup and Recovery.

export async function previewRestore(
  value,
  {
    provider = "local"
  } = {}
) {

  const validation =
    await validateBackup(value);

  const adapter =
    getAdapter(provider);

  const missing = [];

  const identical = [];

  const conflicts = [];

  const incompatible = [];

  for (
    const entry of validation.backup.records
  ) {

    const {
      scope,
      key
    } = splitFullKey(entry.key);

    try {

      resolveScope(scope);

    } catch {

      incompatible.push({

        key: entry.key,

        reason: "UNKNOWN_SCOPE"

      });

      continue;

    }

    const schema =
      schemaRegistry.get(key);

    if (
      schema &&
      entry.record.schemaVersion >
        schema.version
    ) {

      incompatible.push({

        key: entry.key,

        reason: "UNSUPPORTED_NEWER_SCHEMA"

      });

      continue;

    }

    const current =
      await adapter.read(entry.key);

    if (current === null) {

      missing.push(entry.key);

      continue;

    }

    try {

      validateRecord(current, {
        provider,
        key: entry.key
      });

    } catch {

      incompatible.push({

        key: entry.key,

        reason: "INVALID_CURRENT_RECORD"

      });

      continue;

    }

    if (

      JSON.stringify(current) ===

      JSON.stringify(entry.record)

    ) {

      identical.push(entry.key);

      continue;

    }

    conflicts.push({

      key: entry.key,

      currentRevision:
        current.revision ?? 0,

      backupRevision:
        entry.record.revision ?? 0,

      currentSchemaVersion:
        current.schemaVersion,

      backupSchemaVersion:
        entry.record.schemaVersion

    });

  }

  return {

    valid: true,

    provider,

    recordCount:
      validation.recordCount,

    missing,

    identical,

    conflicts,

    incompatible,

    restoreImplemented: false

  };

}

// --------------------------------------------------
// Storage diagnostics
// --------------------------------------------------

export async function getStorageStatus() {

  let localAvailable = false;

  let managedKeyCount = null;

  let usage = null;

  let quota = null;

  let persistent = null;

  try {

    const keys =
      await localAdapter.list();

    managedKeyCount = keys.length;

    localAvailable = true;

  } catch {

    localAvailable = false;

  }

  try {

    if (navigator.storage?.estimate) {

      const estimate =
        await navigator.storage.estimate();

      usage = estimate.usage ?? null;

      quota = estimate.quota ?? null;

    }

    if (navigator.storage?.persisted) {

      persistent =
        await navigator.storage.persisted();

    }

  } catch {

    // Storage estimates are optional.

  }

  return {

    namespace: NAMESPACE,

    defaultSchemaVersion:
      SCHEMA_VERSION,

    localAvailable,

    managedKeyCount,

    pendingInMemoryOperations:
      operationQueues.size,

    providers:
      getProviderDetails(),

    registeredSchemas:
      schemaRegistry.size,
    
    concurrency: {
      serializedOperations: true,
      crossTabLockAvailable:
        typeof globalThis.navigator?.locks?.request ===
        "function",
      lockScope: "provider-record",
      crossDeviceCoordination: false
    },

    browserStorage: {

      usage,

      quota,

      persistent

    },

    capabilities: {

      managedJSONExport: true,

      backupValidation: true,

      restorePreview: true,

      transactionalRestore: false,

      durableHistory: false,

      durableSyncQueue: false,

      fullSystemBackup: false

    }

  };

}

// --------------------------------------------------
// Register default provider
// --------------------------------------------------

if (CONFIG.storage.local.enabled) {

  registerAdapter(

    "local",

    localAdapter,

    {

      type: "local",

      visibility: "private",

      writable: true,

      capabilities: {

        remote: false,

        binary: false,

        atomicRevisionCheck:
          typeof globalThis.navigator?.locks?.request ===
          "function"

      }

    }

  );

}

// --------------------------------------------------
// Public interface
// --------------------------------------------------

export const storage = Object.freeze({

  // Existing API

  read,

  readRecord,

  write,

  remove,

  exists,

  list,

  registerAdapter,

  hasAdapter,

  getProviders,

  // Provider information

  getProviderInfo,

  getProviderDetails,

  // Schema preparation

  registerSchema,

  getSchemaInfo,

  // Integration

  subscribeChanges,

  // Backup preparation

  exportRecords,

  validateBackup,

  previewRestore,

  // Diagnostics

  getStorageStatus

});

export default storage;
