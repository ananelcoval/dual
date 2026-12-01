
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
// Constants
// --------------------------------------------------

const NAMESPACE = CONFIG.storage.local.namespace;

const SCHEMA_VERSION =
  CONFIG.storage.local.schemaVersion;

const adapters = new Map();

// --------------------------------------------------
// Storage error
// --------------------------------------------------

export class StorageError extends Error {

  constructor(message, options = {}) {

    super(message);

    this.name = "StorageError";
    this.code = options.code || "STORAGE_ERROR";
    this.provider = options.provider || null;
    this.key = options.key || null;
    this.cause = options.cause;

  }

}

// --------------------------------------------------
// Validation
// --------------------------------------------------

function validateKey(key) {

  if (
    typeof key !== "string" ||
    !/^[a-zA-Z0-9][a-zA-Z0-9._/-]*$/.test(key) ||
    key.split("/").some(
      part => !part || part === "." || part === ".."
    )
  ) {

    throw new StorageError(
      "Invalid storage key.",
      { code: "INVALID_KEY" }
    );

  }

  return key;

}

function resolveScope(scope = "profile") {

  if (scope === "profile") {
    return getActiveProfileId();
  }

  if (scope === "shared" || scope === "system") {
    return scope;
  }

  if (isValidProfile(scope)) {
    return scope;
  }

  throw new StorageError(
    `Invalid storage scope: ${scope}`,
    { code: "INVALID_SCOPE" }
  );

}

function buildKey(key, scope) {

  return `${resolveScope(scope)}/${validateKey(key)}`;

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

    return JSON.parse(raw);

  },

  async write(key, record) {

    localStorage.setItem(
      `${NAMESPACE}:${key}`,
      JSON.stringify(record)
    );

    return record;

  },

  async remove(key) {

    localStorage.removeItem(
      `${NAMESPACE}:${key}`
    );

  },

  async list(prefix = "") {

    const result = [];

    const fullPrefix =
      `${NAMESPACE}:${prefix}`;

    for (
      let i = 0;
      i < localStorage.length;
      i++
    ) {

      const key = localStorage.key(i);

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
// Adapter registration
// --------------------------------------------------

export function registerAdapter(name, adapter) {

  if (
    typeof name !== "string" ||
    !/^[a-z][a-z0-9-]*$/.test(name)
  ) {

    throw new StorageError(
      "Invalid storage provider name.",
      { code: "INVALID_PROVIDER" }
    );

  }

  if (adapters.has(name)) {

    throw new StorageError(
      `Provider already registered: ${name}`,
      { code: "DUPLICATE_PROVIDER" }
    );

  }

  const methods = [
    "read",
    "write",
    "remove",
    "list"
  ];

  for (const method of methods) {

    if (typeof adapter?.[method] !== "function") {

      throw new StorageError(
        `Adapter must implement ${method}().`,
        { code: "INVALID_ADAPTER" }
      );

    }

  }

  adapters.set(name, adapter);

  return adapter;

}

export function hasAdapter(name) {

  return adapters.has(name);

}

export function getProviders() {

  return [...adapters.keys()];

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

// --------------------------------------------------
// Error handling
// --------------------------------------------------

function handleError(error, provider, key) {

  const storageError =
    error instanceof StorageError
      ? error
      : new StorageError(
          error.message || "Storage operation failed.",
          {
            provider,
            key,
            cause: error
          }
        );

  emit(EVENTS.STORAGE_ERROR, {
    provider,
    key,
    code: storageError.code
  });

  throw storageError;

}

// --------------------------------------------------
// Read record
// --------------------------------------------------

export async function readRecord(
  key,
  {
    provider = "local",
    scope = "profile"
  } = {}
) {

  const fullKey = buildKey(key, scope);

  try {

    const adapter = getAdapter(provider);

    const record = await adapter.read(fullKey);

    if (record === null) {
      return null;
    }

    if (
      typeof record !== "object" ||
      !Object.hasOwn(record, "data") ||
      !Number.isInteger(record.schemaVersion)
    ) {

      throw new StorageError(
        "Invalid stored record.",
        {
          code: "INVALID_RECORD",
          provider,
          key: fullKey
        }
      );

    }

    return record;

  } catch (error) {

    return handleError(error, provider, fullKey);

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
    fallback = null
  } = {}
) {

  const record = await readRecord(key, {
    provider,
    scope
  });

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
    expectedRevision
  } = {}
) {

  const resolvedScope = resolveScope(scope);

  const fullKey = buildKey(
    key,
    resolvedScope
  );

  try {

    if (
      !Number.isInteger(schemaVersion) ||
      schemaVersion < 1
    ) {

      throw new StorageError(
        "Invalid schema version.",
        { code: "INVALID_SCHEMA_VERSION" }
      );

    }

    const serialized = JSON.stringify(data);

    if (serialized === undefined) {

      throw new StorageError(
        "Data must be JSON serializable.",
        { code: "INVALID_DATA" }
      );

    }

    const normalizedData =
      JSON.parse(serialized);

    const adapter = getAdapter(provider);

    const previous = await readRecord(key, {
      provider,
      scope: resolvedScope
    });

    const currentRevision =
      previous?.revision ?? 0;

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

    const now = new Date().toISOString();

    const record = {

      schemaVersion,

      revision: currentRevision + 1,

      scope: resolvedScope,

      createdAt: previous?.createdAt || now,

      updatedAt: now,

      data: normalizedData

    };

    await adapter.write(
      fullKey,
      record,
      { previous }
    );

    emit(EVENTS.DATA_SAVED, {
      provider,
      key,
      scope: resolvedScope,
      revision: record.revision
    });

    emit(EVENTS.DATA_CHANGED, {
      provider,
      key,
      scope: resolvedScope,
      action: "write"
    });

    return record;

  } catch (error) {

    return handleError(error, provider, fullKey);

  }

}

// --------------------------------------------------
// Remove data
// --------------------------------------------------

export async function remove(
  key,
  {
    provider = "local",
    scope = "profile",
    confirmed = false
  } = {}
) {

  const resolvedScope = resolveScope(scope);

  const fullKey = buildKey(
    key,
    resolvedScope
  );

  try {

    if (
      CONFIG.security.requireConfirmationForDelete &&
      confirmed !== true
    ) {

      throw new StorageError(
        "Deletion requires confirmation.",
        { code: "CONFIRMATION_REQUIRED" }
      );

    }

    const adapter = getAdapter(provider);

    await adapter.remove(fullKey);

    emit(EVENTS.DATA_DELETED, {
      provider,
      key,
      scope: resolvedScope
    });

    emit(EVENTS.DATA_CHANGED, {
      provider,
      key,
      scope: resolvedScope,
      action: "remove"
    });

    return true;

  } catch (error) {

    return handleError(error, provider, fullKey);

  }

}

// --------------------------------------------------
// Check existence
// --------------------------------------------------

export async function exists(key, options = {}) {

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

  const resolvedScope = resolveScope(scope);

  const fullPrefix = prefix
    ? `${resolvedScope}/${validateKey(prefix)}`
    : `${resolvedScope}/`;

  try {

    const adapter = getAdapter(provider);

    const keys = await adapter.list(fullPrefix);

    return keys

      .filter(key =>
        key.startsWith(`${resolvedScope}/`)
      )

      .map(key =>
        key.slice(resolvedScope.length + 1)
      );

  } catch (error) {

    return handleError(
      error,
      provider,
      fullPrefix
    );

  }

}

// --------------------------------------------------
// Register default provider
// --------------------------------------------------

if (CONFIG.storage.local.enabled) {

  registerAdapter("local", localAdapter);

}

// --------------------------------------------------
// Public interface
// --------------------------------------------------

export const storage = Object.freeze({

  read,
  readRecord,
  write,
  remove,
  exists,
  list,
  registerAdapter,
  hasAdapter,
  getProviders

});

export default storage;
