
/* ==================================================
   DUAL.
   Hosting Diagnostics — Recovery Journal
   Version 1.0.0
================================================== */

const JOURNAL_KEY =
  "dual.hosting.diagnostics.pending.v1";

const LOCK_NAME =
  "dual:hosting:diagnostics";

const UUID =
  "[0-9a-f]{8}-[0-9a-f]{4}-" +
  "[0-9a-f]{4}-[0-9a-f]{4}-" +
  "[0-9a-f]{12}";

function fail(message, code) {
  const error = new Error(message);
  error.code = code;
  return error;
}

export function validateDiagnosticFile(file) {

  const patterns = {

    "data-01": new RegExp(
      `^data/_test/${UUID}\\.json$`,
      "i"
    ),

    "media-01": new RegExp(
      `^images/_test/${UUID}\\.png$`,
      "i"
    )

  };

  if (
    typeof file?.path !== "string" ||
    !patterns[file?.storageId]?.test(file.path)
  ) {

    throw fail(
      "Некорректный путь диагностики.",
      "INVALID_DIAGNOSTIC_PATH"
    );

  }

  return {
    storageId: file.storageId,
    path: file.path
  };

}

function normalizeReport(report) {

  if (
    report?.suite !== "hosting-storage" ||
    !Array.isArray(report.testFiles) ||
    !Array.isArray(report.results)
  ) {

    throw fail(
      "Некорректный журнал диагностики.",
      "INVALID_DIAGNOSTIC_JOURNAL"
    );

  }

  const files = new Map();

  for (const item of report.testFiles) {

    const file = validateDiagnosticFile(item);

    files.set(
      `${file.storageId}:${file.path}`,
      file
    );

  }

  return {

    suite: "hosting-storage",

    startedAt: report.startedAt ?? null,

    finishedAt: report.finishedAt ?? null,

    phase: report.phase || "completed",

    total: report.total ?? 0,

    passed: report.passed ?? 0,

    failed: report.failed ?? 0,

    skipped: report.skipped ?? 0,

    results: report.results.map(item => ({

      id: item.id,

      name: item.name,

      status: item.status,

      code: item.code,

      durationMs: item.durationMs

    })),

    testFiles: [...files.values()],

    cleanupRequired: files.size > 0

  };

}

export function readPendingReport() {

  const raw = localStorage.getItem(
    JOURNAL_KEY
  );

  if (raw === null) return null;

  return normalizeReport(
    JSON.parse(raw)
  );

}

export function writePendingReport(report) {

  const normalized = normalizeReport(report);

  if (normalized.testFiles.length) {

    localStorage.setItem(
      JOURNAL_KEY,
      JSON.stringify(normalized)
    );

  } else {

    localStorage.removeItem(JOURNAL_KEY);

  }

  return normalized;

}

export async function withDiagnosticLock(operation) {

  if (!navigator.locks?.request) {

    throw fail(
      "Безопасная диагностика недоступна.",
      "DIAGNOSTIC_LOCK_UNAVAILABLE"
    );

  }

  return navigator.locks.request(

    LOCK_NAME,

    {
      mode: "exclusive",
      ifAvailable: true
    },

    async lock => {

      if (!lock) {

        throw fail(
          "Диагностика открыта в другой вкладке.",
          "DIAGNOSTIC_LOCK_BUSY"
        );

      }

      return operation();

    }

  );

}

export function recoverDiagnosticRun(testId) {

  return withDiagnosticLock(async () => {

    if (readPendingReport()?.testFiles.length) {

      throw fail(
        "Сначала очистите текущие файлы.",
        "CLEANUP_REQUIRED"
      );

    }

    if (
      typeof testId !== "string" ||
      !new RegExp(`^${UUID}$`, "i").test(testId)
    ) {

      throw fail(
        "Некорректный ID диагностики.",
        "INVALID_DIAGNOSTIC_ID"
      );

    }

    return writePendingReport({

      suite: "hosting-storage",

      phase: "recovered",

      results: [],

      testFiles: [

        {
          storageId: "data-01",
          path: `data/_test/${testId}.json`
        },

        {
          storageId: "media-01",
          path: `images/_test/${testId}.png`
        }

      ]

    });

  });

}
