
// ==================================================
// DUAL. — Data Lifecycle Diagnostics
// Foundation 01.10
// Version: 1.0.0
// ==================================================

import registry from "../../core/registry.js";
import storage from "../../core/storage.js";
import dataLifecycle from "../../core/data-lifecycle.js";
import trash from "../../core/trash.js";

export async function runDataLifecycleTests() {

  const startedAt = performance.now();
  const results = [];

  const records = new Map();
  const relationships = [];

  const cleanup = [];

  const states = dataLifecycle.states;

  let failListing = false;
  let failDependencies = false;
  let failTransition = false;
  let failPurge = false;

  const APP_A = "diagnostic-catalog";
  const APP_B = "diagnostic-hosting";
  const APP_C = "diagnostic-private";

  // ==================================================
  // TEST UTILITIES
  // ==================================================

  function assert(condition, message) {
    if (!condition) {
      throw new Error(
        message || "Assertion failed."
      );
    }
  }

  function equal(actual, expected) {
    assert(
      Object.is(actual, expected),
      `Expected ${expected}, received ${actual}.`
    );
  }

  async function rejects(operation, code) {
    let error = null;

    try {
      await operation();
    } catch (caught) {
      error = caught;
    }

    assert(error, "Expected operation to reject.");

    if (code) {
      equal(error.code, code);
    }
  }

  async function test(group, name, operation) {
    const start = performance.now();

    try {
      await operation();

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
        message: error.message || String(error),
        duration: performance.now() - start
      });
    }
  }

  function skip(group, name, message) {
    results.push({
      group,
      name,
      status: "SKIP",
      message,
      duration: 0
    });
  }

  function reference(
    appId = APP_A,
    scope = "ananel",
    type = "product",
    id = "test-1"
  ) {
    return dataLifecycle.createReference({
      appId,
      scope,
      type,
      id
    });
  }

  function key(ref) {
    return dataLifecycle.getReferenceKey(ref);
  }

  function seed(
    ref,
    state = states.ACTIVE,
    overrides = {}
  ) {
    const item = {

      ref,
      state,
      revision: 1,

      title: "Тестовый объект",

      createdAt:
        "2026-01-01T12:00:00.000Z",

      updatedAt:
        "2026-01-01T12:00:00.000Z",

      archivedAt:
        state === states.ARCHIVED ||
        state === states.TRASHED
          ? "2026-01-02T12:00:00.000Z"
          : null,

      trashedAt:
        state === states.TRASHED
          ? "2026-01-03T12:00:00.000Z"
          : null,

      previousState: null,
      lastOperationId: null,

      payload: {
        description: "Original content",
        unknownField: "Preserve me",
        price: 25
      },

      ...overrides
    };

    records.set(key(ref), item);

    return structuredClone(item);
  }

  function read(ref) {
    const item = records.get(key(ref));

    return item
      ? structuredClone(item)
      : null;
  }

  function reset() {
    records.clear();
    relationships.length = 0;

    failListing = false;
    failDependencies = false;
    failTransition = false;
    failPurge = false;
  }

  function options(
    revision = 1,
    extra = {}
  ) {
    return {
      profileId: "ananel",
      expectedRevision: revision,
      ...extra
    };
  }

  // ==================================================
  // ISOLATED APPLICATION ADAPTER
  // ==================================================

  function makeAdapter(appId, scopes) {
    return {

      scopes,

      async get(ref) {
        return read(ref);
      },

      async list({ scope, state }) {

        if (failListing && appId === APP_B) {
          throw new Error("Simulated listing failure.");
        }

        return [...records.values()]
          .filter(item =>
            item.ref.appId === appId &&
            item.ref.scope === scope &&
            item.state === state
          )
          .map(item => structuredClone(item));
      },

      async transition({
        ref,
        from,
        to,
        expectedRevision,
        operationId
      }) {

        const current = read(ref);

        assert(current);
        equal(current.state, from);
        equal(current.revision, expectedRevision);

        if (failTransition) {
          throw new Error(
            "Simulated persistence failure."
          );
        }

        const now = new Date().toISOString();

        const next = {
          ...current,

          state: to,

          revision:
            current.revision + 1,

          previousState: from,

          lastOperationId:
            operationId,

          updatedAt: now,

          archivedAt:
            to === states.ARCHIVED
              ? now
              : current.archivedAt,

          trashedAt:
            to === states.TRASHED
              ? now
              : null
        };

        records.set(key(ref), next);
      },

      async purge({
        ref,
        expectedRevision,
        confirmed
      }) {

        const current = read(ref);

        assert(current);

        equal(
          current.state,
          states.TRASHED
        );

        equal(
          current.revision,
          expectedRevision
        );

        equal(confirmed, true);

        if (failPurge) {
          throw new Error(
            "Simulated deletion failure."
          );
        }

        records.delete(key(ref));
      },

      async findReferences(target) {

        if (
          failDependencies &&
          appId === APP_B
        ) {
          return {
            complete: false,
            references: []
          };
        }

        return {
          complete: true,

          references: relationships
            .filter(item =>
              item.ref.appId === appId &&
              key(item.target) === key(target)
            )
            .map(item => ({
              ref: item.ref,
              relation: item.relation
            }))
        };
      }
    };
  }

  // ==================================================
  // APPLICATION REGISTRATION
  // ==================================================

  registry.registerApps([

    {
      id: APP_A,
      name: "Diagnostic Catalog",
      profiles: ["ananel"],
      status: "available",
      entry: "apps/diagnostic-catalog/index.js",

      data: {
        schemaVersion: 1,
        lifecycle: true
      }
    },

    {
      id: APP_B,
      name: "Diagnostic Hosting",
      profiles: ["*"],
      status: "available",
      entry: "apps/diagnostic-hosting/index.js",

      data: {
        schemaVersion: 1,
        lifecycle: true
      }
    },

    {
      id: APP_C,
      name: "Diagnostic Private",
      profiles: ["milena"],
      status: "available",
      entry: "apps/diagnostic-private/index.js",

      data: {
        schemaVersion: 1,
        lifecycle: true
      }
    }

  ]);

  cleanup.push(
    dataLifecycle.registerAdapter(
      APP_A,
      makeAdapter(APP_A, ["ananel"])
    )
  );

  let unregisterHosting =
    dataLifecycle.registerAdapter(
      APP_B,
      makeAdapter(
        APP_B,
        ["ananel", "milena", "shared"]
      )
    );

  cleanup.push(
    () => unregisterHosting()
  );

  cleanup.push(
    dataLifecycle.registerAdapter(
      APP_C,
      makeAdapter(APP_C, ["milena"])
    )
  );

  // ==================================================
  // 01. ARCHITECTURE
  // ==================================================

  try {

    await test(
      "Архитектура",
      "01. Зарегистрированы три независимых адаптера",
      () => {
        const diagnostics =
          dataLifecycle.getDiagnostics();

        equal(
          diagnostics.registeredAdapters,
          3
        );

        equal(
          diagnostics.declaredApplications,
          3
        );

        equal(
          diagnostics.missingAdapters.length,
          0
        );
      }
    );

    await test(
      "Архитектура",
      "02. Дублирование адаптера запрещено",
      () => rejects(
        () => dataLifecycle.registerAdapter(
          APP_A,
          makeAdapter(APP_A, ["ananel"])
        ),
        "DUPLICATE_ADAPTER"
      )
    );

    await test(
      "Архитектура",
      "03. Незарегистрированное приложение отклоняется",
      () => rejects(
        () => dataLifecycle.registerAdapter(
          "unknown-app",
          makeAdapter("unknown-app", ["ananel"])
        ),
        "APP_NOT_FOUND"
      )
    );

    await test(
      "Архитектура",
      "04. Стабильная составная идентичность",
      () => {
        equal(
          key(reference()),
          `${APP_A}/ananel/product/test-1`
        );

        assert(
          key(reference()) !==
          key(reference(APP_B))
        );
      }
    );

    await test(
      "Архитектура",
      "05. Недопустимые идентификаторы отклоняются",
      () => rejects(
        () => reference(
          APP_A,
          "ananel",
          "product",
          "../invalid"
        ),
        "INVALID_IDENTIFIER"
      )
    );

    await test(
      "Архитектура",
      "06. Недопустимое пространство отклоняется",
      () => rejects(
        () => reference(
          APP_A,
          "unknown-profile"
        ),
        "INVALID_SCOPE"
      )
    );

    await test(
      "Архитектура",
      "07. Системный архив отсутствует",
      () => rejects(
        () => dataLifecycle.list({
          profileId: "ananel",
          state: states.ARCHIVED
        }),
        "APPLICATION_REQUIRED"
      )
    );

    // ==================================================
    // 02. PROFILE ISOLATION
    // ==================================================

    await test(
      "Изоляция",
      "08. Архив принадлежит исходному приложению",
      async () => {
        reset();

        seed(reference(), states.ARCHIVED);

        seed(
          reference(APP_B),
          states.ARCHIVED
        );

        const result =
          await dataLifecycle.list({
            appId: APP_A,
            profileId: "ananel",
            state: states.ARCHIVED
          });

        equal(result.items.length, 1);
        equal(result.items[0].ref.appId, APP_A);
      }
    );

    await test(
      "Изоляция",
      "09. Чужой профиль не получает объект",
      async () => {
        reset();

        const ref = reference();

        seed(ref);

        await rejects(
          () => dataLifecycle.getObject(
            ref,
            { profileId: "milena" }
          ),
          "DATA_ACCESS_DENIED"
        );
      }
    );

    await test(
      "Изоляция",
      "10. Корзина не показывает чужие приватные данные",
      async () => {
        reset();

        seed(
          reference(APP_C, "milena"),
          states.TRASHED
        );

        const result = await trash.list({
          profileId: "ananel"
        });

        equal(result.total, 0);
      }
    );

    await test(
      "Изоляция",
      "11. Общие данные доступны обоим профилям",
      async () => {
        reset();

        seed(
          reference(APP_B, "shared"),
          states.TRASHED
        );

        for (const profileId of [
          "ananel",
          "milena"
        ]) {
          const result =
            await trash.list({ profileId });

          equal(result.total, 1);
        }
      }
    );

    // ==================================================
    // 03. TRASH LIST
    // ==================================================

    await test(
      "Корзина",
      "12. Пустая корзина",
      async () => {
        reset();

        const result = await trash.list({
          profileId: "ananel"
        });

        equal(result.complete, true);
        equal(result.total, 0);
      }
    );

    await test(
      "Корзина",
      "13. Активные и архивные объекты исключены",
      async () => {
        reset();

        seed(reference());

        seed(
          reference(APP_B, "ananel"),
          states.ARCHIVED
        );

        equal(
          (await trash.list({
            profileId: "ananel"
          })).total,
          0
        );
      }
    );

    await test(
      "Корзина",
      "14. Объекты нескольких приложений объединяются",
      async () => {
        reset();

        seed(reference(), states.TRASHED);

        seed(
          reference(APP_B),
          states.TRASHED
        );

        equal(
          (await trash.list({
            profileId: "ananel"
          })).total,
          2
        );
      }
    );

    await test(
      "Корзина",
      "15. Фильтрация по приложению",
      async () => {
        reset();

        seed(reference(), states.TRASHED);

        seed(
          reference(APP_B),
          states.TRASHED
        );

        const result = await trash.list({
          profileId: "ananel",
          appId: APP_B
        });

        equal(result.total, 2);
        equal(result.filteredTotal, 1);
        equal(result.items[0].ref.appId, APP_B);
      }
    );

    await test(
      "Корзина",
      "16. Поиск без учёта регистра",
      async () => {
        reset();

        seed(
          reference(),
          states.TRASHED,
          { title: "Зимняя коллекция" }
        );

        const result = await trash.list({
          profileId: "ananel",
          search: "ЗИМНЯЯ"
        });

        equal(result.filteredTotal, 1);
      }
    );

    await test(
      "Корзина",
      "17. Сортировка по дате удаления",
      async () => {
        reset();

        seed(
          reference(),
          states.TRASHED
        );

        const latest =
          reference(APP_B);

        seed(
          latest,
          states.TRASHED,
          {
            trashedAt:
              "2026-12-01T12:00:00.000Z"
          }
        );

        const result = await trash.list({
          profileId: "ananel"
        });

        equal(
          result.items[0].referenceKey,
          key(latest)
        );
      }
    );

    await test(
      "Корзина",
      "18. Недоступное хранилище обозначается явно",
      async () => {
        reset();

        failListing = true;

        const result = await trash.list({
          profileId: "ananel"
        });

        equal(result.complete, false);
        equal(result.errors.length, 2);

        assert(result.errors.every(error =>
          error.appId === APP_B &&
          error.code === "ADAPTER_LIST_FAILED"
        ));

        assert(result.errors.some(error =>
          error.scope === "ananel"
        ));

        assert(result.errors.some(error =>
          error.scope === "shared"
        ));

        failListing = false;
      }
    );

    // ==================================================
    // 04. MUTATIONS REQUIRE WEB LOCKS
    // ==================================================

    if (!dataLifecycle.isLockAvailable()) {

      await test(
        "Безопасность",
        "19. Без Web Locks изменение запрещено",
        () => rejects(
          () => dataLifecycle.withMutation(
            () => true
          ),
          "DATA_LOCK_UNAVAILABLE"
        )
      );

      for (let index = 20; index <= 46; index++) {
        skip(
          "Жизненный цикл",
          `${index}. Проверка изменения данных`,
          "Web Locks API unavailable."
        );
      }

    } else {

      await test(
        "Безопасность",
        "19. Web Locks выполняет защищённую операцию",
        async () => {
          equal(
            await dataLifecycle.withMutation(
              () => "verified"
            ),
            "verified"
          );
        }
      );

      await test(
        "Жизненный цикл",
        "20. Активный объект архивируется",
        async () => {
          reset();

          const ref = reference();
          seed(ref);

          const saved =
            await dataLifecycle.archive(
              ref,
              options()
            );

          equal(saved.state, states.ARCHIVED);
          equal(saved.revision, 2);
        }
      );

      await test(
        "Жизненный цикл",
        "21. Архивный объект возвращается в активные",
        async () => {
          reset();

          const ref = reference();

          seed(ref, states.ARCHIVED);

          const saved =
            await dataLifecycle.unarchive(
              ref,
              options()
            );

          equal(saved.state, states.ACTIVE);
        }
      );

      await test(
        "Жизненный цикл",
        "22. Архивный объект перемещается в корзину",
        async () => {
          reset();

          const ref = reference();

          seed(ref, states.ARCHIVED);

          const saved =
            await dataLifecycle.moveToTrash(
              ref,
              options(1, { confirmed: true })
            );

          equal(saved.state, states.TRASHED);
        }
      );

      await test(
        "Жизненный цикл",
        "23. Корзина восстанавливает только в архив",
        async () => {
          reset();

          const ref = reference();

          seed(ref, states.TRASHED);

          const saved = await trash.restore(
            ref,
            options()
          );

          equal(saved.state, states.ARCHIVED);
        }
      );

      await test(
        "Жизненный цикл",
        "24. Идентичность и содержимое сохраняются",
        async () => {
          reset();

          const ref = reference();
          const original = seed(ref);

          await dataLifecycle.archive(
            ref,
            options()
          );

          await dataLifecycle.moveToTrash(
            ref,
            options(2, { confirmed: true })
          );

          await trash.restore(
            ref,
            options(3)
          );

          await dataLifecycle.unarchive(
            ref,
            options(4)
          );

          const saved = read(ref);

          equal(key(saved.ref), key(original.ref));

          equal(
            JSON.stringify(saved.payload),
            JSON.stringify(original.payload)
          );

          equal(
            saved.createdAt,
            original.createdAt
          );

          equal(saved.revision, 5);
          equal(saved.state, states.ACTIVE);
          equal(records.size, 1);
        }
      );

      await test(
        "Жизненный цикл",
        "25. Прямой переход в корзину запрещён",
        async () => {
          reset();

          const ref = reference();
          seed(ref);

          await rejects(
            () => dataLifecycle.moveToTrash(
              ref,
              options(1, { confirmed: true })
            ),
            "INVALID_TRANSITION"
          );

          equal(read(ref).state, states.ACTIVE);
        }
      );

      await test(
        "Жизненный цикл",
        "26. Прямое восстановление в активные запрещено",
        async () => {
          reset();

          const ref = reference();
          seed(ref, states.TRASHED);

          await rejects(
            () => dataLifecycle.unarchive(
              ref,
              options()
            ),
            "INVALID_TRANSITION"
          );
        }
      );

      await test(
        "Безопасность",
        "27. Перемещение в корзину требует подтверждения",
        async () => {
          reset();

          const ref = reference();
          seed(ref, states.ARCHIVED);

          await rejects(
            () => dataLifecycle.moveToTrash(
              ref,
              options()
            ),
            "CONFIRMATION_REQUIRED"
          );
        }
      );

      await test(
        "Безопасность",
        "28. Устаревшая ревизия отклоняется",
        async () => {
          reset();

          const ref = reference();

          seed(
            ref,
            states.ACTIVE,
            { revision: 4 }
          );

          await rejects(
            () => dataLifecycle.archive(
              ref,
              options(1)
            ),
            "REVISION_CONFLICT"
          );

          equal(read(ref).revision, 4);
        }
      );

      await test(
        "Безопасность",
        "29. Ревизия обязательна",
        async () => {
          reset();

          const ref = reference();
          seed(ref);

          await rejects(
            () => dataLifecycle.archive(
              ref,
              { profileId: "ananel" }
            ),
            "INVALID_REVISION"
          );
        }
      );

      await test(
        "Жизненный цикл",
        "30. Повтор подтверждённой операции безопасен",
        async () => {
          reset();

          const ref = reference();
          seed(ref);

          const operationId =
            dataLifecycle.createOperationId();

          const request = options(1, {
            operationId
          });

          await dataLifecycle.archive(
            ref,
            request
          );

          const repeated =
            await dataLifecycle.archive(
              ref,
              request
            );

          equal(repeated.revision, 2);
          equal(read(ref).revision, 2);
        }
      );

      await test(
        "Целостность",
        "31. Ошибка перехода сохраняет исходное состояние",
        async () => {
          reset();

          const ref = reference();
          const original = seed(ref);

          failTransition = true;

          await rejects(
            () => dataLifecycle.archive(
              ref,
              options()
            )
          );

          equal(
            JSON.stringify(read(ref)),
            JSON.stringify(original)
          );

          failTransition = false;
        }
      );

      await test(
        "Безопасность",
        "32. Окончательное удаление активного объекта запрещено",
        async () => {
          reset();

          const ref = reference();
          seed(ref);

          await rejects(
            () => dataLifecycle.purge(
              ref,
              options(1, { confirmed: true })
            ),
            "INVALID_TRANSITION"
          );

          assert(read(ref));
        }
      );

      await test(
        "Безопасность",
        "33. Окончательное удаление из архива запрещено",
        async () => {
          reset();

          const ref = reference();
          seed(ref, states.ARCHIVED);

          await rejects(
            () => dataLifecycle.purge(
              ref,
              options(1, { confirmed: true })
            ),
            "INVALID_TRANSITION"
          );
        }
      );

      await test(
        "Безопасность",
        "34. Удаление из корзины требует подтверждения",
        async () => {
          reset();

          const ref = reference();
          seed(ref, states.TRASHED);

          await rejects(
            () => trash.remove(
              ref,
              options()
            ),
            "CONFIRMATION_REQUIRED"
          );
        }
      );

      await test(
        "Зависимости",
        "35. Свободный объект разрешено удалить",
        async () => {
          reset();

          const ref = reference();
          seed(ref, states.TRASHED);

          const result =
            await trash.inspectDeletion(
              ref,
              { profileId: "ananel" }
            );

          equal(result.complete, true);
          equal(result.canDelete, true);
          equal(result.referenceCount, 0);
        }
      );

      await test(
        "Зависимости",
        "36. Межприложенческая связь блокирует удаление",
        async () => {
          reset();

          const target =
            reference(APP_B, "shared", "image");

          const owner = reference();

          seed(target, states.TRASHED);
          seed(owner);

          relationships.push({
            ref: owner,
            target,
            relation: "product-image"
          });

          await rejects(
            () => trash.remove(
              target,
              options(1, { confirmed: true })
            ),
            "OBJECT_IN_USE"
          );

          assert(read(target));
        }
      );

      await test(
        "Зависимости",
        "37. Связь из другого профиля также блокирует удаление",
        async () => {
          reset();

          const target =
            reference(APP_B, "shared", "image");

          const owner =
            reference(APP_C, "milena");

          seed(target, states.TRASHED);
          seed(owner);

          relationships.push({
            ref: owner,
            target,
            relation: "private-reference"
          });

          const result =
            await trash.inspectDeletion(
              target,
              { profileId: "ananel" }
            );

          equal(result.canDelete, false);
          equal(result.referenceCount, 1);
          equal(result.references.length, 0);
          equal(result.restrictedReferenceCount, 1);
        }
      );

      await test(
        "Зависимости",
        "38. Неполная проверка запрещает удаление",
        async () => {
          reset();

          const ref = reference();
          seed(ref, states.TRASHED);

          failDependencies = true;

          await rejects(
            () => trash.remove(
              ref,
              options(1, { confirmed: true })
            ),
            "DEPENDENCY_CHECK_INCOMPLETE"
          );

          assert(read(ref));

          failDependencies = false;
        }
      );

      await test(
        "Зависимости",
        "39. Отсутствие адаптера запрещает удаление",
        async () => {
          reset();

          const ref = reference();
          seed(ref, states.TRASHED);

          unregisterHosting();

          try {

            await rejects(
              () => trash.remove(
                ref,
                options(1, { confirmed: true })
              ),
              "DEPENDENCY_CHECK_INCOMPLETE"
            );

            assert(read(ref));

          } finally {

            unregisterHosting =
              dataLifecycle.registerAdapter(
                APP_B,
                makeAdapter(
                  APP_B,
                  ["ananel", "milena", "shared"]
                )
              );
          }
        }
      );

      await test(
        "Зависимости",
        "40. Связи перепроверяются после предварительной проверки",
        async () => {
          reset();

          const target =
            reference(APP_B, "shared", "image");

          const owner = reference();

          seed(target, states.TRASHED);
          seed(owner);

          const preview =
            await trash.inspectDeletion(
              target,
              { profileId: "ananel" }
            );

          equal(preview.canDelete, true);

          relationships.push({
            ref: owner,
            target,
            relation: "new-reference"
          });

          await rejects(
            () => trash.remove(
              target,
              options(1, { confirmed: true })
            ),
            "OBJECT_IN_USE"
          );
        }
      );

      await test(
        "Корзина",
        "41. Безопасное окончательное удаление",
        async () => {
          reset();

          const ref = reference();
          seed(ref, states.TRASHED);

          const result = await trash.remove(
            ref,
            options(1, { confirmed: true })
          );

          equal(result.deleted, true);
          equal(read(ref), null);
        }
      );

      await test(
        "Целостность",
        "42. Ошибка удаления сохраняет объект",
        async () => {
          reset();

          const ref = reference();
          seed(ref, states.TRASHED);

          failPurge = true;

          await rejects(
            () => trash.remove(
              ref,
              options(1, { confirmed: true })
            )
          );

          equal(read(ref).state, states.TRASHED);

          failPurge = false;
        }
      );

      await test(
        "События",
        "43. Корзина сообщает об изменении",
        async () => {
          reset();

          const ref = reference();

          seed(ref, states.ARCHIVED);

          let events = 0;

          const unsubscribe =
            trash.subscribe(() => events++);

          try {

            await dataLifecycle.moveToTrash(
              ref,
              options(1, { confirmed: true })
            );

            equal(events, 1);

            await trash.restore(
              ref,
              options(2)
            );

            equal(events, 2);

          } finally {
            unsubscribe();
          }
        }
      );

      await test(
        "Координация",
        "44. Конкурирующие изменения не перезаписывают ревизию",
        async () => {
          reset();

          const ref = reference();
          seed(ref);

          const attempts =
            await Promise.allSettled([

              dataLifecycle.archive(
                ref,
                options()
              ),

              dataLifecycle.archive(
                ref,
                options()
              )
            ]);

          equal(
            attempts.filter(item =>
              item.status === "fulfilled"
            ).length,
            1
          );

          equal(
            attempts.filter(item =>
              item.status === "rejected"
            ).length,
            1
          );

          equal(read(ref).revision, 2);
        }
      );

      await test(
        "Координация",
        "45. Общая блокировка сериализует операции",
        async () => {

          const order = [];

          let release;
          let notifyEntered;

          const gate = new Promise(resolve => {
            release = resolve;
          });

          const entered = new Promise(resolve => {
            notifyEntered = resolve;
          });

          const first =
            dataLifecycle.withMutation(async () => {

              order.push("first-start");

              notifyEntered();

              await gate;

              order.push("first-end");
            });

          await entered;

          const second =
            dataLifecycle.withMutation(() => {
              order.push("second");
            });

          release();

          await Promise.all([first, second]);

          equal(
            order.join(","),
            "first-start,first-end,second"
          );
        }
      );

      await test(
        "Координация",
        "46. После ошибки блокировка освобождается",
        async () => {

          await rejects(
            () => dataLifecycle.withMutation(
              () => {
                throw new Error("Expected failure.");
              }
            )
          );

          equal(
            await dataLifecycle.withMutation(
              () => true
            ),
            true
          );

          equal(
            dataLifecycle.getDiagnostics()
              .pendingOperations,
            0
          );
        }
      );
    }

    // ==================================================
    // 05. STORAGE INTEGRATION
    // ==================================================

    await test(
      "Хранилище",
      "47. Диагностика отражает доступность Web Locks",
      async () => {

        const status =
          await storage.getStorageStatus();

        equal(
          status.concurrency
            .crossTabLockAvailable,

          dataLifecycle.isLockAvailable()
        );

        equal(
          status.concurrency
            .crossDeviceCoordination,
          false
        );
      }
    );

    await test(
      "Хранилище",
      "48. Возможности локального провайдера согласованы",
      () => {

        const provider =
          storage.getProviderInfo("local");

        assert(provider);

        equal(
          provider.capabilities.atomicRevisionCheck,
          dataLifecycle.isLockAvailable()
        );
      }
    );

    // ==================================================
    // 06. FINAL POLICY CHECKS
    // ==================================================

    await test(
      "Архитектура",
      "49. Архивы и корзина не дублируют хранилище",
      async () => {
        reset();

        const diagnostics =
          await trash.getDiagnostics({
            profileId: "ananel"
          });

        equal(
          diagnostics.policy.independentStorage,
          false
        );

        equal(
          diagnostics.lifecycle.policy.systemArchive,
          false
        );

        equal(
          diagnostics.policy.restoreToOriginalArchive,
          true
        );
      }
    );

    await test(
      "Архитектура",
      "50. Автоматическое удаление отключено",
      () => {

        equal(
          dataLifecycle.getDiagnostics()
            .policy.automaticPurge,
          false
        );
      }
    );

  } finally {

    for (const dispose of cleanup.reverse()) {
      dispose();
    }

    reset();
  }

  // ==================================================
  // FINAL REPORT
  // ==================================================

  const passed = results.filter(
    item => item.status === "PASS"
  ).length;

  const failed = results.filter(
    item => item.status === "FAIL"
  ).length;

  const skipped = results.filter(
    item => item.status === "SKIP"
  ).length;

  return {

    name: "Data Lifecycle Diagnostics",

    version: "1.0.0",

    foundation: "01.10",

    valid: failed === 0,

    total: results.length,

    passed,
    failed,
    skipped,

    duration:
      performance.now() - startedAt,

    isolation: {
      memoryAdapters: true,
      productionWrites: false,
      productionDeletes: false
    },

    coverage: {
      lifecycle: true,
      dependencies: true,
      profileIsolation: true,
      trashService: true,

      storageCapabilityInspection: true,

      realCrossTabPersistence: false,
      reloadRecovery: false,
      settingsVisualIntegration: false
    },

    results
  };
}

