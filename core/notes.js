
// ==================================================
// DUAL. — Notes Management System
// ==================================================

import {
  getActiveProfileId,
  isValidProfile
} from "./profiles.js";

import { storage } from "./storage.js";

import {
  EVENTS,
  emit,
  on
} from "./events.js";

import {
  getLocalDate,
  TIME_EVENTS
} from "./time.js";

import {
  normalizeDate,
  daysBetween
} from "./calendar.js";

// --------------------------------------------------
// Configuration
// --------------------------------------------------

const STORAGE_KEY = "notes/items";

const SCHEMA_VERSION = 1;

const SHARED_SCOPE = "shared";

export const NOTES_CONFIG = Object.freeze({

  maxNotesPerScope: 10000,

  maxTitleLength: 160,

  maxTextLength: 20000,

  defaultPriority: "normal",

  defaultColor: "ivory"

});

export const NOTE_PRIORITY = Object.freeze({

  LOW: "low",

  NORMAL: "normal",

  HIGH: "high"

});

export const NOTE_COLOR = Object.freeze({

  IVORY: "ivory",

  PINK: "pink"

});

export const NOTE_STATUS = Object.freeze({

  ACTIVE: "active",

  COMPLETED: "completed"

});

export const NOTE_VISIBILITY = Object.freeze({

  PRIVATE: "private",

  PUBLIC: "public"

});

const PRIORITY_ORDER = Object.freeze({

  high: 0,

  normal: 1,

  low: 2

});

const PRIORITY_LABELS = Object.freeze({

  high: "Высокий",

  normal: "Обычный",

  low: "Низкий"

});

const PRIORITY_BARS = Object.freeze({

  high: 3,

  normal: 2,

  low: 1

});

// --------------------------------------------------
// State
// --------------------------------------------------

const libraries = new Map();

const queues = new Map();

const widgetSelections = new Map();

const applicationSelections = new Map();

let initialized = false;

let initializationPromise = null;

// --------------------------------------------------
// Errors
// --------------------------------------------------

export class NotesError extends Error {

  constructor(
    message,
    code = "NOTES_ERROR"
  ) {

    super(message);

    this.name = "NotesError";

    this.code = code;

  }

}

// --------------------------------------------------
// Helpers
// --------------------------------------------------

function clone(value) {

  return structuredClone(value);

}

function validateProfile(profileId) {

  if (!isValidProfile(profileId)) {

    throw new NotesError(
      `Invalid profile: ${profileId}`,
      "INVALID_PROFILE"
    );

  }

  return profileId;

}

function validateScope(scope) {

  return scope === SHARED_SCOPE

    ? scope

    : validateProfile(scope);

}

function validateNoteId(value) {

  if (

    typeof value !== "string" ||

    !/^note-[a-zA-Z0-9-]+$/.test(value)

  ) {

    throw new NotesError(
      "Invalid note ID.",
      "INVALID_NOTE_ID"
    );

  }

  return value;

}

function normalizeText(
  value,
  maxLength,
  field
) {

  if (value == null) {

    return "";

  }

  if (typeof value !== "string") {

    throw new NotesError(
      `Invalid ${field}.`,
      "INVALID_TEXT"
    );

  }

  const text = value.trim();

  if (text.length > maxLength) {

    throw new NotesError(
      `${field} is too long.`,
      "TEXT_LIMIT"
    );

  }

  return text;

}

function normalizeTimestamp(value) {

  if (

    typeof value !== "string" ||

    !Number.isFinite(Date.parse(value))

  ) {

    throw new NotesError(
      "Invalid timestamp.",
      "INVALID_TIMESTAMP"
    );

  }

  return new Date(value).toISOString();

}

function getNoteKey(note) {

  return `${note.profileId}:${note.id}`;

}

function getVisibleScopes(
  profileId,
  includeShared = true
) {

  validateProfile(profileId);

  return includeShared

    ? [profileId, SHARED_SCOPE]

    : [profileId];

}

// --------------------------------------------------
// Priority
// --------------------------------------------------

function normalizePriority(value) {

  const priority =

    value ?? NOTES_CONFIG.defaultPriority;

  if (

    !Object.values(NOTE_PRIORITY)

      .includes(priority)

  ) {

    throw new NotesError(
      "Invalid note priority.",
      "INVALID_PRIORITY"
    );

  }

  return priority;

}

export function getPriorityInfo(priority) {

  const value = normalizePriority(priority);

  return {

    priority: value,

    label: PRIORITY_LABELS[value],

    bars: PRIORITY_BARS[value],

    colorVariable:

      `--note-priority-${value}`

  };

}

// --------------------------------------------------
// Paper color
// --------------------------------------------------

function normalizeColor(value) {

  const color =

    value ?? NOTES_CONFIG.defaultColor;

  if (

    !Object.values(NOTE_COLOR)

      .includes(color)

  ) {

    throw new NotesError(
      "Invalid note paper color.",
      "INVALID_COLOR"
    );

  }

  return color;

}

export function getPaperStyle(color) {

  const value = normalizeColor(color);

  return {

    color: value,

    backgroundVariable:

      `--paper-${value}`,

    textVariable:

      `--paper-${value}-text`,

    borderVariable:

      "--paper-border",

    shadowVariable:

      "--paper-shadow"

  };

}

// --------------------------------------------------
// Status and visibility
// --------------------------------------------------

function normalizeStatus(value) {

  const status =

    value ?? NOTE_STATUS.ACTIVE;

  if (

    !Object.values(NOTE_STATUS)

      .includes(status)

  ) {

    throw new NotesError(
      "Invalid note status.",
      "INVALID_STATUS"
    );

  }

  return status;

}

function normalizeVisibility(value) {

  const visibility =

    value ?? NOTE_VISIBILITY.PRIVATE;

  if (

    !Object.values(NOTE_VISIBILITY)

      .includes(visibility)

  ) {

    throw new NotesError(
      "Invalid note visibility.",
      "INVALID_VISIBILITY"
    );

  }

  return visibility;

}

function normalizeDueDate(value) {

  if (value == null || value === "") {

    return null;

  }

  return normalizeDate(value);

}

// --------------------------------------------------
// Note validation
// --------------------------------------------------

function normalizeNote(value, scope) {

  validateScope(scope);

  const title = normalizeText(

    value?.title,

    NOTES_CONFIG.maxTitleLength,

    "note title"

  );

  const text = normalizeText(

    value?.text,

    NOTES_CONFIG.maxTextLength,

    "note text"

  );

  if (!title && !text) {

    throw new NotesError(
      "A note requires a title or text.",
      "EMPTY_NOTE"
    );

  }

  const status = normalizeStatus(

    value.status

  );

  const now = new Date().toISOString();

  const createdAt = normalizeTimestamp(

    value.createdAt ?? now

  );

  const updatedAt = normalizeTimestamp(

    value.updatedAt ?? createdAt

  );

  const completedAt =

    status === NOTE_STATUS.COMPLETED

      ? normalizeTimestamp(

          value.completedAt ?? updatedAt

        )

      : null;

  return {

    id: validateNoteId(value.id),

    profileId: scope,

    title,

    text,

    dueDate: normalizeDueDate(

      value.dueDate

    ),

    priority: normalizePriority(

      value.priority

    ),

    color: normalizeColor(

      value.color

    ),

    status,

    visibility: normalizeVisibility(

      value.visibility

    ),

    createdAt,

    updatedAt,

    completedAt

  };

}

// --------------------------------------------------
// Library validation
// --------------------------------------------------

function createEmptyLibrary() {

  return {

    schemaVersion: SCHEMA_VERSION,

    nextPaperColor: NOTE_COLOR.IVORY,

    notes: []

  };

}

function normalizeLibrary(value, scope) {

  if (value == null) {

    return createEmptyLibrary();

  }

  if (

    value.schemaVersion !== SCHEMA_VERSION ||

    !Array.isArray(value.notes)

  ) {

    throw new NotesError(
      "Unsupported notes data format.",
      "INVALID_SCHEMA"
    );

  }

  if (

    value.notes.length >

    NOTES_CONFIG.maxNotesPerScope

  ) {

    throw new NotesError(
      "Notes limit exceeded.",
      "NOTE_LIMIT"
    );

  }

  const notes = value.notes.map(

    note => normalizeNote(note, scope)

  );

  const ids = new Set(

    notes.map(note => note.id)

  );

  if (ids.size !== notes.length) {

    throw new NotesError(
      "Duplicate note IDs.",
      "DUPLICATE_NOTE"
    );

  }

  return {

    schemaVersion: SCHEMA_VERSION,

    nextPaperColor: normalizeColor(

      value.nextPaperColor

    ),

    notes

  };

}

// --------------------------------------------------
// Storage
// --------------------------------------------------

async function loadLibrary(scope) {

  validateScope(scope);

  const saved = await storage.read(

    STORAGE_KEY,

    {

      provider: "local",

      scope,

      fallback: null

    }

  );

  const library = normalizeLibrary(

    saved,

    scope

  );

  libraries.set(scope, library);

  return clone(library);

}

function requireLibrary(scope) {

  validateScope(scope);

  const library = libraries.get(scope);

  if (!library) {

    throw new NotesError(
      "Notes are not initialized.",
      "NOT_INITIALIZED"
    );

  }

  return library;

}

async function saveLibrary(scope, library) {

  const normalized = normalizeLibrary(

    library,

    scope

  );

  await storage.write(

    STORAGE_KEY,

    normalized,

    {

      provider: "local",

      scope,

      schemaVersion: SCHEMA_VERSION

    }

  );

  libraries.set(scope, normalized);

  return clone(normalized);

}

// --------------------------------------------------
// Serialized operations
// --------------------------------------------------

function enqueue(scope, operation) {

  validateScope(scope);

  const previous =

    queues.get(scope) ||

    Promise.resolve();

  const result = previous.then(async () => {

    await initializeNotes();

    return operation();

  });

  queues.set(

    scope,

    result.catch(() => {})

  );

  return result;

}

// --------------------------------------------------
// Initialization
// --------------------------------------------------

export async function initializeNotes() {

  if (initialized) {

    return getNotes();

  }

  if (!initializationPromise) {

    initializationPromise = (async () => {

      for (const scope of [

        "ananel",

        "milena",

        SHARED_SCOPE

      ]) {

        await loadLibrary(scope);

      }

      initialized = true;

      return getNotes();

    })().finally(() => {

      initializationPromise = null;

    });

  }

  return initializationPromise;

}

// --------------------------------------------------
// Due date information
// --------------------------------------------------

export function getDueInfo(

  dueDate,

  {

    profileId = getActiveProfileId(),

    today = getLocalDate(profileId)

  } = {}

) {

  normalizeDate(today);

  if (dueDate == null || dueDate === "") {

    return {

      dueDate: null,

      days: null,

      status: "undated",

      label: "Без срока",

      isOverdue: false

    };

  }

  normalizeDate(dueDate);

  const days = daysBetween(

    today,

    dueDate

  );

  if (days < 0) {

    return {

      dueDate,

      days,

      status: "overdue",

      label: "Просрочено",

      isOverdue: true

    };

  }

  if (days === 0) {

    return {

      dueDate,

      days,

      status: "today",

      label: "Сегодня",

      isOverdue: false

    };

  }

  if (days === 1) {

    return {

      dueDate,

      days,

      status: "tomorrow",

      label: "Завтра",

      isOverdue: false

    };

  }

  return {

    dueDate,

    days,

    status: "upcoming",

    label: new Intl.DateTimeFormat(

      "ru-RU",

      {

        day: "numeric",

        month: "long",

        ...(

          dueDate.slice(0, 4) !==

          today.slice(0, 4)

            ? { year: "numeric" }

            : {}

        ),

        timeZone: "UTC"

      }

    ).format(

      new Date(`${dueDate}T00:00:00Z`)

    ),

    isOverdue: false

  };

}

// --------------------------------------------------
// Note sorting
// --------------------------------------------------

function compareActiveNotes(a, b) {

  // Dated notes always precede undated notes.

  if (a.dueDate && !b.dueDate) {

    return -1;

  }

  if (!a.dueDate && b.dueDate) {

    return 1;

  }

  // Oldest overdue dates first,
  // followed by today and future dates.

  if (a.dueDate && b.dueDate) {

    const dateOrder =

      a.dueDate.localeCompare(b.dueDate);

    if (dateOrder !== 0) {

      return dateOrder;

    }

  }

  return (

    PRIORITY_ORDER[a.priority] -

    PRIORITY_ORDER[b.priority] ||

    a.createdAt.localeCompare(b.createdAt) ||

    a.profileId.localeCompare(b.profileId) ||

    a.id.localeCompare(b.id)

  );

}

function compareCompletedNotes(a, b) {

  return (

    (b.completedAt || "")

      .localeCompare(a.completedAt || "") ||

    compareActiveNotes(a, b)

  );

}

// --------------------------------------------------
// Notes lookup
// --------------------------------------------------

export function getNotes({

  profileId = getActiveProfileId(),

  includeShared = true,

  status = NOTE_STATUS.ACTIVE,

  priority = null,

  color = null,

  visibility = null,

  search = ""

} = {}) {

  const scopes =

    profileId === "all"

      ? [

          "ananel",

          "milena",

          ...(includeShared

            ? [SHARED_SCOPE]

            : [])

        ]

      : profileId === SHARED_SCOPE

        ? [SHARED_SCOPE]

        : getVisibleScopes(

            profileId,

            includeShared

          );

  if (status !== "all") {

    normalizeStatus(status);

  }

  if (priority !== null) {

    normalizePriority(priority);

  }

  if (color !== null) {

    normalizeColor(color);

  }

  if (visibility !== null) {

    normalizeVisibility(visibility);

  }

  const query = String(search)

    .normalize("NFKC")

    .trim()

    .toLocaleLowerCase("ru-RU");

  return scopes

    .flatMap(scope =>

      requireLibrary(scope).notes

    )

    .filter(note =>

      status === "all" ||

      note.status === status

    )

    .filter(note =>

      priority === null ||

      note.priority === priority

    )

    .filter(note =>

      color === null ||

      note.color === color

    )

    .filter(note =>

      visibility === null ||

      note.visibility === visibility

    )

    .filter(note => {

      if (!query) {

        return true;

      }

      const source = [

        note.title,

        note.text

      ].join(" ")

        .normalize("NFKC")

        .toLocaleLowerCase("ru-RU");

      return query

        .split(/\s+/)

        .every(term =>

          source.includes(term)

        );

    })

    .sort((a, b) => {

      if (a.status !== b.status) {

        return a.status === NOTE_STATUS.ACTIVE

          ? -1

          : 1;

      }

      return a.status === NOTE_STATUS.COMPLETED

        ? compareCompletedNotes(a, b)

        : compareActiveNotes(a, b);

    })

    .map(clone);

}

export function getActiveNotes(options = {}) {

  return getNotes({

    ...options,

    status: NOTE_STATUS.ACTIVE

  });

}

export function getCompletedNotes(options = {}) {

  return getNotes({

    ...options,

    status: NOTE_STATUS.COMPLETED

  });

}

export function getNote(

  noteId,

  {

    profileId = getActiveProfileId(),

    includeShared = true,

    noteScope = null

  } = {}

) {

  validateNoteId(noteId);

  return getNotes({

    profileId,

    includeShared,

    status: "all"

  }).find(note =>

    note.id === noteId &&

    (

      noteScope === null ||

      note.profileId === noteScope

    )

  ) || null;

}

function requireNoteInScope(noteId, scope) {

  validateNoteId(noteId);

  const note = requireLibrary(scope)

    .notes.find(item =>

      item.id === noteId

    );

  if (!note) {

    throw new NotesError(
      `Note not found: ${noteId}`,
      "NOTE_NOT_FOUND"
    );

  }

  return note;

}

// --------------------------------------------------
// Statistics
// --------------------------------------------------

export function getNotesStatistics({

  profileId = getActiveProfileId(),

  includeShared = true,

  today = getLocalDate(profileId)

} = {}) {

  validateProfile(profileId);

  const notes = getNotes({

    profileId,

    includeShared,

    status: "all"

  });

  const statistics = {

    total: notes.length,

    active: 0,

    completed: 0,

    overdue: 0,

    today: 0,

    tomorrow: 0,

    upcoming: 0,

    undated: 0,

    highPriority: 0,

    normalPriority: 0,

    lowPriority: 0

  };

  for (const note of notes) {

    if (note.status === NOTE_STATUS.COMPLETED) {

      statistics.completed++;

      continue;

    }

    statistics.active++;

    const due = getDueInfo(

      note.dueDate,

      { profileId, today }

    );

    statistics[due.status]++;

    if (note.priority === NOTE_PRIORITY.HIGH) {

      statistics.highPriority++;

    } else if (

      note.priority === NOTE_PRIORITY.NORMAL

    ) {

      statistics.normalPriority++;

    } else {

      statistics.lowPriority++;

    }

  }

  return statistics;

}

// --------------------------------------------------
// Display information
// --------------------------------------------------

export function getNoteDisplay(

  note,

  {

    profileId = getActiveProfileId(),

    today = getLocalDate(profileId)

  } = {}

) {

  if (!note) {

    return null;

  }

  return {

    ...clone(note),

    key: getNoteKey(note),

    displayTitle:

      note.title ||

      "Без названия",

    priorityInfo:

      getPriorityInfo(note.priority),

    paper:

      getPaperStyle(note.color),

    due:

      getDueInfo(

        note.dueDate,

        { profileId, today }

      ),

    isCompleted:

      note.status === NOTE_STATUS.COMPLETED,

    isShared:

      note.profileId === SHARED_SCOPE

  };

}

// --------------------------------------------------
// Widget queue
// --------------------------------------------------

export function getNotesQueue(

  profileId = getActiveProfileId()

) {

  validateProfile(profileId);

  const notes = getActiveNotes({

    profileId,

    includeShared: true

  });

  const today = getLocalDate(profileId);

  return notes.map(note =>

    getNoteDisplay(

      note,

      { profileId, today }

    )

  );

}

export function getNotesWidget(

  profileId = getActiveProfileId()

) {

  validateProfile(profileId);

  const queue = getNotesQueue(profileId);

  if (!queue.length) {

    return {

      note: null,

      index: 0,

      position: 0,

      total: 0,

      queue: [],

      stack: []

    };

  }

  const selectedKey =

    widgetSelections.get(profileId);

  const selectedIndex = queue.findIndex(

    note => note.key === selectedKey

  );

  const index = Math.max(0, selectedIndex);

  // Rotate the visible stack without changing
  // the canonical priority order.

  const stack = [

    ...queue.slice(index),

    ...queue.slice(0, index)

  ];

  return {

    note: clone(queue[index]),

    index,

    position: index + 1,

    total: queue.length,

    queue: clone(queue),

    stack: clone(stack)

  };

}

function emitQueueChanged(

  profileId,

  reason

) {

  const widget = getNotesWidget(profileId);

  emit(EVENTS.NOTE_QUEUE_CHANGED, {

    profileId,

    reason,

    ...widget

  });

  return widget;

}

export function moveNotesWidget(

  amount,

  profileId = getActiveProfileId()

) {

  validateProfile(profileId);

  if (!Number.isInteger(amount)) {

    throw new NotesError(
      "Invalid widget offset.",
      "INVALID_OFFSET"
    );

  }

  const widget = getNotesWidget(profileId);

  if (!widget.total) {

    return widget;

  }

  const index = (

    (

      (widget.index + amount) %

      widget.total

    ) +

    widget.total

  ) % widget.total;

  widgetSelections.set(

    profileId,

    widget.queue[index].key

  );

  return emitQueueChanged(

    profileId,

    "widget-navigation"

  );

}

export function nextNote(

  profileId = getActiveProfileId()

) {

  return moveNotesWidget(1, profileId);

}

export function previousNote(

  profileId = getActiveProfileId()

) {

  return moveNotesWidget(-1, profileId);

}

export function resetNotesWidget(

  profileId = getActiveProfileId()

) {

  validateProfile(profileId);

  widgetSelections.delete(profileId);

  return emitQueueChanged(

    profileId,

    "widget-reset"

  );

}

// --------------------------------------------------
// Preserve queue position during removal
// --------------------------------------------------

function getAffectedProfiles(scope) {

  return scope === SHARED_SCOPE

    ? ["ananel", "milena"]

    : [validateProfile(scope)];

}

function captureWidgetPositions(scope) {

  return new Map(

    getAffectedProfiles(scope).map(

      profileId => [

        profileId,

        getNotesWidget(profileId)

      ]

    )

  );

}

function restoreWidgetPositions(

  snapshots,

  removedKey

) {

  for (const [profileId, previous] of snapshots) {

    const queue = getNotesQueue(profileId);

    if (!queue.length) {

      widgetSelections.delete(profileId);

      continue;

    }

    const previousKey = previous.note?.key;

    if (

      previousKey &&

      previousKey !== removedKey &&

      queue.some(note =>

        note.key === previousKey

      )

    ) {

      widgetSelections.set(

        profileId,

        previousKey

      );

      continue;

    }

    // If the visible note was removed,
    // show the next note in the old queue.

    let next = null;

    for (

      let offset = 1;

      offset < previous.total;

      offset++

    ) {

      const index = (

        previous.index + offset

      ) % previous.total;

      const candidate =

        previous.queue[index];

      next = queue.find(note =>

        note.key === candidate.key

      );

      if (next) {

        break;

      }

    }

    widgetSelections.set(

      profileId,

      (next || queue[0]).key

    );

  }

}

// --------------------------------------------------
// System events
// --------------------------------------------------

function emitNotesChanged(

  scope,

  reason,

  note = null,

  {

    resetQueue = true

  } = {}

) {

  const affectedProfiles =

    getAffectedProfiles(scope);

  if (resetQueue) {

    for (const profileId of affectedProfiles) {

      widgetSelections.delete(profileId);

    }

  }

  emit(EVENTS.NOTES_CHANGED, {

    profileId: scope,

    reason,

    note: note ? clone(note) : null

  });

  const activeProfileId =

    getActiveProfileId();

  if (affectedProfiles.includes(activeProfileId)) {

    emitQueueChanged(

      activeProfileId,

      reason

    );

  }

}

// --------------------------------------------------
// Create note
// --------------------------------------------------

export function createNote(

  value,

  {

    profileId = getActiveProfileId()

  } = {}

) {

  const scope = validateScope(profileId);

  return enqueue(scope, async () => {

    const library = clone(

      requireLibrary(scope)

    );

    const now = new Date().toISOString();

    const automaticColor =

      value.color == null;

    const color = automaticColor

      ? library.nextPaperColor

      : normalizeColor(value.color);

    const note = normalizeNote({

      ...value,

      id: `note-${crypto.randomUUID()}`,

      profileId: scope,

      color,

      status: NOTE_STATUS.ACTIVE,

      createdAt: now,

      updatedAt: now,

      completedAt: null

    }, scope);

    library.notes.push(note);

    // Alternate automatically assigned colors.
    // Existing notes never change their colors.

    if (automaticColor) {

      library.nextPaperColor =

        color === NOTE_COLOR.IVORY

          ? NOTE_COLOR.PINK

          : NOTE_COLOR.IVORY;

    }

    await saveLibrary(scope, library);

    emitNotesChanged(

      scope,

      "note-created",

      note

    );

    return clone(note);

  });

}

// --------------------------------------------------
// Update note
// --------------------------------------------------

export function updateNote(

  noteId,

  changes,

  {

    profileId = getActiveProfileId()

  } = {}

) {

  const scope = validateScope(profileId);

  return enqueue(scope, async () => {

    const current = requireNoteInScope(

      noteId,

      scope

    );

    const library = clone(

      requireLibrary(scope)

    );

    const index = library.notes.findIndex(

      note => note.id === noteId

    );

    const updated = normalizeNote({

      ...current,

      ...changes,

      id: current.id,

      profileId: scope,

      status: current.status,

      createdAt: current.createdAt,

      completedAt: current.completedAt,

      updatedAt: current.updatedAt

    }, scope);

    if (

      JSON.stringify(current) ===

      JSON.stringify(updated)

    ) {

      return clone(current);

    }

    updated.updatedAt =

      new Date().toISOString();

    library.notes[index] = updated;

    await saveLibrary(scope, library);

    // Only changes affecting urgency reset
    // the manually selected widget position.

    const urgencyChanged =

      current.dueDate !== updated.dueDate ||

      current.priority !== updated.priority;

    emitNotesChanged(

      scope,

      "note-updated",

      updated,

      {

        resetQueue: urgencyChanged

      }

    );

    return clone(updated);

  });

}

// --------------------------------------------------
// Priority and paper color shortcuts
// --------------------------------------------------

export function setNotePriority(

  noteId,

  priority,

  options = {}

) {

  return updateNote(

    noteId,

    { priority },

    options

  );

}

export function setNoteColor(

  noteId,

  color,

  options = {}

) {

  return updateNote(

    noteId,

    { color },

    options

  );

}

export function setNoteDueDate(

  noteId,

  dueDate,

  options = {}

) {

  return updateNote(

    noteId,

    { dueDate },

    options

  );

}

// --------------------------------------------------
// Duplicate note
// --------------------------------------------------

export function duplicateNote(

  noteId,

  {

    profileId = getActiveProfileId()

  } = {}

) {

  const scope = validateScope(profileId);

  const source = requireNoteInScope(

    noteId,

    scope

  );

  return createNote({

    title: source.title,

    text: source.text,

    dueDate: source.dueDate,

    priority: source.priority,

    visibility: source.visibility

  }, {

    profileId: scope

  });

}

// --------------------------------------------------
// Complete note
// --------------------------------------------------

export function completeNote(

  noteId,

  {

    profileId = getActiveProfileId()

  } = {}

) {

  const scope = validateScope(profileId);

  return enqueue(scope, async () => {

    const current = requireNoteInScope(

      noteId,

      scope

    );

    if (current.status === NOTE_STATUS.COMPLETED) {

      return clone(current);

    }

    const snapshots =

      captureWidgetPositions(scope);

    const library = clone(

      requireLibrary(scope)

    );

    const index = library.notes.findIndex(

      note => note.id === noteId

    );

    const now = new Date().toISOString();

    const completed = normalizeNote({

      ...current,

      status: NOTE_STATUS.COMPLETED,

      completedAt: now,

      updatedAt: now

    }, scope);

    library.notes[index] = completed;

    await saveLibrary(scope, library);

    restoreWidgetPositions(

      snapshots,

      getNoteKey(current)

    );

    emit(EVENTS.NOTE_COMPLETED, {

      profileId: scope,

      note: clone(completed)

    });

    emitNotesChanged(

      scope,

      "note-completed",

      completed,

      {

        resetQueue: false

      }

    );

    return clone(completed);

  });

}

// --------------------------------------------------
// Restore completed note
// --------------------------------------------------

export function restoreNote(

  noteId,

  {

    profileId = getActiveProfileId()

  } = {}

) {

  const scope = validateScope(profileId);

  return enqueue(scope, async () => {

    const current = requireNoteInScope(

      noteId,

      scope

    );

    if (current.status === NOTE_STATUS.ACTIVE) {

      return clone(current);

    }

    const library = clone(

      requireLibrary(scope)

    );

    const index = library.notes.findIndex(

      note => note.id === noteId

    );

    const restored = normalizeNote({

      ...current,

      status: NOTE_STATUS.ACTIVE,

      completedAt: null,

      updatedAt: new Date().toISOString()

    }, scope);

    library.notes[index] = restored;

    await saveLibrary(scope, library);

    emit(EVENTS.NOTE_RESTORED, {

      profileId: scope,

      note: clone(restored)

    });

    emitNotesChanged(

      scope,

      "note-restored",

      restored

    );

    return clone(restored);

  });

}

// --------------------------------------------------
// Delete note
// --------------------------------------------------

export function deleteNote(

  noteId,

  {

    profileId = getActiveProfileId(),

    confirmed = false

  } = {}

) {

  const scope = validateScope(profileId);

  return enqueue(scope, async () => {

    if (confirmed !== true) {

      throw new NotesError(
        "Note deletion requires confirmation.",
        "CONFIRMATION_REQUIRED"
      );

    }

    validateNoteId(noteId);

    const library = clone(

      requireLibrary(scope)

    );

    const note = library.notes.find(

      item => item.id === noteId

    );

    if (!note) {

      return false;

    }

    const snapshots =

      captureWidgetPositions(scope);

    library.notes = library.notes.filter(

      item => item.id !== noteId

    );

    await saveLibrary(scope, library);

    const key = getNoteKey(note);

    restoreWidgetPositions(

      snapshots,

      key

    );

    for (

      const [profile, selection]

      of applicationSelections

    ) {

      if (selection.key === key) {

        applicationSelections.delete(profile);

      }

    }

    emit(EVENTS.NOTE_DELETED, {

      profileId: scope,

      noteId,

      note: clone(note)

    });

    emitNotesChanged(

      scope,

      "note-deleted",

      note,

      {

        resetQueue: false

      }

    );

    return true;

  });

}

// --------------------------------------------------
// Clear completed archive
// --------------------------------------------------

export function clearCompletedNotes({

  profileId = getActiveProfileId(),

  confirmed = false

} = {}) {

  const scope = validateScope(profileId);

  return enqueue(scope, async () => {

    if (confirmed !== true) {

      throw new NotesError(
        "Clearing the archive requires confirmation.",
        "CONFIRMATION_REQUIRED"
      );

    }

    const library = clone(

      requireLibrary(scope)

    );

    const removed = library.notes.filter(

      note =>

        note.status === NOTE_STATUS.COMPLETED

    );

    if (!removed.length) {

      return 0;

    }

    const removedKeys = new Set(

      removed.map(getNoteKey)

    );

    library.notes = library.notes.filter(

      note =>

        note.status !== NOTE_STATUS.COMPLETED

    );

    await saveLibrary(scope, library);

    for (

      const [profile, selection]

      of applicationSelections

    ) {

      if (removedKeys.has(selection.key)) {

        applicationSelections.delete(profile);

      }

    }

    emitNotesChanged(

      scope,

      "archive-cleared",

      null,

      {

        resetQueue: false

      }

    );

    return removed.length;

  });

}

// --------------------------------------------------
// Notes application selection
// --------------------------------------------------

export function getNoteSelection(

  profileId = getActiveProfileId()

) {

  validateProfile(profileId);

  const selection =

    applicationSelections.get(profileId);

  if (!selection) {

    return null;

  }

  const note = getNote(

    selection.noteId,

    {

      profileId,

      noteScope: selection.noteScope

    }

  );

  if (!note) {

    applicationSelections.delete(profileId);

    return null;

  }

  return {

    ...clone(selection),

    note: getNoteDisplay(

      note,

      { profileId }

    )

  };

}

export function selectNote(

  noteId,

  {

    profileId = getActiveProfileId(),

    noteScope = null,

    source = "notes"

  } = {}

) {

  validateProfile(profileId);

  const note = getNote(

    noteId,

    {

      profileId,

      noteScope

    }

  );

  if (!note) {

    throw new NotesError(
      "Selected note is unavailable.",
      "NOTE_NOT_FOUND"
    );

  }

  const selection = {

    noteId: note.id,

    noteScope: note.profileId,

    key: getNoteKey(note)

  };

  applicationSelections.set(

    profileId,

    selection

  );

  emit(EVENTS.NOTE_SELECTED, {

    profileId,

    source,

    ...selection,

    note: clone(note)

  });

  return getNoteSelection(profileId);

}

export function clearNoteSelection(

  profileId = getActiveProfileId()

) {

  validateProfile(profileId);

  applicationSelections.delete(profileId);

  emit(EVENTS.NOTE_SELECTED, {

    profileId,

    noteId: null,

    noteScope: null,

    note: null

  });

  return null;

}

export function selectWidgetNote(

  profileId = getActiveProfileId()

) {

  const widget = getNotesWidget(profileId);

  if (!widget.note) {

    return null;

  }

  return selectNote(

    widget.note.id,

    {

      profileId,

      noteScope: widget.note.profileId,

      source: "notes-widget"

    }

  );

}

// --------------------------------------------------
// Backup and export
// --------------------------------------------------

export function exportNotes(

  scope = getActiveProfileId()

) {

  validateScope(scope);

  const library = requireLibrary(scope);

  return JSON.stringify({

    format: "dual-notes",

    version: 1,

    scope,

    exportedAt: new Date().toISOString(),

    nextPaperColor: library.nextPaperColor,

    notes: clone(library.notes)

  }, null, 2);

}

// --------------------------------------------------
// Import backup
// --------------------------------------------------

export function importNotes(

  value,

  {

    profileId = getActiveProfileId(),

    confirmed = false

  } = {}

) {

  const scope = validateScope(profileId);

  return enqueue(scope, async () => {

    if (confirmed !== true) {

      throw new NotesError(
        "Notes import requires confirmation.",
        "CONFIRMATION_REQUIRED"
      );

    }

    const data =

      typeof value === "string"

        ? JSON.parse(value)

        : value;

    if (

      data?.format !== "dual-notes" ||

      data.version !== 1 ||

      !Array.isArray(data.notes)

    ) {

      throw new NotesError(
        "Unsupported notes import.",
        "INVALID_IMPORT"
      );

    }

    const library = clone(

      requireLibrary(scope)

    );

    const wasEmpty =

      library.notes.length === 0;

    const existing = new Map(

      library.notes.map(note => [

        note.id,

        note

      ])

    );

    let imported = 0;

    let skipped = 0;

    let conflicts = 0;

    for (const value of data.notes) {

      const note = normalizeNote({

        ...value,

        visibility: data.scope === scope

          ? value.visibility

          : NOTE_VISIBILITY.PRIVATE

      }, scope);

      const current = existing.get(note.id);

      if (current) {

        if (

          JSON.stringify(current) ===

          JSON.stringify(note)

        ) {

          skipped++;

          continue;

        }

        // Preserve both conflicting versions.

        const copy = {

          ...note,

          id: `note-${crypto.randomUUID()}`,

          visibility: NOTE_VISIBILITY.PRIVATE

        };

        library.notes.push(copy);

        existing.set(copy.id, copy);

        imported++;

        conflicts++;

        continue;

      }

      library.notes.push(note);

      existing.set(note.id, note);

      imported++;

    }

    if (imported > 0) {

      if (

        wasEmpty &&

        data.nextPaperColor != null

      ) {

        library.nextPaperColor =

          normalizeColor(data.nextPaperColor);

      }

      await saveLibrary(scope, library);

      emitNotesChanged(

        scope,

        "notes-imported"

      );

    }

    return {

      imported,

      skipped,

      conflicts

    };

  });

}

// --------------------------------------------------
// Cloud synchronization preparation
// --------------------------------------------------

export function reloadNotes(

  scope = getActiveProfileId()

) {

  return enqueue(scope, async () => {

    const library = await loadLibrary(scope);

    emitNotesChanged(

      scope,

      "library-reloaded"

    );

    return library;

  });

}

// --------------------------------------------------
// Date and timezone refresh
// --------------------------------------------------

export function refreshNotesDate(

  reason = "date-refreshed"

) {

  if (!initialized) {

    return null;

  }

  const profileId = getActiveProfileId();

  widgetSelections.delete(profileId);

  emit(EVENTS.NOTES_CHANGED, {

    profileId,

    reason,

    today: getLocalDate(profileId)

  });

  return emitQueueChanged(

    profileId,

    reason

  );

}

on(TIME_EVENTS.DATE_CHANGED, (detail) => {

  if (detail?.reason === "profile-changed") {

    return;

  }

  refreshNotesDate("date-changed");

});

on(TIME_EVENTS.TIMEZONE_CHANGED, (detail) => {

  if (detail?.reason === "profile-changed") {

    return;

  }

  refreshNotesDate("timezone-changed");

});

// --------------------------------------------------
// Profile integration
// --------------------------------------------------

on(EVENTS.PROFILE_CHANGED, () => {

  if (!initialized) {

    return;

  }

  const profileId = getActiveProfileId();

  emit(EVENTS.NOTES_CHANGED, {

    profileId,

    reason: "profile-changed"

  });

  emitQueueChanged(

    profileId,

    "profile-changed"

  );

});

// --------------------------------------------------
// Public interface
// --------------------------------------------------

export const notesManager = Object.freeze({

  initialize: initializeNotes,

  reload: reloadNotes,

  getNotes,

  getNote,

  getActiveNotes,

  getCompletedNotes,

  getStatistics: getNotesStatistics,

  getDueInfo,

  getPriorityInfo,

  getPaperStyle,

  getDisplay: getNoteDisplay,

  create: createNote,

  update: updateNote,

  duplicate: duplicateNote,

  remove: deleteNote,

  complete: completeNote,

  restore: restoreNote,

  clearCompleted: clearCompletedNotes,

  setPriority: setNotePriority,

  setColor: setNoteColor,

  setDueDate: setNoteDueDate,

  getQueue: getNotesQueue,

  getWidget: getNotesWidget,

  moveWidget: moveNotesWidget,

  next: nextNote,

  previous: previousNote,

  resetWidget: resetNotesWidget,

  getSelection: getNoteSelection,

  select: selectNote,

  clearSelection: clearNoteSelection,

  selectWidgetNote,

  refreshDate: refreshNotesDate,

  export: exportNotes,

  import: importNotes

});

export default notesManager;
