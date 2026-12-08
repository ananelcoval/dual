
// ==================================================
// DUAL. — Diagnostics Registry
// Foundation
// Version: 1.4.0
// ==================================================

export const DIAGNOSTICS_REGISTRY_VERSION = "1.4.0";

// ==================================================
// 01. EXECUTION TYPES
// ==================================================

export const DIAGNOSTIC_TYPES = Object.freeze({

  MODULE: "module",

  PAGE: "page"

});

export const DIAGNOSTIC_STATUS = Object.freeze({

  PENDING: "pending",

  RUNNING: "running",

  PASSED: "passed",

  FAILED: "failed",

  SKIPPED: "skipped",

  ERROR: "error"

});

// ==================================================
// 02. FOUNDATION GROUPS
// ==================================================

const GROUPS = [

  {
    id: "architecture",
    name: "Архитектура и ядро",
    order: 10
  },

  {
    id: "navigation",
    name: "Навигация",
    order: 20
  },

  {
    id: "interface",
    name: "Интерфейс и адаптивность",
    order: 30
  },

  {
    id: "storage",
    name: "Хранилище",
    order: 40
  },

  {
    id: "desktop",
    name: "Рабочий стол",
    order: 50
  },

  {
    id: "time",
    name: "Время и календарь",
    order: 60
  },

  {
    id: "sessions",
    name: "Рабочие дни и сессии",
    order: 70
  },

  {
    id: "appearance",
    name: "Персонализация",
    order: 80
  },

  {
    id: "settings",
    name: "Настройки",
    order: 90
  },

  {
    id: "archive",
    name: "Архивы и корзина",
    order: 100
  },

  {
    id: "integrity",
    name: "Целостность и восстановление",
    order: 110
  },

  {
    id: "security",
    name: "Модульность и безопасность",
    order: 120
  },

  {
    id: "hosting",
    name: "Hosting",
    order: 130
  }

];

// ==================================================
// 03. DIAGNOSTIC SUITES
// ==================================================

const SUITES = [

  // --------------------------------------------------
  // Foundation 01.8 — Appearance
  // --------------------------------------------------

  {

    id: "appearance-core",

    group: "appearance",

    foundation: "01.8",

    name: "Реестры и календарный движок",

    description:
      "Оформления, коллекции, узоры, иконки " +
      "и правила календарной активации.",

    type: DIAGNOSTIC_TYPES.MODULE,

    path: "./appearance/appearance.test.js",

    entry: "runAppearanceTests",

    order: 10,

    timeoutMs: 60000,

    enabled: true,

    isolation: true,

    persistentStorage: false,

    reloadRequired: false,

    automated: true

  },

  {

    id: "appearance-integration",

    group: "appearance",

    foundation: "01.8",

    name: "Браузерная интеграция",

    description:
      "Декодирование SVG, отображение фонов, " +
      "иконки, источники изображений " +
      "и приоритет фотографий.",

    type: DIAGNOSTIC_TYPES.MODULE,

    path: "./appearance/integration.test.js",

    entry: "runAppearanceIntegrationTests",

    order: 20,

    timeoutMs: 120000,

    enabled: true,

    isolation: true,

    persistentStorage: false,

    reloadRequired: false,

    automated: true

  },

  {

    id: "appearance-persistence",

    group: "appearance",

    foundation: "01.8",

    name: "Хранение оформлений",

    description:
      "Создание, редактирование, удаление, " +
      "импорт, экспорт и восстановление " +
      "сохранённых оформлений.",

    type: DIAGNOSTIC_TYPES.PAGE,

    path: "./appearance/persistence.html",

    entry: null,

    order: 30,

    timeoutMs: 120000,

    enabled: true,

    isolation: true,

    persistentStorage: true,

    reloadRequired: false,

    automated: false

  },

  {

    id: "appearance-media",

    group: "appearance",

    foundation: "01.8",

    name: "Медиапровайдеры и фотографии",

    description:
      "IndexedDB, личные фотографии, " +
      "временные URL, отмена запросов " +
      "и освобождение ресурсов.",

    type: DIAGNOSTIC_TYPES.PAGE,

    path: "./appearance/media.html",

    entry: null,

    order: 40,

    timeoutMs: 120000,

    enabled: true,

    isolation: true,

    persistentStorage: true,

    reloadRequired: true,

    automated: false

  },

  {

    id: "idle-monitor",

    group: "appearance",

    foundation: "01.8",

    name: "Автоматический перерыв",

    description:
      "Бездействие, виртуальные часы, " +
      "повторные попытки, асинхронные операции " +
      "и пограничные сценарии.",

    type: DIAGNOSTIC_TYPES.MODULE,

    path: "./appearance/idle.test.js",

    entry: "runIdleMonitorTests",

    order: 50,

    timeoutMs: 60000,

    enabled: true,

    isolation: true,

    persistentStorage: false,

    reloadRequired: false,

    automated: true


  },

  // --------------------------------------------------
  // Foundation 01.10 — Data Lifecycle
  // --------------------------------------------------

  {

    id: "data-lifecycle",

    group: "archive",

    foundation: "01.10",

    name: "Жизненный цикл данных и корзина",

    description:
      "Архивы приложений, системная корзина, " +
      "изоляция профилей, ревизии, зависимости " +
      "и безопасное удаление объектов.",

    type: DIAGNOSTIC_TYPES.MODULE,

    path: "./data/lifecycle.test.js",

    entry: "runDataLifecycleTests",

    order: 10,

    timeoutMs: 60000,

    enabled: true,

    isolation: true,

    persistentStorage: false,

    reloadRequired: false,

    automated: true


  },

  // --------------------------------------------------
  // Hosting 02.02 — Storage & Connectivity
  // --------------------------------------------------

  {

    id: "hosting-storage",

    group: "hosting",

    foundation: "02.02",

    name: "Хранилища и GitHub",

    description:
      "Подключение, чтение, запись, изображения, " +
      "конфликты SHA, маршрутизация хранилищ, " +
      "восстановление журнала и безопасная очистка.",

    type: DIAGNOSTIC_TYPES.PAGE,

    path: "./hosting/index.html",

    entry: null,

    order: 10,

    timeoutMs: 120000,

    enabled: true,

    isolation: false,

    persistentStorage: false,

    reloadRequired: false,

    automated: false


  },

  // --------------------------------------------------
  // Hosting 02.03 — Media Data Model
  // --------------------------------------------------

  {

    id: "hosting-media-model",

    group: "hosting",

    foundation: "02.03",

    name: "Модель медиаобъектов",

    description:
      "Идентичность, метаданные, форматы, " +
      "прозрачность, статусы и целостность.",

    type: DIAGNOSTIC_TYPES.MODULE,

    path: "./hosting/media-model.test.js",

    entry: "runMediaTests",

    order: 20,

    timeoutMs: 60000,

    enabled: true,

    isolation: true,

    persistentStorage: false,

    reloadRequired: false,

    automated: true

  },

  {

    id: "hosting-media-registry",

    group: "hosting",

    foundation: "02.03",

    name: "Реестр медиаобъектов",

    description:
      "Хранение метаданных, ревизии, " +
      "приватность, маршрутизация и пагинация.",

    type: DIAGNOSTIC_TYPES.MODULE,

    path: "./hosting/media-registry.test.js",

    entry: "runMediaRegistryTests",

    order: 30,

    timeoutMs: 60000,

    enabled: true,

    isolation: true,

    persistentStorage: false,

    reloadRequired: false,

    automated: true


  },

  // --------------------------------------------------
  // Hosting 02.04 — Image Processing
  // --------------------------------------------------

  {

    id: "hosting-processing",

    group: "hosting",

    foundation: "02.04",

    name: "Обработка изображений",

    description:
      "Форматы, оптимизация, прозрачность, " +
      "контрольные суммы, пропорции, отмена " +
      "и массовая обработка изображений.",

    type: DIAGNOSTIC_TYPES.MODULE,

    path: "./hosting/processing.test.js",

    entry: "runProcessingTests",

    order: 40,

    timeoutMs: 120000,

    enabled: true,

    isolation: true,

    persistentStorage: false,

    reloadRequired: false,

    automated: true

  },

  {

    id: "hosting-local-media",

    group: "hosting",

    foundation: "02.04",

    name: "Локальное хранение изображений",

    description:
      "IndexedDB, сохранение оригиналов, " +
      "обработанные версии, ревизии, " +
      "восстановление и целостность файлов.",

    type: DIAGNOSTIC_TYPES.MODULE,

    path: "./hosting/local-media.test.js",

    entry: "runLocalMediaTests",

    order: 50,

    timeoutMs: 120000,

    enabled: true,

    isolation: true,

    persistentStorage: false,

    reloadRequired: false,

    automated: true

  },

  {

    id: "hosting-import",

    group: "hosting",

    foundation: "02.04",

    name: "Импорт изображений",

    description:
      "Массовое перетаскивание из Фото и Finder, " +
      "фактические форматы, разрешение " +
      "и наличие прозрачности.",

    type: DIAGNOSTIC_TYPES.PAGE,

    path: "./hosting/import.html",

    entry: null,

    order: 60,

    timeoutMs: 120000,

    enabled: true,

    isolation: true,

    persistentStorage: false,

    reloadRequired: false,

    automated: false

  },

  {

    id: "hosting-processing-visual",

    group: "hosting",

    foundation: "02.04",

    name: "Визуальное сравнение качества",

    description:
      "Сравнение оригиналов и обработанных изображений, " +
      "режимы Smart, Detail, Compact и Original, " +
      "прозрачность и экономия места.",

    type: DIAGNOSTIC_TYPES.PAGE,

    path: "./hosting/processing.html",

    entry: null,

    order: 70,

    timeoutMs: 120000,

    enabled: true,

    isolation: true,

    persistentStorage: false,

    reloadRequired: false,

    automated: false

  }

];


// ==================================================
// 04. IMMUTABLE REGISTRY
// ==================================================

const groupRegistry = Object.freeze(

  GROUPS.map(group =>

    Object.freeze({ ...group })

  )

);

const suiteRegistry = Object.freeze(

  SUITES.map(suite =>

    Object.freeze({ ...suite })

  )

);

const groupMap = new Map(

  groupRegistry.map(group => [

    group.id,

    group

  ])

);

const suiteMap = new Map(

  suiteRegistry.map(suite => [

    suite.id,

    suite

  ])

);

// ==================================================
// 05. VALIDATION UTILITIES
// ==================================================

function isValidId(value) {

  return (

    typeof value === "string" &&

    /^[a-z][a-z0-9-]*$/.test(value)

  );

}

function isValidFoundation(value) {

  return (

    typeof value === "string" &&

    /^\d{2}\.\d+$/.test(value)

  );

}

function isValidPath(path, type) {

  if (

    typeof path !== "string" ||

    !/^\.\/[a-z0-9][a-z0-9/_\-.]*$/i
      .test(path)

  ) {

    return false;

  }

  if (

    path.includes("..") ||

    path.includes("//") ||

    path.includes("\\") ||

    path.includes("?") ||

    path.includes("#")

  ) {

    return false;

  }

  if (type === DIAGNOSTIC_TYPES.MODULE) {

    return path.endsWith(".test.js");

  }

  if (type === DIAGNOSTIC_TYPES.PAGE) {

    return path.endsWith(".html");

  }

  return false;

}

function isValidEntry(value) {

  return (

    typeof value === "string" &&

    /^[a-zA-Z_$][a-zA-Z0-9_$]*$/
      .test(value)

  );

}

function isNonEmptyString(value) {

  return (

    typeof value === "string" &&

    value.trim().length > 0

  );

}

function isValidTimeout(value) {

  return (

    Number.isInteger(value) &&

    value >= 1000 &&

    value <= 600000

  );

}

// ==================================================
// 06. REGISTRY VALIDATION
// ==================================================

export function validateDiagnosticsRegistry() {

  const errors = [];
  const warnings = [];

  const groupIds = new Set();
  const suiteIds = new Set();

  for (const group of groupRegistry) {

    if (!isValidId(group.id)) {

      errors.push(

        `Invalid group ID: ${group.id}`

      );

    }

    if (groupIds.has(group.id)) {

      errors.push(

        `Duplicate group ID: ${group.id}`

      );

    }

    groupIds.add(group.id);

    if (!isNonEmptyString(group.name)) {

      errors.push(

        `Group name missing: ${group.id}`

      );

    }

    if (!Number.isInteger(group.order)) {

      errors.push(

        `Invalid group order: ${group.id}`

      );

    }

  }

  for (const suite of suiteRegistry) {

    const prefix = `[${suite.id}]`;

    if (!isValidId(suite.id)) {

      errors.push(

        `${prefix} Invalid suite ID.`

      );

    }

    if (suiteIds.has(suite.id)) {

      errors.push(

        `${prefix} Duplicate suite ID.`

      );

    }

    suiteIds.add(suite.id);

    if (!groupIds.has(suite.group)) {

      errors.push(

        `${prefix} Unknown diagnostic group.`

      );

    }

    if (!isValidFoundation(suite.foundation)) {

      errors.push(

        `${prefix} Invalid Foundation reference.`

      );

    }

    if (!isNonEmptyString(suite.name)) {

      errors.push(

        `${prefix} Missing suite name.`

      );

    }

    if (!isNonEmptyString(suite.description)) {

      errors.push(

        `${prefix} Missing description.`

      );

    }

    if (

      !Object.values(DIAGNOSTIC_TYPES)
        .includes(suite.type)

    ) {

      errors.push(

        `${prefix} Invalid execution type.`

      );

    }

    if (!isValidPath(suite.path, suite.type)) {

      errors.push(

        `${prefix} Invalid diagnostic path.`

      );

    }

    if (

      suite.type === DIAGNOSTIC_TYPES.MODULE &&

      !isValidEntry(suite.entry)

    ) {

      errors.push(

        `${prefix} Missing module entry point.`

      );

    }

    if (

      suite.type === DIAGNOSTIC_TYPES.PAGE &&

      suite.entry !== null

    ) {

      errors.push(

        `${prefix} Page suites must not have an entry point.`

      );

    }

    if (!Number.isInteger(suite.order)) {

      errors.push(

        `${prefix} Invalid execution order.`

      );

    }

    if (!isValidTimeout(suite.timeoutMs)) {

      errors.push(

        `${prefix} Invalid timeout.`

      );

    }

    for (const key of [

      "enabled",

      "isolation",

      "persistentStorage",

      "reloadRequired",

      "automated"

    ]) {

      if (typeof suite[key] !== "boolean") {

        errors.push(

          `${prefix} Invalid boolean field: ${key}.`

        );

      }

    }

    if (

      suite.persistentStorage &&

      !suite.isolation

    ) {

      errors.push(

        `${prefix} Persistent storage requires isolation.`

      );

    }

    if (

      suite.reloadRequired &&

      !suite.isolation

    ) {

      errors.push(

        `${prefix} Reload requires isolation.`

      );

    }

    if (

      suite.reloadRequired &&

      suite.type === DIAGNOSTIC_TYPES.MODULE

    ) {

      errors.push(

        `${prefix} Reloading suites require page execution.`

      );

    }

    if (

      suite.enabled &&

      !suite.automated

    ) {

      warnings.push(

        `${prefix} Automatic report bridge is not connected.`

      );

    }

  }

  return {

    valid: errors.length === 0,

    version: DIAGNOSTICS_REGISTRY_VERSION,

    groups: groupRegistry.length,

    suites: suiteRegistry.length,

    errors,

    warnings

  };

}

// ==================================================
// 07. GROUP ACCESS
// ==================================================

export function getDiagnosticGroup(id) {

  const group = groupMap.get(id);

  return group

    ? { ...group }

    : null;

}

export function getDiagnosticGroups({

  includeEmpty = false,

  includeDisabled = false

} = {}) {

  return groupRegistry

    .filter(group => {

      if (includeEmpty) {

        return true;

      }

      return suiteRegistry.some(suite =>

        suite.group === group.id &&

        (

          includeDisabled ||

          suite.enabled

        )

      );

    })

    .sort((a, b) => a.order - b.order)

    .map(group => ({ ...group }));

}

// ==================================================
// 08. SUITE ACCESS
// ==================================================

export function getDiagnosticSuite(id) {

  const suite = suiteMap.get(id);

  return suite

    ? { ...suite }

    : null;

}

export function hasDiagnosticSuite(id) {

  return suiteMap.has(id);

}

export function getDiagnosticSuites({

  group = null,

  foundation = null,

  type = null,

  includeDisabled = false,

  automatedOnly = false

} = {}) {

  return suiteRegistry

    .filter(suite => {

      if (

        !includeDisabled &&

        !suite.enabled

      ) {

        return false;

      }

      if (

        group !== null &&

        suite.group !== group

      ) {

        return false;

      }

      if (

        foundation !== null &&

        suite.foundation !== foundation

      ) {

        return false;

      }

      if (

        type !== null &&

        suite.type !== type

      ) {

        return false;

      }

      if (

        automatedOnly &&

        !suite.automated

      ) {

        return false;

      }

      return true;

    })

    .sort((a, b) => {

      const groupA =

        groupMap.get(a.group)?.order ?? 9999;

      const groupB =

        groupMap.get(b.group)?.order ?? 9999;

      return (

        groupA - groupB ||

        a.order - b.order ||

        a.id.localeCompare(b.id)

      );

    })

    .map(suite => ({ ...suite }));

}

// ==================================================
// 09. EXECUTION PLAN
// ==================================================

export function createDiagnosticPlan({

  ids = null,

  group = null,

  foundation = null,

  automatedOnly = true

} = {}) {

  if (

    ids !== null &&

    !Array.isArray(ids)

  ) {

    throw new TypeError(

      "Diagnostic suite IDs must be an array."

    );

  }

  if (

    group !== null &&

    !groupMap.has(group)

  ) {

    throw new Error(

      `Unknown diagnostic group: ${group}`

    );

  }

  if (

    foundation !== null &&

    !isValidFoundation(foundation)

  ) {

    throw new Error(

      "Invalid Foundation reference."

    );

  }

  const validation =
    validateDiagnosticsRegistry();

  if (!validation.valid) {

    throw new Error(

      validation.errors.join("\n")

    );

  }

  const selectedIds = ids === null

    ? null

    : new Set(ids);

  if (selectedIds) {

    for (const id of selectedIds) {

      if (!suiteMap.has(id)) {

        throw new Error(

          `Unknown diagnostic suite: ${id}`

        );

      }

    }

  }

  const selected = getDiagnosticSuites({

    group,

    foundation,

    includeDisabled: true

  }).filter(suite =>

    selectedIds === null ||

    selectedIds.has(suite.id)

  );

  const runnable = [];
  const skipped = [];

  for (const suite of selected) {

    if (!suite.enabled) {

      skipped.push({

        id: suite.id,

        reason: "disabled"

      });

      continue;

    }

    if (

      automatedOnly &&

      !suite.automated

    ) {

      skipped.push({

        id: suite.id,

        reason: "manual-execution-required"

      });

      continue;

    }

    runnable.push(suite);

  }

  return {

    version: DIAGNOSTICS_REGISTRY_VERSION,

    createdAt: new Date().toISOString(),

    selected: selected.length,

    runnable: runnable.length,

    skipped: skipped.length,

    suites: runnable,

    skippedSuites: skipped,

    policy: {

      sequential: true,

      isolated: true,

      automatedOnly,

      productionStorageAllowed: false

    }

  };

}

// ==================================================
// 10. REGISTRY STATISTICS
// ==================================================

export function getDiagnosticsRegistrySummary() {

  const suites = getDiagnosticSuites({

    includeDisabled: true

  });

  const enabled = suites.filter(

    suite => suite.enabled

  );

  const automated = enabled.filter(

    suite => suite.automated

  );

  return {

    version: DIAGNOSTICS_REGISTRY_VERSION,

    groups: groupRegistry.length,

    activeGroups: getDiagnosticGroups().length,

    totalSuites: suites.length,

    enabledSuites: enabled.length,

    disabledSuites:

      suites.length - enabled.length,

    automatedSuites: automated.length,

    manualSuites:

      enabled.length - automated.length,

    moduleSuites: enabled.filter(

      suite =>

        suite.type === DIAGNOSTIC_TYPES.MODULE

    ).length,

    pageSuites: enabled.filter(

      suite =>

        suite.type === DIAGNOSTIC_TYPES.PAGE

    ).length,

    isolatedSuites: enabled.filter(

      suite => suite.isolation

    ).length,

    persistentStorageSuites: enabled.filter(

      suite => suite.persistentStorage

    ).length,

    reloadSuites: enabled.filter(

      suite => suite.reloadRequired

    ).length

  };

}

// ==================================================
// 11. PUBLIC API
// ==================================================

const diagnosticsRegistry = Object.freeze({

  version: DIAGNOSTICS_REGISTRY_VERSION,

  types: DIAGNOSTIC_TYPES,

  statuses: DIAGNOSTIC_STATUS,

  validate: validateDiagnosticsRegistry,

  getGroups: getDiagnosticGroups,

  getGroup: getDiagnosticGroup,

  getSuites: getDiagnosticSuites,

  getSuite: getDiagnosticSuite,

  hasSuite: hasDiagnosticSuite,

  createPlan: createDiagnosticPlan,

  getSummary: getDiagnosticsRegistrySummary

});

export default diagnosticsRegistry;
