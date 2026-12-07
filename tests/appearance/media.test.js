
// ==================================================
// DUAL. — Appearance Media Diagnostics
// Foundation 01.8
// Version: 1.0.0
// ==================================================

export async function runAppearanceMediaTests() {

  const results = [];
  const startedAt = performance.now();

  const namespace =
    `dual-test-appearance-media-${crypto.randomUUID()}`;

  const ASSET =
    "assets/graphics/session/default.png";

  let appearance;
  let resolver;
  let adapter;
  let media;
  let profiles;
  let storage;

  let initialized = false;
  let testBlob;
  let secondBlob;

  const disposers = [];

  // ==================================================
  // 01. TEST UTILITIES
  // ==================================================

  function assert(condition, message) {
    if (!condition) {
      throw new Error(
        message || "Assertion failed."
      );
    }
  }

  function equal(actual, expected, message) {

    assert(
      Object.is(actual, expected),
      message ||
        `Expected ${JSON.stringify(expected)}, ` +
        `received ${JSON.stringify(actual)}.`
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

      return true;

    } catch (error) {

      results.push({
        group,
        name,
        status: "FAIL",
        error: error.message || String(error),
        duration: performance.now() - start
      });

      return false;

    }

  }

  function createReport() {

    const passed = results.filter(
      item => item.status === "PASS"
    ).length;

    const failed = results.length - passed;

    return {

      suite: "DUAL Appearance Media",

      foundation: "01.8",

      version: "1.0.0",

      timestamp: new Date().toISOString(),

      namespace,

      databaseName: `${namespace}-media`,

      duration: performance.now() - startedAt,

      total: results.length,

      passed,

      failed,

      valid:
        initialized &&
        results.length > 0 &&
        failed === 0,

      coverage: {

        isolatedMediaStorage: initialized,

        initializedMediaAdapter: initialized,

        personalPhotoPriority: initialized,

        privateMediaResolution: initialized,

        resolverRequestLifecycle: initialized,

        objectURLManagement: initialized,

        profileIndependence: initialized,

        adapterInvalidation: initialized,

        actualPageReload: false,

        databaseCleanupRequiresReload: true

      },

      results

    };

  }

  function deferred() {

    let resolve;
    let reject;

    const promise = new Promise((a, b) => {
      resolve = a;
      reject = b;
    });

    return {
      promise,
      resolve,
      reject
    };

  }

  async function createImage(
    color,
    width = 128,
    height = 128
  ) {

    const canvas =
      document.createElement("canvas");

    canvas.width = width;
    canvas.height = height;

    const context =
      canvas.getContext("2d");

    assert(context);

    context.fillStyle = color;

    context.fillRect(
      0, 0, width, height
    );

    return new Promise((resolve, reject) => {

      canvas.toBlob(

        blob => {

          if (!blob) {

            reject(
              new Error("PNG generation failed.")
            );

            return;

          }

          resolve(blob);

        },

        "image/png"

      );

    });

  }

  function getDiagnosticKeys() {

    const keys = [];

    for (
      let i = 0;
      i < localStorage.length;
      i++
    ) {

      const key = localStorage.key(i);

      if (
        key &&
        (
          key === namespace ||
          key.startsWith(`${namespace}:`) ||
          key.startsWith(`${namespace}.`)
        )
      ) {

        keys.push(key);

      }

    }

    return keys;

  }

  function registerDisposer(callback) {

    if (typeof callback === "function") {
      disposers.push(callback);
    }

    return callback;

  }

  function resolveProfile(
    scope,
    options = {}
  ) {

    return resolver.resolvePolaroidIllustration(
      scope,
      {

        mobile: false,

        settings: {
          illustration: {
            enabled: true,
            automatic: true
          }
        },

        resolution: {
          appearance: null
        },

        existingUserPhoto: null,

        existingPlaceholder: null,

        ...options

      }
    );

  }

  // ==================================================
  // 02. ISOLATED INITIALIZATION
  // ==================================================

  const ready = await test(

    "Media Setup",

    "Initialize isolated media environment",

    async () => {

      assert(

        location.pathname.endsWith(
          "/tests/appearance/media.html"
        ),

        "Media tests require a dedicated page."

      );

      const config = (

        await import("../../core/config.js")

      ).CONFIG;

      config.storage.local.namespace =
        namespace;

      equal(
        config.storage.local.namespace,
        namespace
      );

      storage = (

        await import("../../core/storage.js")

      ).storage;

      const status =
        await storage.getStorageStatus();

      equal(
        status.namespace,
        namespace
      );

      equal(
        getDiagnosticKeys().length,
        0
      );

      profiles = await import(
        "../../core/profiles.js"
      );

      await profiles.initializeProfiles();

      appearance = (

        await import(
          "../../core/session-appearance.js"
        )

      ).default;

      resolver = (

        await import(
          "../../core/illustration-resolver.js"
        )

      ).default;

      media = (

        await import("../../core/media.js")

      ).default;

      adapter = (

        await import(
          "../../core/appearance-media.js"
        )

      ).default;

      equal(
        appearance.getState().initialized,
        false
      );

      equal(
        resolver.getState().initialized,
        false
      );

      equal(
        adapter.getDiagnostics().initialized,
        false
      );

      await appearance.initialize();

      await media.initialize();

      resolver.initialize();

      adapter.initialize();

      equal(
        appearance.getState().initialized,
        true
      );

      equal(
        resolver.getState().initialized,
        true
      );

      equal(
        adapter.getDiagnostics().initialized,
        true
      );

      initialized = true;

    }

  );

  if (!ready) {

    adapter?.destroy();

    resolver?.destroy();

    appearance?.destroy();

    return createReport();

  }

  try {

    // ==================================================
    // 03. INITIAL PROVIDER CONTRACT
    // ==================================================

    await test(

      "Media Setup",

      "Isolated media storage is empty",

      async () => {

        equal(
          await media.get("ananel"),
          null
        );

        equal(
          await media.get("milena"),
          null
        );

      }

    );

    for (const scope of [
      "ananel",
      "milena"
    ]) {

      await test(

        "Provider Registration",

        `${scope}: profile provider registered`,

        () => {

          equal(
            resolver.hasProfileProvider(scope),
            true
          );

          equal(

            adapter.getDiagnostics()
              .profiles[scope].registered,

            true

          );

        }

      );

    }

    await test(

      "Provider Registration",

      "Duplicate initialization is safe",

      () => {

        adapter.initialize();

        resolver.initialize();

        equal(
          adapter.getDiagnostics().initialized,
          true
        );

        equal(
          resolver.getState().initialized,
          true
        );

      }

    );

    await test(

      "Provider Registration",

      "Private media provider is initially absent",

      () => {

        equal(
          resolver.hasMediaProvider(),
          false
        );

      }

    );

    await test(

      "Provider Registration",

      "Invalid private media provider rejected",

      async () => {

        await expectError(

          () => resolver.registerMediaProvider({
            id: ""
          }),

          "INVALID_MEDIA_PROVIDER"

        );

      }

    );

    await test(

      "Provider Registration",

      "System cannot register desktop photo provider",

      async () => {

        await expectError(

          () => resolver.registerProfileProvider(

            "system",

            {

              getUserPhoto: async () => null,

              getPlaceholder: async () => null

            }

          ),

          "INVALID_PROFILE_SCOPE"

        );

      }

    );

    // ==================================================
    // 04. GENERATED PHOTO FIXTURES
    // ==================================================

    await test(

      "Photo Fixtures",

      "Generate independent PNG photographs",

      async () => {

        testBlob =
          await createImage("#102E22");

        secondBlob =
          await createImage("#722D38");

        assert(testBlob instanceof Blob);

        assert(secondBlob instanceof Blob);

        equal(testBlob.type, "image/png");

        equal(secondBlob.type, "image/png");

        assert(testBlob.size > 0);

        assert(secondBlob.size > 0);

      }

    );

    // ==================================================
    // 05. REAL PERSONAL PHOTOGRAPHS
    // ==================================================

    await test(

      "Personal Photos",

      "Store Ananel photograph",

      async () => {

        assert(testBlob);

        await media.set(

          testBlob,

          {

            profileId: "ananel",

            caption: "Diagnostic Ananel"

          }

        );

        const record =
          await media.get("ananel");

        assert(record);

        assert(record.blob instanceof Blob);

        equal(record.caption, "Diagnostic Ananel");

        equal(
          await media.get("milena"),
          null
        );

      }

    );

    await test(

      "Personal Photos",

      "Store Milena photograph independently",

      async () => {

        assert(secondBlob);

        await media.set(

          secondBlob,

          {

            profileId: "milena",

            caption: "Diagnostic Milena"

          }

        );

        const a =
          await media.get("ananel");

        const m =
          await media.get("milena");

        assert(a);

        assert(m);

        assert(a.imageId !== m.imageId);

        equal(a.caption, "Diagnostic Ananel");

        equal(m.caption, "Diagnostic Milena");

      }

    );

    await test(

      "Personal Photos",

      "Calendar illustration configured",

      async () => {

        for (const scope of [

          "ananel",

          "milena"

        ]) {

          await appearance.setAppearanceIllustration(

            "christmas",

            scope,

            ASSET

          );

          await appearance
            .setAppearanceIllustrationAutomatic(

              "christmas",

              scope,

              true

            );

          await appearance.activateAppearance(

            scope,

            "christmas"

          );

          equal(

            appearance.getResolution(scope)
              .appearanceId,

            "christmas"

          );

        }

      }

    );

    for (const scope of [

      "ananel",

      "milena"

    ]) {

      await test(

        "Personal Photos",

        `${scope}: personal photograph wins`,

        async () => {

          const stored =
            await media.get(scope);

          const displayed =
            await media.getDisplayedPolaroid(scope);

          equal(displayed.source, "custom");

          equal(
            displayed.imageId,
            stored.imageId
          );

          assert(
            displayed.url.startsWith("blob:")
          );

        }

      );

      await test(

        "Personal Photos",

        `${scope}: resolver provider reads personal photo`,

        async () => {

          const result =
            await resolver.resolvePolaroidIllustration(

              scope,

              {
                mobile: false
              }

            );

          equal(
            result.source,
            "user-photograph"
          );

          equal(result.loaded, true);

          equal(result.verified, true);

          equal(result.ownedObjectURL, true);

          equal(
            result.personalPhotographExists,
            true
          );

          equal(
            result.storedPhotographModified,
            false
          );

          resolver.releaseScope(scope);

        }

      );

    }

    await test(

      "Personal Photos",

      "Appearance preview preserves stored photo",

      async () => {

        const before =
          await media.get("ananel");

        try {

          appearance.startPreview(

            "ananel",

            "new-year"

          );

          const displayed =
            await media.getDisplayedPolaroid(
              "ananel"
            );

          equal(displayed.source, "custom");

          equal(
            displayed.imageId,
            before.imageId
          );

        } finally {

          appearance.clearPreview("ananel");

        }

        const after =
          await media.get("ananel");

        equal(
          after.imageId,
          before.imageId
        );

      }

    );

    // ==================================================
    // 06. ACTUAL ADAPTER PRESENTATION
    // ==================================================

    await test(

      "Media Adapter",

      "Remove only Ananel diagnostic photograph",

      async () => {

        await media.remove({

          profileId: "ananel",

          confirmed: true

        });

        equal(
          await media.get("ananel"),
          null
        );

        assert(
          await media.get("milena")
        );

      }

    );

    await test(

      "Media Adapter",

      "Calendar photograph replaces empty placeholder",

      async () => {

        const displayed =
          await media.getDisplayedPolaroid(
            "ananel"
          );

        equal(
          displayed.source,
          "appearance"
        );

        equal(
          displayed.providerId,
          "calendar-appearance"
        );

        equal(

          displayed.url,

          resolver.resolveAssetURL(ASSET)

        );

        equal(

          await media.get("ananel"),

          null

        );

      }

    );

    await test(

      "Media Adapter",

      "Calendar photograph is not persisted",

      async () => {

        await media.getDisplayedPolaroid(
          "ananel"
        );

        equal(

          await media.get("ananel"),

          null

        );

      }

    );

    await test(

      "Media Adapter",

      "Other profile keeps personal photo",

      async () => {

        const displayed =
          await media.getDisplayedPolaroid(
            "milena"
          );

        equal(displayed.source, "custom");

        equal(
          displayed.caption,
          "Diagnostic Milena"
        );

      }

    );

    await test(

      "Media Adapter",

      "Disabled illustration restores placeholder",

      async () => {

        await appearance.updateScopeSettings(

          "ananel",

          {

            illustration: {

              enabled: false

            }

          }

        );

        const fallback =
          media.getDefaultPolaroid("ananel");

        const displayed =
          await media.getDisplayedPolaroid(
            "ananel"
          );

        equal(
          displayed.url,
          fallback.url
        );

        assert(
          displayed.source !== "appearance"
        );

      }

    );

    await test(

      "Media Adapter",

      "Re-enable calendar photograph",

      async () => {

        await appearance.updateScopeSettings(

          "ananel",

          {

            illustration: {

              enabled: true,

              automatic: true

            }

          }

        );

        const displayed =
          await media.getDisplayedPolaroid(
            "ananel"
          );

        equal(
          displayed.source,
          "appearance"
        );

      }

    );

    await test(

      "Media Adapter",

      "Concurrent presentation requests resolve",

      async () => {

        const values = await Promise.all([

          media.getDisplayedPolaroid("ananel"),

          media.getDisplayedPolaroid("ananel"),

          media.getDisplayedPolaroid("ananel")

        ]);

        assert(

          values.every(item =>

            item.source === "appearance" &&

            item.url === values[0].url

          )

        );

        equal(

          adapter.getDiagnostics()
            .pendingRequests,

          0

        );

      }

    );

    await test(

      "Media Adapter",

      "Refresh invalidates appearance presentation",

      () => {

        const before =
          adapter.getDiagnostics()
            .statistics.invalidations;

        equal(
          adapter.refresh("ananel"),
          true
        );

        assert(

          adapter.getDiagnostics()
            .statistics.invalidations > before

        );

      }

    );

    await test(

      "Media Adapter",

      "Invalid profile refresh rejected",

      () => {

        equal(
          adapter.refresh("system"),
          false
        );

      }

    );

    await test(

      "Media Adapter",

      "New personal photograph regains priority",

      async () => {

        await media.set(

          testBlob,

          {

            profileId: "ananel",

            caption: "Restored diagnostic photo"

          }

        );

        const stored =
          await media.get("ananel");

        const displayed =
          await media.getDisplayedPolaroid(
            "ananel"
          );

        equal(displayed.source, "custom");

        equal(
          displayed.imageId,
          stored.imageId
        );

      }

    );

    // ==================================================
    // 07. PRIVATE MEDIA RESOLUTION
    // ==================================================

    await test(

      "Private Media",

      "Register temporary private media provider",

      () => {

        registerDisposer(

          resolver.registerMediaProvider({

            id: "diagnostic-private-media",

            async resolveBlob({ mediaId }) {

              if (
                mediaId === "diagnostic-first"
              ) {

                return testBlob;

              }

              if (
                mediaId === "diagnostic-second"
              ) {

                return secondBlob;

              }

              return null;

            }

          })

        );

        equal(
          resolver.hasMediaProvider(),
          true
        );

      }

    );

    await test(

      "Private Media",

      "Resolve actual private PNG blob",

      async () => {

        const result =
          await resolveProfile(

            "ananel",

            {

              existingUserPhoto: {

                reference:
                  "media:diagnostic-first"

              }

            }

          );

        equal(
          result.source,
          "user-photograph"
        );

        equal(result.loaded, true);

        equal(result.verified, true);

        equal(result.ownedObjectURL, true);

        equal(result.width, 128);

        equal(result.height, 128);

        assert(
          result.url.startsWith("blob:")
        );

      }

    );

    await test(

      "Private Media",

      "Missing personal photo preserves display",

      async () => {

        const result =
          await resolveProfile(

            "ananel",

            {

              existingUserPhoto: {

                reference:
                  "media:diagnostic-missing"

              }

            }

          );

        equal(

          result.preserveExistingDisplay,

          true

        );

        equal(

          result.personalPhotographExists,

          true

        );

        equal(

          result.reason,

          "personal-photograph-unavailable"

        );

        equal(result.url, null);

      }

    );

    await test(

      "Private Media",

      "Unavailable personal photo is not replaced",

      async () => {

        const preset = (

          await import(
            "../../core/appearance-presets.js"
          )

        ).getAppearancePreset("christmas");

        preset.illustrations.ananel.source =
          ASSET;

        const result =
          await resolveProfile(

            "ananel",

            {

              existingUserPhoto: {

                reference:
                  "media:diagnostic-missing"

              },

              resolution: {

                appearance: preset

              }

            }

          );

        equal(
          result.preserveExistingDisplay,
          true
        );

        assert(
          result.source !== "active-appearance"
        );

      }

    );

    await test(

      "Private Media",

      "Invalid personal image format preserves display",

      async () => {

        const result =
          await resolveProfile(

            "ananel",

            {

              existingUserPhoto: {

                blob: new Blob(

                  ["Invalid image"],

                  {
                    type: "text/plain"
                  }

                )

              }

            }

          );

        equal(

          result.preserveExistingDisplay,

          true

        );

        equal(

          result.personalPhotographExists,

          true

        );

      }

    );

    // ==================================================
    // 08. OBJECT URL OWNERSHIP
    // ==================================================

    await test(

      "Object URLs",

      "Release previous diagnostic results",

      () => {

        resolver.releaseScope("ananel");

        resolver.releaseScope("milena");

        resolver.releaseScope("system");

        equal(
          resolver.getState().ownedObjectURLs,
          0
        );

      }

    );

    let firstResult;
    let secondResult;

    await test(

      "Object URLs",

      "Create managed temporary URL",

      async () => {

        firstResult =
          await resolveProfile(

            "ananel",

            {

              existingUserPhoto: testBlob

            }

          );

        equal(
          firstResult.ownedObjectURL,
          true
        );

        equal(
          resolver.getState().ownedObjectURLs,
          1
        );

      }

    );

    await test(

      "Object URLs",

      "Replacement retains old URL until acknowledgement",

      async () => {

        secondResult =
          await resolveProfile(

            "ananel",

            {

              existingUserPhoto: secondBlob

            }

          );

        assert(
          secondResult.url !== firstResult.url
        );

        equal(
          resolver.getState().ownedObjectURLs,
          2
        );

        equal(
          resolver.getState().retiredObjectURLs,
          1
        );

      }

    );

    await test(

      "Object URLs",

      "Stale acknowledgement rejected",

      () => {

        const result =
          resolver.acknowledgeDisplay(

            "ananel",

            firstResult.requestId

          );

        equal(
          result.acknowledged,
          false
        );

        equal(
          resolver.getState().ownedObjectURLs,
          2
        );

      }

    );

    await test(

      "Object URLs",

      "Current acknowledgement releases retired URL",

      () => {

        const result =
          resolver.acknowledgeDisplay(

            "ananel",

            secondResult.requestId

          );

        equal(
          result.acknowledged,
          true
        );

        equal(result.released, 1);

        equal(
          resolver.getState().ownedObjectURLs,
          1
        );

        equal(
          resolver.getState().retiredObjectURLs,
          0
        );

      }

    );

    await test(

      "Object URLs",

      "Released URL cannot be verified",

      async () => {

        await expectError(

          () => resolver.verifyImageLoad(
            firstResult.url
          ),

          "UNAPPROVED_IMAGE_URL"

        );

      }

    );

    await test(

      "Object URLs",

      "Independent profile URL ownership",

      async () => {

        await resolveProfile(

          "milena",

          {

            existingUserPhoto: testBlob

          }

        );

        equal(
          resolver.getState().ownedObjectURLs,
          2
        );

        resolver.releaseScope("ananel");

        equal(
          resolver.getState().ownedObjectURLs,
          1
        );

        assert(
          resolver.getCurrentIllustration(
            "milena"
          )
        );

      }

    );

    await test(

      "Object URLs",

      "Release all profile URLs",

      () => {

        resolver.releaseScope("milena");

        equal(
          resolver.getState().ownedObjectURLs,
          0
        );

        equal(
          resolver.getState().retiredObjectURLs,
          0
        );

      }

    );

    // ==================================================
    // 09. DISPLAY CONTRACT
    // ==================================================

    await test(

      "Display Contract",

      "Apply verified image to DOM",

      async () => {

        const result =
          await resolveProfile(

            "ananel",

            {

              existingUserPhoto: testBlob

            }

          );

        const image =
          document.createElement("img");

        const applied =
          resolver.applyIllustrationToImage(

            image,

            result,

            {

              alt: "Diagnostic photograph"

            }

          );

        equal(applied.applied, true);

        equal(applied.visible, true);

        equal(image.src, result.url);

        equal(image.hidden, false);

        equal(

          image.alt,

          "Diagnostic photograph"

        );

        resolver.releaseScope("ananel");

      }

    );

    await test(

      "Display Contract",

      "Failed photo resolution preserves existing DOM",

      async () => {

        const good =
          await resolveProfile(

            "ananel",

            {

              existingUserPhoto: testBlob

            }

          );

        const image =
          document.createElement("img");

        resolver.applyIllustrationToImage(

          image,

          good

        );

        const previous = image.src;

        const failed =
          await resolveProfile(

            "ananel",

            {

              existingUserPhoto: {

                reference:
                  "media:diagnostic-missing"

              }

            }

          );

        const result =
          resolver.applyIllustrationToImage(

            image,

            failed

          );

        equal(result.applied, false);

        equal(result.preserved, true);

        equal(image.src, previous);

        resolver.releaseScope("ananel");

      }

    );

    await test(

      "Display Contract",

      "Stale image cannot replace current image",

      async () => {

        const first =
          await resolveProfile(

            "ananel",

            {
              existingUserPhoto: testBlob
            }

          );

        const second =
          await resolveProfile(

            "ananel",

            {
              existingUserPhoto: secondBlob
            }

          );

        const image =
          document.createElement("img");

        resolver.applyIllustrationToImage(

          image,

          second

        );

        const result =
          resolver.applyIllustrationToImage(

            image,

            first

          );

        equal(result.applied, false);

        equal(result.preserved, true);

        equal(image.src, second.url);

        resolver.releaseScope("ananel");

      }

    );

    // ==================================================
    // 10. REQUEST CANCELLATION
    // ==================================================

    await test(

      "Request Lifecycle",

      "Already aborted request rejected",

      async () => {

        const controller =
          new AbortController();

        controller.abort();

        await expectError(

          () => resolveProfile(

            "ananel",

            {

              existingUserPhoto: testBlob,

              signal: controller.signal

            }

          ),

          "REQUEST_CANCELLED"

        );

        equal(

          resolver.getState().pendingRequests,

          0

        );

      }

    );

    await test(

      "Request Lifecycle",

      "New request cancels older private media request",

      async () => {

        const entered = deferred();

        const release = deferred();

        const unregister =
          resolver.registerMediaProvider({

            id: "diagnostic-delayed-provider",

            async resolveBlob({ mediaId }) {

              if (
                mediaId === "diagnostic-delayed"
              ) {

                entered.resolve();

                await release.promise;

                return testBlob;

              }

              return secondBlob;

            }

          });

        try {

          const older =
            resolveProfile(

              "ananel",

              {

                existingUserPhoto: {

                  reference:
                    "media:diagnostic-delayed"

                }

              }

            ).then(

              value => ({
                value
              }),

              error => ({
                error
              })

            );

          await entered.promise;

          const newer =
            await resolveProfile(

              "ananel",

              {

                existingUserPhoto: secondBlob

              }

            );

          release.resolve();

          const oldOutcome =
            await older;

          equal(

            oldOutcome.error?.code,

            "REQUEST_CANCELLED"

          );

          equal(

            resolver.getCurrentIllustration(
              "ananel"
            ).requestId,

            newer.requestId

          );

          equal(

            resolver.getState().pendingRequests,

            0

          );

        } finally {

          release.resolve();

          unregister();

          resolver.releaseScope("ananel");

        }

      }

    );

    await test(

      "Request Lifecycle",

      "Scope release cancels pending resolution",

      async () => {

        const entered = deferred();

        const release = deferred();

        const unregister =
          resolver.registerMediaProvider({

            id: "diagnostic-release-provider",

            async resolveBlob() {

              entered.resolve();

              await release.promise;

              return testBlob;

            }

          });

        try {

          const pending =
            resolveProfile(

              "ananel",

              {

                existingUserPhoto: {

                  reference:
                    "media:diagnostic-release"

                }

              }

            ).then(

              value => ({
                value
              }),

              error => ({
                error
              })

            );

          await entered.promise;

          resolver.releaseScope("ananel");

          release.resolve();

          const result =
            await pending;

          equal(

            result.error?.code,

            "REQUEST_CANCELLED"

          );

          equal(

            resolver.getCurrentIllustration(
              "ananel"
            ),

            null

          );

          equal(

            resolver.getState().pendingRequests,

            0

          );

        } finally {

          release.resolve();

          unregister();

        }

      }

    );

    await test(

      "Request Lifecycle",

      "Mobile system does not request private media",

      async () => {

        let requests = 0;

        const unregister =
          resolver.registerMediaProvider({

            id: "diagnostic-mobile-provider",

            async resolveBlob() {

              requests++;

              return testBlob;

            }

          });

        try {

          const result =
            await resolver.resolveSystemIllustration({

              mobile: true,

              settings: {

                illustration: {

                  enabled: true,

                  userSource:
                    "media:diagnostic-mobile"

                }

              },

              resolution: {

                appearance: null

              }

            });

          equal(result.visible, false);

          equal(result.source, "hidden");

          equal(result.reason, "mobile-hidden");

          equal(requests, 0);

        } finally {

          unregister();

          resolver.releaseScope("system");

        }

      }

    );

    // ==================================================
    // 11. PROFILE SWITCHING
    // ==================================================

    await test(

      "Profile Integration",

      "Profile switching preserves both photographs",

      async () => {

        const aBefore =
          await media.get("ananel");

        const mBefore =
          await media.get("milena");

        await profiles.setActiveProfile(
          "milena"
        );

        await profiles.setActiveProfile(
          "ananel"
        );

        const aAfter =
          await media.get("ananel");

        const mAfter =
          await media.get("milena");

        equal(
          aAfter.imageId,
          aBefore.imageId
        );

        equal(
          mAfter.imageId,
          mBefore.imageId
        );

      }

    );

    await test(

      "Profile Integration",

      "Caption change does not invalidate calendar media",

      async () => {

        const before =
          adapter.getDiagnostics()
            .statistics.invalidations;

        await media.updateCaption(

          "Updated diagnostic caption",

          "ananel"

        );

        equal(

          adapter.getDiagnostics()
            .statistics.invalidations,

          before

        );

        equal(

          (await media.get("ananel")).caption,

          "Updated diagnostic caption"

        );

      }

    );

    // ==================================================
    // 12. ADAPTER CLEANUP
    // ==================================================

    await test(

      "Adapter Lifecycle",

      "Destroy adapter unregisters profile providers",

      () => {

        adapter.destroy();

        equal(

          adapter.getDiagnostics().initialized,

          false

        );

        equal(

          resolver.hasProfileProvider("ananel"),

          false

        );

        equal(

          resolver.hasProfileProvider("milena"),

          false

        );

        equal(

          adapter.getDiagnostics().pendingRequests,

          0

        );

      }

    );

    await test(

      "Adapter Lifecycle",

      "Personal photos survive adapter destruction",

      async () => {

        const a =
          await media.getDisplayedPolaroid(
            "ananel"
          );

        const m =
          await media.getDisplayedPolaroid(
            "milena"
          );

        equal(a.source, "custom");

        equal(m.source, "custom");

      }

    );

    await test(

      "Adapter Lifecycle",

      "Adapter can initialize again",

      () => {

        adapter.initialize();

        equal(

          adapter.getDiagnostics().initialized,

          true

        );

        equal(

          resolver.hasProfileProvider("ananel"),

          true

        );

        equal(

          resolver.hasProfileProvider("milena"),

          true

        );

      }

    );

    await test(

      "Media Consistency",

      "All diagnostic operations completed",

      () => {

        equal(

          resolver.getState().pendingRequests,

          0

        );

        equal(

          adapter.getDiagnostics().pendingRequests,

          0

        );

      }

    );

    await test(

      "Media Consistency",

      "Stored photographs remain independent",

      async () => {

        const a =
          await media.get("ananel");

        const m =
          await media.get("milena");

        assert(a);

        assert(m);

        assert(a.imageId !== m.imageId);

        equal(
          a.caption,
          "Updated diagnostic caption"
        );

        equal(
          m.caption,
          "Diagnostic Milena"
        );

      }

    );

  } catch (error) {

    results.push({

      group: "Media Runtime",

      name: "Unexpected diagnostic interruption",

      status: "FAIL",

      error: error.message || String(error),

      duration: 0

    });

  } finally {

    // ==================================================
    // 13. SAFE CLEANUP
    // ==================================================

    await test(

      "Media Cleanup",

      "Destroy diagnostic adapter",

      () => {

        adapter.destroy();

        equal(

          adapter.getDiagnostics().initialized,

          false

        );

      }

    );

    await test(

      "Media Cleanup",

      "Release resolver resources",

      () => {

        resolver.destroy();

        equal(

          resolver.getState().initialized,

          false

        );

        equal(

          resolver.getState().ownedObjectURLs,

          0

        );

        equal(

          resolver.getState().retiredObjectURLs,

          0

        );

        equal(

          resolver.getState().pendingRequests,

          0

        );

      }

    );

    await test(

      "Media Cleanup",

      "Remove temporary provider registrations",

      () => {

        while (disposers.length) {

          const dispose = disposers.pop();

          dispose();

        }

        equal(

          resolver.hasMediaProvider(),

          false

        );

      }

    );

    await test(

      "Media Cleanup",

      "Delete diagnostic photographs",

      async () => {

        for (const scope of [

          "ananel",

          "milena"

        ]) {

          if (await media.get(scope)) {

            await media.remove({

              profileId: scope,

              confirmed: true

            });

          }

          equal(
            await media.get(scope),
            null
          );

        }

      }

    );

    await test(

      "Media Cleanup",

      "Destroy appearance controller",

      () => {

        appearance.destroy();

        equal(

          appearance.getState().initialized,

          false

        );

      }

    );

    await test(

      "Media Cleanup",

      "Remove isolated local storage records",

      () => {

        assert(

          /^dual-test-appearance-media-[a-f0-9-]+$/
            .test(namespace)

        );

        for (const key of getDiagnosticKeys()) {

          localStorage.removeItem(key);

        }

        equal(
          getDiagnosticKeys().length,
          0
        );

      }

    );

  }

  return createReport();

}

export default runAppearanceMediaTests;
