// ==================================================
// DUAL. — Gallery Folder Interface
// Version 1.0.0
// Soft Editorial Light & Lines
// ==================================================

import { createIcon } from "../../ui/dom.js";


// ==================================================
// Folder appearance configuration
// ==================================================

export const FOLDER_APPEARANCE_VERSION = "1.0.0";

export const FOLDER_COLORS = Object.freeze([

  "#8C5559", "#A76D73", "#BC9695", "#D1AFAC",
  "#705461", "#92768B", "#AAA0B2", "#C5B8C6",

  "#244B54", "#547D85", "#799B99", "#ADC5C0",
  "#526B60", "#738878", "#929C83", "#BBC4A8",

  "#695446", "#967B65", "#B7A48A", "#D3C2AA",
  "#A98B58", "#C5AA77", "#D7C39C", "#E2D5BA",

  "#4B5058", "#707782", "#8A949E", "#B9C0C5",
  "#42423D", "#797972", "#A8A69C", "#D4D1C8"

]);

export const FOLDER_ICONS = Object.freeze([

  { id: "folder", name: "Папка" },
  { id: "gallery", name: "Галерея" },
  { id: "camera", name: "Фотография" },
  { id: "image-plus", name: "Изображения" },
  { id: "star", name: "Звезда" },
  { id: "heart", name: "Сердце" },
  { id: "sparkles", name: "Искры" },
  { id: "sun", name: "Солнце" },
  { id: "moon", name: "Луна" },
  { id: "snowflake", name: "Снежинка" },

  { id: "shopping-bag", name: "Покупки" },
  { id: "package", name: "Упаковка" },
  { id: "gift", name: "Подарок" },
  { id: "shirt", name: "Одежда" },
  { id: "shoe", name: "Обувь" },
  { id: "gem", name: "Украшения" },
  { id: "watch", name: "Часы" },
  { id: "glasses", name: "Очки" },
  { id: "crown", name: "Корона" },
  { id: "umbrella", name: "Зонт" },

  { id: "leaf", name: "Лист" },
  { id: "sprout", name: "Росток" },
  { id: "fish", name: "Рыба" },
  { id: "bird", name: "Птица" },
  { id: "waves", name: "Волны" },

  { id: "book-open", name: "Книга" },
  { id: "palette", name: "Палитра" },
  { id: "coffee", name: "Кофе" },
  { id: "briefcase", name: "Работа" },
  { id: "calendar", name: "События" },
  { id: "credit-card", name: "Карты" },
  { id: "archive", name: "Архив" },
  { id: "tag", name: "Метка" }

].map(item => Object.freeze(item)));

export const COVER_CONFIG = Object.freeze({

  contourCount: 16,

  lightCount: 8,

  combinationCount: 128,

  defaultLightOpacity: 0.07,

  defaultContourOpacity: 0.20

});

const SVG_NS = "http://www.w3.org/2000/svg";


// ==================================================
// DOM utilities
// ==================================================

function element(tag, className = "", text = null) {

  const node = document.createElement(tag);

  if (className) node.className = className;

  if (text !== null) node.textContent = text;

  return node;

}

function button(label, className, handler, icon = null) {

  const control = element("button", className);

  control.type = "button";

  control.setAttribute("aria-label", label);

  control.title = label;

  if (icon) {

    control.append(createIcon(icon, { size: 18 }));

  }

  control.append(

    element("span", "gallery-button-label", label)

  );

  if (handler) {

    control.addEventListener("click", handler);

  }

  return control;

}

function svgElement(tag, attributes = {}) {

  const node = document.createElementNS(SVG_NS, tag);

  for (const [name, value] of Object.entries(attributes)) {

    node.setAttribute(name, String(value));

  }

  return node;

}

function clamp(value, minimum, maximum) {

  return Math.min(maximum, Math.max(minimum, value));

}

function opacity(value, fallback) {

  return Number.isFinite(value)

    ? clamp(value, 0, 1)

    : fallback;

}

function validColor(value) {

  return typeof value === "string" &&

    /^#[0-9a-f]{6}$/i.test(value);

}

function normalizeColor(value) {

  if (!validColor(value)) {

    throw new Error("Укажите цвет в формате #RRGGBB.");

  }

  return value.toUpperCase();

}

function normalizeIndex(value, maximum) {

  return Number.isInteger(value)

    ? clamp(value, 0, maximum - 1)

    : 0;

}


// ==================================================
// Folder text contrast
// ==================================================

function luminance(color) {

  const hex = normalizeColor(color).slice(1);

  const channels = [0, 2, 4].map(index => {

    const value = parseInt(

      hex.slice(index, index + 2),

      16

    ) / 255;

    return value <= 0.04045

      ? value / 12.92

      : ((value + 0.055) / 1.055) ** 2.4;

  });

  return (

    channels[0] * 0.2126 +

    channels[1] * 0.7152 +

    channels[2] * 0.0722

  );

}

export function getFolderTextColor(color) {

  const value = luminance(color);

  const whiteContrast = 1.05 / (value + 0.05);

  const blackContrast = (value + 0.05) / 0.05;

  return whiteContrast >= blackContrast

    ? "#FFFFFF"

    : "#000000";

}


// ==================================================
// Cover selection
// ==================================================

export function getCoverCombinations() {

  const combinations = [];

  for (

    let contour = 0;

    contour < COVER_CONFIG.contourCount;

    contour++

  ) {

    for (

      let light = 0;

      light < COVER_CONFIG.lightCount;

      light++

    ) {

      combinations.push({ contour, light });

    }

  }

  return combinations;

}

function coverKey(cover) {

  return `${cover.contour}:${cover.light}`;

}

export function chooseFolderCover(

  folders = [],

  {

    excludeId = null,

    previous = null

  } = {}

) {

  const used = new Set(

    folders

      .filter(folder =>

        folder.id !== excludeId &&

        folder.parentId === null &&

        folder.state === "active" &&

        folder.cover

      )

      .map(folder => coverKey(folder.cover))

  );

  const previousKey = previous

    ? coverKey(previous)

    : null;

  const all = getCoverCombinations()

    .filter(cover => coverKey(cover) !== previousKey);

  const unused = all.filter(

    cover => !used.has(coverKey(cover))

  );

  const pool = unused.length ? unused : all;

  return {

    ...pool[Math.floor(Math.random() * pool.length)]

  };

}


// ==================================================
// Contour pattern definitions
//
// All patterns use abstract vector geometry.
// No photographs, gradients, flowers or objects.
// ==================================================

const CONTOUR_PATTERNS = Object.freeze([

  // 00 — Parallel current

  index => {

    const y = -35 + index * 17;

    return `M-40 ${y} C85 ${y - 55} 230 ${y + 80} 440 ${y + 5}`;

  },

  // 01 — Topographic corner

  index => {

    const r = 35 + index * 25;

    return `M${400 - r} -10 Q${400 - r} ${r * 0.65} 410 ${r}`;

  },

  // 02 — Editorial arch

  index => {

    const x = 12 + index * 23;

    return `M${x} 290 V110 Q${x} ${-35 - index * 3} ${400 - x} ${30 + index * 7}`;

  },

  // 03 — Soft diagonal

  index => {

    const x = -120 + index * 38;

    return `M${x} 280 Q${x + 110} 135 ${x + 240} -30`;

  },

  // 04 — Double wave

  index => {

    const y = -45 + index * 18;

    return `M-30 ${y} C65 ${y + 65} 135 ${y - 65} 225 ${y} S360 ${y + 55} 430 ${y - 10}`;

  },

  // 05 — Folded paper

  index => {

    const x = -130 + index * 35;

    return `M${x} 270 L${x + 150} 100 L${x + 90} -30`;

  },

  // 06 — Horizon curve

  index => {

    const y = 30 + index * 15;

    return `M-20 ${y} Q200 ${y - 125} 420 ${y + 30}`;

  },

  // 07 — Fine angular rhythm

  index => {

    const y = -55 + index * 24;

    return `M-40 ${y + 100} L110 ${y} L270 ${y + 65} L440 ${y - 30}`;

  },

  // 08 — Concentric impression

  index => {

    const r = 25 + index * 21;

    return `M${200 - r} 120 A${r} ${r * 0.72} 0 1 0 ${200 + r} 120 A${r} ${r * 0.72} 0 1 0 ${200 - r} 120`;

  },

  // 09 — Asymmetric tide

  index => {

    const y = -40 + index * 19;

    return `M-30 ${y} C130 ${y + 115} 215 ${y - 120} 440 ${y + 35}`;

  },

  // 10 — Corner geometry

  index => {

    const p = -50 + index * 25;

    return `M${p} 280 L${p + 170} 80 L${p + 360} 80`;

  },

  // 11 — Vertical flow

  index => {

    const x = -40 + index * 31;

    return `M${x} -30 C${x + 110} 85 ${x - 80} 165 ${x + 45} 280`;

  },

  // 12 — Layered ribbon

  index => {

    const y = -70 + index * 21;

    return `M-30 ${y} Q105 ${y + 125} 210 ${y + 40} T430 ${y + 20}`;

  },

  // 13 — Expanding curve

  index => {

    const r = 40 + index * 25;

    return `M-20 ${250 - r} Q${r * 0.9} ${250 - r} ${r} 270`;

  },

  // 14 — Architectural lines

  index => {

    const x = -70 + index * 32;

    return `M${x} -20 L${x + 85} 90 Q${x + 115} 120 ${x + 85} 150 L${x - 15} 280`;

  },

  // 15 — Crosscurrent

  index => {

    const y = -35 + index * 18;

    return `M-40 ${y + 100} C110 ${y + 110} 285 ${y - 80} 440 ${y}`;

  }

]);


// ==================================================
// Sharp light configurations
//
// Hard-edged translucent bands only.
// No blur or gradient.
// ==================================================

const LIGHT_PATTERNS = Object.freeze([

  {

    angle: -32,

    bands: [[70, 32], [108, 65], [185, 14]]

  },

  {

    angle: 35,

    bands: [[100, 25], [134, 92], [237, 13]]

  },

  {

    angle: -53,

    bands: [[55, 80], [150, 15], [181, 37]]

  },

  {

    angle: 18,

    bands: [[165, 55], [229, 18], [258, 41]]

  },

  {

    angle: 58,

    bands: [[35, 22], [65, 70], [153, 10]]

  },

  {

    angle: -14,

    bands: [[185, 84], [280, 24]]

  },

  {

    angle: 78,

    bands: [[80, 48], [140, 13], [165, 76]]

  },

  {

    angle: -72,

    bands: [[110, 15], [135, 105], [252, 20]]

  }

]);


// ==================================================
// Procedural contour rendering
// ==================================================

export function createContourLayer(index) {

  const pattern = CONTOUR_PATTERNS[

    normalizeIndex(index, COVER_CONFIG.contourCount)

  ];

  const layer = element(

    "span",

    "gallery-cover-contours"

  );

  layer.setAttribute("aria-hidden", "true");

  const svg = svgElement("svg", {

    viewBox: "0 0 400 250",

    preserveAspectRatio: "xMidYMid slice",

    focusable: "false",

    fill: "none"

  });

  const group = svgElement("g", {

    stroke: "currentColor",

    "stroke-width": 1.1,

    "stroke-linecap": "round",

    "stroke-linejoin": "round"

  });

  for (let line = 0; line < 16; line++) {

    group.append(

      svgElement("path", {

        d: pattern(line),

        "vector-effect": "non-scaling-stroke"

      })

    );

  }

  svg.append(group);

  layer.append(svg);

  return layer;

}


// ==================================================
// Procedural light rendering
// ==================================================

export function createLightLayer(index) {

  const pattern = LIGHT_PATTERNS[

    normalizeIndex(index, COVER_CONFIG.lightCount)

  ];

  const layer = element(

    "span",

    "gallery-cover-light"

  );

  layer.setAttribute("aria-hidden", "true");

  const svg = svgElement("svg", {

    viewBox: "0 0 400 250",

    preserveAspectRatio: "xMidYMid slice",

    focusable: "false"

  });

  const group = svgElement("g", {

    fill: "#FFFFFF",

    transform: `rotate(${pattern.angle} 200 125)`

  });

  for (const [x, width] of pattern.bands) {

    group.append(

      svgElement("rect", {

        x,

        y: -300,

        width,

        height: 850

      })

    );

  }

  svg.append(group);

  layer.append(svg);

  return layer;

}


// ==================================================
// Cover settings
// ==================================================

function applyCoverVariables(node, folder, settings = {}) {

  const color = validColor(folder.color)

    ? folder.color

    : "#799B99";

  const foreground = getFolderTextColor(color);

  node.style.setProperty(

    "--gallery-folder-color",

    color

  );

  node.style.setProperty(

    "--gallery-folder-text",

    foreground

  );

  node.style.setProperty(

    "--gallery-folder-contour-opacity",

    String(opacity(

      settings.contourOpacity,

      COVER_CONFIG.defaultContourOpacity

    ))

  );

  node.style.setProperty(

    "--gallery-folder-light-opacity",

    String(opacity(

      settings.lightOpacity,

      COVER_CONFIG.defaultLightOpacity

    ))

  );

}


// ==================================================
// Root folder polaroid
// ==================================================

export function createRootFolderCard(

  folder,

  {

    settings = {},

    onOpen = null,

    onContextMenu = null,

    preview = false

  } = {}

) {

  const card = element(

    preview ? "div" : "button",

    "gallery-root-folder"

  );

  if (!preview) {

    card.type = "button";

    card.dataset.folderId = folder.id;

    card.setAttribute("aria-label", folder.name);

    card.title = folder.name;

  }

  applyCoverVariables(card, folder, settings);

  const cover = element(

    "span",

    "gallery-root-folder-cover"

  );

  cover.append(

    createContourLayer(folder.cover?.contour ?? 0),

    createLightLayer(folder.cover?.light ?? 0),

    element(

      "span",

      "gallery-root-folder-name",

      folder.name || "Новая папка"

    )

  );

  card.append(cover);

  if (!preview && typeof onOpen === "function") {

    card.addEventListener("click", () => {

      onOpen(folder.id);

    });

  }

  if (!preview && typeof onContextMenu === "function") {

    card.addEventListener("contextmenu", event => {

      event.preventDefault();

      onContextMenu(event, folder);

    });

  }

  return card;

}


// ==================================================
// Subfolder card
// ==================================================

export function createSubfolderCard(

  folder,

  {

    onOpen = null,

    onContextMenu = null,

    preview = false

  } = {}

) {

  const card = element(

    preview ? "div" : "button",

    "gallery-subfolder"

  );

  if (!preview) {

    card.type = "button";

    card.dataset.folderId = folder.id;

    card.setAttribute("aria-label", folder.name);

    card.title = folder.name;

  }

  applyCoverVariables(card, folder);

  const icon = element(

    "span",

    "gallery-subfolder-icon"

  );

  icon.append(

    createIcon(folder.icon || "folder", { size: 22 })

  );

  card.append(

    icon,

    element(

      "span",

      "gallery-subfolder-name",

      folder.name || "Новая папка"

    )

  );

  if (!preview && typeof onOpen === "function") {

    card.addEventListener("click", () => {

      onOpen(folder.id);

    });

  }

  if (!preview && typeof onContextMenu === "function") {

    card.addEventListener("contextmenu", event => {

      event.preventDefault();

      onContextMenu(event, folder);

    });

  }

  return card;

}

export function createFolderCard(folder, options = {}) {

  return folder.parentId === null

    ? createRootFolderCard(folder, options)

    : createSubfolderCard(folder, options);

}


// ==================================================
// Folder editor
// ==================================================

const activeEditors = new WeakMap();

export function openFolderEditor({

  root,

  data,

  settings,

  profileId,

  folderId = null,

  parentId = null,

  signal = null,

  onSaved = null,

  onClose = null

} = {}) {

  if (!(root instanceof HTMLElement)) {

    throw new Error("Контейнер редактора не найден.");

  }

  if (signal?.aborted) return null;

  const previousEditor = activeEditors.get(root);

  if (previousEditor) {

    previousEditor.focus();

    return previousEditor;

  }

  const existing = folderId === null

    ? null

    : data.getFolder(folderId, profileId);

  if (

    folderId !== null &&

    (!existing || existing.state !== "active")

  ) {

    throw new Error("Папка недоступна для редактирования.");

  }

  const destinationId = existing

    ? existing.parentId

    : parentId;

  const parent = destinationId === null

    ? null

    : data.getFolder(destinationId, profileId);

  if (

    destinationId !== null &&

    (!parent || parent.state !== "active")

  ) {

    throw new Error("Родительская папка недоступна.");

  }

  const library = data.getLibrary(profileId);

  const preferences = settings.getSection(

    "folders",

    profileId

  );

  const isRoot = destinationId === null;

  const draft = {

    name: existing?.name ?? "",

    color: existing?.color ?? "#799B99",

    icon: existing?.icon ?? "folder",

    cover: existing?.cover

      ? { ...existing.cover }

      : chooseFolderCover(library.folders),

    defaultVisibility: existing?.defaultVisibility ?? null

  };

  let closed = false;

  let saving = false;

  const previousFocus = document.activeElement;

  const inertStates = new Map();

  const titleId = `gallery-folder-editor-${crypto.randomUUID()}`;

  const overlay = element(

    "div",

    "gallery-dialog-overlay gallery-folder-editor-overlay"

  );

  const dialog = element(

    "section",

    "gallery-dialog gallery-folder-editor"

  );

  dialog.setAttribute("role", "dialog");

  dialog.setAttribute("aria-modal", "true");

  dialog.setAttribute("aria-labelledby", titleId);

  dialog.tabIndex = -1;


  // ------------------------------------------------
  // Dialog lifecycle
  // ------------------------------------------------

  function close(reason = "cancelled") {

    if (closed) return false;

    if (saving && reason === "cancelled") return false;

    closed = true;

    overlay.remove();

    for (const [node, wasInert] of inertStates) {

      node.inert = wasInert;

    }

    inertStates.clear();

    signal?.removeEventListener("abort", handleAbort);

    activeEditors.delete(root);

    if (

      reason !== "aborted" &&

      previousFocus instanceof HTMLElement &&

      previousFocus.isConnected

    ) {

      previousFocus.focus({ preventScroll: true });

    }

    onClose?.(reason);

    return true;

  }

  function handleAbort() {

    close("aborted");

  }

  function handleKeyboard(event) {

    if (event.key === "Escape") {

      event.preventDefault();

      event.stopPropagation();

      close();

      return;

    }

    if (event.key !== "Tab") return;

    const focusable = [...dialog.querySelectorAll(

      "button:not(:disabled), " +

      "input:not(:disabled), " +

      "select:not(:disabled), " +

      "[tabindex='0']"

    )].filter(node => node.getClientRects().length);

    if (!focusable.length) {

      event.preventDefault();

      dialog.focus();

      return;

    }

    const first = focusable[0];

    const last = focusable[focusable.length - 1];

    const current = document.activeElement;

    if (

      event.shiftKey &&

      (current === first || !focusable.includes(current))

    ) {

      event.preventDefault();

      last.focus();

    } else if (

      !event.shiftKey &&

      (current === last || !focusable.includes(current))

    ) {

      event.preventDefault();

      first.focus();

    }

  }

  dialog.addEventListener("keydown", handleKeyboard);


  // ------------------------------------------------
  // Header
  // ------------------------------------------------

  const header = element(

    "header",

    "gallery-dialog-header"

  );

  const title = element(

    "h2",

    "gallery-dialog-title",

    existing ? "Оформление папки" : "Новая папка"

  );

  title.id = titleId;

  const closeButton = button(

    "Закрыть",

    "gallery-icon-button",

    () => close(),

    "close"

  );

  header.append(title, closeButton);


  // ------------------------------------------------
  // Preview
  // ------------------------------------------------

  const body = element(

    "div",

    "gallery-dialog-body gallery-folder-editor-body"

  );

  const previewPanel = element(

    "div",

    "gallery-folder-editor-preview"

  );

  const previewHost = element(

    "div",

    "gallery-folder-preview-host"

  );

  const previewDescription = element(

    "p",

    "gallery-field-description",

    isRoot

      ? "Корневая папка"

      : "Вложенная папка"

  );

  const reroll = button(

    "Другая композиция",

    "gallery-secondary-button gallery-cover-reroll",

    () => {

      draft.cover = chooseFolderCover(

        data.getLibrary(profileId).folders,

        {

          excludeId: folderId,

          previous: draft.cover

        }

      );

      refreshPreview();

    },

    "shuffle"

  );

  reroll.hidden = !isRoot;

  previewPanel.append(

    previewHost,

    previewDescription,

    reroll

  );

  function refreshPreview() {

    previewHost.replaceChildren(

      createFolderCard({

        id: folderId ?? "preview",

        name: draft.name.trim() || "Новая папка",

        parentId: destinationId,

        color: draft.color,

        icon: draft.icon,

        cover: draft.cover

      }, {

        preview: true,

        settings: preferences

      })

    );

  }


  // ------------------------------------------------
  // Editor form
  // ------------------------------------------------

  const form = element(

    "form",

    "gallery-folder-editor-form"

  );

  const controls = element(

    "div",

    "gallery-folder-editor-controls"

  );

  function makeField(labelText, control, description = null) {

    const field = element("label", "gallery-field");

    field.append(

      element(

        "span",

        "gallery-field-label",

        labelText

      ),

      control

    );

    if (description) {

      field.append(

        element(

          "span",

          "gallery-field-description",

          description

        )

      );

    }

    return field;

  }

  const nameInput = element(

    "input",

    "gallery-input"

  );

  nameInput.type = "text";

  nameInput.required = true;

  nameInput.maxLength = 180;

  nameInput.autocomplete = "off";

  nameInput.placeholder = "Название папки";

  nameInput.value = draft.name;

  nameInput.addEventListener("input", () => {

    draft.name = nameInput.value;

    nameInput.setCustomValidity("");

    refreshPreview();

  });

  controls.append(

    makeField("Название", nameInput)

  );

  if (parent) {

    controls.append(

      element(

        "p",

        "gallery-field-description",

        `Расположение: ${parent.name}`

      )

    );

  }


  // ------------------------------------------------
  // Color selection
  // ------------------------------------------------

  const colorSection = element(

    "section",

    "gallery-folder-color-section"

  );

  const colorGrid = element(

    "div",

    "gallery-folder-color-grid"

  );

  const colorControls = element(

    "div",

    "gallery-folder-color-controls"

  );

  const picker = element(

    "input",

    "gallery-folder-color-picker"

  );

  picker.type = "color";

  picker.value = draft.color;

  picker.setAttribute("aria-label", "Цвет папки");

  const hexInput = element(

    "input",

    "gallery-input gallery-folder-hex-input"

  );

  hexInput.type = "text";

  hexInput.value = draft.color;

  hexInput.required = true;

  hexInput.maxLength = 7;

  hexInput.pattern = "#[0-9a-fA-F]{6}";

  hexInput.spellcheck = false;

  hexInput.autocomplete = "off";

  hexInput.setAttribute("aria-label", "HEX-код цвета");

  const swatches = [];

  function refreshSwatches() {

    for (const swatch of swatches) {

      const selected = swatch.dataset.color === draft.color;

      swatch.dataset.selected = String(selected);

      swatch.setAttribute(

        "aria-pressed",

        String(selected)

      );

    }

  }

  function setColor(value) {

    draft.color = normalizeColor(value);

    picker.value = draft.color;

    hexInput.value = draft.color;

    hexInput.setCustomValidity("");

    refreshSwatches();

    refreshPreview();

  }

  for (const color of FOLDER_COLORS) {

    const swatch = element(

      "button",

      "gallery-folder-color-swatch"

    );

    swatch.type = "button";

    swatch.dataset.color = color;

    swatch.title = color;

    swatch.setAttribute("aria-label", color);

    swatch.style.setProperty(

      "--gallery-swatch-color",

      color

    );

    swatch.style.setProperty(

      "--gallery-swatch-text",

      getFolderTextColor(color)

    );

    swatch.append(

      createIcon("check", { size: 14 })

    );

    swatch.addEventListener(

      "click",

      () => setColor(color)

    );

    swatches.push(swatch);

    colorGrid.append(swatch);

  }

  picker.addEventListener("input", () => {

    setColor(picker.value);

  });

  hexInput.addEventListener("input", () => {

    if (validColor(hexInput.value)) {

      setColor(hexInput.value);

    } else {

      hexInput.setCustomValidity(

        "Введите полный HEX-код цвета."

      );

    }

  });

  colorControls.append(picker, hexInput);

  colorSection.append(

    element("h3", "gallery-field-label", "Цвет папки"),

    colorGrid,

    colorControls

  );

  controls.append(colorSection);


  // ------------------------------------------------
  // Folder symbol
  // ------------------------------------------------

  const iconSection = element(

    "section",

    "gallery-folder-icon-section"

  );

  const iconGrid = element(

    "div",

    "gallery-folder-icon-grid"

  );

  const iconButtons = [];

  function refreshIcons() {

    for (const control of iconButtons) {

      const selected = control.dataset.icon === draft.icon;

      control.dataset.selected = String(selected);

      control.setAttribute(

        "aria-pressed",

        String(selected)

      );

    }

  }

  for (const definition of FOLDER_ICONS) {

    const control = element(

      "button",

      "gallery-folder-icon-option"

    );

    control.type = "button";

    control.dataset.icon = definition.id;

    control.title = definition.name;

    control.setAttribute(

      "aria-label",

      definition.name

    );

    control.append(

      createIcon(definition.id, { size: 21 })

    );

    control.addEventListener("click", () => {

      draft.icon = definition.id;

      refreshIcons();

      refreshPreview();

    });

    iconButtons.push(control);

    iconGrid.append(control);

  }

  iconSection.append(

    element("h3", "gallery-field-label", "Символ"),

    iconGrid,

    element(

      "p",

      "gallery-field-description",

      isRoot

        ? "Символ отображается в боковой панели."

        : "Символ отображается на карточке и в боковой панели."

    )

  );

  controls.append(iconSection);


  // ------------------------------------------------
  // Folder visibility preference
  // ------------------------------------------------

  const visibility = element(

    "select",

    "gallery-select"

  );

  const inheritedVisibility = parent

    ? data.resolveFolderVisibility(parent.id, profileId)

    : "public";

  for (const [value, label] of [

    [

      "",

      inheritedVisibility === "public"

        ? "Наследовать — публичные"

        : "Наследовать — приватные"

    ],

    ["public", "Публичные изображения"],

    ["private", "Приватные изображения"]

  ]) {

    const option = element("option", "", label);

    option.value = value;

    visibility.append(option);

  }

  visibility.value = draft.defaultVisibility ?? "";

  visibility.addEventListener("change", () => {

    draft.defaultVisibility = visibility.value || null;

  });

  controls.append(

    makeField(

      "Видимость новых изображений",

      visibility,

      "Настройка применяется только к новым импортам. Публичная публикация требует подтверждения."

    )

  );


  // ------------------------------------------------
  // Validation feedback
  // ------------------------------------------------

  const errorMessage = element(

    "p",

    "gallery-dialog-error"

  );

  errorMessage.hidden = true;

  errorMessage.setAttribute("role", "alert");

  function showError(error) {

    if (closed) return;

    errorMessage.textContent =

      error?.message ||

      "Не удалось сохранить папку.";

    errorMessage.hidden = false;

  }

  controls.append(errorMessage);

  body.append(previewPanel, controls);


  // ------------------------------------------------
  // Footer
  // ------------------------------------------------

  const footer = element(

    "footer",

    "gallery-dialog-footer"

  );

  const cancelButton = button(

    "Отмена",

    "gallery-secondary-button",

    () => close()

  );

  const saveButton = element(

    "button",

    "gallery-primary-button",

    existing ? "Сохранить" : "Создать папку"

  );

  saveButton.type = "submit";

  footer.append(cancelButton, saveButton);

  form.append(body, footer);


  // ------------------------------------------------
  // Save state
  // ------------------------------------------------

  function setSaving(value) {

    saving = value === true;

    dialog.dataset.busy = String(saving);

    dialog.setAttribute("aria-busy", String(saving));

    for (const control of dialog.querySelectorAll(

      "button, input, select"

    )) {

      control.disabled = saving;

    }

    saveButton.textContent = saving

      ? "Сохранение…"

      : existing ? "Сохранить" : "Создать папку";

  }

  form.addEventListener("submit", async event => {

    event.preventDefault();

    if (closed || saving || signal?.aborted) return;

    errorMessage.hidden = true;

    const name = draft.name.trim();

    if (!name) {

      nameInput.setCustomValidity(

        "Введите название папки."

      );

      nameInput.reportValidity();

      return;

    }

    if (!form.reportValidity()) return;

    const changes = {

      name,

      color: normalizeColor(hexInput.value),

      icon: draft.icon,

      defaultVisibility: draft.defaultVisibility

    };

    if (isRoot) {

      changes.cover = { ...draft.cover };

    }

    setSaving(true);

    let result;

    try {

      result = existing

        ? await data.updateFolder(

            existing.id,

            changes,

            {

              profileId,

              expectedRevision: library.revision

            }

          )

        : await data.createFolder({

            ...changes,

            parentId: destinationId,

            profileId

          });

    } catch (error) {

      if (!closed) {

        setSaving(false);

        showError(error);

      }

      return;

    }

    if (closed) return;

    setSaving(false);

    close("saved");

    if (typeof onSaved === "function") {

      try {

        await onSaved(result);

      } catch (error) {

        console.error(

          "Gallery folder saved callback:",

          error

        );

      }

    }

  });


  // ------------------------------------------------
  // Mount dialog
  // ------------------------------------------------

  dialog.append(header, form);

  overlay.append(dialog);

  for (const node of root.children) {

    if (!(node instanceof HTMLElement)) continue;

    inertStates.set(node, node.inert);

    node.inert = true;

  }

  root.append(overlay);

  const controller = Object.freeze({

    element: overlay,

    close,

    focus: () => {

      dialog.focus({ preventScroll: true });

    },

    isSaving: () => saving

  });

  activeEditors.set(root, controller);

  signal?.addEventListener(

    "abort",

    handleAbort,

    { once: true }

  );

  refreshSwatches();

  refreshIcons();

  refreshPreview();

  nameInput.focus({ preventScroll: true });

  return controller;

}


// ==================================================
// Editor cleanup
// ==================================================

export function closeFolderEditor(root) {

  return activeEditors.get(root)?.close() ?? false;

}


// ==================================================
// Public interface
// ==================================================

export default Object.freeze({

  version: FOLDER_APPEARANCE_VERSION,

  colors: FOLDER_COLORS,

  icons: FOLDER_ICONS,

  coverConfig: COVER_CONFIG,

  getFolderTextColor,

  getCoverCombinations,

  chooseFolderCover,

  createContourLayer,

  createLightLayer,

  createRootFolderCard,

  createSubfolderCard,

  createFolderCard,

  openFolderEditor,

  closeFolderEditor

});
