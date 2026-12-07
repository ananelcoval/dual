/**
 * DUAL.
 * Appearance Patterns
 *
 * Foundation — 01.8
 * Version: 1.0.0
 *
 * Responsibilities:
 * - Procedural SVG pattern library
 * - Pattern parameter normalization
 * - Pattern rendering
 * - Pattern previews
 * - Background style generation
 * - Bounded in-memory rendering cache
 *
 * No storage, DOM mutations, external requests
 * or third-party dependencies.
 */

export const PATTERN_SCHEMA_VERSION = 1;
export const PATTERN_LIBRARY_VERSION = "1.0.2";

const DEFAULT_COLORS = ["#917D6C", "#A68F7C"];
const DEFAULT_OPACITY = 0.15;
const MAX_CACHE_ENTRIES = 128;

const renderCache = new Map();

/* =========================================================
   01. UTILITIES
   ========================================================= */

function deepFreeze(value) {
    if (
        value === null ||
        typeof value !== "object" ||
        Object.isFrozen(value)
    ) {
        return value;
    }

    Object.values(value).forEach(deepFreeze);

    return Object.freeze(value);
}

function clamp(value, min, max, fallback) {
    if (
        value === null ||
        value === undefined ||
        value === "" ||
        typeof value === "boolean"
    ) {
        return fallback;
    }

    const number = Number(value);

    if (!Number.isFinite(number)) {
        return fallback;
    }

    return Math.min(max, Math.max(min, number));
}

function round(value, precision = 4) {
    const factor = 10 ** precision;

    return Math.round(value * factor) / factor;
}

function normalizeRotation(value) {
    const rotation = clamp(
        value,
        -100000,
        100000,
        0
    );

    return round(
        ((rotation % 360) + 360) % 360
    );
}

export function isPatternColor(value) {
    return (
        typeof value === "string" &&
        /^#[0-9a-f]{6}$/i.test(value)
    );
}

function normalizeColors(value, fallback) {
    const input = Array.isArray(value)
        ? value
        : [];

    const colors = input
        .filter(isPatternColor)
        .slice(0, 8)
        .map(color => color.toUpperCase());

    return colors.length
        ? colors
        : [...fallback];
}

function getColor(colors, index = 0) {
    return colors[index % colors.length];
}

function getCache(key) {
    if (!renderCache.has(key)) {
        return null;
    }

    const value = renderCache.get(key);

    // Update LRU order.
    renderCache.delete(key);
    renderCache.set(key, value);

    return value;
}

function setCache(key, value) {
    renderCache.delete(key);
    renderCache.set(key, value);

    while (renderCache.size > MAX_CACHE_ENTRIES) {
        const oldestKey =
            renderCache.keys().next().value;

        renderCache.delete(oldestKey);
    }

    return value;
}

/* =========================================================
   02. PATTERN GROUPS
   ========================================================= */

export const PATTERN_GROUPS = deepFreeze([
    {
        id: "geometric",
        name: "Geometric",
        label: "Геометрические",
        order: 10
    },
    {
        id: "botanical",
        name: "Botanical",
        label: "Растительные",
        order: 20
    },
    {
        id: "seasonal",
        name: "Seasonal",
        label: "Сезонные",
        order: 30
    },
    {
        id: "celebration",
        name: "Celebration",
        label: "Праздничные",
        order: 40
    },
    {
        id: "hogwarts",
        name: "Hogwarts",
        label: "Hogwarts",
        order: 50
    },
    {
        id: "celestial",
        name: "Celestial",
        label: "Небесные",
        order: 60
    },
    {
        id: "minimal",
        name: "Minimal",
        label: "Минималистичные",
        order: 70
    }
]);

/* =========================================================
   03. PATTERN FACTORY
   ========================================================= */

function definePattern({
    id,
    name,
    label,
    groupId,
    order,

    colors = DEFAULT_COLORS,
    opacity = DEFAULT_OPACITY,

    tileWidth = 160,
    tileHeight = 160,

    minColors = 1,
    recommendedColors = 2,

    supportsRotation = true,
    supportsScale = true,
    supportsDensity = true
}) {
    return {
        schemaVersion: PATTERN_SCHEMA_VERSION,

        id,
        name,
        label,
        groupId,
        order,

        procedural: true,
        animated: false,

        tile: {
            width: tileWidth,
            height: tileHeight
        },

        colorSettings: {
            min: minColors,
            recommended: recommendedColors,
            max: 8
        },

        capabilities: {
            colors: id !== "plain",
            opacity: id !== "plain",
            rotation: supportsRotation,
            scale: supportsScale,
            density: supportsDensity
        },

        defaults: {
            id,
            colors: [...colors],
            opacity,
            scale: 1,
            density: 1,
            rotation: 0,
            animated: false
        }
    };
}

/* =========================================================
   04. PATTERN REGISTRY
   ========================================================= */

export const PATTERN_PRESETS = deepFreeze([

    // GEOMETRIC

    definePattern({
        id: "stripes",
        name: "Stripes",
        label: "Полосы",
        groupId: "geometric",
        order: 10,
        colors: ["#F7EFE5"],
        opacity: 0.65,
        tileWidth: 120,
        tileHeight: 120
    }),

    definePattern({
        id: "dots",
        name: "Dots",
        label: "Точки",
        groupId: "geometric",
        order: 20,
        tileWidth: 32,
        tileHeight: 32
    }),

    definePattern({
        id: "grid",
        name: "Grid",
        label: "Сетка",
        groupId: "geometric",
        order: 30,
        tileWidth: 36,
        tileHeight: 36
    }),

    definePattern({
        id: "diamonds",
        name: "Diamonds",
        label: "Ромбы",
        groupId: "geometric",
        order: 40,
        tileWidth: 64,
        tileHeight: 64
    }),

    definePattern({
        id: "arches",
        name: "Arches",
        label: "Арки",
        groupId: "geometric",
        order: 50,
        tileWidth: 80,
        tileHeight: 80
    }),

    definePattern({
        id: "gingham",
        name: "Gingham",
        label: "Клетка",
        groupId: "geometric",
        order: 60,
        tileWidth: 64,
        tileHeight: 64
    }),

    definePattern({
        id: "waves",
        name: "Waves",
        label: "Волны",
        groupId: "geometric",
        order: 70,
        tileWidth: 96,
        tileHeight: 48
    }),

    definePattern({
        id: "chevron",
        name: "Chevron",
        label: "Шеврон",
        groupId: "geometric",
        order: 80,
        tileWidth: 64,
        tileHeight: 48
    }),

    // BOTANICAL

    definePattern({
        id: "flowers",
        name: "Flowers",
        label: "Цветы",
        groupId: "botanical",
        order: 10,
        colors: ["#B93465", "#42613C"]
    }),

    definePattern({
        id: "branches",
        name: "Branches",
        label: "Веточки",
        groupId: "botanical",
        order: 20,
        colors: ["#687D4A", "#A5B09F"]
    }),

    // SEASONAL

    definePattern({
        id: "citrus",
        name: "Citrus",
        label: "Цитрусы",
        groupId: "seasonal",
        order: 10,
        colors: ["#E5B73F", "#687D4A"]
    }),

    definePattern({
        id: "leaves",
        name: "Leaves",
        label: "Листья",
        groupId: "seasonal",
        order: 20,
        colors: ["#923D2B", "#77432E", "#B96E42"]
    }),

    definePattern({
        id: "snowflakes",
        name: "Snowflakes",
        label: "Снежинки",
        groupId: "seasonal",
        order: 30,
        colors: ["#8495A6", "#526C83"]
    }),

    // CELEBRATION

    definePattern({
        id: "hearts",
        name: "Hearts",
        label: "Сердца",
        groupId: "celebration",
        order: 10,
        colors: ["#9C4658", "#C77C89"],
        opacity: 0.30
    }),

    definePattern({
        id: "confetti",
        name: "Confetti",
        label: "Конфетти",
        groupId: "celebration",
        order: 20,
        colors: [
            "#B32B52",
            "#D79B25",
            "#577B52",
            "#D95F72",
            "#785082"
        ],
        opacity: 0.30
    }),

    definePattern({
        id: "stars",
        name: "Stars",
        label: "Звёзды",
        groupId: "celebration",
        order: 30,
        colors: ["#E5B94D", "#B6A487"],
        opacity: 0.30
    }),

    definePattern({
        id: "pumpkins",
        name: "Pumpkins",
        label: "Тыквы",
        groupId: "celebration",
        order: 40,
        colors: ["#BF5924", "#9F471E", "#492B20"],
        opacity: 0.30
    }),

    definePattern({
        id: "ornaments",
        name: "Ornaments",
        label: "Ёлочные шары",
        groupId: "celebration",
        order: 50,
        colors: ["#E5B94D", "#AC2335", "#FAE2A2"],
        opacity: 0.30
    }),

    definePattern({
        id: "holly",
        name: "Holly",
        label: "Остролист",
        groupId: "celebration",
        order: 60,
        colors: ["#AF626A", "#C98A8B", "#849B7F", "#A0B399"],
        opacity: 0.30
    }),

    definePattern({
        id: "bows",
        name: "Bows",
        label: "Банты",
        groupId: "celebration",
        order: 70,
        colors: ["#9C4658", "#C77C89"]
    }),

    // HOGWARTS

    definePattern({
        id: "serpents",
        name: "Serpents",
        label: "Змеи",
        groupId: "hogwarts",
        order: 10,
        colors: ["#B8C5BA", "#54785D"]
    }),

    definePattern({
        id: "flames",
        name: "Flames",
        label: "Пламя",
        groupId: "hogwarts",
        order: 20,
        colors: ["#DFBA70", "#A74B40"]
    }),

    definePattern({
        id: "feathers",
        name: "Feathers",
        label: "Перья",
        groupId: "hogwarts",
        order: 30,
        colors: ["#C6A17A", "#7892AB"]
    }),

    definePattern({
        id: "honeycomb",
        name: "Honeycomb",
        label: "Соты",
        groupId: "hogwarts",
        order: 40,
        colors: ["#493B29"],
        tileWidth: Math.sqrt(3) * 24,
        tileHeight: 72
    }),

    definePattern({
        id: "castles",
        name: "Castles",
        label: "Замки",
        groupId: "hogwarts",
        order: 50,
        colors: ["#826747", "#483B32"]
    }),

    // CELESTIAL

    definePattern({
        id: "constellations",
        name: "Constellations",
        label: "Созвездия",
        groupId: "celestial",
        order: 10,
        colors: ["#C4A381", "#D5C9B7"]
    }),

    definePattern({
        id: "moons",
        name: "Moons",
        label: "Луны",
        groupId: "celestial",
        order: 20,
        colors: ["#C4A381", "#917D6C"]
    }),

    // MINIMAL

    definePattern({
        id: "plain",
        name: "Plain",
        label: "Без узора",
        groupId: "minimal",
        order: 10,
        opacity: 0,
        supportsRotation: false,
        supportsScale: false,
        supportsDensity: false
    })
]);

const PATTERN_INDEX = new Map(
    PATTERN_PRESETS.map(
        pattern => [pattern.id, pattern]
    )
);

/* =========================================================
   05. PARAMETER NORMALIZATION
   ========================================================= */

export function hasPattern(id) {
    return PATTERN_INDEX.has(id);
}

export function getPattern(id) {
    return PATTERN_INDEX.get(id) || null;
}

export function getPatterns() {
    return [...PATTERN_PRESETS];
}

export function getPatternGroups() {
    return [...PATTERN_GROUPS];
}

export function getPatternsByGroup(groupId) {
    return PATTERN_PRESETS.filter(
        pattern => pattern.groupId === groupId
    );
}

export function getDefaultPatternSettings(id) {
    const pattern = getPattern(id);

    if (!pattern) {
        return null;
    }

    return {
        ...pattern.defaults,
        colors: [...pattern.defaults.colors]
    };
}

export function normalizePatternSettings(input = {}) {
    const source =
        input && typeof input === "object"
            ? input
            : {};

    const id = source.id ?? "plain";

    const pattern = getPattern(id);

    if (!pattern) {
        throw new RangeError(
            `Unknown appearance pattern: ${id}`
        );
    }

    const defaults = pattern.defaults;
    const capabilities = pattern.capabilities;

    return {
        id,

        colors: normalizeColors(
            source.colors,
            defaults.colors
        ),

        opacity: capabilities.opacity
            ? round(clamp(
                source.opacity,
                0,
                1,
                defaults.opacity
            ))
            : 0,

        scale: capabilities.scale
            ? round(clamp(
                source.scale,
                0.5,
                3,
                defaults.scale
            ))
            : 1,

        density: capabilities.density
            ? round(clamp(
                source.density,
                0.5,
                2,
                defaults.density
            ))
            : 1,

        rotation: capabilities.rotation
            ? normalizeRotation(
                source.rotation
            )
            : 0,

        // Patterns remain static.
        animated: false
    };
}

/* =========================================================
   06. SVG PRIMITIVES
   ========================================================= */

function path(d, attributes = "") {
    return `<path d="${d}" ${attributes}/>`;
}

function circle(cx, cy, r, fill) {
    return `<circle
        cx="${cx}"
        cy="${cy}"
        r="${r}"
        fill="${fill}"
    />`;
}

function ellipse(
    cx,
    cy,
    rx,
    ry,
    fill,
    rotation = 0
) {
    return `<ellipse
        cx="${cx}"
        cy="${cy}"
        rx="${rx}"
        ry="${ry}"
        fill="${fill}"
        transform="rotate(${rotation} ${cx} ${cy})"
    />`;
}

function rect(
    x,
    y,
    width,
    height,
    fill,
    rx = 0
) {
    return `<rect
        x="${x}"
        y="${y}"
        width="${width}"
        height="${height}"
        rx="${rx}"
        fill="${fill}"
    />`;
}

function line(
    x1,
    y1,
    x2,
    y2,
    stroke,
    width = 1.5
) {
    return `<line
        x1="${x1}"
        y1="${y1}"
        x2="${x2}"
        y2="${y2}"
        stroke="${stroke}"
        stroke-width="${width}"
        stroke-linecap="round"
    />`;
}

function strokeAttributes(color, width = 1.5) {
    return `
        fill="none"
        stroke="${color}"
        stroke-width="${width}"
        stroke-linecap="round"
        stroke-linejoin="round"
    `;
}

function group(content, transform = "") {
    return `<g transform="${transform}">
        ${content}
    </g>`;
}

/* =========================================================
   07. REPEATING MOTIF ENGINE
   ========================================================= */

/**
 * Consistent four-motif arrangement.
 *
 * Seasonal motifs share the same tile dimensions,
 * staggered layout and comparable visual size.
 *
 * No random generation:
 * identical settings always render identically.
 */

const MOTIF_POSITIONS = deepFreeze([
    {
        x: 36,
        y: 39,
        rotation: -12,
        scale: 1
    },
    {
        x: 116,
        y: 39,
        rotation: 14,
        scale: 0.82
    },
    {
        x: 56,
        y: 119,
        rotation: 18,
        scale: 0.86
    },
    {
        x: 136,
        y: 119,
        rotation: -18,
        scale: 1
    }
]);

function repeatMotifs(
    renderMotif,
    settings,
    {
        tileWidth = 160,
        tileHeight = 160
    } = {}
) {
    const result = [];

    const motifScale = Math.min(
        settings.scale,
        1.35 / settings.density
    );

    for (
        let index = 0;
        index < MOTIF_POSITIONS.length;
        index += 1
    ) {
        const position = MOTIF_POSITIONS[index];

        const motif = renderMotif(
            settings.colors,
            index
        );

        // Draw neighboring copies so that motifs
        // crossing tile boundaries remain seamless.
        for (const dx of [
            -tileWidth,
            0,
            tileWidth
        ]) {
            for (const dy of [
                -tileHeight,
                0,
                tileHeight
            ]) {
                const x = position.x + dx;
                const y = position.y + dy;

                const scale = round(
                    position.scale * motifScale
                );

                if (
                    x < -64 ||
                    x > tileWidth + 64 ||
                    y < -64 ||
                    y > tileHeight + 64
                ) {
                    continue;
                }

                result.push(
                    group(
                        motif,
                        `translate(${x} ${y}) ` +
                        `rotate(${position.rotation}) ` +
                        `scale(${scale})`
                    )
                );
            }
        }
    }

    return result.join("");
}

/* =========================================================
   08. GEOMETRIC RENDERERS
   ========================================================= */

function renderStripes(settings) {
    const color = getColor(settings.colors);

    // Classic vertical stripes.
    // Rotation may be customized separately.
    return rect(0, 0, 60, 120, color);
}

function renderDots(settings) {
    const color = getColor(settings.colors);

    return circle(16, 16, 2.1, color);
}

function renderGrid(settings) {
    const color = getColor(settings.colors);

    return path(
        "M0 0H36V36H0Z",
        strokeAttributes(color, 1)
    );
}

function renderDiamonds(settings) {
    const color = getColor(settings.colors);

    const outline = strokeAttributes(
        color,
        1.4
    );

    return [
        path(
            "M32 0L64 32L32 64L0 32Z",
            outline
        ),

        path(
            "M32 16L48 32L32 48L16 32Z",
            outline
        )
    ].join("");
}

function renderArches(settings) {
    const color = getColor(settings.colors);

    return [
        path(
            "M8 72V37A32 32 0 0 1 72 37V72",
            strokeAttributes(color, 1.8)
        ),

        path(
            "M18 72V37A22 22 0 0 1 62 37V72",
            strokeAttributes(color, 1.4)
        ),

        path(
            "M28 72V37A12 12 0 0 1 52 37V72",
            strokeAttributes(color, 1.2)
        )
    ].join("");
}

function renderGingham(settings) {
    const a = getColor(settings.colors, 0);
    const b = getColor(settings.colors, 1);

    return [
        rect(0, 0, 32, 64, a),
        rect(0, 0, 64, 32, b),

        `<rect
            x="0"
            y="0"
            width="32"
            height="32"
            fill="${a}"
            opacity=".35"
        />`
    ].join("");
}

function renderWaves(settings) {
    const color = getColor(settings.colors);

    return [
        path(
            "M0 12Q24 -4 48 12T96 12",
            strokeAttributes(color, 1.6)
        ),

        path(
            "M0 36Q24 20 48 36T96 36",
            strokeAttributes(color, 1.6)
        )
    ].join("");
}

function renderChevron(settings) {
    const color = getColor(settings.colors);

    return [
        path(
            "M0 8L32 24L64 8",
            strokeAttributes(color, 1.6)
        ),

        path(
            "M0 32L32 48L64 32",
            strokeAttributes(color, 1.6)
        ),

        path(
            "M0 -16L32 0L64 -16",
            strokeAttributes(color, 1.6)
        )
    ].join("");
}

/* =========================================================
   09. BOTANICAL MOTIFS
   ========================================================= */

function flowerMotif(colors, index) {
    const petal = getColor(colors, 0);
    const stem = getColor(colors, 1);

    const petals = [];

    const count = index % 2 === 0
        ? 5
        : 6;

    for (let i = 0; i < count; i += 1) {
        petals.push(
            group(
                ellipse(0, -10, 5, 9, petal),
                `rotate(${360 / count * i})`
            )
        );
    }

    return [
        path(
            "M0 8Q-2 20 3 30",
            strokeAttributes(stem, 2)
        ),

        ellipse(
            -5, 19, 4.5, 10, stem, -46
        ),

        ellipse(
            7, 25, 4, 9, stem, 48
        ),

        ...petals,

        circle(0, 0, 3.8, stem)
    ].join("");
}

function branchMotif(colors, index) {
    const a = getColor(colors, index);
    const b = getColor(colors, index + 1);

    return [
        path(
            "M-10 25Q5 3 10 -27",
            strokeAttributes(a, 1.8)
        ),

        ellipse(
            0, 8, 4.8, 12, b, -48
        ),

        ellipse(
            11, 1, 4.5, 11, a, 45
        ),

        ellipse(
            5, -12, 4.5, 10, b, -42
        ),

        ellipse(
            15, -18, 4, 9, a, 40
        ),

        ellipse(
            9, -27, 3.8, 8, b, 8
        )
    ].join("");
}

/* =========================================================
   10. SEASONAL MOTIFS
   ========================================================= */

function citrusMotif(colors, index) {
    const fruit = getColor(colors, 0);
    const leaf = getColor(colors, 1);

    const segments = [];

    for (let i = 0; i < 8; i += 1) {
        segments.push(
            group(
                path(
                    "M0 -3L-5.7 -14.5 " +
                    "Q0 -18 5.7 -14.5Z",
                    `fill="${fruit}"`
                ),
                `rotate(${45 * i})`
            )
        );
    }

    return [
        `<circle
            r="21"
            ${strokeAttributes(fruit, 2.2)}
        />`,

        `<circle
            r="18.2"
            ${strokeAttributes(fruit, 1)}
        />`,

        ...segments,

        circle(0, 0, 2.5, fruit),

        index % 2 === 0
            ? ellipse(
                19, -18, 4.6, 11, leaf, 42
            )
            : "",

        index % 2 === 0
            ? path(
                "M14 -16L24 -25",
                strokeAttributes(leaf, 1)
            )
            : ""
    ].join("");
}

function leafMotif(colors, index) {
    const main = getColor(colors, index);
    const vein = getColor(colors, index + 1);

    // Maple leaf silhouette.
    // Distinct lobes, pointed edges and visible veins.

    return [
        path(
            "M0 -29 " +
            "L5 -17 L10 -20 L12 -8 " +
            "L22 -15 L21 -5 L29 -1 " +
            "L20 5 L24 11 L9 14 " +
            "L5 19 L0 15 L-5 19 " +
            "L-9 14 L-24 11 L-20 5 " +
            "L-29 -1 L-21 -5 L-22 -15 " +
            "L-12 -8 L-10 -20 L-5 -17Z",
            `fill="${main}"`
        ),

        path(
            "M0 27V-19 " +
            "M0 7L17 -3 " +
            "M0 7L-17 -3 " +
            "M0 -3L10 -12 " +
            "M0 -3L-10 -12 " +
            "M0 12L13 10 " +
            "M0 12L-13 10",
            strokeAttributes(vein, 1.15)
        )
    ].join("");
}

function snowflakeMotif(colors, index) {
    const color = getColor(colors, index);

    const branches = [];

    // Six identical main arms, spaced at 60 degrees.
    for (let i = 0; i < 6; i += 1) {
        branches.push(
            group(
                [
                    path(
                        "M0 0V-27",
                        strokeAttributes(color, 1.8)
                    ),

                    path(
                        "M-7 -21L0 -15L7 -21",
                        strokeAttributes(color, 1.5)
                    ),

                    path(
                        "M-5 -12L0 -7L5 -12",
                        strokeAttributes(color, 1.4)
                    )
                ].join(""),

                `rotate(${i * 60})`
            )
        );
    }

    return [
        ...branches,

        path(
            "M0 -5L4.33 -2.5L4.33 2.5" +
            "L0 5L-4.33 2.5L-4.33 -2.5Z",
            strokeAttributes(color, 1.2)
        )
    ].join("");
}

/* =========================================================
   11. CELEBRATION MOTIFS
   ========================================================= */

function heartMotif(colors, index) {
    const color = getColor(colors, index);

    return path(
        "M0 22 " +
        "C-8 14 -26 2 -26 -10 " +
        "C-26 -25 -8 -29 0 -15 " +
        "C8 -29 26 -25 26 -10 " +
        "C26 2 8 14 0 22Z",
        `fill="${color}"`
    );
}

function confettiMotif(colors, index) {
    const a = getColor(colors, index);
    const b = getColor(colors, index + 1);
    const c = getColor(colors, index + 2);

    return [
        group(
            rect(-3, -10, 6, 20, a, 1.5),
            "translate(-15 -13) rotate(35)"
        ),

        group(
            rect(-3, -8, 6, 16, b, 1.5),
            "translate(15 10) rotate(-35)"
        ),

        circle(17, -18, 4, c),

        circle(-16, 20, 3.5, b),

        path(
            "M-5 0L0 -8L5 0L0 8Z",
            `fill="${c}"`
        ),

        path(
            "M-4 19Q7 10 0 25",
            strokeAttributes(a, 2)
        )
    ].join("");
}

function starMotif(colors, index) {
    const a = getColor(colors, index);
    const b = getColor(colors, index + 1);

    return [
        path(
            "M0 -25L5 -6L22 0L5 6L0 25" +
            "L-5 6L-22 0L-5 -6Z",
            `fill="${a}"`
        ),

        path(
            "M20 -24V-10M13 -17H27",
            strokeAttributes(b, 1.8)
        ),

        circle(-22, 20, 2.8, b)
    ].join("");
}

function pumpkinMotif(colors, index) {
    const body = getColor(colors, 0);
    const detail = getColor(colors, 1);
    const stem = getColor(colors, 2);

    return [
        ellipse(-11, 4, 15, 18, body),

        ellipse(11, 4, 15, 18, body),

        ellipse(0, 3, 13, 20, body),

        path(
            "M-10 -13Q-19 4 -10 20 " +
            "M10 -13Q19 4 10 20 " +
            "M0 -17V22",
            strokeAttributes(detail, 1.6)
        ),

        path(
            "M-3 -17Q-6 -25 2 -28L6 -25 " +
            "Q0 -22 3 -17Z",
            `fill="${stem}"`
        ),

        index % 2 === 0
            ? path(
                "M4 -22Q19 -32 21 -20",
                strokeAttributes(stem, 1.5)
            )
            : ""
    ].join("");
}

function ornamentMotif(colors, index) {
    const a = getColor(colors, index);
    const b = getColor(colors, index + 1);
    const c = getColor(colors, index + 2);

    return [
        line(0, -34, 0, -24, c, 1.4),

        rect(-5, -25, 10, 7, c, 1),

        circle(0, 2, 21, a),

        path(
            "M-17 -7Q0 0 17 -7 " +
            "M-20 4Q0 11 20 4 " +
            "M-14 17Q0 22 14 17",
            strokeAttributes(b, 2.2)
        ),

        circle(-8, -9, 2.2, c),

        circle(9, 14, 2.2, c),

        path(
            "M25 -20V-8M19 -14H31",
            strokeAttributes(c, 1.2)
        )
    ].join("");
}

function hollyMotif(colors, index) {
    const berry = getColor(colors, index % 2);
    const leaf = getColor(colors, 2);
    const vein = getColor(colors, 3);

    const leafShape = [
        path(
            "M0 0 " +
            "L-8 -8 L-5 -12 " +
            "L-10 -18 L-4 -21 " +
            "L0 -31 L4 -21 " +
            "L10 -18 L5 -12 " +
            "L8 -8Z",
            `fill="${leaf}"`
        ),

        path(
            "M0 -2V-26 " +
            "M0 -10L-5 -16 " +
            "M0 -10L5 -16",
            strokeAttributes(vein, 1)
        )
    ].join("");

    return [
        group(
            leafShape,
            "rotate(-42)"
        ),

        group(
            leafShape,
            "rotate(48)"
        ),

        group(
            leafShape,
            "rotate(155)"
        ),

        circle(-5, 2, 5.2, berry),
        circle(5, 3, 5.2, berry),
        circle(0, 10, 5.2, berry)
    ].join("");
}

function bowMotif(colors, index) {
    const a = getColor(colors, index);
    const b = getColor(colors, index + 1);

    return [
        path(
            "M-3 -1Q-34 -26 -29 -6 " +
            "Q-30 14 -3 5Z",
            `fill="${a}"`
        ),

        path(
            "M3 -1Q34 -26 29 -6 " +
            "Q30 14 3 5Z",
            `fill="${a}"`
        ),

        path(
            "M-4 5L-19 28L-8 23L-3 30L4 8",
            `fill="${b}"`
        ),

        path(
            "M4 5L19 28L8 23L3 30L-4 8",
            `fill="${b}"`
        ),

        rect(-5, -5, 10, 12, b, 3)
    ].join("");
}

/* =========================================================
   12. HOGWARTS MOTIFS
   ========================================================= */

function serpentMotif(colors, index) {
    const body = getColor(colors, 0);
    const detail = getColor(colors, 1);

    return [
        path(
            "M-13 -21 " +
            "C12 -29 30 -14 10 -3 " +
            "S-28 10 -14 22 " +
            "Q-2 32 17 21",
            strokeAttributes(body, 3.8)
        ),

        path(
            "M-12 -25L-24 -23L-20 -17L-11 -19Z",
            `fill="${body}"`
        ),

        circle(-20, -22, 1.1, detail),

        path(
            "M-23 -20L-29 -19 " +
            "M-29 -19L-33 -22 " +
            "M-29 -19L-33 -16",
            strokeAttributes(detail, 1.1)
        ),

        path(
            "M17 21L22 17",
            strokeAttributes(body, 1.7)
        ),

        index % 2 === 0
            ? group(
                branchMotif(colors, index),
                "translate(25 17) scale(.35)"
            )
            : ""
    ].join("");
}

function flameMotif(colors, index) {
    const outer = getColor(colors, 0);
    const inner = getColor(colors, 1);

    return [
        path(
            "M0 28 " +
            "C-27 23 -29 2 -13 -15 " +
            "C-15 -3 -5 1 0 -9 " +
            "Q9 -25 1 -33 " +
            "C26 -19 31 4 20 17 " +
            "Q13 28 0 28Z",
            strokeAttributes(outer, 1.9)
        ),

        path(
            "M0 24 " +
            "Q-18 14 -4 2 " +
            "Q0 10 6 -8 " +
            "Q24 14 0 24Z",
            `fill="${inner}"`
        ),

        index % 2 === 0
            ? circle(20, -23, 2.3, outer)
            : ""
    ].join("");
}

function featherMotif(colors, index) {
    const outline = getColor(colors, 0);
    const detail = getColor(colors, 1);

    return [
        path(
            "M-13 23 " +
            "Q-30 1 -7 -18 " +
            "Q4 -27 19 -29 " +
            "Q29 -3 10 13 " +
            "Q0 23 -13 23Z",
            strokeAttributes(outline, 1.8)
        ),

        path(
            "M-21 32L18 -27",
            strokeAttributes(outline, 1.8)
        ),

        path(
            "M-8 13L-20 3 " +
            "M-2 5L-17 -7 " +
            "M5 -6L-8 -18 " +
            "M10 -15L3 -24 " +
            "M-8 13L10 9 " +
            "M-2 5L18 0 " +
            "M5 -6L22 -10",
            strokeAttributes(detail, 1.25)
        )
    ].join("");
}

function renderHoneycomb(settings) {
    const color = getColor(settings.colors);

    /**
     * Regular pointy-top hexagons.
     *
     * Circumradius: 24
     * Width: sqrt(3) * radius
     * Repeating tile height: 3 * radius
     *
     * Connected paths prevent doubled interior
     * edges and malformed honeycomb cells.
     */

    const r = 24;
    const w = Math.sqrt(3) * r;
    const half = w / 2;

    const d = [
        `M0 0V${r / 2}`,

        `M${w} 0V${r / 2}`,

        `M0 ${r / 2}` +
        `L${half} ${r}` +
        `L${w} ${r / 2}`,

        `M${half} ${r}V${2 * r}`,

        `M0 ${2.5 * r}` +
        `L${half} ${2 * r}` +
        `L${w} ${2.5 * r}`,

        `M0 ${2.5 * r}V${3 * r}`,

        `M${w} ${2.5 * r}V${3 * r}`
    ].join(" ");

    return path(
        d,
        strokeAttributes(color, 1.35)
    );
}

function castleMotif(colors, index) {
    const main = getColor(colors, 0);
    const detail = getColor(colors, 1);

    return [
        path(
            "M-27 25V-3 " +
            "H-20V-18L-13 -28L-6 -18V-3 " +
            "H3V-23L10 -34L17 -23V-3 " +
            "H25V25Z",
            strokeAttributes(main, 1.8)
        ),

        path(
            "M-27 6H25 " +
            "M-6 25V13Q0 3 6 13V25",
            strokeAttributes(main, 1.5)
        ),

        rect(-17, -13, 6, 10, detail, 1),
        rect(7, -17, 6, 10, detail, 1),
        rect(-21, 12, 6, 8, detail, 1),
        rect(16, 12, 6, 8, detail, 1),

        path(
            "M-34 -21V-11M-39 -16H-29",
            strokeAttributes(detail, 1.3)
        ),

        path(
            "M30 -29V-19M25 -24H35",
            strokeAttributes(detail, 1.3)
        )
    ].join("");
}

/* =========================================================
   13. CELESTIAL MOTIFS
   ========================================================= */

function constellationMotif(colors, index) {
    const a = getColor(colors, index);
    const b = getColor(colors, index + 1);

    const points = [
        [-25, 16],
        [-17, -19],
        [1, -7],
        [19, -24],
        [25, 18],
        [2, 27]
    ];

    const d = points.map(
        ([x, y], i) =>
            `${i === 0 ? "M" : "L"}${x} ${y}`
    ).join(" ");

    return [
        path(
            d,
            strokeAttributes(a, 1.3)
        ),

        ...points.map(
            ([x, y], i) =>
                circle(
                    x,
                    y,
                    i % 2 === 0 ? 3 : 2,
                    b
                )
        )
    ].join("");
}

function moonMotif(colors, index) {
    const a = getColor(colors, index);
    const b = getColor(colors, index + 1);

    return [
        path(
            "M10 -27 " +
            "A28 28 0 1 0 10 27 " +
            "A24 24 0 0 1 10 -27Z",
            `fill="${a}"`
        ),

        path(
            "M20 -12L23 -5L30 -2 " +
            "L23 1L20 8L17 1 " +
            "L10 -2L17 -5Z",
            `fill="${b}"`
        ),

        circle(27, 19, 2.2, b)
    ].join("");
}

/* =========================================================
   14. RENDERER REGISTRY
   ========================================================= */

const RENDERERS = Object.freeze({
    stripes: renderStripes,
    dots: renderDots,
    grid: renderGrid,
    diamonds: renderDiamonds,
    arches: renderArches,
    gingham: renderGingham,
    waves: renderWaves,
    chevron: renderChevron,

    flowers: settings =>
        repeatMotifs(flowerMotif, settings),

    branches: settings =>
        repeatMotifs(branchMotif, settings),

    citrus: settings =>
        repeatMotifs(citrusMotif, settings),

    leaves: settings =>
        repeatMotifs(leafMotif, settings),

    snowflakes: settings =>
        repeatMotifs(snowflakeMotif, settings),

    hearts: settings =>
        repeatMotifs(heartMotif, settings),

    confetti: settings =>
        repeatMotifs(confettiMotif, settings),

    stars: settings =>
        repeatMotifs(starMotif, settings),

    pumpkins: settings =>
        repeatMotifs(pumpkinMotif, settings),

    ornaments: settings =>
        repeatMotifs(ornamentMotif, settings),

    holly: settings =>
        repeatMotifs(hollyMotif, settings),

    bows: settings =>
        repeatMotifs(bowMotif, settings),

    serpents: settings =>
        repeatMotifs(serpentMotif, settings),

    flames: settings =>
        repeatMotifs(flameMotif, settings),

    feathers: settings =>
        repeatMotifs(featherMotif, settings),

    honeycomb: renderHoneycomb,

    castles: settings =>
        repeatMotifs(castleMotif, settings),

    constellations: settings =>
        repeatMotifs(constellationMotif, settings),

    moons: settings =>
        repeatMotifs(moonMotif, settings),

    plain: () => ""
});

/* =========================================================
   15. SVG GENERATION
   ========================================================= */

function normalizeDimensions(options = {}) {
    const source =
        options && typeof options === "object"
            ? options
            : {};

    const hasFixedSize =
        source.width !== undefined &&
        source.height !== undefined;
 
    if (!hasFixedSize) {
        return {
            width: 1600,
            height: 900,
            viewBox: 'viewBox="0 0 1600 900"',
            fixed: true
        };
    }

    const width = Math.round(
        clamp(source.width, 32, 8192, 320)
    );

    const height = Math.round(
        clamp(source.height, 32, 8192, 180)
    );

    return {
        width,
        height,
        viewBox: `viewBox="0 0 ${width} ${height}"`,
        fixed: true
    };
}

export function renderPatternSVG(
    input,
    options = {}
) {
    const settings =
        normalizePatternSettings(input);

    const dimensions =
        normalizeDimensions(options);

    const backgroundColor =
        isPatternColor(options?.backgroundColor)
            ? options.backgroundColor.toUpperCase()
            : null;

    const cacheKey = JSON.stringify({
        type: "svg",
        settings,
        dimensions,
        backgroundColor
    });

    const cached = getCache(cacheKey);

    if (cached !== null) {
        return cached;
    }

    const background = backgroundColor
        ? `<rect
            width="100%"
            height="100%"
            fill="${backgroundColor}"
        />`
        : "";

    if (
        settings.id === "plain" ||
        settings.opacity === 0
    ) {
        return setCache(
            cacheKey,

            `<svg
                xmlns="http://www.w3.org/2000/svg"
                width="${dimensions.width}"
                height="${dimensions.height}"
                ${dimensions.viewBox}
            >${background}</svg>`
        );
    }

    const definition = getPattern(settings.id);
    const renderer = RENDERERS[settings.id];

    if (typeof renderer !== "function") {
        throw new Error(
            `Missing renderer: ${settings.id}`
        );
    }

    const tileWidth = definition.tile.width;
    const tileHeight = definition.tile.height;

    const isMotifPattern =
        tileWidth === 160 &&
        tileHeight === 160;

    /*
     * Geometric patterns:
     * scale changes the full repeat dimensions.
     *
     * Motif patterns:
     * scale changes motif size;
     * density changes spacing.
     */

    const tileScale = isMotifPattern
        ? 1 / settings.density
        : settings.scale / settings.density;

    const actualWidth = round(
        tileWidth * tileScale
    );

    const actualHeight = round(
        tileHeight * tileScale
    );

    const content = renderer(settings);

    const svg = `
        <svg
            xmlns="http://www.w3.org/2000/svg"
            width="${dimensions.width}"
            height="${dimensions.height}"
            ${dimensions.viewBox}
        >
            <defs>
                <pattern
                    id="dual-pattern"
                    x="0"
                    y="0"
                    width="${actualWidth}"
                    height="${actualHeight}"
                    patternUnits="userSpaceOnUse"
                    viewBox="0 0 ${tileWidth} ${tileHeight}"
                    preserveAspectRatio="none"
                    patternTransform="rotate(${settings.rotation})"
                >
                    ${content}
                </pattern>
            </defs>

            ${background}

            <rect
                width="100%"
                height="100%"
                fill="url(#dual-pattern)"
                opacity="${settings.opacity}"
            />
        </svg>
    `.trim();

    return setCache(
        cacheKey,
        svg
    );
}

/* =========================================================
   16. DATA URL GENERATION
   ========================================================= */

/**
 * Produces a self-contained SVG data URL.
 *
 * User input is restricted to normalized numbers
 * and validated hexadecimal colors.
 *
 * No custom SVG markup, scripts, URLs or event
 * handlers may be supplied through pattern settings.
 */

export function svgToPatternDataURL(svg) {
    if (typeof svg !== "string") {
        throw new TypeError(
            "Pattern SVG must be a string."
        );
    }

    const encoded = encodeURIComponent(
        svg
            .replace(/>\s+</g, "><")
            .trim()
    ).replace(/'/g, "%27")
     .replace(/"/g, "%22");

    return `data:image/svg+xml,${encoded}`;
}

export function renderPatternDataURL(
    input,
    options = {}
) {
    return svgToPatternDataURL(
        renderPatternSVG(
            input,
            options
        )
    );
}

/* =========================================================
   17. BACKGROUND STYLE
   ========================================================= */

/**
 * Apply this style to a dedicated decorative layer.
 *
 * Do not apply CSS opacity to the desktop root,
 * session screen root, widgets or text containers.
 *
 * The SVG already contains the intended opacity.
 */


export function createPatternBackgroundStyle(
    input,
    options = {}
) {
    const settings =
        normalizePatternSettings(input);

    if (
        settings.id === "plain" ||
        settings.opacity === 0
    ) {
        return {
            backgroundImage: "none",
            backgroundRepeat: "no-repeat",
            backgroundPosition: "center",
            backgroundSize: "auto"
        };
    }

    const definition = getPattern(settings.id);

    const tileWidth = definition.tile.width;
    const tileHeight = definition.tile.height;

    const isMotifPattern =
        tileWidth === 160 &&
        tileHeight === 160;

    const tileScale = isMotifPattern
        ? 1 / settings.density
        : settings.scale / settings.density;

    const width = round(tileWidth * tileScale);
    const height = round(tileHeight * tileScale);

    // Rotated patterns retain the full SVG canvas
    // to avoid discontinuities between tiles.

    if (settings.rotation !== 0) {
        const dataURL = renderPatternDataURL(
            settings,
            options
        );

        return {
            backgroundImage: `url("${dataURL}")`,
            backgroundRepeat: "no-repeat",
            backgroundPosition: "center",
            backgroundSize: "cover"
        };
    }

    const content = RENDERERS[settings.id](settings);

    const svg = `
        <svg
            xmlns="http://www.w3.org/2000/svg"
            width="${width}"
            height="${height}"
            viewBox="0 0 ${tileWidth} ${tileHeight}"
        >
            <g opacity="${settings.opacity}">
                ${content}
            </g>
        </svg>
    `.trim();

    const dataURL = svgToPatternDataURL(svg);

    return {
        backgroundImage: `url("${dataURL}")`,
        backgroundRepeat: "repeat",
        backgroundPosition: "0 0",
        backgroundSize: `${width}px ${height}px`
    };
}

/* =========================================================
   18. PATTERN PREVIEWS
   ========================================================= */

export function createPatternPreview(
    input,
    {
        width = 320,
        height = 200,
        backgroundColor = "#E4D5C6"
    } = {}
) {
    const settings =
        normalizePatternSettings(input);

    return {
        id: settings.id,

        settings,

        width: Math.round(
            clamp(width, 32, 8192, 320)
        ),

        height: Math.round(
            clamp(height, 32, 8192, 200)
        ),

        dataURL: renderPatternDataURL(
            settings,
            {
                width,
                height,
                backgroundColor
            }
        )
    };
}

export function createPatternLibraryPreviews({
    width = 200,
    height = 140,
    backgroundColor = "#E4D5C6",
    colors = null,
    opacity = null,
    groupId = null
} = {}) {
    const patterns = groupId
        ? getPatternsByGroup(groupId)
        : getPatterns();

    return patterns.map(definition => {
        const settings =
            getDefaultPatternSettings(
                definition.id
            );

        if (Array.isArray(colors)) {
            settings.colors = colors;
        }

        if (opacity !== null) {
            settings.opacity = opacity;
        }

        return {
            id: definition.id,
            name: definition.name,
            label: definition.label,
            groupId: definition.groupId,

            ...createPatternPreview(
                settings,
                {
                    width,
                    height,
                    backgroundColor
                }
            )
        };
    });
}

/* =========================================================
   19. CACHE MANAGEMENT
   ========================================================= */

export function clearPatternCache() {
    const previousSize = renderCache.size;

    renderCache.clear();

    return {
        cleared: previousSize,
        remaining: renderCache.size
    };
}

export function getPatternCacheInfo() {
    return {
        size: renderCache.size,
        maxEntries: MAX_CACHE_ENTRIES,
        strategy: "lru",
        persistent: false
    };
}

/* =========================================================
   20. VALIDATION
   ========================================================= */

export function validatePatternLibrary() {
    const errors = [];

    const ids = new Set();

    const groupIds = new Set(
        PATTERN_GROUPS.map(group => group.id)
    );

    for (const definition of PATTERN_PRESETS) {
        const id = definition.id;

        if (
            typeof id !== "string" ||
            !id.trim()
        ) {
            errors.push(
                "Pattern has an invalid ID."
            );
        }

        if (ids.has(id)) {
            errors.push(
                `Duplicate pattern: ${id}`
            );
        }

        ids.add(id);

        if (!groupIds.has(definition.groupId)) {
            errors.push(
                `Unknown pattern group: ${id}`
            );
        }

        if (!definition.name?.trim()) {
            errors.push(
                `Missing pattern name: ${id}`
            );
        }

        if (!definition.label?.trim()) {
            errors.push(
                `Missing pattern label: ${id}`
            );
        }

        if (
            typeof RENDERERS[id] !== "function"
        ) {
            errors.push(
                `Missing pattern renderer: ${id}`
            );
        }

        if (
            !Number.isFinite(
                definition.tile.width
            ) ||
            definition.tile.width <= 0 ||
            !Number.isFinite(
                definition.tile.height
            ) ||
            definition.tile.height <= 0
        ) {
            errors.push(
                `Invalid tile dimensions: ${id}`
            );
        }

        if (
            !definition.defaults.colors.length ||
            !definition.defaults.colors.every(
                isPatternColor
            )
        ) {
            errors.push(
                `Invalid default colors: ${id}`
            );
        }

        if (
            definition.defaults.opacity < 0 ||
            definition.defaults.opacity > 1
        ) {
            errors.push(
                `Invalid default opacity: ${id}`
            );
        }

        try {
            const normalized =
                normalizePatternSettings(
                    definition.defaults
                );

            const svg = renderPatternSVG(
                normalized,
                {
                    width: 240,
                    height: 160
                }
            );

            if (
                !svg.includes("<svg") ||
                !svg.includes("</svg>")
            ) {
                errors.push(
                    `Invalid SVG output: ${id}`
                );
            }

            if (
                normalized.id !== "plain" &&
                normalized.opacity > 0 &&
                !svg.includes("dual-pattern")
            ) {
                errors.push(
                    `Missing SVG pattern: ${id}`
                );
            }
        } catch (error) {
            errors.push(
                `Rendering error: ${id}: ` +
                error.message
            );
        }
    }

    const rendererIds =
        Object.keys(RENDERERS);

    for (const id of rendererIds) {
        if (!ids.has(id)) {
            errors.push(
                `Orphan pattern renderer: ${id}`
            );
        }
    }

    if (PATTERN_PRESETS.length !== 28) {
        errors.push(
            "Expected 28 initial pattern variants."
        );
    }

    if (!ids.has("plain")) {
        errors.push(
            "Plain pattern is missing."
        );
    }

    return {
        valid: errors.length === 0,

        schemaVersion: PATTERN_SCHEMA_VERSION,
        libraryVersion: PATTERN_LIBRARY_VERSION,

        totalPatterns: PATTERN_PRESETS.length,

        proceduralPatterns:
            PATTERN_PRESETS.filter(
                definition =>
                    definition.id !== "plain"
            ).length,

        totalGroups: PATTERN_GROUPS.length,
        totalRenderers: rendererIds.length,

        errors
    };
}

/* =========================================================
   21. DIAGNOSTICS
   ========================================================= */

export function getPatternLibraryInfo() {
    return {
        ...validatePatternLibrary(),

        groups: PATTERN_GROUPS.map(group => ({
            id: group.id,
            name: group.name,

            count:
                getPatternsByGroup(group.id)
                    .length
        })),

        cache: getPatternCacheInfo(),

        supportedSettings: {
            colors: true,
            opacity: true,
            scale: true,
            density: true,
            rotation: true
        },

        limits: {
            maxColors: 8,

            minOpacity: 0,
            maxOpacity: 1,

            minScale: 0.5,
            maxScale: 3,

            minDensity: 0.5,
            maxDensity: 2
        },

        externalDependencies: false,
        externalRequests: false,
        animationEnabled: false,
        storageRequired: false,

        visualDiagnosticsCompleted: false
    };
}

/* =========================================================
   22. PUBLIC API
   ========================================================= */

const appearancePatterns = Object.freeze({
    schemaVersion: PATTERN_SCHEMA_VERSION,
    libraryVersion: PATTERN_LIBRARY_VERSION,

    hasPattern,
    getPattern,
    getPatterns,

    getPatternGroups,
    getPatternsByGroup,

    getDefaultPatternSettings,
    normalizePatternSettings,
    isPatternColor,

    renderPatternSVG,
    renderPatternDataURL,

    createPatternBackgroundStyle,
    createPatternPreview,
    createPatternLibraryPreviews,

    clearPatternCache,
    getPatternCacheInfo,

    validatePatternLibrary,
    getPatternLibraryInfo
});

export default appearancePatterns;
