
// ==================================================
// DUAL. — Idle Monitor Diagnostics
// Foundation 01.8
// Version: 1.0.0
// ==================================================

export async function runIdleMonitorTests() {

  const results = [];
  const startedAt = performance.now();

  const MINUTE = 60_000;
  const START = Date.UTC(2027, 0, 15, 12);

  let createIdleMonitor;
  let defaults;
  let version;

  // ==================================================
  // 01. TEST UTILITIES
  // ==================================================

  function assert(condition, message) {
    if (!condition) {
      throw new Error(message || "Assertion failed.");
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

  async function expectError(action, type) {

    let caught = null;

    try {
      await action();
    } catch (error) {
      caught = error;
    }

    assert(caught, "Expected an error.");

    if (type) {
      assert(caught instanceof type);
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

  function deferred() {

    let resolve;
    let reject;

    const promise = new Promise((a, b) => {
      resolve = a;
      reject = b;
    });

    return { promise, resolve, reject };

  }

  function createReport() {

    const passed = results.filter(
      item => item.status === "PASS"
    ).length;

    const failed = results.length - passed;

    return {

      suite: "DUAL Idle Monitor",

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
        idleMonitor: Boolean(createIdleMonitor),
        simulatedTime: Boolean(createIdleMonitor),
        timeoutBoundary: Boolean(createIdleMonitor),
        activityPolicy: Boolean(createIdleMonitor),
        asynchronousRequests: Boolean(createIdleMonitor),
        retryPolicy: Boolean(createIdleMonitor),
        resourceCleanup: Boolean(createIdleMonitor),
        fullWorkspaceIntegration: false,
        nativeTrustedActivity: false,
        operatingSystemSleep: false
      },

      results

    };

  }

  // ==================================================
  // 02. ISOLATED VIRTUAL CLOCK
  // ==================================================

  async function withMonitor(action, options = {}) {

    const originalNow = Date.now;
    const originalSetTimeout = window.setTimeout;
    const originalClearTimeout = window.clearTimeout;

    const timers = new Map();
    const errors = [];

    let now = START;
    let timerId = 0;
    let idleCalls = 0;
    let permissionCalls = 0;

    let allowed = true;
    let idleResult = true;

    let monitor;

    try {

      Date.now = () => now;

      window.setTimeout = (
        callback,
        delay = 0,
        ...args
      ) => {

        const id = ++timerId;

        timers.set(id, {
          callback,
          args,
          dueAt: now + Math.max(0, Number(delay) || 0)
        });

        return id;

      };

      window.clearTimeout = id => {
        timers.delete(id);
      };

      monitor = createIdleMonitor({

        canLock: async () => {

          permissionCalls++;

          if (options.canLock) {
            return options.canLock();
          }

          return allowed;

        },

        onIdle: async () => {

          idleCalls++;

          if (options.onIdle) {
            return options.onIdle();
          }

          return idleResult;

        },

        onError: error => {
          errors.push(error);
        },

        enabled: options.enabled ?? true,

        timeoutMinutes:
          options.timeoutMinutes ?? 15

      });

      const environment = {

        monitor,

        errors,

        timers,

        now: () => now,

        advance(milliseconds) {
          now += milliseconds;
        },

        setTime(value) {
          now = value;
        },

        setAllowed(value) {
          allowed = value;
        },

        setIdleResult(value) {
          idleResult = value;
        },

        getIdleCalls() {
          return idleCalls;
        },

        getPermissionCalls() {
          return permissionCalls;
        },

        getNextDelay() {

          if (!timers.size) return null;

          return Math.max(
            0,
            Math.min(
              ...Array.from(
                timers.values(),
                timer => timer.dueAt
              )
            ) - now
          );

        },

        async flushMicrotasks() {

          for (let i = 0; i < 20; i++) {
            await Promise.resolve();
          }

        },

        async runDueTimers() {

          let iterations = 0;

          while (true) {

            const due = [...timers.entries()]
              .filter(
                ([, timer]) => timer.dueAt <= now
              )
              .sort(
                (a, b) => a[1].dueAt - b[1].dueAt
              );

            if (!due.length) break;

            if (++iterations > 100) {
              throw new Error(
                "Virtual timer loop exceeded limit."
              );
            }

            for (const [id, timer] of due) {

              if (!timers.has(id)) continue;

              timers.delete(id);

              timer.callback(...timer.args);

            }

            for (let i = 0; i < 20; i++) {
              await Promise.resolve();
            }

          }

        }

      };

      await action(environment);

    } finally {

      try {
        monitor?.destroy();
      } finally {

        timers.clear();

        Date.now = originalNow;

        window.setTimeout = originalSetTimeout;

        window.clearTimeout = originalClearTimeout;

      }

    }

  }

  // ==================================================
  // 03. MODULE REGISTRATION
  // ==================================================

  const ready = await test(

    "Idle Setup",

    "Load idle monitor module",

    async () => {

      const module =
        await import("../../core/idle-monitor.js");

      createIdleMonitor = module.createIdleMonitor;

      defaults = module.IDLE_DEFAULTS;

      version = module.IDLE_MONITOR_VERSION;

      equal(typeof createIdleMonitor, "function");

      assert(defaults);

      assert(version);

    }

  );

  if (!ready) {
    return createReport();
  }

  await test(
    "Idle Setup",
    "Default timeout is 15 minutes",
    () => {
      equal(defaults.timeoutMinutes, 15);
    }
  );

  await test(
    "Idle Setup",
    "Automatic break enabled by default",
    () => {
      equal(defaults.enabled, true);
    }
  );

  await test(
    "Idle Setup",
    "Retry interval is five seconds",
    () => {
      equal(defaults.retryIntervalMs, 5000);
    }
  );

  await test(
    "Idle Setup",
    "Default configuration is immutable",
    () => {
      equal(Object.isFrozen(defaults), true);
    }
  );

  // ==================================================
  // 04. CONFIGURATION VALIDATION
  // ==================================================

  await test(
    "Configuration",
    "Missing permission callback rejected",
    async () => {

      await expectError(() =>
        createIdleMonitor({
          onIdle: async () => true
        })
      );

    }
  );

  await test(
    "Configuration",
    "Missing idle callback rejected",
    async () => {

      await expectError(() =>
        createIdleMonitor({
          canLock: async () => true
        })
      );

    }
  );

  for (const timeout of [
    -1,
    0,
    0.5,
    121,
    Infinity,
    NaN,
    "invalid"
  ]) {

    await test(
      "Configuration",
      `Reject timeout ${String(timeout)}`,
      async () => {

        await expectError(

          () => createIdleMonitor({

            canLock: async () => true,

            onIdle: async () => true,

            timeoutMinutes: timeout

          }),

          RangeError

        );

      }
    );

  }

  for (const timeout of [1, 15, 30, 60, 120]) {

    await test(
      "Configuration",
      `Accept timeout ${timeout} minutes`,
      () => withMonitor(({ monitor }) => {

        equal(
          monitor.getDiagnostics().timeoutMinutes,
          timeout
        );

      }, {
        timeoutMinutes: timeout
      })
    );

  }

  // ==================================================
  // 05. INITIALIZATION AND LIFECYCLE
  // ==================================================

  await test(
    "Lifecycle",
    "New monitor is inactive",
    () => withMonitor(({ monitor }) => {

      const state = monitor.getDiagnostics();

      equal(state.initialized, false);
      equal(state.running, false);
      equal(state.automaticBreaks, 0);

    })
  );

  await test(
    "Lifecycle",
    "Resume before initialization rejected",
    () => withMonitor(({ monitor }) => {

      equal(monitor.resume(), false);

    })
  );

  await test(
    "Lifecycle",
    "Initialization does not start idle countdown",
    () => withMonitor(({ monitor, timers }) => {

      monitor.initialize();

      equal(
        monitor.getDiagnostics().initialized,
        true
      );

      equal(
        monitor.getDiagnostics().running,
        false
      );

      equal(timers.size, 0);

    })
  );

  await test(
    "Lifecycle",
    "Duplicate initialization is safe",
    () => withMonitor(({ monitor, timers }) => {

      monitor.initialize();
      monitor.initialize();

      equal(
        monitor.getDiagnostics().initialized,
        true
      );

      equal(timers.size, 0);

    })
  );

  await test(
    "Lifecycle",
    "Resume starts countdown",
    () => withMonitor(({
      monitor,
      getNextDelay
    }) => {

      monitor.initialize();

      equal(monitor.resume(), true);

      equal(
        monitor.getDiagnostics().running,
        true
      );

      equal(getNextDelay(), 15 * MINUTE);

    })
  );

  await test(
    "Lifecycle",
    "Repeated resume does not reset countdown",
    () => withMonitor(({ monitor, advance }) => {

      monitor.initialize();
      monitor.resume();

      advance(5 * MINUTE);

      monitor.resume();

      equal(
        monitor.getDiagnostics().idleMilliseconds,
        5 * MINUTE
      );

    })
  );

  await test(
    "Lifecycle",
    "Pause clears countdown",
    () => withMonitor(({ monitor, timers }) => {

      monitor.initialize();
      monitor.resume();
      monitor.pause();

      equal(timers.size, 0);

      equal(
        monitor.getDiagnostics().running,
        false
      );

      equal(
        monitor.getDiagnostics().remainingMilliseconds,
        null
      );

    })
  );

  await test(
    "Lifecycle",
    "Resume after pause starts fresh countdown",
    () => withMonitor(({ monitor, advance }) => {

      monitor.initialize();
      monitor.resume();

      advance(10 * MINUTE);

      monitor.pause();

      advance(60 * MINUTE);

      monitor.resume();

      equal(
        monitor.getDiagnostics().idleMilliseconds,
        0
      );

      equal(
        monitor.getDiagnostics().remainingMilliseconds,
        15 * MINUTE
      );

    })
  );

  // ==================================================
  // 06. EXACT TIMEOUT BOUNDARY
  // ==================================================

  await test(
    "Timeout Boundary",
    "14 minutes 59.999 seconds does not lock",
    () => withMonitor(async ({
      monitor,
      advance,
      getIdleCalls,
      getNextDelay
    }) => {

      monitor.initialize();
      monitor.resume();

      advance(15 * MINUTE - 1);

      equal(await monitor.checkIdle(), false);

      equal(getIdleCalls(), 0);

      equal(getNextDelay(), 1);

    })
  );

  await test(
    "Timeout Boundary",
    "Exactly 15 minutes triggers automatic break",
    () => withMonitor(async ({
      monitor,
      advance,
      getIdleCalls
    }) => {

      monitor.initialize();
      monitor.resume();

      advance(15 * MINUTE);

      equal(await monitor.checkIdle(), true);

      equal(getIdleCalls(), 1);

      equal(
        monitor.getDiagnostics().automaticBreaks,
        1
      );

    })
  );

  await test(
    "Timeout Boundary",
    "Automatic break pauses monitor",
    () => withMonitor(async ({
      monitor,
      advance,
      timers
    }) => {

      monitor.initialize();
      monitor.resume();

      advance(15 * MINUTE);

      await monitor.checkIdle();

      equal(
        monitor.getDiagnostics().running,
        false
      );

      equal(timers.size, 0);

    })
  );

  await test(
    "Timeout Boundary",
    "Scheduled timer triggers without manual check",
    () => withMonitor(async ({
      monitor,
      advance,
      runDueTimers,
      getIdleCalls
    }) => {

      monitor.initialize();
      monitor.resume();

      advance(15 * MINUTE);

      await runDueTimers();

      equal(getIdleCalls(), 1);

      equal(
        monitor.getDiagnostics().automaticBreaks,
        1
      );

    })
  );

  await test(
    "Timeout Boundary",
    "Long inactivity triggers only one break",
    () => withMonitor(async ({
      monitor,
      advance,
      getIdleCalls
    }) => {

      monitor.initialize();
      monitor.resume();

      advance(8 * 60 * MINUTE);

      await monitor.checkIdle();

      await monitor.checkIdle();

      await monitor.checkIdle();

      equal(getIdleCalls(), 1);

    })
  );

  await test(
    "Timeout Boundary",
    "Explicit resume allows another break",
    () => withMonitor(async ({
      monitor,
      advance,
      getIdleCalls
    }) => {

      monitor.initialize();
      monitor.resume();

      advance(15 * MINUTE);

      await monitor.checkIdle();

      monitor.resume();

      advance(15 * MINUTE);

      await monitor.checkIdle();

      equal(getIdleCalls(), 2);

      equal(
        monitor.getDiagnostics().automaticBreaks,
        2
      );

    })
  );

  // ==================================================
  // 07. ACTIVITY POLICY
  // ==================================================

  await test(
    "Activity",
    "Explicit reset restarts inactivity countdown",
    () => withMonitor(({ monitor, advance }) => {

      monitor.initialize();
      monitor.resume();

      advance(12 * MINUTE);

      equal(monitor.reset(), true);

      equal(
        monitor.getDiagnostics().idleMilliseconds,
        0
      );

      equal(
        monitor.getDiagnostics().remainingMilliseconds,
        15 * MINUTE
      );

    })
  );

  await test(
    "Activity",
    "Reset while paused is rejected",
    () => withMonitor(({ monitor }) => {

      monitor.initialize();

      equal(monitor.reset(), false);

    })
  );

  for (const eventName of [
    "pointerdown",
    "pointermove",
    "keydown",
    "wheel",
    "touchstart",
    "touchmove",
    "input"
  ]) {

    await test(
      "Activity",
      `Synthetic ${eventName} does not reset countdown`,
      () => withMonitor(({ monitor, advance }) => {

        monitor.initialize();
        monitor.resume();

        advance(10 * MINUTE);

        window.dispatchEvent(
          new Event(eventName)
        );

        equal(
          monitor.getDiagnostics().idleMilliseconds,
          10 * MINUTE
        );

      })
    );

  }

  await test(
    "Activity",
    "Focus before deadline does not reset countdown",
    () => withMonitor(async ({
      monitor,
      advance,
      flushMicrotasks,
      getIdleCalls
    }) => {

      monitor.initialize();
      monitor.resume();

      advance(10 * MINUTE);

      window.dispatchEvent(
        new Event("focus")
      );

      await flushMicrotasks();

      equal(getIdleCalls(), 0);

      equal(
        monitor.getDiagnostics().idleMilliseconds,
        10 * MINUTE
      );

    })
  );

  for (const eventName of ["focus", "pageshow"]) {

    await test(
      "Activity",
      `${eventName}: expired countdown triggers break`,
      () => withMonitor(async ({
        monitor,
        advance,
        flushMicrotasks,
        getIdleCalls
      }) => {

        monitor.initialize();
        monitor.resume();

        advance(30 * MINUTE);

        window.dispatchEvent(
          new Event(eventName)
        );

        await flushMicrotasks();

        equal(getIdleCalls(), 1);

      })
    );

  }

  // ==================================================
  // 08. RETRY POLICY
  // ==================================================

  await test(
    "Retry Policy",
    "Critical operation prevents automatic break",
    () => withMonitor(async ({
      monitor,
      advance,
      setAllowed,
      getIdleCalls
    }) => {

      monitor.initialize();
      monitor.resume();

      setAllowed(false);

      advance(15 * MINUTE);

      equal(await monitor.checkIdle(), false);

      equal(getIdleCalls(), 0);

      equal(
        monitor.getDiagnostics().running,
        true
      );

    })
  );

  await test(
    "Retry Policy",
    "Denied lock schedules five-second retry",
    () => withMonitor(async ({
      monitor,
      advance,
      setAllowed,
      getNextDelay
    }) => {

      monitor.initialize();
      monitor.resume();

      setAllowed(false);

      advance(15 * MINUTE);

      await monitor.checkIdle();

      equal(getNextDelay(), 5000);

    })
  );

  await test(
    "Retry Policy",
    "Break triggers when critical operation completes",
    () => withMonitor(async ({
      monitor,
      advance,
      setAllowed,
      runDueTimers,
      getIdleCalls
    }) => {

      monitor.initialize();
      monitor.resume();

      setAllowed(false);

      advance(15 * MINUTE);

      await monitor.checkIdle();

      equal(getIdleCalls(), 0);

      setAllowed(true);

      advance(5000);

      await runDueTimers();

      equal(getIdleCalls(), 1);

    })
  );

  await test(
    "Retry Policy",
    "Failed lock does not count as completed break",
    () => withMonitor(async ({
      monitor,
      advance,
      setIdleResult
    }) => {

      monitor.initialize();
      monitor.resume();

      setIdleResult(false);

      advance(15 * MINUTE);

      equal(await monitor.checkIdle(), false);

      equal(
        monitor.getDiagnostics().automaticBreaks,
        0
      );

      equal(
        monitor.getDiagnostics().running,
        true
      );

    })
  );

  await test(
    "Retry Policy",
    "Failed lock schedules retry",
    () => withMonitor(async ({
      monitor,
      advance,
      setIdleResult,
      getNextDelay
    }) => {

      monitor.initialize();
      monitor.resume();

      setIdleResult(false);

      advance(15 * MINUTE);

      await monitor.checkIdle();

      equal(getNextDelay(), 5000);

    })
  );

  await test(
    "Retry Policy",
    "Permission error is reported and retried",
    () => withMonitor(async ({
      monitor,
      advance,
      errors,
      getNextDelay
    }) => {

      monitor.initialize();
      monitor.resume();

      advance(15 * MINUTE);

      equal(await monitor.checkIdle(), false);

      equal(errors.length, 1);

      equal(
        errors[0].message,
        "Diagnostic permission error."
      );

      equal(getNextDelay(), 5000);

    }, {

      canLock: async () => {
        throw new Error(
          "Diagnostic permission error."
        );
      }

    })
  );

  await test(
    "Retry Policy",
    "Lock error is reported and retried",
    () => withMonitor(async ({
      monitor,
      advance,
      errors,
      getNextDelay
    }) => {

      monitor.initialize();
      monitor.resume();

      advance(15 * MINUTE);

      equal(await monitor.checkIdle(), false);

      equal(errors.length, 1);

      equal(getNextDelay(), 5000);

      equal(
        monitor.getDiagnostics().automaticBreaks,
        0
      );

    }, {

      onIdle: async () => {
        throw new Error(
          "Diagnostic lock error."
        );
      }

    })
  );

  // ==================================================
  // 09. LIVE CONFIGURATION
  // ==================================================

  await test(
    "Live Configuration",
    "Disabled monitor does not schedule timers",
    () => withMonitor(({ monitor, timers }) => {

      monitor.initialize();
      monitor.resume();

      equal(timers.size, 0);

      equal(
        monitor.getDiagnostics().enabled,
        false
      );

    }, {
      enabled: false
    })
  );

  await test(
    "Live Configuration",
    "Disabled monitor cannot lock",
    () => withMonitor(async ({
      monitor,
      advance,
      getIdleCalls
    }) => {

      monitor.initialize();
      monitor.resume();

      advance(60 * MINUTE);

      equal(await monitor.checkIdle(), false);

      equal(getIdleCalls(), 0);

    }, {
      enabled: false
    })
  );

  await test(
    "Live Configuration",
    "Disabling active monitor clears timer",
    () => withMonitor(({ monitor, timers }) => {

      monitor.initialize();
      monitor.resume();

      monitor.configure({
        enabled: false
      });

      equal(timers.size, 0);

      equal(
        monitor.getDiagnostics().remainingMilliseconds,
        null
      );

    })
  );

  await test(
    "Live Configuration",
    "Re-enabling monitor starts fresh countdown",
    () => withMonitor(({
      monitor,
      advance,
      getNextDelay
    }) => {

      monitor.initialize();
      monitor.resume();

      monitor.configure({
        enabled: false
      });

      advance(120 * MINUTE);

      monitor.configure({
        enabled: true
      });

      equal(getNextDelay(), 15 * MINUTE);

      equal(
        monitor.getDiagnostics().idleMilliseconds,
        0
      );

    })
  );

  await test(
    "Live Configuration",
    "Timeout change updates scheduled countdown",
    () => withMonitor(({
      monitor,
      advance,
      getNextDelay
    }) => {

      monitor.initialize();
      monitor.resume();

      advance(5 * MINUTE);

      monitor.configure({
        timeoutMinutes: 30
      });

      equal(
        monitor.getDiagnostics().timeoutMinutes,
        30
      );

      equal(getNextDelay(), 30 * MINUTE);

    })
  );

  await test(
    "Live Configuration",
    "Invalid timeout preserves previous configuration",
    () => withMonitor(async ({ monitor }) => {

      monitor.initialize();
      monitor.resume();

      await expectError(
        () => monitor.configure({
          timeoutMinutes: 0
        }),
        RangeError
      );

      equal(
        monitor.getDiagnostics().timeoutMinutes,
        15
      );

    })
  );

  await test(
    "Live Configuration",
    "Invalid enabled value rejected",
    () => withMonitor(async ({ monitor }) => {

      monitor.initialize();

      await expectError(
        () => monitor.configure({
          enabled: "false"
        }),
        TypeError
      );

      equal(
        monitor.getDiagnostics().enabled,
        true
      );

    })
  );

  // ==================================================
  // 10. CLOCK RECOVERY
  // ==================================================

  await test(
    "Clock Recovery",
    "Backward clock change resets countdown",
    () => withMonitor(async ({
      monitor,
      setTime,
      getIdleCalls
    }) => {

      monitor.initialize();
      monitor.resume();

      setTime(START - MINUTE);

      equal(await monitor.checkIdle(), false);

      equal(getIdleCalls(), 0);

      equal(
        monitor.getDiagnostics().idleMilliseconds,
        0
      );

    })
  );

  await test(
    "Clock Recovery",
    "Forward clock jump checks expired inactivity",
    () => withMonitor(async ({
      monitor,
      advance,
      getIdleCalls
    }) => {

      monitor.initialize();
      monitor.resume();

      advance(60 * MINUTE);

      equal(await monitor.checkIdle(), true);

      equal(getIdleCalls(), 1);

    })
  );

  await test(
    "Clock Recovery",
    "Midnight does not reset idle countdown",
    () => withMonitor(async ({
      monitor,
      setTime,
      advance,
      getIdleCalls
    }) => {

      setTime(
        Date.UTC(2027, 0, 15, 23, 50)
      );

      monitor.initialize();
      monitor.resume();

      advance(15 * MINUTE);

      equal(await monitor.checkIdle(), true);

      equal(getIdleCalls(), 1);

    })
  );

  // ==================================================
  // 11. ASYNCHRONOUS REQUEST PROTECTION
  // ==================================================

  {

    const permission = deferred();

    await test(
      "Async Requests",
      "Concurrent checks share one permission request",
      () => withMonitor(async ({
        monitor,
        advance,
        getPermissionCalls,
        getIdleCalls
      }) => {

        monitor.initialize();
        monitor.resume();

        advance(15 * MINUTE);

        const first = monitor.checkIdle();

        try {

          equal(
            monitor.getDiagnostics().requesting,
            true
          );

          equal(
            await monitor.checkIdle(),
            false
          );

          equal(getPermissionCalls(), 1);

        } finally {

          permission.resolve(true);

          await first;

        }

        equal(getIdleCalls(), 1);

      }, {

        canLock: () => permission.promise

      })
    );

  }

  {

    const permission = deferred();

    await test(
      "Async Requests",
      "Pause invalidates pending permission request",
      () => withMonitor(async ({
        monitor,
        advance,
        getIdleCalls
      }) => {

        monitor.initialize();
        monitor.resume();

        advance(15 * MINUTE);

        const pending = monitor.checkIdle();

        monitor.pause();

        permission.resolve(true);

        equal(await pending, false);

        equal(getIdleCalls(), 0);

        equal(
          monitor.getDiagnostics().running,
          false
        );

      }, {

        canLock: () => permission.promise

      })
    );

  }

  {

    const permission = deferred();

    await test(
      "Async Requests",
      "New countdown invalidates old permission request",
      () => withMonitor(async ({
        monitor,
        advance,
        getIdleCalls
      }) => {

        monitor.initialize();
        monitor.resume();

        advance(15 * MINUTE);

        const pending = monitor.checkIdle();

        monitor.pause();
        monitor.resume();

        permission.resolve(true);

        equal(await pending, false);

        equal(getIdleCalls(), 0);

        equal(
          monitor.getDiagnostics().running,
          true
        );

      }, {

        canLock: () => permission.promise

      })
    );

  }

  {

    const permission = deferred();

    await test(
      "Async Requests",
      "Reset during permission request prevents stale lock",
      () => withMonitor(async ({
        monitor,
        advance,
        getIdleCalls
      }) => {

        monitor.initialize();
        monitor.resume();

        advance(15 * MINUTE);

        const pending = monitor.checkIdle();

        monitor.reset();

        permission.resolve(true);

        equal(await pending, false);

        equal(getIdleCalls(), 0);

        equal(
          monitor.getDiagnostics().remainingMilliseconds,
          15 * MINUTE
        );

      }, {

        canLock: () => permission.promise

      })
    );

  }

  {

    const permission = deferred();

    await test(
      "Async Requests",
      "Disable during permission request prevents lock",
      () => withMonitor(async ({
        monitor,
        advance,
        getIdleCalls
      }) => {

        monitor.initialize();
        monitor.resume();

        advance(15 * MINUTE);

        const pending = monitor.checkIdle();

        monitor.configure({
          enabled: false
        });

        permission.resolve(true);

        equal(await pending, false);

        equal(getIdleCalls(), 0);

      }, {

        canLock: () => permission.promise

      })
    );

  }

  {

    const permission = deferred();

    await test(
      "Async Requests",
      "Destroy during permission request prevents lock",
      () => withMonitor(async ({
        monitor,
        advance,
        getIdleCalls,
        timers
      }) => {

        monitor.initialize();
        monitor.resume();

        advance(15 * MINUTE);

        const pending = monitor.checkIdle();

        monitor.destroy();

        permission.resolve(true);

        equal(await pending, false);

        equal(getIdleCalls(), 0);

        equal(timers.size, 0);

      }, {

        canLock: () => permission.promise

      })
    );

  }

  // ==================================================
  // 12. ASYNCHRONOUS RACE REGRESSION
  // ==================================================

  {

    const lock = deferred();

    await test(
      "Race Regression",
      "Old lock completion cannot pause newer countdown",
      () => withMonitor(async ({
        monitor,
        advance,
        flushMicrotasks,
        getIdleCalls
      }) => {

        monitor.initialize();
        monitor.resume();

        advance(15 * MINUTE);

        const pending = monitor.checkIdle();

        try {

          await flushMicrotasks();

          equal(getIdleCalls(), 1);

          monitor.pause();

          monitor.resume();

        } finally {

          lock.resolve(true);

          await pending;

        }

        equal(
          monitor.getDiagnostics().running,
          true,
          "Stale lock completion paused newer countdown."
        );

        equal(
          monitor.getDiagnostics().remainingMilliseconds,
          15 * MINUTE
        );

      }, {

        onIdle: () => lock.promise

      })
    );

  }

  {

    const lock = deferred();

    await test(
      "Race Regression",
      "Disabled monitor ignores stale lock completion",
      () => withMonitor(async ({
        monitor,
        advance,
        flushMicrotasks,
        getIdleCalls
      }) => {

        monitor.initialize();
        monitor.resume();

        advance(15 * MINUTE);

        const pending = monitor.checkIdle();

        try {

          await flushMicrotasks();

          equal(getIdleCalls(), 1);

          monitor.configure({
            enabled: false
          });

        } finally {

          lock.resolve(true);

          await pending;

        }

        equal(
          monitor.getDiagnostics().automaticBreaks,
          0,
          "Stale completion counted after disabling."
        );

      }, {

        onIdle: () => lock.promise

      })
    );

  }

  {

    const permission = deferred();

    let calls = 0;

    await test(
      "Race Regression",
      "Expired timer is not lost during stale request",
      () => withMonitor(async ({
        monitor,
        advance,
        runDueTimers,
        timers
      }) => {

        monitor.initialize();
        monitor.resume();

        advance(15 * MINUTE);

        const pending = monitor.checkIdle();

        try {

          monitor.pause();

          monitor.resume();

          advance(15 * MINUTE);

          await runDueTimers();

        } finally {

          permission.resolve(true);

          await pending;

        }

        assert(
          timers.size > 0 ||
          !monitor.getDiagnostics().running,
          "Active monitor lost its scheduled timer."
        );

      }, {

        canLock: () => {

          calls++;

          return calls === 1
            ? permission.promise
            : Promise.resolve(true);

        }

      })
    );

  }

  // ==================================================
  // 13. PRIVACY AND SESSION POLICY
  // ==================================================

  const policies = {

    scope: "application",

    persistentActivityTracking: false,

    measuresProductivity: false,

    endsSession: false,

    endsWorkingDay: false,

    requiresExplicitResume: true,

    operatingSystemActivityAccess: false

  };

  for (const [key, expected] of
    Object.entries(policies)) {

    await test(
      "Privacy Policy",
      `${key}: approved policy`,
      () => withMonitor(({ monitor }) => {

        equal(
          monitor.getDiagnostics().policy[key],
          expected
        );

      })
    );

  }

  // ==================================================
  // 14. RESOURCE CLEANUP
  // ==================================================

  await test(
    "Resource Cleanup",
    "Destroy clears all scheduled timers",
    () => withMonitor(({ monitor, timers }) => {

      monitor.initialize();
      monitor.resume();

      monitor.destroy();

      equal(timers.size, 0);

      equal(
        monitor.getDiagnostics().destroyed,
        true
      );

    })
  );

  await test(
    "Resource Cleanup",
    "Destroyed monitor cannot resume",
    () => withMonitor(({ monitor }) => {

      monitor.initialize();
      monitor.destroy();

      equal(monitor.resume(), false);

    })
  );

  await test(
    "Resource Cleanup",
    "Destroyed monitor cannot initialize again",
    () => withMonitor(async ({ monitor }) => {

      monitor.initialize();
      monitor.destroy();

      await expectError(
        () => monitor.initialize()
      );

    })
  );

  await test(
    "Resource Cleanup",
    "Destroy is idempotent",
    () => withMonitor(({ monitor, timers }) => {

      monitor.initialize();
      monitor.resume();

      monitor.destroy();
      monitor.destroy();

      equal(timers.size, 0);

      equal(
        monitor.getDiagnostics().destroyed,
        true
      );

    })
  );

  await test(
    "Resource Cleanup",
    "Destroyed monitor ignores wake events",
    () => withMonitor(async ({
      monitor,
      advance,
      flushMicrotasks,
      getIdleCalls
    }) => {

      monitor.initialize();
      monitor.resume();

      monitor.destroy();

      advance(60 * MINUTE);

      window.dispatchEvent(
        new Event("focus")
      );

      window.dispatchEvent(
        new Event("pageshow")
      );

      await flushMicrotasks();

      equal(getIdleCalls(), 0);

    })
  );

  return createReport();

}

export default runIdleMonitorTests;
