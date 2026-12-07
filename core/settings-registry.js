
// ==================================================
// DUAL. — Settings Registry
// Foundation 01.9
// Version: 1.0.0
// ==================================================

import registry from "./registry.js";

import {
  getActiveProfileId,
  isValidProfile
} from "./profiles.js";

export const SETTINGS_REGISTRY_VERSION = "1.0.0";

export const SETTINGS_TYPES = Object.freeze({
  TOGGLE: "toggle",
  SELECT: "select",
  NUMBER: "number",
  TEXT: "text",
  ACTION: "action",
  INFORMATION: "information",
  CUSTOM: "custom"
});

export const SETTINGS_SCOPES = Object.freeze({
  SYSTEM: "system",
  PROFILE: "profile",
  APPLICATION: "application"
});

// ==================================================
// 01. GROUPS
// ==================================================

const GROUPS = Object.freeze([

  Object.freeze({
    id: "system",
    name: "Система",
    order: 10
  }),

  Object.freeze({
    id: "workspace",
    name: "Рабочее пространство",
    order: 20
  }),

  Object.freeze({
    id: "data",
    name: "Данные",
    order: 30
  }),

  Object.freeze({
    id: "dual",
    name: "DUAL.",
    order: 40
  })

]);

// ==================================================
// 02. REGISTRY STATE
// ==================================================

const sections = new Map();
const listeners = new Set();
const pendingOperations = new Map();
const applicationModules = new Map();

let revision = 0;

// ==================================================
// 03. ERRORS AND VALIDATION
// ==================================================

export class SettingsError extends Error {

  constructor(message, code = "SETTINGS_ERROR") {
    super(message);

    this.name = "SettingsError";
    this.code = code;
  }

}

function fail(message, code) {
  throw new SettingsError(message, code);
}

function clone(value) {
  return structuredClone(value);
}

function validateId(value) {

  if (
    typeof value !== "string" ||
    !/^[a-z][a-z0-9-]*$/.test(value)
  ) {
    fail(
      `Invalid settings ID: ${value}`,
      "INVALID_ID"
    );
  }

  return value;

}

function normalizeText(value, fallback = "") {

  const text = value ?? fallback;

  if (typeof text !== "string") {
    fail(
      "Invalid settings text.",
      "INVALID_TEXT"
    );
  }

  return text.trim();

}

function normalizeKeywords(value = []) {

  if (
    !Array.isArray(value) ||
    value.some(item => typeof item !== "string")
  ) {
    fail(
      "Invalid settings keywords.",
      "INVALID_KEYWORDS"
    );
  }

  return Object.freeze([
    ...new Set(value.map(item => item.trim()))
  ]);

}

function normalizeOrder(value) {
  return Number.isFinite(value) ? value : 100;
}

function normalizeCallback(value, name) {

  if (value == null) {
    return null;
  }

  if (typeof value !== "function") {
    fail(
      `Invalid settings callback: ${name}`,
      "INVALID_CALLBACK"
    );
  }

  return value;

}

// ==================================================
// 04. CONTEXT AND ACCESS
// ==================================================

function createContext({
  profileId = getActiveProfileId(),
  appId = null
} = {}) {

  if (!isValidProfile(profileId)) {
    fail(
      `Profile unavailable: ${profileId}`,
      "PROFILE_UNAVAILABLE"
    );
  }

  if (
    appId !== null &&
    !registry.canOpenApp(appId, profileId)
  ) {
    fail(
      `Application unavailable: ${appId}`,
      "APP_UNAVAILABLE"
    );
  }

  return Object.freeze({
    profileId,
    appId
  });

}

function isSectionAvailable(section, profileId) {

  if (!isValidProfile(profileId)) {
    return false;
  }

  if (
    section.appId &&
    !registry.canOpenApp(section.appId, profileId)
  ) {
    return false;
  }

  const context = createContext({
    profileId,
    appId: section.appId
  });

  return section.available
    ? section.available(context) === true
    : true;

}

function isSettingAvailable(setting, context) {

  return setting.available
    ? setting.available(context) === true
    : true;

}

function isSettingEnabled(setting, context) {

  return setting.enabled
    ? setting.enabled(context) === true
    : true;

}

// ==================================================
// 05. OPTION NORMALIZATION
// ==================================================

function normalizeOptions(values) {

  if (!Array.isArray(values) || !values.length) {
    fail(
      "Select settings require options.",
      "INVALID_OPTIONS"
    );
  }

  const seen = new Set();

  return Object.freeze(values.map(item => {

    if (!item || typeof item !== "object") {
      fail(
        "Invalid settings option.",
        "INVALID_OPTION"
      );
    }

    const value = item.value;

    if (
      !["string", "number", "boolean"]
        .includes(typeof value) ||
      (
        typeof value === "number" &&
        !Number.isFinite(value)
      )
    ) {
      fail(
        "Invalid settings option value.",
        "INVALID_OPTION"
      );
    }

    if (seen.has(value)) {
      fail(
        "Duplicate settings option.",
        "DUPLICATE_OPTION"
      );
    }

    seen.add(value);

    const label = normalizeText(
      item.label,
      String(value)
    );

    if (!label) {
      fail(
        "Settings option label is required.",
        "INVALID_OPTION"
      );
    }

    return Object.freeze({
      value,
      label
    });

  }));

}

// ==================================================
// 06. SETTING DEFINITIONS
// ==================================================

function normalizeSetting(input) {

  if (!input || typeof input !== "object") {
    fail(
      "Settings definition is required.",
      "INVALID_SETTING"
    );
  }

  const id = validateId(input.id);

  const name = normalizeText(input.name);

  if (!name) {
    fail(
      "Setting name is required.",
      "INVALID_NAME"
    );
  }

  const type = input.type;

  if (!Object.values(SETTINGS_TYPES).includes(type)) {
    fail(
      `Unknown setting type: ${type}`,
      "INVALID_TYPE"
    );
  }

  const get = normalizeCallback(input.get, "get");
  const set = normalizeCallback(input.set, "set");
  const run = normalizeCallback(input.run, "run");
  const mount = normalizeCallback(input.mount, "mount");

  const valueTypes = [
    SETTINGS_TYPES.TOGGLE,
    SETTINGS_TYPES.SELECT,
    SETTINGS_TYPES.NUMBER,
    SETTINGS_TYPES.TEXT
  ];

  if (valueTypes.includes(type) && (!get || !set)) {
    fail(
      "Editable settings require get and set callbacks.",
      "CALLBACK_REQUIRED"
    );
  }

  if (type === SETTINGS_TYPES.INFORMATION && !get) {
    fail(
      "Information settings require a getter.",
      "CALLBACK_REQUIRED"
    );
  }

  if (type === SETTINGS_TYPES.ACTION && !run) {
    fail(
      "Action settings require a callback.",
      "CALLBACK_REQUIRED"
    );
  }

  if (type === SETTINGS_TYPES.CUSTOM && !mount) {
    fail(
      "Custom settings require a mount callback.",
      "CALLBACK_REQUIRED"
    );
  }

  let options = null;

  if (type === SETTINGS_TYPES.SELECT) {
    options = normalizeOptions(input.options);
  }

  const min = input.min ?? null;
  const max = input.max ?? null;
  const step = input.step ?? null;
  const maxLength = input.maxLength ?? null;

  if (type === SETTINGS_TYPES.NUMBER) {

    for (const value of [min, max, step]) {
      if (value !== null && !Number.isFinite(value)) {
        fail(
          "Invalid numeric constraint.",
          "INVALID_CONSTRAINT"
        );
      }
    }

    if (
      min !== null &&
      max !== null &&
      min > max
    ) {
      fail(
        "Invalid numeric range.",
        "INVALID_CONSTRAINT"
      );
    }

    if (step !== null && step <= 0) {
      fail(
        "Numeric step must be positive.",
        "INVALID_CONSTRAINT"
      );
    }

  }

  if (
    maxLength !== null &&
    (
      !Number.isSafeInteger(maxLength) ||
      maxLength < 1
    )
  ) {
    fail(
      "Invalid maximum text length.",
      "INVALID_CONSTRAINT"
    );
  }

  return Object.freeze({

    id,
    name,
    type,

    description: normalizeText(input.description),
    keywords: normalizeKeywords(input.keywords),
    order: normalizeOrder(input.order),

    options,
    min,
    max,
    step,
    maxLength,

    placeholder: normalizeText(input.placeholder),
    unit: normalizeText(input.unit),

    confirmation: normalizeText(input.confirmation),

    get,
    set,
    run,
    mount,

    validate: normalizeCallback(
      input.validate,
      "validate"
    ),

    available: normalizeCallback(
      input.available,
      "available"
    ),

    enabled: normalizeCallback(
      input.enabled,
      "enabled"
    )

  });

}

// ==================================================
// 07. SECTION DEFINITIONS
// ==================================================

function normalizeSection(input, appId = null) {

  if (!input || typeof input !== "object") {
    fail(
      "Settings section is required.",
      "INVALID_SECTION"
    );
  }

  const id = validateId(input.id);

  const name = normalizeText(input.name);

  if (!name) {
    fail(
      "Settings section name is required.",
      "INVALID_NAME"
    );
  }

  const group = appId
    ? "workspace"
    : input.group || "system";

  if (!GROUPS.some(item => item.id === group)) {
    fail(
      `Unknown settings group: ${group}`,
      "INVALID_GROUP"
    );
  }

  const scope = appId
    ? SETTINGS_SCOPES.APPLICATION
    : input.scope || SETTINGS_SCOPES.SYSTEM;

  if (
    !Object.values(SETTINGS_SCOPES).includes(scope) ||
    (
      !appId &&
      scope === SETTINGS_SCOPES.APPLICATION
    )
  ) {
    fail(
      "Invalid settings scope.",
      "INVALID_SCOPE"
    );
  }

  if (!Array.isArray(input.settings)) {
    fail(
      "Settings section must define its settings.",
      "INVALID_SETTINGS"
    );
  }

  const items = input.settings.map(normalizeSetting);

  const ids = new Set();

  for (const item of items) {

    if (ids.has(item.id)) {
      fail(
        `Duplicate setting: ${item.id}`,
        "DUPLICATE_SETTING"
      );
    }

    ids.add(item.id);

  }

  items.sort((a, b) =>
    a.order - b.order ||
    a.id.localeCompare(b.id)
  );

  return Object.freeze({

    id: appId ? `${appId}:${id}` : id,

    localId: id,

    appId,
    name,
    group,
    scope,

    icon: normalizeText(input.icon, "settings"),

    description: normalizeText(input.description),

    keywords: normalizeKeywords(input.keywords),

    order: normalizeOrder(input.order),

    available: normalizeCallback(
      input.available,
      "available"
    ),

    settings: Object.freeze(items)

  });

}

// ==================================================
// 08. REGISTRY EVENTS
// ==================================================

function notify(type, detail = {}) {

  revision++;

  const event = Object.freeze({
    type,
    revision,
    timestamp: new Date().toISOString(),
    ...detail
  });

  for (const listener of [...listeners]) {

    try {
      listener(event);
    } catch (error) {
      console.error(
        "[DUAL.] Settings listener failed.",
        error
      );
    }

  }

}

export function subscribeSettings(listener) {

  if (typeof listener !== "function") {
    fail(
      "Settings listener must be a function.",
      "INVALID_LISTENER"
    );
  }

  listeners.add(listener);

  return () => listeners.delete(listener);

}

export function refreshSettings() {
  notify("settings-refreshed");
}

// ==================================================
// 09. REGISTRATION
// ==================================================

export function registerSettingsSections(
  definitions,
  { appId = null } = {}
) {

  if (!Array.isArray(definitions)) {
    fail(
      "Expected settings sections array.",
      "INVALID_SECTIONS"
    );
  }

  if (appId !== null) {

    validateId(appId);

    if (!registry.hasApp(appId)) {
      fail(
        `Application not registered: ${appId}`,
        "APP_NOT_FOUND"
      );
    }

  }

  const normalized = definitions.map(
    definition => normalizeSection(definition, appId)
  );

  const ids = new Set(sections.keys());

  // Validate the whole batch before registration.

  for (const section of normalized) {

    if (ids.has(section.id)) {
      fail(
        `Duplicate settings section: ${section.id}`,
        "DUPLICATE_SECTION"
      );
    }

    ids.add(section.id);

  }

  for (const section of normalized) {
    sections.set(section.id, section);
  }

  if (normalized.length) {
    notify("sections-registered", {
      sectionIds: normalized.map(item => item.id)
    });
  }

  return () => {

    const removed = [];

    for (const section of normalized) {

      if (sections.get(section.id) === section) {
        sections.delete(section.id);
        removed.push(section.id);
      }

    }

    if (removed.length) {
      notify("sections-unregistered", {
        sectionIds: removed
      });
    }

    return removed.length;

  };

}

export function registerSettingsSection(
  definition,
  options = {}
) {

  return registerSettingsSections(
    [definition],
    options
  );

}

// ==================================================
// 10. PUBLIC DEFINITIONS
// ==================================================

function describeSetting(setting, context) {

  const {
    get,
    set,
    run,
    mount,
    validate,
    available,
    enabled,
    ...definition
  } = setting;

  return clone({
    ...definition,

    enabled: isSettingEnabled(setting, context)
  });

}

function describeSection(section, profileId) {

  const context = createContext({
    profileId,
    appId: section.appId
  });

  const {
    available,
    settings,
    ...definition
  } = section;

  return clone({
    ...definition,

    settings: settings
      .filter(item => isSettingAvailable(item, context))
      .map(item => describeSetting(item, context))
  });

}

export function getSettingsSections({
  profileId = getActiveProfileId(),
  group = null
} = {}) {

  createContext({ profileId });

  return [...sections.values()]

    .filter(section =>
      (
        group === null ||
        section.group === group
      ) &&
      isSectionAvailable(section, profileId)
    )

    .map(section =>
      describeSection(section, profileId)
    )

    .filter(section => section.settings.length > 0)

    .sort((a, b) => {

      const groupA = GROUPS.find(
        item => item.id === a.group
      ).order;

      const groupB = GROUPS.find(
        item => item.id === b.group
      ).order;

      return (
        groupA - groupB ||
        a.order - b.order ||
        a.id.localeCompare(b.id)
      );

    });

}

export function getSettingsGroups({
  profileId = getActiveProfileId()
} = {}) {

  const available = getSettingsSections({
    profileId
  });

  return GROUPS

    .map(group => ({
      ...group,

      sections: available.filter(
        section => section.group === group.id
      )
    }))

    .filter(group => group.sections.length > 0);

}

export function getSettingsSection(
  sectionId,
  {
    profileId = getActiveProfileId()
  } = {}
) {

  return getSettingsSections({ profileId })
    .find(section => section.id === sectionId)
    || null;

}

// ==================================================
// 11. SETTING RESOLUTION
// ==================================================

function resolveSetting(
  sectionId,
  settingId,
  profileId
) {

  const section = sections.get(sectionId);

  if (
    !section ||
    !isSectionAvailable(section, profileId)
  ) {
    fail(
      "Settings section is unavailable.",
      "SECTION_UNAVAILABLE"
    );
  }

  const context = createContext({
    profileId,
    appId: section.appId
  });

  const setting = section.settings.find(
    item => item.id === settingId
  );

  if (
    !setting ||
    !isSettingAvailable(setting, context)
  ) {
    fail(
      "Setting is unavailable.",
      "SETTING_UNAVAILABLE"
    );
  }

  return {
    section,
    setting,
    context
  };

}

// ==================================================
// 12. VALUE VALIDATION
// ==================================================

async function validateValue(
  setting,
  value,
  context
) {

  switch (setting.type) {

    case SETTINGS_TYPES.TOGGLE:

      if (typeof value !== "boolean") {
        fail(
          "Expected a boolean value.",
          "INVALID_VALUE"
        );
      }

      break;

    case SETTINGS_TYPES.SELECT:

      if (!setting.options.some(
        option => Object.is(option.value, value)
      )) {
        fail(
          "Unknown settings option.",
          "INVALID_VALUE"
        );
      }

      break;

    case SETTINGS_TYPES.NUMBER:

      if (
        typeof value !== "number" ||
        !Number.isFinite(value) ||
        (
          setting.min !== null &&
          value < setting.min
        ) ||
        (
          setting.max !== null &&
          value > setting.max
        )
      ) {
        fail(
          "Numeric setting is outside its range.",
          "INVALID_VALUE"
        );
      }

      if (setting.step !== null) {

        const offset = setting.min ?? 0;

        const steps =
          (value - offset) / setting.step;

        if (
          Math.abs(steps - Math.round(steps)) > 1e-8
        ) {
          fail(
            "Numeric value does not match its step.",
            "INVALID_VALUE"
          );
        }

      }

      break;

    case SETTINGS_TYPES.TEXT:

      if (
        typeof value !== "string" ||
        (
          setting.maxLength !== null &&
          value.length > setting.maxLength
        )
      ) {
        fail(
          "Invalid text setting.",
          "INVALID_VALUE"
        );
      }

      break;

    default:

      fail(
        "Setting does not support value changes.",
        "READ_ONLY_SETTING"
      );

  }

  if (setting.validate) {

    const result = await setting.validate(
      value,
      context
    );

    if (result !== true) {
      fail(
        typeof result === "string"
          ? result
          : "Setting validation failed.",
        "INVALID_VALUE"
      );
    }

  }

}

// ==================================================
// 13. READ SETTINGS
// ==================================================

export async function getSettingValue(
  sectionId,
  settingId,
  {
    profileId = getActiveProfileId()
  } = {}
) {

  const { setting, context } = resolveSetting(
    sectionId,
    settingId,
    profileId
  );

  if (!setting.get) {
    fail(
      "Setting has no readable value.",
      "VALUE_UNAVAILABLE"
    );
  }

  const value = await setting.get(context);

  return clone(value);

}

// ==================================================
// 14. OPERATION MANAGEMENT
// ==================================================

function getOperationKey(
  section,
  setting,
  profileId
) {

  const scope =
    section.scope === SETTINGS_SCOPES.SYSTEM
      ? "system"
      : profileId;

  return `${scope}/${section.id}/${setting.id}`;

}

async function executeOperation(
  section,
  setting,
  context,
  operation
) {

  const key = getOperationKey(
    section,
    setting,
    context.profileId
  );

  if (pendingOperations.has(key)) {
    fail(
      "Setting operation is already running.",
      "SETTING_BUSY"
    );
  }

  const token = Symbol(key);

  pendingOperations.set(key, token);

  notify("operation-started", {
    sectionId: section.id,
    settingId: setting.id,
    profileId: context.profileId
  });

  try {

    // Recheck availability before execution.

    resolveSetting(
      section.id,
      setting.id,
      context.profileId
    );

    return await operation();

  } finally {

    if (pendingOperations.get(key) === token) {
      pendingOperations.delete(key);
    }

    notify("operation-finished", {
      sectionId: section.id,
      settingId: setting.id,
      profileId: context.profileId
    });

  }

}

function assertConfirmed(setting, confirmed) {

  if (
    setting.confirmation &&
    confirmed !== true
  ) {
    fail(
      "Setting operation requires confirmation.",
      "CONFIRMATION_REQUIRED"
    );
  }

}

function assertEnabled(setting, context) {

  if (!isSettingEnabled(setting, context)) {
    fail(
      "Setting is disabled.",
      "SETTING_DISABLED"
    );
  }

}

// ==================================================
// 15. UPDATE SETTINGS
// ==================================================

export async function setSettingValue(
  sectionId,
  settingId,
  value,
  {
    profileId = getActiveProfileId(),
    confirmed = false
  } = {}
) {

  const {
    section,
    setting,
    context
  } = resolveSetting(
    sectionId,
    settingId,
    profileId
  );

  if (!setting.set) {
    fail(
      "Setting is read-only.",
      "READ_ONLY_SETTING"
    );
  }

  assertEnabled(setting, context);
  assertConfirmed(setting, confirmed);

  return executeOperation(
    section,
    setting,
    context,

    async () => {

      await validateValue(
        setting,
        value,
        context
      );

      resolveSetting(
        sectionId,
        settingId,
        profileId
      );

      assertEnabled(setting, context);

      await setting.set(value, context);

      const saved = await setting.get(context);

      notify("setting-changed", {
        sectionId,
        settingId,
        profileId
      });

      return clone(saved);

    }
  );

}

// ==================================================
// 16. SETTINGS ACTIONS
// ==================================================

export async function runSettingsAction(
  sectionId,
  settingId,
  {
    profileId = getActiveProfileId(),
    confirmed = false
  } = {}
) {

  const {
    section,
    setting,
    context
  } = resolveSetting(
    sectionId,
    settingId,
    profileId
  );

  if (
    setting.type !== SETTINGS_TYPES.ACTION ||
    !setting.run
  ) {
    fail(
      "Setting is not an action.",
      "INVALID_ACTION"
    );
  }

  assertEnabled(setting, context);
  assertConfirmed(setting, confirmed);

  return executeOperation(
    section,
    setting,
    context,

    async () => {

      assertEnabled(setting, context);

      const result = await setting.run(context);

      notify("action-completed", {
        sectionId,
        settingId,
        profileId
      });

      return result;

    }
  );

}

// ==================================================
// 17. CUSTOM INTERFACES
// ==================================================

export async function mountCustomSetting(
  sectionId,
  settingId,
  container,
  {
    profileId = getActiveProfileId(),
    signal = null
  } = {}
) {

  const {
    setting,
    context
  } = resolveSetting(
    sectionId,
    settingId,
    profileId
  );

  if (
    setting.type !== SETTINGS_TYPES.CUSTOM ||
    !setting.mount
  ) {
    fail(
      "Setting has no custom interface.",
      "INVALID_CUSTOM_SETTING"
    );
  }

  if (!(container instanceof HTMLElement)) {
    fail(
      "Custom settings require a container.",
      "INVALID_CONTAINER"
    );
  }

  assertEnabled(setting, context);

  if (signal?.aborted) {
    throw new DOMException(
      "Settings mount cancelled.",
      "AbortError"
    );
  }

  const cleanup = await setting.mount({
    ...context,
    container,
    signal
  });

  if (
    cleanup != null &&
    typeof cleanup !== "function"
  ) {
    fail(
      "Custom settings must return a cleanup function.",
      "INVALID_CLEANUP"
    );
  }

  let disposed = false;

  function dispose() {

    if (disposed) return;

    disposed = true;

    signal?.removeEventListener(
      "abort",
      dispose
    );

    cleanup?.();

  }

  if (signal?.aborted) {

    dispose();

  } else {

    signal?.addEventListener(
      "abort",
      dispose,
      { once: true }
    );

  }

  return dispose;

}

// ==================================================
// 18. SETTINGS SEARCH
// ==================================================

export function searchSettings(
  query = "",
  {
    profileId = getActiveProfileId()
  } = {}
) {

  const normalize = value =>
    String(value)
      .normalize("NFKC")
      .trim()
      .toLowerCase();

  const terms = normalize(query)
    .split(/\s+/)
    .filter(Boolean);

  const results = [];

  for (const section of getSettingsSections({
    profileId
  })) {

    for (const setting of section.settings) {

      const searchable = normalize([

        section.id,
        section.name,
        section.description,
        ...section.keywords,

        setting.id,
        setting.name,
        setting.description,
        ...setting.keywords

      ].join(" "));

      if (terms.every(
        term => searchable.includes(term)
      )) {

        results.push({
          sectionId: section.id,
          sectionName: section.name,
          appId: section.appId,
          group: section.group,
          setting
        });

      }

    }

  }

  return results;

}

// ==================================================
// 19. APPLICATION SETTINGS DISCOVERY
// ==================================================

function resolveApplicationSettingsEntry(app) {

  const entry = app.settings?.entry;

  if (entry == null) {
    return null;
  }

  const prefix = `apps/${app.id}/`;

  if (
    typeof entry !== "string" ||
    !entry.startsWith(prefix) ||
    !/^apps\/[a-z0-9-]+\/[a-zA-Z0-9._/-]+\.js$/
      .test(entry) ||
    entry.split("/").some(
      part => !part || part === "." || part === ".."
    )
  ) {
    fail(
      `Invalid application settings entry: ${app.id}`,
      "INVALID_SETTINGS_ENTRY"
    );
  }

  const root = new URL("../", import.meta.url);

  const applicationRoot = new URL(prefix, root);

  const url = new URL(entry, root);

  if (
    url.origin !== root.origin ||
    !url.href.startsWith(applicationRoot.href)
  ) {
    fail(
      "Settings entry escaped application directory.",
      "INVALID_SETTINGS_ENTRY"
    );
  }

  return url.href;

}

export async function loadApplicationSettings(
  appId,
  {
    profileId = getActiveProfileId()
  } = {}
) {

  createContext({
    profileId,
    appId
  });

  const app = registry.getApp(appId);

  const entry = resolveApplicationSettingsEntry(app);

  if (!entry) {
    return false;
  }

  if (applicationModules.has(appId)) {
    await applicationModules.get(appId);

    return true;
  }

  const loading = (async () => {

    const module = await import(entry);

    if (!Array.isArray(module.settingsSections)) {
      fail(
        "Application settings module must export settingsSections.",
        "INVALID_SETTINGS_MODULE"
      );
    }

    createContext({
      profileId,
      appId
    });

    return registerSettingsSections(
      module.settingsSections,
      { appId }
    );

  })();

  applicationModules.set(appId, loading);

  try {

    await loading;

    return true;

  } catch (error) {

    if (applicationModules.get(appId) === loading) {
      applicationModules.delete(appId);
    }

    throw error;

  }

}

export async function discoverApplicationSettings({
  profileId = getActiveProfileId()
} = {}) {

  createContext({ profileId });

  const results = [];

  const apps = registry.getAppsForProfile(
    profileId,
    { includeHidden: true }
  );

  for (const app of apps) {

    if (!app.settings?.entry) {
      continue;
    }

    try {

      const loaded = await loadApplicationSettings(
        app.id,
        { profileId }
      );

      results.push({
        appId: app.id,
        loaded,
        error: null
      });

    } catch (error) {

      results.push({
        appId: app.id,
        loaded: false,
        error: error.message || String(error)
      });

    }

  }

  return results;

}

// ==================================================
// 20. DIAGNOSTICS
// ==================================================

export function getSettingsDiagnostics({
  profileId = getActiveProfileId()
} = {}) {

  const available = getSettingsSections({
    profileId
  });

  return {

    version: SETTINGS_REGISTRY_VERSION,

    revision,

    profileId,

    registeredSections: sections.size,

    availableSections: available.length,

    availableSettings: available.reduce(
      (total, section) =>
        total + section.settings.length,
      0
    ),

    pendingOperations: pendingOperations.size,

    applicationModules: applicationModules.size,

    policy: {
      independentStorage: false,
      existingControllers: true,
      profileAvailability: true,
      applicationAvailability: true,
      emptySectionsHidden: true,
      applicationSettingsDiscovery: true
    }

  };

}

// ==================================================
// 21. PUBLIC API
// ==================================================

export const settingsRegistry = Object.freeze({

  version: SETTINGS_REGISTRY_VERSION,

  types: SETTINGS_TYPES,
  scopes: SETTINGS_SCOPES,

  register: registerSettingsSection,
  registerSections: registerSettingsSections,

  getGroups: getSettingsGroups,
  getSections: getSettingsSections,
  getSection: getSettingsSection,

  getValue: getSettingValue,
  setValue: setSettingValue,

  runAction: runSettingsAction,
  mountCustom: mountCustomSetting,

  search: searchSettings,

  subscribe: subscribeSettings,
  refresh: refreshSettings,

  loadApplication: loadApplicationSettings,

  discoverApplications:
    discoverApplicationSettings,

  getDiagnostics: getSettingsDiagnostics

});

export default settingsRegistry;
