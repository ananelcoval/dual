
/* ==================================================
   DUAL.
   Hosting Engine — Diagnostics
   Version 1.0.0
================================================== */

import {
  getStorageStatuses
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
  fileExists,
  deleteDiagnosticFile
} from "../../engines/hosting/github-provider.js";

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

export async function runHostingDiagnostics({
  confirmed = false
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

    let created = null;
    let uploaded = null;
    let image = null;

    const createdPassed = await test(

      "H03",
      "Создание JSON",

      async () => {

        files.push({
          storageId: data.id,
          path: jsonPath
        });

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

    const imagePassed = await test(

      "H05",
      "Загрузка изображения",

      async () => {

        image = await createTestImage();

        files.push({
          storageId: media.id,
          path: imagePath
        });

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

          const url = getPublicURL(
            media.id,
            imagePath
          );

          const response = await fetch(url, {
            credentials: "omit",
            cache: "no-store",
            signal: AbortSignal.timeout(15000)
          });

          assert(
            response.ok,
            "Публичная ссылка недоступна."
          );

          const received = new Uint8Array(
            await response.arrayBuffer()
          );

          const original = new Uint8Array(
            await image.arrayBuffer()
          );

          assert(
            received.length === original.length &&
            received.every(
              (byte, index) =>
                byte === original[index]
            ),
            "Содержимое изображения отличается."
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
  {
    confirmed = false
  } = {}
) {

  if (confirmed !== true) {

    throw new Error(
      "Очистка требует подтверждения."
    );

  }

  if (running) {

    throw new Error(
      "Диагностика уже выполняется."
    );

  }

  if (
    report?.suite !== "hosting-storage" ||
    !Array.isArray(report.testFiles)
  ) {

    throw new Error(
      "Некорректный диагностический отчёт."
    );

  }

  running = true;

  const results = [];

  try {

    for (const file of report.testFiles) {

      try {

        if (
          !(await fileExists(
            file.storageId,
            file.path
          ))
        ) {

          results.push({

            ...file,

            status: "PASS",

            alreadyAbsent: true

          });

          continue;

        }

        const current = await getFile(
          file.storageId,
          file.path
        );

        await deleteDiagnosticFile(
          file.storageId,
          file.path,
          {
            sha: current.sha,
            confirmed: true
          }
        );

        const exists = await fileExists(
          file.storageId,
          file.path
        );

        assert(
          !exists,
          "Удаление файла не подтверждено."
        );

        results.push({

          ...file,

          status: "PASS"

        });

      } catch (error) {

        results.push({

          ...file,

          status: "FAIL",

          code: error?.code || "CLEANUP_FAILED"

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

      results

    };

  } finally {

    running = false;

  }

}
