
/* ==================================================
   DUAL.
   Hosting Engine — Diagnostics
   Version 1.1.1
================================================== */


import {

  getStorageStatuses,

  refreshStorageInfo,

  getUploadCandidates,

  recordStorageWriteCheck

} from "../../engines/hosting/storage-registry.js";

import {

  verifyGitHubStorage,

  getRepositoryInfo,

  listDirectory,

  saveJSON,

  readJSON,

  uploadImage,

  getFile,

  getPublicURL,

  verifyPublicImage,

  inspectRemoteFile,

  fileExists,

  deleteDiagnosticFile

} from "../../engines/hosting/github-provider.js";

import {

  readPendingReport,

  writePendingReport,

  withDiagnosticLock,

  validateDiagnosticFile

} from "./journal.js";

let running = false;

/* ==================================================
   Test image
================================================== */

async function createTestImage() {

  const canvas = document.createElement("canvas");

  canvas.width = 32;
  canvas.height = 32;

  const context = canvas.getContext("2d");

  if (!context) {
    throw new Error("Canvas недоступен.");
  }

  context.clearRect(0, 0, 32, 32);

  context.fillStyle = "#102E22";
  context.fillRect(8, 8, 16, 16);

  return new Promise((resolve, reject) => {

    canvas.toBlob(blob => {

      canvas.width = 0;
      canvas.height = 0;

      if (!blob) {
        reject(
          new Error("Не удалось создать изображение.")
        );
        return;
      }

      resolve(blob);

    }, "image/png");

  });

}

/* ==================================================
   Assertions
================================================== */

function assert(condition, message) {

  if (!condition) {
    throw new Error(message);
  }

}

/* ==================================================
   Diagnostics
================================================== */


export function runHostingDiagnostics(options = {}) {

  return withDiagnosticLock(async () => {

    if (readPendingReport()?.testFiles.length) {

      throw new Error(
        "Сначала очистите предыдущие файлы."
      );

    }

    const report = await runDiagnostics(options);

    return writePendingReport({

      ...report,

      phase: report.phase || "completed"

    });

  });

}

async function runDiagnostics({

  confirmed = false,

  stopAfterCreate = false

} = {}) {

  if (!confirmed) {
    throw new Error(
      "Тестовая запись требует подтверждения."
    );
  }

  if (running) {
    throw new Error(
      "Диагностика уже выполняется."
    );
  }

  running = true;

  const startedAt = new Date().toISOString();

  const testId = crypto.randomUUID();

  const results = [];
  const files = [];

  async function test(id, name, operation) {

    const started = performance.now();

    try {

      await operation();

      results.push({
        id,
        name,
        status: "PASS",
        durationMs: Math.round(
          performance.now() - started
        )
      });

      return true;

    } catch (error) {

      results.push({
        id,
        name,
        status: "FAIL",
        code: error?.code || "TEST_FAILED",
        durationMs: Math.round(
          performance.now() - started
        )
      });

      return false;

    }

  }

  function skip(id, name) {

    results.push({
      id,
      name,
      status: "SKIP"
    });

  }

  try {

    const storages = await getStorageStatuses();

    const data = storages.find(
      item => item.id === "data-01"
    );

    const media = storages.find(
      item => item.id === "media-01"
    );

    const connectionPassed = await test(

      "H01",
      "Подключение хранилищ",

      async () => {

        assert(
          data?.connected && media?.connected,
          "Хранилища не подключены."
        );

        for (const storage of [data, media]) {

          const state = await verifyGitHubStorage(
            storage.id
          );

          assert(
            state.status === "verified",
            "Хранилище недоступно."
          );

        }

      }

    );

    if (!connectionPassed) {

      return createReport();

    }

    await test(

      "H02",
      "Чтение репозиториев",

      async () => {

        const dataFiles = await listDirectory(data.id);

        const mediaFiles = await listDirectory(media.id);

        assert(
          Array.isArray(dataFiles) &&
          Array.isArray(mediaFiles),
          "Чтение не подтверждено."
        );

      }

    );

    const jsonPath =
      `data/_test/${testId}.json`;

    const imagePath =
      `images/_test/${testId}.png`;
     
    files.push(

      {
        storageId: data.id,
        path: jsonPath
      },

      {
        storageId: media.id,
        path: imagePath
      }

    );

    // Save intended destinations before any write.

    writePendingReport({

      ...createReport(),

      phase: "running"

    });

    const journalPrepared =
      readPendingReport()?.testFiles.length === 2;

    assert(
      journalPrepared,
      "Не удалось подготовить журнал."
    );

    let created = null;
    let uploaded = null;
    let image = null;

    const createdPassed = await test(

      "H03",
      "Создание JSON",

    async () => {
       
        created = await saveJSON(
          data.id,
          jsonPath,
          {
            test: true,
            testId,
            revision: 1
          },
          {
            message: "DUAL: hosting diagnostic"
          }
        );

        const saved = await readJSON(
          data.id,
          jsonPath
        );

        assert(
          saved.sha === created.sha &&
          saved.data.testId === testId &&
          saved.data.revision === 1,
          "Запись JSON не подтверждена."
        );

      }

    );

    if (stopAfterCreate) {

      return {

        ...createReport(),

        phase: "checkpoint"

      };

    }

    if (createdPassed) {

      await test(

        "H04",
        "Обновление JSON",

        async () => {

          const updated = await saveJSON(
            data.id,
            jsonPath,
            {
              test: true,
              testId,
              revision: 2
            },
            {
              sha: created.sha,
              message: "DUAL: update diagnostic"
            }
          );

          const saved = await readJSON(
            data.id,
            jsonPath
          );

          assert(
            saved.sha === updated.sha &&
            saved.data.revision === 2,
            "Обновление не подтверждено."
          );

        }

      );

    } else {

      skip("H04", "Обновление JSON");

    }

    if (createdPassed) {

      recordStorageWriteCheck(data.id, true);

    }

    const imagePassed = await test(

      "H05",
      "Загрузка изображения",

      async () => {

        image = await createTestImage();

        uploaded = await uploadImage(
          media.id,
          imagePath,
          image,
          {
            message: "DUAL: test image upload"
          }
        );

        const saved = await getFile(
          media.id,
          imagePath
        );

        assert(
          saved.sha === uploaded.sha &&
          saved.size === image.size,
          "Загрузка не подтверждена."
        );

      }

    );

    if (imagePassed) {

      await test(

        "H06",
        "Публичная ссылка",

        async () => {

 
          const verified = await verifyPublicImage(
            media.id,
            imagePath,
            {
              expectedSha: uploaded.sha,
              expectedSize: image.size
            }
          );

          assert(

            verified.verified === true &&
            verified.sha === uploaded.sha &&
            verified.size === image.size,

            "Публичное изображение не подтверждено."

          );

        }

      );

    } else {

      skip("H06", "Публичная ссылка");

    }

    await test(

      "H07",
      "Видимость репозиториев",

      async () => {

        const dataInfo = await getRepositoryInfo(
          data.id
        );

        const mediaInfo = await getRepositoryInfo(
          media.id
        );

        assert(
          dataInfo.private === true &&
          mediaInfo.private === false,
          "Некорректная видимость."
        );

      }

    );

    await test(

      "H08",
      "Защита приватных ссылок",

      async () => {

        let blocked = false;

        try {

          getPublicURL(data.id, jsonPath);

        } catch (error) {

          blocked =
            error.code === "PRIVATE_RESOURCE";

        }

        assert(
          blocked,
          "Приватная ссылка не заблокирована."
        );

      }

    );


    if (createdPassed) {

      await test(

        "H09",
        "Защита от конфликта SHA",

        async () => {

          const before = await readJSON(
            data.id,
            jsonPath
          );

          assert(
            before.data.revision === 2 &&
            before.sha !== created.sha,
            "Нет актуальной второй версии."
          );

          let rejected = false;

          try {

            await saveJSON(
              data.id,
              jsonPath,
              {
                test: true,
                testId,
                revision: 99
              },
              {
                sha: created.sha,
                message: "DUAL: SHA conflict test"
              }
            );

          } catch (error) {

            rejected =
              error.code === "VERSION_CONFLICT" ||
              error.code === "VALIDATION_FAILED" ||
              error.status === 409 ||
              error.status === 422;

          }

          assert(
            rejected,
            "Устаревшая версия не заблокирована."
          );

          const after = await readJSON(
            data.id,
            jsonPath
          );

          assert(
            after.sha === before.sha &&
            after.data.revision === 2,
            "Исходные данные изменены."
          );

        }

      );

      await test(

        "H10",
        "Защита от неподтверждённого удаления",

        async () => {

          const current = await getFile(
            data.id,
            jsonPath
          );

          let blocked = false;

          try {

            await deleteDiagnosticFile(
              data.id,
              jsonPath,
              {
                sha: current.sha,
                confirmed: false
              }
            );

          } catch (error) {

            blocked =
              error.code === "CONFIRMATION_REQUIRED";

          }

          assert(
            blocked &&
            await fileExists(data.id, jsonPath),
            "Защита удаления не подтверждена."
          );

          blocked = false;

          try {

            await deleteDiagnosticFile(
              data.id,
              "data/_test/not-a-uuid.json",
              {
                sha: "0".repeat(40),
                confirmed: true
              }
            );

          } catch (error) {

            blocked =
              error.code === "DIAGNOSTIC_PATH_REQUIRED";

          }

          assert(
            blocked,
            "Недопустимый путь не заблокирован."
          );

        }

      );

    } else {

      skip("H09", "Защита от конфликта SHA");

      skip(
        "H10",
        "Защита от неподтверждённого удаления"
      );

    }

    await test(

      "H11",
      "Постоянный журнал операций",

      async () => {

        const pending = readPendingReport();

        assert(

          journalPrepared &&

          pending?.testFiles.length === 2 &&

          pending.testFiles.some(
            file => file.path === jsonPath
          ) &&

          pending.testFiles.some(
            file => file.path === imagePath
          ),

          "Журнал операций не сохранён."

        );

      }

    );

    await test(

      "H12",
      "Доступность и маршрутизация хранилищ",

      async () => {

        for (const storage of [data, media]) {

          const info = await refreshStorageInfo(
            storage.id
          );

          assert(
            Number.isFinite(info.sizeKB) &&
            info.sizeKB >= 0,
            "Размер репозитория не подтверждён."
          );

        }

        const forbidden = await getUploadCandidates({

          purpose: "data",

          visibility: "public"

        });

        assert(
          forbidden.length === 0,
          "Публичное хранение данных не заблокировано."
        );

        if (media.maxSizeKB !== null) {

          const oversized =
            await getUploadCandidates({

              purpose: "media",

              visibility: "public",

              estimatedBytes:
                Number.MAX_SAFE_INTEGER

            });

          assert(

            !oversized.some(
              storage => storage.id === media.id
            ),

            "Лимит хранилища не применяется."

          );

        }

      }

    );

    return createReport();

  } finally {

    running = false;

  }

  function createReport() {

    return {

      suite: "hosting-storage",

      startedAt,

      finishedAt: new Date().toISOString(),

      total: results.length,

      passed: results.filter(
        item => item.status === "PASS"
      ).length,

      failed: results.filter(
        item => item.status === "FAIL"
      ).length,

      skipped: results.filter(
        item => item.status === "SKIP"
      ).length,

      results,

      testFiles: files,

      cleanupRequired: files.length > 0

    };

  }

}

/* ==================================================
   Diagnostic cleanup
================================================== */


export async function cleanupHostingDiagnostics(
  report,
  { confirmed = false } = {}
) {

  if (confirmed !== true) {

    throw new Error(
      "Очистка требует подтверждения."
    );

  }

  return withDiagnosticLock(async () => {

    if (running) {

      throw new Error(
        "Диагностика уже выполняется."
      );

    }

    let pending = readPendingReport();

    if (!pending?.testFiles.length) {

      throw new Error(
        "Нет файлов для очистки."
      );

    }

    const signature = files =>

      files.map(file =>
        `${file.storageId}:${file.path}`
      ).sort().join("|");

    if (
      !Array.isArray(report?.testFiles) ||
      signature(report.testFiles) !==
        signature(pending.testFiles)
    ) {

      throw new Error(
        "Журнал изменился в другой вкладке."
      );

    }

    running = true;

    const results = [];

    try {

      for (const item of [...pending.testFiles]) {

        const file = validateDiagnosticFile(item);

        try {

          const current = await inspectRemoteFile(
            file.storageId,
            file.path
          );

          if (current !== null) {

            await deleteDiagnosticFile(
              file.storageId,
              file.path,
              {
                sha: current.sha,
                confirmed: true
              }
            );

            assert(

              !(await fileExists(
                file.storageId,
                file.path
              )),

              "Удаление не подтверждено."

            );

          }

          // Persist successful cleanup immediately.

          pending = writePendingReport({

            ...pending,

            testFiles: pending.testFiles.filter(
              entry =>
                entry.storageId !== file.storageId ||
                entry.path !== file.path
            )

          });

          results.push({

            ...file,

            status: "PASS",

            alreadyAbsent: current === null

          });

        } catch (error) {

          results.push({

            ...file,

            status: "FAIL",

            code:
              error?.code || "CLEANUP_FAILED"

          });

        }

      }

      return {

        suite: "hosting-cleanup",

        total: results.length,

        passed: results.filter(
          item => item.status === "PASS"
        ).length,

        failed: results.filter(
          item => item.status === "FAIL"
        ).length,

        remainingFiles: pending.testFiles,

        results

      };

    } finally {

      running = false;

    }

  });

}
