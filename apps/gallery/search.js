
// ==================================================
// DUAL. — Gallery Search
// Version 1.0.0
// ==================================================

import {
  createElement,
  createIcon
} from "../../ui/dom.js";

import {
  createMediaCollection
} from "./collections.js";

import {
  createMediaActionButton
} from "./media-actions.js";

import {
  STATUS_LABELS,
  createEmptyFilters,
  normalizeFilters,
  validateFilters,
  getActiveFilterKeys,
  createFolderIndex,
  formatBytes
} from "./query.js";

export const GALLERY_SEARCH_VERSION = "1.0.0";

const SEARCH_DELAY = 280;

const FORMATS = Object.freeze([
  "PNG",
  "JPEG",
  "WEBP",
  "GIF",
  "AVIF"
]);

const FILTER_LABELS = Object.freeze({

  formats: "Формат",

  statuses: "Состояние",

  tags: "Теги",

  folderId: "Папка",

  dateFrom: "Дата от",

  dateTo: "Дата до",

  minSize: "Размер от",

  maxSize: "Размер до",

  minWidth: "Ширина от",

  maxWidth: "Ширина до",

  minHeight: "Высота от",

  maxHeight: "Высота до",

  hasAlpha: "Прозрачность",

  favorite: "Избранное",

  hasBindings: "Связи",

  hasPublications: "Публикации",

  visibility: "Видимость"

});


// ==================================================
// 01. SHARED UTILITIES
// ==================================================

function text(tag, className, value) {

  return createElement(tag, {

    className,

    text: String(value ?? "")

  });

}


function button(

  label,

  icon,

  onClick,

  className = "gallery-icon-button"

) {

  return createMediaActionButton({

    label,

    icon,

    className,

    onClick

  });

}


function createField(label, control) {

  const field = createElement("label", {

    className: "gallery-field"

  });

  field.append(

    text(

      "span",

      "gallery-field-label",

      label

    ),

    control

  );

  return field;

}


function createOption(value, label) {

  const option = text(

    "option",

    "",

    label

  );

  option.value = String(value);

  return option;

}


function createSelect(

  options,

  value,

  onChange

) {

  const select = createElement("select", {

    className: "gallery-select"

  });

  for (const option of options) {

    select.append(

      createOption(

        option.value,

        option.label

      )

    );

  }

  select.value = String(value ?? "");

  select.addEventListener(

    "change",

    () => onChange(select.value)

  );

  return select;

}


function createInput({

  type = "text",

  value = "",

  placeholder = "",

  minimum = null,

  maximum = null,

  step = null,

  onInput = null

} = {}) {

  const input = createElement("input", {

    className: "gallery-input",

    attributes: {

      type,

      placeholder,

      autocomplete: "off"

    }

  });

  input.value = String(value ?? "");

  if (minimum !== null) {

    input.min = String(minimum);

  }

  if (maximum !== null) {

    input.max = String(maximum);

  }

  if (step !== null) {

    input.step = String(step);

  }

  if (typeof onInput === "function") {

    input.addEventListener(

      "input",

      () => onInput(input.value)

    );

  }

  return input;

}


function parseNumber(value, multiplier = 1) {

  if (String(value).trim() === "") {

    return null;

  }

  const number = Number(value);

  return Number.isFinite(number) && number >= 0

    ? number * multiplier

    : null;

}


function parseTags(value) {

  return [

    ...new Set(

      String(value ?? "")

        .split(/[,\n]+/)

        .map(tag => tag.trim())

        .filter(Boolean)

    )

  ];

}


function isEditableTarget(target) {

  return target instanceof HTMLElement &&

    (

      target.matches(

        "input, textarea, select"

      ) ||

      target.isContentEditable

    );

}


// ==================================================
// 02. SEARCH CONTROLLER
// ==================================================

export function createGallerySearch(context) {

  const {

    profileId,

    navigation,

    data,

    signal

  } = context;

  const routeFolderId =

    navigation.parameters.folderId ?? null;

  const initialState = context.getState();

  let query = String(

    initialState.searchQuery ??

    navigation.parameters.query ??

    ""

  ).slice(0, 2000);

  let filters = normalizeFilters(

    initialState.searchFilters ?? {}

  );

  // A folder-scoped search uses the same
  // filter model as a global search.

  if (

    routeFolderId &&

    !filters.folderId

  ) {

    filters.folderId = routeFolderId;

  }

  let draft = structuredClone(filters);

  let disposed = false;

  let visible = context.isVisible();

  let filtersOpen = false;

  let searchTimer = null;

  let searchGeneration = 0;

  let pending = false;

  let completed = false;

  let searchError = null;

  let collection = null;

  let lastAppliedKey = null;

  const library = data.getLibrary(profileId);

  let folderIndex = createFolderIndex(

    library.folders

  );


  // ================================================
  // 03. STATE GUARDS
  // ================================================

  function isCurrent() {

    return (

      !disposed &&

      !signal.aborted &&

      context.isCurrent()

    );

  }

  function canInteract() {

    return (

      isCurrent() &&

      visible &&

      context.isVisible()

    );

  }

  function reportError(error) {

    if (

      !isCurrent() ||

      error?.name === "AbortError"

    ) return;

    context.reportError(error);

  }


  // ================================================
  // 04. ROOT AND HEADING
  // ================================================

  const root = createElement("section", {

    className:

      "gallery-screen gallery-search-screen",

    attributes: {

      "aria-label": "Поиск изображений"

    }

  });

  const heading = createElement("header", {

    className:

      "gallery-screen-heading-row gallery-search-heading"

  });

  heading.append(

    button(

      "Назад",

      "arrow-left",

      () => context.goBack(),

      "gallery-back-button"

    ),

    text(

      "h1",

      "gallery-screen-title",

      "Поиск"

    )

  );

  root.append(heading);


  // ================================================
  // 05. SEARCH BAR
  // ================================================

  const searchForm = createElement("form", {

    className: "gallery-search-form",

    attributes: {

      role: "search"

    }

  });

  const searchField = createElement("div", {

    className: "gallery-search-field"

  });

  const searchIcon = createIcon(

    "search",

    { size: 19 }

  );

  const searchInput = createElement("input", {

    className: "gallery-search-input",

    attributes: {

      type: "search",

      placeholder: "Поиск изображений",

      autocomplete: "off",

      maxlength: "2000",

      spellcheck: "false",

      "aria-label": "Поиск изображений"

    }

  });

  searchInput.value = query;

  const clearQueryButton = button(

    "Очистить запрос",

    "close",

    () => {

      if (!canInteract()) return;

      searchInput.value = "";

      query = "";

      synchronizeSearchBar();

      void applySearch({

        immediate: true

      });

      searchInput.focus();

    },

    "gallery-icon-button gallery-search-clear"

  );

  const filterButton = button(

    "Фильтры",

    "sliders",

    () => toggleFilters(),

    "gallery-icon-button gallery-search-filter-button"

  );

  filterButton.setAttribute(

    "aria-expanded",

    "false"

  );

  const filterCount = text(

    "span",

    "gallery-search-filter-count",

    ""

  );

  filterCount.hidden = true;

  filterButton.append(filterCount);

  searchField.append(

    searchIcon,

    searchInput,

    clearQueryButton

  );

  searchForm.append(

    searchField,

    filterButton

  );

  root.append(searchForm);


  // ================================================
  // 06. SEARCH SCOPE
  // ================================================

  const scopeBar = createElement("div", {

    className: "gallery-search-scope"

  });

  const scopeLabel = text(

    "span",

    "gallery-search-scope-label",

    "Искать в:"

  );

  const scopeSelect = createSelect(

    [],

    "",

    value => {

      if (!canInteract()) return;

      filters = {

        ...filters,

        folderId: value || null

      };

      draft = structuredClone(filters);

      synchronizeScope();

      renderChips();

      if (filtersOpen) {

        renderFilters();

      }

      void applySearch({

        immediate: true

      });

    }

  );

  scopeSelect.classList.add(

    "gallery-search-scope-select"

  );

  scopeSelect.setAttribute(

    "aria-label",

    "Область поиска"

  );

  const descendantLabel = createElement("label", {

    className: "gallery-checkbox gallery-search-descendants"

  });

  const descendantInput = createElement("input", {

    attributes: {

      type: "checkbox"

    }

  });

  descendantInput.addEventListener(

    "change",

    () => {

      if (!canInteract()) return;

      filters = {

        ...filters,

        includeDescendants:

          descendantInput.checked

      };

      draft = structuredClone(filters);

      if (filtersOpen) {

        renderFilters();

      }

      void applySearch({

        immediate: true

      });

    }

  );

  descendantLabel.append(

    descendantInput,

    text(

      "span",

      "",

      "Включая вложенные папки"

    )

  );

  scopeBar.append(

    scopeLabel,

    scopeSelect,

    descendantLabel

  );

  root.append(scopeBar);


  // ================================================
  // 07. FILTER PANEL
  // ================================================

  const filterPanel = createElement("section", {

    className: "gallery-search-filters",

    attributes: {

      "aria-label": "Расширенные фильтры"

    }

  });

  filterPanel.hidden = true;

  const filterError = text(

    "p",

    "gallery-dialog-error",

    ""

  );

  filterError.hidden = true;

  filterError.setAttribute(

    "role",

    "alert"

  );

  root.append(filterPanel);


  // ================================================
  // 08. ACTIVE FILTER CHIPS
  // ================================================

  const chips = createElement("div", {

    className: "gallery-search-chips",

    attributes: {

      "aria-label": "Активные фильтры"

    }

  });

  chips.hidden = true;

  root.append(chips);


  // ================================================
  // 09. SEARCH STATUS
  // ================================================

  const searchStatus = text(

    "p",

    "gallery-search-status",

    ""

  );

  searchStatus.hidden = true;

  searchStatus.setAttribute(

    "role",

    "status"

  );

  searchStatus.setAttribute(

    "aria-live",

    "polite"

  );

  root.append(searchStatus);


  // ================================================
  // 10. SHARED RESULTS COLLECTION
  // ================================================

  // The search scope belongs to the filter model.
  // Remove the fixed route folder constraint so
  // the user can switch to the entire library.

  const collectionContext = Object.freeze({

    ...context,

    navigation: {

      ...navigation,

      parameters: {

        ...navigation.parameters,

        folderId: undefined

      }

    }

  });

  collection = createMediaCollection(

    collectionContext,

    {

      embedded: true,

      query,

      filters,

      includeDescendants: false

    }

  );

  const results = createElement("section", {

    className: "gallery-search-results",

    attributes: {

      "aria-label": "Результаты поиска"

    }

  });

  results.append(collection.element);

  root.append(results);


  // ================================================
  // 11. SCOPE SYNCHRONIZATION
  // ================================================

  function refreshFolderIndex() {

    const folders =

      data.getLibrary(profileId).folders;

    folderIndex = createFolderIndex(folders);

    return folders;

  }

  function synchronizeScope() {

    const folders = refreshFolderIndex();

    const options = folders.map(folder => ({

      id: folder.id,

      label:

        folderIndex.getPathLabel(folder.id)

    })).sort((first, second) =>

      first.label.localeCompare(

        second.label,

        "ru-RU",

        {

          numeric: true,

          sensitivity: "base"

        }

      )

    );

    scopeSelect.replaceChildren(

      createOption(

        "",

        "Вся медиатека"

      )

    );

    for (const option of options) {

      scopeSelect.append(

        createOption(

          option.id,

          option.label

        )

      );

    }

    if (

      filters.folderId &&

      !folderIndex.getFolder(filters.folderId)

    ) {

      scopeSelect.append(

        createOption(

          filters.folderId,

          "Недоступная папка"

        )

      );

    }

    scopeSelect.value =

      filters.folderId ?? "";

    descendantLabel.hidden =

      filters.folderId === null;

    descendantInput.checked =

      filters.includeDescendants;

  }


  // ================================================
  // 12. ACTIVE FILTER LABELS
  // ================================================

  function describeFilter(key, value) {

    switch (key) {

      case "formats":

        return value.join(", ");

      case "statuses":

        return value.map(

          status =>

            STATUS_LABELS[status] ?? status

        ).join(", ");

      case "tags":

        return `Теги: ${value.join(", ")}`;

      case "folderId":

        return folderIndex.getPathLabel(value);

      case "dateFrom":

      case "dateTo":

        return (

          `${FILTER_LABELS[key]}: ` +

          value.split("-").reverse().join(".")

        );

      case "minSize":

      case "maxSize":

        return (

          `${FILTER_LABELS[key]}: ` +

          formatBytes(value)

        );

      case "minWidth":

      case "maxWidth":

      case "minHeight":

      case "maxHeight":

        return `${FILTER_LABELS[key]}: ${value} px`;

      case "hasAlpha":

        return value

          ? "С прозрачностью"

          : "Без прозрачности";

      case "favorite":

        return value

          ? "Избранное"

          : "Не в избранном";

      case "hasBindings":

        return value

          ? "Со связями"

          : "Без связей";

      case "hasPublications":

        return value

          ? "С публикациями"

          : "Без публикаций";

      case "visibility":

        return value === "public"

          ? "Публичные"

          : "Приватные";

      default:

        return String(value);

    }

  }

  function removeFilter(key) {

    if (!canInteract()) return;

    const defaults = createEmptyFilters();

    filters = {

      ...filters,

      [key]: defaults[key]

    };

    draft = structuredClone(filters);

    synchronizeScope();

    renderChips();

    if (filtersOpen) {

      renderFilters();

    }

    void applySearch({

      immediate: true

    });

  }

  function resetFilters({

    preserveFolder = false

  } = {}) {

    if (!canInteract()) return;

    const next = createEmptyFilters();

    if (preserveFolder) {

      next.folderId = filters.folderId;

      next.includeDescendants =

        filters.includeDescendants;

    }

    filters = next;

    draft = structuredClone(filters);

    synchronizeScope();

    renderChips();

    if (filtersOpen) {

      renderFilters();

    }

    void applySearch({

      immediate: true

    });

  }

  function renderChips() {

    chips.replaceChildren();

    const keys = getActiveFilterKeys(filters);

    for (const key of keys) {

      const control = button(

        describeFilter(key, filters[key]),

        "close",

        () => removeFilter(key),

        "gallery-search-chip"

      );

      control.setAttribute(

        "aria-label",

        `Убрать фильтр: ${FILTER_LABELS[key] ?? key}`

      );

      chips.append(control);

    }

    if (keys.length > 1) {

      chips.append(

        button(

          "Сбросить всё",

          null,

          () => resetFilters(),

          "gallery-text-button"

        )

      );

    }

    chips.hidden = keys.length === 0;

    filterCount.hidden = keys.length === 0;

    filterCount.textContent = String(keys.length);

    filterButton.setAttribute(

      "aria-label",

      keys.length

        ? `Фильтры: ${keys.length}`

        : "Фильтры"

    );

  }


  // ================================================
  // 13. FILTER DRAFT MODEL
  // ================================================

  function updateDraft(key, value) {

    draft = {

      ...draft,

      [key]: value

    };

    filterError.hidden = true;

    filterError.textContent = "";

  }

  function createFilterSection(title) {

    const section = createElement("section", {

      className: "gallery-search-filter-section"

    });

    section.append(

      text(

        "h3",

        "gallery-search-filter-title",

        title

      )

    );

    return section;

  }

  function createChoiceGroup({

    label,

    values,

    selected,

    onChange

  }) {

    const group = createElement("div", {

      className: "gallery-search-choice-group"

    });

    group.append(

      text(

        "span",

        "gallery-field-label",

        label

      )

    );

    const choices = createElement("div", {

      className: "gallery-search-choices"

    });

    const current = new Set(selected);

    for (const item of values) {

      const control = createMediaActionButton({

        label: item.label,

        pressed: current.has(item.value),

        className: "gallery-search-choice",

        onClick: () => {

          if (current.has(item.value)) {

            current.delete(item.value);

          } else {

            current.add(item.value);

          }

          control.setAttribute(

            "aria-pressed",

            String(current.has(item.value))

          );

          onChange([...current]);

        }

      });

      choices.append(control);

    }

    group.append(choices);

    return group;

  }

  function createBooleanField(

    label,

    key,

    positive = "Да",

    negative = "Нет"

  ) {

    const select = createSelect(

      [

        { value: "", label: "Любое" },

        { value: "true", label: positive },

        { value: "false", label: negative }

      ],

      draft[key] === null

        ? ""

        : String(draft[key]),

      value => updateDraft(

        key,

        value === ""

          ? null

          : value === "true"

      )

    );

    return createField(label, select);

  }

  function createNumericRange({

    label,

    minimumKey,

    maximumKey,

    multiplier = 1,

    step = "1",

    unit = ""

  }) {

    const group = createElement("div", {

      className: "gallery-search-range"

    });

    group.append(

      text(

        "span",

        "gallery-field-label",

        unit ? `${label}, ${unit}` : label

      )

    );

    const controls = createElement("div", {

      className: "gallery-search-range-controls"

    });

    const minimum = createInput({

      type: "number",

      minimum: 0,

      step,

      placeholder: "От",

      value:

        draft[minimumKey] === null

          ? ""

          : draft[minimumKey] / multiplier,

      onInput: value => updateDraft(

        minimumKey,

        parseNumber(value, multiplier)

      )

    });

    const maximum = createInput({

      type: "number",

      minimum: 0,

      step,

      placeholder: "До",

      value:

        draft[maximumKey] === null

          ? ""

          : draft[maximumKey] / multiplier,

      onInput: value => updateDraft(

        maximumKey,

        parseNumber(value, multiplier)

      )

    });

    minimum.setAttribute(

      "aria-label",

      `${label}: от`

    );

    maximum.setAttribute(

      "aria-label",

      `${label}: до`

    );

    controls.append(

      minimum,

      text(

        "span",

        "gallery-search-range-separator",

        "—"

      ),

      maximum

    );

    group.append(controls);

    return group;

  }


  // ================================================
  // 14. FILE FILTERS
  // ================================================

  function renderFileFilters() {

    const section = createFilterSection(

      "Изображение"

    );

    section.append(

      createChoiceGroup({

        label: "Формат",

        values: FORMATS.map(format => ({

          value: format,

          label: format

        })),

        selected: draft.formats,

        onChange: value =>

          updateDraft("formats", value)

      })

    );

    const grid = createElement("div", {

      className: "gallery-search-filter-grid"

    });

    grid.append(

      createBooleanField(

        "Прозрачность",

        "hasAlpha",

        "С прозрачностью",

        "Без прозрачности"

      ),

      createNumericRange({

        label: "Размер файла",

        minimumKey: "minSize",

        maximumKey: "maxSize",

        multiplier: 1024 * 1024,

        step: "any",

        unit: "МБ"

      }),

      createNumericRange({

        label: "Ширина",

        minimumKey: "minWidth",

        maximumKey: "maxWidth",

        unit: "px"

      }),

      createNumericRange({

        label: "Высота",

        minimumKey: "minHeight",

        maximumKey: "maxHeight",

        unit: "px"

      })

    );

    section.append(grid);

    return section;

  }


  // ================================================
  // 15. DATE FILTERS
  // ================================================

  function renderDateFilters() {

    const section = createFilterSection(

      "Дата"

    );

    const dateField = createSelect(

      [

        {

          value: "createdAt",

          label: "Дата добавления"

        },

        {

          value: "updatedAt",

          label: "Дата изменения"

        }

      ],

      draft.dateField,

      value => updateDraft(

        "dateField",

        value

      )

    );

    section.append(

      createField(

        "Тип даты",

        dateField

      )

    );

    const grid = createElement("div", {

      className: "gallery-search-filter-grid"

    });

    grid.append(

      createField(

        "От",

        createInput({

          type: "date",

          value: draft.dateFrom,

          onInput: value => updateDraft(

            "dateFrom",

            value || null

          )

        })

      ),

      createField(

        "До",

        createInput({

          type: "date",

          value: draft.dateTo,

          onInput: value => updateDraft(

            "dateTo",

            value || null

          )

        })

      )

    );

    section.append(grid);

    return section;

  }


  // ================================================
  // 16. ORGANIZATION FILTERS
  // ================================================

  function renderOrganizationFilters() {

    const section = createFilterSection(

      "Организация"

    );

    const tagInput = createInput({

      value: draft.tags.join(", "),

      placeholder: "Теги через запятую",

      onInput: value => updateDraft(

        "tags",

        parseTags(value)

      )

    });

    const availableTags = [

      ...new Set(

        data.getLibrary(profileId)

          .images

          .flatMap(image => image.tags ?? [])

      )

    ].sort((first, second) =>

      first.localeCompare(second, "ru-RU")

    );

    const tagList = createElement("datalist");

    tagList.id =

      `gallery-search-tags-${crypto.randomUUID()}`;

    for (const tag of availableTags) {

      tagList.append(

        createOption(tag, tag)

      );

    }

    tagInput.setAttribute(

      "list",

      tagList.id

    );

    section.append(

      createField(

        "Теги",

        tagInput

      ),

      tagList,

      text(

        "p",

        "gallery-field-description",

        "Изображение должно содержать все указанные теги."

      )

    );

    const grid = createElement("div", {

      className: "gallery-search-filter-grid"

    });

    grid.append(

      createBooleanField(

        "Избранное",

        "favorite",

        "В избранном",

        "Не в избранном"

      ),

      createBooleanField(

        "Связи с приложениями",

        "hasBindings",

        "Есть связи",

        "Нет связей"

      ),

      createBooleanField(

        "Места публикации",

        "hasPublications",

        "Есть публикации",

        "Нет публикаций"

      )

    );

    section.append(grid);

    return section;

  }


  // ================================================
  // 17. PUBLICATION FILTERS
  // ================================================

  function renderPublicationFilters() {

    const section = createFilterSection(

      "Хостинг"

    );

    const visibility = createSelect(

      [

        {

          value: "",

          label: "Любая"

        },

        {

          value: "public",

          label: "Публичные"

        },

        {

          value: "private",

          label: "Приватные"

        }

      ],

      draft.visibility ?? "",

      value => updateDraft(

        "visibility",

        value || null

      )

    );

    section.append(

      createField(

        "Видимость",

        visibility

      ),

      createChoiceGroup({

        label: "Состояние",

        values: Object.entries(

          STATUS_LABELS

        ).map(([value, label]) => ({

          value,

          label

        })),

        selected: draft.statuses,

        onChange: value =>

          updateDraft("statuses", value)

      })

    );

    return section;

  }


  // ================================================
  // 18. COMPLETE FILTER PANEL
  // ================================================

  function renderFilters() {

    if (!isCurrent()) return;

    filterPanel.replaceChildren();

    filterPanel.hidden = !filtersOpen;

    filterButton.setAttribute(

      "aria-expanded",

      String(filtersOpen)

    );

    if (!filtersOpen) return;

    const header = createElement("header", {

      className: "gallery-search-filters-header"

    });

    header.append(

      text(

        "h2",

        "gallery-search-filters-title",

        "Фильтры"

      ),

      button(

        "Закрыть фильтры",

        "close",

        () => closeFilters(),

        "gallery-icon-button"

      )

    );

    const body = createElement("div", {

      className: "gallery-search-filters-body"

    });

    body.append(

      renderFileFilters(),

      renderDateFilters(),

      renderOrganizationFilters(),

      renderPublicationFilters()

    );

    const footer = createElement("footer", {

      className: "gallery-search-filters-footer"

    });

    footer.append(

      button(

        "Сбросить",

        null,

        () => {

          const next = createEmptyFilters();

          next.folderId = filters.folderId;

          next.includeDescendants =

            filters.includeDescendants;

          draft = next;

          renderFilters();

        },

        "gallery-text-button"

      ),

      button(

        "Отмена",

        null,

        () => closeFilters(),

        "gallery-secondary-button"

      ),

      button(

        "Применить",

        null,

        () => void applyDraft(),

        "gallery-primary-button"

      )

    );

    filterError.hidden = true;

    filterError.textContent = "";

    filterPanel.append(

      header,

      body,

      filterError,

      footer

    );

  }

  function openFilters() {

    if (!canInteract()) return false;

    draft = structuredClone(filters);

    filtersOpen = true;

    collection.closePresentationMenu();

    renderFilters();

    return true;

  }

  function closeFilters({

    restoreFocus = false

  } = {}) {

    if (!filtersOpen) return false;

    filtersOpen = false;

    draft = structuredClone(filters);

    renderFilters();

    if (restoreFocus) {

      filterButton.focus({

        preventScroll: true

      });

    }

    return true;

  }

  function toggleFilters() {

    return filtersOpen

      ? closeFilters()

      : openFilters();

  }

  async function applyDraft() {

    if (!canInteract()) return;

    try {

      for (const input of

        filterPanel.querySelectorAll("input")

      ) {

        if (!input.checkValidity()) {

          input.reportValidity();

          return;

        }

      }

      const next = validateFilters(draft);

      if (

        next.tags.length > 100 ||

        next.tags.some(tag => tag.length > 60)

      ) {

        throw new Error(

          "Допустимо до 100 тегов длиной не более 60 символов."

        );

      }

      filters = next;

      closeFilters();

      synchronizeScope();

      renderChips();

      await applySearch({

        immediate: true

      });

    } catch (error) {

      filterError.textContent =

        error?.message ||

        "Проверьте значения фильтров.";

      filterError.hidden = false;

    }

  }


  // ================================================
  // 19. SEARCH STATE
  // ================================================

  function synchronizeSearchBar() {

    clearQueryButton.hidden =

      searchInput.value.length === 0;

    root.dataset.searchPending =

      String(pending);

    searchForm.setAttribute(

      "aria-busy",

      String(pending)

    );

  }

  function synchronizeSearchState() {

    if (!isCurrent() || !visible) return;

    context.setSearchState({

      query,

      filters: structuredClone(filters)

    });

  }

  function setStatus(message = "") {

    searchStatus.textContent = message;

    searchStatus.hidden = !message;

  }

  function clearSearchTimer() {

    if (searchTimer !== null) {

      clearTimeout(searchTimer);

      searchTimer = null;

    }

  }

  function getSearchKey() {

    return JSON.stringify([

      query,

      filters

    ]);

  }


  // ================================================
  // 20. EXECUTE SEARCH
  // ================================================

  async function executeSearch({

    force = false

  } = {}) {

    if (!isCurrent()) return null;

    clearSearchTimer();

    const key = getSearchKey();

    if (

      !force &&

      completed &&

      !pending &&

      lastAppliedKey === key

    ) {

      return collection.getCollection();

    }

    const expected = ++searchGeneration;

    const currentQuery = query;

    const currentFilters =

      structuredClone(filters);

    pending = true;

    searchError = null;

    setStatus("Поиск…");

    synchronizeSearchBar();

    try {

      const result = await collection.setQuery(

        currentQuery,

        currentFilters

      );

      if (

        !isCurrent() ||

        expected !== searchGeneration

      ) return null;

      if (!result) {

        throw new Error(

          "Не удалось обновить результаты поиска."

        );

      }

      lastAppliedKey = key;

      completed = true;

      if (result.searchComplete === false) {

        setStatus(

          "Часть публичных ссылок недоступна для поиска."

        );

      } else {

        setStatus();

      }

      return result;

    } catch (error) {

      if (

        isCurrent() &&

        expected === searchGeneration &&

        error?.name !== "AbortError"

      ) {

        searchError =

          error?.message ||

          "Не удалось выполнить поиск.";

        setStatus(searchError);

      }

      return null;

    } finally {

      if (expected === searchGeneration) {

        pending = false;

        synchronizeSearchBar();

      }

    }

  }

  function applySearch({

    immediate = false,

    force = false

  } = {}) {

    if (!isCurrent()) {

      return Promise.resolve(null);

    }

    clearSearchTimer();

    synchronizeSearchState();

    if (immediate) {

      return executeSearch({ force });

    }

    searchTimer = setTimeout(() => {

      searchTimer = null;

      if (

        !isCurrent() ||

        !visible

      ) return;

      void executeSearch({ force });

    }, SEARCH_DELAY);

    return Promise.resolve(null);

  }


  // ================================================
  // 21. SEARCH INPUT EVENTS
  // ================================================

  let composing = false;

  function updateQuery() {

    query = searchInput.value.slice(0, 2000);

    synchronizeSearchBar();

    if (!composing) {

      void applySearch();

    }

  }

  searchInput.addEventListener(

    "compositionstart",

    () => {

      composing = true;

      clearSearchTimer();

    }

  );

  searchInput.addEventListener(

    "compositionend",

    () => {

      composing = false;

      updateQuery();

    }

  );

  searchInput.addEventListener(

    "input",

    updateQuery

  );

  searchForm.addEventListener(

    "submit",

    event => {

      event.preventDefault();

      if (!canInteract() || composing) return;

      query = searchInput.value.trim();

      searchInput.value = query;

      synchronizeSearchBar();

      void applySearch({

        immediate: true,

        force: true

      });

    }

  );


  // ================================================
  // 22. KEYBOARD SHORTCUTS
  // ================================================

  function handleKeyboard(event) {

    if (

      !canInteract() ||

      event.defaultPrevented ||

      event.isComposing

    ) return;

    const modifier =

      event.metaKey ||

      event.ctrlKey;

    if (

      modifier &&

      event.key.toLowerCase() === "f"

    ) {

      event.preventDefault();

      event.stopPropagation();

      searchInput.focus();

      searchInput.select();

      return;

    }

    if (event.key === "Escape") {

      if (filtersOpen) {

        event.preventDefault();

        event.stopPropagation();

        closeFilters({

          restoreFocus: true

        });

        return;

      }

      if (

        document.activeElement === searchInput &&

        query

      ) {

        event.preventDefault();

        event.stopPropagation();

        query = "";

        searchInput.value = "";

        synchronizeSearchBar();

        void applySearch({

          immediate: true

        });

      }

      return;

    }

    if (

      !isEditableTarget(event.target) &&

      event.key === "/"

    ) {

      event.preventDefault();

      searchInput.focus();

    }

  }

  root.addEventListener(

    "keydown",

    handleKeyboard

  );


  // ================================================
  // 23. EXTERNAL REFRESH
  // ================================================

  async function refresh() {

    if (!isCurrent()) return null;

    synchronizeScope();

    renderChips();

    return executeSearch({

      force: true

    });

  }


  // ================================================
  // 24. VISIBILITY
  // ================================================

  function onVisibilityChange(value) {

    if (!isCurrent()) return;

    visible = value === true;

    collection.onVisibilityChange(visible);

    if (!visible) {

      clearSearchTimer();

      closeFilters();

      return;

    }

    synchronizeSearchBar();

    synchronizeScope();

    renderChips();

    if (

      !pending &&

      getSearchKey() !== lastAppliedKey

    ) {

      void executeSearch();

    }

  }


  // ================================================
  // 25. CLEANUP
  // ================================================

  function destroy() {

    if (disposed) return;

    disposed = true;

    searchGeneration++;

    clearSearchTimer();

    collection.destroy();

    root.removeEventListener(

      "keydown",

      handleKeyboard

    );

    signal.removeEventListener(

      "abort",

      destroy

    );

  }

  signal.addEventListener(

    "abort",

    destroy,

    { once: true }

  );


  // ================================================
  // 26. INITIALIZATION
  // ================================================

  synchronizeSearchBar();

  synchronizeScope();

  renderChips();

  const initialKey = getSearchKey();

  const ready = (async () => {

    const result = await collection.ready;

    if (!isCurrent()) return null;

    if (getSearchKey() !== initialKey) {

      return executeSearch({

        force: true

      });

    }

    if (result) {

      completed = true;

      lastAppliedKey = initialKey;

      if (result.searchComplete === false) {

        setStatus(

          "Часть публичных ссылок недоступна для поиска."

        );

      }

    }

    return result;

  })();


  // ================================================
  // 27. PUBLIC INTERFACE
  // ================================================

  return Object.freeze({

    element: root,

    ready,

    refresh,

    destroy,

    onVisibilityChange,

    getCollection:

      collection.getCollection,

    getOrderedIds:

      collection.getOrderedIds,

    getPreferences:

      collection.getPreferences,

    getDiagnostics: () => ({

      version: GALLERY_SEARCH_VERSION,

      profileId,

      query,

      filters: structuredClone(filters),

      activeFilterCount:

        getActiveFilterKeys(filters).length,

      folderId: filters.folderId,

      includeDescendants:

        filters.includeDescendants,

      filtersOpen,

      pending,

      completed,

      debouncePending:

        searchTimer !== null,

      debounceDelay:

        SEARCH_DELAY,

      searchError,

      visible,

      collection:

        collection.getDiagnostics(),

      disposed

    })

  });

}


// ==================================================
// 28. SCREEN REGISTRATION CONTRACT
// ==================================================

export async function renderSearchScreen(context) {

  const controller = createGallerySearch(context);

  try {

    await controller.ready;

    if (context.signal.aborted) {

      throw new DOMException(

        "Раздел закрыт.",

        "AbortError"

      );

    }

    return controller;

  } catch (error) {

    controller.destroy();

    throw error;

  }

}


export default renderSearchScreen;
