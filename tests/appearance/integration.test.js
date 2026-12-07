
// ==================================================
// DUAL. — Appearance Integration Diagnostics
// Foundation 01.8
// Version: 1.0.0
// ==================================================

import presets from "../../core/appearance-presets.js";
import patterns from "../../core/appearance-patterns.js";
import icons from "../../core/appearance-icons.js";
import schedule from "../../core/appearance-schedule.js";

export async function runAppearanceIntegrationTests() {

  const results = [];
  const startedAt = performance.now();

  // ==================================================
  // 01. TEST UTILITIES
  // ==================================================

  function assert(condition, message) {
    if (!condition) {
      throw new Error(
        message || "Assertion failed."
      );
    }

    return true;
  }

  function equal(actual, expected, message) {

    return assert(
      Object.is(actual, expected),

      message ||
        `Expected ${JSON.stringify(expected)}, ` +
        `received ${JSON.stringify(actual)}.`
    );

  }

  function deepEqual(actual, expected, message) {

    return equal(
      JSON.stringify(actual),
      JSON.stringify(expected),
      message
    );

  }

  async function expectError(action, code) {

    let caught = null;

    try {
      await action();
    } catch (error) {
      caught = error;
    }

    assert(
      caught !== null,
      "Expected an error."
    );

    if (code !== undefined) {
      equal(caught.code, code);
    }

    return caught;

  }

  async function test(group, name, action) {

    const start = performance.now();

    try {

      await action();

      results.push({
        group,
        name,
        status: "PASS",
        duration: performance.now() - start
      });

    } catch (error) {

      results.push({
        group,
        name,
        status: "FAIL",
        error: error.message || String(error),
        duration: performance.now() - start
      });

    }

  }

  function createReport() {

    const passed = results.filter(
      item => item.status === "PASS"
    ).length;

    const failed = results.length - passed;

    return {
      suite: "DUAL Appearance Integration",
      foundation: "01.8",
      version: "1.0.0",

      timestamp: new Date().toISOString(),

      duration: performance.now() - startedAt,

      total: results.length,
      passed,
      failed,

      valid:
        results.length > 0 &&
        failed === 0,

      coverage: {
        illustrationSelection: true,
        illustrationReferences: true,
        personalPhotoPriority: true,
        scopeIndependence: true,
        browserSVGDecoding: true,
        calendarPresentation: true,

        persistentAppearanceStorage: false,
        initializedMediaAdapter: false,
        resolverRequestLifecycle: false,
        fullWorkspaceIntegration: false
      },

      results
    };

  }

  // ==================================================
  // 02. BROWSER IMAGE LOADING
  // ==================================================

  async function loadImage(
    url,
    timeoutMs = 8000
  ) {

    return new Promise((resolve, reject) => {

      const image = new Image();

      let settled = false;

      const timer = setTimeout(() => {

        finish(
          new Error("Image loading timed out.")
        );

      }, timeoutMs);

      function finish(error = null) {

        if (settled) return;

        settled = true;

        clearTimeout(timer);

        image.onload = null;
        image.onerror = null;

        if (error) {

          image.removeAttribute("src");

          reject(error);

        } else {

          resolve(image);

        }

      }

      image.onload = () => {

        if (
          image.naturalWidth <= 0 ||
          image.naturalHeight <= 0
        ) {

          finish(
            new Error("Invalid image dimensions.")
          );

          return;

        }

        finish();

      };

      image.onerror = () => {

        finish(
          new Error("Image loading failed.")
        );

      };

      image.src = url;

    });

  }

  function extractBackgroundURL(style) {

    const match =
      /^url\("([^"]+)"\)$/.exec(
        style.backgroundImage
      );

    assert(
      Boolean(match),
      "Invalid background image."
    );

    return match[1];

  }

  function createCanvas(width, height) {

    const canvas =
      document.createElement("canvas");

    canvas.width = width;
    canvas.height = height;

    const context =
      canvas.getContext("2d", {
        willReadFrequently: true
      });

    assert(
      Boolean(context),
      "Canvas context unavailable."
    );

    return {
      canvas,
      context
    };

  }

  // ==================================================
  // 03. ILLUSTRATION RESOLVER
  // ==================================================

  let resolver = null;

  await test(
    "Illustrations",
    "Load illustration resolver",
    async () => {

      resolver = (
        await import(
          "../../core/illustration-resolver.js"
        )
      ).default;

      assert(resolver);

    }
  );

  if (!resolver) {
    return createReport();
  }

  const coffee =
    presets.getAppearancePreset("coffee");

  const christmas =
    presets.getAppearancePreset("christmas");

  christmas.illustrations.system.source =
    "assets/graphics/session/diagnostic-christmas.png";

  christmas.illustrations.ananel.source =
    "assets/graphics/polaroids/diagnostic-ananel.png";

  christmas.illustrations.milena.source =
    "assets/graphics/polaroids/diagnostic-milena.png";

  const personalPhoto = {
    reference: "media:diagnostic-personal"
  };

  const ananelPlaceholder = {
    reference:
      "assets/graphics/diagnostic-ananel.png"
  };

  const milenaPlaceholder = {
    reference:
      "assets/graphics/diagnostic-milena.png"
  };

  // ==================================================
  // 04. REFERENCE VALIDATION
  // ==================================================

  for (const reference of [

    "assets/graphics/session/default.png",

    "assets/graphics/example.jpg",

    "assets/graphics/example.jpeg",

    "assets/graphics/example.webp",

    "assets/graphics/example.avif",

    "media:diagnostic-photo_01"

  ]) {

    await test(
      "References",
      `Accept ${reference}`,
      () => {

        assert(
          resolver.isIllustrationReference(
            reference
          )
        );

      }
    );

  }

  for (const reference of [

    "https://example.com/image.png",

    "http://example.com/image.png",

    "//example.com/image.png",

    "javascript:alert(1)",

    "data:image/png;base64,example",

    "blob:example",

    "assets/../private.png",

    "assets//graphics/image.png",

    "assets/graphics/image.svg",

    "assets/graphics/image.exe",

    "assets/graphics/image.png?query=1",

    "media:../private",

    "media:",

    "media:" + "x".repeat(161)

  ]) {

    await test(
      "References",
      `Reject ${reference}`,
      () => {

        equal(
          resolver.isIllustrationReference(
            reference
          ),
          false
        );

      }
    );

  }

  await test(
    "References",
    "Null source",
    () => {

      equal(
        resolver.normalizeIllustrationReference(
          null
        ),
        null
      );

    }
  );

  await test(
    "References",
    "Private media reference normalization",
    () => {

      const result =
        resolver.normalizeIllustrationReference(
          "media:diagnostic-photo"
        );

      equal(result.type, "private-media");

      equal(
        result.mediaId,
        "diagnostic-photo"
      );

    }
  );

  await test(
    "References",
    "Project-root asset URL",
    () => {

      const actual =
        resolver.resolveAssetURL(
          "assets/graphics/session/default.png"
        );

      const expected =
        new URL(
          "../../assets/graphics/session/default.png",
          import.meta.url
        ).href;

      equal(actual, expected);

    }
  );

  await test(
    "References",
    "Remote image verification rejected",
    async () => {

      await expectError(
        () => resolver.verifyImageLoad(
          "https://example.com/image.png"
        ),
        "UNAPPROVED_IMAGE_URL"
      );

    }
  );

  // ==================================================
  // 05. DEVICE POLICY
  // ==================================================

  for (const scope of [
    "system",
    "ananel",
    "milena"
  ]) {

    await test(
      "Device Policy",
      `${scope}: desktop illustration`,
      () => {

        const result =
          resolver.shouldDisplayIllustration({
            scope,
            mobile: false
          });

        equal(result.visible, true);
        equal(result.loadAllowed, true);

      }
    );

    await test(
      "Device Policy",
      `${scope}: mobile illustration`,
      () => {

        const result =
          resolver.shouldDisplayIllustration({
            scope,
            mobile: true
          });

        equal(
          result.visible,
          scope !== "system"
        );

        equal(
          result.loadAllowed,
          scope !== "system"
        );

      }
    );

    await test(
      "Device Policy",
      `${scope}: disabled illustration`,
      () => {

        const result =
          resolver.shouldDisplayIllustration({
            scope,
            mobile: false,
            enabled: false
          });

        equal(result.visible, false);
        equal(result.loadAllowed, false);

      }
    );

    await test(
      "Device Policy",
      `${scope}: illustration aspect ratio`,
      () => {

        const format =
          resolver.getIllustrationFormat(scope);

        equal(
          format.aspectRatio,
          scope === "system"
            ? "16:9"
            : "1:1"
        );

      }
    );

  }

  await test(
    "Device Policy",
    "System illustration explicitly disabled",
    () => {

      const result =
        resolver.shouldDisplayIllustration({
          scope: "system",
          mobile: false,
          screenIllustrationEnabled: false
        });

      equal(result.visible, false);
      equal(result.loadAllowed, false);

    }
  );

  // ==================================================
  // 06. PERSONAL PHOTO PROTECTION
  // ==================================================

  for (const scope of [
    "ananel",
    "milena"
  ]) {

    await test(
      "Photo Priority",
      `${scope}: personal photo overrides calendar`,
      () => {

        const candidates =
          resolver.buildIllustrationCandidates({
            scope,

            appearance: christmas,

            existingUserPhoto: personalPhoto,

            existingPlaceholder:
              scope === "ananel"
                ? ananelPlaceholder
                : milenaPlaceholder
          });

        equal(
          candidates[0].source,
          "user-photograph"
        );

        equal(
          candidates[0].reference,
          personalPhoto.reference
        );

        equal(candidates[0].personal, true);

        equal(candidates[0].protected, true);

      }
    );

    await test(
      "Photo Priority",
      `${scope}: personal photo with automatic disabled`,
      () => {

        const candidates =
          resolver.buildIllustrationCandidates({

            scope,

            appearance: christmas,

            existingUserPhoto: personalPhoto,

            settings: {
              illustration: {
                automatic: false
              }
            }

          });

        equal(
          candidates[0].source,
          "user-photograph"
        );

        assert(
          !candidates.some(item =>
            item.source === "active-appearance"
          )
        );

      }
    );

    await test(
      "Photo Priority",
      `${scope}: calendar photo without personal image`,
      () => {

        const candidates =
          resolver.buildIllustrationCandidates({

            scope,

            appearance: christmas,

            existingUserPhoto: null,

            settings: {
              illustration: {
                automatic: true
              }
            }

          });

        equal(
          candidates[0].source,
          "active-appearance"
        );

        equal(
          candidates[0].reference,
          christmas.illustrations[scope].source
        );

      }
    );

    await test(
      "Photo Priority",
      `${scope}: existing placeholder fallback`,
      () => {

        const placeholder =
          scope === "ananel"
            ? ananelPlaceholder
            : milenaPlaceholder;

        const candidates =
          resolver.buildIllustrationCandidates({

            scope,

            appearance: null,

            existingPlaceholder: placeholder

          });

        equal(
          candidates[0].source,
          "profile-placeholder"
        );

        equal(
          candidates[0].reference,
          placeholder.reference
        );

      }
    );

  }

  await test(
    "Photo Priority",
    "System personal illustration priority",
    () => {

      const candidates =
        resolver.buildIllustrationCandidates({

          scope: "system",

          appearance: christmas,

          baseAppearance: coffee,

          settings: {
            illustration: {
              userSource:
                "media:diagnostic-system-photo",
              automatic: true
            }
          }

        });

      equal(
        candidates[0].source,
        "user-photograph"
      );

      equal(
        candidates[0].reference,
        "media:diagnostic-system-photo"
      );

    }
  );

  await test(
    "Photo Priority",
    "Existing photograph precedes new illustration source",
    () => {

      const candidates =
        resolver.buildIllustrationCandidates({

          scope: "ananel",

          appearance: christmas,

          existingUserPhoto: personalPhoto,

          settings: {
            illustration: {
              userSource:
                "media:diagnostic-alternative"
            }
          }

        });

      equal(
        candidates[0].reference,
        personalPhoto.reference
      );

    }
  );

  await test(
    "Photo Priority",
    "Duplicate references removed",
    () => {

      const candidates =
        resolver.buildIllustrationCandidates({

          scope: "ananel",

          existingUserPhoto: personalPhoto,

          settings: {
            illustration: {
              userSource:
                personalPhoto.reference
            }
          }

        });

      equal(
        candidates.filter(item =>
          item.reference === personalPhoto.reference
        ).length,
        1
      );

    }
  );

  // ==================================================
  // 07. FALLBACK AND SCOPE INDEPENDENCE
  // ==================================================

  await test(
    "Fallback",
    "System active appearance",
    () => {

      const candidates =
        resolver.buildIllustrationCandidates({

          scope: "system",

          appearance: christmas,

          baseAppearance: coffee

        });

      equal(
        candidates[0].source,
        "active-appearance"
      );

    }
  );

  await test(
    "Fallback",
    "System base appearance",
    () => {

      const candidates =
        resolver.buildIllustrationCandidates({

          scope: "system",

          appearance:
            presets.getAppearancePreset("winter"),

          baseAppearance: coffee

        });

      equal(
        candidates[0].source,
        "base-appearance"
      );

      equal(
        candidates[0].reference,
        coffee.illustrations.system.source
      );

    }
  );

  await test(
    "Fallback",
    "Default system illustration",
    () => {

      const candidates =
        resolver.buildIllustrationCandidates({
          scope: "system"
        });

      equal(
        candidates[0].source,
        "system-default"
      );

      equal(
        candidates[0].reference,
        presets.defaultSystemIllustration
      );

    }
  );

  await test(
    "Fallback",
    "No cross-profile illustration references",
    () => {

      const ananel =
        resolver.buildIllustrationCandidates({

          scope: "ananel",

          appearance: christmas

        });

      const milena =
        resolver.buildIllustrationCandidates({

          scope: "milena",

          appearance: christmas

        });

      equal(
        ananel[0].reference,
        christmas.illustrations.ananel.source
      );

      equal(
        milena[0].reference,
        christmas.illustrations.milena.source
      );

      assert(
        ananel[0].reference !==
          milena[0].reference
      );

    }
  );

  await test(
    "Fallback",
    "Desktop never inherits system base image",
    () => {

      const candidates =
        resolver.buildIllustrationCandidates({

          scope: "milena",

          appearance: null,

          baseAppearance: coffee

        });

      equal(candidates.length, 0);

    }
  );

  await test(
    "Fallback",
    "Empty profile remains empty",
    () => {

      const candidates =
        resolver.buildIllustrationCandidates({
          scope: "ananel"
        });

      equal(candidates.length, 0);

    }
  );

  await test(
    "Fallback",
    "Illustration selection does not mutate settings",
    () => {

      const settings = {
        illustration: {
          automatic: true,
          userSource:
            "media:diagnostic-personal"
        }
      };

      const before =
        structuredClone(settings);

      const appearanceBefore =
        structuredClone(christmas);

      resolver.buildIllustrationCandidates({

        scope: "ananel",

        settings,

        appearance: christmas,

        existingUserPhoto: personalPhoto

      });

      deepEqual(settings, before);

      deepEqual(
        christmas,
        appearanceBefore
      );

    }
  );

  // ==================================================
  // 08. ACTUAL SVG IMAGE DECODING
  // ==================================================

  for (const definition of patterns.getPatterns()) {

    const id = definition.id;

    await test(
      "Browser SVG",
      `${id}: actual preview decoding`,
      async () => {

        const preview =
          patterns.createPatternPreview(
            { id },
            {
              width: 240,
              height: 160
            }
          );

        const image =
          await loadImage(preview.dataURL);

        equal(image.naturalWidth, 240);

        equal(image.naturalHeight, 160);

      }
    );

    if (id === "plain") {
      continue;
    }

    await test(
      "Browser SVG",
      `${id}: actual tile decoding`,
      async () => {

        const style =
          patterns.createPatternBackgroundStyle({

            id,

            opacity: 0.5,

            rotation: 0

          });

        const url =
          extractBackgroundURL(style);

        const image =
          await loadImage(url);

        assert(image.naturalWidth > 0);

        assert(image.naturalHeight > 0);

        equal(
          style.backgroundRepeat,
          "repeat"
        );

      }
    );

    await test(
      "Browser SVG",
      `${id}: tile contains visible pixels`,
      async () => {

        const style =
          patterns.createPatternBackgroundStyle({

            id,

            opacity: 0.5,

            rotation: 0

          });

        const image =
          await loadImage(
            extractBackgroundURL(style)
          );

        const { context } =
          createCanvas(240, 240);

        context.drawImage(
          image,
          0, 0,
          240, 240
        );

        const pixels =
          context.getImageData(
            0, 0, 240, 240
          ).data;

        let visiblePixels = 0;

        for (
          let index = 3;
          index < pixels.length;
          index += 4
        ) {

          if (pixels[index] > 0) {
            visiblePixels++;
          }

        }

        assert(
          visiblePixels > 0,
          "Decoded SVG is entirely transparent."
        );

      }
    );

    await test(
      "Browser SVG",
      `${id}: rotated SVG decoding`,
      async () => {

        const style =
          patterns.createPatternBackgroundStyle({

            id,

            opacity: 0.3,

            rotation: 45

          });

        const image =
          await loadImage(
            extractBackgroundURL(style)
          );

        assert(image.naturalWidth > 0);

        assert(image.naturalHeight > 0);

      }
    );

  }

  // ==================================================
  // 09. PATTERN RENDERING REGRESSION
  // ==================================================

  async function getMaximumAlpha(opacity) {

    const style =
      patterns.createPatternBackgroundStyle({

        id: "stripes",

        colors: ["#000000"],

        opacity,

        rotation: 0

      });

    const image =
      await loadImage(
        extractBackgroundURL(style)
      );

    const { context } =
      createCanvas(120, 120);

    context.drawImage(
      image,
      0, 0,
      120, 120
    );

    const pixels =
      context.getImageData(
        0, 0, 120, 120
      ).data;

    let maximum = 0;

    for (
      let index = 3;
      index < pixels.length;
      index += 4
    ) {

      maximum = Math.max(
        maximum,
        pixels[index]
      );

    }

    return maximum;

  }

  await test(
    "Pattern Regression",
    "15% opacity rendered correctly",
    async () => {

      const alpha =
        await getMaximumAlpha(0.15);

      assert(
        Math.abs(alpha - 38) <= 2,
        `Unexpected alpha: ${alpha}`
      );

    }
  );

  await test(
    "Pattern Regression",
    "75% opacity rendered correctly",
    async () => {

      const alpha =
        await getMaximumAlpha(0.75);

      assert(
        Math.abs(alpha - 191) <= 2,
        `Unexpected alpha: ${alpha}`
      );

    }
  );

  await test(
    "Pattern Regression",
    "100% opacity rendered correctly",
    async () => {

      const alpha =
        await getMaximumAlpha(1);

      equal(alpha, 255);

    }
  );

  await test(
    "Pattern Regression",
    "Plain style remains empty",
    () => {

      const style =
        patterns.createPatternBackgroundStyle({
          id: "plain"
        });

      equal(
        style.backgroundImage,
        "none"
      );

    }
  );

  await test(
    "Pattern Regression",
    "Snowflake density changes tile spacing",
    () => {

      const normal =
        patterns.createPatternBackgroundStyle({

          id: "snowflakes",

          density: 1

        });

      const dense =
        patterns.createPatternBackgroundStyle({

          id: "snowflakes",

          density: 2

        });

      equal(
        normal.backgroundSize,
        "160px 160px"
      );

      equal(
        dense.backgroundSize,
        "80px 80px"
      );

    }
  );

  await test(
    "Pattern Regression",
    "Snowflake scale changes motif content",
    () => {

      const normal =
        patterns.createPatternBackgroundStyle({

          id: "snowflakes",

          scale: 0.5

        });

      const large =
        patterns.createPatternBackgroundStyle({

          id: "snowflakes",

          scale: 1.2

        });

      equal(
        normal.backgroundSize,
        large.backgroundSize
      );

      assert(
        normal.backgroundImage !==
          large.backgroundImage
      );

    }
  );

  await test(
    "Pattern Regression",
    "Pattern style accepted by browser CSS",
    () => {

      const element =
        document.createElement("div");

      const style =
        patterns.createPatternBackgroundStyle({

          id: "snowflakes",

          opacity: 0.15

        });

      Object.assign(
        element.style,
        style
      );

      assert(
        element.style.backgroundImage !== ""
      );

      assert(
        element.style.backgroundImage !== "none"
      );

      equal(
        element.style.backgroundRepeat,
        "repeat"
      );

    }
  );

  // ==================================================
  // 10. ACTUAL ICON IMAGE DECODING
  // ==================================================

  for (const definition of
    icons.getAppearanceIcons({
      includeNone: false
    })) {

    await test(
      "Browser Icons",
      `${definition.id}: image decoding`,
      async () => {

        const url =
          icons.renderAppearanceIconDataURL(

            definition.id,

            {
              size: 32,

              color: "#483B32"
            }

          );

        const image =
          await loadImage(url);

        equal(image.naturalWidth, 32);

        equal(image.naturalHeight, 32);

      }
    );

  }

  // ==================================================
  // 11. PRESET PRESENTATION INTEGRATION
  // ==================================================

  const appearances =
    presets.getAppearancePresets();

  const collections =
    presets.getAppearanceCollections();

  for (const appearance of appearances) {

    await test(
      "Presentation",
      `${appearance.id}: complete background`,
      async () => {

        const style =
          patterns.createPatternBackgroundStyle(
            appearance.background.pattern
          );

        const image =
          await loadImage(
            extractBackgroundURL(style)
          );

        assert(image.naturalWidth > 0);

        assert(image.naturalHeight > 0);

      }
    );

    await test(
      "Presentation",
      `${appearance.id}: complete polaroid icon`,
      () => {

        const icon =
          icons.createAppearanceIcon(

            appearance.polaroid.iconId,

            {

              size:
                appearance.polaroid.iconSize,

              color:
                appearance.palette.accent

            }

          );

        assert(icon);

        equal(
          icon.dataset.appearanceIcon,
          appearance.polaroid.iconId
        );

        equal(
          icon.getAttribute("aria-hidden"),
          "true"
        );

      }
    );

    await test(
      "Presentation",
      `${appearance.id}: manual calendar activation`,
      () => {

        const result =
          schedule.resolveAppearance({

            scope: "system",

            date: "2027-07-15",

            appearances,

            collections,

            settings: {

              mode: "manual",

              manualAppearanceId:
                appearance.id

            }

          });

        equal(
          result.appearanceId,
          appearance.id
        );

        equal(
          result.source,
          "manual"
        );

      }
    );

    await test(
      "Presentation",
      `${appearance.id}: protected profile decoration`,
      () => {

        for (const scope of [
          "ananel",
          "milena"
        ]) {

          const decoration =
            appearance.desktop[scope];

          for (const key of [

            "dock",

            "typography",

            "layout",

            "applicationBranding",

            "userPhotographs"

          ]) {

            equal(
              decoration[key],
              false
            );

          }

        }

      }
    );

  }

  // ==================================================
  // 12. ACTUAL DEFAULT SYSTEM ASSET
  // ==================================================

  await test(
    "System Asset",
    "Default illustration resolves to project root",
    () => {

      const url =
        resolver.resolveAssetURL(
          presets.defaultSystemIllustration
        );

      assert(
        url.endsWith(
          "/assets/graphics/session/default.png"
        )
      );

    }
  );

  await test(
    "System Asset",
    "Default illustration actually loads",
    async () => {

      const url =
        resolver.resolveAssetURL(
          presets.defaultSystemIllustration
        );

      const image =
        await resolver.verifyImageLoad(url);

      equal(image.loaded, true);

      assert(image.width > 0);

      assert(image.height > 0);

    }
  );

  await test(
    "System Asset",
    "Default illustration has horizontal proportions",
    async () => {

      const url =
        resolver.resolveAssetURL(
          presets.defaultSystemIllustration
        );

      const image =
        await resolver.verifyImageLoad(url);

      assert(
        image.width > image.height
      );

    }
  );

  await test(
    "System Asset",
    "Aborted image request rejected",
    async () => {

      const controller =
        new AbortController();

      controller.abort();

      await expectError(

        () => resolver.verifyImageLoad(

          resolver.resolveAssetURL(
            presets.defaultSystemIllustration
          ),

          {
            signal: controller.signal
          }

        ),

        "REQUEST_CANCELLED"

      );

    }
  );

  // ==================================================
  // 13. FINAL CONSISTENCY
  // ==================================================

  await test(
    "Consistency",
    "Factory presets remain unchanged",
    () => {

      equal(
        presets.getAppearancePreset("christmas")
          .illustrations.system.source,
        null
      );

      equal(
        presets.getAppearancePresets().length,
        19
      );

    }
  );

  patterns.clearPatternCache();

  await test(
    "Consistency",
    "Pattern cache cleanup",
    () => {

      equal(
        patterns.getPatternCacheInfo().size,
        0
      );

    }
  );

  return createReport();

}

export default runAppearanceIntegrationTests;
