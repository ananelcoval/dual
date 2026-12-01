
// ==================================================
// DUAL. — Command Center
// ==================================================

import {
  getActiveProfileId,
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

const runningCommands = new Set();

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
      !isValidProfile(profile)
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
    value.some(
      item => typeof item !== "string"
    )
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

// --------------------------------------------------
// Normalize command
// --------------------------------------------------

function normalizeCommand(definition) {

  if (
    !definition ||
    typeof definition !== "object"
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

  if (
    definition.isEnabled !== undefined &&
    typeof definition.isEnabled !== "function"
  ) {

    throw new CommandError(
      "isEnabled must be a function.",
      "INVALID_HANDLER"
    );

  }

  const appId = definition.appId || null;

  if (appId && !getApp(appId)) {

    throw new CommandError(
      `Unknown application: ${appId}`,
      "APP_NOT_FOUND"
    );

  }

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

    allowConcurrent:
      definition.allowConcurrent === true,

    requiresConfirmation:
      definition.requiresConfirmation === true,

    confirmationMessage:
      definition.confirmationMessage ||
      "Выполнить действие?",

    isEnabled:
      definition.isEnabled || (() => true),

    execute: definition.execute

  });

}

// --------------------------------------------------
// Register command
// --------------------------------------------------

export function registerCommand(definition) {

  const command = normalizeCommand(definition);

  if (commands.has(command.id)) {

    throw new CommandError(
      `Command already registered: ${command.id}`,
      "DUPLICATE_COMMAND"
    );

  }

  commands.set(command.id, command);

  emit("dual:command-registered", {

    commandId: command.id

  });

  return command;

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

    emit("dual:command-registered", {

      commandId: command.id

    });

  }

  return normalized;

}

// --------------------------------------------------
// Remove command
// --------------------------------------------------

export function unregisterCommand(commandId) {

  if (runningCommands.has(commandId)) {

    throw new CommandError(
      "Cannot unregister a running command.",
      "COMMAND_RUNNING"
    );

  }

  const removed = commands.delete(commandId);

  if (removed) {

    emit("dual:command-unregistered", {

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

export function isCommandRunning(commandId) {

  return runningCommands.has(commandId);

}

// --------------------------------------------------
// Command availability
// --------------------------------------------------

export function canExecuteCommand(
  commandId,
  {
    profileId = getActiveProfileId()
  } = {}
) {

  const command = getCommand(commandId);

  if (!command) {

    return false;

  }

  if (
    !isAvailableForProfile(
      command.profiles,
      profileId
    )
  ) {

    return false;

  }

  if (
    command.appId &&
    !canOpenApp(command.appId, profileId)
  ) {

    return false;

  }

  if (
    !command.allowConcurrent &&
    runningCommands.has(commandId)
  ) {

    return false;

  }

  try {

    return command.isEnabled({

      profileId,

      commandId

    }) === true;

  } catch {

    return false;

  }

}

// --------------------------------------------------
// Commands by profile
// --------------------------------------------------

export function getCommandsForProfile(
  profileId = getActiveProfileId(),
  {
    includeHidden = false,
    includeUnavailable = false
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
          profileId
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
    limit = 30
  } = {}
) {

  const normalizedQuery =
    normalizeSearch(query);

  const available = getCommandsForProfile(

    profileId,

    { includeUnavailable }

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
        b.command.priority

    )

    .slice(0, safeLimit)

    .map(item => item.command);

}

// --------------------------------------------------
// Execute command
// --------------------------------------------------

export async function executeCommand(
  commandId,
  {
    args = {},
    confirmed = false,
    source = "command-center"
  } = {}
) {

  const profileId = getActiveProfileId();

  const command = getCommand(commandId);

  if (!command) {

    throw new CommandError(
      `Command not found: ${commandId}`,
      "COMMAND_NOT_FOUND"
    );

  }

  if (!canExecuteCommand(commandId, {

    profileId

  })) {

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

  if (!command.allowConcurrent) {

    runningCommands.add(commandId);

  }

  const startedAt = performance.now();

  emit("dual:command-started", {

    commandId,

    profileId,

    source

  });

  try {

    const result = await command.execute({

      args,

      profileId,

      commandId,

      source

    });

    emit(EVENTS.COMMAND_EXECUTED, {

      commandId,

      profileId,

      source,

      duration:
        Math.round(
          performance.now() - startedAt
        )

    });

    return result;

  } catch (error) {

    emit("dual:command-failed", {

      commandId,

      profileId,

      source,

      code:
        error?.code || "EXECUTION_FAILED"

    });

    throw error;

  } finally {

    runningCommands.delete(commandId);

  }

}

// --------------------------------------------------
// Public interface
// --------------------------------------------------

export const commandCenter = Object.freeze({

  register: registerCommand,

  registerMany: registerCommands,

  unregister: unregisterCommand,

  get: getCommand,

  getAll: getAllCommands,

  getForProfile: getCommandsForProfile,

  search: searchCommands,

  canExecute: canExecuteCommand,

  isRunning: isCommandRunning,

  execute: executeCommand

});

export default commandCenter;
