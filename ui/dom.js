
// ==================================================
// DUAL. — DOM Interface Utilities
// ==================================================

import {
  buildApplicationVariables
} from "../core/themes.js";

// --------------------------------------------------
// DOM lookup
// --------------------------------------------------

export function $(selector, root = document) {

  return root.querySelector(selector);

}

export function $$(selector, root = document) {

  return Array.from(
    root.querySelectorAll(selector)
  );

}

export function requireElement(
  selector,
  root = document
) {

  const element = $(selector, root);

  if (!element) {

    throw new Error(
      `Required UI element not found: ${selector}`
    );

  }

  return element;

}

// --------------------------------------------------
// Children
// --------------------------------------------------

export function appendChildren(
  element,
  ...children
) {

  for (const child of children.flat(Infinity)) {

    if (
      child === null ||
      child === undefined ||
      typeof child === "boolean"
    ) {
      continue;
    }

    if (child instanceof Node) {

      element.append(child);

    } else {

      element.append(
        document.createTextNode(String(child))
      );

    }

  }

  return element;

}

export function replaceChildren(
  element,
  ...children
) {

  element.replaceChildren();

  return appendChildren(element, ...children);

}

// --------------------------------------------------
// Attributes
// --------------------------------------------------

export function setAttributes(
  element,
  attributes = {}
) {

  for (const [name, value] of
    Object.entries(attributes)) {

    if (
      value === null ||
      value === undefined
    ) {

      element.removeAttribute(name);

    } else if (
      typeof value === "boolean" &&
      !name.startsWith("aria-") &&
      !name.startsWith("data-")
    ) {

      element.toggleAttribute(name, value);

    } else {

      element.setAttribute(
        name,
        String(value)
      );

    }

  }

  return element;

}

// --------------------------------------------------
// CSS variables
// --------------------------------------------------

export function setVariables(
  element,
  variables = {}
) {

  for (const [name, value] of
    Object.entries(variables)) {

    if (!name.startsWith("--")) {
      continue;
    }

    if (value == null) {

      element.style.removeProperty(name);

    } else {

      element.style.setProperty(
        name,
        String(value)
      );

    }

  }

  return element;

}

export function applyApplicationColors(
  element,
  color,
  profileId
) {

  return setVariables(
    element,
    buildApplicationVariables(
      color,
      profileId
    )
  );

}

// --------------------------------------------------
// Element creation
// --------------------------------------------------

export function createElement(
  tag,
  options = {},
  ...children
) {

  const element = document.createElement(tag);

  const {
    className,
    id,
    text,
    attributes,
    dataset,
    style,
    variables,
    on,
    hidden
  } = options;

  if (className) {

    element.className = Array.isArray(className)

      ? className.filter(Boolean).join(" ")

      : className;

  }

  if (id) {
    element.id = id;
  }

  if (text != null) {
    element.textContent = String(text);
  }

  if (attributes) {
    setAttributes(element, attributes);
  }

  if (dataset) {

    for (const [key, value] of
      Object.entries(dataset)) {

      if (value != null) {
        element.dataset[key] = String(value);
      }

    }

  }

  if (style) {

    for (const [key, value] of
      Object.entries(style)) {

      if (value == null) {
        continue;
      }

      if (
        key.startsWith("--") ||
        key.includes("-")
      ) {

        element.style.setProperty(
          key,
          String(value)
        );

      } else {

        element.style[key] = String(value);

      }

    }

  }

  if (variables) {
    setVariables(element, variables);
  }

  if (on) {

    for (const [event, handler] of
      Object.entries(on)) {

      if (typeof handler === "function") {

        element.addEventListener(
          event,
          handler
        );

      }

    }

  }

  if (hidden !== undefined) {
    element.hidden = Boolean(hidden);
  }

  return appendChildren(
    element,
    ...children
  );

}

// --------------------------------------------------
// SVG icons
//
// Local SVG paths. No external icon library.
// --------------------------------------------------

const SVG_NS =
  "http://www.w3.org/2000/svg";

const ICONS = Object.freeze({

  menu: [
    "M4 6h16",
    "M4 12h16",
    "M4 18h16"
  ],

  close: [
    "M6 6l12 12",
    "M18 6L6 18"
  ],

  minus: [
    "M5 12h14"
  ],

  plus: [
    "M12 5v14",
    "M5 12h14"
  ],

  maximize: [
    "M5 5h14v14H5z"
  ],

  restore: [
    "M8 5h11v11",
    "M5 8h11v11H5z"
  ],

  "chevron-left": [
    "M15 18l-6-6 6-6"
  ],

  "chevron-right": [
    "M9 18l6-6-6-6"
  ],

  "chevron-down": [
    "M6 9l6 6 6-6"
  ],

  "chevron-up": [
    "M6 15l6-6 6 6"
  ],

  check: [
    "M5 12l4 4L19 6"
  ],

  bell: [
    "M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9",
    "M10 21h4"
  ],

  search: [
    "M11 3a8 8 0 1 0 0 16 8 8 0 0 0 0-16z",
    "M17 17l4 4"
  ],

  grid: [
    "M3 3h7v7H3z",
    "M14 3h7v7h-7z",
    "M3 14h7v7H3z",
    "M14 14h7v7h-7z"
  ],

    settings: [
    "M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.38a2 2 0 0 0-.73-2.73l-.15-.09a2 2 0 0 1-1-1.74v-.51a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z",
    "M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z"
  ],

  calendar: [
    "M4 5h16v16H4z",
    "M8 3v4",
    "M16 3v4",
    "M4 10h16",
    "M8 14h2",
    "M14 14h2",
    "M8 17h2"
  ],

  note: [
    "M5 3h14v13l-5 5H5z",
    "M14 21v-5h5",
    "M8 8h8",
    "M8 12h8"
  ],

  edit: [
    "M4 20l4-1 12-12-3-3L5 16z",
    "M14 7l3 3"
  ],

  trash: [
    "M3 6h18",
    "M9 6V3h6v3",
    "M6 6l1 15h10l1-15",
    "M10 10v7",
    "M14 10v7"
  ],

  image: [
    "M3 3h18v18H3z",
    "M8 7a2 2 0 1 0 0 4 2 2 0 0 0 0-4z",
    "M3 18l6-5 4 3 4-6 4 4"
  ],

  folder: [
    "M3 5h7l2 3h9v12H3z"
  ],

  archive: [
    "M3 4h18v5H3z",
    "M5 9v12h14V9",
    "M10 13h4"
  ],

  package: [
    "M3 7l9-4 9 4v10l-9 4-9-4z",
    "M3 7l9 4 9-4",
    "M12 11v10",
    "M7 5l10 4"
  ],

  code: [
    "M8 6l-6 6 6 6",
    "M16 6l6 6-6 6",
    "M14 3l-4 18"
  ],

  user: [
    "M12 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8z",
    "M4 21v-2a8 8 0 0 1 16 0v2"
  ],

  users: [
    "M9 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8z",
    "M2 21v-2a7 7 0 0 1 14 0v2",
    "M17 4a4 4 0 0 1 0 7",
    "M19 15a5 5 0 0 1 3 5"
  ],

  clock: [
    "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z",
    "M12 6v6l4 2"
  ],

  home: [
    "M3 10l9-7 9 7",
    "M5 9v12h14V9",
    "M10 21v-7h4v7"
  ],

  upload: [
    "M12 16V3",
    "M7 8l5-5 5 5",
    "M4 16v5h16v-5"
  ],

  download: [
    "M12 3v13",
    "M7 11l5 5 5-5",
    "M4 17v4h16v-4"
  ],

  refresh: [
    "M20 7a9 9 0 1 0 1 8",
    "M20 3v5h-5"
  ],

  cloud: [
    "M6 18a4 4 0 0 1-1-8 7 7 0 0 1 13-1 5 5 0 0 1 0 9z"
  ],

  alert: [
    "M12 3l10 18H2z",
    "M12 9v5",
    "M12 17v1"
  ],

  info: [
    "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z",
    "M12 11v6",
    "M12 7v1"
  ],

  more: [
    "M5 12h1",
    "M11 12h2",
    "M18 12h1"
  ],

  lock: [
    "M5 10h14v11H5z",
    "M8 10V6a4 4 0 0 1 8 0v4",
    "M12 14v3"
  ],

  gift: [
    "M3 8h18v4H3z",
    "M5 12h14v9H5z",
    "M12 8v13",
    "M12 8C3 8 5 0 9 3l3 5",
    "M12 8c9 0 7-8 3-5z"
  ],

  app: [
    "M4 4h16v16H4z",
    "M9 9h6v6H9z"
  ]

});

// --------------------------------------------------
// Icon creation
// --------------------------------------------------

export function createIcon(
  name,
  {
    size = 18,
    className = ""
  } = {}
) {

  const svg = document.createElementNS(
    SVG_NS,
    "svg"
  );

  setAttributes(svg, {

    xmlns: SVG_NS,
    viewBox: "0 0 24 24",
    width: size,
    height: size,
    fill: "none",
    stroke: "currentColor",
    "stroke-width": 1.7,
    "stroke-linecap": "round",
    "stroke-linejoin": "round",
    "aria-hidden": "true",
    focusable: "false",
    class: className

  });

  const paths = Object.hasOwn(ICONS, name)

    ? ICONS[name]

    : ICONS.app;

  for (const data of paths) {

    const path = document.createElementNS(
      SVG_NS,
      "path"
    );

    path.setAttribute("d", data);

    svg.append(path);

  }

  return svg;

}

// --------------------------------------------------
// Buttons
// --------------------------------------------------

export function createButton({

  text = "",
  icon = null,
  label = "",
  title = "",
  className = "",
  disabled = false,
  attributes = {},
  dataset = {},
  onClick = null

} = {}) {

  const accessibleLabel =
    label || text || title || icon || "Кнопка";

  const button = createElement(
    "button",
    {
      className,
      attributes: {
        ...attributes,
        type: "button",
        "aria-label": accessibleLabel,
        title: title || null,
        disabled
      },
      dataset
    }
  );

  if (icon) {

    button.append(
      createIcon(icon)
    );

  }

  if (text) {

    button.append(
      createElement("span", { text })
    );

  }

  if (typeof onClick === "function") {

    button.addEventListener(
      "click",
      onClick
    );

  }

  return button;

}

export function createIconButton(
  icon,
  label,
  onClick,
  options = {}
) {

  return createButton({

    ...options,

    icon,
    label,

    title: options.title ?? label,

    onClick

  });

}

// --------------------------------------------------
// Application icons
// --------------------------------------------------

export function createApplicationIcon(
  app,
  {
    className = "desktop-app-icon",
    size = 24,
    profileId
  } = {}
) {

  const element = createElement(
    "span",
    {
      className,
      attributes: {
        "aria-hidden": "true"
      }
    }
  );

  applyApplicationColors(
    element,
    app.color,
    profileId
  );

  element.append(
    createIcon(
      app.icon || "app",
      { size }
    )
  );

  return element;

}

// --------------------------------------------------
// Visibility
// --------------------------------------------------

export function setVisible(
  element,
  visible
) {

  element.hidden = !visible;

  return element;

}

export function setExpanded(
  element,
  expanded
) {

  element.setAttribute(
    "aria-expanded",
    String(Boolean(expanded))
  );

  return element;

}

// --------------------------------------------------
// Event listeners and cleanup
// --------------------------------------------------

export function listen(
  target,
  event,
  handler,
  options
) {

  target.addEventListener(
    event,
    handler,
    options
  );

  return () => {

    target.removeEventListener(
      event,
      handler,
      options
    );

  };

}

export function createCleanupGroup() {

  const callbacks = new Set();

  return {

    add(callback) {

      if (typeof callback !== "function") {

        throw new TypeError(
          "Cleanup callback must be a function."
        );

      }

      callbacks.add(callback);

      return callback;

    },

    clear() {

      const errors = [];

      for (const callback of callbacks) {

        try {

          callback();

        } catch (error) {

          errors.push(error);

        }

      }

      callbacks.clear();

      if (errors.length) {

        console.error(
          "DUAL UI cleanup errors:",
          errors
        );

      }

    }

  };

}

// --------------------------------------------------
// Outside interaction
// --------------------------------------------------

export function onOutsideClick(
  elements,
  callback
) {

  const targets = Array.isArray(elements)

    ? elements

    : [elements];

  return listen(
    document,
    "pointerdown",
    event => {

      const path = event.composedPath();

      const inside = targets.some(
        element =>
          element &&
          path.includes(element)
      );

      if (!inside) {
        callback(event);
      }

    }
  );

}

export function onEscape(callback) {

  return listen(
    document,
    "keydown",
    event => {

      if (
        event.key === "Escape" &&
        !event.defaultPrevented
      ) {

        callback(event);

      }

    }
  );

}

// --------------------------------------------------
// Public interface
// --------------------------------------------------

export const dom = Object.freeze({

  $,
  $$,
  requireElement,

  create: createElement,
  append: appendChildren,
  replace: replaceChildren,

  setAttributes,
  setVariables,
  applyApplicationColors,

  icon: createIcon,
  button: createButton,
  iconButton: createIconButton,
  applicationIcon: createApplicationIcon,

  setVisible,
  setExpanded,

  listen,
  createCleanupGroup,
  onOutsideClick,
  onEscape

});

export default dom;
