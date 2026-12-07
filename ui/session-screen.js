/**
 * DUAL.
 * Session Screen Interface
 *
 * Foundation — 01.8
 * Version: 1.0.0
 *
 * System entry, visual lock, session exit
 * and working day exit interface.
 *
 * Business logic belongs to the core controllers.
 * This module owns presentation and user interaction.
 */

import lifecycle from "../core/lifecycle.js";
import connectivity from "../core/connectivity.js";
import sessionLifecycle from "../core/session-lifecycle.js";
import sessionAppearance from "../core/session-appearance.js";
import illustrationResolver from "../core/illustration-resolver.js";
import {
  createAppearanceIcon
} from "../core/appearance-icons.js";
import {
  EVENTS,
  on,
  emit
} from "../core/events.js";

import { CONFIG } from "../core/config.js";

import {
  readRecord,
  write
} from "../core/storage.js";

// ==================================================
// Configuration
// ==================================================

export const SESSION_SCREEN_VERSION = "1.1.0";

const MOBILE_QUERY = "(max-width: 600px)";

const CLOCK_INTERVAL = 1000;

const PHRASES_KEY = "appearance/break-phrases";

const PHRASES_SCHEMA_VERSION = 1;

const PHRASES_LOCK =
  `${CONFIG.storage.local.namespace}:system:break-phrases`;

const MAX_PHRASE_LENGTH = 240;

const MAX_PHRASES = 500;

const SYSTEM_TIME_ZONE = null;

const SCREEN_STATES = lifecycle.states;

const CONNECTION_MODES = connectivity.modes;

const ACTIONS = Object.freeze({

  RESUME: "resume",

  START_SESSION: "start-session",

  START_DAY: "start-day",

  REPLACE_SESSION: "replace-session",

  REPLACE_DAY: "replace-day",

  LOCK: "lock",

  END_SESSION: "end-session",

  END_DAY: "end-day",

  CHANGE_CONNECTION: "change-connection"

});

// ==================================================
// Default break phrases
// ==================================================

export const DEFAULT_BREAK_PHRASES = Object.freeze([

  "Работа не волк, но подозрительно близко.",

  "Еду возьми, женщина.",

  "Работаем над тем, чтобы не работать.",

  "Ушла по нерабочим обстоятельствам.",

  "Кофе сам себя не выпьет.",

  "Ушла на дозаправку.",

  "Рабочий стол работает столом.",

  "Перерыв по кофетехническим причинам.",

  "Предприятие в режиме энергосбережения.",

  "Деловая женщина временно неделовая."

]);

// ==================================================
// Errors
// ==================================================

export class SessionScreenError extends Error {

  constructor(
    message,
    code = "SESSION_SCREEN_ERROR"
  ) {

    super(message);

    this.name = "SessionScreenError";

    this.code = code;

  }

}

function fail(message, code) {

  return new SessionScreenError(
    message,
    code
  );

}

// ==================================================
// Basic utilities
// ==================================================

function clone(value) {

  return structuredClone(value);

}

function nowISO() {

  return new Date().toISOString();

}

function isMobile() {

  return typeof matchMedia === "function" &&
    matchMedia(MOBILE_QUERY).matches;

}

function pad(value) {

  return String(value).padStart(2, "0");

}

function createId(prefix) {

  return `${prefix}-${crypto.randomUUID()}`;

}

function createElement(
  tag,
  className = "",
  content = null
) {

  const element =
    document.createElement(tag);

  if (className) {

    element.className = className;

  }

  if (content !== null) {

    element.textContent = String(content);

  }

  return element;

}

function createButton(
  label,
  className,
  handler
) {

  const button = createElement(
    "button",
    className,
    label
  );

  button.type = "button";

  button.addEventListener(
    "click",
    handler
  );

  return button;

}

function createIcon(name) {

  const paths = {

    coffee: [
      "M3 8h14v5a6 6 0 0 1-6 6H9a6 6 0 0 1-6-6Z",
      "M17 9h2a3 3 0 0 1 0 6h-2",
      "M6 2v3",
      "M10 2v3",
      "M14 2v3",
      "M2 22h19"
    ],

    lock: [
      "M5 11h14v10H5z",
      "M8 11V7a4 4 0 0 1 8 0v4",
      "M12 15v2"
    ],

    logout: [
      "M10 17l5-5-5-5",
      "M15 12H3",
      "M13 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6"
    ],

    moon: [
      "M20.9 13.35A9 9 0 0 1 10.65 3.1 9 9 0 1 0 20.9 13.35Z"
    ],

    check: [
      "M4 12l5 5L20 6"
    ],

    warning: [
      "M10.3 3.5L2 19a1 1 0 0 0 .9 1.5h18.2A1 1 0 0 0 22 19L13.7 3.5a2 2 0 0 0-3.4 0Z",
      "M12 9v4",
      "M12 16v.1"
    ],

    refresh: [
      "M20 11a8 8 0 1 0-2 6",
      "M20 4v7h-7"
    ],

    close: [
      "M6 6l12 12",
      "M18 6L6 18"
    ],

    calendar: [
      "M4 5h16v16H4z",
      "M8 2v6",
      "M16 2v6",
      "M4 10h16"
    ],

    clock: [
      "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z",
      "M12 7v5l3 2"
    ],

    image: [
      "M3 4h18v16H3z",
      "M3 16l5-5 4 4 3-3 6 6",
      "M15 8h.01"
    ]

  };

  const namespace =
    "http://www.w3.org/2000/svg";

  const svg =
    document.createElementNS(
      namespace,
      "svg"
    );

  svg.setAttribute(
    "viewBox",
    "0 0 24 24"
  );

  svg.setAttribute(
    "fill",
    "none"
  );

  svg.setAttribute(
    "stroke",
    "currentColor"
  );

  svg.setAttribute(
    "stroke-width",
    "1.5"
  );

  svg.setAttribute(
    "stroke-linecap",
    "round"
  );

  svg.setAttribute(
    "stroke-linejoin",
    "round"
  );

  svg.setAttribute(
    "aria-hidden",
    "true"
  );

  svg.classList.add(
    "dual-session-icon"
  );

  for (const definition of paths[name] || []) {

    const path =
      document.createElementNS(
        namespace,
        "path"
      );

    path.setAttribute(
      "d",
      definition
    );

    svg.append(path);

  }

  return svg;

}

function safeEmit(eventName, detail) {

  if (typeof eventName !== "string") {

    return;

  }

  try {

    emit(eventName, detail);

  } catch (error) {

    console.error(
      "[DUAL Session Screen] Event failed.",
      error
    );

  }

}

// ==================================================
// Time presentation
// ==================================================

function getCalendarParts(value = new Date()) {

  const options = {

    calendar: "gregory",

    numberingSystem: "latn",

    year: "numeric",

    month: "2-digit",

    day: "2-digit",

    hour: "2-digit",

    minute: "2-digit",

    second: "2-digit",

    hourCycle: "h23"

  };

  if (SYSTEM_TIME_ZONE) {

    options.timeZone =
      SYSTEM_TIME_ZONE;

  }

  const parts = new Intl.DateTimeFormat(
    "en-GB",
    options
  ).formatToParts(value);

  const read = type =>
    parts.find(
      part => part.type === type
    )?.value;

  return {

    year: Number(read("year")),

    month: Number(read("month")),

    day: Number(read("day")),

    hour: Number(read("hour")),

    minute: Number(read("minute")),

    second: Number(read("second"))

  };

}

export function getSessionCalendarDate(
  value = new Date()
) {

  const parts =
    getCalendarParts(value);

  return (
    `${String(parts.year).padStart(4, "0")}-` +
    `${pad(parts.month)}-` +
    `${pad(parts.day)}`
  );

}

function formatClock(
  value = new Date(),
  settings = {}
) {

  const options = {

    hour: "2-digit",

    minute: "2-digit",

    hour12:
      settings.clockFormat === "12h"

  };

  if (settings.showSeconds === true) {

    options.second = "2-digit";

  }

  if (SYSTEM_TIME_ZONE) {

    options.timeZone =
      SYSTEM_TIME_ZONE;

  }

  return new Intl.DateTimeFormat(
    "ru-RU",
    options
  ).format(value);

}

function formatTime(value) {

  if (!value) {

    return "—";

  }

  const date = new Date(value);

  if (!Number.isFinite(date.getTime())) {

    return "—";

  }

  return formatClock(
    date,
    {
      clockFormat: "24h"
    }
  );

}

function formatActualDate(
  value = new Date()
) {

  const options = {

    day: "numeric",

    month: "long",

    year: "numeric"

  };

  if (SYSTEM_TIME_ZONE) {

    options.timeZone =
      SYSTEM_TIME_ZONE;

  }

  return new Intl.DateTimeFormat(
    "ru-RU",
    options
  ).format(value);

}

function formatWeekday(
  value = new Date()
) {

  const options = {

    weekday: "long"

  };

  if (SYSTEM_TIME_ZONE) {

    options.timeZone =
      SYSTEM_TIME_ZONE;

  }

  return new Intl.DateTimeFormat(
    "ru-RU",
    options
  ).format(value);

}

function formatWorkingDate(value) {

  if (

    typeof value !== "string" ||

    !/^\d{4}-\d{2}-\d{2}$/.test(value)

  ) {

    return "Не назначена";

  }

  const date = new Date(
    `${value}T00:00:00.000Z`
  );

  if (

    !Number.isFinite(date.getTime()) ||

    date.toISOString().slice(0, 10) !== value

  ) {

    return "Некорректная дата";

  }

  // A working date is a calendar date,
  // not a UTC instant.

  return new Intl.DateTimeFormat(
    "ru-RU",
    {

      day: "numeric",

      month: "long",

      year: "numeric",

      timeZone: "UTC"

    }
  ).format(date);

}

export function getSessionGreeting(
  value = new Date()
) {

  const hour =
    getCalendarParts(value).hour;

  if (hour >= 5 && hour < 12) {

    return "Доброе утро!";

  }

  if (hour >= 12 && hour < 18) {

    return "Добрый день!";

  }

  if (hour >= 18 && hour < 23) {

    return "Добрый вечер!";

  }

  return "Доброй ночи!";

}

export function getElapsedDuration(
  startedAt,
  endedAt = Date.now(),
  clockOrderUncertain = false
) {

  const start = Date.parse(startedAt);

  const end = typeof endedAt === "number"
    ? endedAt
    : Date.parse(endedAt);

  if (

    !Number.isFinite(start) ||

    !Number.isFinite(end) ||

    end < start ||

    clockOrderUncertain === true

  ) {

    return {

      valid: false,

      milliseconds: null,

      hours: null,

      minutes: null,

      label: "Время требует уточнения"

    };

  }

  const milliseconds = end - start;

  const totalMinutes =
    Math.floor(milliseconds / 60000);

  const hours =
    Math.floor(totalMinutes / 60);

  const minutes =
    totalMinutes % 60;

  return {

    valid: true,

    milliseconds,

    hours,

    minutes,

    label:
      hours > 0
        ? `${hours} ч ${minutes} мин`
        : `${minutes} мин`

  };

}

// ==================================================
// Break phrase storage
// ==================================================

let phraseRecord = null;

let phraseRevision = 0;

let lastPhraseId = null;

function createDefaultPhraseRecord() {

  return {

    schemaVersion:
      PHRASES_SCHEMA_VERSION,

    enabled: true,

    phrases:
      DEFAULT_BREAK_PHRASES.map(
        (text, index) => ({

          id: `default-${index + 1}`,

          text,

          enabled: true

        })
      ),

    updatedAt: null

  };

}

function normalizePhraseText(value) {

  if (

    typeof value !== "string" ||

    !value.trim() ||

    value.trim().length >
      MAX_PHRASE_LENGTH

  ) {

    throw fail(
      "Некорректный текст фразы.",
      "INVALID_BREAK_PHRASE"
    );

  }

  return value.trim();

}

function normalizePhraseRecord(value) {

  if (

    !value ||

    value.schemaVersion !==
      PHRASES_SCHEMA_VERSION ||

    !Array.isArray(value.phrases) ||

    value.phrases.length > MAX_PHRASES

  ) {

    throw fail(
      "Настройки фраз повреждены.",
      "INVALID_BREAK_PHRASE_RECORD"
    );

  }

  const ids = new Set();

  const phrases =
    value.phrases.map(item => {

      if (

        !item ||

        typeof item.id !== "string" ||

        !item.id.trim() ||

        ids.has(item.id)

      ) {

        throw fail(
          "Некорректный идентификатор фразы.",
          "INVALID_BREAK_PHRASE_ID"
        );

      }

      ids.add(item.id);

      return {

        id: item.id,

        text:
          normalizePhraseText(item.text),

        enabled:
          item.enabled !== false

      };

    });

  return {

    schemaVersion:
      PHRASES_SCHEMA_VERSION,

    enabled:
      value.enabled !== false,

    phrases,

    updatedAt:
      value.updatedAt ?? null

  };

}

async function readPhraseRecord() {

  const record = await readRecord(

    PHRASES_KEY,

    {

      provider: "local",

      scope: "system",

      maxSchemaVersion:
        PHRASES_SCHEMA_VERSION

    }

  );

  if (!record) {

    return {

      revision: 0,

      data: createDefaultPhraseRecord()

    };

  }

  return {

    revision: record.revision,

    data:
      normalizePhraseRecord(
        record.data
      )

  };

}

export async function reloadBreakPhrases() {

  const record =
    await readPhraseRecord();

  phraseRevision =
    record.revision;

  phraseRecord =
    record.data;

  return getBreakPhraseSettings();

}

export function getBreakPhraseSettings() {

  return {

    revision: phraseRevision,

    ...clone(
      phraseRecord ||
      createDefaultPhraseRecord()
    )

  };

}

async function mutateBreakPhrases(
  callback,
  {
    expectedRevision
  } = {}
) {

  if (

    typeof navigator.locks?.request !==
      "function"

  ) {

    throw fail(
      "Безопасное сохранение настроек недоступно.",
      "BREAK_PHRASES_LOCK_UNAVAILABLE"
    );

  }

  return navigator.locks.request(

    PHRASES_LOCK,

    {
      mode: "exclusive"
    },

    async () => {

      const record =
        await readPhraseRecord();

      if (

        expectedRevision !== undefined &&

        record.revision !== expectedRevision

      ) {

        throw fail(
          "Настройки фраз изменились. Обновите список.",
          "BREAK_PHRASES_REVISION_CONFLICT"
        );

      }

      const draft =
        clone(record.data);

      callback(draft);

      draft.updatedAt = nowISO();

      const normalized =
        normalizePhraseRecord(draft);

      const saved = await write(

        PHRASES_KEY,

        normalized,

        {

          provider: "local",

          scope: "system",

          schemaVersion:
            PHRASES_SCHEMA_VERSION,

          expectedRevision:
            record.revision,

          visibility: "private",

          source: "session-screen",

          operationId:
            createId("break-phrases")

        }

      );

      const verified =
        await readPhraseRecord();

      if (

        saved.revision !==
          verified.revision ||

        JSON.stringify(verified.data) !==
          JSON.stringify(normalized)

      ) {

        throw fail(
          "Сохранение фраз не подтверждено.",
          "BREAK_PHRASES_SAVE_UNVERIFIED"
        );

      }

      phraseRecord =
        verified.data;

      phraseRevision =
        verified.revision;

      return getBreakPhraseSettings();

    }

  );

}

export function addBreakPhrase(
  text,
  options = {}
) {

  const id =
    createId("phrase");

  return mutateBreakPhrases(

    draft => {

      draft.phrases.push({

        id,

        text:
          normalizePhraseText(text),

        enabled: true

      });

    },

    options

  );

}

export function updateBreakPhrase(
  id,
  patch,
  options = {}
) {

  return mutateBreakPhrases(

    draft => {

      const phrase =
        draft.phrases.find(
          item => item.id === id
        );

      if (!phrase) {

        throw fail(
          "Фраза не найдена.",
          "BREAK_PHRASE_NOT_FOUND"
        );

      }

      if (patch.text !== undefined) {

        phrase.text =
          normalizePhraseText(
            patch.text
          );

      }

      if (patch.enabled !== undefined) {

        if (typeof patch.enabled !== "boolean") {

          throw fail(
            "Некорректное состояние фразы.",
            "INVALID_PHRASE_STATE"
          );

        }

        phrase.enabled =
          patch.enabled;

      }

    },

    options

  );

}

export function deleteBreakPhrase(
  id,
  {
    confirmed = false,
    ...options
  } = {}
) {

  if (confirmed !== true) {

    throw fail(
      "Удаление требует подтверждения.",
      "CONFIRMATION_REQUIRED"
    );

  }

  return mutateBreakPhrases(

    draft => {

      if (!draft.phrases.some(
        item => item.id === id
      )) {

        throw fail(
          "Фраза не найдена.",
          "BREAK_PHRASE_NOT_FOUND"
        );

      }

      draft.phrases =
        draft.phrases.filter(
          item => item.id !== id
        );

    },

    options

  );

}

export function setBreakPhrasesEnabled(
  enabled,
  options = {}
) {

  if (typeof enabled !== "boolean") {

    throw fail(
      "Некорректное состояние банка фраз.",
      "INVALID_PHRASE_STATE"
    );

  }

  return mutateBreakPhrases(

    draft => {

      draft.enabled = enabled;

    },

    options

  );

}

export function resetBreakPhrases({
  confirmed = false,
  ...options
} = {}) {

  if (confirmed !== true) {

    throw fail(
      "Сброс требует подтверждения.",
      "CONFIRMATION_REQUIRED"
    );

  }

  return mutateBreakPhrases(

    draft => {

      Object.assign(
        draft,
        createDefaultPhraseRecord()
      );

    },

    options

  );

}

function chooseBreakPhrase() {

  const record =
    phraseRecord ||
    createDefaultPhraseRecord();

  if (!record.enabled) {

    return null;

  }

  const enabled =
    record.phrases.filter(
      item => item.enabled
    );

  if (!enabled.length) {

    return null;

  }

  const candidates =
    enabled.length > 1
      ? enabled.filter(
        item => item.id !== lastPhraseId
      )
      : enabled;

  const index =
    Math.floor(
      Math.random() * candidates.length
    );

  const selected =
    candidates[index];

  lastPhraseId =
    selected.id;

  return clone(selected);

}

// ==================================================
// Entry state model
// ==================================================

export function getEntryModel(
  state,
  date = new Date()
) {

  const workingDay =
    state?.workingDay || null;

  const session =
    state?.session || null;

  if (session && workingDay) {

    return {

      type: "resume-session",

      heading: "Продолжим?",

      primary: {

        action: ACTIONS.RESUME,

        label: "Продолжить сессию"

      },

      alternatives: [

        {

          action:
            ACTIONS.REPLACE_SESSION,

          label:
            "Начать новую сессию"

        },

        {

          action:
            ACTIONS.REPLACE_DAY,

          label:
            "Начать новый день"

        }

      ],

      dateEditable: false

    };

  }

  if (workingDay) {

    return {

      type: "continue-working-day",

      heading: "Ещё одна сессия?",

      primary: {

        action:
          ACTIONS.START_SESSION,

        label:
          "Начать сессию"

      },

      alternatives: [

        {

          action:
            ACTIONS.REPLACE_DAY,

          label:
            "Начать новый день"

        },

        {

          action:
            ACTIONS.END_DAY,

          label:
            "Завершить рабочий день"

        }

      ],

      dateEditable: false

    };

  }

  return {

    type: "start-working-day",

    heading:
      getSessionGreeting(date),

    primary: {

      action:
        ACTIONS.START_DAY,

      label:
        "Начать рабочий день"

    },

    alternatives: [],

    dateEditable: true

  };

}

// ==================================================
// Confirmation definitions
// ==================================================

function getConfirmationDefinition(action) {

  switch (action) {

    case ACTIONS.END_SESSION:

      return {

        heading:
          "На этом всё?",

        icon: "logout",

        description:
          "Текущая сессия завершится. Рабочий день останется открытым.",

        primaryLabel:
          "Завершить сессию",

        requiresDate: false,

        includesWorkingDay: false

      };

    case ACTIONS.END_DAY:

      return {

        heading:
          "На сегодня всё?",

        icon: "moon",

        description:
          "Рабочий день и активная сессия будут завершены. История сохранится.",

        primaryLabel:
          "Завершить рабочий день",

        requiresDate: false,

        includesWorkingDay: true

      };

    case ACTIONS.REPLACE_SESSION:

      return {

        heading:
          "Новая сессия?",

        icon: "refresh",

        description:
          "Предыдущая сессия завершится, а новая начнётся в том же рабочем дне.",

        primaryLabel:
          "Начать новую сессию",

        requiresDate: false,

        includesWorkingDay: false

      };

    case ACTIONS.REPLACE_DAY:

      return {

        heading:
          "Начнём новый день?",

        icon: "calendar",

        description:
          "Предыдущий рабочий день и его активная сессия завершатся. Начнётся новый рабочий цикл.",

        primaryLabel:
          "Начать новый день",

        requiresDate: true,

        includesWorkingDay: true

      };

    case ACTIONS.CHANGE_CONNECTION:

      return {

        heading:
          "Сменить режим подключения?",

        icon: "lock",

        description:
          "Рабочий день и сессия сохранятся. Для продолжения работы потребуется вернуться в рабочее пространство.",

        primaryLabel:
          "Сменить режим",

        requiresDate: false,

        includesWorkingDay: false

      };

    default:

      throw fail(
        "Неизвестный тип подтверждения.",
        "INVALID_CONFIRMATION_ACTION"
      );

  }

}

// ==================================================
// Review integration contracts
// ==================================================

function getReviewType(action) {

  switch (action) {

    case ACTIONS.END_SESSION:

    case ACTIONS.REPLACE_SESSION:

      return "session-exit";

    case ACTIONS.END_DAY:

    case ACTIONS.REPLACE_DAY:

      return "working-day-exit";

    default:

      return null;

  }

}

function getEntryReviewType(action) {

  switch (action) {

    case ACTIONS.RESUME:

      return "session-resume";

    case ACTIONS.START_SESSION:

    case ACTIONS.REPLACE_SESSION:

      return "session-entry";

    case ACTIONS.START_DAY:

    case ACTIONS.REPLACE_DAY:

      return "working-day-entry";

    default:

      return null;

  }

}

// ==================================================
// Error presentation
// ==================================================

function getErrorMessage(error) {

  const messages = {

    LIFECYCLE_BUSY:
      "Другая системная операция ещё выполняется.",

    STALE_SESSION:
      "Сессия изменилась. Проверь текущее состояние.",

    STALE_WORKING_DAY:
      "Рабочий день изменился. Проверь текущее состояние.",

    SESSION_REVISION_CONFLICT:
      "Сессия была изменена в другой вкладке.",

    WORKING_DAY_REVISION_CONFLICT:
      "Рабочий день был изменён в другой вкладке.",

    REQUIRED_PARTICIPANT_FAILED:
      "Не удалось подтвердить локальное сохранение данных.",

    REQUIRED_PARTICIPANT_UNAVAILABLE:
      "Модуль обязательного сохранения недоступен.",

    LIFECYCLE_LOCK_UNAVAILABLE:
      "Безопасный системный переход сейчас недоступен.",

    INVALID_WORKING_DATE:
      "Указана некорректная рабочая дата.",

    WORKING_DATE_REQUIRED:
      "Укажи дату нового рабочего дня.",

    CONNECTIVITY_STATE_UNAVAILABLE:
      "Не удалось подтвердить режим подключения."

  };

  return messages[error?.code] ||

    error?.message ||

    "Не удалось выполнить действие.";

}

// ==================================================
// Main interface factory
// ==================================================

export function createSessionScreen({

  onWorkspaceAccessChange = null,

  onBeforeReview = null,

  onAfterEntry = null,

  onError = null,

  onResolveFontFamily = null,

  onResolveBackgroundImage = null,

  onRequestDiagnostics = null

} = {}) {

  // --------------------------------------------------
  // Instance state
  // --------------------------------------------------

  let destroyed = false;

  let mounted = false;

  let busy = false;

  let renderQueued = false;

  let clockTimer = null;

  let lastScreenType = null;

  let lastAccess = null;

  let lastEntrySignature = null;

  let screenError = null;

  let confirmation = null;

  let confirmationGeneration = 0;

  let reviewController = null;

  let pendingReview = false;

  let activeEntryOperation = null;

  let connectionSelection = null;

  let selectedWorkingDate =
    getSessionCalendarDate();

  let workingDateEdited = false;

  let currentBreakPhrase = null;

  let breakEpisodeActive = false;

  let illustrationGeneration = 0;

  let illustrationController = null;

  let backgroundGeneration = 0;

  let backgroundController = null;

  let backgroundRelease = null;

  let appliedAppearanceVariables = [];

  let screenSettings = {};
  
  let polaroidPresentation = null;

  const polaroidVariableNames =
    new Set();
  
  let previousFocus = null;

  let confirmationReturnFocus = null;

  let lastFailureCode = null;

  const cleanup = [];

  const clockElements = new Set();

  const dateElements = new Set();

  const weekdayElements = new Set();

  const durationElements = new Map();

  const currentTimeElements = new Set();

  let greetingElement = null;

  // --------------------------------------------------
  // Root
  // --------------------------------------------------

  const root = createElement(
    "section",
    "dual-session-root"
  );

  root.hidden = true;

  root.dataset.sessionScreen =
    "starting";

  root.setAttribute(
    "aria-label",
    "Системный экран DUAL"
  );

  const decorativeLayer =
    createElement(
      "div",
      "dual-session-background"
    );

  decorativeLayer.setAttribute(
    "aria-hidden",
    "true"
  );

  const screenHost =
    createElement(
      "div",
      "dual-session-screen-host"
    );

  const modalHost =
    createElement(
      "div",
      "dual-session-modal-host"
    );

  modalHost.hidden = true;

  root.append(

    decorativeLayer,

    screenHost,

    modalHost

  );

  // --------------------------------------------------
  // Notifications
  // --------------------------------------------------

  function reportError(error) {

    screenError =
      getErrorMessage(error);

    lastFailureCode =
      error?.code ||
      "SESSION_SCREEN_ERROR";

    if (typeof onError === "function") {

      try {

        onError(error);

      } catch (callbackError) {

        console.error(
          callbackError
        );

      }

    }

  }

  function notifyAccess(accessible) {

    if (lastAccess === accessible) {

      return;

    }

    lastAccess = accessible;

    if (

      typeof onWorkspaceAccessChange ===
        "function"

    ) {

      try {

        onWorkspaceAccessChange(
          accessible,
          lifecycle.getState()
        );

      } catch (error) {

        reportError(error);

      }

    }

  }

  function subscribe(eventName, handler) {

    if (typeof eventName !== "string") {

      return;

    }

    const dispose =
      on(eventName, handler);

    if (typeof dispose === "function") {

      cleanup.push(dispose);

    }

  }

  // --------------------------------------------------
  // Render scheduling
  // --------------------------------------------------

  function scheduleRender() {

    if (

      destroyed ||

      !mounted ||

      renderQueued

    ) {

      return;

    }

    renderQueued = true;

    queueMicrotask(() => {

      renderQueued = false;

      if (!destroyed && mounted) {

        render();

      }

    });

  }

  // --------------------------------------------------
  // Branding
  // --------------------------------------------------

  function createBrand() {

    const brand =
      createElement(
        "div",
        "dual-session-brand",
        "DUAL"
      );

    const dot =
      createElement(
        "span",
        "dual-session-brand-dot",
        "."
      );

    brand.append(dot);

    brand.hidden =
      screenSettings.showBranding === false;

    return brand;

  }

  // --------------------------------------------------
  // Clock and date elements
  // --------------------------------------------------

  function createClock() {

    const clock =
      createElement(
        "div",
        "dual-session-clock"
      );

    clockElements.add(clock);

    return clock;

  }

  function createDate() {

    const date =
      createElement(
        "div",
        "dual-session-date"
      );

    dateElements.add(date);

    return date;

  }

  function createWeekday() {

    const weekday =
      createElement(
        "div",
        "dual-session-weekday"
      );

    weekday.hidden =
      screenSettings.showWeekday === false;

    weekdayElements.add(weekday);

    return weekday;

  }

  function createDuration(record) {

    const element =
      createElement(
        "div",
        "dual-session-duration"
      );

    durationElements.set(
      element,
      record
    );

    return element;

  }

  function createCurrentTime() {

    const element =
      createElement(
        "span",
        "dual-session-current-time"
      );

    currentTimeElements.add(element);

    return element;

  }

  function clearScreenBindings() {

    clockElements.clear();

    dateElements.clear();

    weekdayElements.clear();

    greetingElement = null;

  }

  function removeDetachedBindings() {

    for (const element of durationElements.keys()) {

      if (!root.contains(element)) {

        durationElements.delete(element);

      }

    }

    for (const element of currentTimeElements) {

      if (!root.contains(element)) {

        currentTimeElements.delete(element);

      }

    }

  }

  function updateClock() {

    if (destroyed || !mounted) {

      return;

    }

    const current = new Date();

    const time =
      formatClock(
        current,
        screenSettings
      );

    const date =
      formatActualDate(current);

    const weekday =
      formatWeekday(current);

    for (const element of clockElements) {

      element.textContent = time;

    }

    for (const element of dateElements) {

      element.textContent = date;

    }

    for (const element of weekdayElements) {

      element.textContent = weekday;

    }
    updatePolaroidYear(current);
    removeDetachedBindings();

    for (const [element, record] of durationElements) {

      const duration =
        getElapsedDuration(

          record.startedAt,

          Date.now(),

          record.clockOrderUncertain === true

        );

      element.textContent =
        duration.label;

      element.dataset.valid =
        String(duration.valid);

    }

    for (const element of currentTimeElements) {

      element.textContent =
        formatTime(current);

    }

    if (greetingElement) {

      greetingElement.textContent =
        getSessionGreeting(current);

    }

    if (

      !workingDateEdited &&

      !confirmation

    ) {

      const actual =
        getSessionCalendarDate(current);

      if (selectedWorkingDate !== actual) {

        selectedWorkingDate = actual;

        const input =
          screenHost.querySelector(
            "[data-session-working-date]"
          );

        if (input) {

          input.value = actual;

        }

      }

    }

  }

  // --------------------------------------------------
  // Appearance variables
  // --------------------------------------------------

  function clearAppearanceVariables() {

    for (const key of appliedAppearanceVariables) {

      root.style.removeProperty(key);

    }

    appliedAppearanceVariables = [];

  }

  function releaseBackground() {

    backgroundGeneration += 1;

    backgroundController?.abort();

    backgroundController = null;

    if (typeof backgroundRelease === "function") {

      try {

        backgroundRelease();

      } catch (error) {

        console.error(error);

      }

    }

    backgroundRelease = null;

    decorativeLayer.style.backgroundImage =
      "none";

  }

  function resolveFont(role, id) {

    if (

      !id ||

      typeof onResolveFontFamily !== "function"

    ) {

      return;

    }

    const family =
      onResolveFontFamily(id);

    if (

      typeof family !== "string" ||

      !family.trim()

    ) {

      return;

    }

    const property =
      `--dual-session-font-${role}`;

    root.style.setProperty(
      property,
      family
    );

    appliedAppearanceVariables.push(
      property
    );

  }

  async function applyImageBackground(
    background
  ) {

    releaseBackground();

    const generation =
      backgroundGeneration;

    const controller =
      new AbortController();

    backgroundController = controller;

    let resolved = null;

    try {

      const reference =
        background.image?.source;

      if (!reference) {

        return;

      }

      const normalized =
        illustrationResolver
          .normalizeIllustrationReference(
            reference
          );

      if (normalized.type === "asset") {

        const url =
          illustrationResolver.resolveAssetURL(
            reference
          );

        await illustrationResolver.verifyImageLoad(

          url,

          {
            signal: controller.signal
          }

        );

        resolved = {

          url,

          release: null

        };

      } else if (

        typeof onResolveBackgroundImage ===
          "function"

      ) {

        resolved =
          await onResolveBackgroundImage({

            reference,

            scope: "system",

            signal: controller.signal

          });

      }

      if (

        destroyed ||

        controller.signal.aborted ||

        generation !== backgroundGeneration

      ) {

        resolved?.release?.();

        return;

      }

      if (!resolved?.url) {

        return;

      }

      // Private media adapter is responsible
      // for verifying and issuing a local URL.

      const url =
        new URL(
          resolved.url,
          document.baseURI
        );

      const allowed =
        url.protocol === "blob:" ||
        url.origin === location.origin;

      if (!allowed) {

        resolved.release?.();

        return;

      }

      decorativeLayer.style.backgroundImage =
        `url("${url.href.replace(/"/g, "%22")}")`;

      decorativeLayer.style.backgroundSize =
        background.image.fit || "cover";

      decorativeLayer.style.backgroundPosition =
        background.image.position || "center";

      backgroundRelease =
        resolved.release || null;

    } catch (error) {

      resolved?.release?.();

      if (!controller.signal.aborted) {

        console.warn(
          "[DUAL Session Screen] Background unavailable.",
          error
        );

      }

    }

  }

  function applyAppearance() {

    if (

      !sessionAppearance.getState().initialized

    ) {

      return;

    }

    try {

      const presentation =
        sessionAppearance.getSystemPresentation();

      clearAppearanceVariables();

      screenSettings =
        presentation.screen || {};
      polaroidPresentation =
        presentation.polaroid || null;
      for (const [key, value] of Object.entries(
        presentation.variables || {}
      )) {

        root.style.setProperty(
          key,
          value
        );

        appliedAppearanceVariables.push(key);

      }

      root.dataset.appearance =
        presentation.appearanceId || "neutral";

      root.dataset.clockPosition =
        screenSettings.clockPosition || "left";

      root.dataset.clockSize =
        screenSettings.clockSize || "large";

      root.dataset.dateLayout =
        screenSettings.dateLayout || "two-lines";

      root.dataset.preview =
        String(
          presentation.preview === true
        );

      resolveFont(
        "display",
        screenSettings.displayFontId
      );

      resolveFont(
        "heading",
        screenSettings.headingFontId
      );

      resolveFont(
        "body",
        screenSettings.bodyFontId
      );

      releaseBackground();

      if (

        presentation.background.type ===
          "pattern"

      ) {

        Object.assign(

          decorativeLayer.style,

          presentation.patternStyle

        );

      } else if (

        presentation.background.type ===
          "image"

      ) {

        void applyImageBackground(
          presentation.background
        );

      }

    } catch (error) {

      reportError(error);

    }

  }
  // ==================================================
  // System collectible polaroid
  // ==================================================

  /*
   * Horizontal illustration with an optional
   * collectible polaroid frame.
   *
   * Footer:
   *
   * YEAR. | CUSTOM TEXT         SYMBOL
   *
   * The original image element remains intact.
   * Illustration loading, verification and
   * object URL management remain independent.
   */

  function applyPolaroidFrame(container) {

    if (!container) {

      return;

    }

    const presentation =
      polaroidPresentation;

    // Remove only the previous decorative footer.
    // Never recreate or replace the image element.

    container.querySelector(

      ".dual-session-polaroid-footer"

    )?.remove();

    // Remove previously applied frame variables.

    for (const key of

      polaroidVariableNames

    ) {

      container.style.removeProperty(key);

    }

    polaroidVariableNames.clear();

    const enabled =

      presentation?.enabled === true;

    container.classList.toggle(

      "is-polaroid",

      enabled

    );

    container.dataset.polaroid =
      String(enabled);

    if (!enabled) {

      delete container.dataset.polaroidFooter;

      delete container.dataset.polaroidText;

      delete container.dataset.polaroidIcon;

      return;

    }


    // --------------------------------------------------
    // Apply resolved appearance colors and geometry
    // --------------------------------------------------

    for (const [key, value] of

      Object.entries(
        presentation.variables || {}
      )

    ) {

      if (

        key.startsWith("--dual-polaroid-") &&

        typeof value === "string"

      ) {

        container.style.setProperty(

          key,

          value

        );

        polaroidVariableNames.add(key);

      }

    }

    container.dataset.polaroidFooter =

      String(

        presentation.showFooter === true

      );

    container.dataset.polaroidText =

      String(

        presentation.showText === true

      );

    container.dataset.polaroidIcon =

      String(

        presentation.showIcon === true

      );

    if (!presentation.showFooter) {

      return;

    }


    // --------------------------------------------------
    // Footer
    // --------------------------------------------------

    const footer =
      createElement(

        "figcaption",

        "dual-session-polaroid-footer"

      );

    footer.dataset.polaroidFooter = "";

    footer.dataset.hasText =

      String(

        presentation.showText === true

      );

    footer.dataset.hasIcon =

      String(

        presentation.showIcon === true

      );


    // --------------------------------------------------
    // Dynamic year
    // --------------------------------------------------

    const yearValue =
      getCalendarParts().year;

    const year =
      createElement(

        "span",

        "dual-session-polaroid-year",

        `${yearValue}.`

      );

    year.dataset.polaroidYear = "";

    year.setAttribute(

      "aria-label",

      String(yearValue)

    );

    footer.append(year);


    // --------------------------------------------------
    // Vertical divider
    // --------------------------------------------------

    if (presentation.showDivider) {

      const divider =
        createElement(

          "span",

          "dual-session-polaroid-divider"

        );

      divider.setAttribute(

        "aria-hidden",

        "true"

      );

      footer.append(divider);

    }


    // --------------------------------------------------
    // Customizable caption
    // --------------------------------------------------

    const caption =
      createElement(

        "span",

        "dual-session-polaroid-text"

      );

    caption.hidden =

      !presentation.showText;

    if (presentation.showText) {

      caption.textContent =
        presentation.text;

      caption.title =
        presentation.text;

    }

    footer.append(caption);


    // --------------------------------------------------
    // Thematic icon
    // --------------------------------------------------

    if (presentation.showIcon) {

      const symbol =
        createAppearanceIcon(

          presentation.iconId,

          {

            size:
              presentation.geometry.iconSize,

            strokeWidth: 1.25,

            color: "currentColor",

            decorative: true

          }

        );

      if (symbol) {

        const iconWrapper =
          createElement(

            "span",

            "dual-session-polaroid-icon"

          );

        iconWrapper.setAttribute(

          "aria-hidden",

          "true"

        );

        iconWrapper.append(symbol);

        footer.append(iconWrapper);

      }

    }

    container.append(footer);

  }


  // ----------------------------------------------------
  // Live calendar year
  // ----------------------------------------------------

  function updatePolaroidYear(
    value = new Date()
  ) {

    const year =
      screenHost.querySelector(

        "[data-polaroid-year]"

      );

    if (!year) {

      return;

    }

    const calendarYear =
      getCalendarParts(value).year;

    const label =
      `${calendarYear}.`;

    if (year.textContent !== label) {

      year.textContent = label;

      year.setAttribute(

        "aria-label",

        String(calendarYear)

      );

    }

  }

  // --------------------------------------------------
  // Illustration
  // --------------------------------------------------

  function cancelIllustration() {

    illustrationGeneration += 1;

    illustrationController?.abort();

    illustrationController = null;

  }

  async function updateIllustration() {

    cancelIllustration();

    const container =
      screenHost.querySelector(
        "[data-session-illustration]"
      );

    const image =
      container?.querySelector("img");

    if (!container || !image) {

      return;

    }

    // Never set a src attribute on a mobile
    // system illustration element.

    if (

      isMobile() ||

      screenSettings.showIllustration === false

    ) {

      image.removeAttribute("src");

      image.hidden = true;

      container.hidden = true;

      illustrationResolver.releaseScope(
        "system"
      );

      return;

    }

    if (

      !illustrationResolver.getState().initialized

    ) {

      container.hidden = true;

      return;

    }

    const generation =
      illustrationGeneration;

    const controller =
      new AbortController();

    illustrationController = controller;

    try {

      const result =
        await illustrationResolver
          .resolveSystemIllustration({

            mobile: isMobile(),

            signal:
              controller.signal

          });

      if (

        destroyed ||

        controller.signal.aborted ||

        generation !== illustrationGeneration ||

        !root.contains(container)

      ) {

        return;

      }

      if (result.preserveExistingDisplay) {

        const previous =
          illustrationResolver
            .getCurrentIllustration("system");

        if (previous?.verified) {

          illustrationResolver
            .applyIllustrationToImage(

              image,

              previous,

              {
                alt: "Иллюстрация рабочего пространства"
              }

            );

          container.hidden =
            image.hidden;

        } else {

          container.hidden = true;

        }

        return;

      }

      illustrationResolver
        .applyIllustrationToImage(

          image,

          result,

          {
            alt: "Иллюстрация рабочего пространства"
          }

        );

      container.hidden =
        !result.visible ||

        !result.verified ||

        !result.url;

    } catch (error) {

      if (

        controller.signal.aborted ||

        error.code === "REQUEST_CANCELLED"

      ) {

        return;

      }

      if (root.contains(container)) {

        container.hidden = true;

      }

      console.warn(
        "[DUAL Session Screen] Illustration unavailable.",
        error
      );

    }

  }

  // --------------------------------------------------
  // Connectivity selector
  // --------------------------------------------------

  function getSelectedMode() {

    return connectionSelection ||

      lifecycle.getState().connection?.mode ||

      CONNECTION_MODES.AUTO;

  }

  function createConnectionSelector() {

    const wrapper =
      createElement(
        "div",
        "dual-session-connection"
      );

    const label =
      createElement(
        "div",
        "dual-session-field-label",
        "Подключение"
      );

    const selector =
      createElement(
        "div",
        "dual-session-connection-selector"
      );

    selector.setAttribute(
      "role",
      "radiogroup"
    );

    selector.setAttribute(
      "aria-label",
      "Режим подключения"
    );

    for (const mode of [

      CONNECTION_MODES.AUTO,

      CONNECTION_MODES.OFFLINE

    ]) {

      const button =
        createButton(

          mode === CONNECTION_MODES.AUTO
            ? "AUTO"
            : "OFFLINE",

          "dual-session-connection-option",

          () => {

            if (busy) return;

            connectionSelection = mode;

            updateConnectionSelection();

          }

        );

      button.dataset.mode = mode;

      button.setAttribute(
        "role",
        "radio"
      );

      selector.append(button);

    }

    const hint =
      createElement(
        "div",
        "dual-session-connection-hint"
      );

    hint.dataset.connectionHint = "";

    wrapper.append(

      label,

      selector,

      hint

    );

    return wrapper;

  }

  function updateConnectionSelection() {

    const mode =
      getSelectedMode();

    for (const button of screenHost.querySelectorAll(
      "[data-mode]"
    )) {

      const selected =
        button.dataset.mode === mode;

      button.dataset.selected =
        String(selected);

      button.setAttribute(
        "aria-checked",
        String(selected)
      );

      button.disabled = busy;

    }

    const hint =
      screenHost.querySelector(
        "[data-connection-hint]"
      );

    if (!hint) return;

    const state =
      lifecycle.getState().connection;

    if (mode === CONNECTION_MODES.OFFLINE) {

      hint.textContent =
        "Только локальная работа.";

      return;

    }

    if (state?.availability === "offline") {

      hint.textContent =
        "Сети нет. Локальная работа доступна.";

    } else {

      hint.textContent =
        "Подключение при доступной сети.";

    }

  }

  // --------------------------------------------------
  // Working date field
  // --------------------------------------------------

  function createWorkingDateInput(
    value,
    onChange
  ) {

    const input =
      createElement(
        "input",
        "dual-session-date-input"
      );

    input.type = "date";

    input.required = true;

    input.value = value;

    input.dataset.sessionWorkingDate = "";

    input.setAttribute(
      "aria-label",
      "Рабочая дата"
    );

    input.addEventListener(
      "change",
      () => {

        if (input.value) {

          onChange(input.value);

        }

      }
    );

    return input;

  }

  function validateWorkingDate(value) {

    if (

      typeof value !== "string" ||

      !/^\d{4}-\d{2}-\d{2}$/.test(value)

    ) {

      throw fail(
        "Укажи рабочую дату.",
        "WORKING_DATE_REQUIRED"
      );

    }

    const date = new Date(
      `${value}T00:00:00.000Z`
    );

    if (

      !Number.isFinite(date.getTime()) ||

      date.toISOString().slice(0, 10) !== value

    ) {

      throw fail(
        "Рабочая дата не существует.",
        "INVALID_WORKING_DATE"
      );

    }

    return value;

  }

  // --------------------------------------------------
  // Entry context
  // --------------------------------------------------

  function createEntryContext(state, model) {

    const context =
      createElement(
        "div",
        "dual-session-working-context"
      );

    context.append(

      createElement(

        "div",

        "dual-session-field-label",

        "Рабочий день"

      )

    );

    if (model.dateEditable) {

      context.append(

        createWorkingDateInput(

          selectedWorkingDate,

          value => {

            selectedWorkingDate = value;

            workingDateEdited = true;

          }

        )

      );

    } else {

      context.append(

        createElement(

          "div",

          "dual-session-working-date",

          formatWorkingDate(
            state.workingDay?.workingDate
          )

        )

      );

    }

    const status =
      createElement(
        "div",
        "dual-session-context-status"
      );

    const indicator =
      createElement(
        "span",
        "dual-session-context-indicator"
      );

    indicator.setAttribute(
      "aria-hidden",
      "true"
    );

    const text =
      createElement(
        "div",
        "dual-session-context-text"
      );

    if (state.session) {

      status.dataset.status = "session";

      text.append(

        createElement(

          "div",

          "dual-session-context-title",

          `Сессия открыта с ${formatTime(
            state.session.startedAt
          )}`

        ),

        createElement(

          "div",

          "dual-session-context-description",

          "Можно продолжить работу"

        )

      );

    } else if (state.workingDay) {

      status.dataset.status = "working-day";

      text.append(

        createElement(

          "div",

          "dual-session-context-title",

          `Рабочий день открыт с ${formatTime(
            state.workingDay.startedAt
          )}`

        ),

        createElement(

          "div",

          "dual-session-context-description",

          "Активной сессии нет"

        )

      );

    } else {

      status.dataset.status = "empty";

      text.append(

        createElement(

          "div",

          "dual-session-context-title",

          "Рабочий день ещё не начат"

        ),

        createElement(

          "div",

          "dual-session-context-description",

          "Будет создана первая сессия"

        )

      );

    }

    status.append(

      indicator,

      text

    );

    context.append(status);

    return context;

  }

  // --------------------------------------------------
  // Inline error
  // --------------------------------------------------

  function createInlineError() {

    const error =
      createElement(
        "div",
        "dual-session-inline-error"
      );

    error.setAttribute(
      "role",
      "alert"
    );

    error.hidden = !screenError;

    if (screenError) {

      error.append(

        createIcon("warning"),

        createElement(
          "span",
          "",
          screenError
        )

      );

    }

    return error;

  }

  // --------------------------------------------------
  // Entry screen
  // --------------------------------------------------

  function renderEntry(state) {

    clearScreenBindings();

    cancelIllustration();

    const model =
      getEntryModel(state);

    const layout =
      createElement(
        "div",
        "dual-session-entry"
      );

    const left =
      createElement(
        "div",
        "dual-session-entry-information"
      );

    left.append(
      createBrand()
    );

    const timeBlock =
      createElement(
        "div",
        "dual-session-time-block"
      );

    timeBlock.append(

      createClock(),

      createElement(
        "div",
        "dual-session-time-divider"
      ),

      createDate(),

      createWeekday()

    );

    left.append(timeBlock);

    const illustration =
      createElement(
        "figure",
        "dual-session-illustration"
      );

    illustration.dataset.sessionIllustration = "";

    illustration.hidden = true;

    const image =
      createElement(
        "img",
        "dual-session-illustration-image"
      );

    // Intentionally no src here.

    image.alt = "";

    image.decoding = "async";

    image.hidden = true;

    illustration.append(image);

    applyPolaroidFrame(illustration);

    left.append(illustration);

    const right =
      createElement(
        "div",
        "dual-session-entry-panel"
      );

    right.append(

      createElement(

        "div",

        "dual-session-eyebrow",

        "Рабочее пространство"

      )

    );

    const heading =
      createElement(
        "h1",
        "dual-session-heading",
        model.heading
      );

    heading.tabIndex = -1;

    if (model.type === "start-working-day") {

      greetingElement = heading;

    }

    right.append(

      heading,

      createElement(
        "div",
        "dual-session-panel-divider"
      ),

      createEntryContext(
        state,
        model
      ),

      createConnectionSelector(),

      createInlineError()

    );

    const actions =
      createElement(
        "div",
        "dual-session-entry-actions"
      );

    const primary =
      createButton(

        model.primary.label,

        "dual-session-primary-button",

        () => {

          void requestAction(
            model.primary.action
          );

        }

      );

    primary.disabled = busy;

    actions.append(primary);

    for (const item of model.alternatives) {

      const button =
        createButton(

          item.label,

          "dual-session-text-button",

          () => {

            void requestAction(
              item.action
            );

          }

        );

      button.disabled = busy;

      actions.append(button);

    }

    right.append(actions);

    layout.append(

      left,

      right

    );

    screenHost.replaceChildren(layout);

    updateConnectionSelection();

    updateClock();

    void updateIllustration();

  }

  // --------------------------------------------------
  // Break screen
  // --------------------------------------------------

  function renderLock(state) {

    clearScreenBindings();

    cancelIllustration();

    illustrationResolver.releaseScope(
      "system"
    );

    if (!breakEpisodeActive) {

      breakEpisodeActive = true;

      currentBreakPhrase =
        chooseBreakPhrase();

    }

    const layout =
      createElement(
        "div",
        "dual-session-lock"
      );

    const top =
      createElement(
        "div",
        "dual-session-lock-top"
      );

    const lockIcon =
      createElement(
        "div",
        "dual-session-lock-indicator"
      );

    lockIcon.append(
      createIcon("lock")
    );

    top.append(

      createBrand(),

      lockIcon

    );

    const content =
      createElement(
        "div",
        "dual-session-lock-content"
      );

    const timeBlock =
      createElement(
        "div",
        "dual-session-lock-time"
      );

    timeBlock.append(

      createClock(),

      createDate(),

      createWeekday()

    );

    const panel =
      createElement(
        "div",
        "dual-session-lock-panel"
      );

    const coffee =
      createElement(
        "div",
        "dual-session-lock-coffee"
      );

    coffee.append(
      createIcon("coffee")
    );

    panel.append(

      coffee,

      createElement(

        "h1",

        "dual-session-heading",

        "На обеде!"

      )

    );

    if (currentBreakPhrase) {

      panel.append(

        createElement(

          "p",

          "dual-session-break-phrase",

          currentBreakPhrase.text

        )

      );

    }

    const resume =
      createButton(

        "Вернуться к работе",

        "dual-session-primary-button",

        () => {

          void requestAction(
            ACTIONS.RESUME,
            {
              useCurrentConnection: true
            }
          );

        }

      );

    resume.disabled = busy;

    panel.append(

      createInlineError(),

      resume,

      createElement(

        "div",

        "dual-session-lock-caption",

        state.session
          ? "Сессия сохранена"
          : "Рабочее пространство закрыто"

      )

    );

    content.append(

      timeBlock,

      panel

    );

    layout.append(

      top,

      content

    );

    screenHost.replaceChildren(layout);

    updateClock();

  }

  // --------------------------------------------------
  // Loading and transition screen
  // --------------------------------------------------

  function renderTransition(state) {

    clearScreenBindings();

    cancelIllustration();

    illustrationResolver.releaseScope(
      "system"
    );

    const layout =
      createElement(
        "div",
        "dual-session-transition"
      );

    const brand =
      createBrand();

    brand.classList.add(
      "dual-session-transition-brand"
    );

    const progress =
      createElement(
        "div",
        "dual-session-progress-track"
      );

    progress.setAttribute(
      "role",
      "progressbar"
    );

    progress.setAttribute(
      "aria-label",
      "Выполняется системная операция"
    );

    // Indeterminate progress.
    // No fabricated percentage.

    const indicator =
      createElement(
        "div",
        "dual-session-progress-indicator"
      );

    progress.append(indicator);

    const caption =
      state.state === SCREEN_STATES.RECOVERING

        ? "Восстановление рабочего цикла…"

        : state.state === SCREEN_STATES.STARTING

          ? "Подготовка рабочего пространства…"

          : "Сохранение системного перехода…";

    layout.append(

      brand,

      progress,

      createElement(

        "div",

        "dual-session-transition-caption",

        caption

      )

    );

    layout.setAttribute(
      "aria-busy",
      "true"
    );

    screenHost.replaceChildren(layout);

  }

  // --------------------------------------------------
  // Recovery and error screen
  // --------------------------------------------------

  function renderError(state) {

    clearScreenBindings();

    cancelIllustration();

    illustrationResolver.releaseScope(
      "system"
    );

    const layout =
      createElement(
        "div",
        "dual-session-error"
      );

    const panel =
      createElement(
        "div",
        "dual-session-error-panel"
      );

    const icon =
      createElement(
        "div",
        "dual-session-error-icon"
      );

    icon.append(
      createIcon("warning")
    );

    panel.append(

      createBrand(),

      icon,

      createElement(

        "h1",

        "dual-session-heading",

        "Не удалось продолжить"

      ),

      createElement(

        "p",

        "dual-session-error-description",

        screenError ||

        "Системный переход не подтверждён. Необходимо проверить сохранённое состояние."

      )

    );

    const code =
      lastFailureCode ||
      state.lastError?.code;

    if (code) {

      panel.append(

        createElement(

          "code",

          "dual-session-error-code",

          code

        )

      );

    }

    const recoverButton =
      createButton(

        "Повторить восстановление",

        "dual-session-primary-button",

        () => {

          void recover();

        }

      );

    recoverButton.disabled = busy;

    panel.append(recoverButton);

    if (

      state.activeTransition?.status ===
        "prepared"

    ) {

      const cancelButton =
        createButton(

          "Отменить незавершённый переход",

          "dual-session-text-button",

          () => {

            void cancelRecovery();

          }

        );

      cancelButton.disabled = busy;

      panel.append(cancelButton);

    }

    if (

      typeof onRequestDiagnostics ===
        "function"

    ) {

      panel.append(

        createButton(

          "Диагностика",

          "dual-session-text-button",

          () => {

            onRequestDiagnostics({

              lifecycle:
                lifecycle.getDiagnostics(),

              appearance:
                sessionAppearance.getDiagnostics(),

              illustrations:
                illustrationResolver.getDiagnostics()

            });

          }

        )

      );

    }

    layout.append(panel);

    screenHost.replaceChildren(layout);

  }

  // --------------------------------------------------
  // Session summary
  // --------------------------------------------------

  function createSessionSummary(session) {

    const summary =
      createElement(
        "div",
        "dual-session-summary"
      );

    if (!session) {

      summary.append(

        createElement(

          "p",

          "dual-session-summary-caption",

          "Активной сессии нет"

        )

      );

      return summary;

    }

    summary.append(

      createElement(

        "div",

        "dual-session-field-label",

        "Продолжительность сессии"

      ),

      createDuration(session)

    );

    const range =
      createElement(
        "div",
        "dual-session-summary-time"
      );

    range.append(

      createElement(

        "span",

        "",

        formatTime(session.startedAt)

      ),

      createElement("span", "", "—"),

      createCurrentTime()

    );

    summary.append(

      range,

      createElement(

        "div",

        "dual-session-summary-caption",

        "Время открытой сессии, не фактической активности"

      )

    );

    return summary;

  }

  // --------------------------------------------------
  // Working day summary
  // --------------------------------------------------

  function createWorkingDaySummary(state) {

    const wrapper =
      createElement(
        "div",
        "dual-session-day-summary"
      );

    const day =
      state.workingDay;

    if (!day) {

      return wrapper;

    }

    const date =
      createElement(

        "div",

        "dual-session-day-summary-date",

        formatWorkingDate(
          day.workingDate
        )

      );

    const duration =
      createDuration(day);

    const timeRange =
      createElement(
        "div",
        "dual-session-summary-time"
      );

    timeRange.append(

      createElement(

        "span",

        "",

        formatTime(day.startedAt)

      ),

      createElement("span", "", "—"),

      createCurrentTime()

    );

    const count =
      createElement(

        "div",

        "dual-session-day-session-count",

        "Подсчёт сессий…"

      );

    count.dataset.sessionCount = "";

    wrapper.append(

      date,

      duration,

      timeRange,

      count

    );

    if (state.session) {

      wrapper.append(

        createElement(

          "div",

          "dual-session-summary-divider"

        ),

        createSessionSummary(
          state.session
        )

      );

    }

    return wrapper;

  }

  async function updateDaySessionCount(
    target,
    context
  ) {

    try {

      const state =
        await sessionLifecycle.getState();

      if (

        destroyed ||

        confirmation !== context ||

        !root.contains(target)

      ) {

        return;

      }

      const dayId =
        context.snapshot.workingDay?.id;

      const ids = new Set(

        state.sessionHistory

          .filter(
            item =>
              item.workingDayId === dayId
          )

          .map(item => item.id)

      );

      if (

        state.session?.workingDayId ===
          dayId

      ) {

        ids.add(state.session.id);

      }

      target.textContent =
        `Сессий за рабочий день: ${ids.size}`;

    } catch (error) {

      if (root.contains(target)) {

        target.textContent =
          "Не удалось получить число сессий";

      }

    }

  }

  // --------------------------------------------------
  // Confirmation dialog
  // --------------------------------------------------

  function setModalOpen(open) {

    modalHost.hidden = !open;

    root.dataset.modalOpen =
      String(open);

    screenHost.inert = open;

    if (!open) {

      modalHost.replaceChildren();

    }

  }

  function renderConfirmation() {

    if (!confirmation) {

      setModalOpen(false);

      return;

    }

    const context =
      confirmation;

    const definition =
      getConfirmationDefinition(
        context.action
      );

    const overlay =
      createElement(
        "div",
        "dual-session-modal-overlay"
      );

    const panel =
      createElement(
        "section",
        "dual-session-confirmation"
      );

    panel.setAttribute(
      "role",
      "dialog"
    );

    panel.setAttribute(
      "aria-modal",
      "true"
    );

    const titleId =
      createId("session-confirmation-title");

    panel.setAttribute(
      "aria-labelledby",
      titleId
    );

    const symbol =
      createElement(
        "div",
        "dual-session-confirmation-icon"
      );

    symbol.append(

      createIcon(
        definition.icon
      )

    );

    const heading =
      createElement(

        "h2",

        "dual-session-confirmation-heading",

        definition.heading

      );

    heading.id = titleId;

    heading.tabIndex = -1;

    panel.append(

      symbol,

      heading

    );

    if (

      context.action !==
        ACTIONS.CHANGE_CONNECTION

    ) {

      panel.append(

        definition.includesWorkingDay

          ? createWorkingDaySummary(
            context.snapshot
          )

          : createSessionSummary(
            context.snapshot.session
          )

      );

    }

    panel.append(

      createElement(

        "p",

        "dual-session-confirmation-description",

        definition.description

      )

    );

    if (definition.requiresDate) {

      const field =
        createElement(
          "div",
          "dual-session-confirmation-date-field"
        );

      field.append(

        createElement(

          "div",

          "dual-session-field-label",

          "Дата нового рабочего дня"

        ),

        createWorkingDateInput(

          context.workingDate,

          value => {

            context.workingDate = value;

          }

        )

      );

      panel.append(field);

    }

    if (

      context.action ===
        ACTIONS.CHANGE_CONNECTION

    ) {

      panel.append(

        createElement(

          "div",

          "dual-session-confirmation-mode",

          context.connectionMode.toUpperCase()

        )

      );

    }

    const saveStatus =
      createElement(
        "div",
        "dual-session-save-status"
      );

    saveStatus.setAttribute(
      "role",
      "status"
    );

    saveStatus.dataset.status =
      busy
        ? "saving"
        : context.error
          ? "failed"
          : "pending";

    if (context.error) {

      saveStatus.append(

        createIcon("warning"),

        createElement(
          "span",
          "",
          context.error
        )

      );

    } else if (busy) {

      saveStatus.textContent =
        "Проверка локального сохранения…";

    } else {

      // Do not claim that all data is saved
      // before the lifecycle participants
      // have confirmed the operation.

      saveStatus.textContent =
        "Локальное сохранение будет проверено при подтверждении.";

    }

    panel.append(saveStatus);

    const buttons =
      createElement(
        "div",
        "dual-session-confirmation-actions"
      );

    const confirmButton =
      createButton(

        busy
          ? "Сохранение…"
          : context.error
            ? "Повторить"
            : definition.primaryLabel,

        "dual-session-primary-button",

        () => {

          void confirmAction();

        }

      );

    const cancelButton =
      createButton(

        "Отмена",

        "dual-session-secondary-button",

        () => {

          closeConfirmation();

        }

      );

    confirmButton.disabled = busy;

    cancelButton.disabled = busy;

    buttons.append(

      confirmButton,

      cancelButton

    );

    panel.append(buttons);

    overlay.append(panel);

    modalHost.replaceChildren(overlay);

    setModalOpen(true);

    updateClock();

    const count =
      panel.querySelector(
        "[data-session-count]"
      );

    if (count) {

      void updateDaySessionCount(
        count,
        context
      );

    }

    if (!busy) {

      queueMicrotask(() => {

        if (

          confirmation === context &&

          root.contains(heading)

        ) {

          heading.focus();

        }

      });

    }

  }

  // --------------------------------------------------
  // Confirmation lifecycle
  // --------------------------------------------------

  function closeConfirmation({
    force = false,
    cancelled = true
  } = {}) {

    if (busy && !force) {

      return false;

    }

    const previous =
      confirmation;

    confirmationGeneration += 1;

    reviewController?.abort();

    reviewController = null;

    pendingReview = false;

    confirmation = null;

    setModalOpen(false);

    removeDetachedBindings();

    if (previous && cancelled) {

      safeEmit(

        EVENTS.SESSION_EXIT_CANCELLED,

        {

          action: previous.action,

          operationId:
            previous.operationId,

          timestamp: nowISO()

        }

      );

    }

    if (

      confirmationReturnFocus &&

      confirmationReturnFocus.isConnected &&

      !root.hidden

    ) {

      confirmationReturnFocus.focus();

    }

    confirmationReturnFocus = null;

    scheduleRender();

    return true;

  }

  async function openConfirmation(
    action,
    options = {}
  ) {

    if (

      busy ||

      confirmation ||

      pendingReview ||

      destroyed

    ) {

      return false;

    }

    const snapshot =
      lifecycle.getState();

    if (snapshot.recoveryRequired) {

      scheduleRender();

      return false;

    }

    const operationId =
      lifecycle.createOperationId();

    const generation =
      ++confirmationGeneration;

    confirmationReturnFocus =
      document.activeElement;

    const context = {

      action,

      operationId,

      snapshot: {

        workingDay:
          clone(snapshot.workingDay),

        session:
          clone(snapshot.session)

      },

      connectionMode:
        options.connectionMode ||
        getSelectedMode(),

      workingDate:
        getSessionCalendarDate(),

      review: null,

      error: null

    };

    const reviewType =
      getReviewType(action);

    if (

      reviewType &&

      typeof onBeforeReview === "function"

    ) {

      pendingReview = true;

      const controller =
        new AbortController();

      reviewController = controller;

      try {

        const result =
          await onBeforeReview({

            type: reviewType,

            action,

            operationId,

            workingDay:
              clone(context.snapshot.workingDay),

            session:
              clone(context.snapshot.session),

            optional: true,

            signal: controller.signal

          });

        if (

          destroyed ||

          controller.signal.aborted ||

          generation !== confirmationGeneration

        ) {

          return false;

        }

        if (result?.cancelled === true) {

          confirmationReturnFocus?.focus();

          confirmationReturnFocus = null;

          return false;

        }

        context.review = {

          completed:
            result?.completed === true,

          deferred:
            result?.deferred === true,

          skipped:
            !result ||
            result.skipped === true

        };

      } catch (error) {

        if (!controller.signal.aborted) {

          reportError(error);

        }

        confirmationReturnFocus = null;

        scheduleRender();

        return false;

      } finally {

        if (

          generation === confirmationGeneration

        ) {

          pendingReview = false;

          reviewController = null;

        }

      }

    }

    if (

      destroyed ||

      generation !== confirmationGeneration

    ) {

      return false;

    }

    confirmation = context;

    safeEmit(

      EVENTS.SESSION_EXIT_REQUESTED,

      {

        action,

        operationId,

        workingDayId:
          context.snapshot.workingDay?.id ?? null,

        sessionId:
          context.snapshot.session?.id ?? null,

        timestamp: nowISO()

      }

    );

    // An exit dialog may overlay the
    // accessible desktop.

    root.hidden = false;

    renderConfirmation();

    return true;

  }

  // --------------------------------------------------
  // Action dispatch
  // --------------------------------------------------

  async function executeAction(
    action,
    context
  ) {

    const state =
      context.snapshot;

    const workingDay =
      state.workingDay;

    const session =
      state.session;

    const connectionMode =
      context.connectionMode;

    const operationId =
      context.operationId;

    const common = {

      confirmed: true,

      operationId

    };

    switch (action) {

      case ACTIONS.RESUME:

        if (!session) {

          throw fail(
            "Активная сессия отсутствует.",
            "SESSION_REQUIRED"
          );

        }

        return lifecycle.resume({

          ...common,

          sessionId:
            session.id,

          connectionMode

        });

      case ACTIONS.START_SESSION:

        if (!workingDay || session) {

          throw fail(
            "Нельзя начать сессию в текущем состоянии.",
            "INVALID_SESSION_CONTEXT"
          );

        }

        return lifecycle.enter({

          ...common,

          connectionMode,

          startNewWorkingDay: false,

          expectedWorkingDayId:
            workingDay.id

        });

      case ACTIONS.START_DAY:

        return lifecycle.enter({

          ...common,

          connectionMode,

          startNewWorkingDay: true,

          workingDate:
            validateWorkingDate(
              context.workingDate
            ),

          expectedWorkingDayId: null

        });

      case ACTIONS.REPLACE_SESSION:

        if (!session || !workingDay) {

          throw fail(
            "Исходная сессия отсутствует.",
            "SESSION_REQUIRED"
          );

        }

        return lifecycle.replaceSession({

          ...common,

          connectionMode,

          sessionId:
            session.id,

          workingDayId:
            workingDay.id,

          expectedSessionRevision:
            session.revision,

          expectedWorkingDayRevision:
            workingDay.revision

        });

      case ACTIONS.REPLACE_DAY:

        if (!workingDay) {

          throw fail(
            "Исходный рабочий день отсутствует.",
            "WORKING_DAY_REQUIRED"
          );

        }

        return lifecycle.replaceWorkingDay({

          ...common,

          connectionMode,

          workingDayId:
            workingDay.id,

          sessionId:
            session?.id ?? null,

          expectedWorkingDayRevision:
            workingDay.revision,

          expectedSessionRevision:
            session?.revision ?? null,

          workingDate:
            validateWorkingDate(
              context.workingDate
            )

        });

      case ACTIONS.LOCK:

        if (!session) {

          throw fail(
            "Нет активной сессии.",
            "SESSION_REQUIRED"
          );

        }

        return lifecycle.lock({

          ...common,

          sessionId:
            session.id

        });

      case ACTIONS.END_SESSION:

        if (!session) {

          throw fail(
            "Нет активной сессии.",
            "SESSION_REQUIRED"
          );

        }

        return lifecycle.endSession({

          ...common,

          sessionId:
            session.id,

          expectedRevision:
            session.revision

        });

      case ACTIONS.END_DAY:

        if (!workingDay) {

          throw fail(
            "Нет открытого рабочего дня.",
            "WORKING_DAY_REQUIRED"
          );

        }

        return lifecycle.endWorkingDay({

          ...common,

          workingDayId:
            workingDay.id,

          sessionId:
            session?.id ?? null,

          expectedRevision:
            workingDay.revision,

          endActiveSession:
            Boolean(session)

        });

      case ACTIONS.CHANGE_CONNECTION:

        return lifecycle.changeConnectionMode({

          ...common,

          connectionMode

        });

      default:

        throw fail(
          "Неизвестное действие интерфейса.",
          "INVALID_SCREEN_ACTION"
        );

    }

  }

  // --------------------------------------------------
  // After-entry integration
  // --------------------------------------------------

  async function notifyAfterEntry(
    action,
    operationId,
    result
  ) {

    const type =
      getEntryReviewType(action);

    if (

      !type ||

      result?.replayed === true ||

      result?.recovered === true ||

      typeof onAfterEntry !== "function"

    ) {

      return;

    }

    const state =
      lifecycle.getState();

    if (!state.workspaceAccessible) {

      return;

    }

    try {

      await onAfterEntry({

        type,

        action,

        operationId,

        workingDay:
          clone(state.workingDay),

        session:
          clone(state.session),

        optional: true

      });

    } catch (error) {

      // Optional review failures must not
      // invalidate a committed session.

      console.error(
        "[DUAL Session Screen] Optional entry review failed.",
        error
      );

    }

  }

  // --------------------------------------------------
  // Execute confirmed action
  // --------------------------------------------------

  async function runAction(
    action,
    context
  ) {

    if (busy || destroyed) {

      return null;

    }

    busy = true;

    screenError = null;

    lastFailureCode = null;

    activeEntryOperation =
      context.operationId;

    if (confirmation) {

      confirmation.error = null;

      renderConfirmation();

    }

    scheduleRender();

    let result = null;

    try {

      result =
        await executeAction(
          action,
          context
        );

      if (destroyed) {

        return result;

      }

      connectionSelection = null;

      if (

        action === ACTIONS.START_DAY ||

        action === ACTIONS.REPLACE_DAY ||

        action === ACTIONS.END_DAY

      ) {

        selectedWorkingDate =
          getSessionCalendarDate();

        workingDateEdited = false;

      }

      if (confirmation) {

        closeConfirmation({

          force: true,

          cancelled: false

        });

      }

      return result;

    } catch (error) {

      if (destroyed) {

        throw error;

      }

      reportError(error);

      const state =
        lifecycle.getState();

      if (state.recoveryRequired) {

        // A durable transition may already
        // exist. Recovery owns further steps.

        closeConfirmation({

          force: true,

          cancelled: false

        });

      } else if (confirmation) {

        confirmation.error =
          screenError;

      }

      return null;

    } finally {

      busy = false;

      activeEntryOperation = null;

      if (!destroyed) {

        render({

          force: true

        });

        if (confirmation) {

          renderConfirmation();

        }

        if (result) {

          void notifyAfterEntry(

            action,

            context.operationId,

            result

          );

        }

      }

    }

  }

  async function confirmAction() {

    if (

      busy ||

      !confirmation ||

      destroyed

    ) {

      return null;

    }

    const context =
      confirmation;

    if (

      getConfirmationDefinition(
        context.action
      ).requiresDate

    ) {

      try {

        validateWorkingDate(
          context.workingDate
        );

      } catch (error) {

        context.error =
          getErrorMessage(error);

        renderConfirmation();

        return null;

      }

    }

    return runAction(

      context.action,

      context

    );

  }

  // --------------------------------------------------
  // Public action request
  // --------------------------------------------------

  async function requestAction(
    action,
    options = {}
  ) {

    if (

      busy ||

      pendingReview ||

      destroyed ||

      confirmation

    ) {

      return null;

    }

    const state =
      lifecycle.getState();

    if (

      state.recoveryRequired ||

      state.transitioning

    ) {

      scheduleRender();

      return null;

    }

    screenError = null;

    lastFailureCode = null;

    if ([

      ACTIONS.REPLACE_SESSION,

      ACTIONS.REPLACE_DAY,

      ACTIONS.END_SESSION,

      ACTIONS.END_DAY,

      ACTIONS.CHANGE_CONNECTION

    ].includes(action)) {

      return openConfirmation(
        action,
        options
      );

    }

    const context = {

      action,

      operationId:
        lifecycle.createOperationId(),

      snapshot: {

        workingDay:
          clone(state.workingDay),

        session:
          clone(state.session)

      },

      connectionMode:

        options.useCurrentConnection

          ? state.connection?.mode ||
            CONNECTION_MODES.AUTO

          : getSelectedMode(),

      workingDate:
        selectedWorkingDate

    };

    return runAction(

      action,

      context

    );

  }

  // --------------------------------------------------
  // Recovery
  // --------------------------------------------------

  async function recover() {

    if (busy || destroyed) {

      return null;

    }

    busy = true;

    screenError = null;

    scheduleRender();

    try {

      const result =
        await lifecycle.recover();

      if (!lifecycle.getState().initialized) {

        await lifecycle.initialize();

      }

      lastFailureCode = null;

      return result;

    } catch (error) {

      reportError(error);

      return null;

    } finally {

      busy = false;

      if (!destroyed) {

        render({
          force: true
        });

      }

    }

  }

  async function cancelRecovery() {

    if (busy || destroyed) {

      return null;

    }

    busy = true;

    scheduleRender();

    try {

      const transition =
        await lifecycle.inspectTransition();

      if (

        !transition ||

        !transition.cancellable

      ) {

        throw fail(
          "Переход уже требует восстановления.",
          "TRANSITION_CANNOT_BE_CANCELLED"
        );

      }

      const result =
        await lifecycle.cancelPreparedTransition({

          operationId:
            transition.operationId,

          confirmed: true

        });

      if (!lifecycle.getState().initialized) {

        await lifecycle.initialize();

      }

      screenError = null;

      lastFailureCode = null;

      return result;

    } catch (error) {

      reportError(error);

      return null;

    } finally {

      busy = false;

      if (!destroyed) {

        render({
          force: true
        });

      }

    }

  }

  // --------------------------------------------------
  // Main render
  // --------------------------------------------------

  function render({
    force = false
  } = {}) {

    if (destroyed || !mounted) {

      return;

    }

    const state =
      lifecycle.getState();

    const accessible =
      state.workspaceAccessible &&
      !busy;

    notifyAccess(accessible);

    if (accessible) {

      lastScreenType = "workspace";

      lastEntrySignature = null;

      breakEpisodeActive = false;

      currentBreakPhrase = null;

      cancelIllustration();

      releaseBackground();

      illustrationResolver.releaseScope(
        "system"
      );

      clearScreenBindings();

      screenHost.replaceChildren();

      screenHost.hidden = true;

      decorativeLayer.hidden = true;

      root.dataset.sessionScreen =
        "workspace";

      root.hidden =
        !confirmation;

      if (confirmation) {

        renderConfirmation();

      }

      return;

    }

    const wasHidden =
      root.hidden;

    root.hidden = false;

    screenHost.hidden = false;

    decorativeLayer.hidden = false;

    let type;

    if (

      state.state === SCREEN_STATES.ERROR ||

      (
        state.recoveryRequired &&
        !state.transitioning &&
        !busy
      )

    ) {

      type = "error";

    } else if (

      busy ||

      state.transitioning ||

      state.state === SCREEN_STATES.STARTING ||

      state.state === SCREEN_STATES.TRANSITIONING ||

      state.state === SCREEN_STATES.RECOVERING

    ) {

      type = "transition";

    } else if (

      state.state === SCREEN_STATES.LOCKED

    ) {

      type = "locked";

    } else {

      type = "entry";

    }

    if (

      type !== "locked" &&

      type !== "transition"

    ) {

      breakEpisodeActive = false;

      currentBreakPhrase = null;

    }

    if (

      type === "locked" &&

      lastScreenType !== "locked"

    ) {

      void reloadBreakPhrases().catch(error => {

        console.warn(
          "[DUAL Session Screen] Break phrases unavailable.",
          error
        );

      });

    }

    const signature =
      JSON.stringify({

        type,

        dayId:
          state.workingDay?.id ?? null,

        dayRevision:
          state.workingDay?.revision ?? null,

        sessionId:
          state.session?.id ?? null,

        sessionRevision:
          state.session?.revision ?? null,

        mode:
          state.connection?.mode ?? null,

        availability:
          state.connection?.availability ?? null,

        error: screenError,

        busy

      });

    const changed =
      force ||

      signature !== lastEntrySignature ||

      type !== lastScreenType;

    if (!changed) {

      updateClock();

      updateConnectionSelection();

      return;

    }

    lastScreenType = type;

    lastEntrySignature = signature;

    root.dataset.sessionScreen = type;

    applyAppearance();

    switch (type) {

      case "locked":

        renderLock(state);

        break;

      case "transition":

        renderTransition(state);

        break;

      case "error":

        renderError(state);

        break;

      default:

        renderEntry(state);

        break;

    }

    if (confirmation) {

      renderConfirmation();

    } else {

      setModalOpen(false);

    }

    if (wasHidden && !confirmation) {

      const heading =
        screenHost.querySelector("h1");

      if (heading) {

        heading.tabIndex = -1;

        heading.focus();

      }

    }

  }

  // --------------------------------------------------
  // Appearance subscriptions
  // --------------------------------------------------

  function onAppearanceChanged(event) {

    if (

      destroyed ||

      !mounted ||

      root.hidden

    ) {

      return;

    }

    if ([

      "appearance-saved",

      "appearance-resolved",

      "appearance-initialized",

      "appearance-preview-started",

      "appearance-preview-cleared",

      "appearance-previews-cleared"

    ].includes(event.type)) {

      if (

        event.scope &&

        event.scope !== "system"

      ) {

        return;

      }

      render({
        force: true
      });

    }

  }

  function onIllustrationChanged(event) {

    if (

      destroyed ||

      !mounted ||

      root.hidden ||

      lastScreenType !== "entry"

    ) {

      return;

    }

    if ([

      "illustration-invalidated",

      "illustrations-invalidated",

      "illustration-media-provider-registered"

    ].includes(event.type)) {

      if (

        event.scope &&

        event.scope !== "system"

      ) {

        return;

      }

      void updateIllustration();

    }

  }

  // --------------------------------------------------
  // Keyboard accessibility
  // --------------------------------------------------

  function getFocusableElements(container) {

    return Array.from(

      container.querySelectorAll(

        "button:not([disabled]), " +

        "input:not([disabled]), " +

        "select:not([disabled]), " +

        "textarea:not([disabled]), " +

        "a[href], " +

        "[tabindex]:not([tabindex='-1'])"

      )

    ).filter(element =>

      !element.hidden &&

      element.getClientRects().length > 0

    );

  }

  function onKeyDown(event) {

    if (

      destroyed ||

      root.hidden

    ) {

      return;

    }

    if (

      event.key === "Escape" &&

      confirmation &&

      !busy

    ) {

      event.preventDefault();

      closeConfirmation();

      return;

    }

    if (

      event.key === "Tab" &&

      confirmation

    ) {

      const items =
        getFocusableElements(modalHost);

      if (!items.length) {

        event.preventDefault();

        return;

      }

      const first = items[0];

      const last =
        items[items.length - 1];

      const active =
        document.activeElement;

      if (

        event.shiftKey &&

        (

          active === first ||

          !items.includes(active)

        )

      ) {

        event.preventDefault();

        last.focus();

      } else if (

        !event.shiftKey &&

        (

          active === last ||

          !items.includes(active)

        )

      ) {

        event.preventDefault();

        first.focus();

      }

    }

    if ([

      "ArrowLeft",

      "ArrowRight",

      "ArrowUp",

      "ArrowDown"

    ].includes(event.key)) {

      const target =
        event.target.closest?.(
          "[data-mode]"
        );

      if (target && root.contains(target)) {

        event.preventDefault();

        connectionSelection =
          target.dataset.mode === CONNECTION_MODES.AUTO

            ? CONNECTION_MODES.OFFLINE

            : CONNECTION_MODES.AUTO;

        updateConnectionSelection();

        const next =
          screenHost.querySelector(
            `[data-mode="${connectionSelection}"]`
          );

        next?.focus();

      }

    }

  }

  // --------------------------------------------------
  // Browser monitoring
  // --------------------------------------------------

  function onVisibilityChange() {

    if (!document.hidden) {

      updateClock();

      scheduleRender();

      void reloadBreakPhrases().catch(
        console.error
      );

    }

  }

  function onResize() {

    if (

      destroyed ||

      root.hidden

    ) {

      return;

    }

    if (lastScreenType === "entry") {

      void updateIllustration();

    }

  }

  function installListeners() {

    subscribe(

      EVENTS.LIFECYCLE_STATE_CHANGED,

      scheduleRender

    );

    subscribe(

      EVENTS.LIFECYCLE_TRANSITION_STARTED,

      scheduleRender

    );

    subscribe(

      EVENTS.LIFECYCLE_TRANSITION_COMPLETED,

      () => {

        connectionSelection = null;

        scheduleRender();

      }

    );

    subscribe(

      EVENTS.LIFECYCLE_TRANSITION_FAILED,

      scheduleRender

    );

    subscribe(

      EVENTS.NETWORK_AVAILABILITY_CHANGED,

      () => {

        updateConnectionSelection();

        scheduleRender();

      }

    );

    subscribe(

      EVENTS.CONNECTION_MODE_CHANGED,

      () => {

        updateConnectionSelection();

        scheduleRender();

      }

    );

    cleanup.push(

      sessionAppearance.subscribe(
        onAppearanceChanged
      ),

      illustrationResolver.subscribe(
        onIllustrationChanged
      )

    );

    document.addEventListener(

      "keydown",

      onKeyDown

    );

    cleanup.push(() => {

      document.removeEventListener(

        "keydown",

        onKeyDown

      );

    });

    document.addEventListener(

      "visibilitychange",

      onVisibilityChange

    );

    cleanup.push(() => {

      document.removeEventListener(

        "visibilitychange",

        onVisibilityChange

      );

    });

    if (typeof matchMedia === "function") {

      const media =
        matchMedia(MOBILE_QUERY);

      if (

        typeof media.addEventListener ===
          "function"

      ) {

        media.addEventListener(

          "change",

          onResize

        );

        cleanup.push(() => {

          media.removeEventListener(

            "change",

            onResize

          );

        });

      } else if (

        typeof media.addListener ===
          "function"

      ) {

        media.addListener(onResize);

        cleanup.push(() => {

          media.removeListener(onResize);

        });

      }

    }

  }

  // --------------------------------------------------
  // Mount
  // --------------------------------------------------

  async function mount(container) {

    if (destroyed) {

      throw fail(
        "Интерфейс уже уничтожен.",
        "SESSION_SCREEN_DESTROYED"
      );

    }

    if (mounted) {

      return root;

    }

    if (

      !container ||

      typeof container.append !== "function"

    ) {

      throw fail(
        "Не указан контейнер системного экрана.",
        "INVALID_SESSION_SCREEN_CONTAINER"
      );

    }

    previousFocus =
      document.activeElement;

    container.append(root);

    mounted = true;

    try {

      await reloadBreakPhrases();

    } catch (error) {

      // Break phrases are optional.
      // Their failure must not block entry.

      console.warn(
        "[DUAL Session Screen] Default phrases used.",
        error
      );

      phraseRecord =
        createDefaultPhraseRecord();

    }

    if (destroyed) {

      return root;

    }

    installListeners();

    clockTimer = setInterval(

      updateClock,

      CLOCK_INTERVAL

    );

    render({
      force: true
    });

    return root;

  }

  // --------------------------------------------------
  // Public control shortcuts
  // --------------------------------------------------

  function requestLock() {

    return requestAction(
      ACTIONS.LOCK
    );

  }

  function requestSessionEnd() {

    return requestAction(
      ACTIONS.END_SESSION
    );

  }

  function requestWorkingDayEnd() {

    return requestAction(
      ACTIONS.END_DAY
    );

  }

  function requestConnectionModeChange(mode) {

    if (

      mode !== CONNECTION_MODES.AUTO &&

      mode !== CONNECTION_MODES.OFFLINE

    ) {

      throw fail(
        "Некорректный режим подключения.",
        "INVALID_CONNECTION_MODE"
      );

    }

    if (

      lifecycle.getState().connection?.mode ===
        mode

    ) {

      return Promise.resolve(null);

    }

    return requestAction(

      ACTIONS.CHANGE_CONNECTION,

      {
        connectionMode: mode
      }

    );

  }

  // --------------------------------------------------
  // Diagnostics
  // --------------------------------------------------

  function getDiagnostics() {

    return {

      version:
        SESSION_SCREEN_VERSION,

      mounted,

      destroyed,

      busy,

      screen:
        lastScreenType,

      visible:
        !root.hidden,

      confirmationOpen:
        Boolean(confirmation),

      confirmationAction:
        confirmation?.action ?? null,

      pendingReview,

      activeOperationId:
        activeEntryOperation,

      workspaceAccessible:
        lifecycle.isWorkspaceAccessible(),

      workspaceAccessReported:
        lastAccess,

      selectedConnectionMode:
        getSelectedMode(),

      selectedWorkingDate,

      workingDateEdited,

      breakPhrase:

        currentBreakPhrase

          ? {

            id: currentBreakPhrase.id,

            text: currentBreakPhrase.text

          }

          : null,

      breakPhraseSettings:
        getBreakPhraseSettings(),

      clockActive:
        clockTimer !== null,

      mobile: isMobile(),

      systemIllustrationAllowed:
        !isMobile(),
      polaroid: {

        configured:
          Boolean(polaroidPresentation),

        enabled:
          polaroidPresentation?.enabled === true,

        visible:
          Boolean(
            screenHost.querySelector(
              "[data-session-illustration]:not([hidden])"
            )
          ),

        year:
          getCalendarParts().year,

        yearEditable: false,

        text:
          polaroidPresentation?.text ?? null,

        iconId:
          polaroidPresentation?.iconId ?? null,

        colorMode:
          polaroidPresentation?.colorMode ?? null,

        hiddenOnMobile: true,

        independentDesktopPolaroids: true

      },
      lastFailureCode,

      features: {

        explicitLifecycleActions: true,

        independentConnectionSelection: true,

        editableWorkingDate: true,

        nonRepeatingBreakPhrases: true,

        preserveBreakPhraseWhileLocked: true,

        liveSessionDuration: true,

        liveWorkingDayDuration: true,

        confirmedLocalSaveRequired: true,

        optionalReviewIntegration: true,

        authenticationEnabled: false,

        visualLockOnly: true,

        actualActivityTracking: false,

        fakeProgressPercentage: false

      }

    };

  }

  // --------------------------------------------------
  // Cleanup
  // --------------------------------------------------

  function destroy() {

    if (destroyed) {

      return;

    }

    destroyed = true;

    mounted = false;

    confirmationGeneration += 1;

    reviewController?.abort();

    reviewController = null;

    pendingReview = false;

    cancelIllustration();

    releaseBackground();

    illustrationResolver.releaseScope(
      "system"
    );

    if (clockTimer !== null) {

      clearInterval(clockTimer);

      clockTimer = null;

    }

    for (const dispose of cleanup.splice(0)) {

      try {

        dispose();

      } catch (error) {

        console.error(error);

      }

    }

    clearScreenBindings();

    durationElements.clear();

    currentTimeElements.clear();

    clearAppearanceVariables();

    confirmation = null;

    currentBreakPhrase = null;

    confirmationReturnFocus = null;

    root.remove();

    if (previousFocus?.isConnected) {

      previousFocus.focus();

    }

    previousFocus = null;

    // Never terminate the working day,
    // session or persistent transition here.

  }

  // --------------------------------------------------
  // Instance public interface
  // --------------------------------------------------

  return Object.freeze({

    element: root,

    mount,

    destroy,

    render,

    requestAction,

    requestLock,

    requestSessionEnd,

    requestWorkingDayEnd,

    requestConnectionModeChange,

    closeConfirmation,

    confirmAction,

    recover,

    cancelRecovery,

    getDiagnostics

  });

}

// ==================================================
// Break phrase settings interface
// ==================================================

export const breakPhrases = Object.freeze({

  defaults: DEFAULT_BREAK_PHRASES,

  getSettings:
    getBreakPhraseSettings,

  reload:
    reloadBreakPhrases,

  add:
    addBreakPhrase,

  update:
    updateBreakPhrase,

  remove:
    deleteBreakPhrase,

  setEnabled:
    setBreakPhrasesEnabled,

  reset:
    resetBreakPhrases

});

// ==================================================
// Module public interface
// ==================================================

export const sessionScreen = Object.freeze({

  version: SESSION_SCREEN_VERSION,

  actions: ACTIONS,

  create: createSessionScreen,

  breakPhrases,

  getEntryModel,

  getSessionGreeting,

  getSessionCalendarDate,

  getElapsedDuration

});

export default sessionScreen;
