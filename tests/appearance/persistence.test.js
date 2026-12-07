
// ==================================================
// DUAL. — Appearance Persistence Diagnostics
// Foundation 01.8
// Version: 1.0.0
// ==================================================

export async function runAppearancePersistenceTests() {

  const results = [];
  const startedAt = performance.now();

  const namespace =
    `dual-test-calendar-appearance-${crypto.randomUUID()}`;

  let appearance = null;
  let storage = null;

  let collectionId = null;
  let appearanceId = null;
  let duplicateId = null;
  let importedId = null;

  let exported = null;
  let initialized = false;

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

  function canonicalize(value) {

    if (Array.isArray(value)) {

      return value.map(canonicalize);

    }

    if (
      value !== null &&
      typeof value === "object"
    ) {

      return Object.fromEntries(

        Object.keys(value)
          .sort()
          .map(key => [
            key,
            canonicalize(value[key])
          ])

      );

    }

    return value;

  }

  function deepEqual(actual, expected) {

    equal(

      JSON.stringify(canonicalize(actual)),

      JSON.stringify(canonicalize(expected))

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

      suite: "DUAL Appearance Persistence",

      foundation: "01.8",

      version: "1.0.0",

      timestamp: new Date().toISOString(),

      duration: performance.now() - startedAt,

      namespace,

      total: results.length,

      passed,

      failed,

      valid:
        initialized &&
        results.length > 0 &&
        failed === 0,

      coverage: {

        isolatedStorage: initialized,

        persistence: initialized,

        appearanceCRUD: initialized,

        collectionCRUD: initialized,

        manualActivation: initialized,

        scopeSettings: initialized,

        previewProtection: initialized,

        importExport: initialized,

        controllerReinitialization: initialized,

        actualPageReload: false,

        initializedMediaAdapter: false,

        idleMonitor: false

      },

      results

    };

  }

  // ==================================================
  // 02. SAFE STORAGE
  // ==================================================

  function isDiagnosticKey(key) {

    return (

      key === namespace ||

      key.startsWith(`${namespace}:`) ||

      key.startsWith(`${namespace}.`)

    );

  }

  function getDiagnosticKeys() {

    const keys = [];

    for (
      let index = 0;
      index < localStorage.length;
      index++
    ) {

      const key = localStorage.key(index);

      if (
        key &&
        isDiagnosticKey(key)
      ) {

        keys.push(key);

      }

    }

    return keys;

  }

  function cleanup() {

    assert(

      /^dual-test-calendar-appearance-[a-f0-9-]+$/
        .test(namespace),

      "Unsafe diagnostic namespace."

    );

    const keys = getDiagnosticKeys();

    for (const key of keys) {

      localStorage.removeItem(key);

    }

    return keys.length;

  }

  async function readStoredAppearance() {

    return storage.readRecord(

      appearance.storageKey,

      {

        scope: "system",

        provider: "local"

      }

    );

  }

  async function assertStorageUnchanged(action) {

    const before =
      await readStoredAppearance();

    await action();

    const after =
      await readStoredAppearance();

    deepEqual(after, before);

  }

  // ==================================================
  // 03. ISOLATED INITIALIZATION
  // ==================================================

  const ready = await test(

    "Persistence Setup",

    "Initialize isolated appearance controller",

    async () => {

      assert(

        location.pathname.endsWith(
          "/tests/appearance/persistence.html"
        ),

        "Persistence tests require a dedicated page."

      );

      const configModule =
        await import("../../core/config.js");

      const config = configModule.CONFIG;

      config.storage.local.namespace =
        namespace;

      equal(

        config.storage.local.namespace,

        namespace

      );

      const storageModule =
        await import("../../core/storage.js");

      storage = storageModule.storage;

      const status =
        await storage.getStorageStatus();

      equal(

        status.namespace,

        namespace,

        "Storage namespace isolation failed."

      );

      equal(
        getDiagnosticKeys().length,
        0
      );

      appearance = (

        await import(
          "../../core/session-appearance.js"
        )

      ).default;

      equal(

        appearance.getState().initialized,

        false,

        "Appearance controller was already initialized."

      );

      await appearance.initialize();

      equal(

        appearance.getState().initialized,

        true

      );

      initialized = true;

    }

  );

  if (!ready) {

    appearance?.destroy();

    return createReport();

  }

  try {

    // ==================================================
    // 04. INITIAL DATA
    // ==================================================

    await test(

      "Initial Data",

      "19 initial appearances",

      () => {

        equal(

          appearance.getAppearances().length,

          19

        );

      }

    );

    await test(

      "Initial Data",

      "5 initial collections",

      () => {

        equal(

          appearance.getCollections().length,

          5

        );

      }

    );

    await test(

      "Initial Data",

      "System default appearance",

      () => {

        equal(

          appearance.getScopeSettings("system")
            .baseAppearanceId,

          "coffee"

        );

      }

    );

    await test(

      "Initial Data",

      "Independent desktop defaults",

      () => {

        equal(

          appearance.getScopeSettings("ananel")
            .baseAppearanceId,

          null

        );

        equal(

          appearance.getScopeSettings("milena")
            .baseAppearanceId,

          null

        );

      }

    );

    await test(

      "Initial Data",

      "Default Hogwarts availability",

      () => {

        equal(

          appearance.getScopeSettings("system")
            .collectionAvailability.hogwarts,

          true

        );

        equal(

          appearance.getScopeSettings("ananel")
            .collectionAvailability.hogwarts,

          true

        );

        equal(

          appearance.getScopeSettings("milena")
            .collectionAvailability.hogwarts,

          false

        );

      }

    );

    await test(

      "Initial Data",

      "Initial record persisted",

      async () => {

        const record =
          await readStoredAppearance();

        assert(record);

        assert(record.data);

        assert(record.revision > 0);

        equal(record.scope, "system");

      }

    );

    await test(

      "Initial Data",

      "Returned scope settings are independent copies",

      () => {

        const original =
          appearance.getScopeSettings("ananel");

        const copy =
          appearance.getScopeSettings("ananel");

        copy.collectionAvailability.hogwarts =
          false;

        deepEqual(

          appearance.getScopeSettings("ananel"),

          original

        );

      }

    );

    // ==================================================
    // 05. COLLECTION MANAGEMENT
    // ==================================================

    await test(

      "Collections",

      "Create custom collection",

      async () => {

        await appearance.createCollection({

          name: "Diagnostic Collection",

          description:
            "Temporary diagnostic collection."

        });

        const collection =
          appearance.getCollections().find(
            item =>
              item.name === "Diagnostic Collection"
          );

        assert(collection);

        collectionId = collection.id;

        equal(collection.origin, "user");

        equal(collection.removable, true);

      }

    );

    await test(

      "Collections",

      "Rename custom collection",

      async () => {

        assert(collectionId);

        await appearance.updateCollection(

          collectionId,

          {
            name: "Diagnostic Updated"
          }

        );

        equal(

          appearance.getCollection(collectionId)
            .name,

          "Diagnostic Updated"

        );

      }

    );

    await test(

      "Collections",

      "Disable collection without deletion",

      async () => {

        await appearance.setCollectionEnabled(

          collectionId,

          false

        );

        equal(

          appearance.getCollection(collectionId)
            .enabled,

          false

        );

      }

    );

    await test(

      "Collections",

      "Enable collection again",

      async () => {

        await appearance.setCollectionEnabled(

          collectionId,

          true

        );

        equal(

          appearance.getCollection(collectionId)
            .enabled,

          true

        );

      }

    );

    // ==================================================
    // 06. APPEARANCE MANAGEMENT
    // ==================================================

    await test(

      "Appearances",

      "Appearance name is mandatory",

      async () => {

        await assertStorageUnchanged(async () => {

          await expectError(() =>

            appearance.createAppearance({

              name: "",

              collectionId: "custom"

            })

          );

        });

      }

    );

    await test(

      "Appearances",

      "Appearance collection is mandatory",

      async () => {

        await assertStorageUnchanged(async () => {

          await expectError(

            () => appearance.createAppearance({

              name: "Invalid Diagnostic"

            }),

            "COLLECTION_REQUIRED"

          );

        });

      }

    );

    await test(

      "Appearances",

      "Unknown collection rejected",

      async () => {

        await assertStorageUnchanged(async () => {

          await expectError(() =>

            appearance.createAppearance({

              name: "Invalid Diagnostic",

              collectionId:
                "unknown-diagnostic-collection"

            })

          );

        });

      }

    );

    await test(

      "Appearances",

      "Create custom appearance",

      async () => {

        assert(collectionId);

        await appearance.createAppearance({

          name: "Diagnostic Appearance",

          collectionId,

          palette: {

            accent: "#426B50"

          }

        });

        const created =
          appearance.getAppearances().find(
            item =>
              item.name === "Diagnostic Appearance"
          );

        assert(created);

        appearanceId = created.id;

        equal(created.origin, "user");

        equal(created.collectionId, collectionId);

        equal(created.removable, true);

        equal(

          created.palette.accent,

          "#426B50"

        );

        equal(

          created.activation.automaticEnabled,

          false

        );

      }

    );

    await test(

      "Appearances",

      "Update appearance name and palette",

      async () => {

        assert(appearanceId);

        await appearance.updateAppearance(

          appearanceId,

          {

            name: "Diagnostic Edited",

            palette: {

              accent: "#722D38"

            }

          }

        );

        const updated =
          appearance.getAppearance(appearanceId);

        equal(updated.name, "Diagnostic Edited");

        equal(

          updated.palette.accent,

          "#722D38"

        );

      }

    );

    await test(

      "Appearances",

      "Partial palette update preserves other colors",

      async () => {

        const before =
          appearance.getAppearance(appearanceId);

        await appearance.updateAppearance(

          appearanceId,

          {

            palette: {

              muted: "#665544"

            }

          }

        );

        const after =
          appearance.getAppearance(appearanceId);

        equal(after.palette.muted, "#665544");

        equal(

          after.palette.accent,

          before.palette.accent

        );

        equal(

          after.palette.background,

          before.palette.background

        );

      }

    );

    await test(

      "Appearances",

      "Duplicate appearance",

      async () => {

        await appearance.duplicateAppearance(

          appearanceId,

          {

            name: "Diagnostic Duplicate",

            collectionId: "custom"

          }

        );

        const duplicate =
          appearance.getAppearances().find(
            item =>
              item.name === "Diagnostic Duplicate"
          );

        assert(duplicate);

        duplicateId = duplicate.id;

        assert(duplicateId !== appearanceId);

        equal(

          duplicate.collectionId,

          "custom"

        );

        deepEqual(

          duplicate.palette,

          appearance.getAppearance(appearanceId)
            .palette

        );

      }

    );

    await test(

      "Appearances",

      "Duplicate edits preserve original",

      async () => {

        const before =
          appearance.getAppearance(appearanceId);

        await appearance.updateAppearance(

          duplicateId,

          {

            palette: {

              accent: "#005533"

            }

          }

        );

        deepEqual(

          appearance.getAppearance(appearanceId),

          before

        );

        equal(

          appearance.getAppearance(duplicateId)
            .palette.accent,

          "#005533"

        );

      }

    );

    await test(

      "Appearances",

      "Move appearance between collections",

      async () => {

        await appearance.moveAppearance(

          duplicateId,

          collectionId

        );

        equal(

          appearance.getAppearance(duplicateId)
            .collectionId,

          collectionId

        );

        await appearance.moveAppearance(

          duplicateId,

          "custom"

        );

        equal(

          appearance.getAppearance(duplicateId)
            .collectionId,

          "custom"

        );

      }

    );

    await test(

      "Appearances",

      "Disable appearance without deleting it",

      async () => {

        await appearance.setAppearanceEnabled(

          duplicateId,

          false

        );

        equal(

          appearance.getAppearance(duplicateId)
            .enabled,

          false

        );

      }

    );

    await test(

      "Appearances",

      "Enable disabled appearance",

      async () => {

        await appearance.setAppearanceEnabled(

          duplicateId,

          true

        );

        equal(

          appearance.getAppearance(duplicateId)
            .enabled,

          true

        );

      }

    );

    // ==================================================
    // 07. MANUAL ACTIVATION
    // ==================================================

    await test(

      "Activation",

      "Activate system appearance",

      async () => {

        await appearance.activateAppearance(

          "system",

          appearanceId

        );

        const settings =
          appearance.getScopeSettings("system");

        equal(settings.mode, "manual");

        equal(

          settings.manualAppearanceId,

          appearanceId

        );

        equal(

          appearance.getResolution("system")
            .appearanceId,

          appearanceId

        );

      }

    );

    await test(

      "Activation",

      "Activate independent profile appearances",

      async () => {

        await appearance.activateAppearance(

          "ananel",

          "sage"

        );

        await appearance.activateAppearance(

          "milena",

          "dusty-rose"

        );

        equal(

          appearance.getResolution("system")
            .appearanceId,

          appearanceId

        );

        equal(

          appearance.getResolution("ananel")
            .appearanceId,

          "sage"

        );

        equal(

          appearance.getResolution("milena")
            .appearanceId,

          "dusty-rose"

        );

      }

    );

    await test(

      "Activation",

      "Changing one scope preserves other scopes",

      async () => {

        const system =
          appearance.getScopeSettings("system");

        const milena =
          appearance.getScopeSettings("milena");

        await appearance.activateAppearance(

          "ananel",

          "ivory"

        );

        deepEqual(

          appearance.getScopeSettings("system"),

          system

        );

        deepEqual(

          appearance.getScopeSettings("milena"),

          milena

        );

      }

    );

    await test(

      "Activation",

      "Manual activation overrides holidays",

      () => {

        const resolution =
          appearance.resolveForDate(

            "system",

            "2027-12-25"

          );

        equal(

          resolution.appearanceId,

          appearanceId

        );

        equal(resolution.source, "manual");

      }

    );

    await test(

      "Activation",

      "Return to automatic mode",

      async () => {

        await appearance.activateAutomaticMode(

          "system"

        );

        const settings =
          appearance.getScopeSettings("system");

        equal(settings.mode, "auto");

        equal(settings.manualAppearanceId, null);

        equal(

          appearance.resolveForDate(

            "system",

            "2027-12-25"

          ).appearanceId,

          "christmas"

        );

      }

    );

    // ==================================================
    // 08. SCOPE AVAILABILITY
    // ==================================================

    await test(

      "Scopes",

      "Hogwarts remains disabled for Milena",

      async () => {

        await appearance.activateAutomaticMode(

          "milena"

        );

        equal(

          appearance.resolveForDate(

            "milena",

            "2027-04-07"

          ).appearanceId,

          "spring"

        );

      }

    );

    await test(

      "Scopes",

      "Enable Hogwarts for Milena independently",

      async () => {

        const system =
          appearance.getScopeSettings("system");

        await appearance.setCollectionAvailability(

          "milena",

          "hogwarts",

          true

        );

        equal(

          appearance.resolveForDate(

            "milena",

            "2027-04-07"

          ).appearanceId,

          "slytherin-day"

        );

        deepEqual(

          appearance.getScopeSettings("system"),

          system

        );

      }

    );

    await test(

      "Scopes",

      "Disable individual appearance for one scope",

      async () => {

        await appearance.setAppearanceAvailability(

          "milena",

          "slytherin-day",

          false

        );

        equal(

          appearance.resolveForDate(

            "milena",

            "2027-04-07"

          ).appearanceId,

          "spring"

        );

        equal(

          appearance.resolveForDate(

            "system",

            "2027-04-07"

          ).appearanceId,

          "slytherin-day"

        );

      }

    );

    await test(

      "Scopes",

      "Disable entire scope",

      async () => {

        await appearance.setScopeEnabled(

          "milena",

          false

        );

        const resolution =
          appearance.resolveForDate(

            "milena",

            "2027-12-25"

          );

        equal(resolution.appearanceId, null);

        equal(resolution.source, "disabled");

      }

    );

    await test(

      "Scopes",

      "Restore disabled scope",

      async () => {

        await appearance.setScopeEnabled(

          "milena",

          true

        );

        equal(

          appearance.resolveForDate(

            "milena",

            "2027-12-25"

          ).appearanceId,

          "christmas"

        );

      }

    );

    // ==================================================
    // 09. CALENDAR RULE PERSISTENCE
    // ==================================================

    await test(

      "Stored Schedule",

      "Save custom annual rule",

      async () => {

        await appearance.setScheduleRules(

          appearanceId,

          [

            {

              type: "annual-date",

              date: "07-15",

              priority: 300

            }

          ]

        );

        const value =
          appearance.getAppearance(appearanceId);

        equal(

          value.activation.automaticEnabled,

          true

        );

        equal(

          value.activation.rules[0].date,

          "07-15"

        );

      }

    );

    await test(

      "Stored Schedule",

      "Custom rule overrides season",

      () => {

        equal(

          appearance.resolveForDate(

            "system",

            "2027-07-15"

          ).appearanceId,

          appearanceId

        );

      }

    );

    await test(

      "Stored Schedule",

      "Custom rule does not affect adjacent dates",

      () => {

        equal(

          appearance.resolveForDate(

            "system",

            "2027-07-14"

          ).appearanceId,

          "summer"

        );

        equal(

          appearance.resolveForDate(

            "system",

            "2027-07-16"

          ).appearanceId,

          "summer"

        );

      }

    );

    await test(

      "Stored Schedule",

      "Disable automatic activation",

      async () => {

        await appearance.setAutomaticActivation(

          appearanceId,

          false

        );

        equal(

          appearance.resolveForDate(

            "system",

            "2027-07-15"

          ).appearanceId,

          "summer"

        );

      }

    );

    await test(

      "Stored Schedule",

      "Restore automatic activation",

      async () => {

        await appearance.setAutomaticActivation(

          appearanceId,

          true

        );

        equal(

          appearance.resolveForDate(

            "system",

            "2027-07-15"

          ).appearanceId,

          appearanceId

        );

      }

    );

    // ==================================================
    // 10. PREVIEW PROTECTION
    // ==================================================

    await test(

      "Preview",

      "Preview does not modify storage",

      async () => {

        await appearance.activateAppearance(

          "system",

          "coffee"

        );

        await assertStorageUnchanged(async () => {

          try {

            appearance.startPreview(

              "system",

              "new-year"

            );

            equal(

              appearance.getResolution(

                "system",

                { includePreview: true }

              ).appearanceId,

              "new-year"

            );

            equal(

              appearance.getResolution(

                "system",

                { includePreview: false }

              ).appearanceId,

              "coffee"

            );

          } finally {

            appearance.clearPreview("system");

          }

        });

      }

    );

    await test(

      "Preview",

      "Preview does not change other scopes",

      () => {

        const before =
          appearance.getResolution("ananel");

        try {

          appearance.startPreview(

            "system",

            "winter"

          );

          deepEqual(

            appearance.getResolution("ananel"),

            before

          );

        } finally {

          appearance.clearPreview("system");

        }

      }

    );

    await test(

      "Preview",

      "Clear preview restores saved appearance",

      () => {

        appearance.startPreview(

          "system",

          "christmas"

        );

        appearance.clearPreview("system");

        equal(

          appearance.getResolution("system")
            .appearanceId,

          "coffee"

        );

      }

    );

    // ==================================================
    // 11. POLAROID SETTINGS
    // ==================================================

    await test(

      "Stored Polaroid",

      "Save custom caption and icon",

      async () => {

        await appearance.setAppearancePolaroid(

          appearanceId,

          {

            text: "Diagnostic polaroid",

            iconId: "snowflake"

          }

        );

        const value =
          appearance.getAppearance(appearanceId)
            .polaroid;

        equal(

          value.text,

          "Diagnostic polaroid"

        );

        equal(

          value.iconId,

          "snowflake"

        );

      }

    );

    await test(

      "Stored Polaroid",

      "Year remains dynamic",

      () => {

        const value =
          appearance.getAppearance(appearanceId)
            .polaroid;

        equal(value.yearMode, "calendar");

        assert(

          !Object.hasOwn(value, "year"),

          "Calendar year must not be persisted."

        );

      }

    );

    await test(

      "Stored Polaroid",

      "Caption changes preserve appearance palette",

      async () => {

        const before =
          appearance.getAppearance(appearanceId)
            .palette;

        await appearance.setAppearancePolaroid(

          appearanceId,

          {

            text: "Diagnostic updated caption"

          }

        );

        deepEqual(

          appearance.getAppearance(appearanceId)
            .palette,

          before

        );

      }

    );

    // ==================================================
    // 12. IMPORT AND EXPORT
    // ==================================================

    await test(

      "Import Export",

      "Export appearance",

      () => {

        exported =
          appearance.exportAppearance(appearanceId);

        assert(exported);

        equal(exported.type, "single-appearance");

        equal(

          exported.appearance.id,

          appearanceId

        );

        equal(

          exported.binaryMediaIncluded,

          false

        );

        equal(

          exported.personalPhotographsIncluded,

          false

        );

      }

    );

    await test(

      "Import Export",

      "Export is valid JSON",

      () => {

        assert(exported);

        const serialized =
          JSON.stringify(exported);

        const validation =
          appearance.validateAppearanceImport(
            serialized
          );

        equal(validation.valid, true);

      }

    );

    await test(

      "Import Export",

      "Invalid JSON rejected",

      () => {

        const result =
          appearance.validateAppearanceImport(
            "{invalid json"
          );

        equal(result.valid, false);

      }

    );

    await test(

      "Import Export",

      "Unknown import format rejected",

      () => {

        const result =
          appearance.validateAppearanceImport({

            format: "unknown-format",

            version: 999

          });

        equal(result.valid, false);

      }

    );

    await test(

      "Import Export",

      "Import validation does not write storage",

      async () => {

        await assertStorageUnchanged(() => {

          appearance.validateAppearanceImport(
            exported
          );

        });

      }

    );

    await test(

      "Import Export",

      "Import requires explicit name",

      async () => {

        await assertStorageUnchanged(async () => {

          await expectError(() =>

            appearance.importAppearance(

              exported,

              {

                collectionId: "custom"

              }

            )

          );

        });

      }

    );

    await test(

      "Import Export",

      "Import requires explicit collection",

      async () => {

        await assertStorageUnchanged(async () => {

          await expectError(() =>

            appearance.importAppearance(

              exported,

              {

                name: "Invalid Import"

              }

            )

          );

        });

      }

    );

    await test(

      "Import Export",

      "Import creates an independent appearance",

      async () => {

        await appearance.importAppearance(

          exported,

          {

            name: "Diagnostic Imported",

            collectionId: "custom"

          }

        );

        const imported =
          appearance.getAppearances().find(
            item =>
              item.name === "Diagnostic Imported"
          );

        assert(imported);

        importedId = imported.id;

        assert(importedId !== appearanceId);

        equal(imported.origin, "user");

        equal(imported.collectionId, "custom");

        deepEqual(

          imported.palette,

          exported.appearance.palette

        );

        equal(

          imported.activation.automaticEnabled,

          false

        );

      }

    );

    await test(

      "Import Export",

      "Export strips private media references",

      async () => {

        await appearance.setAppearanceIllustration(

          appearanceId,

          "system",

          "media:diagnostic-private-photo"

        );

        const value =
          appearance.exportAppearance(appearanceId);

        equal(

          value.appearance.illustrations.system.source,

          null

        );

        equal(

          appearance.getAppearance(appearanceId)
            .illustrations.system.source,

          "media:diagnostic-private-photo"

        );

      }

    );

    // ==================================================
    // 13. BUILTIN PROTECTION
    // ==================================================

    await test(

      "Builtin Protection",

      "Builtin appearance deletion rejected",

      async () => {

        await assertStorageUnchanged(async () => {

          await expectError(() =>

            appearance.deleteAppearance(

              "coffee",

              { confirmed: true }

            )

          );

        });

        assert(

          appearance.getAppearance("coffee")

        );

      }

    );

    await test(

      "Builtin Protection",

      "Builtin collection deletion rejected",

      async () => {

        await assertStorageUnchanged(async () => {

          await expectError(() =>

            appearance.deleteCollection(

              "basic",

              { confirmed: true }

            )

          );

        });

        assert(

          appearance.getCollection("basic")

        );

      }

    );

    await test(

      "Builtin Protection",

      "Builtin appearance customization",

      async () => {

        await appearance.updateAppearance(

          "coffee",

          {

            palette: {

              accent: "#005533"

            }

          }

        );

        equal(

          appearance.getAppearance("coffee")
            .palette.accent,

          "#005533"

        );

      }

    );

    await test(

      "Builtin Protection",

      "Builtin appearance reset",

      async () => {

        await appearance.resetAppearance(

          "coffee",

          { confirmed: true }

        );

        equal(

          appearance.getAppearance("coffee")
            .palette.accent,

          "#722D38"

        );

      }

    );

    // ==================================================
    // 14. DELETION PROTECTION
    // ==================================================

    await test(

      "Deletion",

      "Appearance deletion requires confirmation",

      async () => {

        await assertStorageUnchanged(async () => {

          await expectError(() =>

            appearance.deleteAppearance(
              duplicateId
            )

          );

        });

        assert(

          appearance.getAppearance(duplicateId)

        );

      }

    );

    await test(

      "Deletion",

      "Delete confirmed custom appearance",

      async () => {

        await appearance.deleteAppearance(

          duplicateId,

          { confirmed: true }

        );

        equal(

          appearance.getAppearance(duplicateId),

          null

        );

        assert(

          appearance.getAppearance(appearanceId)

        );

      }

    );

    await test(

      "Deletion",

      "Delete seed appearance",

      async () => {

        await appearance.deleteAppearance(

          "ravenclaw-day",

          { confirmed: true }

        );

        equal(

          appearance.getAppearance("ravenclaw-day"),

          null

        );

      }

    );

    // ==================================================
    // 15. CONTROLLER REINITIALIZATION
    // ==================================================

    let expectedAppearances = null;
    let expectedCollections = null;
    let expectedScopes = null;

    await test(

      "Reinitialization",

      "Prepare persisted appearance state",

      async () => {

        await appearance.activateAppearance(

          "system",

          appearanceId

        );

        expectedAppearances =
          appearance.getAppearances();

        expectedCollections =
          appearance.getCollections();

        expectedScopes = Object.fromEntries(

          ["system", "ananel", "milena"].map(
            scope => [

              scope,

              appearance.getScopeSettings(scope)

            ]
          )

        );

        assert(

          await readStoredAppearance()

        );

      }

    );

    await test(

      "Reinitialization",

      "Destroy runtime controller",

      () => {

        appearance.destroy();

        equal(

          appearance.getState().initialized,

          false

        );

      }

    );

    const restored = await test(

      "Reinitialization",

      "Initialize controller from storage",

      async () => {

        await appearance.initialize();

        equal(

          appearance.getState().initialized,

          true

        );

      }

    );

    if (!restored) {

      throw new Error(
        "Controller reinitialization failed."
      );

    }

    await test(

      "Reinitialization",

      "Restore all saved appearances",

      () => {

        assert(expectedAppearances);

        deepEqual(

          appearance.getAppearances(),

          expectedAppearances

        );

      }

    );

    await test(

      "Reinitialization",

      "Restore all saved collections",

      () => {

        assert(expectedCollections);

        deepEqual(

          appearance.getCollections(),

          expectedCollections

        );

      }

    );

    for (const scope of [

      "system",

      "ananel",

      "milena"

    ]) {

      await test(

        "Reinitialization",

        `${scope}: restore scope settings`,

        () => {

          assert(expectedScopes);

          deepEqual(

            appearance.getScopeSettings(scope),

            expectedScopes[scope]

          );

        }

      );

    }

    await test(

      "Reinitialization",

      "Restore manual activation",

      () => {

        equal(

          appearance.getResolution("system")
            .appearanceId,

          appearanceId

        );

      }

    );

    await test(

      "Reinitialization",

      "Deleted user appearance remains deleted",

      () => {

        equal(

          appearance.getAppearance(duplicateId),

          null

        );

      }

    );

    await test(

      "Reinitialization",

      "Deleted seed does not return automatically",

      () => {

        equal(

          appearance.getAppearance("ravenclaw-day"),

          null

        );

      }

    );

    await test(

      "Reinitialization",

      "Imported appearance restored",

      () => {

        assert(

          appearance.getAppearance(importedId)

        );

      }

    );

    await test(

      "Reinitialization",

      "Polaroid caption restored",

      () => {

        equal(

          appearance.getAppearance(appearanceId)
            .polaroid.text,

          "Diagnostic updated caption"

        );

      }

    );

    // ==================================================
    // 16. EXPLICIT RESTORATION
    // ==================================================

    await test(

      "Restoration",

      "Restore deleted seed explicitly",

      async () => {

        await appearance.restoreSeedAppearance(

          "ravenclaw-day",

          { confirmed: true }

        );

        assert(

          appearance.getAppearance("ravenclaw-day")

        );

      }

    );

    await test(

      "Restoration",

      "Restore original scope settings",

      async () => {

        await appearance.resetScopeSettings(

          "milena",

          { confirmed: true }

        );

        const settings =
          appearance.getScopeSettings("milena");

        equal(settings.mode, "auto");

        equal(settings.manualAppearanceId, null);

        equal(

          settings.collectionAvailability.hogwarts,

          false

        );

      }

    );

    // ==================================================
    // 17. COLLECTION DELETION
    // ==================================================

    await test(

      "Collection Deletion",

      "Collection deletion requires confirmation",

      async () => {

        await assertStorageUnchanged(async () => {

          await expectError(() =>

            appearance.deleteCollection(
              collectionId
            )

          );

        });

        assert(

          appearance.getCollection(collectionId)

        );

      }

    );

    await test(

      "Collection Deletion",

      "Delete collection preserves its appearances",

      async () => {

        await appearance.deleteCollection(

          collectionId,

          {

            confirmed: true,

            moveTo: "custom"

          }

        );

        equal(

          appearance.getCollection(collectionId),

          null

        );

        const preserved =
          appearance.getAppearance(appearanceId);

        assert(preserved);

        equal(

          preserved.collectionId,

          "custom"

        );

      }

    );

    // ==================================================
    // 18. FINAL CONSISTENCY
    // ==================================================

    await test(

      "Persistence Consistency",

      "Unique appearance IDs",

      () => {

        const values =
          appearance.getAppearances();

        equal(

          new Set(
            values.map(item => item.id)
          ).size,

          values.length

        );

      }

    );

    await test(

      "Persistence Consistency",

      "No orphaned collections",

      () => {

        const collections = new Set(

          appearance.getCollections()
            .map(item => item.id)

        );

        assert(

          appearance.getAppearances().every(
            item =>
              collections.has(item.collectionId)
          )

        );

      }

    );

    await test(

      "Persistence Consistency",

      "All scopes remain available",

      () => {

        for (const scope of [

          "system",

          "ananel",

          "milena"

        ]) {

          assert(

            appearance.getScopeSettings(scope)

          );

          assert(

            appearance.getResolution(scope)

          );

        }

      }

    );

    await test(

      "Persistence Consistency",

      "Storage remains isolated",

      async () => {

        const status =
          await storage.getStorageStatus();

        equal(

          status.namespace,

          namespace

        );

        assert(

          getDiagnosticKeys().length > 0

        );

      }

    );

    await test(

      "Persistence Consistency",

      "No pending appearance operations",

      () => {

        equal(

          appearance.getState().pendingOperations,

          0

        );

      }

    );

  } catch (error) {

    results.push({

      group: "Persistence Runtime",

      name: "Unexpected diagnostic interruption",

      status: "FAIL",

      error: error.message || String(error),

      duration: 0

    });

  } finally {

    await test(

      "Cleanup",

      "Destroy diagnostic appearance controller",

      () => {

        appearance.destroy();

        equal(

          appearance.getState().initialized,

          false

        );

      }

    );

    await test(

      "Cleanup",

      "Remove only isolated diagnostic records",

      () => {

        cleanup();

        equal(

          getDiagnosticKeys().length,

          0

        );

      }

    );

  }

  return createReport();

}

export default runAppearancePersistenceTests;
