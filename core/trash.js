
// ==================================================
// DUAL. — System Trash
// Foundation 01.10
// Version: 1.0.0
// ==================================================

import dataLifecycle from "./data-lifecycle.js";
import registry from "./registry.js";

import {
  getActiveProfileId
} from "./profiles.js";

import {
  EVENTS,
  on
} from "./events.js";

export const TRASH_VERSION = "1.0.0";

// ==================================================
// 01. ERRORS
// ==================================================

export class TrashError extends Error {
  constructor(message, code = "TRASH_ERROR") {
    super(message);

    this.name = "TrashError";
    this.code = code;
  }
}

function fail(message, code) {
  throw new TrashError(message, code);
}

// ==================================================
// 02. UTILITIES
// ==================================================

function normalizeSearch(value) {
  return String(value ?? "")
    .normalize("NFKC")
    .trim()
    .toLocaleLowerCase("ru-RU");
}

function timestamp(value) {
  const result = Date.parse(value);

  return Number.isFinite(result)
    ? result
    : 0;
}

function describeObject(item) {
  const app = registry.getApp(
    item.ref.appId
  );

  return {
    ...item,

    applicationName:
      app?.name || item.ref.appId,

    applicationIcon:
      app?.icon || "archive",

    referenceKey:
      dataLifecycle.getReferenceKey(
        item.ref
      )
  };
}

function matchesSearch(item, query) {
  if (!query) return true;

  const searchable = normalizeSearch([
    item.title,
    item.applicationName,
    item.ref.appId,
    item.ref.type,
    item.ref.id
  ].join(" "));

  return query
    .split(/\s+/)
    .every(term =>
      searchable.includes(term)
    );
}

function assertConfirmation(confirmed) {
  if (confirmed !== true) {
    fail(
      "Требуется подтверждение удаления.",
      "CONFIRMATION_REQUIRED"
    );
  }
}

// ==================================================
// 03. TRASH LIST
// ==================================================

export async function listTrash({
  profileId = getActiveProfileId(),
  appId = null,
  type = null,
  search = ""
} = {}) {
  const result = await dataLifecycle.list({
    profileId,
    state: dataLifecycle.states.TRASHED
  });

  const query = normalizeSearch(search);

  const items = result.items
    .map(describeObject)
    .filter(item =>
      (
        appId === null ||
        item.ref.appId === appId
      ) &&
      (
        type === null ||
        item.ref.type === type
      ) &&
      matchesSearch(item, query)
    )
    .sort((a, b) =>
      timestamp(b.trashedAt) -
      timestamp(a.trashedAt) ||

      a.referenceKey.localeCompare(
        b.referenceKey
      )
    );

  return {
    profileId,

    complete: result.complete,

    total: result.items.length,

    filteredTotal: items.length,

    items,

    errors: result.errors
  };
}

// ==================================================
// 04. TRASH OBJECT
// ==================================================

export async function getTrashObject(
  reference,
  {
    profileId = getActiveProfileId()
  } = {}
) {
  const item = await dataLifecycle.getObject(
    reference,
    { profileId }
  );

  if (
    !item ||
    item.state !==
      dataLifecycle.states.TRASHED
  ) {
    return null;
  }

  return describeObject(item);
}

// ==================================================
// 05. TRASH SUMMARY
// ==================================================

export async function getTrashSummary({
  profileId = getActiveProfileId()
} = {}) {
  const result = await listTrash({
    profileId
  });

  const applications = new Map();

  for (const item of result.items) {
    const appId = item.ref.appId;

    if (!applications.has(appId)) {
      applications.set(appId, {
        appId,

        name: item.applicationName,

        icon: item.applicationIcon,

        count: 0
      });
    }

    applications.get(appId).count++;
  }

  return {
    profileId,

    total: result.total,

    complete: result.complete,

    applications: [
      ...applications.values()
    ].sort((a, b) =>
      a.name.localeCompare(b.name, "ru")
    ),

    errors: result.errors
  };
}

// ==================================================
// 06. RESTORE
// ==================================================

export async function restoreTrashObject(
  reference,
  {
    profileId = getActiveProfileId(),
    expectedRevision,
    operationId =
      dataLifecycle.createOperationId()
  } = {}
) {
  // The original application remains the owner.
  // Restored objects return to its archive.

  const restored =
    await dataLifecycle.restoreFromTrash(
      reference,
      {
        profileId,
        expectedRevision,
        operationId
      }
    );

  return describeObject(restored);
}

// ==================================================
// 07. DELETION PREVIEW
// ==================================================

export async function inspectTrashDeletion(
  reference,
  {
    profileId = getActiveProfileId()
  } = {}
) {
  const item = await getTrashObject(
    reference,
    { profileId }
  );

  if (!item) {
    fail(
      "Объект отсутствует в корзине.",
      "TRASH_OBJECT_NOT_FOUND"
    );
  }

  const dependencies =
    await dataLifecycle.inspectDependencies(
      item.ref,
      { profileId }
    );

  return {
    item,

    expectedRevision: item.revision,

    complete: dependencies.complete,

    canDelete: dependencies.canDelete,

    referenceCount:
      dependencies.referenceCount,

    references:
      dependencies.references,

    restrictedReferenceCount:
      dependencies.restrictedReferenceCount,

    checkedApplications:
      dependencies.checkedApplications,

    errors: dependencies.errors
  };
}

// ==================================================
// 08. PERMANENT DELETION
// ==================================================

export async function deleteTrashObject(
  reference,
  {
    profileId = getActiveProfileId(),
    expectedRevision,
    operationId =
      dataLifecycle.createOperationId(),
    confirmed = false
  } = {}
) {
  assertConfirmation(confirmed);

  // A previous inspection is not authorization.
  // The lifecycle service checks state, revision
  // and dependencies again under its mutation lock.

  return dataLifecycle.purge(
    reference,
    {
      profileId,
      expectedRevision,
      operationId,
      confirmed: true
    }
  );
}

// ==================================================
// 09. CHANGE SUBSCRIPTIONS
// ==================================================

export function subscribeTrash(
  listener,
  options = {}
) {
  if (typeof listener !== "function") {
    fail(
      "Invalid trash listener.",
      "INVALID_LISTENER"
    );
  }

  return on(
    EVENTS.TRASH_CHANGED,
    listener,
    options
  );
}

// ==================================================
// 10. DIAGNOSTICS
// ==================================================

export async function getTrashDiagnostics({
  profileId = getActiveProfileId()
} = {}) {
  const summary = await getTrashSummary({
    profileId
  });

  return {
    version: TRASH_VERSION,

    profileId,

    total: summary.total,

    complete: summary.complete,

    applications: summary.applications,

    errors: summary.errors,

    lifecycle:
      dataLifecycle.getDiagnostics(),

    policy: {
      independentStorage: false,

      unifiedTrash: true,

      applicationOwnershipPreserved: true,

      profileAccessChecked: true,

      restoreToOriginalArchive: true,

      requireExpectedRevision: true,

      requireDeleteConfirmation: true,

      dependencyCheckBeforeDeletion: true,

      recheckDependenciesOnDeletion: true,

      automaticCleanup: false,

      bulkDeletion: false
    }
  };
}

// ==================================================
// 11. PUBLIC API
// ==================================================

export const trash = Object.freeze({
  version: TRASH_VERSION,

  list: listTrash,

  get: getTrashObject,

  getSummary: getTrashSummary,

  restore: restoreTrashObject,

  inspectDeletion: inspectTrashDeletion,

  remove: deleteTrashObject,

  subscribe: subscribeTrash,

  getDiagnostics: getTrashDiagnostics
});

export default trash;
