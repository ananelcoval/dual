
// ==================================================
// DUAL. — Command Center
// ==================================================

import {
  getActiveProfileId,
  hasProfile,
  isValidProfile,
  isAvailableForProfile
} from "./profiles.js";

import {
  getApp,
  canOpenApp
} from "./registry.js";

import {
  EVENTS,
  emit
} from "./events.js";

// --------------------------------------------------
// State
// --------------------------------------------------

const commands = new Map();

const runningCommands = new Map();

const activeExecutions = new Map();

// --------------------------------------------------
// Command categories
// --------------------------------------------------

export const COMMAND_CATEGORY = Object.freeze({
  SYSTEM: "system",
  NAVIGATION: "navigation",
  APPLICATION: "application",
  ACTION: "action",
  SEARCH: "search",
  AUTOMATION: "automation",
  UTILITY: "utility"
});

// --------------------------------------------------
// Execution modes
// --------------------------------------------------

export const COMMAND_CONCURRENCY = Object.freeze({
  GLOBAL: "global",
  PROFILE: "profile",
  CONCURRENT: "concurrent"
});

export const COMMAND_EFFECT = Object.freeze({
  READ: "read",
  WRITE: "write",
  DESTRUCTIVE: "destructive",
  NAVIGATION: "navigation",
  UNKNOWN: "unknown"
});

// --------------------------------------------------
// Command error
// --------------------------------------------------

export class CommandError extends Error {

  constructor(message, code = "COMMAND_ERROR") {

    super(message);

    this.name = "CommandError";
    this.code = code;

  }

}

// --------------------------------------------------
// Event compatibility
// --------------------------------------------------

const COMMAND_EVENTS = Object.freeze({

  REGISTERED:
    EVENTS.COMMAND_REGISTERED ||
    "dual:command-registered",

  UNREGISTERED:
    EVENTS.COMMAND_UNREGISTERED ||
    "dual:command-unregistered",

  STARTED:
    EVENTS.COMMAND_STARTED ||
    "dual:command-started",

  EXECUTED:
    EVENTS.COMMAND_EXECUTED ||
    "dual:command-executed",

  FAILED:
    EVENTS.COMMAND_FAILED ||
    "dual:command-failed",

  FINISHED:
    EVENTS.COMMAND_FINISHED ||
    "dual:command-finished"

});

// --------------------------------------------------
// Validation
// --------------------------------------------------

function validateId(id) {

  if (
    typeof id !== "string" ||
    !/^[a-z][a-z0-9-]*(\.[a-z][a-z0-9-]*)*$/.test(id)
  ) {

    throw new CommandError(
      `Invalid command ID: ${id}`,
      "INVALID_ID"
    );

  }

  return id;

}

function normalizeProfiles(profiles) {

  if (
    !Array.isArray(profiles) ||
    profiles.length === 0
  ) {

    throw new CommandError(
      "Command profiles are required.",
      "INVALID_PROFILES"
    );

  }

  for (const profile of profiles) {

    if (
      profile !== "*" &&
      !hasProfile(profile)
    ) {

      throw new CommandError(
        `Unknown profile: ${profile}`,
        "INVALID_PROFILE"
      );

    }

  }

  return Object.freeze(
    [...new Set(profiles)]
  );

}

function normalizeStringList(value, field) {

  if (
    !Array.isArray(value) ||
    value.some(item => typeof item !== "string")
  ) {

    throw new CommandError(
      `Invalid command field: ${field}`,
      "INVALID_COMMAND"
    );

  }

  return Object.freeze(
    [...new Set(
      value.map(item => item.trim())
        .filter(Boolean)
    )]
  );

}

function normalizeConcurrency(definition) {

  const value = definition.concurrency ??

    (
      definition.allowConcurrent === true
        ? COMMAND_CONCURRENCY.CONCURRENT
        : COMMAND_CONCURRENCY.GLOBAL
    );

  if (
    !Object.values(COMMAND_CONCURRENCY)
      .includes(value)
  ) {

    throw new CommandError(
      "Invalid command concurrency mode.",
      "INVALID_CONCURRENCY"
    );

  }

  return value;

}

function normalizeEffect(value) {

  const effect = value ?? COMMAND_EFFECT.UNKNOWN;

  if (
    !Object.values(COMMAND_EFFECT)
      .includes(effect)
  ) {

    throw new CommandError(
      "Invalid command effect.",
      "INVALID_EFFECT"
    );

  }

  return effect;

}

function validateOptionalHandler(value, field) {

  if (
    value !== undefined &&
    typeof value !== "function"
  ) {

    throw new CommandError(
      `${field} must be a function.`,
      "INVALID_HANDLER"
    );

  }

}

function normalizeContext(value = {}) {

  if (
    !value ||
    typeof value !== "object" ||
    Array.isArray(value)
  ) {

    throw new CommandError(
      "Invalid command context.",
      "INVALID_CONTEXT"
    );

  }

  try {

    return structuredClone(value);

  } catch {

    throw new CommandError(
      "Command context must be cloneable.",
      "INVALID_CONTEXT"
    );

  }

}

function normalizeSource(value) {

  if (
    typeof value !== "string" ||
    !value.trim() ||
    value.length > 100
  ) {

    throw new CommandError(
      "Invalid command source.",
      "INVALID_SOURCE"
    );

  }

  return value.trim();

}

function normalizeErrorCode(error) {

  const code = error?.code;

  return (
    typeof code === "string" &&
    /^[A-Z0-9_-]{1,100}$/.test(code)
  )

    ? code
    : "EXECUTION_FAILED";

}

// --------------------------------------------------
// Normalize command
// --------------------------------------------------

function normalizeCommand(definition) {

  if (
    !definition ||
    typeof definition !== "object" ||
    Array.isArray(definition)
  ) {

    throw new CommandError(
      "Command definition is required.",
      "INVALID_COMMAND"
    );

  }

  const id = validateId(definition.id);

  if (
    typeof definition.title !== "string" ||
    !definition.title.trim()
  ) {

    throw new CommandError(
      "Command title is required.",
      "INVALID_TITLE"
    );

  }

  if (typeof definition.execute !== "function") {

    throw new CommandError(
      "Command must implement execute().",
      "INVALID_HANDLER"
    );

  }

  validateOptionalHandler(
    definition.isEnabled,
    "isEnabled"
  );

  validateOptionalHandler(
    definition.validateArgs,
    "validateArgs"
  );

  const appId = definition.appId || null;

  if (appId && !getApp(appId)) {

    throw new CommandError(
      `Unknown application: ${appId}`,
      "APP_NOT_FOUND"
    );

  }

  const concurrency =
    normalizeConcurrency(definition);

  const effect =
    normalizeEffect(definition.effect);

  return Object.freeze({

    id,

    title: definition.title.trim(),

    description: String(
      definition.description || ""
    ),

    category:
      definition.category ||
      COMMAND_CATEGORY.ACTION,

    icon:
      definition.icon || "command",

    appId,

    profiles: normalizeProfiles(
      definition.profiles ?? ["*"]
    ),

    keywords: normalizeStringList(
      definition.keywords ?? [],
      "keywords"
    ),

    aliases: normalizeStringList(
      definition.aliases ?? [],
      "aliases"
    ),

    shortcut:
      definition.shortcut || null,

    priority:
      Number.isFinite(definition.priority)
        ? definition.priority
        : 100,

    visible:
      definition.visible !== false,

    // Existing concurrency contract.

    allowConcurrent:
      concurrency === COMMAND_CONCURRENCY.CONCURRENT,

    concurrency,

    effect,

    // Automation requires explicit opt-in.
    // Existing commands remain manual by default.

    allowAutomation:
      definition.allowAutomation === true,

    allowInactiveProfile:
      definition.allowInactiveProfile === true,

    requiresConfirmation:

      definition.requiresConfirmation === true ||

      effect === COMMAND_EFFECT.DESTRUCTIVE,

    confirmationMessage:
      definition.confirmationMessage ||
      "Выполнить действие?",

    isEnabled:
      definition.isEnabled || (() => true),

    validateArgs:
      definition.validateArgs || null,

    execute:
      definition.execute

  });

}

// --------------------------------------------------
// Register command
// --------------------------------------------------

export function registerCommand(definition) {

  return registerCommands([definition])[0];

}

// --------------------------------------------------
// Register multiple commands
// --------------------------------------------------

export function registerCommands(definitions) {

  if (!Array.isArray(definitions)) {

    throw new CommandError(
      "Expected an array of commands.",
      "INVALID_COMMANDS"
    );

  }

  const normalized =
    definitions.map(normalizeCommand);

  const ids = new Set();

  for (const command of normalized) {

    if (
      ids.has(command.id) ||
      commands.has(command.id)
    ) {

      throw new CommandError(
        `Duplicate command: ${command.id}`,
        "DUPLICATE_COMMAND"
      );

    }

    ids.add(command.id);

  }

  for (const command of normalized) {

    commands.set(command.id, command);

  }

  for (const command of normalized) {

    emit(COMMAND_EVENTS.REGISTERED, {

      commandId: command.id

    });

  }

  return normalized;

}

// --------------------------------------------------
// Remove command
// --------------------------------------------------

export function unregisterCommand(commandId) {

  if (isCommandRunning(commandId)) {

    throw new CommandError(
      "Cannot unregister a running command.",
      "COMMAND_RUNNING"
    );

  }

  const removed = commands.delete(commandId);

  if (removed) {

    emit(COMMAND_EVENTS.UNREGISTERED, {

      commandId

    });

  }

  return removed;

}

// --------------------------------------------------
// Lookup
// --------------------------------------------------

export function getCommand(commandId) {

  return commands.get(commandId) || null;

}

export function getAllCommands() {

  return [...commands.values()];

}

// --------------------------------------------------
// Execution tracking
// --------------------------------------------------

function getRunningSet(commandId) {

  return runningCommands.get(commandId) || null;

}

export function getRunningCount(
  commandId,
  { profileId = null } = {}
) {

  const executions = getRunningSet(commandId);

  if (!executions) {

    return 0;

  }

  if (profileId === null) {

    return executions.size;

  }

  let count = 0;

  for (const executionId of executions) {

    if (
      activeExecutions.get(executionId)
        ?.profileId === profileId
    ) {

      count++;

    }

  }

  return count;

}

export function isCommandRunning(
  commandId,
  options = {}
) {

  return getRunningCount(
    commandId,
    options
  ) > 0;

}

function hasConcurrencyConflict(command, profileId) {

  switch (command.concurrency) {

    case COMMAND_CONCURRENCY.CONCURRENT:

      return false;

    case COMMAND_CONCURRENCY.PROFILE:

      return isCommandRunning(
        command.id,
        { profileId }
      );

    default:

      return isCommandRunning(command.id);

  }

}

function beginExecution(
  command,
  profileId,
  source
) {

  const execution = Object.freeze({

    executionId: crypto.randomUUID(),

    commandId: command.id,

    profileId,

    source,

    startedAt: new Date().toISOString()

  });

  if (!runningCommands.has(command.id)) {

    runningCommands.set(
      command.id,
      new Set()
    );

  }

  runningCommands.get(command.id)
    .add(execution.executionId);

  activeExecutions.set(
    execution.executionId,
    execution
  );

  return execution;

}

function finishExecution(execution) {

  const running =
    runningCommands.get(execution.commandId);

  if (running) {

    running.delete(execution.executionId);

    if (running.size === 0) {

      runningCommands.delete(
        execution.commandId
      );

    }

  }

  activeExecutions.delete(
    execution.executionId
  );

}

export function getActiveExecutions({
  profileId = null,
  commandId = null
} = {}) {

  return [...activeExecutions.values()]

    .filter(execution =>

      (
        profileId === null ||
        execution.profileId === profileId
      ) &&

      (
        commandId === null ||
        execution.commandId === commandId
      )

    )

    .map(execution => ({ ...execution }));

}

// --------------------------------------------------
// Command availability
// --------------------------------------------------

export function getCommandAvailability(
  commandId,
  {
    profileId = getActiveProfileId(),
    context = {},
    automated = false
  } = {}
) {

  const command = getCommand(commandId);

  function unavailable(reason) {

    return {
      commandId,
      profileId,
      available: false,
      reason
    };

  }

  if (!command) {

    return unavailable("COMMAND_NOT_FOUND");

  }

  if (!isValidProfile(profileId)) {

    return unavailable("PROFILE_UNAVAILABLE");

  }

  if (
    !isAvailableForProfile(
      command.profiles,
      profileId
    )
  ) {

    return unavailable("PROFILE_NOT_ALLOWED");

  }

  if (
    command.appId &&
    !canOpenApp(command.appId, profileId)
  ) {

    return unavailable("APP_UNAVAILABLE");

  }

  if (
    automated &&
    !command.allowAutomation
  ) {

    return unavailable("AUTOMATION_NOT_ALLOWED");

  }

  if (
    hasConcurrencyConflict(
      command,
      profileId
    )
  ) {

    return unavailable("COMMAND_RUNNING");

  }

  try {

    const enabled = command.isEnabled({

      profileId,

      commandId,

      context: normalizeContext(context),

      automated

    });

    if (enabled !== true) {

      return unavailable("COMMAND_DISABLED");

    }

  } catch {

    return unavailable("ENABLE_CHECK_FAILED");

  }

  return {

    commandId,

    profileId,

    available: true,

    reason: null

  };

}

export function canExecuteCommand(
  commandId,
  options = {}
) {

  return getCommandAvailability(
    commandId,
    options
  ).available;

}

// --------------------------------------------------
// Commands by profile
// --------------------------------------------------

export function getCommandsForProfile(
  profileId = getActiveProfileId(),
  {
    includeHidden = false,
    includeUnavailable = false,
    context = {}
  } = {}
) {

  return getAllCommands()

    .filter(command => {

      if (
        !isAvailableForProfile(
          command.profiles,
          profileId
        )
      ) {

        return false;

      }

      if (
        !includeHidden &&
        !command.visible
      ) {

        return false;

      }

      if (
        !includeUnavailable &&
        !canExecuteCommand(command.id, {
          profileId,
          context
        })
      ) {

        return false;

      }

      return true;

    })

    .sort((a, b) =>

      a.priority - b.priority ||
      a.title.localeCompare(b.title, "ru")

    );

}

// --------------------------------------------------
// Search normalization
// --------------------------------------------------

function normalizeSearch(value) {

  return String(value)

    .toLowerCase()

    .normalize("NFKC")

    .replace(/ё/g, "е")

    .trim()

    .replace(/\s+/g, " ");

}

// --------------------------------------------------
// Search ranking
// --------------------------------------------------

function getSearchScore(command, query) {

  const title = normalizeSearch(command.title);

  const aliases =
    command.aliases.map(normalizeSearch);

  const keywords =
    command.keywords.map(normalizeSearch);

  const searchable = normalizeSearch([

    command.id,

    command.title,

    command.description,

    command.category,

    ...aliases,

    ...keywords

  ].join(" "));

  if (title === query) {

    return 1000;

  }

  if (aliases.includes(query)) {

    return 900;

  }

  if (title.startsWith(query)) {

    return 700;

  }

  if (title.includes(query)) {

    return 500;

  }

  if (
    aliases.some(alias =>
      alias.includes(query)
    )
  ) {

    return 400;

  }

  if (
    keywords.some(keyword =>
      keyword.includes(query)
    )
  ) {

    return 300;

  }

  const terms = query.split(" ");

  if (
    terms.every(term =>
      searchable.includes(term)
    )
  ) {

    return 100;

  }

  return -1;

}

// --------------------------------------------------
// Search commands
// --------------------------------------------------

export function searchCommands(
  query = "",
  {
    profileId = getActiveProfileId(),
    includeUnavailable = false,
    includeHidden = false,
    context = {},
    limit = 30
  } = {}
) {

  const normalizedQuery =
    normalizeSearch(query);

  const available = getCommandsForProfile(

    profileId,

    {
      includeUnavailable,
      includeHidden,
      context
    }

  );

  const safeLimit =
    Number.isInteger(limit) && limit >= 0
      ? limit
      : 30;

  if (!normalizedQuery) {

    return available.slice(0, safeLimit);

  }

  return available

    .map(command => ({

      command,

      score: getSearchScore(
        command,
        normalizedQuery
      )

    }))

    .filter(item => item.score >= 0)

    .sort((a, b) =>

      b.score - a.score ||

      a.command.priority -
        b.command.priority ||

      a.command.title.localeCompare(
        b.command.title,
        "ru"
      )

    )

    .slice(0, safeLimit)

    .map(item => item.command);

}

// --------------------------------------------------
// Command argument validation
// --------------------------------------------------

function validateCommandArgs(
  command,
  args,
  executionContext
) {

  if (!command.validateArgs) {

    return args;

  }

  const valid = command.validateArgs({

    args,

    ...executionContext

  });

  if (valid !== true) {

    throw new CommandError(

      "Command arguments are invalid.",

      "INVALID_ARGUMENTS"

    );

  }

  return args;

}

// --------------------------------------------------
// Execute command
// --------------------------------------------------

export async function executeCommand(
  commandId,
  {
    args = {},
    confirmed = false,
    source = "command-center",
    profileId = getActiveProfileId(),
    context = {},
    automated = false
  } = {}
) {

  const command = getCommand(commandId);

  if (!command) {

    throw new CommandError(
      `Command not found: ${commandId}`,
      "COMMAND_NOT_FOUND"
    );

  }

  const normalizedSource =
    normalizeSource(source);

  const normalizedContext =
    normalizeContext(context);

  const isAutomated =
    automated === true;

  if (
    profileId !== getActiveProfileId() &&
    !command.allowInactiveProfile
  ) {

    throw new CommandError(
      "Command requires the active profile.",
      "PROFILE_MISMATCH"
    );

  }

  const availability = getCommandAvailability(

    commandId,

    {
      profileId,
      context: normalizedContext,
      automated: isAutomated
    }

  );

  if (!availability.available) {

    throw new CommandError(
      `Command unavailable: ${commandId}`,
      "COMMAND_UNAVAILABLE"
    );

  }

  if (
    command.requiresConfirmation &&
    confirmed !== true
  ) {

    throw new CommandError(
      command.confirmationMessage,
      "CONFIRMATION_REQUIRED"
    );

  }

  const executionContext = {

    profileId,

    commandId,

    source: normalizedSource,

    context: normalizedContext,

    automated: isAutomated

  };

  const validatedArgs = validateCommandArgs(

    command,

    args,

    executionContext

  );

  // Recheck after custom argument validation.

  if (
    commands.get(commandId) !== command ||
    !canExecuteCommand(commandId, {
      profileId,
      context: normalizedContext,
      automated: isAutomated
    }) ||
    (
      profileId !== getActiveProfileId() &&
      !command.allowInactiveProfile
    )
  ) {

    throw new CommandError(
      "Command is no longer available.",
      "COMMAND_UNAVAILABLE"
    );

  }

  // Track every execution, including concurrent ones.

  const execution = beginExecution(

    command,

    profileId,

    normalizedSource

  );

  const startedAt = performance.now();

  let outcome = "failed";

  try {

    emit(COMMAND_EVENTS.STARTED, {

      commandId,

      profileId,

      source: normalizedSource,

      executionId: execution.executionId,

      automated: isAutomated

    });

    const result = await command.execute({

      args: validatedArgs,

      ...executionContext,

      executionId: execution.executionId,

      confirmed: confirmed === true

    });

    outcome = "completed";

    emit(COMMAND_EVENTS.EXECUTED, {

      commandId,

      profileId,

      source: normalizedSource,

      executionId: execution.executionId,

      automated: isAutomated,

      duration: Math.round(

        performance.now() - startedAt

      )

    });

    return result;

  } catch (error) {

    emit(COMMAND_EVENTS.FAILED, {

      commandId,

      profileId,

      source: normalizedSource,

      executionId: execution.executionId,

      automated: isAutomated,

      code: normalizeErrorCode(error)

    });

    throw error;

  } finally {

    finishExecution(execution);

    emit(COMMAND_EVENTS.FINISHED, {

      commandId,

      profileId,

      source: normalizedSource,

      executionId: execution.executionId,

      outcome,

      duration: Math.round(

        performance.now() - startedAt

      ),

      runningCount: getRunningCount(commandId)

    });

  }

}

// --------------------------------------------------
// Command metadata
// --------------------------------------------------

export function getCommandMetadata(commandId) {

  const command = getCommand(commandId);

  if (!command) {

    return null;

  }

  // Exclude executable handlers from metadata.

  return {

    id: command.id,

    title: command.title,

    description: command.description,

    category: command.category,

    icon: command.icon,

    appId: command.appId,

    profiles: [...command.profiles],

    keywords: [...command.keywords],

    aliases: [...command.aliases],

    shortcut: command.shortcut,

    priority: command.priority,

    visible: command.visible,

    concurrency: command.concurrency,

    effect: command.effect,

    allowAutomation: command.allowAutomation,

    allowInactiveProfile:
      command.allowInactiveProfile,

    requiresConfirmation:
      command.requiresConfirmation,

    validatesArguments:
      command.validateArgs !== null

  };

}

// --------------------------------------------------
// Diagnostics
// --------------------------------------------------

export function getCommandDiagnostics(
  profileId = getActiveProfileId()
) {

  const all = getAllCommands();

  const available = getCommandsForProfile(
    profileId
  );

  return {

    profileId,

    registered: all.length,

    available: available.length,

    runningCommands: runningCommands.size,

    activeExecutions: activeExecutions.size,

    automationEnabled: all.filter(

      command => command.allowAutomation

    ).length,

    commands: all.map(command =>

      getCommandMetadata(command.id)

    ),

    executions: getActiveExecutions()

  };

}

// --------------------------------------------------
// Public interface
// --------------------------------------------------

export const commandCenter = Object.freeze({

  // Existing API

  register: registerCommand,

  registerMany: registerCommands,

  unregister: unregisterCommand,

  get: getCommand,

  getAll: getAllCommands,

  getForProfile: getCommandsForProfile,

  search: searchCommands,

  canExecute: canExecuteCommand,

  isRunning: isCommandRunning,

  execute: executeCommand,

  // Extended availability

  getAvailability: getCommandAvailability,

  getMetadata: getCommandMetadata,

  // Execution tracking

  getRunningCount,

  getActiveExecutions,

  // Diagnostics

  getDiagnostics: getCommandDiagnostics

});

export default commandCenter;
