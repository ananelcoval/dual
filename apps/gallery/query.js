
// ==================================================
// DUAL. — Gallery Collection Query
// Version 1.0.0
// ==================================================

export const GALLERY_QUERY_VERSION = "1.0.0";


// ==================================================
// 01. CONFIGURATION
// ==================================================

export const SORT_OPTIONS = Object.freeze([

  { id: "name", label: "Название" },

  { id: "createdAt", label: "Дата добавления" },

  { id: "updatedAt", label: "Дата изменения" },

  { id: "size", label: "Размер файла" },

  { id: "format", label: "Формат" },

  { id: "manual", label: "Ручной порядок" }

].map(Object.freeze));


export const GROUP_OPTIONS = Object.freeze([

  { id: "none", label: "Без группировки" },

  { id: "folder", label: "По папкам" },

  { id: "date", label: "По дате" },

  { id: "format", label: "По формату" },

  { id: "status", label: "По состоянию" }

].map(Object.freeze));


export const COLUMN_OPTIONS = Object.freeze([

  {
    id: "thumbnail",
    label: "Фото",
    width: 64,
    required: true
  },

  {
    id: "name",
    label: "Название",
    width: 230,
    required: true
  },

  {
    id: "size",
    label: "Размер",
    width: 100
  },

  {
    id: "createdAt",
    label: "Добавлено",
    width: 120
  },

  {
    id: "format",
    label: "Формат",
    width: 90
  },

  {
    id: "resolution",
    label: "Разрешение",
    width: 125
  },

  {
    id: "updatedAt",
    label: "Изменено",
    width: 120
  },

  {
    id: "originalName",
    label: "Исходное название",
    width: 200
  },

  {
    id: "tags",
    label: "Теги",
    width: 180
  },

  {
    id: "status",
    label: "Состояние",
    width: 140
  },

  {
    id: "bindings",
    label: "Связи",
    width: 85
  },

  {
    id: "publications",
    label: "Публикации",
    width: 100
  }

].map(Object.freeze));


export const DEFAULT_COLUMNS = Object.freeze([

  "thumbnail",

  "name",

  "size",

  "createdAt"

]);


export const ROW_HEIGHTS = Object.freeze({

  compact: 25,

  standard: 42,

  large: 64

});


export const STATUS_LABELS = Object.freeze({

  published: "Опубликовано",

  local: "Локальное",

  queued: "В очереди",

  uploading: "Загрузка",

  verifying: "Проверка",

  uncertain: "Требуется проверка",

  failed: "Ошибка",

  missing: "Недоступно",

  private: "Приватное",

  unknown: "Неизвестно"

});


const collator = new Intl.Collator("ru-RU", {

  numeric: true,

  sensitivity: "base"

});


// ==================================================
// 02. GENERAL UTILITIES
// ==================================================

export function normalizeText(value) {

  return String(value ?? "")

    .normalize("NFKC")

    .toLocaleLowerCase("ru-RU")

    .replace(/ё/g, "е")

    .trim();

}


function finiteNumber(value) {

  return (

    typeof value === "number" &&

    Number.isFinite(value)

  ) ? value : null;

}


function optionalNumber(value) {

  if (

    value === null ||

    value === undefined ||

    value === ""

  ) return null;

  const number = Number(value);

  return Number.isFinite(number) && number >= 0

    ? number

    : null;

}


function normalizeList(value) {

  if (!Array.isArray(value)) return [];

  return [...new Set(

    value

      .filter(item => typeof item === "string")

      .map(item => item.trim())

      .filter(Boolean)

  )];

}


function optionalBoolean(value) {

  return typeof value === "boolean"

    ? value

    : null;

}


function normalizeDate(value) {

  if (

    typeof value !== "string" ||

    !/^\d{4}-\d{2}-\d{2}$/.test(value)

  ) return null;

  const date = new Date(`${value}T12:00:00Z`);

  if (!Number.isFinite(date.getTime())) {

    return null;

  }

  return date.toISOString().slice(0, 10) === value

    ? value

    : null;

}


export function getDateKey(value) {

  if (!value) return null;

  const date = new Date(value);

  if (!Number.isFinite(date.getTime())) {

    return null;

  }

  const year = date.getFullYear();

  const month = String(

    date.getMonth() + 1

  ).padStart(2, "0");

  const day = String(

    date.getDate()

  ).padStart(2, "0");

  return `${year}-${month}-${day}`;

}


// ==================================================
// 03. PRESENTATION FORMATTERS
// ==================================================

export function formatBytes(value) {

  const bytes = finiteNumber(value);

  if (bytes === null || bytes < 0) {

    return "—";

  }

  if (bytes < 1024) {

    return `${bytes} Б`;

  }

  const units = ["КБ", "МБ", "ГБ", "ТБ"];

  let size = bytes / 1024;

  let index = 0;

  while (

    size >= 1024 &&

    index < units.length - 1

  ) {

    size /= 1024;

    index++;

  }

  return (

    size.toLocaleString("ru-RU", {

      maximumFractionDigits: 2

    }) +

    ` ${units[index]}`

  );

}


export function formatDate(value, {

  includeTime = false

} = {}) {

  if (!value) return "—";

  const date = new Date(value);

  if (!Number.isFinite(date.getTime())) {

    return "—";

  }

  return includeTime

    ? date.toLocaleString("ru-RU")

    : date.toLocaleDateString("ru-RU");

}


export function formatResolution(image) {

  const width = finiteNumber(image?.width);

  const height = finiteNumber(image?.height);

  if (

    width === null ||

    height === null

  ) return "—";

  return `${width} × ${height}`;

}


export function getImageStatus(image) {

  if (image?.missing) return "missing";

  if (

    image?.visibility === "private" &&

    ["local", "published"].includes(image.status)

  ) {

    return "private";

  }

  return Object.hasOwn(

    STATUS_LABELS,

    image?.status ?? ""

  )

    ? image.status

    : "unknown";

}


export function getStatusLabel(image) {

  return STATUS_LABELS[

    getImageStatus(image)

  ];

}


// ==================================================
// 04. FOLDER PATH INDEX
// ==================================================

export function createFolderIndex(folders = []) {

  const byId = new Map();

  const paths = new Map();

  const children = new Map();

  for (const folder of folders) {

    if (!folder?.id) continue;

    byId.set(folder.id, folder);

    const parentId = folder.parentId ?? null;

    if (!children.has(parentId)) {

      children.set(parentId, []);

    }

    children.get(parentId).push(folder.id);

  }

  function getFolder(id) {

    return byId.get(id) ?? null;

  }

  function getPath(id) {

    if (id == null) return [];

    if (paths.has(id)) {

      return [...paths.get(id)];

    }

    const result = [];

    const visited = new Set();

    let currentId = id;

    while (currentId !== null) {

      if (visited.has(currentId)) break;

      visited.add(currentId);

      const folder = getFolder(currentId);

      if (!folder) break;

      result.unshift(folder);

      currentId = folder.parentId ?? null;

    }

    paths.set(id, result);

    return [...result];

  }

  function getPathLabel(id) {

    if (id == null) return "Без папки";

    const path = getPath(id);

    return path.length

      ? path.map(folder => folder.name).join(" / ")

      : "Недоступная папка";

  }

  function getDescendants(id, {

    includeSelf = true

  } = {}) {

    const visited = new Set();

    const pending = [id];

    while (pending.length) {

      const currentId = pending.pop();

      if (visited.has(currentId)) continue;

      visited.add(currentId);

      for (const child of children.get(currentId) ?? []) {

        pending.push(child);

      }

    }

    if (!includeSelf) {

      visited.delete(id);

    }

    return visited;

  }

  return Object.freeze({

    getFolder,

    getPath,

    getPathLabel,

    getDescendants

  });

}


// ==================================================
// 05. COLLECTION PREFERENCES
// ==================================================

export function normalizePresentation(value = {}) {

  const columns = Number(value.columns);

  const view = value.view === "list"

    ? "list"

    : "grid";

  return {

    view,

    columns: [4, 5, 6, 7, 8].includes(columns)

      ? columns

      : 6,

    showNames: value.showNames !== false,

    rowSize: Object.hasOwn(

      ROW_HEIGHTS,

      value.rowSize ?? ""

    )

      ? value.rowSize

      : "standard",

    sortBy: SORT_OPTIONS.some(

      item => item.id === value.sortBy

    )

      ? value.sortBy

      : "createdAt",

    sortDirection: value.sortDirection === "asc"

      ? "asc"

      : "desc",

    groupBy: GROUP_OPTIONS.some(

      item => item.id === value.groupBy

    )

      ? value.groupBy

      : "none",

    listColumns: normalizeColumns(value.listColumns),

    columnWidths: normalizeColumnWidths(

      value.columnWidths

    )

  };

}


export function normalizeColumns(value) {

  const available = new Set(

    COLUMN_OPTIONS.map(column => column.id)

  );

  const ids = Array.isArray(value)

    ? normalizeList(value)

        .filter(id => available.has(id))

    : [...DEFAULT_COLUMNS];

  if (!ids.includes("name")) {

    ids.unshift("name");

  }

  if (!ids.includes("thumbnail")) {

    ids.unshift("thumbnail");

  }

  return ids;

}


export function normalizeColumnWidths(value = {}) {

  const result = {};

  for (const column of COLUMN_OPTIONS) {

    const width = optionalNumber(

      value?.[column.id]

    );

    result[column.id] = width === null

      ? column.width

      : Math.max(

          column.id === "thumbnail" ? 44 : 65,

          Math.min(700, Math.round(width))

        );

  }

  return result;

}


// ==================================================
// 06. FILTER MODEL
// ==================================================

export function createEmptyFilters() {

  return {

    formats: [],

    statuses: [],

    tags: [],

    folderId: null,

    includeDescendants: true,

    dateField: "createdAt",

    dateFrom: null,

    dateTo: null,

    minSize: null,

    maxSize: null,

    minWidth: null,

    maxWidth: null,

    minHeight: null,

    maxHeight: null,

    hasAlpha: null,

    favorite: null,

    hasBindings: null,

    hasPublications: null,

    visibility: null

  };

}


export function normalizeFilters(value = {}) {

  const input = value && typeof value === "object"

    ? value

    : {};

  return {

    formats: normalizeList(input.formats)

      .map(item => item.toUpperCase()),

    statuses: normalizeList(input.statuses)

      .filter(id => Object.hasOwn(STATUS_LABELS, id)),

    tags: normalizeList(input.tags),

    folderId: typeof input.folderId === "string"

      && input.folderId.trim()

      ? input.folderId

      : null,

    includeDescendants:

      input.includeDescendants !== false,

    dateField: input.dateField === "updatedAt"

      ? "updatedAt"

      : "createdAt",

    dateFrom: normalizeDate(input.dateFrom),

    dateTo: normalizeDate(input.dateTo),

    minSize: optionalNumber(input.minSize),

    maxSize: optionalNumber(input.maxSize),

    minWidth: optionalNumber(input.minWidth),

    maxWidth: optionalNumber(input.maxWidth),

    minHeight: optionalNumber(input.minHeight),

    maxHeight: optionalNumber(input.maxHeight),

    hasAlpha: optionalBoolean(input.hasAlpha),

    favorite: optionalBoolean(input.favorite),

    hasBindings: optionalBoolean(input.hasBindings),

    hasPublications:

      optionalBoolean(input.hasPublications),

    visibility: ["public", "private"].includes(

      input.visibility

    )

      ? input.visibility

      : null

  };

}


export function validateFilters(value = {}) {

  const filters = normalizeFilters(value);

  const ranges = [

    ["minSize", "maxSize", "размер файла"],

    ["minWidth", "maxWidth", "ширина"],

    ["minHeight", "maxHeight", "высота"],

    ["dateFrom", "dateTo", "дата"]

  ];

  for (const [minimum, maximum, label] of ranges) {

    if (

      filters[minimum] !== null &&

      filters[maximum] !== null &&

      filters[minimum] > filters[maximum]

    ) {

      throw new Error(

        `Некорректный диапазон: ${label}.`

      );

    }

  }

  return filters;

}


export function getActiveFilterKeys(value = {}) {

  const filters = normalizeFilters(value);

  const ignored = new Set([

    "includeDescendants",

    "dateField"

  ]);

  return Object.entries(filters)

    .filter(([key, item]) => {

      if (ignored.has(key)) return false;

      return Array.isArray(item)

        ? item.length > 0

        : item !== null;

    })

    .map(([key]) => key);

}


// ==================================================
// 07. TEXT SEARCH
// ==================================================

export function tokenizeQuery(value) {

  return [

    ...new Set(

      normalizeText(value)

        .split(/\s+/)

        .filter(Boolean)

    )

  ];

}


export function createSearchDocument(

  image,

  folderIndex,

  {

    publicURL = null

  } = {}

) {

  const folderPath = folderIndex

    ?.getPath(image.folderId) ?? [];

  return normalizeText([

    image.name,

    image.originalName,

    ...folderPath.map(folder => folder.name),

    ...(image.tags ?? []),

    publicURL

  ].filter(Boolean).join(" "));

}


export function matchesQuery(

  image,

  query,

  folderIndex,

  options = {}

) {

  const tokens = Array.isArray(query)

    ? query

    : tokenizeQuery(query);

  if (!tokens.length) return true;

  const document = createSearchDocument(

    image,

    folderIndex,

    options

  );

  return tokens.every(

    token => document.includes(token)

  );

}


// ==================================================
// 08. FILTER MATCHING
// ==================================================

function matchesNumericRange(

  value,

  minimum,

  maximum

) {

  if (

    minimum === null &&

    maximum === null

  ) return true;

  const number = finiteNumber(value);

  if (number === null) return false;

  return (

    (minimum === null || number >= minimum) &&

    (maximum === null || number <= maximum)

  );

}


function matchesBoolean(value, expected) {

  return expected === null || value === expected;

}


function matchesPreparedFilters(

  image,

  filters,

  allowedFolders

) {

  if (

    allowedFolders &&

    !allowedFolders.has(image.folderId ?? null)

  ) return false;


  if (

    filters.formats.length &&

    !filters.formats.includes(

      String(image.format ?? "").toUpperCase()

    )

  ) return false;


  if (

    filters.statuses.length &&

    !filters.statuses.includes(

      getImageStatus(image)

    )

  ) return false;


  if (filters.tags.length) {

    const tags = new Set(

      (image.tags ?? []).map(normalizeText)

    );

    if (!filters.tags.every(

      tag => tags.has(normalizeText(tag))

    )) return false;

  }


  if (

    filters.dateFrom !== null ||

    filters.dateTo !== null

  ) {

    const date = getDateKey(

      image[filters.dateField]

    );

    if (!date) return false;

    if (

      filters.dateFrom !== null &&

      date < filters.dateFrom

    ) return false;

    if (

      filters.dateTo !== null &&

      date > filters.dateTo

    ) return false;

  }


  if (!matchesNumericRange(

    image.size,

    filters.minSize,

    filters.maxSize

  )) return false;


  if (!matchesNumericRange(

    image.width,

    filters.minWidth,

    filters.maxWidth

  )) return false;


  if (!matchesNumericRange(

    image.height,

    filters.minHeight,

    filters.maxHeight

  )) return false;


  if (!matchesBoolean(

    image.hasAlpha,

    filters.hasAlpha

  )) return false;


  if (!matchesBoolean(

    image.favorite === true,

    filters.favorite

  )) return false;


  if (!matchesBoolean(

    (image.bindings ?? []).length > 0,

    filters.hasBindings

  )) return false;


  if (!matchesBoolean(

    (image.publications ?? []).length > 0,

    filters.hasPublications

  )) return false;


  if (

    filters.visibility !== null &&

    image.visibility !== filters.visibility

  ) return false;

  return true;

}


export function createImagePredicate({

  query = "",

  filters = {},

  folderIndex = createFolderIndex(),

  publicURLs = new Map()

} = {}) {

  const tokens = tokenizeQuery(query);

  const effective = validateFilters(filters);

  const allowedFolders = effective.folderId === null

    ? null

    : effective.includeDescendants

      ? folderIndex.getDescendants(effective.folderId)

      : new Set([effective.folderId]);

  return image => {

    if (!matchesPreparedFilters(

      image,

      effective,

      allowedFolders

    )) return false;

    return matchesQuery(

      image,

      tokens,

      folderIndex,

      {

        publicURL: publicURLs.get(image.id) ?? null

      }

    );

  };

}


// ==================================================
// 09. STABLE SORTING
// ==================================================

function getSortValue(image, key, manualIndex) {

  switch (key) {

    case "name":

      return image.name ?? null;

    case "createdAt":

    case "updatedAt": {

      const value = Date.parse(image[key]);

      return Number.isFinite(value)

        ? value

        : null;

    }

    case "size":

      return finiteNumber(image.size);

    case "format":

      return image.format ?? null;

    case "manual":

      return manualIndex.get(image.id) ?? null;

    default:

      return null;

  }

}


function compareValues(first, second, direction) {

  if (first == null && second == null) return 0;

  // Missing metadata remains last in both directions.

  if (first == null) return 1;

  if (second == null) return -1;

  const result =

    typeof first === "number" &&

    typeof second === "number"

      ? first - second

      : collator.compare(

          String(first),

          String(second)

        );

  return direction === "asc"

    ? result

    : -result;

}


export function sortImages(images, {

  sortBy = "createdAt",

  sortDirection = "desc",

  manualOrder = []

} = {}) {

  const manualIndex = new Map(

    manualOrder.map((id, index) => [id, index])

  );

  if (!manualIndex.size) {

    images.forEach((image, index) => {

      manualIndex.set(image.id, index);

    });

  }

  return images

    .map((image, index) => ({

      image,

      index,

      value: getSortValue(

        image,

        sortBy,

        manualIndex

      )

    }))

    .sort((first, second) => {

      const result = compareValues(

        first.value,

        second.value,

        sortDirection

      );

      if (result !== 0) return result;

      return first.index - second.index;

    })

    .map(item => item.image);

}


// ==================================================
// 10. GROUPING
// ==================================================

function resolveGroup(image, groupBy, folderIndex) {

  switch (groupBy) {

    case "folder":

      return {

        key: image.folderId ?? "unfiled",

        label: folderIndex.getPathLabel(

          image.folderId

        )

      };

    case "date": {

      const key = getDateKey(image.createdAt);

      return {

        key: key ?? "unknown",

        label: key

          ? key.split("-").reverse().join(".")

          : "Без даты"

      };

    }

    case "format":

      return {

        key: image.format ?? "unknown",

        label: image.format ?? "Неизвестный формат"

      };

    case "status":

      return {

        key: getImageStatus(image),

        label: getStatusLabel(image)

      };

    default:

      return {

        key: "all",

        label: null

      };

  }

}


export function groupImages(images, {

  groupBy = "none",

  folderIndex = createFolderIndex()

} = {}) {

  const groups = new Map();

  for (const image of images) {

    const descriptor = resolveGroup(

      image,

      groupBy,

      folderIndex

    );

    if (!groups.has(descriptor.key)) {

      groups.set(descriptor.key, {

        ...descriptor,

        items: [],

        size: 0

      });

    }

    const group = groups.get(descriptor.key);

    group.items.push(image);

    group.size += finiteNumber(image.size) ?? 0;

  }

  return [...groups.values()].map(group => ({

    ...group,

    count: group.items.length,

    ids: group.items.map(image => image.id)

  }));

}


// ==================================================
// 11. COMPLETE COLLECTION QUERY
// ==================================================

export function buildCollection(images = [], {

  folders = [],

  query = "",

  filters = {},

  presentation = {},

  publicURLs = new Map(),

  manualOrder = [],

  favoritesOnly = false,

  folderId = undefined,

  includeDescendants = false,

  archived = false

} = {}) {

  if (!Array.isArray(images)) {

    throw new TypeError(

      "Некорректная коллекция изображений."

    );

  }

  const folderIndex = createFolderIndex(folders);

  const preferences = normalizePresentation(

    presentation

  );

  const predicate = createImagePredicate({

    query,

    filters,

    folderIndex,

    publicURLs

  });

  const allowedFolders = folderId === undefined

    ? null

    : includeDescendants && folderId !== null

      ? folderIndex.getDescendants(folderId)

      : new Set([folderId]);

  const known = new Set();

  const selected = [];

  for (const image of images) {

    if (!image?.id || known.has(image.id)) {

      continue;

    }

    if (

      image.state !== (

        archived ? "archived" : "active"

      )

    ) continue;

    if (

      allowedFolders &&

      !allowedFolders.has(image.folderId ?? null)

    ) continue;

    if (

      favoritesOnly &&

      image.favorite !== true

    ) continue;

    if (!predicate(image)) continue;

    known.add(image.id);

    selected.push(image);

  }

  const sorted = sortImages(selected, {

    sortBy: preferences.sortBy,

    sortDirection: preferences.sortDirection,

    manualOrder

  });

  const groups = groupImages(sorted, {

    groupBy: preferences.groupBy,

    folderIndex

  });

  // The flattened group order is also the order
  // used by range selection and the Viewer.

  const items = groups.flatMap(group => group.items);

  const ids = items.map(image => image.id);

  return {

    version: GALLERY_QUERY_VERSION,

    total: items.length,

    items,

    ids,

    groups,

    preferences,

    filters: normalizeFilters(filters),

    query: String(query ?? ""),

    activeFilterCount:

      getActiveFilterKeys(filters).length

  };

}


// ==================================================
// 12. PAGINATION
// ==================================================

export function getCollectionPage(collection, {

  offset = 0,

  limit = 60

} = {}) {

  if (

    !Number.isSafeInteger(offset) ||

    offset < 0 ||

    !Number.isSafeInteger(limit) ||

    limit < 1 ||

    limit > 500

  ) {

    throw new Error(

      "Некорректные параметры страницы."

    );

  }

  const items = collection.items.slice(

    offset,

    offset + limit

  );

  return {

    items,

    total: collection.total,

    offset,

    limit,

    hasMore:

      offset + items.length < collection.total,

    ids: items.map(image => image.id)

  };

}


// ==================================================
// 13. COLLECTION SELECTION
// ==================================================

export function getOrderedSelection(

  orderedIds,

  selectedIds

) {

  const selected = new Set(selectedIds);

  return [...new Set(orderedIds)]

    .filter(id => selected.has(id));

}


export function getRangeIds(

  orderedIds,

  anchorId,

  targetId

) {

  const ids = [...new Set(orderedIds)];

  const target = ids.indexOf(targetId);

  if (target === -1) return [];

  const anchor = ids.indexOf(anchorId);

  if (anchor === -1) return [targetId];

  return ids.slice(

    Math.min(anchor, target),

    Math.max(anchor, target) + 1

  );

}


// ==================================================
// 14. VIEWER NAVIGATION
// ==================================================

export function getAdjacentMedia(

  orderedIds,

  currentId

) {

  const ids = [...new Set(orderedIds)];

  const index = ids.indexOf(currentId);

  return {

    index,

    total: ids.length,

    previous: index > 0

      ? ids[index - 1]

      : null,

    next: index >= 0 && index < ids.length - 1

      ? ids[index + 1]

      : null,

    first: ids[0] ?? null,

    last: ids.at(-1) ?? null

  };

}


// ==================================================
// 15. LIST COLUMN VALUES
// ==================================================

export function getColumnValue(image, columnId) {

  switch (columnId) {

    case "name":

      return image.name ?? "Без названия";

    case "size":

      return formatBytes(image.size);

    case "createdAt":

      return formatDate(image.createdAt);

    case "updatedAt":

      return formatDate(image.updatedAt);

    case "format":

      return image.format ?? "—";

    case "resolution":

      return formatResolution(image);

    case "originalName":

      return image.originalName ?? "—";

    case "tags":

      return image.tags?.length

        ? image.tags.join(", ")

        : "—";

    case "status":

      return getStatusLabel(image);

    case "bindings":

      return String(image.bindings?.length ?? 0);

    case "publications":

      return String(image.publications?.length ?? 0);

    default:

      return "";

  }

}


// ==================================================
// 16. PUBLIC INTERFACE
// ==================================================

export default Object.freeze({

  version: GALLERY_QUERY_VERSION,

  sortOptions: SORT_OPTIONS,

  groupOptions: GROUP_OPTIONS,

  columnOptions: COLUMN_OPTIONS,

  defaultColumns: DEFAULT_COLUMNS,

  rowHeights: ROW_HEIGHTS,

  statusLabels: STATUS_LABELS,

  normalizeText,

  formatBytes,

  formatDate,

  formatResolution,

  getImageStatus,

  getStatusLabel,

  createFolderIndex,

  normalizePresentation,

  normalizeColumns,

  normalizeColumnWidths,

  createEmptyFilters,

  normalizeFilters,

  validateFilters,

  getActiveFilterKeys,

  tokenizeQuery,

  matchesQuery,

  createImagePredicate,

  sortImages,

  groupImages,

  buildCollection,

  getCollectionPage,

  getOrderedSelection,

  getRangeIds,

  getAdjacentMedia,

  getColumnValue

});
