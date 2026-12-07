
// ==================================================
// DUAL. — Appearance Diagnostics
// Foundation 01.8
// Version: 1.0.0
// ==================================================

import presets from "../../core/appearance-presets.js";
import patterns from "../../core/appearance-patterns.js";
import schedule from "../../core/appearance-schedule.js";
import icons from "../../core/appearance-icons.js";

export async function runAppearanceTests() {

  const results = [];

  async function test(group, name, callback) {

    const startedAt = performance.now();

    try {
      const result = await callback();

      if (result !== true) {
        throw new Error("Unexpected result.");
      }

      results.push({
        group,
        name,
        status: "PASS",
        duration: performance.now() - startedAt
      });

    } catch (error) {

      results.push({
        group,
        name,
        status: "FAIL",
        error: error.message,
        duration: performance.now() - startedAt
      });

    }
  }

  function assert(condition, message) {
    if (!condition) {
      throw new Error(message);
    }

    return true;
  }

  function rejects(callback) {
    try {
      callback();
      return false;
    } catch {
      return true;
    }
  }

  // ==================================================
  // 01. APPEARANCE PRESETS
  // ==================================================

  const appearances = presets.getAppearancePresets();
  const collections = presets.getAppearanceCollections();

  await test("Presets", "Registry validation", () => {
    const result = presets.validateAppearanceRegistry();

    return assert(
      result.valid,
      result.errors.join("; ")
    );
  });

  await test("Presets", "19 appearances", () =>
    appearances.length === 19
  );

  await test("Presets", "14 built-in appearances", () =>
    presets.getBuiltinAppearances().length === 14
  );

  await test("Presets", "5 user seed appearances", () =>
    presets.getUserSeedAppearances().length === 5
  );

  await test("Presets", "5 collections", () =>
    collections.length === 5
  );

  await test("Presets", "Unique appearance IDs", () =>
    new Set(appearances.map(item => item.id)).size ===
      appearances.length
  );

  await test("Presets", "Unique collection IDs", () =>
    new Set(collections.map(item => item.id)).size ===
      collections.length
  );

  for (const [id, count] of [
    ["basic", 5],
    ["seasonal", 4],
    ["holiday", 5],
    ["hogwarts", 5],
    ["custom", 0]
  ]) {

    await test("Presets", `${id}: collection size`, () =>
      presets.getCollectionAppearances(id).length === count
    );

  }

  await test("Presets", "Default Coffee appearance", () =>
    presets.getDefaultAppearancePreset().id === "coffee"
  );

  await test("Presets", "Unknown appearance", () =>
    presets.getAppearancePreset("unknown-test-id") === null
  );

  await test("Presets", "Independent cloned presets", () => {

    const first = presets.getAppearancePreset("coffee");
    const second = presets.getAppearancePreset("coffee");

    first.palette.background = "#000000";

    return (
      second.palette.background === "#E4D5C6" &&
      presets.getAppearancePreset("coffee")
        .palette.background === "#E4D5C6"
    );
  });

  await test("Presets", "Independent scope defaults", () => {

    const ananel =
      presets.getDefaultScopeSettings("ananel");

    const milena =
      presets.getDefaultScopeSettings("milena");

    ananel.collectionAvailability.hogwarts = false;

    return (
      milena.collectionAvailability.hogwarts === false &&
      presets.getDefaultScopeSettings("ananel")
        .collectionAvailability.hogwarts === true
    );
  });

  for (const [scope, count] of [
    ["system", 19],
    ["ananel", 19],
    ["milena", 14]
  ]) {

    await test("Presets", `${scope}: default availability`, () =>
      presets.getDefaultAvailableAppearances(scope)
        .length === count
    );

  }

  for (const appearance of appearances) {

    await test("Presets", `${appearance.id}: collection`, () =>
      collections.some(
        item => item.id === appearance.collectionId
      )
    );

    await test("Presets", `${appearance.id}: pattern`, () =>
      patterns.hasPattern(appearance.background.pattern.id)
    );

    await test("Presets", `${appearance.id}: icon`, () =>
      icons.hasAppearanceIcon(appearance.polaroid.iconId)
    );

    await test("Presets", `${appearance.id}: palette`, () =>
      Object.values(appearance.palette).every(value =>
        value === null ||
        /^#[0-9a-f]{6}$/i.test(value)
      )
    );

    await test("Presets", `${appearance.id}: protected year`, () =>
      appearance.polaroid.yearMode === "calendar" &&
      !Object.hasOwn(appearance.polaroid, "year")
    );

    await test("Presets", `${appearance.id}: protected desktop`, () =>
      ["ananel", "milena"].every(scope =>
        [
          "dock",
          "typography",
          "layout",
          "applicationBranding",
          "userPhotographs"
        ].every(key =>
          appearance.desktop[scope][key] === false
        )
      )
    );

    await test("Presets", `${appearance.id}: illustration formats`, () =>
      appearance.illustrations.system.aspectRatio === "16:9" &&
      appearance.illustrations.ananel.aspectRatio === "1:1" &&
      appearance.illustrations.milena.aspectRatio === "1:1"
    );
  }

  // ==================================================
  // 02. PATTERN LIBRARY
  // ==================================================

  await test("Patterns", "Library validation", () => {

    const result = patterns.validatePatternLibrary();

    return assert(
      result.valid,
      result.errors.join("; ")
    );
  });

  await test("Patterns", "28 registered patterns", () =>
    patterns.getPatterns().length === 28
  );

  await test("Patterns", "7 pattern groups", () =>
    patterns.getPatternGroups().length === 7
  );

  await test("Patterns", "Unknown pattern rejected", () =>
    rejects(() =>
      patterns.normalizePatternSettings({
        id: "unknown-test-pattern"
      })
    )
  );

  await test("Patterns", "Opacity upper limit", () =>
    patterns.normalizePatternSettings({
      id: "snowflakes",
      opacity: 10
    }).opacity === 1
  );

  await test("Patterns", "Opacity lower limit", () =>
    patterns.normalizePatternSettings({
      id: "snowflakes",
      opacity: -10
    }).opacity === 0
  );

  await test("Patterns", "Scale upper limit", () =>
    patterns.normalizePatternSettings({
      id: "snowflakes",
      scale: 100
    }).scale === 3
  );

  await test("Patterns", "Scale lower limit", () =>
    patterns.normalizePatternSettings({
      id: "snowflakes",
      scale: 0
    }).scale === 0.5
  );

  await test("Patterns", "Density upper limit", () =>
    patterns.normalizePatternSettings({
      id: "snowflakes",
      density: 100
    }).density === 2
  );

  await test("Patterns", "Density lower limit", () =>
    patterns.normalizePatternSettings({
      id: "snowflakes",
      density: 0
    }).density === 0.5
  );

  await test("Patterns", "Negative rotation normalization", () =>
    patterns.normalizePatternSettings({
      id: "snowflakes",
      rotation: -90
    }).rotation === 270
  );

  await test("Patterns", "Full rotation normalization", () =>
    patterns.normalizePatternSettings({
      id: "snowflakes",
      rotation: 450
    }).rotation === 90
  );

  await test("Patterns", "Invalid color rejected", () =>
    !patterns.isPatternColor("javascript:alert(1)")
  );

  await test("Patterns", "Animation remains disabled", () =>
    patterns.normalizePatternSettings({
      id: "snowflakes",
      animated: true
    }).animated === false
  );

  await test("Patterns", "Plain background", () =>
    patterns.createPatternBackgroundStyle({
      id: "plain"
    }).backgroundImage === "none"
  );

  await test("Patterns", "Transparent background", () =>
    patterns.createPatternBackgroundStyle({
      id: "snowflakes",
      opacity: 0
    }).backgroundImage === "none"
  );

  function parseSVG(svg) {

    const xml = new DOMParser().parseFromString(
      svg,
      "image/svg+xml"
    );

    assert(
      !xml.querySelector("parsererror"),
      "Invalid SVG XML."
    );

    assert(
      xml.documentElement.localName === "svg",
      "Missing SVG root."
    );

    return xml.documentElement;
  }

  function decodeBackground(style) {

    const match =
      /^url\("([^"]+)"\)$/.exec(style.backgroundImage);

    assert(
      Boolean(match),
      "Invalid background URL."
    );

    const url = match[1];

    assert(
      url.startsWith("data:image/svg+xml,"),
      "Unexpected background source."
    );

    return decodeURIComponent(
      url.slice(url.indexOf(",") + 1)
    );
  }

  for (const definition of patterns.getPatterns()) {

    const id = definition.id;

    await test("Patterns", `${id}: valid SVG`, () => {

      const svg = patterns.renderPatternSVG({
        id
      });

      parseSVG(svg);

      return true;
    });

    await test("Patterns", `${id}: deterministic output`, () =>
      patterns.renderPatternSVG({ id }) ===
      patterns.renderPatternSVG({ id })
    );

    await test("Patterns", `${id}: safe SVG`, () => {

      const root = parseSVG(
        patterns.renderPatternSVG({ id })
      );

      return (
        !root.querySelector("script, foreignObject, image") &&
        [...root.querySelectorAll("*")].every(node =>
          [...node.attributes].every(attribute =>
            !/^on/i.test(attribute.name)
          )
        )
      );
    });

    await test("Patterns", `${id}: preview dimensions`, () => {

      const preview = patterns.createPatternPreview(
        { id },
        {
          width: 240,
          height: 160
        }
      );

      return (
        preview.width === 240 &&
        preview.height === 160
      );
    });

    if (id !== "plain") {

      await test("Patterns", `${id}: responsive tile`, () => {

        const style =
          patterns.createPatternBackgroundStyle({
            id,
            opacity: 0.15,
            rotation: 0
          });

        const svg = parseSVG(
          decodeBackground(style)
        );

        return (
          style.backgroundRepeat === "repeat" &&
          style.backgroundPosition === "0 0" &&
          Number(svg.getAttribute("width")) > 0 &&
          Number(svg.getAttribute("height")) > 0 &&
          Boolean(svg.getAttribute("viewBox"))
        );
      });

      await test("Patterns", `${id}: rotated background`, () => {

        const style =
          patterns.createPatternBackgroundStyle({
            id,
            opacity: 0.15,
            rotation: 45
          });

        parseSVG(decodeBackground(style));

        return (
          style.backgroundRepeat === "no-repeat" &&
          style.backgroundSize === "cover"
        );
      });

    }
  }

  await test("Patterns", "Snowflake tile dimensions", () => {

    const style =
      patterns.createPatternBackgroundStyle({
        id: "snowflakes",
        density: 1,
        scale: 1
      });

    return style.backgroundSize === "160px 160px";
  });

  await test("Patterns", "Snowflake density", () => {

    const style =
      patterns.createPatternBackgroundStyle({
        id: "snowflakes",
        density: 2
      });

    return style.backgroundSize === "80px 80px";
  });

  await test("Patterns", "Bounded rendering cache", () => {

    patterns.clearPatternCache();

    for (let width = 200; width < 350; width++) {

      patterns.renderPatternSVG(
        { id: "snowflakes" },
        {
          width,
          height: 160
        }
      );

    }

    const info = patterns.getPatternCacheInfo();

    return (
      info.size === 128 &&
      info.maxEntries === 128 &&
      info.persistent === false
    );
  });

  patterns.clearPatternCache();

  // ==================================================
  // 03. ICON REGISTRY
  // ==================================================

  await test("Icons", "Registry validation", () => {

    const result =
      icons.validateAppearanceIconRegistry({
        requiredIds: appearances.map(item =>
          item.polaroid.iconId
        )
      });

    return assert(
      result.valid,
      result.errors.join("; ")
    );
  });

  await test("Icons", "68 icons", () =>
    icons.getAppearanceIcons().length === 68
  );

  await test("Icons", "8 groups", () =>
    icons.getAppearanceIconGroups().length === 8
  );

  await test("Icons", "Unknown icon fallback", () =>
    icons.normalizeAppearanceIconId(
      "unknown-test-icon"
    ) === "none"
  );

  await test("Icons", "Empty icon", () =>
    icons.createAppearanceIcon("none") === null
  );

  await test("Icons", "Search by keyword", () =>
    icons.getAppearanceIcons({
      query: "кофе"
    }).some(icon => icon.id === "coffee")
  );

  await test("Icons", "Group filtering", () => {

    const filtered = icons.getAppearanceIcons({
      groupId: "hogwarts"
    });

    return (
      filtered.length > 0 &&
      filtered.every(icon =>
        icon.groupId === "hogwarts"
      )
    );
  });

  for (const definition of icons.getAppearanceIcons({
    includeNone: false
  })) {

    const id = definition.id;

    await test("Icons", `${id}: SVG rendering`, () => {

      const svg = icons.renderAppearanceIconSVG(id);

      parseSVG(svg);

      return true;
    });

    await test("Icons", `${id}: DOM creation`, () => {

      const element =
        icons.createAppearanceIcon(id, {
          size: 28,
          color: "#483B32"
        });

      return (
        element.localName === "svg" &&
        element.getAttribute("width") === "28" &&
        element.dataset.appearanceIcon === id
      );
    });

    await test("Icons", `${id}: data URL`, () =>
      icons.renderAppearanceIconDataURL(id)
        .startsWith("data:image/svg+xml")
    );

  }

  // ==================================================
  // 04. CALENDAR SCHEDULE
  // ==================================================

  const selfCheck = schedule.validateScheduleEngine();

  for (const item of selfCheck.tests) {

    await test("Schedule", item.name, () =>
      assert(
        item.status === "PASS",
        item.error || "Schedule self-check failed."
      )
    );
  }

  const initial = (date, scope, settings = {}) =>
    schedule.resolveInitialAppearance({
      date,
      scope,
      settings
    });

  for (const [date, expected] of [
    ["2027-02-13", "winter"],
    ["2027-02-14", "valentine"],
    ["2027-02-15", "winter"],
    ["2027-02-28", "winter"],
    ["2027-03-01", "spring"],
    ["2027-03-08", "spring"],
    ["2027-03-09", "hogwarts-day"],
    ["2027-03-10", "spring"],
    ["2027-04-06", "spring"],
    ["2027-04-07", "slytherin-day"],
    ["2027-04-08", "spring"],
    ["2027-05-30", "spring"],
    ["2027-05-31", "hufflepuff-day"],
    ["2027-06-01", "summer"],
    ["2027-08-31", "summer"],
    ["2027-09-01", "autumn"],
    ["2027-10-09", "autumn"],
    ["2027-10-10", "gryffindor-day"],
    ["2027-10-11", "autumn"],
    ["2027-10-24", "autumn"],
    ["2027-10-25", "halloween"],
    ["2027-10-31", "halloween"],
    ["2027-11-01", "autumn"],
    ["2027-11-05", "autumn"],
    ["2027-11-06", "birthday"],
    ["2027-11-07", "autumn"],
    ["2027-11-29", "autumn"],
    ["2027-11-30", "ravenclaw-day"],
    ["2027-12-01", "winter"],
    ["2027-12-19", "winter"],
    ["2027-12-20", "christmas"],
    ["2027-12-26", "christmas"],
    ["2027-12-27", "new-year"],
    ["2027-12-31", "new-year"],
    ["2028-01-01", "new-year"],
    ["2028-01-07", "new-year"],
    ["2028-01-08", "winter"],
    ["2028-02-29", "winter"],
    ["2028-03-01", "spring"]
  ]) {

    await test(
      "Schedule",
      `${date}: ${expected}`,
      () => initial(date, "system").appearanceId === expected
    );

  }

  await test("Schedule", "Independent scopes", () => {

    const result = schedule.resolveAllAppearances({
      appearances,
      collections,
      date: "2027-04-07",
      settingsByScope: {
        system: {
          mode: "manual",
          manualAppearanceId: "coffee"
        }
      }
    });

    return (
      result.system.appearanceId === "coffee" &&
      result.ananel.appearanceId === "slytherin-day" &&
      result.milena.appearanceId === "spring"
    );
  });

  await test("Schedule", "Deleted seed not restored", () => {

    const result = schedule.resolveAppearance({
      scope: "system",
      date: "2027-04-07",
      collections,
      appearances: appearances.filter(
        item => item.id !== "slytherin-day"
      )
    });

    return result.appearanceId === "spring";
  });

  await test("Schedule", "Manual settings not mutated", () => {

    const settings = {
      mode: "manual",
      manualAppearanceId: "missing-test-id"
    };

    const before = JSON.stringify(settings);

    const result = initial(
      "2027-12-07",
      "system",
      settings
    );

    return (
      result.appearanceId === "winter" &&
      result.manualRejection !== null &&
      JSON.stringify(settings) === before
    );
  });

  await test("Schedule", "Preview is not persisted", () => {

    const result = schedule.previewAppearance({
      appearanceId: "new-year",
      scope: "system",
      appearances,
      collections
    });

    return (
      result.preview === true &&
      result.persisted === false &&
      result.appearanceId === "new-year"
    );
  });

  await test("Schedule", "Full leap-year simulation", () => {

    const result =
      schedule.simulateAppearanceCalendar({
        scope: "system",
        appearances,
        collections,
        startDate: "2028-01-01",
        endDate: "2028-12-31"
      });

    return (
      result.totalDays === 366 &&
      result.days.length === 366 &&
      result.days.every(day =>
        typeof day.appearanceId === "string"
      ) &&
      result.settingsMutated === false &&
      result.systemClockModified === false
    );
  });

  // ==================================================
  // 05. REPORT
  // ==================================================

  const passed = results.filter(
    item => item.status === "PASS"
  ).length;

  const failed = results.filter(
    item => item.status === "FAIL"
  ).length;

  return {
    suite: "DUAL Appearance",
    foundation: "01.8",
    version: "1.0.0",

    timestamp: new Date().toISOString(),

    total: results.length,
    passed,
    failed,

    valid: failed === 0,

    coverage: {
      presets: true,
      patterns: true,
      icons: true,
      schedule: true,

      persistence: false,
      illustrationIntegration: false,
      idleMonitor: false,
      fullWorkspaceIntegration: false
    },

    results
  };

}

export default runAppearanceTests;
