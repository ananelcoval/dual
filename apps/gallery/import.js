
// ==================================================
// DUAL. — Gallery Import
// Version 1.3.0
// ==================================================

import {
  createElement,
  createIcon
} from "../../ui/dom.js";

import galleryDrafts from "./drafts.js";

import {

  beginImportBatch,

  runImportBatch

} from "./import-batch.js";

export const GALLERY_IMPORT_VERSION = "1.3.0";

const MAX_INPUT_BYTES = 30 * 1024 * 1024;

const ACCEPTED_FORMATS = [
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
  "image/avif"
];

const ACCEPTED_EXTENSIONS =
  /\.(png|jpe?g|webp|gif|avif)$/i;

const PROCESSING_OPTIONS = [

  ["smart", "Оптимальный"],

  ["detail", "Высокая детализация"],

  ["compact", "Компактный"],

  ["original", "Оригинал"]

];

const DUPLICATE_OPTIONS = [

  ["ask", "Спрашивать"],

  ["reuse", "Использовать существующее"],

  ["skip", "Пропускать"],

  ["allow", "Разрешать дубликаты"]

];


// ==================================================
// Utilities
// ==================================================

function fail(message, code) {

  const error = new Error(message);

  error.code = code;

  throw error;

}

function formatBytes(bytes) {

  if (bytes < 1024) {

    return `${bytes} Б`;

  }

  if (bytes < 1024 * 1024) {

    return `${(bytes / 1024).toFixed(1)} КБ`;

  }

  return `${(
    bytes / (1024 * 1024)
  ).toFixed(2)} МБ`;

}

function defaultName(file) {

  return String(file.name || "Изображение")

    .replace(/\.[^.]+$/, "")

    .trim()

    .slice(0, 180) || "Изображение";

}

function validateFile(file) {

  if (!(file instanceof Blob)) {

    return "INVALID_FILE";

  }

  if (!file.size) {

    return "EMPTY_FILE";

  }

  if (file.size > MAX_INPUT_BYTES) {

    return "IMAGE_SIZE_LIMIT";

  }

  const supported =

    ACCEPTED_FORMATS.includes(

      String(file.type).toLowerCase()

    ) ||

    (

      !file.type &&

      ACCEPTED_EXTENSIONS.test(file.name || "")

    );

  return supported

    ? null

    : "UNSUPPORTED_IMAGE_FORMAT";

}

function text(tag, className, value) {

  return createElement(tag, {

    className,

    text: value

  });

}

function button({

  label,

  icon,

  className = "gallery-secondary-button",

  onClick

}) {

  const control = createElement("button", {

    className,

    attributes: {

      type: "button",

      title: label,

      "aria-label": label

    }

  });

  if (icon) {

    control.append(

      createIcon(icon, { size: 17 })

    );

  }

  control.append(

    text("span", "gallery-button-label", label)

  );

  if (typeof onClick === "function") {

    control.addEventListener("click", onClick);

  }

  return control;

}

function field(label, control) {

  const root = createElement("label", {

    className: "gallery-field"

  });

  root.append(

    text("span", "gallery-field-label", label),

    control

  );

  return root;

}

function makeSelect(options, value) {

  const select = createElement("select", {

    className: "gallery-select"

  });

  for (const [id, label] of options) {

    select.add(new Option(label, id));

  }

  select.value = value;

  return select;

}


// ==================================================
// Temporary import collection
// ==================================================

export function createImportSelection({

  createURL = blob => URL.createObjectURL(blob),

  revokeURL = url => URL.revokeObjectURL(url)

} = {}) {

  const items = new Map();

  let destroyed = false;

  function requireActive() {

    if (destroyed) {

      fail(

        "Коллекция импорта закрыта.",

        "IMPORT_SELECTION_DESTROYED"

      );

    }

  }

  function getItems() {

    return [...items.values()].map(item => ({

      id: item.id,

      file: item.file,

      name: item.name,

      originalName: item.originalName,

      size: item.size,

      mimeType: item.mimeType,

      previewURL: item.previewURL

    }));

  }

  function getState() {

    const records = [...items.values()];

    return {

      count: records.length,

      totalBytes: records.reduce(

        (total, item) => total + item.size,

        0

      ),

      destroyed

    };

  }

  function addFiles(input) {

    requireActive();

    const added = [];

    const rejected = [];

    for (const file of Array.from(input || [])) {

      const error = validateFile(file);

      if (error) {

        rejected.push({

          name: file?.name || "Изображение",

          code: error

        });

        continue;

      }

      const id = `import-${crypto.randomUUID()}`;

      let previewURL;

      try {

        previewURL = createURL(file);

      } catch {

        rejected.push({

          name: file.name || "Изображение",

          code: "PREVIEW_CREATION_FAILED"

        });

        continue;

      }

      const item = {

        id,

        file,

        name: defaultName(file),

        originalName: file.name || "Изображение",

        size: file.size,

        mimeType: file.type,

        previewURL

      };

      items.set(id, item);

      added.push(id);

    }

    return {

      added,

      rejected,

      ...getState()

    };

  }

  function restore(input) {

    requireActive();

    const restored = new Map();

    try {

      for (const item of input) {

        if (

          typeof item.id !== "string" ||

          restored.has(item.id) ||

          validateFile(item.file) ||

          typeof item.name !== "string" ||

          !item.name.trim() ||

          item.name.length > 180

        ) {

          fail(

            "Не удалось восстановить фотографию.",

            "INVALID_RESTORED_ITEM"

          );

        }

        restored.set(item.id, {

          id: item.id,

          file: item.file,

          name: item.name,

          originalName: item.originalName,

          size: item.file.size,

          mimeType: item.file.type,

          previewURL: createURL(item.file)

        });

      }

    } catch (error) {

      for (const item of restored.values()) {

        revokeURL(item.previewURL);

      }

      throw error;

    }

    clear();

    for (const [id, item] of restored) {

      items.set(id, item);

    }

    return getState();

  }
  
  function rename(id, value) {

    requireActive();

    const item = items.get(id);

    if (!item) {

      fail(

        "Изображение не найдено.",

        "IMPORT_ITEM_NOT_FOUND"

      );

    }

    const name = String(value || "").trim();

    if (!name || name.length > 180) {

      fail(

        "Некорректное название.",

        "INVALID_IMPORT_NAME"

      );

    }

    item.name = name;

    return name;

  }

  function remove(id) {

    requireActive();

    const item = items.get(id);

    if (!item) return false;

    items.delete(id);

    revokeURL(item.previewURL);

    return true;

  }

  function clear() {

    for (const item of items.values()) {

      revokeURL(item.previewURL);

    }

    items.clear();

    return getState();

  }

  function destroy() {

    if (destroyed) return;

    destroyed = true;

    clear();

  }

  function getPayload() {

    requireActive();

    const records = [...items.values()];

    return {

      files: records.map(item => item.file),

      names: records.map(item => item.name),

      total: records.length

    };

  }

  return Object.freeze({

    addFiles,

    restore,
    
    remove,

    rename,

    clear,

    destroy,

    getItems,

    getState,

    getPayload

  });

}


// ==================================================
// Destination options
// ==================================================

function getFolderOptions(data, profileId) {

  const library = data.getLibrary(profileId);

  const byParent = new Map();

  for (const folder of library.folders) {

    if (!byParent.has(folder.parentId)) {

      byParent.set(folder.parentId, []);

    }

    byParent.get(folder.parentId).push(folder);

  }

  const options = [

    ["", "Без папки"]

  ];

  const pending = [

    ...(byParent.get(null) || [])

  ].reverse().map(folder => ({

    folder,

    depth: 0

  }));

  const visited = new Set();

  while (pending.length) {

    const { folder, depth } = pending.pop();

    if (visited.has(folder.id)) continue;

    visited.add(folder.id);

    const indent = "— ".repeat(

      Math.min(depth, 12)

    );

    options.push([

      folder.id,

      indent + folder.name

    ]);

    const children =

      byParent.get(folder.id) || [];

    for (const child of [...children].reverse()) {

      pending.push({

        folder: child,

        depth: depth + 1

      });

    }

  }

  return options;

}


// ==================================================
// Import screen
// ==================================================

export async function renderImportScreen(context) {

  const {

    profileId,

    data,

    media,

    navigation,

    signal

  } = context;

  const selection = createImportSelection();

  let draft = null;

  let saving = false;
  
  let disposed = false;

  let visible = context.isVisible();

  let contextGeneration = 0;

  let effectiveContext = null;

  let resolving = false;

  let folderId =

    navigation.parameters.folderId ?? null;

  let visibilityOverride = null;

  let overrides = {};

  let dragDepth = 0;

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

      !saving &&
      
      context.isVisible() &&

      !draft?.batch &&
      
      !resolving

    );

  }

  const root = createElement("section", {

    className: "gallery-screen gallery-import-screen"

  });

  const heading = createElement("div", {

    className: "gallery-screen-heading-row"

  });


  const backButton = button({

    label: "Назад",

    icon: "arrow-left",

    className: "gallery-back-button",

    onClick: () => {

      if (

        !isCurrent() ||

        !visible ||

        !context.isVisible() ||

        saving ||

        resolving

      ) return;

      context.goBack();

    }

  });

  const startButton = button({

    label: "Начать обработку",

    icon: "arrow-right",

    className:

      "gallery-primary-button gallery-import-start",

    onClick: () => {

      void startProcessing();

    }

  });

  startButton.hidden = true;

  startButton.disabled = true;

  heading.append(

    backButton,

    text(

      "h1",

      "gallery-screen-title",

      "Import"

    ),

    startButton

  );

  root.append(heading);
  
  // ================================================
  // File picker
  // ================================================

  const picker = createElement("input", {

    attributes: {

      type: "file",

      multiple: "",

      accept: ACCEPTED_FORMATS.join(","),

      "aria-label": "Выбрать фотографии"

    }

  });

  picker.hidden = true;

  root.append(picker);

  const dropzone = createElement("div", {

    className: "gallery-import-dropzone"

  });

  const dropIcon = createElement("span", {

    className: "gallery-import-drop-icon"

  });

  dropIcon.append(

    createIcon("image-plus", { size: 30 })

  );

  const choose = button({

    label: "Выбрать фотографии",

    className: "gallery-signature-button",

    onClick: () => {

      if (canInteract()) picker.click();

    }

  });

  dropzone.append(

    dropIcon,

    text(

      "h2",

      "gallery-section-title",

      "Добавьте фотографии"

    ),

    text(

      "p",

      "gallery-empty-description",

      "Перетащите изображения из «Фото» или Finder."

    ),

    choose

  );

  root.append(dropzone);


  // ================================================
  // Collection summary
  // ================================================

  const summary = createElement("div", {

    className: "gallery-toolbar gallery-import-summary"

  });

  const count = text(

    "span",

    "gallery-toolbar-count",

    ""

  );

  count.setAttribute("aria-live", "polite");

  const actions = createElement("div", {

    className: "gallery-toolbar-group"

  });

  actions.append(

    button({

      label: "Добавить ещё",

      icon: "plus",

      className: "gallery-secondary-button",

      onClick: () => {

        if (canInteract()) picker.click();

      }

    }),

    button({

      label: "Очистить",

      className: "gallery-text-button",

      onClick: () => {

        if (!canInteract()) return;

        if (!window.confirm(

          "Убрать все фотографии из текущего импорта?"

        )) return;

        void removeDraftItems(

          selection.getItems().map(

            item => item.id

          )

        );

      }

    })

  );

  summary.append(count, actions);

  root.append(summary);

  const previews = createElement("div", {

    className: "gallery-import-preview-grid"

  });

  root.append(previews);


  // ================================================
  // Import settings
  // ================================================

  const settingsPanel = createElement("section", {

    className: "gallery-import-settings"

  });

  const controls = createElement("div", {

    className: "gallery-import-controls"

  });

  const folderSelect = makeSelect(

    getFolderOptions(data, profileId),

    folderId ?? ""

  );

  const visibilitySelect = makeSelect([

    ["public", "Публичное"],

    ["private", "Приватное"]

  ], "public");

  const processingSelect = makeSelect(

    PROCESSING_OPTIONS,

    "smart"

  );

  const duplicateSelect = makeSelect(

    DUPLICATE_OPTIONS,

    "ask"

  );

  const namingSelect = makeSelect([

    ["original", "Исходные названия"],

    ["custom", "Свои названия"]

  ], "original");

  const transparency = createElement("input", {

    attributes: {

      type: "checkbox"

    }

  });

  const transparencyLabel = createElement("label", {

    className: "gallery-checkbox"

  });

  transparencyLabel.append(

    transparency,

    document.createTextNode(

      "Сохранять прозрачность"

    )

  );

  const autoCopy = createElement("input", {

    attributes: {

      type: "checkbox"

    }

  });

  const autoCopyLabel = createElement("label", {

    className: "gallery-checkbox"

  });

  autoCopyLabel.append(

    autoCopy,

    document.createTextNode(

      "Копировать ссылки после публикации"

    )

  );

  const ownership = text(

    "p",

    "gallery-field-description",

    ""

  );

  controls.append(

    field("Папка", folderSelect),

    field("Видимость", visibilitySelect),

    field("Обработка", processingSelect),

    field("Дубликаты", duplicateSelect),

    field("Названия", namingSelect),

    transparencyLabel,

    autoCopyLabel

  );

  settingsPanel.append(

    controls,

    ownership

  );


  const settingsDisclosure = createElement("details", {

    className: "gallery-import-settings-disclosure"

  });

  settingsDisclosure.open = true;

  const settingsSummary = createElement("summary", {

    className: "gallery-import-settings-summary"

  });

  settingsSummary.append(

    text(

      "span",

      "gallery-import-settings-title",

      "Параметры импорта"

    ),

    createIcon("chevron-down", { size: 17 })

  );

  settingsDisclosure.append(

    settingsSummary,

    settingsPanel

  );

  root.insertBefore(

    settingsDisclosure,

    previews

  );


  // ================================================
  // Feedback
  // ================================================

  const message = text(

    "p",

    "gallery-import-message",

    ""

  );

  message.setAttribute("role", "status");

  message.setAttribute("aria-live", "polite");

  message.hidden = true;

  root.insertBefore(message, previews);

  function showMessage(value) {

    message.textContent = value;

    message.hidden = !value;

  }

  // ================================================
  // Persistent draft controller
  // ================================================

  const draftStatus = text(

    "p",

    "gallery-field-description",

    ""

  );

  draftStatus.setAttribute("role", "status");

  draftStatus.setAttribute("aria-live", "polite");

  root.insertBefore(draftStatus, previews);

  function updateDraftStatus() {

    if (!isCurrent()) return;

    draftStatus.textContent = draft?.batch

      ? "Черновик передан в очередь обработки"

      : saving

        ? "Сохранение черновика…"

        : draft

          ? "Черновик сохранён на этом устройстве"

          : "";

    draftStatus.hidden = !saving && !draft;

  }


  function synchronizeBusyControls() {

    if (!isCurrent()) return;

    const locked = Boolean(draft?.batch);

    for (const control of root.querySelectorAll(

      "button, input, select"

    )) {

      control.disabled =

        saving ||

        resolving ||

        (

          locked &&

          control !== startButton &&

          control !== backButton

        );

    }

    startButton.disabled =

      saving ||

      resolving ||

      (

        !locked &&

        (

          !draft ||

          !selection.getState().count ||

          !effectiveContext

        )

      );

    autoCopy.disabled =

      saving ||

      resolving ||

      locked ||

      effectiveContext?.visibility !== "public";

    root.setAttribute(

      "aria-busy",

      String(saving || resolving)

    );

  }

  async function saveOperation(operation) {

    if (!canInteract()) return null;

    saving = true;

    synchronizeBusyControls();

    updateDraftStatus();

    try {

      // Once started, local persistence must not be
      // cancelled merely because a screen is closed.

      return await operation();

    } catch (error) {

      if (isCurrent()) {

        showMessage(

          error?.message ||

          "Не удалось сохранить черновик."

        );

        context.reportError(error);

      }

      return null;

    } finally {

      saving = false;

      if (isCurrent()) {

        synchronizeBusyControls();

        updateDraftStatus();

      }

    }

  }

  function synchronizeDraftRoute() {

    if (

      !draft ||

      !isCurrent() ||

      !visible ||

      navigation.parameters.draftId === draft.id

    ) return;

    context.navigate(

      "import",

      {

        ...navigation.parameters,

        draftId: draft.id

      },

      { rememberHistory: false }

    );

  }

  async function removeDraftItems(ids) {

    return saveOperation(async () => {

      if (draft) {

        draft = await galleryDrafts.removeFiles(

          draft.id,

          ids,

          {

            profileId,

            expectedRevision: draft.revision,

            confirmed: true

          }

        );

      }

      if (!isCurrent()) return;

      for (const id of ids) {

        selection.remove(id);

      }

      renderCollection();

    });

  }

  // ================================================
  // Resolve effective preferences
  // ================================================

  async function synchronizeSettings() {

    const expected = ++contextGeneration;

    resolving = true;

    effectiveContext = null;

    const inputs = [

      folderSelect,

      visibilitySelect,

      processingSelect,

      duplicateSelect,

      namingSelect,

      transparency,

      autoCopy

    ];

    inputs.forEach(control => {

      control.disabled = true;

    });

    try {

      const result = await media.resolveImportContext({

        profileId,

        folderId,

        visibility: visibilityOverride,

        overrides

      });

      if (

        !isCurrent() ||

        expected !== contextGeneration

      ) return;

      effectiveContext = result;

      const preferences = result.settings;

      visibilitySelect.value = result.visibility;

      processingSelect.value = preferences.mode;

      duplicateSelect.value =

        preferences.duplicatePolicy;

      namingSelect.value = preferences.namingMode;

      transparency.checked =

        preferences.preserveTransparency;

      autoCopy.checked =

        preferences.autoCopyAfterUpload;

      ownership.textContent =

        result.ownerScope === "shared"

          ? "Общее пространство"

          : `Личное пространство · ${profileId}`;

      showMessage("");

    } catch (error) {

      if (

        isCurrent() &&

        expected === contextGeneration

      ) {

        showMessage(error.message);

        context.reportError(error);

      }

    } finally {

      if (

        isCurrent() &&

        expected === contextGeneration

      ) {

        resolving = false;

        inputs.forEach(control => {

          control.disabled = false;

        });

        autoCopy.disabled =

          effectiveContext?.visibility !== "public";

        renderCollection();

      }

    }

  }


  function updateImportOptions(changes) {

    if (!canInteract()) return;

    const next = {

      folderId,

      visibility: visibilityOverride,

      overrides,

      ...changes

    };

    return saveOperation(async () => {

      try {

        if (draft) {

          draft = await galleryDrafts.updateDraft(

            draft.id,

            next,

            {

              profileId,

              expectedRevision: draft.revision

            }

          );

        }

        if (!isCurrent()) return;

        folderId = next.folderId;

        visibilityOverride = next.visibility;

        overrides = structuredClone(next.overrides);

        folderSelect.value = folderId ?? "";

        await synchronizeSettings();

      } catch (error) {

        if (isCurrent()) {

          folderSelect.value = folderId ?? "";

          await synchronizeSettings();

        }

        throw error;

      }

    });

  }

  function updateOverride(section, key, value) {

    if (!canInteract()) return;

    void updateImportOptions({

      overrides: {

        ...overrides,

        [section]: {

          ...(overrides[section] || {}),

          [key]: value

        }

      }

    });

  }

  folderSelect.addEventListener("change", () => {

    if (!canInteract()) return;

    void updateImportOptions({

      folderId: folderSelect.value || null,

      visibility: null,

      overrides: {}

    });

  });

  visibilitySelect.addEventListener("change", () => {

    if (!canInteract()) return;

    void updateImportOptions({

      visibility: visibilitySelect.value

    });

  });

  processingSelect.addEventListener("change", () => {

    updateOverride(

      "processing",

      "mode",

      processingSelect.value

    );

  });

  duplicateSelect.addEventListener("change", () => {

    updateOverride(

      "import",

      "duplicatePolicy",

      duplicateSelect.value

    );

  });

  namingSelect.addEventListener("change", () => {

    updateOverride(

      "import",

      "namingMode",

      namingSelect.value

    );

  });

  transparency.addEventListener("change", () => {

    updateOverride(

      "processing",

      "preserveTransparency",

      transparency.checked

    );

  });

  autoCopy.addEventListener("change", () => {

    updateOverride(

      "import",

      "autoCopyAfterUpload",

      autoCopy.checked

    );

  });


  // ================================================
  // Preview cards
  // ================================================

  function createPreview(item) {

    const card = createElement("article", {

      className: "gallery-import-preview"

    });

    card.dataset.importId = item.id;

    const surface = createElement("div", {

      className: "gallery-import-preview-surface"

    });

    const image = createElement("img", {

      attributes: {

        alt: item.name,

        loading: "lazy",

        decoding: "async",

        draggable: "false"

      }

    });

    image.src = item.previewURL;

    image.addEventListener("error", () => {

      image.hidden = true;

      surface.append(

        text(

          "span",

          "gallery-field-description",

          "Предпросмотр недоступен"

        )

      );

    }, { once: true });

    const remove = button({

      label: "Убрать фотографию",

      icon: "close",

      className:

        "gallery-icon-button gallery-import-remove",

      onClick: () => {

        if (!canInteract()) return;

        if (!window.confirm(

          "Убрать фотографию из черновика?"

        )) return;

        void removeDraftItems([item.id]);

      }

    });

    surface.append(image, remove);

    const details = createElement("div", {

      className: "gallery-import-preview-details"

    });


    const customNaming =

      effectiveContext?.settings.namingMode ===

      "custom";

    const displayedName = customNaming

      ? item.name

      : defaultName(item.file);

    const nameControl = createElement("button", {

      className:

        "gallery-import-preview-name gallery-inline-name",

      text: displayedName,

      attributes: {

        type: "button",

        title: displayedName,

        "aria-label":

          `Переименовать ${displayedName}`

      }

    });

    nameControl.addEventListener("click", () => {

      if (!canInteract()) return;

      const input = createElement("input", {

        className:

          "gallery-input gallery-inline-name-input",

        attributes: {

          type: "text",

          maxlength: "180",

          autocomplete: "off",

          "aria-label": "Название изображения"

        }

      });

      input.value = displayedName;

      let finished = false;

      function restoreLabel({ focus = false } = {}) {

        if (!isCurrent()) return;

        input.replaceWith(nameControl);

        if (focus && nameControl.isConnected) {

          nameControl.focus({

            preventScroll: true

          });

        }

      }

      function finish({

        cancelled = false,

        focus = false

      } = {}) {

        if (finished) return;

        finished = true;

        if (!isCurrent()) return;

        const next = input.value.trim();

        if (

          cancelled ||

          next === displayedName

        ) {

          restoreLabel({ focus });

          return;

        }

        if (!next || next.length > 180) {

          restoreLabel({ focus });

          showMessage("Некорректное название.");

          return;

        }

        if (!canInteract()) {

          restoreLabel({ focus });

          return;

        }

        restoreLabel();

        void saveOperation(async () => {

          const nextOverrides = {

            ...overrides,

            import: {

              ...(overrides.import || {}),

              namingMode: "custom"

            }

          };

          const names = selection.getItems().map(

            entry => entry.id === item.id

              ? next

              : entry.name

          );

          if (draft) {

            draft = await galleryDrafts.updateDraft(

              draft.id,

              {

                names,

                overrides: nextOverrides

              },

              {

                profileId,

                expectedRevision: draft.revision

              }

            );

          }

          if (!isCurrent()) return;

          selection.rename(item.id, next);

          overrides = nextOverrides;

          await synchronizeSettings();

        });

      }

      input.addEventListener("keydown", event => {

        if (event.isComposing) return;

        if (event.key === "Enter") {

          event.preventDefault();

          event.stopPropagation();

          finish();

        }

        if (event.key === "Escape") {

          event.preventDefault();

          event.stopPropagation();

          finish({

            cancelled: true,

            focus: true

          });

        }

      });

      input.addEventListener("blur", () => {

        finish();

      });

      nameControl.replaceWith(input);

      input.focus({

        preventScroll: true

      });

      input.select();

    });

    details.append(nameControl);

    details.append(

      text(

        "span",

        "gallery-field-description",

        formatBytes(item.size)

      )

    );

    card.append(surface, details);

    return card;

  }

  function renderCollection() {

    if (!isCurrent()) return;

    const state = selection.getState();

    const populated = state.count > 0;

    const locked = Boolean(draft?.batch);

    dropzone.hidden = populated || locked;

    summary.hidden = !populated && !locked;

    actions.hidden = locked;

    previews.hidden = !populated || locked;

    settingsDisclosure.hidden =

      !populated || locked;

    startButton.hidden = !populated && !locked;

    const label = locked

      ? "Открыть очередь"

      : "Начать обработку";

    startButton.querySelector(

      ".gallery-button-label"

    ).textContent = label;

    startButton.title = label;

    startButton.setAttribute(

      "aria-label",

      label

    );

    if (locked) {

      const totalBytes = draft.batch.items.reduce(

        (sum, item) => sum + item.originalBytes,

        0

      );

      count.textContent =

        `Фотографий: ${draft.batch.items.length} · ` +

        formatBytes(totalBytes);

    } else {

      count.textContent =

        `Фотографий: ${state.count} · ` +

        formatBytes(state.totalBytes);

    }

    const fragment =

      document.createDocumentFragment();

    if (!locked) {

      for (const item of selection.getItems()) {

        fragment.append(createPreview(item));

      }

    }

    previews.replaceChildren(fragment);

    synchronizeBusyControls();

  }
  
  // ================================================
  // File intake
  // ================================================


  function addFiles(input) {

    if (!canInteract()) return;

    // Capture FileList before the picker is reset.
    const files = Array.from(input || []);

    return saveOperation(async () => {

      const result = selection.addFiles(files);

      const addedIds = new Set(result.added);

      const additions = selection.getItems().filter(

        item => addedIds.has(item.id)

      );

      try {

        if (additions.length) {

          if (!draft) {

            draft = await galleryDrafts.createDraft({

              profileId,

              items: additions,

              folderId,

              visibility: visibilityOverride,

              overrides

            });

          } else {

            draft = await galleryDrafts.appendFiles(

              draft.id,

              additions,

              {

                profileId,

                expectedRevision: draft.revision

              }

            );

          }

        }

      } catch (error) {

        if (isCurrent()) {

          for (const id of result.added) {

            selection.remove(id);

          }

          renderCollection();

        }

        throw error;

      }

      if (!isCurrent()) return;

      renderCollection();

      if (result.rejected.length) {

        const reasons = {

          INVALID_FILE: "Некорректный файл",

          EMPTY_FILE: "Пустой файл",

          IMAGE_SIZE_LIMIT: "Превышен лимит 30 МБ",

          UNSUPPORTED_IMAGE_FORMAT:
            "Неподдерживаемый формат",

          PREVIEW_CREATION_FAILED:
            "Ошибка предпросмотра"

        };

        showMessage(

          result.rejected.map(item =>

            `${item.name}: ${

              reasons[item.code] || item.code

            }`

          ).join(" · ")

        );

      } else {

        showMessage("");

      }

      synchronizeDraftRoute();

      return result;

    });

  }


  picker.addEventListener("change", () => {

    addFiles(picker.files);

    picker.value = "";

  });


  // ================================================
  // Drag & Drop
  // ================================================

  function containsFiles(event) {

    return Array.from(

      event.dataTransfer?.types || []

    ).includes("Files");

  }

  function resetDrag() {

    dragDepth = 0;

    root.classList.remove("is-dragging");

  }

  function handleDragEnter(event) {

    if (!canInteract() || !containsFiles(event)) {

      return;

    }

    event.preventDefault();

    dragDepth++;

    root.classList.add("is-dragging");

  }

  function handleDragOver(event) {

    if (!canInteract() || !containsFiles(event)) {

      return;

    }

    event.preventDefault();

    event.dataTransfer.dropEffect = "copy";

  }

  function handleDragLeave(event) {

    event.preventDefault();

    dragDepth = Math.max(0, dragDepth - 1);

    if (!dragDepth) resetDrag();

  }

  function handleDrop(event) {

    if (!containsFiles(event)) return;

    event.preventDefault();

    event.stopPropagation();

    resetDrag();

    if (!canInteract()) return;

    addFiles(event.dataTransfer.files);

  }

  root.addEventListener(

    "dragenter",

    handleDragEnter

  );

  root.addEventListener(

    "dragover",

    handleDragOver

  );

  root.addEventListener(

    "dragleave",

    handleDragLeave

  );

  root.addEventListener(

    "drop",

    handleDrop

  );


  // ================================================
  // Prepared selection
  // ================================================

  async function startProcessing() {

    if (

      !isCurrent() ||

      !visible ||

      !context.isVisible() ||

      saving ||

      resolving

    ) return;

    if (draft?.batch) {

      context.navigate(

        "uploading",

        { batchId: draft.id }

      );

      return;

    }

    let payload;

    try {

      payload = getImportPayload();

    } catch (error) {

      showMessage(error.message);

      context.reportError(error);

      return;

    }

    const allowsDuplicates =

      payload.settings.duplicatePolicy === "allow";

    if (

      allowsDuplicates &&

      !window.confirm(

        "Разрешить создание отдельных копий дубликатов?"

      )

    ) return;

    await saveOperation(async () => {

      const started = await beginImportBatch(

        payload,

        {

          confirmedDuplicate: allowsDuplicates

        }

      );

      draft = started;

      if (isCurrent()) {

        renderCollection();

        updateDraftStatus();

      }

      // This operation is not owned by the
      // temporary import screen.

      void runImportBatch(

        started.id,

        { profileId }

      );

      if (

        isCurrent() &&

        visible &&

        context.isVisible()

      ) {

        context.navigate(

          "uploading",

          { batchId: started.id }

        );

      }

    });

  }

  function getImportPayload() {

    if (

      !isCurrent() ||

      !visible ||

      saving ||

      resolving ||
      
      draft?.batch ||

      !context.isVisible() ||
      
      !effectiveContext

    ) {

      fail(

        "Параметры импорта не готовы.",

        "IMPORT_CONTEXT_NOT_READY"

      );

    }

    const payload = selection.getPayload();

    if (!draft || !payload.total) {

      fail(

        "Нет сохранённых фотографий для обработки.",

        "EMPTY_IMPORT_DRAFT"

      );

    }

    const itemIds = selection.getItems().map(

      item => item.id

    );

    if (

      draft.items.length !== itemIds.length ||

      !draft.items.every(

        (item, index) => item.id === itemIds[index]

      )

    ) {

      fail(

        "Коллекция не соответствует сохранённому черновику.",

        "IMPORT_DRAFT_MISMATCH"

      );

    }
    
    const useCustomNames =

      effectiveContext.settings.namingMode ===

      "custom";

    return {

      ...payload,

      draftId: draft?.id ?? null,

      draftRevision: draft?.revision ?? null,

      itemIds: selection.getItems().map(
        item => item.id
      ),

      names: useCustomNames

        ? payload.names

        : payload.files.map(defaultName),

      profileId,

      folderId,

      visibility: effectiveContext.visibility,

      ownerScope: effectiveContext.ownerScope,

      overrides: structuredClone(overrides),

      settings: structuredClone(

        effectiveContext.settings

      )

    };

  }


  // ================================================
  // Screen lifecycle
  // ================================================

  function destroy() {

    if (disposed) return;

    disposed = true;

    contextGeneration++;

    resetDrag();

    selection.destroy();

    picker.value = "";

    signal.removeEventListener(

      "abort",

      destroy

    );

    root.removeEventListener(

      "dragenter",

      handleDragEnter

    );

    root.removeEventListener(

      "dragover",

      handleDragOver

    );

    root.removeEventListener(

      "dragleave",

      handleDragLeave

    );

    root.removeEventListener(

      "drop",

      handleDrop

    );

  }

  function onVisibilityChange(nextVisible) {

    visible = nextVisible === true;

    if (!visible) resetDrag();

  }

  signal.addEventListener(

    "abort",

    destroy,

    { once: true }

  );

  try {

    await galleryDrafts.initialize();


    if (navigation.parameters.draftId) {

      const metadata = await galleryDrafts.getDraft(

        navigation.parameters.draftId,

        { profileId, signal }

      );

      if (!isCurrent()) {

        throw new DOMException(

          "Импорт закрыт.",

          "AbortError"

        );

      }

      if (!metadata) {

        fail(

          "Черновик недоступен.",

          "DRAFT_NOT_FOUND"

        );

      }

      if (metadata.batch) {

        // Do not load original binaries of a
        // collection already transferred to Orbit.

        draft = metadata;

      } else {

        const restored =

          await galleryDrafts.loadDraft(

            navigation.parameters.draftId,

            { profileId, signal }

          );

        if (!isCurrent()) {

          throw new DOMException(

            "Импорт закрыт.",

            "AbortError"

          );

        }

        draft = restored.draft;

        if (!draft.batch) {

          selection.restore(restored.items);

        }

      }

      folderId = draft.folderId;

      visibilityOverride = draft.visibility;

      overrides = structuredClone(draft.overrides);

      folderSelect.value = folderId ?? "";

    }

    renderCollection();

    if (!draft?.batch) {

      await synchronizeSettings();

    }

    updateDraftStatus();

    if (!isCurrent()) {

      throw new DOMException(

        "Импорт закрыт.",

        "AbortError"

      );

    }

  } catch (error) {

    destroy();

    throw error;

  }

  return Object.freeze({

    element: root,

    destroy,

    onVisibilityChange,

    getImportPayload,

    getDiagnostics: () => ({

      version: GALLERY_IMPORT_VERSION,

      profileId,

      folderId,

      resolving,

      disposed,

      draftId: draft?.id ?? null,

      draftRevision: draft?.revision ?? null,

      saving,

      ...selection.getState()

    })

  });

}

export default renderImportScreen;
