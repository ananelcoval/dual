/**
 * DUAL. — Appearance Icons
 *
 * Foundation 01.8
 * Version: 1.0.0
 *
 * Independent SVG icon registry.
 *
 * Used by:
 * - System polaroid
 * - Appearance gallery
 * - Appearance editor
 * - Future decorative components
 *
 * No external dependencies.
 * No storage access.
 * No remote requests.
 */

export const APPEARANCE_ICON_VERSION = "1.0.0";

export const DEFAULT_APPEARANCE_ICON_ID = "none";

const SVG_NAMESPACE =
    "http://www.w3.org/2000/svg";


// =========================================================
// 01. UTILITIES
// =========================================================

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

function clone(value) {

    return structuredClone(value);

}

function path(d, attributes = {}) {

    return {
        tag: "path",
        attributes: {
            d,
            ...attributes
        }
    };

}

function circle(cx, cy, r, attributes = {}) {

    return {
        tag: "circle",
        attributes: {
            cx,
            cy,
            r,
            ...attributes
        }
    };

}

function ellipse(cx, cy, rx, ry, attributes = {}) {

    return {
        tag: "ellipse",
        attributes: {
            cx,
            cy,
            rx,
            ry,
            ...attributes
        }
    };

}

function line(x1, y1, x2, y2, attributes = {}) {

    return {
        tag: "line",
        attributes: {
            x1,
            y1,
            x2,
            y2,
            ...attributes
        }
    };

}

function rect(x, y, width, height, rx = 0) {

    return {
        tag: "rect",
        attributes: {
            x,
            y,
            width,
            height,
            rx
        }
    };

}

function defineIcon(

    id,

    name,

    groupId,

    shapes,

    keywords = []

) {

    return {

        id,

        name,

        groupId,

        viewBox: "0 0 24 24",

        shapes,

        keywords

    };

}


// =========================================================
// 02. ICON GROUPS
// =========================================================

export const APPEARANCE_ICON_GROUPS = deepFreeze([

    {
        id: "basic",
        name: "Основные",
        order: 10
    },

    {
        id: "nature",
        name: "Природа и сезоны",
        order: 20
    },

    {
        id: "holiday",
        name: "Праздники",
        order: 30
    },

    {
        id: "hogwarts",
        name: "Hogwarts",
        order: 40
    },

    {
        id: "editorial",
        name: "Editorial",
        order: 50
    },

    {
        id: "celestial",
        name: "Небо и космос",
        order: 60
    },

    {
        id: "travel",
        name: "Путешествия",
        order: 70
    },

    {
        id: "abstract",
        name: "Абстракция",
        order: 80
    }

]);


// =========================================================
// 03. BASIC COLLECTION
// =========================================================

const BASIC_ICONS = [

    defineIcon(

        "none",
        "Без иконки",
        "basic",

        [],

        ["none", "empty", "пусто"]

    ),

    defineIcon(

        "coffee",
        "Кофе",
        "basic",

        [

            path(
                "M3 8H17V13A6 6 0 0 1 11 19H9A6 6 0 0 1 3 13Z"
            ),

            path(
                "M17 9H19A3 3 0 0 1 19 15H17"
            ),

            path("M6 2V5"),

            path("M10 2V5"),

            path("M14 2V5"),

            path("M2 22H21")

        ],

        ["coffee", "cup", "кофе", "чашка"]

    ),

    defineIcon(

        "tea",
        "Чай",
        "basic",

        [

            path(
                "M4 10H17L16 15A6 6 0 0 1 5 15Z"
            ),

            path(
                "M17 10H19A3 3 0 0 1 19 16H16"
            ),

            path("M2 21H21"),

            path(
                "M9 7Q5 3 10 2Q14 6 9 7Z"
            ),

            path("M10 7V12"),

            rect(8, 12, 4, 4, 0.5)

        ],

        ["tea", "cup", "чай"]

    ),

    defineIcon(

        "sparkles",
        "Искры",
        "basic",

        [

            path(
                "M10 2L12 8L18 10L12 12L10 18L8 12L2 10L8 8Z"
            ),

            path(
                "M19 14L20 17L23 18L20 19L19 22L18 19L15 18L18 17Z"
            ),

            path(
                "M20 2V6M18 4H22"
            )

        ],

        ["sparkle", "shine", "искры"]

    ),

    defineIcon(

        "botanical",
        "Ботаническая веточка",
        "basic",

        [

            path(
                "M5 22Q11 15 18 2"
            ),

            path(
                "M9 17Q1 18 2 11Q8 8 9 17Z"
            ),

            path(
                "M12 12Q21 15 22 8Q16 4 12 12Z"
            ),

            path(
                "M15 7Q8 7 9 1Q15 0 15 7Z"
            )

        ],

        ["sage", "leaf", "веточка", "растение"]

    ),

    defineIcon(

        "rose",
        "Роза",
        "basic",

        [

            path(
                "M12 12V22"
            ),

            path(
                "M12 18Q4 19 4 13Q10 12 12 18"
            ),

            path(
                "M12 16Q20 17 20 11Q14 10 12 16"
            ),

            path(
                "M12 12C2 9 3 1 12 4C21 1 22 9 12 12Z"
            ),

            path(
                "M7 4Q6 9 12 12Q18 9 17 4"
            ),

            path(
                "M8 3Q12 0 16 3L12 7Z"
            )

        ],

        ["rose", "flower", "роза"]

    ),

    defineIcon(

        "stones",
        "Камни",
        "basic",

        [

            path(
                "M2 21L4 15L10 12L16 15L18 21Z"
            ),

            path(
                "M8 12L10 5L15 2L21 7L19 12L15 15"
            ),

            path("M10 12L12 16L18 21"),

            path("M15 2L15 8L21 7")

        ],

        ["stone", "rock", "камень"]

    ),

    defineIcon(

        "diamond",
        "Бриллиант",
        "basic",

        [

            path(
                "M2 8L7 3H17L22 8L12 22Z"
            ),

            path("M2 8H22"),

            path("M7 3L9 8L12 22"),

            path("M17 3L15 8L12 22")

        ],

        ["diamond", "gem", "бриллиант"]

    )

];


// =========================================================
// 04. NATURE AND SEASONS
// =========================================================

const NATURE_ICONS = [

    defineIcon(

        "flower",
        "Цветок",
        "nature",

        [

            ellipse(12, 6.5, 3, 4),

            ellipse(
                12, 6.5, 3, 4,
                { transform: "rotate(72 12 12)" }
            ),

            ellipse(
                12, 6.5, 3, 4,
                { transform: "rotate(144 12 12)" }
            ),

            ellipse(
                12, 6.5, 3, 4,
                { transform: "rotate(216 12 12)" }
            ),

            ellipse(
                12, 6.5, 3, 4,
                { transform: "rotate(288 12 12)" }
            ),

            circle(12, 12, 2.5)

        ],

        ["spring", "flower", "весна", "цветок"]

    ),

    defineIcon(

        "sun",
        "Солнце",
        "nature",

        [

            circle(12, 12, 5),

            path(
                "M12 1V4M12 20V23"
            ),

            path(
                "M1 12H4M20 12H23"
            ),

            path(
                "M4 4L6 6M18 18L20 20"
            ),

            path(
                "M4 20L6 18M18 6L20 4"
            )

        ],

        ["summer", "sun", "лето", "солнце"]

    ),

    defineIcon(

        "maple-leaf",
        "Кленовый лист",
        "nature",

        [

            path(
                "M12 2L15 8L19 5L18 10L23 12L17 16L18 20L12 18L6 20L7 16L1 12L6 10L5 5L9 8Z"
            ),

            path("M12 7V23"),

            path("M12 16L6 12"),

            path("M12 16L18 12")

        ],

        ["autumn", "maple", "fall", "осень", "клён"]

    ),

    defineIcon(

        "snowflake",
        "Снежинка",
        "nature",

        [

            path("M12 1V23"),

            path("M2.5 6.5L21.5 17.5"),

            path("M2.5 17.5L21.5 6.5"),

            path("M9 4L12 7L15 4"),

            path("M9 20L12 17L15 20"),

            path("M3 10L7 9L6 5"),

            path("M18 19L17 15L21 14"),

            path("M3 14L7 15L6 19"),

            path("M18 5L17 9L21 10")

        ],

        ["winter", "snow", "зима", "снег"]

    ),

    defineIcon(

        "leaf",
        "Лист",
        "nature",

        [

            path(
                "M3 19C-1 5 13 1 22 2C23 13 17 24 3 19Z"
            ),

            path("M2 22L17 7"),

            path("M7 17V9"),

            path("M7 17H15")

        ],

        ["leaf", "green", "лист"]

    ),

    defineIcon(

        "tulip",
        "Тюльпан",
        "nature",

        [

            path(
                "M5 3L12 7L19 3V9A7 7 0 0 1 5 9Z"
            ),

            path("M12 7V15"),

            path("M12 15V23"),

            path("M12 20Q2 20 3 14Q10 14 12 20"),

            path("M12 20Q22 20 21 14Q14 14 12 20")

        ],

        ["tulip", "spring", "тюльпан"]

    ),

    defineIcon(

        "lavender",
        "Лаванда",
        "nature",

        [

            path("M9 23L15 2"),

            ellipse(
                12, 7, 2, 3.5,
                { transform: "rotate(-30 12 7)" }
            ),

            ellipse(
                17, 9, 2, 3.5,
                { transform: "rotate(40 17 9)" }
            ),

            ellipse(
                10, 13, 2, 3.5,
                { transform: "rotate(-30 10 13)" }
            ),

            ellipse(
                15, 15, 2, 3.5,
                { transform: "rotate(40 15 15)" }
            ),

            path("M10 21L3 15")

        ],

        ["lavender", "flowers", "лаванда"]

    ),

    defineIcon(

        "citrus",
        "Цитрус",
        "nature",

        [

            circle(12, 13, 9),

            circle(12, 13, 6.5),

            path("M12 6.5V19.5"),

            path("M6.4 9.8L17.6 16.2"),

            path("M6.4 16.2L17.6 9.8"),

            path("M12 4Q15 -1 21 2Q17 6 12 4")

        ],

        ["lemon", "orange", "цитрус", "лимон"]

    ),

    defineIcon(

        "mushroom",
        "Гриб",
        "nature",

        [

            path(
                "M2 12A10 10 0 0 1 22 12Z"
            ),

            path(
                "M9 12L7 21H17L15 12"
            ),

            circle(8, 8, 1),

            circle(15, 6, 1),

            circle(18, 10, 0.7)

        ],

        ["mushroom", "autumn", "гриб"]

    ),

    defineIcon(

        "pinecone",
        "Шишка",
        "nature",

        [

            path(
                "M12 3C4 6 4 17 12 22C20 17 20 6 12 3Z"
            ),

            path("M12 3V1"),

            path("M8 7L12 10L16 7"),

            path("M6 11L12 15L18 11"),

            path("M7 16L12 19L17 16")

        ],

        ["pinecone", "forest", "шишка"]

    ),

    defineIcon(

        "cloud",
        "Облако",
        "nature",

        [

            path(
                "M6 19A5 5 0 0 1 5 9A7 7 0 0 1 18 8A5.5 5.5 0 0 1 18 19Z"
            )

        ],

        ["cloud", "sky", "облако"]

    ),

    defineIcon(

        "rain",
        "Дождь",
        "nature",

        [

            path(
                "M6 14A4 4 0 0 1 5 6A6 6 0 0 1 17 5A4.5 4.5 0 0 1 18 14Z"
            ),

            path("M7 17L5 21"),

            path("M12 17L10 21"),

            path("M17 17L15 21")

        ],

        ["rain", "weather", "дождь"]

    )

];


// =========================================================
// 05. HOLIDAY COLLECTION
// =========================================================

const HOLIDAY_ICONS = [

    defineIcon(

        "heart",
        "Сердце",
        "holiday",

        [

            path(
                "M12 21C9 18 2 13 2 7C2 1 9 1 12 6C15 1 22 1 22 7C22 13 15 18 12 21Z"
            )

        ],

        ["valentine", "love", "сердце"]

    ),

    defineIcon(

        "birthday-cake",
        "Торт со свечами",
        "holiday",

        [

            rect(3, 12, 18, 10, 1.5),

            path(
                "M3 16Q6 19 9 16Q12 19 15 16Q18 19 21 16"
            ),

            path("M7 12V7"),

            path("M12 12V7"),

            path("M17 12V7"),

            path("M7 5Q4 3 7 1Q10 3 7 5"),

            path("M12 5Q9 3 12 1Q15 3 12 5"),

            path("M17 5Q14 3 17 1Q20 3 17 5")

        ],

        ["birthday", "cake", "торт", "день рождения"]

    ),

    defineIcon(

        "pumpkin",
        "Тыква",
        "holiday",

        [

            ellipse(12, 14, 10, 8),

            ellipse(12, 14, 5.5, 8),

            path("M12 6V22"),

            path("M12 6Q9 1 15 1")

        ],

        ["halloween", "pumpkin", "тыква"]

    ),

    defineIcon(

        "fireworks",
        "Фейерверк",
        "holiday",

        [

            path(
                "M12 2V7M12 17V22M2 12H7M17 12H22"
            ),

            path(
                "M4 4L8 8M16 16L20 20M4 20L8 16M16 8L20 4"
            ),

            circle(12, 12, 1.5),

            circle(3, 8, 0.6),

            circle(21, 7, 0.6),

            circle(5, 23, 0.6),

            circle(20, 23, 0.6)

        ],

        ["new year", "fireworks", "салют"]

    ),

    defineIcon(

        "christmas-tree",
        "Рождественская ёлка",
        "holiday",

        [

            path(
                "M12 2L6 10H9L3 17H7L1 21H23L17 17H21L15 10H18Z"
            ),

            path("M12 21V23"),

            circle(12, 13, 0.8),

            circle(8, 18, 0.8),

            circle(16, 18, 0.8)

        ],

        ["christmas", "tree", "ёлка"]

    ),

    defineIcon(

        "gift",
        "Подарок",
        "holiday",

        [

            rect(3, 8, 18, 5, 1),

            path("M5 13V22H19V13"),

            path("M12 8V22"),

            path(
                "M12 8C0 8 5 -2 9 2L12 8Z"
            ),

            path(
                "M12 8C24 8 19 -2 15 2L12 8Z"
            )

        ],

        ["gift", "present", "подарок"]

    ),

    defineIcon(

        "ribbon",
        "Бант",
        "holiday",

        [

            rect(10, 9, 4, 4, 1),

            path(
                "M10 10L3 5Q1 4 1 8V14Q1 17 4 15L10 12"
            ),

            path(
                "M14 10L21 5Q23 4 23 8V14Q23 17 20 15L14 12"
            ),

            path("M10 13L5 22L10 20L12 14"),

            path("M14 13L19 22L14 20L12 14")

        ],

        ["bow", "ribbon", "бант"]

    ),

    defineIcon(

        "ghost",
        "Привидение",
        "holiday",

        [

            path(
                "M4 21V10A8 8 0 0 1 20 10V21L16 18L12 21L8 18Z"
            ),

            ellipse(9, 10, 0.8, 1.4),

            ellipse(15, 10, 0.8, 1.4),

            path("M10 14Q12 16 14 14")

        ],

        ["ghost", "halloween", "привидение"]

    ),

    defineIcon(

        "candy",
        "Конфета",
        "holiday",

        [

            rect(7, 7, 10, 10, 3),

            path("M7 9L1 5V19L7 15"),

            path("M17 9L23 5V19L17 15"),

            path("M10 7L15 17")

        ],

        ["candy", "sweet", "конфета"]

    ),

    defineIcon(

        "candle",
        "Свеча",
        "holiday",

        [

            rect(8, 10, 8, 12, 1),

            path("M12 10V7"),

            path(
                "M12 1C10 4 8 6 12 8C16 6 14 4 12 1Z"
            ),

            path("M8 13Q10 15 12 13")

        ],

        ["candle", "свеча"]

    ),

    defineIcon(

        "ornament",
        "Ёлочный шар",
        "holiday",

        [

            circle(12, 14, 8),

            rect(9, 3, 6, 3, 0.5),

            path("M12 3V1"),

            path("M5 10Q12 6 19 10"),

            path("M4 14Q12 18 20 14"),

            path("M6 19Q12 16 18 19")

        ],

        ["ornament", "christmas", "игрушка"]

    ),

    defineIcon(

        "holly",
        "Остролист",
        "holiday",

        [

            path(
                "M11 14L3 18L4 12L1 8L7 9L9 2L12 8"
            ),

            path(
                "M13 14L21 18L20 12L23 8L17 9L15 2L12 8"
            ),

            circle(10, 15, 2),

            circle(14, 15, 2),

            circle(12, 19, 2)

        ],

        ["holly", "christmas", "остролист"]

    ),

    defineIcon(

        "champagne",
        "Бокалы",
        "holiday",

        [

            path("M3 2H11L10 10A3 3 0 0 1 4 10Z"),

            path("M7 13V22M3 22H11"),

            path("M13 2H21L20 10A3 3 0 0 1 14 10Z"),

            path("M17 13V22M13 22H21"),

            path("M4 7H10M14 7H20")

        ],

        ["champagne", "celebration", "бокалы"]

    )

];


// =========================================================
// 06. HOGWARTS COLLECTION
// =========================================================

const HOGWARTS_ICONS = [

    defineIcon(

        "snake",
        "Змея",
        "hogwarts",

        [

            path(
                "M3 21C8 23 21 22 21 16C21 11 14 11 10 13C5 15 2 11 4 7C6 3 11 3 15 4"
            ),

            path(
                "M15 4L19 2L23 5L19 8L15 6Z"
            ),

            circle(
                19, 4.6, 0.65,
                { fill: "currentColor", stroke: "none" }
            ),

            path("M23 5L24 4"),

            path("M23 5L24 6")

        ],

        ["slytherin", "snake", "змея", "слизерин"]

    ),

    defineIcon(

        "lion",
        "Лев",
        "hogwarts",

        [

            path(
                "M12 2L8 4L4 3L3 8L1 12L4 17L7 20L12 23L17 20L20 17L23 12L21 8L20 3L16 4Z"
            ),

            path(
                "M7 7L4 10L6 16L12 20L18 16L20 10L17 7"
            ),

            path("M8 10L10 11"),

            path("M14 11L16 10"),

            path("M10 14L12 12L14 14L12 16Z"),

            path("M8 17L12 16L16 17")

        ],

        ["gryffindor", "lion", "лев", "гриффиндор"]

    ),

    defineIcon(

        "badger",
        "Барсук",
        "hogwarts",

        [

            path(
                "M3 8L2 4Q5 0 8 4L12 3L16 4Q19 0 22 4L21 8L20 14L12 23L4 14Z"
            ),

            path("M6 5L9 13L11 20"),

            path("M18 5L15 13L13 20"),

            path("M4 10L7 11L9 13"),

            path("M20 10L17 11L15 13"),

            circle(
                7.5, 12, 0.65,
                { fill: "currentColor", stroke: "none" }
            ),

            circle(
                16.5, 12, 0.65,
                { fill: "currentColor", stroke: "none" }
            ),

            path("M10 19H14L12 21Z")

        ],

        ["hufflepuff", "badger", "барсук", "пуффендуй"]

    ),

    defineIcon(

        "eagle",
        "Орёл",
        "hogwarts",

        [

            path(
                "M12 21L8 15L3 12L1 3L8 7L12 12L16 7L23 3L21 12L16 15Z"
            ),

            path("M3 7L8 11"),

            path("M3 10L8 13"),

            path("M21 7L16 11"),

            path("M21 10L16 13"),

            path(
                "M12 12L13 7L17 5L19 7L16 9L15 13"
            ),

            path("M10 20L8 23M14 20L16 23")

        ],

        ["ravenclaw", "eagle", "орёл", "когтевран"]

    ),

    defineIcon(

        "castle",
        "Замок",
        "hogwarts",

        [

            path("M2 22V9L5 3L8 9V22"),

            path("M8 22V13H16V22"),

            path("M16 22V6L19 1L22 6V22"),

            path("M2 22H22"),

            path("M10 22V18A2 2 0 0 1 14 18V22"),

            path("M5 12V16"),

            path("M19 9V13"),

            path("M10 9L12 5L14 9V13")

        ],

        ["hogwarts", "castle", "замок", "хогвартс"]

    ),

    defineIcon(

        "wand",
        "Волшебная палочка",
        "hogwarts",

        [

            path("M3 22L17 8L19 10L5 24Z"),

            path("M18 1V5M16 3H20"),

            path("M8 3V7M6 5H10"),

            path("M22 11V15M20 13H24")

        ],

        ["magic", "wand", "магия", "палочка"]

    ),

    defineIcon(

        "cauldron",
        "Котёл",
        "hogwarts",

        [

            ellipse(12, 7, 9, 2),

            path(
                "M4 8Q0 13 5 19Q12 23 19 19Q24 13 20 8"
            ),

            path("M6 20L4 23"),

            path("M18 20L20 23"),

            path("M8 3Q5 0 8 -1"),

            path("M14 3Q17 0 14 -1")

        ],

        ["cauldron", "potion", "котёл"]

    ),

    defineIcon(

        "potion",
        "Флакон зелья",
        "hogwarts",

        [

            rect(9, 1, 6, 3, 0.5),

            path(
                "M10 4V9L5 15A4 4 0 0 0 8 22H16A4 4 0 0 0 19 15L14 9V4"
            ),

            path("M5 15Q9 12 12 15Q15 18 19 15"),

            circle(10, 18, 0.7),

            circle(14, 19, 0.7)

        ],

        ["potion", "bottle", "зелье"]

    ),

    defineIcon(

        "owl",
        "Сова",
        "hogwarts",

        [

            path(
                "M5 7L4 2L10 5H14L20 2L19 7C25 19 17 23 12 23C7 23 -1 19 5 7Z"
            ),

            circle(8, 10, 3),

            circle(16, 10, 3),

            circle(
                8, 10, 0.8,
                { fill: "currentColor", stroke: "none" }
            ),

            circle(
                16, 10, 0.8,
                { fill: "currentColor", stroke: "none" }
            ),

            path("M10 14L12 17L14 14Z"),

            path("M7 19L9 21M15 21L17 19")

        ],

        ["owl", "bird", "сова"]

    ),

    defineIcon(

        "snitch",
        "Снитч",
        "hogwarts",

        [

            circle(12, 12, 4),

            path("M8 11L1 4L2 11L8 13"),

            path("M16 11L23 4L22 11L16 13"),

            path("M2 8L7 12"),

            path("M22 8L17 12"),

            path("M10 9L14 15")

        ],

        ["snitch", "quidditch", "снитч"]

    )

];


// =========================================================
// 07. EDITORIAL COLLECTION
// =========================================================

const EDITORIAL_ICONS = [

    defineIcon(

        "notebook",
        "Блокнот",
        "editorial",

        [

            rect(5, 2, 16, 20, 2),

            path("M8 2V22"),

            path("M2 6H7M2 10H7M2 14H7M2 18H7"),

            path("M11 8H17M11 12H17M11 16H15")

        ],

        ["notebook", "notes", "блокнот"]

    ),

    defineIcon(

        "open-book",
        "Открытая книга",
        "editorial",

        [

            path(
                "M12 5Q7 1 2 4V20Q7 17 12 21Q17 17 22 20V4Q17 1 12 5Z"
            ),

            path("M12 5V21"),

            path("M5 8L9 9M5 12L9 13"),

            path("M15 9L19 8M15 13L19 12")

        ],

        ["book", "reading", "книга"]

    ),

    defineIcon(

        "pen",
        "Перьевая ручка",
        "editorial",

        [

            path("M3 21L6 12L16 2L22 8L12 18Z"),

            path("M6 12L12 18"),

            path("M3 21L9 15"),

            circle(10, 14, 1)

        ],

        ["pen", "writing", "ручка", "перо"]

    ),

    defineIcon(

        "feather",
        "Перо",
        "editorial",

        [

            path(
                "M3 22L18 5"
            ),

            path(
                "M6 18C1 7 15 -2 22 2C23 12 16 20 6 18Z"
            ),

            path("M9 15L8 7"),

            path("M13 11L20 10"),

            path("M6 18L15 17")

        ],

        ["feather", "writing", "перо"]

    ),

    defineIcon(

        "envelope",
        "Письмо",
        "editorial",

        [

            rect(2, 5, 20, 14, 1.5),

            path("M2 6L12 14L22 6"),

            path("M2 19L9 12"),

            path("M22 19L15 12")

        ],

        ["letter", "mail", "письмо"]

    ),

    defineIcon(

        "camera",
        "Фотоаппарат",
        "editorial",

        [

            path(
                "M2 7H7L9 3H15L17 7H22V21H2Z"
            ),

            circle(12, 14, 5),

            circle(12, 14, 2.5),

            path("M4 10H6")

        ],

        ["camera", "photography", "фотоаппарат"]

    ),

    defineIcon(

        "polaroid",
        "Полароид",
        "editorial",

        [

            rect(3, 1, 18, 22, 1),

            rect(6, 4, 12, 12, 0.5),

            path("M6 15L10 10L14 14L16 11L18 15"),

            circle(14.5, 7.5, 1),

            path("M7 19H17")

        ],

        ["polaroid", "photo", "полароид"]

    ),

    defineIcon(

        "hourglass",
        "Песочные часы",
        "editorial",

        [

            path("M5 2H19M5 22H19"),

            path(
                "M7 2V6Q7 10 12 12Q17 14 17 18V22"
            ),

            path(
                "M17 2V6Q17 10 12 12Q7 14 7 18V22"
            ),

            path("M8 20L12 16L16 20Z")

        ],

        ["time", "hourglass", "часы"]

    ),

    defineIcon(

        "vinyl",
        "Виниловая пластинка",
        "editorial",

        [

            circle(12, 12, 10),

            circle(12, 12, 6),

            circle(12, 12, 2),

            path("M5 10A7 7 0 0 1 10 5"),

            path("M19 14A7 7 0 0 1 14 19")

        ],

        ["vinyl", "music", "винил"]

    )

];


// =========================================================
// 08. CELESTIAL COLLECTION
// =========================================================

const CELESTIAL_ICONS = [

    defineIcon(

        "moon",
        "Луна",
        "celestial",

        [

            path(
                "M21 15A10 10 0 1 1 10 2A10 10 0 0 0 21 15Z"
            )

        ],

        ["moon", "night", "луна"]

    ),

    defineIcon(

        "star",
        "Звезда",
        "celestial",

        [

            path(
                "M12 1L15.5 8.5L23 9.5L17.5 15L19 23L12 19L5 23L6.5 15L1 9.5L8.5 8.5Z"
            )

        ],

        ["star", "звезда"]

    ),

    defineIcon(

        "saturn",
        "Сатурн",
        "celestial",

        [

            circle(12, 12, 7),

            ellipse(
                12, 12, 12, 3.5,
                { transform: "rotate(-30 12 12)" }
            )

        ],

        ["saturn", "planet", "сатурн"]

    ),

    defineIcon(

        "constellation",
        "Созвездие",
        "celestial",

        [

            path("M3 19L7 7L14 12L21 3L21 19"),

            circle(3, 19, 1.5),

            circle(7, 7, 1.5),

            circle(14, 12, 1.5),

            circle(21, 3, 1.5),

            circle(21, 19, 1.5)

        ],

        ["constellation", "stars", "созвездие"]

    ),

    defineIcon(

        "comet",
        "Комета",
        "celestial",

        [

            circle(17, 7, 5),

            path("M13 10L2 22"),

            path("M10 7L1 16"),

            path("M17 14L9 23")

        ],

        ["comet", "комета"]

    )

];


// =========================================================
// 09. TRAVEL COLLECTION
// =========================================================

const TRAVEL_ICONS = [

    defineIcon(

        "mountains",
        "Горы",
        "travel",

        [

            path("M1 21L9 5L16 21Z"),

            path("M12 13L17 3L23 21H16"),

            path("M6 11L9 14L12 11"),

            path("M14 9L17 12L20 9")

        ],

        ["mountain", "travel", "горы"]

    ),

    defineIcon(

        "wave",
        "Морская волна",
        "travel",

        [

            path(
                "M1 16C7 16 7 4 16 4C22 4 23 11 19 13C17 7 12 10 13 14C15 20 20 20 23 18"
            ),

            path(
                "M1 21Q5 18 9 21Q13 24 17 21Q20 19 23 21"
            )

        ],

        ["ocean", "sea", "wave", "море", "волна"]

    ),

    defineIcon(

        "compass",
        "Компас",
        "travel",

        [

            circle(12, 12, 10),

            path("M16 6L14 14L6 18L10 10Z"),

            path("M10 10L14 14"),

            path("M12 1V4M12 20V23"),

            path("M1 12H4M20 12H23")

        ],

        ["compass", "travel", "компас"]

    ),

    defineIcon(

        "globe",
        "Глобус",
        "travel",

        [

            circle(12, 12, 10),

            ellipse(12, 12, 5, 10),

            path("M2 12H22"),

            path("M4 6Q12 10 20 6"),

            path("M4 18Q12 14 20 18")

        ],

        ["world", "globe", "глобус"]

    ),

    defineIcon(

        "airplane",
        "Самолёт",
        "travel",

        [

            path(
                "M21 2L13 10L3 7L1 9L9 14L5 19L2 18L1 20L4 23L6 22L5 20L10 16L15 24L17 22L14 12L22 4Z"
            )

        ],

        ["airplane", "flight", "самолёт"]

    )

];


// =========================================================
// 10. ABSTRACT COLLECTION
// =========================================================

const ABSTRACT_ICONS = [

    defineIcon(

        "four-point-star",
        "Четырёхлучевая звезда",
        "abstract",

        [

            path(
                "M12 1L14.5 9.5L23 12L14.5 14.5L12 23L9.5 14.5L1 12L9.5 9.5Z"
            )

        ],

        ["star", "abstract", "звезда"]

    ),

    defineIcon(

        "rosette",
        "Розетка",
        "abstract",

        [

            circle(12, 12, 9),

            ellipse(12, 12, 4, 9),

            ellipse(
                12, 12, 4, 9,
                { transform: "rotate(60 12 12)" }
            ),

            ellipse(
                12, 12, 4, 9,
                { transform: "rotate(120 12 12)" }
            )

        ],

        ["rosette", "ornament", "розетка"]

    ),

    defineIcon(

        "infinity",
        "Бесконечность",
        "abstract",

        [

            path(
                "M12 12C7 3 1 5 1 12C1 19 7 21 12 12C17 3 23 5 23 12C23 19 17 21 12 12Z"
            )

        ],

        ["infinity", "бесконечность"]

    ),

    defineIcon(

        "arch",
        "Арка",
        "abstract",

        [

            path(
                "M3 23V10A9 9 0 0 1 21 10V23"
            ),

            path(
                "M7 23V10A5 5 0 0 1 17 10V23"
            ),

            path("M11 23V10A1 1 0 0 1 13 10V23")

        ],

        ["arch", "architecture", "арка"]

    ),

    defineIcon(

        "hexagon",
        "Гексагон",
        "abstract",

        [

            path("M12 1L22 6.5V17.5L12 23L2 17.5V6.5Z"),

            path("M12 6L17 9V15L12 18L7 15V9Z")

        ],

        ["hexagon", "geometry", "гексагон"]

    ),

    defineIcon(

        "spiral",
        "Спираль",
        "abstract",

        [

            path(
                "M12 12A2 2 0 1 1 12 8A4 4 0 1 1 8 12A6 6 0 1 1 12 18A8 8 0 1 1 20 10A10 10 0 0 0 3 5"
            )

        ],

        ["spiral", "geometry", "спираль"]

    )

];


// =========================================================
// 11. PUBLIC REGISTRY
// =========================================================

export const APPEARANCE_ICONS = deepFreeze([

    ...BASIC_ICONS,

    ...NATURE_ICONS,

    ...HOLIDAY_ICONS,

    ...HOGWARTS_ICONS,

    ...EDITORIAL_ICONS,

    ...CELESTIAL_ICONS,

    ...TRAVEL_ICONS,

    ...ABSTRACT_ICONS

]);

const ICON_INDEX = new Map(

    APPEARANCE_ICONS.map(

        icon => [icon.id, icon]

    )

);

const GROUP_INDEX = new Map(

    APPEARANCE_ICON_GROUPS.map(

        group => [group.id, group]

    )

);


// =========================================================
// 12. REGISTRY ACCESS
// =========================================================

export function hasAppearanceIcon(id) {

    return ICON_INDEX.has(id);

}

export function getAppearanceIcon(id) {

    const icon = ICON_INDEX.get(id);

    return icon
        ? clone(icon)
        : null;

}

export function getAppearanceIcons({

    groupId = null,

    query = "",

    includeNone = true

} = {}) {

    const search =
        String(query)
            .trim()
            .toLocaleLowerCase("ru");

    return clone(

        APPEARANCE_ICONS.filter(icon => {

            if (
                !includeNone &&
                icon.id === "none"
            ) {
                return false;
            }

            if (
                groupId &&
                groupId !== "all" &&
                icon.groupId !== groupId
            ) {
                return false;
            }

            if (!search) {
                return true;
            }

            return [

                icon.id,

                icon.name,

                ...icon.keywords

            ]

                .join(" ")

                .toLocaleLowerCase("ru")

                .includes(search);

        })

    );

}

export function getAppearanceIconGroups() {

    return clone(

        APPEARANCE_ICON_GROUPS.map(group => ({

            ...group,

            count: APPEARANCE_ICONS.filter(

                icon => icon.groupId === group.id

            ).length

        }))

    );

}

export function getAppearanceIconGroup(id) {

    const group = GROUP_INDEX.get(id);

    return group
        ? clone(group)
        : null;

}

export function normalizeAppearanceIconId(

    id,

    fallback = DEFAULT_APPEARANCE_ICON_ID

) {

    if (
        typeof id === "string" &&
        ICON_INDEX.has(id)
    ) {

        return id;

    }

    return ICON_INDEX.has(fallback)

        ? fallback

        : DEFAULT_APPEARANCE_ICON_ID;

}


// =========================================================
// 13. SVG OPTIONS
// =========================================================

function normalizeColor(value) {

    if (
        value === "currentColor" ||
        value === "none"
    ) {

        return value;

    }

    if (
        typeof value === "string" &&
        /^#[0-9a-f]{6}$/i.test(value)
    ) {

        return value.toUpperCase();

    }

    return "currentColor";

}

function normalizeNumber(

    value,

    fallback,

    min,

    max

) {

    if (!Number.isFinite(value)) {

        return fallback;

    }

    return Math.max(

        min,

        Math.min(max, value)

    );

}

function normalizeOptions(options = {}) {

    return {

        size: normalizeNumber(

            options.size,

            24,

            8,

            512

        ),

        strokeWidth: normalizeNumber(

            options.strokeWidth,

            1.25,

            0.5,

            4

        ),

        color: normalizeColor(

            options.color || "currentColor"

        ),

        title:

            typeof options.title === "string"

                ? options.title.slice(0, 120)

                : "",

        decorative:

            options.decorative !== false

    };

}


// =========================================================
// 14. CREATE SVG ELEMENT
// =========================================================

export function createAppearanceIcon(

    id,

    options = {}

) {

    const normalizedId =

        normalizeAppearanceIconId(id);

    const definition =

        ICON_INDEX.get(normalizedId);

    if (normalizedId === "none") {

        return null;

    }

    const settings =

        normalizeOptions(options);

    const svg = document.createElementNS(

        SVG_NAMESPACE,

        "svg"

    );

    const attributes = {

        xmlns: SVG_NAMESPACE,

        viewBox: definition.viewBox,

        width: settings.size,

        height: settings.size,

        fill: "none",

        stroke: settings.color,

        "stroke-width": settings.strokeWidth,

        "stroke-linecap": "round",

        "stroke-linejoin": "round",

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

        "dual-appearance-symbol"

    );

    svg.dataset.appearanceIcon = normalizedId;

    if (settings.decorative) {

        svg.setAttribute(

            "aria-hidden",

            "true"

        );

    } else {

        svg.setAttribute("role", "img");

        svg.setAttribute(

            "aria-label",

            settings.title || definition.name

        );

    }

    if (settings.title) {

        const title = document.createElementNS(

            SVG_NAMESPACE,

            "title"

        );

        title.textContent = settings.title;

        svg.append(title);

    }

    for (const shape of definition.shapes) {

        const node = document.createElementNS(

            SVG_NAMESPACE,

            shape.tag

        );

        for (const [key, value] of

            Object.entries(shape.attributes)

        ) {

            node.setAttribute(

                key,

                String(value)

            );

        }

        svg.append(node);

    }

    return svg;

}


// =========================================================
// 15. SVG STRING RENDERING
// =========================================================

function escapeXML(value) {

    return String(value)

        .replace(/&/g, "&amp;")

        .replace(/</g, "&lt;")

        .replace(/>/g, "&gt;")

        .replace(/"/g, "&quot;")

        .replace(/'/g, "&apos;");

}

function serializeAttributes(attributes) {

    return Object.entries(attributes)

        .map(([key, value]) =>

            `${key}="${escapeXML(value)}"`

        )

        .join(" ");

}

export function renderAppearanceIconSVG(

    id,

    options = {}

) {

    const normalizedId =

        normalizeAppearanceIconId(id);

    const definition =

        ICON_INDEX.get(normalizedId);

    if (normalizedId === "none") {

        return "";

    }

    const settings =

        normalizeOptions(options);

    const attributes = {

        xmlns: SVG_NAMESPACE,

        viewBox: definition.viewBox,

        width: settings.size,

        height: settings.size,

        fill: "none",

        stroke: settings.color,

        "stroke-width": settings.strokeWidth,

        "stroke-linecap": "round",

        "stroke-linejoin": "round",

        focusable: "false"

    };

    if (settings.decorative) {

        attributes["aria-hidden"] = "true";

    } else {

        attributes.role = "img";

        attributes["aria-label"] =

            settings.title || definition.name;

    }

    const shapes = definition.shapes

        .map(shape =>

            `<${shape.tag} ${

                serializeAttributes(shape.attributes)

            }/>`

        )

        .join("");

    const title = settings.title

        ? `<title>${escapeXML(settings.title)}</title>`

        : "";

    return (

        `<svg ${serializeAttributes(attributes)}>` +

        title +

        shapes +

        "</svg>"

    );

}


// =========================================================
// 16. SVG DATA URL
// =========================================================

export function renderAppearanceIconDataURL(

    id,

    options = {}

) {

    const svg = renderAppearanceIconSVG(

        id,

        {

            ...options,

            // A standalone image does not
            // inherit currentColor from its parent.

            color:

                !options.color ||

                options.color === "currentColor"

                    ? "#483B32"

                    : options.color

        }

    );

    if (!svg) {

        return null;

    }

    return (

        "data:image/svg+xml;charset=UTF-8," +

        encodeURIComponent(svg)

    );

}


// =========================================================
// 17. VALIDATION
// =========================================================

const ALLOWED_SVG_TAGS = new Set([

    "path",

    "circle",

    "ellipse",

    "line",

    "rect"

]);

const ALLOWED_SVG_ATTRIBUTES = new Set([

    "d",

    "cx",

    "cy",

    "r",

    "rx",

    "ry",

    "x",

    "y",

    "x1",

    "y1",

    "x2",

    "y2",

    "width",

    "height",

    "transform",

    "fill",

    "stroke",

    "stroke-width"

]);

export function validateAppearanceIconRegistry({

    requiredIds = []

} = {}) {

    const errors = [];

    const ids = new Set();

    for (const icon of APPEARANCE_ICONS) {

        if (
            typeof icon.id !== "string" ||
            !/^[a-z][a-z0-9-]{0,63}$/.test(icon.id)
        ) {

            errors.push(

                `Invalid icon ID: ${icon.id}`

            );

        }

        if (ids.has(icon.id)) {

            errors.push(

                `Duplicate icon: ${icon.id}`

            );

        }

        ids.add(icon.id);

        if (!GROUP_INDEX.has(icon.groupId)) {

            errors.push(

                `Unknown icon group: ${icon.id}`

            );

        }

        if (!icon.name?.trim()) {

            errors.push(

                `Missing icon name: ${icon.id}`

            );

        }

        if (icon.viewBox !== "0 0 24 24") {

            errors.push(

                `Invalid viewBox: ${icon.id}`

            );

        }

        if (

            icon.id !== "none" &&

            !icon.shapes.length

        ) {

            errors.push(

                `Missing SVG shapes: ${icon.id}`

            );

        }

        for (const shape of icon.shapes) {

            if (!ALLOWED_SVG_TAGS.has(shape.tag)) {

                errors.push(

                    `Invalid SVG tag: ${icon.id}`

                );

            }

            for (const [key, value] of

                Object.entries(shape.attributes)

            ) {

                if (!ALLOWED_SVG_ATTRIBUTES.has(key)) {

                    errors.push(

                        `Invalid SVG attribute: ${icon.id}/${key}`

                    );

                }

                if (

                    typeof value !== "string" &&

                    !Number.isFinite(value)

                ) {

                    errors.push(

                        `Invalid SVG value: ${icon.id}/${key}`

                    );

                }

                if (

                    typeof value === "string" &&

                    /javascript:|url\s*\(|<|>/i.test(value)

                ) {

                    errors.push(

                        `Unsafe SVG value: ${icon.id}/${key}`

                    );

                }

            }

        }

    }

    for (const id of requiredIds) {

        if (!ids.has(id)) {

            errors.push(

                `Required icon missing: ${id}`

            );

        }

    }

    return {

        valid: errors.length === 0,

        version: APPEARANCE_ICON_VERSION,

        totalIcons: APPEARANCE_ICONS.length,

        decorativeIcons:

            APPEARANCE_ICONS.filter(

                icon => icon.id !== "none"

            ).length,

        totalGroups:

            APPEARANCE_ICON_GROUPS.length,

        errors

    };

}


// =========================================================
// 18. DIAGNOSTICS
// =========================================================

export function getAppearanceIconRegistryInfo() {

    return {

        ...validateAppearanceIconRegistry(),

        groups:

            getAppearanceIconGroups(),

        defaultIconId:

            DEFAULT_APPEARANCE_ICON_ID,

        viewBox:

            "0 0 24 24",

        supportsSVGElements: true,

        supportsSVGStrings: true,

        supportsDataURLs: true,

        supportsSearch: true,

        supportsGroupFiltering: true,

        supportsCustomColors: true,

        externalDependencies: false,

        remoteRequests: false,

        storageAccess: false,

        customSVGUploads: false,

        visualValidationCompleted: false

    };

}


// =========================================================
// 19. DEFAULT EXPORT
// =========================================================

const appearanceIcons = Object.freeze({

    version:

        APPEARANCE_ICON_VERSION,

    defaultIconId:

        DEFAULT_APPEARANCE_ICON_ID,

    hasAppearanceIcon,

    getAppearanceIcon,

    getAppearanceIcons,

    getAppearanceIconGroup,

    getAppearanceIconGroups,

    normalizeAppearanceIconId,

    createAppearanceIcon,

    renderAppearanceIconSVG,

    renderAppearanceIconDataURL,

    validateAppearanceIconRegistry,

    getAppearanceIconRegistryInfo

});

export default appearanceIcons;
