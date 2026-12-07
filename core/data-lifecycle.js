
// ==================================================
// DUAL. — Data Lifecycle
// Foundation 01.10
// Version: 1.0.0
// ==================================================

import CONFIG from "./config.js";
import registry from "./registry.js";

import {
  getActiveProfileId,
  isValidProfile
} from "./profiles.js";

import {
  EVENTS,
  emit
} from "./events.js";

export const DATA_LIFECYCLE_VERSION = "1.0.0";

export const DATA_STATES = Object.freeze({
  ACTIVE: "active",
  ARCHIVED: "archived",
  TRASHED: "trashed"
});

export const DATA_ACTIONS = Object.freeze({
  ARCHIVE: "archive",
  UNARCHIVE: "unarchive",
  TRASH: "trash",
  RESTORE: "restore",
  PURGE: "purge"
});

const TRANSITIONS = Object.freeze({
  archive: Object.freeze({
    from: DATA_STATES.ACTIVE,
    to: DATA_STATES.ARCHIVED
  }),
  unarchive: Object.freeze({
    from: DATA_STATES.ARCHIVED,
    to: DATA_STATES.ACTIVE
  }),
  trash: Object.freeze({
    from: DATA_STATES.ARCHIVED,
    to: DATA_STATES.TRASHED
  }),
  restore: Object.freeze({
    from: DATA_STATES.TRASHED,
    to: DATA_STATES.ARCHIVED
  })
});

const LOCK_NAME =
  `${CONFIG.storage.local.namespace}:data-lifecycle`;

const adapters = new Map();

let registryRevision = 0;
let pendingOperations = 0;

// ==================================================
// 01. ERRORS
// ==================================================

export class DataLifecycleError extends Error {
  constructor(
    message,
    code = "DATA_LIFECYCLE_ERROR",
    details = null
  ) {
    super(message);

    this.name = "DataLifecycleError";
    this.code = code;
    this.details = details;
  }
}

function fail(message, code, details = null) {
  throw new DataLifecycleError(
    message,
    code,
    details
  );
}

// ==================================================
// 02. VALIDATION
// ==================================================

function validateIdentifier(value, field) {
  if (
    typeof value !== "string" ||
    !/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}$/
      .test(value)
  ) {
    fail(
      `Invalid identifier: ${field}`,
      "INVALID_IDENTIFIER"
    );
  }

  return value;
}

function validateState(state) {
  if (!Object.values(DATA_STATES).includes(state)) {
    fail(
      "Invalid data lifecycle state.",
      "INVALID_STATE"
    );
  }

  return state;
}

function validateRevision(revision) {
  if (
    !Number.isSafeInteger(revision) ||
    revision < 1
  ) {
    fail(
      "A valid object revision is required.",
      "INVALID_REVISION"
    );
  }

  return revision;
}

function validateProfile(profileId) {
  if (!isValidProfile(profileId)) {
    fail(
      "Profile unavailable.",
      "PROFILE_UNAVAILABLE"
    );
  }

  return profileId;
}

function validateScope(scope) {
  if (
    scope !== "shared" &&
    scope !== "system" &&
    !isValidProfile(scope)
  ) {
    fail(
      "Invalid data scope.",
      "INVALID_SCOPE"
    );
  }

  return scope;
}

function createOperationId() {
  return `data-${crypto.randomUUID()}`;
}

// ==================================================
// 03. STABLE OBJECT REFERENCES
// ==================================================

export function createDataReference(value) {
  if (
    !value ||
    typeof value !== "object" ||
    Array.isArray(value)
  ) {
    fail(
      "Object reference is required.",
      "INVALID_REFERENCE"
    );
  }

  return Object.freeze({
    appId: validateIdentifier(
      value.appId,
      "appId"
    ),
    scope: validateScope(value.scope),
    type: validateIdentifier(
      value.type,
      "type"
    ),
    id: validateIdentifier(
      value.id,
      "id"
    )
  });
}

export function getReferenceKey(value) {
  const ref = createDataReference(value);

  return [
    ref.appId,
    ref.scope,
    ref.type,
    ref.id
  ].join("/");
}

function sameReference(a, b) {
  return (
    a.appId === b.appId &&
    a.scope === b.scope &&
    a.type === b.type &&
    a.id === b.id
  );
}

// ==================================================
// 04. OBJECT DESCRIPTORS
// ==================================================

function normalizeDescriptor(value, expectedRef = null) {
  if (
    !value ||
    typeof value !== "object" ||
    Array.isArray(value)
  ) {
    fail(
      "Invalid object descriptor.",
      "INVALID_DESCRIPTOR"
    );
  }

  const ref = createDataReference(value.ref);

  if (
    expectedRef &&
    !sameReference(ref, expectedRef)
  ) {
    fail(
      "Object identity mismatch.",
      "REFERENCE_MISMATCH"
    );
  }

  const state = validateState(value.state);
  const revision = validateRevision(value.revision);

  const lastOperationId =
    value.lastOperationId == null
      ? null
      : validateIdentifier(
          value.lastOperationId,
          "lastOperationId"
        );

  const previousState =
    value.previousState == null
      ? null
      : validateState(value.previousState);

  return Object.freeze({
    ref,
    state,
    revision,

    title:
      typeof value.title === "string" &&
      value.title.trim()
        ? value.title.trim()
        : ref.id,

    createdAt: value.createdAt ?? null,
    updatedAt: value.updatedAt ?? null,
    archivedAt: value.archivedAt ?? null,
    trashedAt: value.trashedAt ?? null,

    lastOperationId,
    previousState
  });
}

// ==================================================
// 05. APPLICATION DECLARATIONS
// ==================================================

function getApplication(appId) {
  const app = registry.getApp(appId);

  if (!app) {
    fail(
      `Application not registered: ${appId}`,
      "APP_NOT_FOUND"
    );
  }

  return app;
}

function isParticipant(app) {
  return app.data?.lifecycle === true;
}

function hasProfileAccess(app, profileId) {
  return (
    isValidProfile(profileId) &&
    (
      app.profiles.includes("*") ||
      app.profiles.includes(profileId)
    )
  );
}

function canAccessScope(
  adapter,
  scope,
  profileId
) {
  const app = getApplication(adapter.appId);

  if (!hasProfileAccess(app, profileId)) {
    return false;
  }

  if (!adapter.scopes.includes(scope)) {
    return false;
  }

  if (
    scope === "shared" ||
    scope === "system"
  ) {
    return true;
  }

  return scope === profileId;
}

function assertAccess(
  adapter,
  ref,
  profileId
) {
  validateProfile(profileId);

  if (
    !canAccessScope(
      adapter,
      ref.scope,
      profileId
    )
  ) {
    fail(
      "Object is unavailable for this profile.",
      "DATA_ACCESS_DENIED"
    );
  }
}

// ==================================================
// 06. ADAPTER REGISTRATION
// ==================================================

export function registerDataAdapter(
  appId,
  definition
) {
  validateIdentifier(appId, "appId");

  const app = getApplication(appId);

  if (!isParticipant(app)) {
    fail(
      "Application must declare data.lifecycle.",
      "LIFECYCLE_NOT_DECLARED"
    );
  }

  if (adapters.has(appId)) {
    fail(
      "Application data adapter already registered.",
      "DUPLICATE_ADAPTER"
    );
  }

  if (
    !definition ||
    typeof definition !== "object"
  ) {
    fail(
      "Data adapter is required.",
      "INVALID_ADAPTER"
    );
  }

  const required = [
    "get",
    "list",
    "transition",
    "purge",
    "findReferences"
  ];

  for (const method of required) {
    if (
      typeof definition[method] !== "function"
    ) {
      fail(
        `Adapter must implement ${method}().`,
        "INVALID_ADAPTER"
      );
    }
  }

  if (
    !Array.isArray(definition.scopes) ||
    definition.scopes.length === 0
  ) {
    fail(
      "Adapter must declare data scopes.",
      "INVALID_ADAPTER_SCOPES"
    );
  }

  const scopes = [
    ...new Set(
      definition.scopes.map(validateScope)
    )
  ];

  for (const scope of scopes) {
    if (
      scope !== "shared" &&
      scope !== "system" &&
      !hasProfileAccess(app, scope)
    ) {
      fail(
        "Adapter scope is not allowed by manifest.",
        "INVALID_ADAPTER_SCOPES"
      );
    }
  }

  const adapter = Object.freeze({
    appId,
    scopes: Object.freeze(scopes),

    get: definition.get.bind(definition),
    list: definition.list.bind(definition),

    transition:
      definition.transition.bind(definition),

    purge:
      definition.purge.bind(definition),

    findReferences:
      definition.findReferences.bind(definition)
  });

  adapters.set(appId, adapter);

  registryRevision++;

  return () => {
    if (pendingOperations > 0) {
      fail(
        "Data operations are in progress.",
        "OPERATIONS_PENDING"
      );
    }

    if (adapters.get(appId) !== adapter) {
      return false;
    }

    adapters.delete(appId);

    registryRevision++;

    return true;
  };
}

function requireAdapter(appId) {
  const adapter = adapters.get(appId);

  if (!adapter) {
    fail(
      `Data adapter unavailable: ${appId}`,
      "ADAPTER_UNAVAILABLE"
    );
  }

  return adapter;
}

// ==================================================
// 07. CROSS-TAB MUTATION COORDINATION
// ==================================================

export function isMutationLockAvailable() {
  return (
    typeof globalThis.navigator?.locks?.request
      === "function"
  );
}

// All managed object mutations, including creation,
// editing and changes to references, must use this
// coordination contract.
//
// Adapter callbacks execute inside the lock and
// must not acquire this lifecycle lock again.

export async function withDataMutation(operation) {
  if (typeof operation !== "function") {
    fail(
      "Mutation callback is required.",
      "INVALID_OPERATION"
    );
  }

  if (!isMutationLockAvailable()) {
    fail(
      "Safe data coordination is unavailable.",
      "DATA_LOCK_UNAVAILABLE"
    );
  }

  pendingOperations++;

  try {
    return await navigator.locks.request(
      LOCK_NAME,
      { mode: "exclusive" },
      () => operation()
    );
  } finally {
    pendingOperations--;
  }
}

// ==================================================
// 08. OBJECT LOOKUP
// ==================================================

async function readDescriptor(adapter, ref) {
  const result = await adapter.get(ref);

  if (result === null) {
    return null;
  }

  return normalizeDescriptor(result, ref);
}

export async function getDataObject(
  reference,
  {
    profileId = getActiveProfileId()
  } = {}
) {
  const ref = createDataReference(reference);
  const adapter = requireAdapter(ref.appId);

  assertAccess(
    adapter,
    ref,
    profileId
  );

  return readDescriptor(adapter, ref);
}

async function requireObject(adapter, ref) {
  const descriptor =
    await readDescriptor(adapter, ref);

  if (!descriptor) {
    fail(
      "Object not found.",
      "OBJECT_NOT_FOUND"
    );
  }

  return descriptor;
}

function assertRevision(current, expected) {
  if (current.revision !== expected) {
    fail(
      "Object revision conflict.",
      "REVISION_CONFLICT",
      {
        expected,
        actual: current.revision
      }
    );
  }
}

// ==================================================
// 09. OBJECT LISTING
// ==================================================

export async function listDataObjects({
  appId = null,
  state = DATA_STATES.ACTIVE,
  profileId = getActiveProfileId()
} = {}) {
  validateProfile(profileId);
  validateState(state);

  if (
    appId === null &&
    state !== DATA_STATES.TRASHED
  ) {
    fail(
      "Application ID is required.",
      "APPLICATION_REQUIRED"
    );
  }

  if (appId !== null) {
    const app = getApplication(appId);

    if (!hasProfileAccess(app, profileId)) {
      fail(
        "Application data is unavailable.",
        "DATA_ACCESS_DENIED"
      );
    }
  }

  const participants = registry
    .getAllApps()
    .filter(app =>
      isParticipant(app) &&
      hasProfileAccess(app, profileId) &&
      (
        appId === null ||
        app.id === appId
      )
    );

  const items = [];
  const errors = [];
  const seen = new Set();

  for (const app of participants) {
    const adapter = adapters.get(app.id);

    if (!adapter) {
      errors.push({
        appId: app.id,
        code: "ADAPTER_UNAVAILABLE"
      });

      continue;
    }

    for (const scope of adapter.scopes) {
      if (
        !canAccessScope(
          adapter,
          scope,
          profileId
        )
      ) {
        continue;
      }

      try {
        const values = await adapter.list({
          scope,
          state
        });

        if (!Array.isArray(values)) {
          fail(
            "Invalid adapter list.",
            "INVALID_ADAPTER_RESPONSE"
          );
        }

        const batch = values.map(value => {
          const item =
            normalizeDescriptor(value);

          if (
            item.ref.appId !== app.id ||
            item.ref.scope !== scope ||
            item.state !== state
          ) {
            fail(
              "Unexpected object in adapter list.",
              "INVALID_ADAPTER_RESPONSE"
            );
          }

          return item;
        });

        const batchKeys = new Set();

        for (const item of batch) {
          const key =
            getReferenceKey(item.ref);

          if (
            seen.has(key) ||
            batchKeys.has(key)
          ) {
            fail(
              "Duplicate object reference.",
              "DUPLICATE_REFERENCE"
            );
          }

          batchKeys.add(key);
        }

        for (const item of batch) {
          seen.add(
            getReferenceKey(item.ref)
          );

          items.push(item);
        }

      } catch (error) {
        errors.push({
          appId: app.id,
          scope,
          code:
            error.code ||
            "ADAPTER_LIST_FAILED"
        });
      }
    }
  }

  items.sort((a, b) =>
    getReferenceKey(a.ref).localeCompare(
      getReferenceKey(b.ref)
    )
  );

  return {
    state,
    profileId,
    complete: errors.length === 0,
    items,
    errors
  };
}

// ==================================================
// 10. CHANGE EVENTS
// ==================================================

function notifyTransition({
  ref,
  from,
  to,
  operationId,
  revision
}) {
  const detail = Object.freeze({
    ref,
    from,
    to,
    operationId,
    revision,
    timestamp: new Date().toISOString()
  });

  if (
    from === DATA_STATES.ARCHIVED ||
    to === DATA_STATES.ARCHIVED
  ) {
    emit(EVENTS.ARCHIVE_CHANGED, detail);
  }

  if (
    from === DATA_STATES.TRASHED ||
    to === DATA_STATES.TRASHED
  ) {
    emit(EVENTS.TRASH_CHANGED, detail);
  }
}

// ==================================================
// 11. SAFE STATE TRANSITIONS
// ==================================================

export async function transitionDataObject(
  reference,
  action,
  {
    profileId = getActiveProfileId(),
    expectedRevision,
    operationId = createOperationId(),
    confirmed = false
  } = {}
) {
  const ref = createDataReference(reference);

  const revision =
    validateRevision(expectedRevision);

  validateIdentifier(
    operationId,
    "operationId"
  );

  if (!Object.hasOwn(TRANSITIONS, action)) {
    fail(
      "Unsupported lifecycle action.",
      "INVALID_ACTION"
    );
  }

  if (
    action === DATA_ACTIONS.TRASH &&
    confirmed !== true
  ) {
    fail(
      "Moving to trash requires confirmation.",
      "CONFIRMATION_REQUIRED"
    );
  }

  const rule = TRANSITIONS[action];

  return withDataMutation(async () => {
    const adapter = requireAdapter(ref.appId);

    assertAccess(
      adapter,
      ref,
      profileId
    );

    const current =
      await requireObject(adapter, ref);

    // Retry of an already committed transition.

    if (
      current.lastOperationId === operationId &&
      current.previousState === rule.from &&
      current.state === rule.to &&
      current.revision === revision + 1
    ) {
      return current;
    }

    assertRevision(current, revision);

    if (current.state !== rule.from) {
      fail(
        "Invalid lifecycle transition.",
        "INVALID_TRANSITION",
        {
          action,
          actual: current.state,
          required: rule.from
        }
      );
    }

    await adapter.transition({
      ref,
      action,
      from: rule.from,
      to: rule.to,
      expectedRevision: revision,
      operationId
    });

    // Never trust an unverified adapter response.

    const saved =
      await requireObject(adapter, ref);

    if (
      saved.state !== rule.to ||
      saved.revision !== revision + 1 ||
      saved.lastOperationId !== operationId ||
      saved.previousState !== rule.from
    ) {
      fail(
        "Lifecycle transition could not be verified.",
        "TRANSITION_VERIFICATION_FAILED"
      );
    }

    notifyTransition({
      ref,
      from: rule.from,
      to: rule.to,
      operationId,
      revision: saved.revision
    });

    return saved;
  });
}

// ==================================================
// 12. ARCHIVE OPERATIONS
// ==================================================

export function archiveDataObject(
  reference,
  options = {}
) {
  return transitionDataObject(
    reference,
    DATA_ACTIONS.ARCHIVE,
    options
  );
}

export function unarchiveDataObject(
  reference,
  options = {}
) {
  return transitionDataObject(
    reference,
    DATA_ACTIONS.UNARCHIVE,
    options
  );
}

export function moveDataObjectToTrash(
  reference,
  options = {}
) {
  return transitionDataObject(
    reference,
    DATA_ACTIONS.TRASH,
    options
  );
}

export function restoreDataObjectFromTrash(
  reference,
  options = {}
) {
  return transitionDataObject(
    reference,
    DATA_ACTIONS.RESTORE,
    options
  );
}

// ==================================================
// 13. DEPENDENCY INSPECTION
// ==================================================

async function inspectReferences(target) {
  const participants =
    registry.getAllApps().filter(isParticipant);

  const references = [];
  const errors = [];
  const checked = [];

  const initialRevision = registryRevision;

  const initialAppRevision =
    registry.getRegistryRevision();

  // Check every declared participant, not only
  // applications visible in the active profile.

  for (const app of participants) {
    const adapter = adapters.get(app.id);

    if (!adapter) {
      errors.push({
        appId: app.id,
        code: "ADAPTER_UNAVAILABLE"
      });

      continue;
    }

    try {
      const result =
        await adapter.findReferences(target);

      if (
        result?.complete !== true ||
        !Array.isArray(result.references)
      ) {
        fail(
          "Dependency inspection is incomplete.",
          "INCOMPLETE_DEPENDENCY_CHECK"
        );
      }

      const batch = result.references.map(value => {
        const ref =
          createDataReference(value.ref);

        if (
          ref.appId !== app.id ||
          !adapter.scopes.includes(ref.scope)
        ) {
          fail(
            "Invalid dependency owner.",
            "INVALID_DEPENDENCY_REFERENCE"
          );
        }

        return {
          ref,
          relation:
            typeof value.relation === "string"
              ? value.relation
              : "reference"
        };
      });

      references.push(...batch);

      checked.push(app.id);

    } catch (error) {
      errors.push({
        appId: app.id,
        code:
          error.code ||
          "DEPENDENCY_CHECK_FAILED"
      });
    }
  }

  if (
    initialRevision !== registryRevision ||
    initialAppRevision !==
      registry.getRegistryRevision()
  ) {
    errors.push({
      code: "REGISTRY_CHANGED"
    });
  }

  const complete = errors.length === 0;

  return {
    complete,
    canDelete:
      complete && references.length === 0,

    references,
    checked,
    errors
  };
}

export async function inspectDataDependencies(
  reference,
  {
    profileId = getActiveProfileId()
  } = {}
) {
  const ref = createDataReference(reference);
  const adapter = requireAdapter(ref.appId);

  assertAccess(adapter, ref, profileId);

  return withDataMutation(async () => {
    await requireObject(adapter, ref);

    const result =
      await inspectReferences(ref);

    // Do not expose private references from
    // another profile in the current interface.

    const visibleReferences =
      result.references.filter(item => {
        const owner =
          adapters.get(item.ref.appId);

        return owner &&
          canAccessScope(
            owner,
            item.ref.scope,
            profileId
          );
      });

    return {
      complete: result.complete,
      canDelete: result.canDelete,
      referenceCount: result.references.length,
      references: visibleReferences,

      restrictedReferenceCount:
        result.references.length -
        visibleReferences.length,

      checkedApplications:
        result.checked.length,

      errors: result.errors.map(
        error => ({
          code: error.code
        })
      )
    };
  });
}

// ==================================================
// 14. PERMANENT DELETION
// ==================================================

export async function purgeDataObject(
  reference,
  {
    profileId = getActiveProfileId(),
    expectedRevision,
    operationId = createOperationId(),
    confirmed = false
  } = {}
) {
  if (confirmed !== true) {
    fail(
      "Permanent deletion requires confirmation.",
      "CONFIRMATION_REQUIRED"
    );
  }

  const ref = createDataReference(reference);

  const revision =
    validateRevision(expectedRevision);

  validateIdentifier(
    operationId,
    "operationId"
  );

  return withDataMutation(async () => {
    const adapter = requireAdapter(ref.appId);

    assertAccess(
      adapter,
      ref,
      profileId
    );

    const current =
      await requireObject(adapter, ref);

    assertRevision(current, revision);

    if (current.state !== DATA_STATES.TRASHED) {
      fail(
        "Only trashed objects can be deleted.",
        "INVALID_TRANSITION"
      );
    }

    const dependencies =
      await inspectReferences(ref);

    if (!dependencies.complete) {
      fail(
        "Dependency verification is incomplete.",
        "DEPENDENCY_CHECK_INCOMPLETE"
      );
    }

    if (dependencies.references.length > 0) {
      fail(
        "Object is used by other records.",
        "OBJECT_IN_USE",
        {
          referenceCount:
            dependencies.references.length
        }
      );
    }

    // Dependency inspection and deletion run
    // under the same shared mutation lock.

    const latest =
      await requireObject(adapter, ref);

    assertRevision(latest, revision);

    if (latest.state !== DATA_STATES.TRASHED) {
      fail(
        "Object state has changed.",
        "INVALID_TRANSITION"
      );
    }

    await adapter.purge({
      ref,
      expectedRevision: revision,
      operationId,
      confirmed: true
    });

    const remaining =
      await readDescriptor(adapter, ref);

    if (remaining !== null) {
      fail(
        "Permanent deletion could not be verified.",
        "PURGE_VERIFICATION_FAILED"
      );
    }

    notifyTransition({
      ref,
      from: DATA_STATES.TRASHED,
      to: null,
      operationId,
      revision
    });

    return {
      ref,
      operationId,
      deleted: true
    };
  });
}

// ==================================================
// 15. DIAGNOSTICS
// ==================================================

export function getDataLifecycleDiagnostics() {
  const participants =
    registry.getAllApps().filter(isParticipant);

  const missingAdapters = participants
    .filter(app => !adapters.has(app.id))
    .map(app => app.id);

  return {
    version: DATA_LIFECYCLE_VERSION,

    registryRevision,
    pendingOperations,

    declaredApplications:
      participants.length,

    registeredAdapters:
      adapters.size,

    missingAdapters,

    dependencyCoverage:
      missingAdapters.length === 0,

    coordination: {
      crossTabLockAvailable:
        isMutationLockAvailable(),

      lockScope: "managed-data",

      requireLockForMutation: true,

      crossDeviceCoordination: false
    },

    policy: {
      independentApplicationArchives: true,
      systemArchive: false,
      unifiedTrash: true,

      preserveStableReferences: true,

      restoreTrashToArchive: true,

      allowDirectActiveDeletion: false,
      requireTrashConfirmation: true,
      requirePurgeConfirmation: true,
      requireDependencyCheck: true,

      automaticPurge: false,

      physicalStorageOwnedByAdapter: true,
      atomicPersistenceOwnedByAdapter: true
    }
  };
}

// ==================================================
// 16. PUBLIC API
// ==================================================

export const dataLifecycle = Object.freeze({
  version: DATA_LIFECYCLE_VERSION,

  states: DATA_STATES,
  actions: DATA_ACTIONS,

  createReference: createDataReference,
  getReferenceKey,
  createOperationId,

  registerAdapter: registerDataAdapter,

  withMutation: withDataMutation,
  isLockAvailable: isMutationLockAvailable,

  getObject: getDataObject,
  list: listDataObjects,

  transition: transitionDataObject,

  archive: archiveDataObject,
  unarchive: unarchiveDataObject,

  moveToTrash: moveDataObjectToTrash,
  restoreFromTrash: restoreDataObjectFromTrash,

  inspectDependencies: inspectDataDependencies,
  purge: purgeDataObject,

  getDiagnostics: getDataLifecycleDiagnostics
});

export default dataLifecycle;
