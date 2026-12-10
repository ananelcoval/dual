/**
 * DUAL. — Appearance Gallery
 *
 * Foundation 01.8
 * Version 1.0.0
 *
 * Presentation and editing interface.
 *
 * Appearance records, calendar resolution,
 * persistence and validation remain owned
 * by core/session-appearance.js.
 */

import CONFIG from "../core/config.js";

import registry from "../core/registry.js";

import themes from "../core/themes.js";

import applicationAppearance
  from "../core/application-appearance.js";

import {
  createApplicationIcon
} from "./dom.js";

import sessionAppearance
  from "../core/session-appearance.js";

import illustrationResolver
  from "../core/illustration-resolver.js";
import {
  getPolaroidPreset,
  DEFAULT_SYSTEM_ILLUSTRATION
} from "../core/appearance-presets.js";

import {
  getAppearanceIcons,
  getAppearanceIcon,
  getAppearanceIconGroups,
  createAppearanceIcon
} from "../core/appearance-icons.js";
import {
  getPatterns,
  getPatternGroups,
  createPatternPreview
} from "../core/appearance-patterns.js";

import {
  getFonts,
  getFontFamily
} from "../core/typography.js";

import {
  breakPhrases
} from "./session-screen.js";


// ==================================================
// Configuration
// ==================================================

export const APPEARANCE_GALLERY_VERSION = "1.1.0";

const SCOPES = Object.freeze([

  {
    id: "system",
    label: "DUAL.",
    description: "Системные экраны"
  },

  {
    id: "ananel",
    label: "Ananel.",
    description: "Рабочий стол"
  },

  {
    id: "milena",
    label: "Milena.",
    description: "Рабочий стол"
  }

]);

const TABS = Object.freeze([

  {
    id: "gallery",
    label: "Оформления"
  },

  {
    id: "collections",
    label: "Коллекции"
  },

  {
    id: "calendar",
    label: "Календарь"
  },

  {
    id: "applications",
    label: "Приложения"
  },

  {
    id: "settings",
    label: "Настройки"
  }

]);

const PALETTE_FIELDS = Object.freeze([

  ["background", "Основной фон"],

  ["panel", "Поверхность панели"],

  ["text", "Основной текст"],

  ["muted", "Второстепенный текст"],

  ["accent", "Акцентный цвет"],

  ["border", "Границы"],

  ["clock", "Часы"],

  ["onAccent", "Текст на акценте"],

  ["details", "Детали"]

]);

const DESKTOP_LEVELS = Object.freeze([

  {
    id: "none",
    label: "Без оформления"
  },

  {
    id: "light",
    label: "Light"
  },

  {
    id: "medium",
    label: "Medium"
  },

  {
    id: "full",
    label: "Full"
  },

  {
    id: "custom",
    label: "Custom"
  }

]);

const DESKTOP_FIELDS = Object.freeze([

  ["pattern", "Декоративный узор"],

  ["background", "Основной фон"],

  ["systemBar", "Системная панель"],

  ["signature", "Цвет подписи"],

  ["widgetAccents", "Акценты виджетов"],

  ["systemIcons", "Системные иконки"]

]);

const RULE_TYPES = Object.freeze([

  ["annual-date", "Ежегодная дата"],

  ["annual-range", "Ежегодный период"],

  ["one-time-date", "Однократная дата"],

  ["one-time-range", "Однократный период"]

]);

const ORIGIN_LABELS = Object.freeze({

  builtin: "Встроенное",

  "user-seed": "Пользовательское",

  user: "Пользовательское"

});

const MAX_IMPORT_SIZE =
  1024 * 1024;

const DEFAULT_PREVIEW_WIDTH = 360;

const DEFAULT_PREVIEW_HEIGHT = 225;


// ==================================================
// Errors
// ==================================================

export class AppearanceGalleryError extends Error {

  constructor(
    message,
    code = "APPEARANCE_GALLERY_ERROR"
  ) {

    super(message);

    this.name =
      "AppearanceGalleryError";

    this.code = code;

  }

}

function fail(message, code) {

  return new AppearanceGalleryError(

    message,

    code

  );

}


// ==================================================
// Utilities
// ==================================================

function clone(value) {

  return structuredClone(value);

}

function element(

  tag,

  className = "",

  text = null

) {

  const node =
    document.createElement(tag);

  if (className) {

    node.className =
      className;

  }

  if (text !== null) {

    node.textContent =
      String(text);

  }

  return node;

}

function button(

  text,

  className,

  onClick

) {

  const node =
    element(

      "button",

      className,

      text

    );

  node.type = "button";

  node.addEventListener(

    "click",

    onClick

  );

  return node;

}

function label(text, control) {

  const wrapper =
    element(

      "label",

      "appearance-field"

    );

  wrapper.append(

    element(

      "span",

      "appearance-field-label",

      text

    ),

    control

  );

  return wrapper;

}

function textInput(

  value = "",

  placeholder = ""

) {

  const input =
    element(

      "input",

      "appearance-input"

    );

  input.type = "text";

  input.value =
    value ?? "";

  input.placeholder =
    placeholder;

  return input;

}

function checkbox(

  text,

  checked,

  onChange

) {

  const wrapper =
    element(

      "label",

      "appearance-checkbox"

    );

  const input =
    element("input");

  input.type =
    "checkbox";

  input.checked =
    checked === true;

  input.addEventListener(

    "change",

    () => onChange(

      input.checked

    )

  );

  wrapper.append(

    input,

    element(

      "span",

      "",

      text

    )

  );

  return wrapper;

}

function select(

  options,

  value,

  onChange

) {

  const node =
    element(

      "select",

      "appearance-select"

    );

  for (const option of options) {

    const item =
      element("option");

    item.value =
      option.value;

    item.textContent =
      option.label;

    item.disabled =
      option.disabled === true;

    node.append(item);

  }

  if (value != null) {

    node.value =
      String(value);

  }

  node.addEventListener(

    "change",

    () => onChange?.(

      node.value

    )

  );

  return node;

}

function normalizeHex(

  value,

  fallback = "#483B32"

) {

  if (

    typeof value !== "string" ||

    !/^#[0-9a-f]{6}$/i.test(value)

  ) {

    return fallback;

  }

  return value.toUpperCase();

}

function colorInput(

  value,

  onChange

) {

  const wrapper =
    element(

      "div",

      "appearance-color-control"

    );

  const picker =
    element(

      "input",

      "appearance-color-picker"

    );

  picker.type =
    "color";

  picker.value =
    normalizeHex(value);

  const text =
    textInput(

      picker.value.toUpperCase()

    );

  text.maxLength = 7;

  text.setAttribute(

    "aria-label",

    "HEX-цвет"

  );

  function commit(value) {

    if (

      !/^#[0-9a-f]{6}$/i.test(value)

    ) {

      text.setCustomValidity(

        "Используйте формат #RRGGBB."

      );

      return;

    }

    text.setCustomValidity("");

    const normalized =
      value.toUpperCase();

    picker.value =
      normalized;

    text.value =
      normalized;

    onChange(normalized);

  }

  picker.addEventListener(

    "input",

    () => commit(

      picker.value

    )

  );

  text.addEventListener(

    "change",

    () => commit(

      text.value.trim()

    )

  );

  wrapper.append(

    picker,

    text

  );

  return wrapper;

}

function rangeInput({

  value,

  min,

  max,

  step,

  format,

  onChange

}) {

  const wrapper =
    element(

      "div",

      "appearance-range-control"

    );

  const input =
    element("input");

  input.type =
    "range";

  input.min =
    String(min);

  input.max =
    String(max);

  input.step =
    String(step);

  input.value =
    String(value);

  const output =
    element(

      "output",

      "appearance-range-value",

      format(Number(input.value))

    );

  input.addEventListener(

    "input",

    () => {

      const number =
        Number(input.value);

      output.textContent =
        format(number);

      onChange(number);

    }

  );

  wrapper.append(

    input,

    output

  );

  return wrapper;

}

function localDate() {

  const date = new Date();

  return [

    date.getFullYear(),

    String(date.getMonth() + 1)
      .padStart(2, "0"),

    String(date.getDate())
      .padStart(2, "0")

  ].join("-");

}

function getCollectionId(appearance) {

  return appearance?.collectionId ||
    "custom";

}

function getAppearanceName(appearance) {

  return appearance?.name ||

    appearance?.label ||

    appearance?.id ||

    "Без названия";

}

function getPatternSettings(appearance) {

  return clone(

    appearance?.background?.pattern ||

    {

      id: "plain",

      colors: ["#483B32"],

      opacity: 0.15,

      scale: 1,

      density: 1,

      rotation: 0,

      animated: false

    }

  );

}

function getPreviewURL(preview) {

  const url =

    typeof preview === "string"

      ? preview

      : preview?.dataURL;

  if (

    typeof url === "string" &&

    url.startsWith("data:image/svg+xml")

  ) {

    return url;

  }

  return null;

}

function downloadJSON(

  filename,

  value

) {

  const content =
    JSON.stringify(

      value,

      null,

      2

    );

  const blob = new Blob(

    [content],

    {

      type: "application/json"

    }

  );

  const url =
    URL.createObjectURL(blob);

  try {

    const link =
      document.createElement("a");

    link.href =
      url;

    link.download =
      filename;

    document.body.append(link);

    link.click();

    link.remove();

  } finally {

    setTimeout(

      () => URL.revokeObjectURL(url),

      1000

    );

  }

}

function getErrorMessage(error) {

  return (

    error?.message ||

    "Не удалось выполнить действие."

  );

}


// ==================================================
// Local interface icons
// ==================================================

function icon(name, size = 18) {

  const definitions = {

    plus: [

      "M12 5v14",

      "M5 12h14"

    ],

    close: [

      "M6 6l12 12",

      "M18 6L6 18"

    ],

    check: [

      "M5 12l4 4L19 6"

    ],

    edit: [

      "M12 20H4v-8L16 0l8 8-12 12",

      "M13 3l8 8"

    ],

    calendar: [

      "M4 5h16v16H4z",

      "M8 2v6",

      "M16 2v6",

      "M4 10h16"

    ],

    eye: [

      "M2 12s4-7 10-7 10 7 10 7-4 7-10 7-10-7-10-7Z",

      "M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z"

    ],

    copy: [

      "M8 8h12v12H8z",

      "M16 4H4v12"

    ],

    download: [

      "M12 3v12",

      "M7 10l5 5 5-5",

      "M4 17v4h16v-4"

    ],

    upload: [

      "M12 17V5",

      "M7 10l5-5 5 5",

      "M4 17v4h16v-4"

    ],

    refresh: [

      "M20 11a8 8 0 1 0-2 6",

      "M20 4v7h-7"

    ],

    trash: [

      "M4 6h16",

      "M9 6V3h6v3",

      "M6 6l1 15h10l1-15",

      "M10 10v7",

      "M14 10v7"

    ],

    settings: [

      "M4 7h16",

      "M4 17h16",

      "M8 4v6",

      "M16 14v6"

    ],

    search: [

      "M10 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14Z",

      "M15 15l6 6"

    ],

    folder: [

      "M3 6h7l2 3h9v12H3z"

    ],

    warning: [

      "M12 3L2 21h20Z",

      "M12 9v5",

      "M12 17v.1"

    ],

    coffee: [

      "M3 8h14v5a6 6 0 0 1-6 6H9a6 6 0 0 1-6-6Z",

      "M17 9h2a3 3 0 0 1 0 6h-2",

      "M6 2v3",

      "M10 2v3",

      "M14 2v3",

      "M2 22h19"

    ]

  };

  const namespace =
    "http://www.w3.org/2000/svg";

  const svg =
    document.createElementNS(

      namespace,

      "svg"

    );

  const attributes = {

    viewBox: "0 0 24 24",

    width: size,

    height: size,

    fill: "none",

    stroke: "currentColor",

    "stroke-width": 1.5,

    "stroke-linecap": "round",

    "stroke-linejoin": "round",

    "aria-hidden": "true",

    focusable: "false"

  };

  for (const [key, value] of

    Object.entries(attributes)

  ) {

    svg.setAttribute(

      key,

      String(value)

    );

  }

  svg.classList.add(

    "appearance-icon"

  );

  for (const definition of definitions[name] || []) {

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

function iconButton(

  name,

  title,

  onClick,

  className = ""

) {

  const node =
    button(

      "",

      [

        "appearance-icon-button",

        className

      ].filter(Boolean).join(" "),

      onClick

    );

  node.title =
    title;

  node.setAttribute(

    "aria-label",

    title

  );

  node.append(

    icon(name)

  );

  return node;

}

// ==================================================
// System polaroid visual preview
// ==================================================

function createPolaroidPreview(
  appearance,
  {
    compact = false
  } = {}
) {

  const presentation =
    sessionAppearance.resolvePolaroidPresentation(
      appearance
    );

  const frame = element(
    "figure",
    "appearance-polaroid-preview"
  );

  frame.dataset.compact =
    String(compact);

  frame.dataset.enabled =
    String(presentation.enabled);

  frame.dataset.footer =
    String(presentation.showFooter);

  for (const [key, value] of
    Object.entries(presentation.variables)
  ) {

    frame.style.setProperty(key, value);

  }

  const photograph = element(
    "div",
    "appearance-polaroid-photo"
  );

  const image = element(
    "img",
    "appearance-polaroid-photo-image"
  );

  image.alt =
    "Предпросмотр системной иллюстрации";

  image.loading = "lazy";

  image.decoding = "async";

  const fallback = element(
    "div",
    "appearance-polaroid-photo-placeholder"
  );

  fallback.append(
    createAppearanceIcon(
      "camera",
      {
        size: compact ? 16 : 34
      }
    )
  );

  const defaultSource =
    DEFAULT_SYSTEM_ILLUSTRATION;

  const illustration =
    appearance.illustrations?.system;

  const requestedSource =
    illustration?.automatic === false
      ? defaultSource
      : illustration?.source || defaultSource;

  function resolveLocalAsset(reference) {

    if (
      typeof reference !== "string" ||
      !/^assets\/[a-zA-Z0-9_./-]+\.(png|jpe?g|webp|avif)$/i
        .test(reference) ||
      reference.includes("..") ||
      reference.includes("//")
    ) {

      return null;

    }

    return new URL(
      `../${reference}`,
      import.meta.url
    ).href;

  }

  const defaultURL =
    resolveLocalAsset(defaultSource);

  const requestedURL =
    resolveLocalAsset(requestedSource);

  const sourceURL =
    requestedURL || defaultURL;

  image.hidden = true;

  fallback.hidden = false;

  image.addEventListener("load", () => {

    image.hidden = false;

    fallback.hidden = true;

  });

  image.addEventListener("error", () => {

    if (
      defaultURL &&
      image.src !== defaultURL
    ) {

      image.src = defaultURL;

      return;

    }

    image.hidden = true;

    fallback.hidden = false;

  });

  photograph.append(
    fallback,
    image
  );

  frame.append(photograph);

  if (sourceURL) {

    image.src = sourceURL;

  }

  if (!presentation.enabled ||
      !presentation.showFooter) {

    return frame;

  }

  const footer = element(
    "figcaption",
    "appearance-polaroid-preview-footer"
  );

  footer.append(
    element(
      "span",
      "appearance-polaroid-preview-year",
      presentation.yearLabel
    )
  );

  if (presentation.showDivider) {

    const divider = element(
      "span",
      "appearance-polaroid-preview-divider"
    );

    divider.setAttribute(
      "aria-hidden",
      "true"
    );

    footer.append(divider);

  }

  const caption = element(
    "span",
    "appearance-polaroid-preview-text"
  );

  caption.hidden =
    !presentation.showText;

  caption.textContent =
    presentation.text;

  caption.title =
    presentation.text;

  footer.append(caption);

  if (presentation.showIcon) {

    const symbol =
      createAppearanceIcon(
        presentation.iconId,
        {
          size: presentation.geometry.iconSize,
          strokeWidth: 1.25,
          decorative: true
        }
      );

    if (symbol) {

      const wrapper = element(
        "span",
        "appearance-polaroid-preview-symbol"
      );

      wrapper.append(symbol);

      footer.append(wrapper);

    }

  }

  frame.append(footer);

  return frame;

}

// ==================================================
// Visual appearance preview
// ==================================================

export function createAppearancePreview(

  appearance,

  {

    scope = "system",

    patternPreview = null,

    compact = false

  } = {}

) {

  const palette =
    appearance.palette || {};

  const preview =
    element(

      "div",

      "appearance-visual-preview"

    );

  preview.dataset.scope =
    scope;

  preview.dataset.compact =
    String(compact);

  for (const [key, value] of

    Object.entries(palette)

  ) {

    if (

      typeof value === "string" &&

      /^#[0-9a-f]{6}$/i.test(value)

    ) {

      preview.style.setProperty(

        `--preview-${key}`,

        value

      );

    }

  }

  preview.style.backgroundColor =

    normalizeHex(

      palette.background,

      "#E4D5C6"

    );

  const patternLayer =
    element(

      "div",

      "appearance-preview-pattern"

    );

  let patternURL =
    getPreviewURL(patternPreview);

  if (!patternURL) {

    try {

      const pattern =
        getPatternSettings(appearance);

      const rendered =
        createPatternPreview(

          pattern,

          {

            width:
              DEFAULT_PREVIEW_WIDTH,

            height:
              DEFAULT_PREVIEW_HEIGHT

          }

        );

      patternURL =
        getPreviewURL(rendered);

    } catch {

      patternURL = null;

    }

  }

  if (

    appearance.background?.type === "pattern" &&

    patternURL

  ) {

    patternLayer.style.backgroundImage =

      `url("${patternURL.replace(/"/g, "%22")}")`;

    patternLayer.style.backgroundSize =

      "100% 100%";

  }

  preview.append(patternLayer);

  if (scope === "system") {

    const layout =
      element(

        "div",

        "appearance-preview-system"

      );

    const left =
      element(

        "div",

        "appearance-preview-system-left"

      );

    const brand =
      element(

        "div",

        "appearance-preview-brand",

        "DUAL"

      );

    brand.append(

      element(

        "span",

        "appearance-preview-dot",

        "."

      )

    );

    left.append(

      brand,

      element(

        "div",

        "appearance-preview-clock",

        "11:30"

      ),

      element(

        "div",

        "appearance-preview-date",

        "7 ДЕКАБРЯ 2026"

      ),

      element(

        "div",

        "appearance-preview-weekday",

        "понедельник"

      )

    );
    left.append(
      createPolaroidPreview(
        appearance,
        { compact: true }
      )
    );
    const panel =
      element(

        "div",

        "appearance-preview-system-panel"

      );

    panel.append(

      element(

        "div",

        "appearance-preview-eyebrow",

        "РАБОЧЕЕ ПРОСТРАНСТВО"

      ),

      element(

        "div",

        "appearance-preview-heading",

        "Продолжим?"

      ),

      element(

        "div",

        "appearance-preview-line"

      ),

      element(

        "div",

        "appearance-preview-small-text",

        "Рабочий день"

      ),

      element(

        "div",

        "appearance-preview-context"

      ),

      element(

        "div",

        "appearance-preview-toggle",

        "AUTO     OFFLINE"

      ),

      element(

        "div",

        "appearance-preview-button",

        "Продолжить сессию"

      )

    );

    layout.append(

      left,

      panel

    );

    preview.append(layout);

  } else {

    // A schematic preview of the decorative
    // workspace layer, not a replacement
    // for the user's actual desktop theme.

    const layout =
      element(

        "div",

        "appearance-preview-desktop"

      );

    const bar =
      element(

        "div",

        "appearance-preview-desktop-bar"

      );

    bar.append(

      element(

        "span",

        "",

        "DUAL."

      ),

      element(

        "span",

        "",

        scope + "."

      )

    );

    const content =
      element(

        "div",

        "appearance-preview-desktop-content"

      );

    const signature =
      element(

        "div",

        "appearance-preview-signature",

        "Всё под контролем."

      );

    const widgets =
      element(

        "div",

        "appearance-preview-widgets"

      );

    for (let index = 0; index < 3; index++) {

      widgets.append(

        element(

          "div",

          "appearance-preview-widget"

        )

      );

    }

    content.append(

      signature,

      widgets

    );

    const dock =
      element(

        "div",

        "appearance-preview-dock"

      );

    for (let index = 0; index < 5; index++) {

      dock.append(

        element(

          "span",

          "appearance-preview-dock-icon"

        )

      );

    }

    layout.append(

      bar,

      content,

      dock

    );

    preview.append(layout);

  }

  preview.setAttribute(

    "aria-label",

    `Предпросмотр: ${getAppearanceName(appearance)}`

  );

  return preview;

}


// ==================================================
// Default editor draft
// ==================================================

function createDraft(

  appearance,

  collectionId

) {

  if (appearance) {

    return clone(appearance);

  }

  return {

    name: "",

    label: "",

    collectionId:
      collectionId || "custom",

    enabled: true,

    palette: {

      background: "#E4D5C6",

      panel: "#F8F2EA",

      text: "#483B32",

      muted: "#776457",

      accent: "#722D38",

      border: "#A68F7C",

      clock: "#483B32",

      onAccent: "#FFFFFF",

      details: "#917D6C"

    },

    background: {

      type: "pattern",

      image: {

        source: null,

        fit: "cover",

        position: "center"

      },

      pattern: {

        id: "stripes",

        colors: ["#F7EFE5"],

        opacity: 0.65,

        scale: 1,

        density: 1,

        rotation: 0,

        animated: false

      }

    },

    availability: {

      system: true,

      ananel: true,

      milena: true

    },

    activation: {

      manualAllowed: true,

      automaticEnabled: false,

      rules: []

    },

    illustrations: {

      system: {

        source: null,

        automatic: true,

        aspectRatio: "16:9"

      },

      ananel: {

        source: null,

        automatic: true,

        aspectRatio: "1:1"

      },

      milena: {

        source: null,

        automatic: true,

        aspectRatio: "1:1"

      }

    }

  };

}


// ==================================================
// Appearance gallery controller
// ==================================================

export function createAppearanceGallery({

  initialScope = "system",

  onClose = null,

  onError = null,

  onPreviewRequest = null,

  onUploadMedia = null

} = {}) {

  let destroyed = false;

  let mounted = false;

  let opened = false;

  let busy = false;

  let scope =

    SCOPES.some(

      item => item.id === initialScope

    )

      ? initialScope

      : "system";

  let activeTab =
    "gallery";
  
  let selectedAppearanceAppId = 
    "gallery";
  
  let collectionFilter =
    "all";

  let searchQuery =
    "";

  let includeDisabled =
    false;

  let editor = null;

  let confirmation = null;

  let previewId = null;

  let previewScope = null;

  let statusMessage = null;

  let errorMessage = null;

  let unsubscribe = null;

  let returnFocus = null;

  let editorReturnFocus = null;

  let calendarDate =
    localDate();

  let simulationResult = null;

  let renderQueued = false;

  let lastGalleryRevision = 0;

  const cleanup = [];

  const root =
    element(

      "section",

      "appearance-gallery"

    );

  root.hidden = true;

  root.setAttribute(

    "aria-label",

    "Персонализация DUAL"

  );

  const header =
    element(

      "header",

      "appearance-gallery-header"

    );

  const navigation =
    element(

      "nav",

      "appearance-gallery-navigation"

    );

  const feedback =
    element(

      "div",

      "appearance-gallery-feedback"

    );

  const content =
    element(

      "div",

      "appearance-gallery-content"

    );

  const dialogHost =
    element(

      "div",

      "appearance-gallery-dialog-host"

    );

  dialogHost.hidden = true;

  root.append(

    header,

    navigation,

    feedback,

    content,

    dialogHost

  );

  const importInput =
    element("input");

  importInput.type =
    "file";

  importInput.accept =
    ".json,application/json";

  importInput.hidden = true;

  root.append(importInput);


  // =================================================
  // State and feedback
  // ==================================================

  function getRevision() {

    return sessionAppearance
      .getState().revision;

  }

  function getMutationOptions(

    extra = {}

  ) {

    return {

      expectedRevision:
        getRevision(),

      operationId:

        sessionAppearance
          .createOperationId(),

      ...extra

    };

  }

  function reportError(error) {

    errorMessage =
      getErrorMessage(error);

    statusMessage = null;

    if (typeof onError === "function") {

      onError(error);

    }

    renderFeedback();

  }

  function showStatus(message) {

    statusMessage = message;

    errorMessage = null;

    renderFeedback();

  }

  function clearFeedback() {

    statusMessage = null;

    errorMessage = null;

    renderFeedback();

  }

  function renderFeedback() {

    feedback.replaceChildren();

    if (errorMessage) {

      const message =
        element(

          "div",

          "appearance-feedback-error"

        );

      message.setAttribute(

        "role",

        "alert"

      );

      message.append(

        icon("warning"),

        element(

          "span",

          "",

          errorMessage

        )

      );

      feedback.append(message);

    } else if (statusMessage) {

      const message =
        element(

          "div",

          "appearance-feedback-status"

        );

      message.setAttribute(

        "role",

        "status"

      );

      message.append(

        icon("check"),

        element(

          "span",

          "",

          statusMessage

        )

      );

      feedback.append(message);

    }

    if (busy) {

      feedback.append(

        element(

          "div",

          "appearance-feedback-pending",

          "Сохранение изменений…"

        )

      );

    }

    root.dataset.busy =
      String(busy);

  }

  async function mutate(

    operation,

    {

      message = "Изменения сохранены.",

      refresh = true,

      closeEditorOnSuccess = false

    } = {}

  ) {

    if (destroyed || busy) {

      return null;

    }

    busy = true;

    clearFeedback();

    renderFeedback();

    try {

      const result =
        await operation();

      if (destroyed) {

        return result;

      }

      if (closeEditorOnSuccess) {

        closeEditor({

          force: true

        });

      }

      showStatus(message);

      return result;

    } catch (error) {

      if (!destroyed) {

        reportError(error);

      }

      return null;

    } finally {

      busy = false;

      if (!destroyed) {

        renderFeedback();

        if (refresh) {
          renderHeader();
          renderContent();

        }

      }

    }

  }


  // =================================================
  // Gallery data
  // ==================================================

  function getGalleryModel() {

    const model =
      sessionAppearance.getGallery({

        scope,

        collectionId:

          collectionFilter === "all"

            ? null

            : collectionFilter,

        includeDisabled,

        previewWidth:
          DEFAULT_PREVIEW_WIDTH,

        previewHeight:
          DEFAULT_PREVIEW_HEIGHT

      });

    lastGalleryRevision =
      model.revision;

    const query =
      searchQuery.trim()
        .toLocaleLowerCase("ru");

    if (!query) {

      return model;

    }

    return {

      ...model,

      entries:

        model.entries.filter(entry =>

          [

            entry.name,

            entry.label,

            entry.collectionName

          ]

            .filter(Boolean)

            .join(" ")

            .toLocaleLowerCase("ru")

            .includes(query)

        )

    };

  }

  function getCollections() {

    return sessionAppearance
      .getCollections();

  }

  function getCollectionOptions() {

    return getCollections().map(

      collection => ({

        value:
          collection.id,

        label:
          collection.name ||
          collection.label ||
          collection.id

      })

    );

  }


  // =================================================
  // Preview lifecycle
  // ==================================================

  async function clearPreview() {

    if (previewScope === null) {

      return;

    }

    const previousScope =
      previewScope;

    previewId = null;

    previewScope = null;

    try {

      await sessionAppearance.clearPreview(

        previousScope

      );

    } catch (error) {

      reportError(error);

    }

    root.dataset.preview =
      "false";

  }

  async function startPreview(appearanceId) {

    if (busy || destroyed) {

      return;

    }

    try {

      await clearPreview();

      await sessionAppearance.startPreview(

        scope,

        appearanceId

      );

      previewId =
        appearanceId;

      previewScope =
        scope;

      root.dataset.preview =
        "true";

      renderHeader();

      renderContent();

      if (

        typeof onPreviewRequest ===
          "function"

      ) {

        await onPreviewRequest({

          scope,

          appearanceId,

          temporary: true

        });

      }

    } catch (error) {

      reportError(error);

    }

  }

  async function activateAppearance(

    appearanceId

  ) {

    return mutate(

      async () => {

        await sessionAppearance
          .activateAppearance(

            scope,

            appearanceId,

            getMutationOptions()

          );

        await clearPreview();

      },

      {

        message:

          "Ручное оформление активировано."

      }

    );

  }

  async function activateAutomatic() {

    return mutate(

      async () => {

        await sessionAppearance
          .activateAutomaticMode(

            scope,

            getMutationOptions()

          );

        await clearPreview();

      },

      {

        message:

          "Автоматический календарный режим включён."

      }

    );

  }


  // =================================================
  // Scope navigation
  // ==================================================

  async function setScope(nextScope) {

    if (

      busy ||

      editor ||

      confirmation ||

      scope === nextScope ||

      !SCOPES.some(

        item => item.id === nextScope

      )

    ) {

      return false;

    }

    await clearPreview();

    scope = nextScope;

    collectionFilter =
      "all";

    simulationResult =
      null;

    clearFeedback();

    render();

    return true;

  }

  function setTab(tab) {

    if (

      busy ||

      editor ||

      confirmation ||

      !TABS.some(

        item => item.id === tab

      )

    ) {

      return;

    }

    activeTab =
      tab;

    clearFeedback();

    renderNavigation();

    renderContent();

  }


  // =================================================
  // Header
  // ==================================================

  function renderHeader() {

    const heading =
      element(

        "div",

        "appearance-gallery-heading"

      );

    const titleGroup =
      element(

        "div",

        "appearance-gallery-title-group"

      );

    titleGroup.append(

      element(

        "span",

        "appearance-gallery-eyebrow",

        "ПЕРСОНАЛИЗАЦИЯ"

      ),

      element(

        "h1",

        "appearance-gallery-title",

        "Оформления"

      )

    );

    heading.append(

      titleGroup,

      iconButton(

        "close",

        "Закрыть персонализацию",

        () => void close()

      )

    );

    const scopeSelector =
      element(

        "div",

        "appearance-scope-selector"

      );

    scopeSelector.setAttribute(

      "role",

      "group"

    );

    scopeSelector.setAttribute(

      "aria-label",

      "Пространство персонализации"

    );

    for (const item of SCOPES) {

      const control =
        button(

          "",

          "appearance-scope-option",

          () => void setScope(item.id)

        );

      control.dataset.scope =
        item.id;

      control.dataset.selected =
        String(item.id === scope);

      control.setAttribute(

        "aria-pressed",

        String(item.id === scope)

      );

      control.append(

        element(

          "span",

          "appearance-scope-name",

          item.label

        ),

        element(

          "span",

          "appearance-scope-description",

          item.description

        )

      );

      scopeSelector.append(control);

    }

    const resolution =
      sessionAppearance.getResolution(

        scope,

        {

          includePreview: false

        }

      );

    const settings =
      sessionAppearance.getScopeSettings(

        scope

      );

    const current =
      element(

        "div",

        "appearance-current"

      );

    const info =
      element(

        "div",

        "appearance-current-info"

      );

    info.append(

      element(

        "span",

        "appearance-current-label",

        settings.mode === "manual"

          ? "РУЧНОЙ РЕЖИМ"

          : "АВТОМАТИЧЕСКИЙ РЕЖИМ"

      ),

      element(

        "span",

        "appearance-current-name",

        resolution?.appearance

          ? getAppearanceName(

            resolution.appearance

          )

          : "Без календарного оформления"

      )

    );

    const autoButton =
      button(

        settings.mode === "manual"

          ? "Вернуть авто"

          : "Авто включено",

        "appearance-secondary-button",

        () => void activateAutomatic()

      );

    autoButton.disabled =

      busy ||

      settings.mode !== "manual";

    current.append(

      info,

      autoButton

    );

    const children = [

      heading,

      scopeSelector,

      current

    ];

    if (previewId) {

      const previewNotice =
        element(

          "div",

          "appearance-preview-notice"

        );

      previewNotice.append(

        icon("eye"),

        element(

          "span",

          "",

          "Временный предпросмотр"

        ),

        button(

          "Применить",

          "appearance-primary-button",

          () => void activateAppearance(

            previewId

          )

        ),

        button(

          "Отмена",

          "appearance-text-button",

          () => {

            void clearPreview()
              .then(render);

          }

        )

      );

      children.push(previewNotice);

    }

    header.replaceChildren(

      ...children

    );

  }


  // =================================================
  // Navigation tabs
  // ==================================================

  function renderNavigation() {

    navigation.replaceChildren();

    navigation.setAttribute(

      "aria-label",

      "Разделы персонализации"

    );

    for (const tab of TABS) {

      const control =
        button(

          tab.label,

          "appearance-navigation-tab",

          () => setTab(tab.id)

        );

      control.dataset.selected =
        String(activeTab === tab.id);

      control.setAttribute(

        "aria-current",

        activeTab === tab.id

          ? "page"

          : "false"

      );

      navigation.append(control);

    }

  }


  // =================================================
  // Gallery toolbar
  // ==================================================

  function createGalleryToolbar(model) {

    const toolbar =
      element(

        "div",

        "appearance-gallery-toolbar"

      );

    const search =
      textInput(

        searchQuery,

        "Найти оформление"

      );

    search.type =
      "search";

    search.setAttribute(

      "aria-label",

      "Поиск оформлений"

    );

    search.addEventListener(

      "input",

      () => {

        searchQuery =
          search.value;

        renderGalleryCards();

      }

    );

    const collections = [

      {

        value: "all",

        label: "Все коллекции"

      },

      ...model.collections.map(

        collection => ({

          value:
            collection.id,

          label:

            collection.name ||

            collection.label ||

            collection.id

        })

      )

    ];

    const filter =
      select(

        collections,

        collectionFilter,

        value => {

          collectionFilter =
            value;

          renderGalleryCards();

        }

      );

    filter.setAttribute(

      "aria-label",

      "Коллекция оформлений"

    );

    const create =
      button(

        "Новое оформление",

        "appearance-primary-button",

        () => openEditor(null)

      );

    create.prepend(

      icon("plus", 16)

    );

    const importButton =
      button(

        "Импорт",

        "appearance-secondary-button",

        () => importInput.click()

      );

    importButton.prepend(

      icon("upload", 16)

    );

    toolbar.append(

      search,

      filter,

      create,

      importButton

    );

    return toolbar;

  }


  // =================================================
  // Appearance cards
  // ==================================================

  function createAppearanceCard(entry) {

    const card =
      element(

        "article",

        "appearance-card"

      );

    card.dataset.appearanceId =
      entry.id;

    card.dataset.active =
      String(entry.active === true);

    card.dataset.available =
      String(entry.available === true);

    card.dataset.previewing =
      String(previewId === entry.id);

    const appearance =
      sessionAppearance.getAppearance(

        entry.id

      );

    const visual =
      createAppearancePreview(

        appearance || entry,

        {

          scope,

          patternPreview:
            entry.preview,

          compact: true

        }

      );

    const previewButton =
      button(

        "",

        "appearance-card-preview-button",

        () => void startPreview(

          entry.id

        )

      );

    previewButton.setAttribute(

      "aria-label",

      `Предпросмотр: ${entry.name}`

    );

    previewButton.append(visual);

    const body =
      element(

        "div",

        "appearance-card-body"

      );

    const titleRow =
      element(

        "div",

        "appearance-card-title-row"

      );

    titleRow.append(

      element(

        "h3",

        "appearance-card-name",

        entry.name ||
          entry.label

      )

    );

    if (entry.active) {

      const activeMark =
        element(

          "span",

          "appearance-card-active-mark"

        );

      activeMark.append(

        icon("check", 14),

        element(

          "span",

          "",

          "Активно"

        )

      );

      titleRow.append(activeMark);

    }

    const metadata =
      element(

        "div",

        "appearance-card-metadata",

        [

          entry.collectionName,

          ORIGIN_LABELS[entry.origin]

        ].filter(Boolean).join(" · ")

      );

    const swatches =
      element(

        "div",

        "appearance-card-swatches"

      );

    for (const key of [

      "background",

      "panel",

      "text",

      "accent",

      "details"

    ]) {

      const value =
        entry.palette?.[key];

      if (!value) {

        continue;

      }

      const swatch =
        element(

          "span",

          "appearance-color-swatch"

        );

      swatch.style.backgroundColor =
        normalizeHex(value);

      swatch.title =
        value;

      swatches.append(swatch);

    }

    const actions =
      element(

        "div",

        "appearance-card-actions"

      );

    const activate =
      button(

        entry.active

          ? "Активно"

          : "Применить",

        "appearance-card-activate",

        () => void activateAppearance(

          entry.id

        )

      );

      const manualMode =
      sessionAppearance
        .getScopeSettings(scope)
        .mode === "manual";

    activate.disabled =
      busy ||
      entry.available !== true ||
      (entry.active === true && manualMode);

    if (entry.active && !manualMode) {

      activate.textContent =
        "Закрепить вручную";

    }

    actions.append(

      activate,

      iconButton(

        "eye",

        "Предпросмотр",

        () => void startPreview(

          entry.id

        )

      ),

      iconButton(

        "edit",

        "Редактировать",

        () => openEditor(

          entry.id

        )

      ),

      iconButton(

        "copy",

        "Дублировать",

        () => duplicateAppearance(

          entry.id

        )

      )

    );

    const availability =
      checkbox(

        "Доступно в этом пространстве",

        entry.available,

        enabled => {

          void mutate(

            () => sessionAppearance

              .setAppearanceAvailability(

                scope,

                entry.id,

                enabled,

                getMutationOptions()

              ),

            {

              message:

                "Доступность оформления обновлена."

            }

          );

        }

      );

    availability.classList.add(

      "appearance-card-availability"

    );

    body.append(

      titleRow,

      metadata,

      swatches,

      availability,

      actions

    );

    if (!entry.available) {

      body.append(

        element(

          "div",

          "appearance-card-unavailable",

          "Оформление отключено или недоступно в выбранной коллекции."

        )

      );

    }

    card.append(

      previewButton,

      body

    );

    return card;

  }

  function renderGalleryCards() {

    const host =
      content.querySelector(

        "[data-appearance-card-grid]"

      );

    if (!host) {

      return;

    }

    const model =
      getGalleryModel();

    host.replaceChildren(

      ...model.entries.map(

        createAppearanceCard

      )

    );

    if (!model.entries.length) {

      host.append(

        element(

          "p",

          "appearance-empty-state",

          "Нет оформлений, соответствующих фильтрам."

        )

      );

    }

    const count =
      content.querySelector(

        "[data-appearance-count]"

      );

    if (count) {

      count.textContent =

        `Оформлений: ${model.entries.length}`;

    }

  }

  function renderGallery() {

    const model =
      getGalleryModel();

    const toolbar =
      createGalleryToolbar(model);

    const filters =
      element(

        "div",

        "appearance-gallery-filters"

      );

    const count =
      element(

        "span",

        "appearance-gallery-count"

      );

    count.dataset.appearanceCount =
      "";

    filters.append(

      count,

      checkbox(

        "Показывать отключённые",

        includeDisabled,

        value => {

          includeDisabled = value;

          renderGalleryCards();

        }

      )

    );

    const grid =
      element(

        "div",

        "appearance-card-grid"

      );

    grid.dataset.appearanceCardGrid =
      "";

    content.replaceChildren(

      toolbar,

      filters,

      grid

    );

    renderGalleryCards();

  }


  // =================================================
  // Collection management
  // ==================================================

  function renderCollections() {

    const toolbar =
      element(

        "div",

        "appearance-section-toolbar"

      );

    toolbar.append(

      element(

        "h2",

        "",

        "Коллекции"

      ),

      button(

        "Новая коллекция",

        "appearance-primary-button",

        () => openCollectionEditor(null)

      )

    );

    const list =
      element(

        "div",

        "appearance-collection-list"

      );

    const settings =
      sessionAppearance.getScopeSettings(

        scope

      );

    for (const collection of getCollections()) {

      const card =
        element(

          "article",

          "appearance-collection-card"

        );

      const title =
        element(

          "div",

          "appearance-collection-heading"

        );

      title.append(

        icon("folder", 20),

        element(

          "h3",

          "",

          collection.name ||
            collection.label

        )

      );

      const actions =
        element(

          "div",

          "appearance-collection-actions"

        );

      actions.append(

        iconButton(

          "edit",

          "Редактировать коллекцию",

          () => openCollectionEditor(

            collection.id

          )

        )

      );

      if (collection.removable) {

        actions.append(

          iconButton(

            "trash",

            "Удалить коллекцию",

            () => askConfirmation({

              title:
                "Удалить коллекцию?",

              description:

                "Удаление выполняется только после проверки связанных оформлений.",

              action: () => mutate(

                () => sessionAppearance

                  .deleteCollection(

                    collection.id,

                    getMutationOptions({

                      confirmed: true

                    })

                  ),

                {

                  message:

                    "Коллекция удалена."

                }

              )

            })

          )

        );

      }

      card.append(

        title,

        element(

          "p",

          "appearance-collection-description",

          collection.description ||
            "Коллекция оформлений"

        ),

        checkbox(

          "Коллекция включена",

          collection.enabled !== false,

          enabled => {

            void mutate(

              () => sessionAppearance

                .setCollectionEnabled(

                  collection.id,

                  enabled,

                  getMutationOptions()

                )

            );

          }

        ),

        checkbox(

          "Доступна в текущем пространстве",

          settings.collectionAvailability
            ?.[collection.id] !== false,

          enabled => {

            void mutate(

              () => sessionAppearance

                .setCollectionAvailability(

                  scope,

                  collection.id,

                  enabled,

                  getMutationOptions()

                )

            );

          }

        ),

        actions

      );

      list.append(card);

    }

    content.replaceChildren(

      toolbar,

      list

    );

  }


  // =================================================
  // Calendar schedule
  // ==================================================

  function formatRule(rule) {

    if (

      rule.type === "annual-date" ||

      rule.type === "one-time-date"

    ) {

      return rule.date || "—";

    }

    return [

      rule.start,

      rule.end

    ].filter(Boolean).join(" — ");

  }

  function renderCalendar() {

    const header =
      element(

        "div",

        "appearance-section-toolbar"

      );

    header.append(

      element(

        "h2",

        "",

        "Календарное оформление"

      )

    );

    const explanation =
      element(

        "p",

        "appearance-section-description",

        "Ручной выбор имеет приоритет над календарём. Праздники и специальные даты имеют приоритет над сезонами. Используется календарная, а не рабочая дата."

      );

    const simulation =
      element(

        "section",

        "appearance-calendar-simulation"

      );

    const date =
      element(

        "input",

        "appearance-input"

      );

    date.type = "date";

    date.value =
      calendarDate;

    date.addEventListener(

      "change",

      () => {

        calendarDate =
          date.value;

        simulationResult =
          null;

      }

    );

    simulation.append(

      element(

        "h3",

        "",

        "Проверить дату"

      ),

      label(

        "Календарная дата",

        date

      ),

      button(

        "Проверить оформление",

        "appearance-secondary-button",

        async () => {

          try {

            simulationResult =

              await sessionAppearance

                .resolveForDate(

                  scope,

                  calendarDate

                );

            renderCalendar();

          } catch (error) {

            reportError(error);

          }

        }

      ),

      element(

        "p",

        "appearance-muted",

        "Проверка не изменяет системное время и сохранённое оформление."

      )

    );

    if (simulationResult) {

      simulation.append(

        element(

          "strong",

          "appearance-simulation-result",

          simulationResult.appearance

            ? getAppearanceName(

              simulationResult.appearance

            )

            : "Нет календарного оформления"

        )

      );

    }

    const list =
      element(

        "div",

        "appearance-calendar-list"

      );

    for (const appearance of

      sessionAppearance.getAppearances()

    ) {

      const rules =
        appearance.activation?.rules || [];

      if (!rules.length) {

        continue;

      }

      const row =
        element(

          "article",

          "appearance-calendar-row"

        );

      const heading =
        element(

          "div",

          "appearance-calendar-row-heading"

        );

      heading.append(

        element(

          "h3",

          "",

          getAppearanceName(appearance)

        ),

        iconButton(

          "edit",

          "Изменить календарные правила",

          () => openEditor(

            appearance.id,

            "calendar"

          )

        )

      );

      row.append(heading);

      for (const rule of rules) {

        const ruleRow =
          element(

            "div",

            "appearance-calendar-rule"

          );

        ruleRow.append(

          element(

            "span",

            "",

            formatRule(rule)

          ),

          element(

            "span",

            "appearance-muted",

            rule.enabled === false

              ? "Отключено"

              : "Активно"

          )

        );

        row.append(ruleRow);

      }

      row.append(

        checkbox(

          "Автоматическая активация",

          appearance.activation
            ?.automaticEnabled === true,

          enabled => {

            void mutate(

              () => sessionAppearance

                .setAutomaticActivation(

                  appearance.id,

                  enabled,

                  getMutationOptions()

                )

            );

          }

        )

      );

      list.append(row);

    }

    content.replaceChildren(

      header,

      explanation,

      simulation,

      list

    );

  }


  // =================================================
  // Workspace decoration settings
  // ==================================================

  function createDesktopSettings() {

    const settings =
      sessionAppearance.getScopeSettings(

        scope

      );

    const decoration =
      clone(settings.desktop || {});

    const section =
      element(

        "section",

        "appearance-settings-section"

      );

    section.append(

      element(

        "h3",

        "",

        "Календарный слой рабочего стола"

      ),

      element(

        "p",

        "appearance-muted",

        "Настройки не заменяют основную тему, пользовательские фотографии, шрифты или компоновку."

      )

    );

    const level =
      select(

        DESKTOP_LEVELS.map(item => ({

          value: item.id,

          label: item.label

        })),

        decoration.level || "medium",

        value => {

          decoration.level = value;

          void mutate(

            () => sessionAppearance

              .setDesktopDecoration(

                scope,

                {

                  level: value

                },

                getMutationOptions()

              )

          );

        }

      );

    section.append(

      label(

        "Интенсивность оформления",

        level

      )

    );

    if (decoration.level === "custom") {

      const fields =
        element(

          "div",

          "appearance-settings-checkboxes"

        );

      for (const [key, name] of

        DESKTOP_FIELDS

      ) {

        fields.append(

          checkbox(

            name,

            decoration[key] === true,

            value => {

              decoration[key] =
                value;

            }

          )

        );

      }

      section.append(fields);

    }

    section.append(

      label(

        "Непрозрачность узора",

        rangeInput({

          value:

            decoration.patternOpacity ??
            0.15,

          min: 0,

          max: 1,

          step: 0.05,

          format:

            value => `${Math.round(value * 100)}%`,

          onChange:

            value => {

              decoration.patternOpacity =
                value;

            }

        })

      ),

      button(

        "Сохранить параметры слоя",

        "appearance-secondary-button",

        () => void mutate(

          () => sessionAppearance

            .setDesktopDecoration(

              scope,

              decoration,

              getMutationOptions()

            )

        )

      )

    );

    return section;

  }


  // =================================================
  // System screen settings
  // ==================================================

  function createSystemScreenSettings() {

    const settings =
      sessionAppearance.getScopeSettings(

        "system"

      );

    const draft =
      clone(settings.screen || {});

    const section =
      element(

        "section",

        "appearance-settings-section"

      );

    section.append(

      element(

        "h3",

        "",

        "Системный экран"

      )

    );

    const grid =
      element(

        "div",

        "appearance-settings-grid"

      );

    const fields = [

      {

        key: "clockFormat",

        label: "Формат времени",

        options: [

          ["24h", "24 часа"],

          ["12h", "12 часов"]

        ]

      },

      {

        key: "clockPosition",

        label: "Расположение часов",

        options: [

          ["left", "Слева"],

          ["center", "По центру"]

        ]

      },

      {

        key: "clockSize",

        label: "Размер часов",

        options: [

          ["small", "Компактный"],

          ["standard", "Стандартный"],

          ["large", "Крупный"]

        ]

      },

      {

        key: "dateLayout",

        label: "Формат даты",

        options: [

          ["single-line", "Одна строка"],

          ["two-lines", "Две строки"]

        ]

      }

    ];

    for (const field of fields) {

      grid.append(

        label(

          field.label,

          select(

            field.options.map(

              ([value, title]) => ({

                value,

                label: title

              })

            ),

            draft[field.key],

            value => {

              draft[field.key] =
                value;

            }

          )

        )

      );

    }

    const fonts =

      [

        {

          value: "",

          label: "Стандартный шрифт"

        },

        ...getFonts().map(font => ({

          value: font.id,

          label: font.name

        }))

      ];

    for (const [role, name] of [

      ["display", "Шрифт часов"],

      ["heading", "Шрифт заголовков"],

      ["body", "Основной шрифт"]

    ]) {

      const key =
        `${role}FontId`;

      grid.append(

        label(

          name,

          select(

            fonts,

            draft[key] || "",

            value => {

              draft[key] =
                value || null;

            }

          )

        )

      );

    }

    section.append(grid);

    for (const [key, name] of [

      ["showWeekday", "Показывать день недели"],

      ["showSeconds", "Показывать секунды"],

      ["showIllustration", "Показывать иллюстрацию"],

      ["showBranding", "Показывать логотип DUAL."]

    ]) {

      section.append(

        checkbox(

          name,

          draft[key] !== false &&

            (

              key !== "showSeconds" ||

              draft[key] === true

            ),

          value => {

            draft[key] = value;

          }

        )

      );

    }

    section.append(

      button(

        "Сохранить системный экран",

        "appearance-primary-button",

        () => void mutate(

          () => sessionAppearance

            .setSystemScreenSettings(

              draft,

              getMutationOptions()

            )

        )

      )

    );

    return section;

  }


  // =================================================
  // Illustration settings
  // ==================================================

  function createIllustrationSettings() {

    const settings =
      sessionAppearance.getScopeSettings(

        scope

      );

    const illustration =
      settings.illustration || {};

    const section =
      element(

        "section",

        "appearance-settings-section"

      );

    section.append(

      element(

        "h3",

        "",

        scope === "system"

          ? "Системная иллюстрация"

          : "Иллюстрации полароида"

      ),

      element(

        "p",

        "appearance-muted",

        "Личные фотографии имеют приоритет. Тематические изображения не заменяют сохранённую фотографию."

      ),

      checkbox(

        "Автоматические иллюстрации",

        illustration.automatic !== false,

        value => {

          void mutate(

            () => sessionAppearance

              .setIllustrationAutomatic(

                scope,

                value,

                getMutationOptions()

              )

          );

        }

      )

    );

    if (scope === "system") {

      section.append(

        element(

          "p",

          "appearance-muted",

          "На мобильном экране входа отдельная иллюстрация не загружается."

        )

      );

    }

    if (typeof onUploadMedia === "function") {

      const upload =
        element("input");

      upload.type =
        "file";

      upload.accept =

        "image/png,image/jpeg,image/webp,image/avif";

      upload.hidden = true;

      upload.addEventListener(

        "change",

        async () => {

          const file =
            upload.files?.[0];

          if (!file) {

            return;

          }

          await mutate(

            async () => {

              const result =
                await onUploadMedia({

                  file,

                  scope,

                  purpose:
                    "personal-illustration"

                });

              if (!result?.reference) {

                throw fail(

                  "Медиахранилище не подтвердило сохранение.",

                  "MEDIA_SAVE_UNVERIFIED"

                );

              }

              illustrationResolver

                .normalizeIllustrationReference(

                  result.reference

                );

              await sessionAppearance

                .setUserIllustration(

                  scope,

                  result.reference,

                  getMutationOptions()

                );

            }

          );

          upload.value = "";

        }

      );

      section.append(

        upload,

        button(

          "Загрузить свою иллюстрацию",

          "appearance-secondary-button",

          () => upload.click()

        )

      );

    } else {

      section.append(

        element(

          "p",

          "appearance-muted",

          "Загрузка новых изображений будет доступна после подключения приватного медиахранилища."

        )

      );

    }

    if (illustration.userSource) {

      section.append(

        button(

          "Вернуть стандартную иллюстрацию",

          "appearance-text-button",

          () => askConfirmation({

            title:
              "Сбросить личную иллюстрацию?",

            description:

              "Будет удалено только назначение изображения в системном оформлении.",

            action: () => mutate(

              () => sessionAppearance

                .clearUserIllustration(

                  scope,

                  getMutationOptions({

                    confirmed: true

                  })

                )

            )

          })

        )

      );

    }

    return section;

  }


  // =================================================
  // Break phrase bank
  // ==================================================

  function createBreakPhraseSettings() {

    const settings =
      breakPhrases.getSettings();

    const section =
      element(

        "section",

        "appearance-settings-section " +

        "appearance-break-phrases"

      );

    section.append(

      element(

        "h3",

        "",

        "Фразы для перерыва"

      ),

      element(

        "p",

        "appearance-muted",

        "Случайная фраза на экране «На обеде!». Не меняется до окончания перерыва."

      ),

      checkbox(

        "Показывать фразы",

        settings.enabled,

        value => {

          void mutate(

            () => breakPhrases.setEnabled(

              value,

              {

                expectedRevision:
                  settings.revision

              }

            )

          );

        }

      )

    );

    const list =
      element(

        "div",

        "appearance-phrase-list"

      );

    for (const phrase of settings.phrases) {

      const row =
        element(

          "div",

          "appearance-phrase-row"

        );

      const input =
        textInput(phrase.text);

      input.maxLength = 240;

      input.setAttribute(

        "aria-label",

        "Текст фразы"

      );

      row.append(

        checkbox(

          "Включена",

          phrase.enabled,

          value => {

            void mutate(

              () => breakPhrases.update(

                phrase.id,

                {

                  enabled: value

                },

                {

                  expectedRevision:
                    settings.revision

                }

              )

            );

          }

        ),

        input,

        iconButton(

          "check",

          "Сохранить фразу",

          () => void mutate(

            () => breakPhrases.update(

              phrase.id,

              {

                text:
                  input.value.trim()

              },

              {

                expectedRevision:
                  settings.revision

              }

            )

          )

        ),

        iconButton(

          "trash",

          "Удалить фразу",

          () => askConfirmation({

            title:
              "Удалить фразу?",

            description:
              phrase.text,

            action: () => mutate(

              () => breakPhrases.remove(

                phrase.id,

                {

                  confirmed: true,

                  expectedRevision:
                    settings.revision

                }

              )

            )

          })

        )

      );

      list.append(row);

    }

    const addRow =
      element(

        "div",

        "appearance-phrase-add"

      );

    const input =
      textInput(

        "",

        "Новая фраза"

      );

    input.maxLength =
      240;

    addRow.append(

      input,

      button(

        "Добавить",

        "appearance-secondary-button",

        () => void mutate(

          () => breakPhrases.add(

            input.value.trim(),

            {

              expectedRevision:
                settings.revision

            }

          )

        )

      )

    );

    section.append(

      list,

      addRow,

      button(

        "Восстановить исходные 10 фраз",

        "appearance-text-button",

        () => askConfirmation({

          title:
            "Восстановить исходные фразы?",

          description:

            "Текущий пользовательский список будет заменён исходным набором.",

          action: () => mutate(

            () => breakPhrases.reset({

              confirmed: true,

              expectedRevision:
                settings.revision

            })

          )

        })

      )

    );

    return section;

  }

  // =================================================
  // Independent application appearance
  // =================================================

  function renderApplicationAppearance() {

    const section = element(
      "section",
      "appearance-settings-section appearance-app-settings"
    );

    section.append(

      element(
        "h3",
        "",
        "Оформление приложений"
      ),

      element(
        "p",
        "appearance-muted",
        "Индивидуальные цвета приложений не зависят от календарных оформлений."
      )

    );

    const enabled = Boolean(

      CONFIG.applicationAppearance?.enabled &&

      CONFIG.features?.applicationAppearance

    );

    if (!enabled) {

      section.append(

        element(
          "p",
          "appearance-muted",
          "Индивидуальные палитры пока отключены."
        )

      );

      content.replaceChildren(section);

      return;

    }

    if (scope === "system") {

      section.append(

        element(
          "p",
          "appearance-muted",
          "Выберите пространство Ananel. или Milena. для настройки приложений."
        )

      );

      content.replaceChildren(section);

      return;

    }

    if (!applicationAppearance.getState().initialized) {

      section.append(

        element(
          "p",
          "appearance-muted",
          "Не удалось загрузить сохранённые палитры."
        ),

        button(

          "Повторить загрузку",

          "appearance-secondary-button",

          () => void mutate(

            () => applicationAppearance.initialize()

          )

        )

      );

      content.replaceChildren(section);

      return;

    }

    const profileId = scope;

    const configured = new Set(

      applicationAppearance.getConfiguredApplications()

        .map(item => item.appId)

    );

    const applications = registry.getAppsForProfile(

      profileId,

      {

        includePlanned: true,

        includeDevelopment: true

      }

    ).filter(app => configured.has(app.id));

    if (!applications.length) {

      section.append(

        element(
          "p",
          "appearance-muted",
          "Нет приложений с индивидуальным оформлением."
        )

      );

      content.replaceChildren(section);

      return;

    }

    if (!applications.some(

      app => app.id === selectedAppearanceAppId

    )) {

      selectedAppearanceAppId =

        applications.find(app => app.id === "gallery")?.id

        ?? applications[0].id;

    }

    const appSelector = element(

      "div",

      "appearance-app-selector"

    );

    for (const app of applications) {

      const control = button(

        "",

        "appearance-app-option",

        () => {

          if (busy) return;

          selectedAppearanceAppId = app.id;

          renderApplicationAppearance();

        }

      );

      const selected =

        selectedAppearanceAppId === app.id;

      control.dataset.selected = String(selected);

      control.setAttribute(

        "aria-pressed",

        String(selected)

      );

      control.append(

        createApplicationIcon(app, {

          profileId,

          className: "appearance-app-option-icon",

          size: 23

        }),

        element(

          "span",

          "appearance-app-option-name",

          app.shortName || app.name

        )

      );

      control.disabled = busy;

      appSelector.append(control);

    }

    section.append(appSelector);

    const app = applications.find(

      item => item.id === selectedAppearanceAppId

    );

    const current = applicationAppearance.get(

      app.id,

      profileId

    );

    const resolved = themes.resolveApplicationPalette(

      app.id,

      app.color,

      profileId

    );

    const editorPanel = element(

      "div",

      "appearance-app-palette-panel"

    );

    editorPanel.append(

      element(

        "h4",

        "appearance-app-palette-title",

        app.name

      ),

      element(

        "p",

        "appearance-muted",

        current.customized

          ? "Пользовательское оформление"

          : "Исходное оформление"

      )

    );

    // ----------------------------------------------
    // Appearance mode
    // ----------------------------------------------

    let selectedMode = current.mode;

    const modeControl = select(

      [

        {

          value: "inherit",

          label: "Тема пространства"

        },

        {

          value: "profile",

          label: "Индивидуальная палитра"

        },

        {

          value: "brand",

          label: "Фирменная палитра"

        }

      ],

      current.mode,

      value => {

        selectedMode = value;

        applyModeButton.disabled =

          busy || value === current.mode;

      }

    );

    const applyModeButton = button(

      "Применить режим",

      "appearance-secondary-button",

      () => void mutate(

        () => applicationAppearance.setMode(

          app.id,

          selectedMode,

          { profileId }

        ),

        {

          message: "Режим оформления сохранён."

        }

      )

    );

    modeControl.disabled = busy;

    applyModeButton.disabled = true;

    editorPanel.append(

      label("Источник цветов", modeControl),

      applyModeButton

    );

    // ----------------------------------------------
    // Palette editing
    // ----------------------------------------------

    if (current.mode !== "inherit") {

      const fields = [

        ["accent", "Акцентный цвет"],

        ["background", "Основной фон"],

        ["surface", "Поверхность"],

        ["text", "Основной текст"]

      ];

      const patch = {};

      const displayed = {

        accent: resolved.accent,

        background: resolved.background,

        surface: resolved.surface,

        text: resolved.text

      };

      const fieldGrid = element(

        "div",

        "appearance-app-palette-grid"

      );

      const preview = element(

        "div",

        "appearance-app-preview"

      );

      const previewHeader = element(

        "div",

        "appearance-app-preview-header",

        `${app.name.replace(/\.+$/, "")}.`

      );

      const previewBody = element(

        "div",

        "appearance-app-preview-body"

      );

      const previewHeading = element(

        "h4",

        "appearance-app-preview-heading",

        "Предпросмотр"

      );

      const previewSurface = element(

        "div",

        "appearance-app-preview-surface",

        "Основной текст приложения"

      );

      const previewButton = element(

        "span",

        "appearance-app-preview-button",

        "Основное действие"

      );

      previewBody.append(

        previewHeading,

        previewSurface,

        previewButton

      );

      preview.append(

        previewHeader,

        previewBody

      );

      function refreshPreview() {

        for (const [key, value] of

          Object.entries(displayed)

        ) {

          preview.style.setProperty(

            `--app-preview-${key}`,

            value

          );

        }

      }

      const saveButton = button(

        "Сохранить палитру",

        "appearance-primary-button",

        () => {

          if (busy) return;

          for (const control of

            fieldGrid.querySelectorAll("input")

          ) {

            if (!control.checkValidity()) {

              control.reportValidity();

              return;

            }

          }

          void mutate(

            () => applicationAppearance.setPalette(

              app.id,

              { ...patch },

              { profileId }

            ),

            {

              message: "Палитра приложения сохранена."

            }

          );

        }

      );

      saveButton.disabled = true;

      for (const [key, title] of fields) {

        const field = element(

          "div",

          "appearance-app-palette-field"

        );

        const source = element(

          "span",

          "appearance-muted",

          Object.hasOwn(

            current.override?.palette ?? {},

            key

          )

            ? "Индивидуальный цвет"

            : "Исходный или вычисляемый цвет"

        );

        const control = colorInput(

          displayed[key],

          value => {

            patch[key] = value;

            displayed[key] = value;

            source.textContent =

              "Изменено";

            saveButton.disabled = busy;

            applyModeButton.disabled = true;

            modeControl.disabled = true;

            refreshPreview();

          }

        );

        const reset = button(

          "Вернуть исходный цвет",

          "appearance-text-button",

          () => askConfirmation({

            title: "Восстановить цвет?",

            description:

              `Будет сброшен только параметр «${title}» приложения ${app.name}.`,

            action: () => mutate(

              () => applicationAppearance.setPalette(

                app.id,

                { [key]: null },

                { profileId }

              ),

              {

                message: "Исходный цвет восстановлен."

              }

            )

          })

        );

        reset.disabled =

          busy ||

          !Object.hasOwn(

            current.override?.palette ?? {},

            key

          );

        field.append(

          label(title, control),

          source,

          reset

        );

        fieldGrid.append(field);

      }

      refreshPreview();

      editorPanel.append(

        fieldGrid,

        preview,

        element(

          "p",

          "appearance-muted",

          "Предпросмотр показывает выбранные цвета. При применении система дополнительно рассчитывает контрастность и производные оттенки."

        ),

        saveButton,

        button(

          "Отменить несохранённые изменения",

          "appearance-text-button",

          () => {

            if (!busy) {

              renderApplicationAppearance();

            }

          }

        )

      );

    } else {

      editorPanel.append(

        element(

          "p",

          "appearance-muted",

          "Приложение наследует тему пространства. Сохранённые индивидуальные цвета не удаляются."

        )

      );

    }

    // ----------------------------------------------
    // Factory reset
    // ----------------------------------------------

    const resetApplication = button(

      "Восстановить исходное оформление приложения",

      "appearance-secondary-button",

      () => askConfirmation({

        title: "Восстановить оформление приложения?",

        description:

          `Индивидуальные настройки ${app.name} в пространстве ${profileId} будут сброшены. Другие приложения не изменятся.`,

        action: () => mutate(

          () => applicationAppearance.resetApplication(

            app.id,

            {

              profileId,

              confirmed: true

            }

          ),

          {

            message: "Исходное оформление восстановлено."

          }

        )

      })

    );

    resetApplication.disabled =

      busy || !current.customized;

    editorPanel.append(resetApplication);

    section.append(editorPanel);

    section.append(

      button(

        "Восстановить палитры всех приложений пространства",

        "appearance-text-button",

        () => askConfirmation({

          title: "Сбросить палитры приложений?",

          description:

            `Будут восстановлены исходные палитры приложений пространства ${profileId}. Основная тема, календарные оформления и фотографии сохранятся.`,

          action: () => mutate(

            () => applicationAppearance.resetProfile({

              profileId,

              confirmed: true

            }),

            {

              message: "Палитры пространства восстановлены."

            }

          )

        })

      )

    );

    content.replaceChildren(section);

  }
  // =================================================
  // Settings page
  // ==================================================

  function renderSettings() {

    const settings =
      sessionAppearance.getScopeSettings(

        scope

      );

    const general =
      element(

        "section",

        "appearance-settings-section"

      );

    general.append(

      element(

        "h3",

        "",

        "Общие настройки"

      ),

      checkbox(

        "Использовать оформления",

        settings.enabled !== false,

        enabled => {

          void mutate(

            () => sessionAppearance

              .setScopeEnabled(

                scope,

                enabled,

                getMutationOptions()

              )

          );

        }

      )

    );

    if (scope === "system") {

      const bases =
        sessionAppearance

          .getAppearances()

          .filter(

            appearance =>

              appearance.collectionId === "basic"

          )

          .map(appearance => ({

            value:
              appearance.id,

            label:
              getAppearanceName(appearance)

          }));

      general.append(

        label(

          "Базовое оформление",

          select(

            bases,

            settings.baseAppearanceId,

            value => {

              void mutate(

                () => sessionAppearance

                  .setBaseAppearance(

                    scope,

                    value,

                    getMutationOptions()

                  )

              );

            }

          )

        )

      );

    }

    general.append(

      button(

        "Восстановить настройки пространства",

        "appearance-text-button",

        () => askConfirmation({

          title:
            "Сбросить оформление пространства?",

          description:

            "Основная тема профиля, фотографии и пользовательские коллекции сохраняются.",

          action: () => mutate(

            () => sessionAppearance

              .resetScopeSettings(

                scope,

                getMutationOptions({

                  confirmed: true

                })

              )

          )

        })

      )

    );

    const sections = [

      general,

      scope === "system"

        ? createSystemScreenSettings()

        : createDesktopSettings(),

      createIllustrationSettings()

    ];

    if (scope === "system") {

      sections.push(

        createBreakPhraseSettings()

      );

    }

    content.replaceChildren(

      ...sections

    );

  }


  // =================================================
  // Editor lifecycle
  // ==================================================

  function openEditor(

    appearanceId,

    section = "general"

  ) {

    if (

      destroyed ||

      busy ||

      editor ||

      confirmation

    ) {

      return;

    }

    const appearance =

      appearanceId

        ? sessionAppearance

          .getAppearance(appearanceId)

        : null;

    editorReturnFocus =
      document.activeElement;

    editor = {

      type: "appearance",

      id:
        appearanceId || null,

      revision:
        getRevision(),

      section,

      original:

        appearance

          ? clone(appearance)

          : null,

      draft:

        createDraft(

          appearance,

          collectionFilter !== "all"

            ? collectionFilter

            : "custom"

        )

    };

    renderEditor();

  }

  function openCollectionEditor(collectionId) {

    if (

      busy ||

      editor ||

      confirmation

    ) {

      return;

    }

    const collection =

      collectionId

        ? sessionAppearance

          .getCollection(collectionId)

        : null;

    editorReturnFocus =
      document.activeElement;

    editor = {

      type: "collection",

      id:
        collectionId || null,

      revision:
        getRevision(),

      original:
        collection,

      draft:

        collection

          ? clone(collection)

          : {

            name: "",

            description: "",

            enabled: true

          }

    };

    renderEditor();

  }

  function closeEditor({

    force = false

  } = {}) {

    if (busy && !force) {

      return false;

    }

    editor = null;

    renderDialog();

    if (editorReturnFocus?.isConnected) {

      editorReturnFocus.focus();

    }

    editorReturnFocus = null;

    return true;

  }


  // =================================================
  // Editor preview
  // ==================================================

  function updateEditorPreview() {

    if (!editor || editor.type !== "appearance") {

      return;

    }

    const host =
      dialogHost.querySelector(

        "[data-editor-preview]"

      );

    if (!host) {

      return;

    }

    host.replaceChildren(

      createAppearancePreview(

        editor.draft,

        {

          scope

        }

      )

    );

  }


  // =================================================
  // General appearance editor
  // ==================================================

  function createGeneralEditor(draft) {

    const section =
      element(

        "div",

        "appearance-editor-fields"

      );

    const name =
      textInput(

        draft.name || draft.label,

        "Название оформления"

      );

    name.required = true;

    name.maxLength = 80;

    name.addEventListener(

      "input",

      () => {

        draft.name = name.value;

        draft.label = name.value;
        updateEditorPreview();
      }

    );

    const options =
      getCollectionOptions();

    if (

      !options.some(

        option =>

          option.value === draft.collectionId

      )

    ) {

      draft.collectionId =

        options[0]?.value || "";

    }

    section.append(

      label(

        "Название",

        name

      ),

      label(

        "Коллекция",

        select(

          options,

          draft.collectionId,

          value => {

            draft.collectionId =
              value;

          }

        )

      ),

      checkbox(

        "Оформление включено",

        draft.enabled !== false,

        value => {

          draft.enabled =
            value;

        }

      )

    );

    return section;

  }


  // =================================================
  // Palette editor
  // ==================================================

  function createPaletteEditor(draft) {

    const section =
      element(

        "div",

        "appearance-palette-editor"

      );

    for (const [key, name] of

      PALETTE_FIELDS

    ) {

      section.append(

        label(

          name,

          colorInput(

            draft.palette[key],

            value => {

              draft.palette[key] =
                value;

              updateEditorPreview();

            }

          )

        )

      );

    }

    return section;

  }


  // =================================================
  // Pattern library editor
  // ==================================================

  function createPatternEditor(draft) {

    const section =
      element(

        "div",

        "appearance-pattern-editor"

      );

    const pattern =
      draft.background.pattern =

        getPatternSettings(draft);

    section.append(

      label(

        "Тип фона",

        select(

          [

            {

              value: "pattern",

              label: "Декоративный узор"

            },

            {

              value: "plain",

              label: "Однотонный фон"

            },

            {

              value: "image",

              label: "Изображение"

            }

          ],

          draft.background.type,

          value => {

            draft.background.type =
              value;

            updateEditorPreview();

            renderEditor();

          }

        )

      )

    );

    if (draft.background.type === "image") {

      section.append(

        createImageReferenceEditor(

          draft.background.image,

          "Фоновое изображение"

        )

      );

      return section;

    }

      if (draft.background.type === "plain") {

      return section;

    }

    const groups =
      getPatternGroups();

    const patterns =
      getPatterns();

    let groupFilter = "all";

    const gallery =
      element(

        "div",

        "appearance-pattern-grid"

      );

    function renderPatternGrid() {

      gallery.replaceChildren();

      for (const item of patterns) {

        if (

          groupFilter !== "all" &&

          (

            item.groupId ||

            item.group

          ) !== groupFilter

        ) {

          continue;

        }

        const control =
          button(

            "",

            "appearance-pattern-card",

            () => {

              pattern.id = item.id;

              updateEditorPreview();

              renderPatternGrid();

            }

          );

        control.dataset.selected =
          String(pattern.id === item.id);

        control.setAttribute(

          "aria-pressed",

          String(pattern.id === item.id)

        );

        const sample =
          element(

            "div",

            "appearance-pattern-sample"

          );

        sample.style.backgroundColor =

          draft.palette.background;

        try {

          const rendered =
            createPatternPreview(

              {

                ...pattern,

                id: item.id,

                opacity:

                  Math.max(

                    0.35,

                    pattern.opacity

                  )

              },

              {

                width: 120,

                height: 80

              }

            );

          const url =
            getPreviewURL(rendered);

          if (url) {

            sample.style.backgroundImage =

              `url("${url.replace(/"/g, "%22")}")`;

            sample.style.backgroundSize =
              "100% 100%";

          }

        } catch {}

        control.append(

          sample,

          element(

            "span",

            "appearance-pattern-name",

            item.name ||

            item.label ||

            item.id

          )

        );

        gallery.append(control);

      }

    }

    section.append(

      label(

        "Группа узоров",

        select(

          [

            {

              value: "all",

              label: "Все узоры"

            },

            ...groups.map(group => ({

              value: group.id,

              label:

                group.name ||

                group.label ||

                group.id

            }))

          ],

          "all",

          value => {

            groupFilter =
              value;

            renderPatternGrid();

          }

        )

      ),

      gallery

    );

    renderPatternGrid();

    const colorRow =
      element(

        "div",

        "appearance-pattern-colors"

      );

    pattern.colors ||= [

      draft.palette.accent

    ];

    for (let index = 0;

      index < pattern.colors.length;

      index++

    ) {

      const row =
        element(

          "div",

          "appearance-pattern-color-row"

        );

      row.append(

        colorInput(

          pattern.colors[index],

          value => {

            pattern.colors[index] =
              value;

            updateEditorPreview();

            renderPatternGrid();

          }

        ),

        iconButton(

          "trash",

          "Удалить цвет",

          () => {

            if (pattern.colors.length <= 1) {

              return;

            }

            pattern.colors.splice(index, 1);

            renderEditor();

          }

        )

      );

      colorRow.append(row);

    }

    if (pattern.colors.length < 8) {

      colorRow.append(

        button(

          "Добавить цвет",

          "appearance-secondary-button",

          () => {

            pattern.colors.push(

              draft.palette.accent

            );

            renderEditor();

          }

        )

      );

    }

    section.append(

      element(

        "h4",

        "",

        "Цвета узора"

      ),

      colorRow

    );

    for (const field of [

      {

        key: "opacity",

        title: "Непрозрачность",

        min: 0,

        max: 1,

        step: 0.05,

        format:

          value =>

            `${Math.round(value * 100)}%`

      },

      {

        key: "scale",

        title: "Масштаб",

        min: 0.5,

        max: 3,

        step: 0.1,

        format:

          value => `${value.toFixed(1)}×`

      },

      {

        key: "density",

        title: "Плотность",

        min: 0.5,

        max: 2,

        step: 0.1,

        format:

          value => `${value.toFixed(1)}×`

      },

      {

        key: "rotation",

        title: "Поворот",

        min: 0,

        max: 360,

        step: 5,

        format:

          value => `${value}°`

      }

    ]) {

      section.append(

        label(

          field.title,

          rangeInput({

            value:

              pattern[field.key] ?? 1,

            min: field.min,

            max: field.max,

            step: field.step,

            format: field.format,

            onChange: value => {

              pattern[field.key] =
                value;

              updateEditorPreview();

            }

          })

        )

      );

    }

    return section;

  }


  // =================================================
  // Image reference fields
  // ==================================================

  function createImageReferenceEditor(

    target,

    title

  ) {

    const section =
      element(

        "div",

        "appearance-image-reference"

      );

    const input =
      textInput(

        target.source || "",

        "assets/graphics/…"

      );

    input.addEventListener(

      "change",

      () => {

        try {

          const value =
            input.value.trim();

          if (value) {

            illustrationResolver

              .normalizeIllustrationReference(

                value

              );

          }

          target.source =
            value || null;

          input.setCustomValidity("");

          updateEditorPreview();

        } catch (error) {

          input.setCustomValidity(

            getErrorMessage(error)

          );

          input.reportValidity();

        }

      }

    );

    section.append(

      label(

        title,

        input

      ),

      element(

        "p",

        "appearance-muted",

        "Допустимы внутренние ресурсы DUAL и ссылки на приватное медиахранилище."

      )

    );

    return section;

  }


  // =================================================
  // Calendar rule editor
  // ==================================================

  function createCalendarEditor(draft) {

    const section =
      element(

        "div",

        "appearance-rule-editor"

      );

    draft.activation ||= {

      automaticEnabled: false,

      manualAllowed: true,

      rules: []

    };

    draft.activation.rules ||= [];

    section.append(

      checkbox(

        "Автоматическая активация",

        draft.activation.automaticEnabled,

        value => {

          draft.activation.automaticEnabled =
            value;

        }

      )

    );

    for (const [index, rule] of

      draft.activation.rules.entries()

    ) {

      const row =
        element(

          "div",

          "appearance-rule-card"

        );

      const title =
        element(

          "div",

          "appearance-rule-card-heading"

        );

      title.append(

        element(

          "strong",

          "",

          `Правило ${index + 1}`

        ),

        iconButton(

          "trash",

          "Удалить правило",

          () => {

            draft.activation.rules.splice(

              index,

              1

            );

            renderEditor();

          }

        )

      );

      row.append(

        title,

        label(

          "Тип правила",

          select(

            RULE_TYPES.map(

              ([value, name]) => ({

                value,

                label: name

              })

            ),

            rule.type,

            value => {

              rule.type =
                value;

              rule.recurrence =

                value.startsWith("annual")

                  ? "yearly"

                  : "once";

              renderEditor();

            }

          )

        )

      );

      const annual =
        rule.type.startsWith("annual");

      const isRange =
        rule.type.endsWith("range");

      for (const [key, name] of

        isRange

          ? [

            ["start", "Начало периода"],

            ["end", "Конец периода"]

          ]

          : [

            ["date", "Дата"]

          ]

      ) {

        const input =
          textInput(

            rule[key] || "",

            annual

              ? "MM-DD"

              : "YYYY-MM-DD"

          );

        if (!annual) {

          input.type =
            "date";

        }

        input.addEventListener(

          "change",

          () => {

            rule[key] =
              input.value.trim();

          }

        );

        row.append(

          label(name, input)

        );

      }

      const priority =
        element(

          "input",

          "appearance-input"

        );

      priority.type =
        "number";

      priority.min =
        "0";

      priority.max =
        "1000";

      priority.value =
        String(rule.priority ?? 0);

      priority.addEventListener(

        "change",

        () => {

          rule.priority =
            Number(priority.value);

        }

      );

      row.append(

        label(

          "Приоритет внутри категории",

          priority

        ),

        checkbox(

          "Правило включено",

          rule.enabled !== false,

          value => {

            rule.enabled = value;

          }

        )

      );

      section.append(row);

    }

    section.append(

      button(

        "Добавить календарное правило",

        "appearance-secondary-button",

        () => {

          const date =
            localDate();

          draft.activation.rules.push({

            type: "annual-date",

            date: date.slice(5),

            recurrence: "yearly",

            priority: 0,

            enabled: true

          });

          renderEditor();

        }

      ),

      element(

        "p",

        "appearance-muted",

        "Ежегодные даты записываются в формате MM-DD. Период может пересекать границу года. Значение 02-last означает последний день февраля."

      )

    );

    return section;

  }


  // =================================================
  // Appearance illustrations editor
  // ==================================================

  function createIllustrationsEditor(draft) {

    const section =
      element(

        "div",

        "appearance-editor-fields"

      );

    draft.illustrations ||= {};

    for (const item of SCOPES) {

      const illustration =

        draft.illustrations[item.id] ||= {

          source: null,

          automatic: true,

          aspectRatio:

            item.id === "system"

              ? "16:9"

              : "1:1"

        };

      const card =
        element(

          "section",

          "appearance-illustration-editor-card"

        );

      card.append(

        element(

          "h4",

          "",

          item.label

        ),

        element(

          "p",

          "appearance-muted",

          item.id === "system"

            ? "1600 × 900 · 16:9"

            : "1000 × 1000 · 1:1"

        ),

        createImageReferenceEditor(

          illustration,

          "Источник изображения"

        ),

        checkbox(

          "Использовать автоматически",

          illustration.automatic !== false,

          value => {

            illustration.automatic =
              value;

          }

        )

      );

      section.append(card);

    }

    section.append(

      element(

        "p",

        "appearance-muted",

        "При отсутствии тематического изображения используется предусмотренная системой заглушка. Личные фотографии не заменяются."

      )

    );

    return section;

  }


  // =================================================
  // Per-appearance desktop decoration
  // ==================================================

  function createAppearanceDesktopEditor(draft) {

    const section =
      element(

        "div",

        "appearance-editor-fields"

      );

    draft.desktop ||= {};

    for (const profileId of [

      "ananel",

      "milena"

    ]) {

      const decoration =

        draft.desktop[profileId] ||= {

          level: "medium",

          pattern: true,

          background: false,

          systemBar: false,

          signature: true,

          widgetAccents: true,

          systemIcons: false,

          patternOpacity: 0.15,

          dock: false,

          typography: false,

          layout: false,

          applicationBranding: false,

          userPhotographs: false

        };

      const card =
        element(

          "section",

          "appearance-desktop-editor-card"

        );

      card.append(

        element(

          "h4",

          "",

          profileId + "."

        ),

        label(

          "Уровень оформления",

          select(

            DESKTOP_LEVELS.map(item => ({

              value: item.id,

              label: item.label

            })),

            decoration.level,

            value => {

              decoration.level =
                value;

              renderEditor();

            }

          )

        )

      );

      if (decoration.level === "custom") {

        for (const [key, name] of DESKTOP_FIELDS) {

          card.append(

            checkbox(

              name,

              decoration[key] === true,

              value => {

                decoration[key] =
                  value;

              }

            )

          );

        }

      }

      card.append(

        label(

          "Непрозрачность узора",

          rangeInput({

            value:

              decoration.patternOpacity ??
              0.15,

            min: 0,

            max: 1,

            step: 0.05,

            format:

              value =>

                `${Math.round(value * 100)}%`,

            onChange:

              value => {

                decoration.patternOpacity =
                  value;

              }

          })

        )

      );

      section.append(card);

    }

    return section;

  }

  // =================================================
  // System polaroid editor
  // ==================================================

  function createPolaroidEditor(draft) {

    const section = element(
      "div",
      "appearance-polaroid-editor"
    );

    draft.polaroid =
      sessionAppearance.normalizePolaroidSettings(
        draft.polaroid,
        getPolaroidPreset(draft.id, draft.name)
      );

    const settings = draft.polaroid;

    const previewHost = element(
      "div",
      "appearance-polaroid-editor-preview"
    );

    const contrastNotice = element(
      "p",
      "appearance-polaroid-contrast-notice"
    );

    function refreshPreview() {

      const presentation =
        sessionAppearance.resolvePolaroidPresentation(
          draft
        );

      previewHost.replaceChildren(
        createPolaroidPreview(draft)
      );

      contrastNotice.hidden =
        !presentation.contrast.adjusted;

      contrastNotice.textContent =
        presentation.contrast.adjusted
          ? "Некоторые цвета автоматически скорректированы для читаемости."
          : "";

      updateEditorPreview();

    }

    section.append(
      element(
        "h3",
        "",
        "Системный полароид"
      ),

      element(
        "p",
        "appearance-muted",
        "Горизонтальная фотография системного экрана. Полароиды рабочего стола не изменяются."
      ),

      previewHost,

      contrastNotice
    );


    // -------------------------------------------------
    // 01. Visibility
    // -------------------------------------------------

    const visibility = element(
      "section",
      "appearance-polaroid-section"
    );

    visibility.append(
      element("h4", "", "Отображение")
    );

    const visibilityFields = [
      ["enabled", "Использовать рамку полароида"],
      ["showFooter", "Показывать нижнее поле"],
      ["showText", "Показывать подпись"],
      ["showDivider", "Показывать разделитель"],
      ["showIcon", "Показывать иконку"]
    ];

    for (const [key, title] of visibilityFields) {

      visibility.append(
        checkbox(
          title,
          settings[key],
          value => {

            settings[key] = value;

            refreshPreview();

          }
        )
      );

    }

    section.append(visibility);


    // -------------------------------------------------
    // 02. Year and caption
    // -------------------------------------------------

    const captionSection = element(
      "section",
      "appearance-polaroid-section"
    );

    captionSection.append(
      element("h4", "", "Подпись")
    );

    const yearRow = element(
      "div",
      "appearance-polaroid-year-info"
    );

    yearRow.append(
      element(
        "span",
        "appearance-polaroid-readonly-year",
        `${new Date().getFullYear()}.`
      ),

      element(
        "span",
        "appearance-muted",
        "Год определяется автоматически"
      )
    );

    const caption = textInput(
      settings.text,
      "Текст полароида"
    );

    caption.maxLength = 80;

    const characterCount = element(
      "span",
      "appearance-polaroid-character-count",
      `${settings.text.length} / 80`
    );

    caption.addEventListener("input", () => {

      settings.text = caption.value;

      characterCount.textContent =
        `${caption.value.length} / 80`;

      refreshPreview();

    });

    captionSection.append(
      yearRow,

      label("Текст полароида", caption),

      characterCount,

      checkbox(
        "Прописные буквы",
        settings.uppercase,
        value => {

          settings.uppercase = value;

          refreshPreview();

        }
      )
    );

    section.append(captionSection);


    // -------------------------------------------------
    // 03. Visual icon library
    // -------------------------------------------------

    const iconSection = element(
      "section",
      "appearance-polaroid-section"
    );

    iconSection.append(
      element("h4", "", "Тематическая иконка")
    );

    const selectedIcon = element(
      "div",
      "appearance-polaroid-selected-icon"
    );

    const iconToolbar = element(
      "div",
      "appearance-polaroid-icon-toolbar"
    );

    const search = textInput(
      "",
      "Найти иконку"
    );

    search.type = "search";

    search.setAttribute(
      "aria-label",
      "Поиск иконок"
    );

    let groupId = "all";

    const groups = [
      {
        value: "all",
        label: "Все категории"
      },
      ...getAppearanceIconGroups().map(group => ({
        value: group.id,
        label: `${group.name} · ${group.count}`
      }))
    ];

    const groupSelect = select(
      groups,
      groupId,
      value => {

        groupId = value;

        renderIconGrid();

      }
    );

    groupSelect.setAttribute(
      "aria-label",
      "Категория иконок"
    );

    const iconGrid = element(
      "div",
      "appearance-polaroid-icon-grid"
    );

    const iconCount = element(
      "span",
      "appearance-muted"
    );

    function renderSelectedIcon() {

      selectedIcon.replaceChildren();

      const definition =
        getAppearanceIcon(settings.iconId);

      const symbol =
        createAppearanceIcon(
          settings.iconId,
          {
            size: 30,
            strokeWidth: 1.25
          }
        );

      if (symbol) {

        selectedIcon.append(symbol);

      }

      selectedIcon.append(
        element(
          "span",
          "",
          definition?.name || "Без иконки"
        )
      );

    }

    function updateIconSelection() {

      for (const control of
        iconGrid.querySelectorAll("[data-icon-id]")
      ) {

        const selected =
          control.dataset.iconId === settings.iconId;

        control.dataset.selected =
          String(selected);

        control.setAttribute(
          "aria-pressed",
          String(selected)
        );

      }

      renderSelectedIcon();

    }

    function renderIconGrid() {

      const icons = getAppearanceIcons({
        groupId,
        query: search.value,
        includeNone: true
      });

      iconGrid.replaceChildren();

      for (const item of icons) {

        const control = button(
          "",
          "appearance-polaroid-icon-card",
          () => {

            settings.iconId = item.id;

            updateIconSelection();

            refreshPreview();

          }
        );

        control.dataset.iconId = item.id;

        control.title = item.name;

        control.setAttribute(
          "aria-label",
          item.name
        );

        const sample = element(
          "span",
          "appearance-polaroid-icon-sample"
        );

        const symbol = createAppearanceIcon(
          item.id,
          {
            size: 30,
            strokeWidth: 1.25
          }
        );

        if (symbol) {

          sample.append(symbol);

        } else {

          sample.textContent = "—";

        }

        control.append(
          sample,

          element(
            "span",
            "appearance-polaroid-icon-name",
            item.name
          )
        );

        iconGrid.append(control);

      }

      iconCount.textContent =
        `Вариантов: ${icons.length}`;

      if (!icons.length) {

        iconGrid.append(
          element(
            "p",
            "appearance-polaroid-empty",
            "Иконки не найдены."
          )
        );

      }

      updateIconSelection();

    }

    search.addEventListener(
      "input",
      renderIconGrid
    );

    iconToolbar.append(
      search,
      groupSelect
    );

    iconSection.append(
      selectedIcon,
      iconToolbar,
      iconCount,
      iconGrid,

      button(
        "Убрать иконку",
        "appearance-text-button",
        () => {

          settings.iconId = "none";

          updateIconSelection();

          refreshPreview();

        }
      )
    );

    renderIconGrid();

    section.append(iconSection);


    // -------------------------------------------------
    // 04. Paper and decorative colors
    // -------------------------------------------------

    const colorSection = element(
      "section",
      "appearance-polaroid-section"
    );

    colorSection.append(
      element("h4", "", "Цвета")
    );

    const colorFields = element(
      "div",
      "appearance-polaroid-color-grid"
    );

    const colorMode = select(
      [
        {
          value: "auto",
          label: "Цвета оформления"
        },
        {
          value: "custom",
          label: "Индивидуальные цвета"
        }
      ],

      settings.colorMode,

      value => {

        settings.colorMode = value;

        renderColorFields();

        refreshPreview();

      }
    );

    const colorDefinitions = [
      ["paper", "Цвет бумаги", "panel"],
      ["year", "Цвет года", "accent"],
      ["text", "Цвет подписи", "accent"],
      ["divider", "Цвет разделителя", "border"],
      ["icon", "Цвет иконки", "accent"]
    ];

    function renderColorFields() {

      colorFields.replaceChildren();

      colorFields.hidden =
        settings.colorMode !== "custom";

      if (colorFields.hidden) {

        return;

      }

      for (const [key, title, paletteKey]
        of colorDefinitions
      ) {

        const field = element(
          "div",
          "appearance-polaroid-color-field"
        );

        const inherited =
          settings.colors[key] === null;

        const control = colorInput(
          settings.colors[key] ??
          draft.palette[paletteKey],

          value => {

            settings.colors[key] = value;

            inheritCheckbox
              .querySelector("input")
              .checked = false;

            refreshPreview();

          }
        );

        const inheritCheckbox = checkbox(
          "Из палитры оформления",
          inherited,
          value => {

            settings.colors[key] = value
              ? null
              : normalizeHex(
                  draft.palette[paletteKey]
                );

            renderColorFields();

            refreshPreview();

          }
        );

        field.append(
          label(title, control),
          inheritCheckbox
        );

        colorFields.append(field);

      }

    }

    colorSection.append(
      label("Источник цветов", colorMode),

      colorFields,

      button(
        "Вернуть автоматические цвета",
        "appearance-text-button",
        () => {

          settings.colorMode = "auto";

          for (const key of
            Object.keys(settings.colors)
          ) {

            settings.colors[key] = null;

          }

          colorMode.value = "auto";

          renderColorFields();

          refreshPreview();

        }
      )
    );

    renderColorFields();

    section.append(colorSection);


    // -------------------------------------------------
    // 05. Frame geometry
    // -------------------------------------------------

    const geometrySection = element(
      "section",
      "appearance-polaroid-section"
    );

    geometrySection.append(
      element("h4", "", "Размеры и пропорции")
    );

    const geometryFields = [
      {
        key: "frameWidth",
        title: "Толщина рамки",
        min: 4,
        max: 18,
        step: 1,
        format: value => `${value} px`
      },
      {
        key: "footerHeight",
        title: "Высота нижнего поля",
        min: 30,
        max: 60,
        step: 1,
        format: value => `${value} px`
      },
      {
        key: "iconSize",
        title: "Размер иконки",
        min: 16,
        max: 40,
        step: 1,
        format: value => `${value} px`
      },
      {
        key: "dividerHeight",
        title: "Высота разделителя",
        min: 18,
        max: 40,
        step: 1,
        format: value => `${value} px`
      },
      {
        key: "shadowOpacity",
        title: "Интенсивность тени",
        min: 0,
        max: 0.25,
        step: 0.01,
        format: value =>
          `${Math.round(value * 100)}%`
      }
    ];

    for (const field of geometryFields) {

      geometrySection.append(
        label(
          field.title,

          rangeInput({
            value: settings[field.key],
            min: field.min,
            max: field.max,
            step: field.step,
            format: field.format,

            onChange: value => {

              settings[field.key] = value;

              refreshPreview();

            }
          })
        )
      );

    }

    section.append(geometrySection);


    // -------------------------------------------------
    // 06. Restoration
    // -------------------------------------------------

    section.append(
      button(
        "Восстановить исходный полароид",
        "appearance-secondary-button",
        () => askConfirmation({

          title:
            "Восстановить полароид?",

          description:
            "Будут сброшены только параметры рамки, подписи и иконки. Изменения вступят в силу после сохранения оформления.",

          action: () => {

            draft.polaroid =
              getPolaroidPreset(
                draft.id,
                draft.name
              );

            renderEditor();

          }

        })
      ),

      element(
        "p",
        "appearance-muted",
        "Настройки применяются только после сохранения оформления. Год определяется календарной датой устройства."
      )
    );

    // Populate the detailed preview without
    // rebuilding the entire editor.

    const initialPresentation =
      sessionAppearance.resolvePolaroidPresentation(
        draft
      );

    previewHost.append(
      createPolaroidPreview(draft)
    );

    contrastNotice.hidden =
      !initialPresentation.contrast.adjusted;

    contrastNotice.textContent =
      initialPresentation.contrast.adjusted
        ? "Некоторые цвета автоматически скорректированы для читаемости."
        : "";

    return section;

  }

  // =================================================
  // Validate appearance draft
  // ==================================================

  function validateDraft(draft) {

    if (

      typeof draft.name !== "string" ||

      !draft.name.trim()

    ) {

      throw fail(

        "Укажите название оформления.",

        "APPEARANCE_NAME_REQUIRED"

      );

    }

    if (

      !draft.collectionId ||

      !sessionAppearance.getCollection(

        draft.collectionId

      )

    ) {

      throw fail(

        "Выберите существующую коллекцию.",

        "COLLECTION_REQUIRED"

      );

    }

    if (draft.background?.type === "image") {

      if (!draft.background.image?.source) {

        throw fail(

          "Укажите источник фонового изображения.",

          "IMAGE_SOURCE_REQUIRED"

        );

      }

      illustrationResolver

        .normalizeIllustrationReference(

          draft.background.image.source

        );

    }

    for (const item of

      Object.values(

        draft.illustrations || {}

      )

    ) {

      if (item.source) {

        illustrationResolver

          .normalizeIllustrationReference(

            item.source

          );

      }

    }
    if (draft.polaroid !== undefined) {

      draft.polaroid =
        sessionAppearance.normalizePolaroidSettings(

          draft.polaroid,

          getPolaroidPreset(
            draft.id,
            draft.name
          )

        );

    }
    return true;

  }


  // =================================================
  // Save editor
  // ==================================================

  async function saveEditor() {

    if (

      !editor ||

      busy ||

      destroyed

    ) {

      return;

    }

    const context =
      editor;

    try {

      for (const control of

        dialogHost.querySelectorAll(

          "input, select, textarea"

        )

      ) {

        if (

          typeof control.checkValidity ===
            "function" &&

          !control.checkValidity()

        ) {

          control.reportValidity();

          return;

        }

      }

      const draft =
        clone(context.draft);

      draft.name =
        draft.name.trim();

      if (!draft.name) {

        throw fail(

          "Название обязательно.",

          "NAME_REQUIRED"

        );

      }

      if (context.type === "collection") {

        return mutate(

          () => context.id

            ? sessionAppearance

              .updateCollection(

                context.id,

                draft,

                getMutationOptions({

                  expectedRevision:
                    context.revision

                })

              )

            : sessionAppearance

              .createCollection(

                draft,

                getMutationOptions({

                  expectedRevision:
                    context.revision

                })

              ),

          {

            closeEditorOnSuccess: true,

            message:
              "Коллекция сохранена."

          }

        );

      }

      validateDraft(draft);

      draft.label =
        draft.name;

      const {

        id,

        origin,

        schemaVersion,

        editable,

        removable,

        restorable,

        ...payload

      } = draft;

      return mutate(

        () => context.id

          ? sessionAppearance

            .updateAppearance(

              context.id,

              payload,

              getMutationOptions({

                expectedRevision:
                  context.revision

              })

            )

          : sessionAppearance

            .createAppearance(

              payload,

              getMutationOptions({

                expectedRevision:
                  context.revision

              })

            ),

        {

          closeEditorOnSuccess: true,

          message:
            "Оформление сохранено."

        }

      );

    } catch (error) {

      reportError(error);

    }

  }


  // =================================================
  // Duplicate, export, delete and reset
  // ==================================================

  function duplicateAppearance(appearanceId) {

    const appearance =
      sessionAppearance.getAppearance(

        appearanceId

      );

    if (!appearance) {

      return;

    }

    void mutate(

      () => sessionAppearance

        .duplicateAppearance(

          appearanceId,

          {

            name:

              `${getAppearanceName(appearance)} — копия`,

            collectionId:
              appearance.collectionId

          },

          getMutationOptions()

        ),

      {

        message:
          "Копия оформления создана."

      }

    );

  }

  function exportAppearance(appearanceId) {

    try {

      const exported =
        sessionAppearance.exportAppearance(

          appearanceId

        );

      downloadJSON(

        `dual-appearance-${appearanceId}.json`,

        exported

      );

      showStatus(

        "Оформление экспортировано."

      );

    } catch (error) {

      reportError(error);

    }

  }

  function deleteAppearance(appearanceId) {

    askConfirmation({

      title:
        "Удалить оформление?",

      description:

        "Оформление будет удалено. Основная тема профиля и личные фотографии не изменятся.",

      action: () => mutate(

        () => sessionAppearance

          .deleteAppearance(

            appearanceId,

            getMutationOptions({

              confirmed: true,

              expectedRevision:
                editor?.revision ??
                getRevision()

            })

          ),

        {

          closeEditorOnSuccess: true,

          message:
            "Оформление удалено."

        }

      )

    });

  }

  function resetAppearance(appearanceId) {

    askConfirmation({

      title:
        "Восстановить исходное оформление?",

      description:

        "Пользовательские изменения выбранного оформления будут сброшены.",

      action: () => mutate(

        () => sessionAppearance

          .resetAppearance(

            appearanceId,

            getMutationOptions({

              confirmed: true,

              expectedRevision:
                editor?.revision ??
                getRevision()

            })

          ),

        {

          closeEditorOnSuccess: true,

          message:
            "Исходное оформление восстановлено."

        }

      )

    });

  }


  // =================================================
  // Import
  // ==================================================

  async function handleImport() {

    const file =
      importInput.files?.[0];

    importInput.value =
      "";

    if (!file || busy) {

      return;

    }

    try {

      if (file.size > MAX_IMPORT_SIZE) {

        throw fail(

          "Файл оформления слишком большой.",

          "APPEARANCE_IMPORT_TOO_LARGE"

        );

      }

      const parsed =
        JSON.parse(

          await file.text()

        );

      const validated =
        await sessionAppearance

          .validateAppearanceImport(

            parsed

          );

      if (

        validated === false ||

        validated?.valid === false

      ) {

        throw fail(

          "Файл не соответствует формату DUAL.",

          "INVALID_APPEARANCE_IMPORT"

        );

      }

      const imported =
        validated?.appearance ||

        parsed.appearance ||

        parsed;

      editorReturnFocus =
        document.activeElement;

      editor = {

        type: "appearance",

        id: null,

        revision:
          getRevision(),

        section: "general",

        original: null,

        draft:
          createDraft(imported),

        imported: true

      };

      // Require an explicit name and
      // existing collection before saving.

      editor.draft.id =
        undefined;

      renderEditor();

    } catch (error) {

      reportError(error);

    }

  }

  importInput.addEventListener(

    "change",

    handleImport

  );

  cleanup.push(() => {

    importInput.removeEventListener(

      "change",

      handleImport

    );

  });


  // =================================================
  // Editor dialog
  // ==================================================

  function createEditorDialog() {

    const context =
      editor;

    const draft =
      context.draft;

    const panel =
      element(

        "section",

        "appearance-editor-dialog"

      );

    panel.setAttribute(

      "role",

      "dialog"

    );

    panel.setAttribute(

      "aria-modal",

      "true"

    );

    panel.setAttribute(

      "aria-label",

      "Редактор оформления"

    );

    const header =
      element(

        "header",

        "appearance-editor-header"

      );

    header.append(

      element(

        "h2",

        "",

        context.type === "collection"

          ? "Коллекция"

          : context.id

            ? "Редактировать оформление"

            : context.imported

              ? "Импорт оформления"

              : "Новое оформление"

      ),

      iconButton(

        "close",

        "Закрыть редактор",

        () => closeEditor()

      )

    );

    panel.append(header);

    const body =
      element(

        "div",

        "appearance-editor-body"

      );

    if (context.type === "collection") {

      const name =
        textInput(

          draft.name,

          "Название коллекции"

        );

      name.required = true;

      name.addEventListener(

        "input",

        () => {

          draft.name =
            name.value;

        }

      );

      const description =
        element(

          "textarea",

          "appearance-input"

        );

      description.value =
        draft.description || "";

      description.addEventListener(

        "input",

        () => {

          draft.description =
            description.value;

        }

      );

      body.append(

        label(

          "Название коллекции",

          name

        ),

        label(

          "Описание",

          description

        ),

        checkbox(

          "Коллекция включена",

          draft.enabled !== false,

          value => {

            draft.enabled =
              value;

          }

        )

      );

    } else {

      const preview =
        element(

          "div",

          "appearance-editor-preview"

        );

      preview.dataset.editorPreview =
        "";

      preview.append(

        createAppearancePreview(

          draft,

          { scope }

        )

      );

      const controls =
        element(

          "div",

          "appearance-editor-controls"

        );

      const tabs =
        element(

          "div",

          "appearance-editor-tabs"

        );

      for (const [id, title] of [

        ["general", "Основное"],

        ["palette", "Палитра"],

        ["pattern", "Узоры"],

        ["calendar", "Календарь"],

        ["illustrations", "Иллюстрации"],

        ["polaroid", "Полароид"],
        
        ["desktop", "Рабочий стол"]

      ]) {

        const tab =
          button(

            title,

            "appearance-editor-tab",

            () => {

              context.section =
                id;

              renderEditor();

            }

          );

        tab.dataset.selected =
          String(context.section === id);

        tabs.append(tab);

      }

      controls.append(tabs);

      let fields;

      switch (context.section) {

        case "palette":

          fields =
            createPaletteEditor(draft);

          break;

        case "pattern":

          fields =
            createPatternEditor(draft);

          break;

        case "calendar":

          fields =
            createCalendarEditor(draft);

          break;

        case "illustrations":

          fields =
            createIllustrationsEditor(draft);

          break;
        case "polaroid":

          fields =
            createPolaroidEditor(draft);

          break;
        case "desktop":

          fields =
            createAppearanceDesktopEditor(draft);

          break;

        default:

          fields =
            createGeneralEditor(draft);

      }

      controls.append(fields);

      body.append(

        preview,

        controls

      );

    }

    panel.append(body);

    const footer =
      element(

        "footer",

        "appearance-editor-footer"

      );

    const tools =
      element(

        "div",

        "appearance-editor-tools"

      );

    if (

      context.type === "appearance" &&

      context.id

    ) {

      tools.append(

        iconButton(

          "download",

          "Экспорт оформления",

          () => exportAppearance(

            context.id

          )

        )

      );

      if (

        context.original?.origin === "builtin" ||

        context.original?.origin === "user-seed"

      ) {

        tools.append(

          iconButton(

            "refresh",

            "Восстановить исходное оформление",

            () => resetAppearance(

              context.id

            )

          )

        );

      }

      if (context.original?.removable) {

        tools.append(

          iconButton(

            "trash",

            "Удалить оформление",

            () => deleteAppearance(

              context.id

            )

          )

        );

      }

    }

    const actions =
      element(

        "div",

        "appearance-editor-actions"

      );

    actions.append(

      button(

        "Отмена",

        "appearance-secondary-button",

        () => closeEditor()

      ),

      button(

        "Сохранить",

        "appearance-primary-button",

        () => void saveEditor()

      )

    );

    footer.append(

      tools,

      actions

    );

    panel.append(footer);

    return panel;

  }

  function renderEditor() {

    renderDialog();

  }


  // =================================================
  // Explicit confirmation
  // ==================================================

  function askConfirmation({

    title,

    description,

    action

  }) {

    if (busy || confirmation) {

      return;

    }

    confirmation = {

      title,

      description,

      action,

      previousFocus:
        document.activeElement

    };

    renderDialog();

  }

  function dismissConfirmation() {

    const previous =
      confirmation?.previousFocus;

    confirmation = null;

    renderDialog();

    if (previous?.isConnected) {

      previous.focus();

    }

  }

  function createConfirmationDialog() {

    const context =
      confirmation;

    const panel =
      element(

        "section",

        "appearance-confirmation-dialog"

      );

    panel.setAttribute(

      "role",

      "alertdialog"

    );

    panel.setAttribute(

      "aria-modal",

      "true"

    );

    panel.setAttribute(

      "aria-label",

      context.title

    );

    panel.append(

      icon("warning", 28),

      element(

        "h2",

        "",

        context.title

      ),

      element(

        "p",

        "",

        context.description

      )

    );

    const actions =
      element(

        "div",

        "appearance-confirmation-actions"

      );

    actions.append(

      button(

        "Отмена",

        "appearance-secondary-button",

        dismissConfirmation

      ),

      button(

        "Подтвердить",

        "appearance-primary-button",

        async () => {

          if (

            busy ||

            confirmation !== context

          ) {

            return;

          }

          confirmation = null;

          renderDialog();

          await context.action();

        }

      )

    );

    panel.append(actions);

    return panel;

  }


  // =================================================
  // Dialog rendering and focus
  // ==================================================

  function renderDialog() {

    const visible =

      Boolean(editor || confirmation);

    dialogHost.hidden =
      !visible;

    header.inert =
      visible;

    navigation.inert =
      visible;

    content.inert =
      visible;

    dialogHost.replaceChildren();

    if (!visible) {

      return;

    }

    const overlay =
      element(

        "div",

        "appearance-dialog-overlay"

      );

    if (confirmation) {

      overlay.append(

        createConfirmationDialog()

      );

    } else if (editor) {

      overlay.append(

        createEditorDialog()

      );

    }

    dialogHost.append(overlay);

    const target =
      overlay.querySelector(

        "input:not([hidden]), button"

      );

    target?.focus();

  }

  function handleKeyboard(event) {

    if (

      destroyed ||

      !opened ||

      root.hidden

    ) {

      return;

    }

    if (event.key === "Escape") {

      if (busy) {

        return;

      }

      event.preventDefault();

      if (confirmation) {

        dismissConfirmation();

      } else if (editor) {

        closeEditor();

      } else if (previewId) {

        void clearPreview().then(render);

      } else {

        void close();

      }

      return;

    }

    if (

      event.key !== "Tab" ||

      dialogHost.hidden

    ) {

      return;

    }

    const focusable = Array.from(

      dialogHost.querySelectorAll(

        "button:not([disabled]), " +

        "input:not([disabled]), " +

        "select:not([disabled]), " +

        "textarea:not([disabled]), " +

        "a[href]"

      )

    ).filter(node =>

      !node.closest("[hidden]") &&

      node.getClientRects().length > 0

    );

    if (!focusable.length) {

      event.preventDefault();

      return;

    }

    const first =
      focusable[0];

    const last =
      focusable.at(-1);

    const active =
      document.activeElement;

    if (

      event.shiftKey &&

      (

        active === first ||

        !dialogHost.contains(active)

      )

    ) {

      event.preventDefault();

      last.focus();

    } else if (

      !event.shiftKey &&

      (

        active === last ||

        !dialogHost.contains(active)

      )

    ) {

      event.preventDefault();

      first.focus();

    }

  }


  // =================================================
  // Main content rendering
  // ==================================================

  function renderContent() {

    if (

      destroyed ||

      !opened

    ) {

      return;

    }

    switch (activeTab) {

      case "collections":

        renderCollections();

        break;

      case "calendar":

        renderCalendar();

        break;

      case "applications":

        renderApplicationAppearance();

        break;

      case "settings":

        renderSettings();

        break;

      default:

        renderGallery();

    }

  }

  function render() {

    if (

      destroyed ||

      !opened

    ) {

      return;

    }

    renderHeader();

    renderNavigation();

    renderFeedback();

    renderContent();

    renderDialog();

  }


  // =================================================
  // Appearance subscriptions
  // ==================================================

  function scheduleRender() {

    if (

      destroyed ||

      !opened ||

      busy ||

      renderQueued

    ) {

      return;

    }

    renderQueued = true;

    queueMicrotask(() => {

      renderQueued = false;

      if (

        destroyed ||

        !opened ||

        busy

      ) {

        return;

      }

      // Never replace an unsaved editor draft
      // when a calendar rule or another tab
      // changes the appearance state.

      if (editor || confirmation) {

        renderHeader();

        return;

      }

      render();

    });

  }

  function installListeners() {

    unsubscribe =
      sessionAppearance.subscribe(

        scheduleRender

      );

    document.addEventListener(

      "keydown",

      handleKeyboard

    );

    cleanup.push(() => {

      document.removeEventListener(

        "keydown",

        handleKeyboard

      );

    });

  }


  // =================================================
  // Mount and visibility
  // ==================================================

  function mount(container) {

    if (destroyed) {

      throw fail(

        "Галерея уже уничтожена.",

        "GALLERY_DESTROYED"

      );

    }

    if (mounted) {

      return root;

    }

    if (

      !container ||

      typeof container.append !==
        "function"

    ) {

      throw fail(

        "Не указан контейнер галереи.",

        "INVALID_GALLERY_CONTAINER"

      );

    }

    container.append(root);

    mounted = true;

    installListeners();

    return root;

  }

  async function open(options = {}) {

    if (

      destroyed ||

      !mounted

    ) {

      return false;

    }

    if (

      !sessionAppearance.getState().initialized

    ) {

      throw fail(

        "Контроллер оформлений не готов.",

        "APPEARANCE_CONTROLLER_UNAVAILABLE"

      );

    }

    if (

      options.scope &&

      SCOPES.some(

        item => item.id === options.scope

      )

    ) {

      if (opened) {

        await setScope(options.scope);

      } else {

        scope =
          options.scope;

      }

    }

    if (

      options.tab &&

      TABS.some(

        item => item.id === options.tab

      )

    ) {

      activeTab =
        options.tab;

    }

    if (opened) {

      render();

      return true;

    }

    returnFocus =
      document.activeElement;

    opened = true;

    root.hidden = false;

    try {

      await breakPhrases.reload();

    } catch {

      // Phrase settings are independent of
      // appearance gallery availability.

    }

    render();

    return true;

  }

  async function close({

    force = false

  } = {}) {

    if (!opened) {

      return false;

    }

    if (

      busy &&

      !force

    ) {

      return false;

    }

    await clearPreview();

    editor = null;

    confirmation = null;

    opened = false;

    root.hidden = true;

    dialogHost.hidden = true;

    dialogHost.replaceChildren();

    if (returnFocus?.isConnected) {

      returnFocus.focus();

    }

    returnFocus = null;

    if (typeof onClose === "function") {

      onClose();

    }

    return true;

  }


  // =================================================
  // Diagnostics
  // ==================================================

  function getDiagnostics() {

    return {

      version:
        APPEARANCE_GALLERY_VERSION,

      initialized:
        mounted,

      destroyed,

      opened,

      scope,

      activeTab,

      collectionFilter,

      searchQuery,

      includeDisabled,

      revision:
        lastGalleryRevision,

      busy,

      previewId,

      previewScope,

      editorOpen:
        Boolean(editor),

      editorType:
        editor?.type || null,

      editorAppearanceId:
        editor?.id || null,

      confirmationOpen:
        Boolean(confirmation),

      privateMediaUploadAvailable:

        typeof onUploadMedia ===
          "function",

      appearanceCount:

        sessionAppearance

          .getAppearances().length,

      patternCount:

        getPatterns().length,
      appearanceIconCount:
        getAppearanceIcons().length,

      polaroidEditorAvailable: true,

      polaroidIconSearchAvailable: true,

      polaroidLivePreviewAvailable: true,

      polaroidYearEditable: false,
      collectionCount:

        getCollections().length,

      lastError:
        errorMessage,

      policies: {

        independentScopes: true,

        controllerOwnsPersistence: true,

        previewPersists: false,

        editsUseRevisionChecks: true,

        requireName: true,

        requireCollection: true,

        explicitDeleteConfirmation: true,

        explicitResetConfirmation: true,

        directStorageWrites: false,

        replacesProfileTheme: false,

        replacesPersonalPhotographs: false,

        browserTestsCompleted: false

      }

    };

  }


  // =================================================
  // Cleanup
  // ==================================================

  function destroy() {

    if (destroyed) {

      return;

    }

    destroyed = true;

    opened = false;

    mounted = false;

    if (previewScope !== null) {

      try {

        sessionAppearance.clearPreview(

          previewScope

        );

      } catch {}

    }

    previewScope = null;

    previewId = null;

    unsubscribe?.();

    unsubscribe = null;

    for (const dispose of cleanup.splice(0)) {

      try {

        dispose();

      } catch {}

    }

    editor = null;

    confirmation = null;

    root.remove();

  }


  // =================================================
  // Public controller
  // ==================================================

  return Object.freeze({

    element: root,

    mount,

    open,

    close,

    destroy,

    render,

    setScope,

    setTab,

    openEditor,

    closeEditor,

    openCollectionEditor,

    startPreview,

    clearPreview,

    activateAppearance,

    activateAutomatic,

    getDiagnostics,

    isOpen:

      () => opened

  });

}


// ==================================================
// Module interface
// ==================================================

export const appearanceGallery = Object.freeze({

  version:
    APPEARANCE_GALLERY_VERSION,

  create:
    createAppearanceGallery,

  createPreview:
    createAppearancePreview

});

export default createAppearanceGallery;
