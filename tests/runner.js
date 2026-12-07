
// ==================================================
// DUAL. — Universal Diagnostics Runner
// Foundation
// Version: 1.0.0
// ==================================================

import registry from "./registry.js";

export const DIAGNOSTICS_RUNNER_VERSION = "1.0.0";

const PROTOCOL = "dual-diagnostics";
const PROTOCOL_VERSION = 1;
const ORIGIN = window.location.origin;

const STATUS = registry.statuses;

const SANDBOX_URL = new URL(
  "./sandbox.html",
  import.meta.url
);

export const RUNNER_STATES = Object.freeze({
  IDLE: "idle",
  RUNNING: "running",
  STOPPING: "stopping",
  COMPLETED: "completed"
});

// ==================================================
// 01. UTILITIES
// ==================================================

function clone(value) {
  return structuredClone(value);
}

function createRunId() {
  return crypto.randomUUID();
}

function errorMessage(error) {
  return error?.message || String(error);
}

function nowISO() {
  return new Date().toISOString();
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(
      message || "Diagnostic assertion failed."
    );
  }
}

// ==================================================
// 02. REPORT VALIDATION
// ==================================================

export function normalizeDiagnosticReport(report) {

  assert(
    report && typeof report === "object",
    "Invalid diagnostic report."
  );

  assert(
    Array.isArray(report.results),
    "Diagnostic results are missing."
  );

  const results = report.results.map(item => {

    assert(
      item && typeof item === "object",
      "Invalid diagnostic result."
    );

    assert(
      ["PASS", "FAIL", "SKIP"].includes(item.status),
      "Unknown diagnostic result status."
    );

    assert(
      typeof item.name === "string" &&
      item.name.trim(),
      "Diagnostic name is missing."
    );

    assert(
      typeof item.group === "string" &&
      item.group.trim(),
      "Diagnostic group is missing."
    );

    return {
      ...item,
      duration: Number.isFinite(item.duration)
        ? Math.max(0, item.duration)
        : 0
    };

  });

  const total = results.length;

  const passed = results.filter(
    item => item.status === "PASS"
  ).length;

  const failed = results.filter(
    item => item.status === "FAIL"
  ).length;

  const skipped = results.filter(
    item => item.status === "SKIP"
  ).length;

  assert(
    total > 0,
    "Empty diagnostic report."
  );

  assert(
    report.total === total &&
    report.passed === passed &&
    report.failed === failed &&
    (report.skipped ?? 0) === skipped,
    "Inconsistent diagnostic totals."
  );

  assert(
    typeof report.valid === "boolean",
    "Diagnostic validity is missing."
  );

  return {
    ...report,
    total,
    passed,
    failed,
    skipped,
    valid: report.valid && failed === 0,
    results
  };

}

// ==================================================
// 03. ISOLATED MODULE EXECUTION
// ==================================================

function executeModuleSuite(
  suite,
  {
    signal,
    onStarted = () => {}
  } = {}
) {

  return new Promise((resolve, reject) => {

    if (signal?.aborted) {

      reject(
        new DOMException(
          "Diagnostic execution cancelled.",
          "AbortError"
        )
      );

      return;

    }

    const runId = createRunId();
    const startedAt = performance.now();

    const iframe =
      document.createElement("iframe");

    const url = new URL(SANDBOX_URL.href);

    url.searchParams.set("suite", suite.id);
    url.searchParams.set("run", runId);

    iframe.title =
      `DUAL Diagnostics: ${suite.id}`;

    iframe.hidden = true;

    iframe.setAttribute(
      "aria-hidden",
      "true"
    );

    iframe.setAttribute(
      "sandbox",
      "allow-scripts allow-same-origin"
    );

    let settled = false;
    let ready = false;
    let executionStarted = false;
    let timer = null;

    function cleanup() {

      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }

      window.removeEventListener(
        "message",
        handleMessage
      );

      signal?.removeEventListener(
        "abort",
        handleAbort
      );

      iframe.removeEventListener(
        "error",
        handleFrameError
      );

      iframe.remove();

    }

    function finish(error, result = null) {

      if (settled) return;

      settled = true;

      cleanup();

      if (error) {
        reject(error);
      } else {
        resolve(result);
      }

    }

    function handleAbort() {

      finish(
        new DOMException(
          "Diagnostic execution cancelled.",
          "AbortError"
        )
      );

    }

    function handleFrameError() {

      finish(
        new Error(
          `Diagnostic sandbox failed: ${suite.id}`
        )
      );

    }

    function sendStart() {

      iframe.contentWindow.postMessage(

        {
          protocol: PROTOCOL,
          version: PROTOCOL_VERSION,
          type: "start",
          runId,
          suiteId: suite.id,
          payload: {}
        },

        ORIGIN

      );

    }

    function isValidMessage(event) {

      const message = event.data;

      return Boolean(

        event.origin === ORIGIN &&

        event.source === iframe.contentWindow &&

        message &&

        typeof message === "object" &&

        message.protocol === PROTOCOL &&

        message.version === PROTOCOL_VERSION &&

        message.runId === runId &&

        message.suiteId === suite.id

      );

    }

    function handleMessage(event) {

      if (
        settled ||
        !isValidMessage(event)
      ) {

        return;

      }

      const message = event.data;
      const payload = message.payload || {};

      try {

        switch (message.type) {

          case "ready": {

            if (ready) return;

            assert(
              payload.capabilities
                ?.isolatedJavaScriptContext === true,
              "Sandbox isolation is unavailable."
            );

            ready = true;

            sendStart();

            break;

          }

          case "started": {

            assert(
              ready,
              "Unexpected diagnostic start."
            );

            if (executionStarted) return;

            executionStarted = true;

            onStarted({
              suiteId: suite.id,
              runId,
              timestamp: payload.timestamp
            });

            break;

          }

          case "result": {

            assert(
              ready && executionStarted,
              "Unexpected diagnostic report."
            );

            const report =
              normalizeDiagnosticReport(
                payload.report
              );

            const runtimeErrors =
              Array.isArray(payload.runtimeErrors)
                ? payload.runtimeErrors.map(String)
                : [];

            const storageIntegrity =
              payload.storageIntegrity || null;

            const valid =

              report.valid &&

              report.failed === 0 &&

              runtimeErrors.length === 0 &&

              storageIntegrity?.unchanged === true;

            finish(null, {

              runId,

              suiteId: suite.id,

              status: valid
                ? STATUS.PASSED
                : STATUS.FAILED,

              report: {
                ...report,
                valid
              },

              runtimeErrors,

              storageIntegrity,

              duration:
                performance.now() - startedAt

            });

            break;

          }

          case "error": {

            const error = new Error(

              payload.message ||

              "Diagnostic sandbox error."

            );

            error.runtimeErrors =
              Array.isArray(payload.runtimeErrors)
                ? payload.runtimeErrors.map(String)
                : [];

            error.storageIntegrity =
              payload.storageIntegrity || null;

            finish(error);

            break;

          }

        }

      } catch (error) {

        finish(error);

      }

    }

    window.addEventListener(
      "message",
      handleMessage
    );

    signal?.addEventListener(
      "abort",
      handleAbort,
      { once: true }
    );

    iframe.addEventListener(
      "error",
      handleFrameError,
      { once: true }
    );

    timer = setTimeout(() => {

      const error = new Error(

        `Diagnostic timeout: ${suite.id} ` +

        `(${suite.timeoutMs} ms).`

      );

      error.code = "DIAGNOSTIC_TIMEOUT";

      finish(error);

    }, suite.timeoutMs);

    try {

      iframe.src = url.href;

      document.body.append(iframe);

    } catch (error) {

      finish(error);

    }

  });

}

// ==================================================
// 04. RUNNER FACTORY
// ==================================================

export function createDiagnosticsRunner() {

  let state = RUNNER_STATES.IDLE;

  let currentRunId = null;
  let currentSuiteId = null;

  let startedAt = null;
  let finishedAt = null;
  let startTime = null;

  let executionPlan = null;
  let abortController = null;

  let destroyed = false;

  const results = [];
  const listeners = new Set();

  // ==================================================
  // 05. STATISTICS
  // ==================================================

  function getStatistics() {

    const statistics = {

      suites: {
        total: results.length,
        pending: 0,
        running: 0,
        passed: 0,
        failed: 0,
        skipped: 0,
        error: 0
      },

      tests: {
        total: 0,
        passed: 0,
        failed: 0,
        skipped: 0
      },

      runtimeErrors: 0,
      storageViolations: 0

    };

    for (const result of results) {

      if (
        Object.hasOwn(
          statistics.suites,
          result.status
        )
      ) {

        statistics.suites[result.status]++;

      }

      if (result.report) {

        statistics.tests.total +=
          result.report.total;

        statistics.tests.passed +=
          result.report.passed;

        statistics.tests.failed +=
          result.report.failed;

        statistics.tests.skipped +=
          result.report.skipped ?? 0;

      }

      statistics.runtimeErrors +=
        result.runtimeErrors?.length || 0;

      if (
        result.storageIntegrity
          ?.unchanged === false
      ) {

        statistics.storageViolations++;

      }

    }

    const completed =

      statistics.suites.passed +

      statistics.suites.failed +

      statistics.suites.skipped +

      statistics.suites.error;

    return {

      ...statistics,

      completed,

      progress: results.length

        ? completed / results.length

        : 0

    };

  }

  // ==================================================
  // 06. RUNNER STATE
  // ==================================================

  function getState() {

    const statistics =
      getStatistics();

    return {

      version: DIAGNOSTICS_RUNNER_VERSION,

      state,

      destroyed,

      runId: currentRunId,

      currentSuiteId,

      startedAt,

      finishedAt,

      running:

        state === RUNNER_STATES.RUNNING ||

        state === RUNNER_STATES.STOPPING,

      duration:

        startTime === null

          ? 0

          : finishedAt

            ? Date.parse(finishedAt) -
              Date.parse(startedAt)

            : performance.now() - startTime,

      statistics,

      results: clone(results),

      plan: executionPlan
        ? clone(executionPlan)
        : null

    };

  }

  function notify(type, detail = {}) {

    if (destroyed) return;

    const event = {

      type,

      timestamp: nowISO(),

      detail: clone(detail),

      state: getState()

    };

    for (const listener of [...listeners]) {

      try {

        listener(event);

      } catch (error) {

        console.error(

          "[DUAL.] Diagnostic listener failed.",

          error

        );

      }

    }

  }

  function subscribe(listener) {

    assert(
      !destroyed,
      "Diagnostics runner is destroyed."
    );

    if (typeof listener !== "function") {

      throw new TypeError(
        "Diagnostic listener must be a function."
      );

    }

    listeners.add(listener);

    return () => listeners.delete(listener);

  }

  // ==================================================
  // 07. RESULT MANAGEMENT
  // ==================================================

  function createResult(suite) {

    return {

      id: suite.id,

      name: suite.name,

      group: suite.group,

      foundation: suite.foundation,

      type: suite.type,

      status: STATUS.PENDING,

      startedAt: null,

      finishedAt: null,

      duration: 0,

      reason: null,

      error: null,

      report: null,

      runtimeErrors: [],

      storageIntegrity: null

    };

  }

  function updateResult(id, patch) {

    const result = results.find(
      item => item.id === id
    );

    assert(
      result,
      `Unknown diagnostic result: ${id}`
    );

    Object.assign(result, patch);

    notify(
      "suite-updated",
      { suiteId: id }
    );

    return result;

  }

  // ==================================================
  // 08. INDIVIDUAL SUITE EXECUTION
  // ==================================================

  async function executeSuite(suite) {

    const signal =
      abortController.signal;

    const begin =
      performance.now();

    currentSuiteId = suite.id;

    updateResult(suite.id, {

      status: STATUS.RUNNING,

      startedAt: nowISO()

    });

    notify(
      "suite-started",
      { suiteId: suite.id }
    );

    try {

      assert(
        suite.enabled,
        "Diagnostic suite is disabled."
      );

      assert(
        suite.automated,
        "Manual diagnostic execution required."
      );

      assert(
        suite.isolation === true,
        "Diagnostic isolation is required."
      );

      if (
        suite.type !== registry.types.MODULE
      ) {

        throw new Error(

          "Automated page execution is not connected."

        );

      }

      assert(
        !suite.persistentStorage,
        "Persistent storage requires page execution."
      );

      assert(
        !suite.reloadRequired,
        "Page reload requires page execution."
      );

      const outcome =
        await executeModuleSuite(

          suite,

          {

            signal,

            onStarted(detail) {

              notify(
                "sandbox-started",
                detail
              );

            }

          }

        );

      updateResult(suite.id, {

        status: outcome.status,

        report: outcome.report,

        runtimeErrors:
          outcome.runtimeErrors,

        storageIntegrity:
          outcome.storageIntegrity,

        duration:
          performance.now() - begin,

        finishedAt: nowISO()

      });

    } catch (error) {

      const cancelled =

        signal.aborted ||

        error.name === "AbortError";

      updateResult(suite.id, {

        status: cancelled

          ? STATUS.SKIPPED

          : STATUS.ERROR,

        reason: cancelled

          ? "cancelled"

          : error.code || "execution-error",

        error: errorMessage(error),

        runtimeErrors:
          error.runtimeErrors || [],

        storageIntegrity:
          error.storageIntegrity || null,

        duration:
          performance.now() - begin,

        finishedAt: nowISO()

      });

    } finally {

      currentSuiteId = null;

      notify(
        "suite-finished",
        { suiteId: suite.id }
      );

    }

  }

  // ==================================================
  // 09. RUN EXECUTION
  // ==================================================

  async function run({

    ids = null,

    group = null,

    foundation = null

  } = {}) {

    assert(
      !destroyed,
      "Diagnostics runner is destroyed."
    );

    if (

      state === RUNNER_STATES.RUNNING ||

      state === RUNNER_STATES.STOPPING

    ) {

      throw new Error(
        "A diagnostic run is already active."
      );

    }

    const plan = registry.createPlan({

      ids,

      group,

      foundation,

      automatedOnly: true

    });

    assert(
      plan.selected > 0,
      "No diagnostic suites selected."
    );

    executionPlan = plan;

    results.length = 0;

    const runnableIds = new Set(

      plan.suites.map(
        suite => suite.id
      )

    );

    const skippedMap = new Map(

      plan.skippedSuites.map(
        suite => [suite.id, suite.reason]
      )

    );

    const selectedSuites =

      registry.getSuites({

        group,

        foundation,

        includeDisabled: true

      }).filter(suite =>

        runnableIds.has(suite.id) ||

        skippedMap.has(suite.id)

      );

    for (const suite of selectedSuites) {

      const result = createResult(suite);

      if (skippedMap.has(suite.id)) {

        result.status = STATUS.SKIPPED;

        result.reason =
          skippedMap.get(suite.id);

      }

      results.push(result);

    }

    currentRunId = createRunId();

    abortController =
      new AbortController();

    startedAt = nowISO();
    finishedAt = null;
    startTime = performance.now();

    state = RUNNER_STATES.RUNNING;

    notify("run-started", {

      runId: currentRunId,

      selected: plan.selected,

      runnable: plan.runnable,

      skipped: plan.skipped

    });

    try {

      for (const suite of plan.suites) {

        if (abortController.signal.aborted) {

          break;

        }

        await executeSuite(suite);

      }

    } finally {

      for (const result of results) {

        if (
          result.status === STATUS.PENDING ||
          result.status === STATUS.RUNNING
        ) {

          result.status = STATUS.SKIPPED;

          result.reason =

            abortController.signal.aborted

              ? "cancelled"

              : "not-executed";

          result.finishedAt = nowISO();

        }

      }

      const cancelled =
        abortController.signal.aborted;

      currentSuiteId = null;

      finishedAt = nowISO();

      state = RUNNER_STATES.COMPLETED;

      abortController = null;

      notify("run-finished", {

        runId: currentRunId,

        cancelled

      });

    }

    return getReport();

  }

  // ==================================================
  // 10. CONVENIENCE METHODS
  // ==================================================

  function runSuite(id) {

    return run({
      ids: [id]
    });

  }

  function runGroup(group) {

    return run({
      group
    });

  }

  function runFoundation(foundation) {

    return run({
      foundation
    });

  }

  function runAll() {

    return run();

  }

  // ==================================================
  // 11. CANCELLATION
  // ==================================================

  function stop() {

    if (
      state !== RUNNER_STATES.RUNNING ||
      !abortController
    ) {

      return false;

    }

    state = RUNNER_STATES.STOPPING;

    abortController.abort();

    notify("run-stopping");

    return true;

  }

  // ==================================================
  // 12. CONSOLIDATED REPORT
  // ==================================================

  function getReport() {

    const statistics =
      getStatistics();

    const complete =

      state === RUNNER_STATES.COMPLETED;

    const executedSuites =

      statistics.suites.passed +

      statistics.suites.failed +

      statistics.suites.error;

    const valid =

      complete &&

      executedSuites > 0 &&

      statistics.suites.failed === 0 &&

      statistics.suites.error === 0 &&

      statistics.tests.failed === 0 &&

      statistics.runtimeErrors === 0 &&

      statistics.storageViolations === 0;

    return {

      suite: "DUAL Diagnostics Center",

      version: DIAGNOSTICS_RUNNER_VERSION,

      registryVersion: registry.version,

      runId: currentRunId,

      timestamp: finishedAt || nowISO(),

      startedAt,

      finishedAt,

      duration: getState().duration,

      complete,

      valid,

      fullCoverage:

        complete &&

        statistics.suites.skipped === 0 &&

        statistics.tests.skipped === 0 &&

        statistics.suites.error === 0,

      statistics,

      suites: clone(results)

    };

  }

  // ==================================================
  // 13. TEXT REPORT
  // ==================================================

  function createTextReport({

    failedOnly = false

  } = {}) {

    const report =
      getReport();

    const stats =
      report.statistics;

    const lines = [

      "DUAL. — Diagnostics Center",

      report.timestamp,

      `Runner: ${report.version}`,

      `Run: ${report.runId || "not-started"}`,

      `Duration: ${(report.duration / 1000).toFixed(2)} s`,

      ""

    ];

    for (const suite of report.suites) {

      if (

        failedOnly &&

        suite.status === STATUS.PASSED

      ) {

        continue;

      }

      lines.push(

        `=== ${suite.name} ===`,

        `ID: ${suite.id}`,

        `Foundation: ${suite.foundation}`,

        `Status: ${suite.status.toUpperCase()}`

      );

      if (suite.reason) {

        lines.push(
          `Reason: ${suite.reason}`
        );

      }

      if (suite.error) {

        lines.push(
          `Error: ${suite.error}`
        );

      }

      if (suite.report) {

        lines.push(

          `Total: ${suite.report.total}`,

          `PASS: ${suite.report.passed}`,

          `FAIL: ${suite.report.failed}`,

          `SKIP: ${suite.report.skipped ?? 0}`,

          ""

        );

        for (const [index, item] of

          suite.report.results.entries()) {

          if (
            failedOnly &&
            item.status === "PASS"
          ) {

            continue;

          }

          lines.push(

            `${item.status} ` +

            `${String(index + 1).padStart(3, "0")}. ` +

            `${item.group} / ${item.name}` +

            (

              item.error

                ? ` — ${item.error}`

                : ""

            )

          );

        }

        lines.push("", "Coverage:");

        for (const [key, value] of

          Object.entries(
            suite.report.coverage || {}
          )) {

          lines.push(

            `${key}: ` +

            `${value ? "TESTED" : "NOT TESTED"}`

          );

        }

      }

      for (const error of
        suite.runtimeErrors || []) {

        lines.push(
          `Runtime error: ${error}`
        );

      }

      if (suite.storageIntegrity) {

        lines.push(

          "Storage integrity: " +

          (

            suite.storageIntegrity.unchanged

              ? "PASS"

              : "FAIL"

          )

        );

      }

      lines.push("");

    }

    lines.push(

      "=== CONSOLIDATED RESULT ===",

      `Suites: ${stats.suites.total}`,

      `Passed suites: ${stats.suites.passed}`,

      `Failed suites: ${stats.suites.failed}`,

      `Skipped suites: ${stats.suites.skipped}`,

      `Execution errors: ${stats.suites.error}`,

      "",

      `Total tests: ${stats.tests.total}`,

      `PASS: ${stats.tests.passed}`,

      `FAIL: ${stats.tests.failed}`,

      `SKIP: ${stats.tests.skipped}`,

      "",

      `Runtime errors: ${stats.runtimeErrors}`,

      `Storage violations: ${stats.storageViolations}`,

      `Complete: ${report.complete}`,

      `Valid: ${report.valid}`,

      `Full coverage: ${report.fullCoverage}`

    );

    return lines.join("\n");

  }

  // ==================================================
  // 14. RESET AND CLEANUP
  // ==================================================

  function reset() {

    assert(
      !destroyed,
      "Diagnostics runner is destroyed."
    );

    if (

      state === RUNNER_STATES.RUNNING ||

      state === RUNNER_STATES.STOPPING

    ) {

      return false;

    }

    results.length = 0;

    executionPlan = null;

    currentRunId = null;
    currentSuiteId = null;

    startedAt = null;
    finishedAt = null;
    startTime = null;

    state = RUNNER_STATES.IDLE;

    notify("runner-reset");

    return true;

  }

  function destroy() {

    if (destroyed) return;

    destroyed = true;

    abortController?.abort();

    listeners.clear();

  }

  // ==================================================
  // 15. PUBLIC API
  // ==================================================

  return Object.freeze({

    version: DIAGNOSTICS_RUNNER_VERSION,

    run,

    runSuite,

    runGroup,

    runFoundation,

    runAll,

    stop,

    reset,

    destroy,

    subscribe,

    getState,

    getStatistics,

    getReport,

    createTextReport

  });

}

export default createDiagnosticsRunner;
