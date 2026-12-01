
// ==================================================
// DUAL. — Color Utilities
// ==================================================

// --------------------------------------------------
// Helpers
// --------------------------------------------------

export function clamp(value, min = 0, max = 100) {

  const number = Number(value);

  if (!Number.isFinite(number)) {
    throw new TypeError("Invalid numeric value.");
  }

  return Math.min(max, Math.max(min, number));

}

export function normalizeHue(value) {

  const number = Number(value);

  if (!Number.isFinite(number)) {
    throw new TypeError("Invalid hue.");
  }

  return ((number % 360) + 360) % 360;

}

// --------------------------------------------------
// HEX validation
// --------------------------------------------------

export function isValidHex(value) {

  return (

    typeof value === "string" &&

    /^#?(?:[0-9a-f]{3}|[0-9a-f]{6})$/i
      .test(value.trim())

  );

}

export function normalizeHex(value) {

  if (!isValidHex(value)) {

    throw new TypeError(
      `Invalid HEX color: ${value}`
    );

  }

  let hex = value.trim().replace(/^#/, "");

  if (hex.length === 3) {

    hex = [...hex]
      .map(character => character.repeat(2))
      .join("");

  }

  return `#${hex.toUpperCase()}`;

}

// --------------------------------------------------
// HEX to RGB
// --------------------------------------------------

export function hexToRgb(value) {

  const hex = normalizeHex(value);

  return {

    r: parseInt(hex.slice(1, 3), 16),

    g: parseInt(hex.slice(3, 5), 16),

    b: parseInt(hex.slice(5, 7), 16)

  };

}

// --------------------------------------------------
// RGB to HEX
// --------------------------------------------------

export function rgbToHex({ r, g, b }) {

  const channels = [r, g, b].map(value =>

    Math.round(clamp(value, 0, 255))

      .toString(16)

      .padStart(2, "0")

  );

  return `#${channels.join("").toUpperCase()}`;

}

// --------------------------------------------------
// RGB to HSL
// --------------------------------------------------

export function rgbToHsl({ r, g, b }) {

  r = clamp(r, 0, 255) / 255;
  g = clamp(g, 0, 255) / 255;
  b = clamp(b, 0, 255) / 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);

  const delta = max - min;

  let h = 0;
  let s = 0;

  const l = (max + min) / 2;

  if (delta !== 0) {

    s = delta /
      (1 - Math.abs(2 * l - 1));

    switch (max) {

      case r:

        h = ((g - b) / delta) % 6;
        break;

      case g:

        h = (b - r) / delta + 2;
        break;

      case b:

        h = (r - g) / delta + 4;
        break;

    }

    h *= 60;

  }

  return {

    h: normalizeHue(h),

    s: s * 100,

    l: l * 100

  };

}

// --------------------------------------------------
// HSL to RGB
// --------------------------------------------------

export function hslToRgb({ h, s, l }) {

  h = normalizeHue(h);

  s = clamp(s) / 100;

  l = clamp(l) / 100;

  const c =
    (1 - Math.abs(2 * l - 1)) * s;

  const x =
    c * (1 - Math.abs((h / 60) % 2 - 1));

  const m = l - c / 2;

  let r = 0;
  let g = 0;
  let b = 0;

  if (h < 60) {

    [r, g, b] = [c, x, 0];

  } else if (h < 120) {

    [r, g, b] = [x, c, 0];

  } else if (h < 180) {

    [r, g, b] = [0, c, x];

  } else if (h < 240) {

    [r, g, b] = [0, x, c];

  } else if (h < 300) {

    [r, g, b] = [x, 0, c];

  } else {

    [r, g, b] = [c, 0, x];

  }

  return {

    r: Math.round((r + m) * 255),

    g: Math.round((g + m) * 255),

    b: Math.round((b + m) * 255)

  };

}

// --------------------------------------------------
// Direct conversions
// --------------------------------------------------

export function hexToHsl(value) {

  return rgbToHsl(
    hexToRgb(value)
  );

}

export function hslToHex(value) {

  return rgbToHex(
    hslToRgb(value)
  );

}

// --------------------------------------------------
// Color adjustment
// --------------------------------------------------

export function adjustColor(

  color,

  {
    hue = 0,
    saturation = 0,
    lightness = 0
  } = {}

) {

  const hsl = hexToHsl(color);

  return hslToHex({

    h: normalizeHue(
      hsl.h + Number(hue)
    ),

    s: clamp(
      hsl.s + Number(saturation)
    ),

    l: clamp(
      hsl.l + Number(lightness)
    )

  });

}

export function lighten(color, amount = 10) {

  return adjustColor(color, {

    lightness: Math.abs(amount)

  });

}

export function darken(color, amount = 10) {

  return adjustColor(color, {

    lightness: -Math.abs(amount)

  });

}

export function saturate(color, amount = 10) {

  return adjustColor(color, {

    saturation: Math.abs(amount)

  });

}

export function desaturate(color, amount = 10) {

  return adjustColor(color, {

    saturation: -Math.abs(amount)

  });

}

// --------------------------------------------------
// Color mixing
// --------------------------------------------------

export function mixColors(
  first,
  second,
  amount = 50
) {

  const a = hexToRgb(first);

  const b = hexToRgb(second);

  const weight = clamp(amount) / 100;

  return rgbToHex({

    r: a.r * (1 - weight) + b.r * weight,

    g: a.g * (1 - weight) + b.g * weight,

    b: a.b * (1 - weight) + b.b * weight

  });

}

// --------------------------------------------------
// Transparent colors
// --------------------------------------------------

export function toRgba(color, opacity = 1) {

  const { r, g, b } = hexToRgb(color);

  const alpha = clamp(opacity, 0, 1);

  return `rgba(${r}, ${g}, ${b}, ${alpha})`;

}

// --------------------------------------------------
// Relative luminance — WCAG
// --------------------------------------------------

function linearize(channel) {

  const value = channel / 255;

  return value <= 0.04045

    ? value / 12.92

    : Math.pow(
        (value + 0.055) / 1.055,
        2.4
      );

}

export function getLuminance(color) {

  const { r, g, b } = hexToRgb(color);

  return (

    0.2126 * linearize(r) +

    0.7152 * linearize(g) +

    0.0722 * linearize(b)

  );

}

// --------------------------------------------------
// Contrast ratio
// --------------------------------------------------

export function getContrastRatio(
  first,
  second
) {

  const a = getLuminance(first);

  const b = getLuminance(second);

  const lighter = Math.max(a, b);

  const darker = Math.min(a, b);

  return (

    (lighter + 0.05) /

    (darker + 0.05)

  );

}

// --------------------------------------------------
// Accessible text color
// --------------------------------------------------

export function getReadableTextColor(

  background,

  {
    light = "#FFFFFF",
    dark = "#171717",
    minimumRatio = 4.5
  } = {}

) {

  const lightColor = normalizeHex(light);

  const darkColor = normalizeHex(dark);

  const lightRatio = getContrastRatio(
    background,
    lightColor
  );

  const darkRatio = getContrastRatio(
    background,
    darkColor
  );

  const preferred = lightRatio >= darkRatio

    ? lightColor

    : darkColor;

  if (
    Math.max(lightRatio, darkRatio) >=
    minimumRatio
  ) {

    return preferred;

  }

  // Fallback to pure black or white.

  const whiteRatio = getContrastRatio(
    background,
    "#FFFFFF"
  );

  const blackRatio = getContrastRatio(
    background,
    "#000000"
  );

  return whiteRatio >= blackRatio

    ? "#FFFFFF"

    : "#000000";

}

// --------------------------------------------------
// Accessibility evaluation
// --------------------------------------------------

export function evaluateContrast(
  foreground,
  background
) {

  const ratio = getContrastRatio(
    foreground,
    background
  );

  return {

    ratio,

    displayRatio: ratio.toFixed(2),

    normalTextAA: ratio >= 4.5,

    largeTextAA: ratio >= 3,

    normalTextAAA: ratio >= 7,

    largeTextAAA: ratio >= 4.5,

    graphicalAA: ratio >= 3

  };

}

// --------------------------------------------------
// Automatic color derivation
// --------------------------------------------------

export function deriveColorVariants(color) {

  const base = normalizeHex(color);

  return Object.freeze({

    base,

    hover: darken(base, 5),

    active: darken(base, 10),

    soft: mixColors(base, "#FFFFFF", 85),

    muted: desaturate(base, 20),

    border: mixColors(base, "#FFFFFF", 60),

    text: getReadableTextColor(base),

    translucent: toRgba(base, 0.15)

  });

}

// --------------------------------------------------
// Public interface
// --------------------------------------------------

export const colors = Object.freeze({

  clamp,

  normalizeHue,

  isValidHex,

  normalizeHex,

  hexToRgb,

  rgbToHex,

  rgbToHsl,

  hslToRgb,

  hexToHsl,

  hslToHex,

  adjustColor,

  lighten,

  darken,

  saturate,

  desaturate,

  mixColors,

  toRgba,

  getLuminance,

  getContrastRatio,

  getReadableTextColor,

  evaluateContrast,

  deriveColorVariants

});

export default colors;
