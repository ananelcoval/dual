
// ==================================================
// DUAL. — Idle Monitor
// Foundation 01.8
// Version: 1.0.1
// ==================================================

export const IDLE_MONITOR_VERSION = "1.0.1";

export const IDLE_DEFAULTS = Object.freeze({
  enabled: true,
  timeoutMinutes: 15,
  retryIntervalMs: 5000
});

const ACTIVITY_EVENTS = Object.freeze([
  "pointerdown",
  "pointermove",
  "keydown",
  "wheel",
  "touchstart",
  "touchmove",
  "input"
]);

export function createIdleMonitor({
  canLock,
  onIdle,
  onError = console.error,
  enabled = IDLE_DEFAULTS.enabled,
  timeoutMinutes = IDLE_DEFAULTS.timeoutMinutes
} = {}) {

  if (
    typeof canLock !== "function" ||
    typeof onIdle !== "function"
  ) {
    throw new TypeError(
      "Idle monitor requires lifecycle callbacks."
    );
  }

  let started = false;
  let destroyed = false;
  let running = false;
  let requesting = false;

  let timer = null;
  let lastActivityAt = null;
  let generation = 0;
  let runGeneration = 0;

  let automaticBreaks = 0;

  function normalizeTimeout(value) {
    const minutes = Number(value);

    if (
      !Number.isFinite(minutes) ||
      minutes < 1 ||
      minutes > 120
    ) {
      throw new RangeError(
        "Idle timeout must be between 1 and 120 minutes."
      );
    }

    return minutes;
  }

  timeoutMinutes = normalizeTimeout(
    timeoutMinutes
  );

  function getTimeoutMs() {
    return timeoutMinutes * 60 * 1000;
  }

  function clearTimer() {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  }

  function schedule(delay) {
    clearTimer();

    if (
      destroyed ||
      !started ||
      !running ||
      !enabled
    ) {
      return;
    }

    timer = setTimeout(() => {
      timer = null;

      void checkIdle();
    }, Math.max(0, delay));
  }

  // ------------------------------------------------
  // Evaluate inactivity
  // ------------------------------------------------

  async function checkIdle() {
    if (
      destroyed ||
      !started ||
      !running ||
      !enabled ||
      requesting
    ) {
      return false;
    }

    const now = Date.now();

    if (
      lastActivityAt === null ||
      now < lastActivityAt
    ) {
      reset();

      return false;
    }

    const elapsed = now - lastActivityAt;

    const remaining =
      getTimeoutMs() - elapsed;

    if (remaining > 0) {
      schedule(remaining);

      return false;
    }

    const requestGeneration = generation;
    const requestRunGeneration = runGeneration;

    requesting = true;

    try {
      const allowed = await canLock();

      if (
        destroyed ||
        !running ||
        !enabled ||
        requestGeneration !== generation
      ) {
        return false;
      }

      // User activity may have occurred
      // while checking the lifecycle state.

      if (
        Date.now() - lastActivityAt <
        getTimeoutMs()
      ) {
        schedule(
          getTimeoutMs() -
          (Date.now() - lastActivityAt)
        );

        return false;
      }

      if (!allowed) {
        schedule(
          IDLE_DEFAULTS.retryIntervalMs
        );

        return false;
      }

      const result = await onIdle();

      if (
        destroyed ||
        !enabled ||
        requestRunGeneration !== runGeneration
      ) {
        return false;
      }

      if (result === true) {
        automaticBreaks++;

        if (running) {
          pause();
        }

        return true;
      }

      if (requestGeneration !== generation) {
        return false;
      }

      schedule(
        IDLE_DEFAULTS.retryIntervalMs
      );

      return false;

    
    } catch (error) {
      if (
        !destroyed &&
        requestGeneration === generation
      ) {
        onError(error);

        schedule(
          IDLE_DEFAULTS.retryIntervalMs
        );
      }

      return false;

    } finally {
      requesting = false;

      if (
        !destroyed &&
        started &&
        running &&
        enabled &&
        timer === null
      ) {
        const remaining =
          lastActivityAt === null
            ? getTimeoutMs()
            : getTimeoutMs() -
              Math.max(
                0,
                Date.now() - lastActivityAt
              );

        schedule(
          remaining > 0
            ? remaining
            : IDLE_DEFAULTS.retryIntervalMs
        );
      }
    }
  }

  // ------------------------------------------------
  // Activity tracking
  // ------------------------------------------------

  function reset() {
    if (
      destroyed ||
      !started ||
      !running
    ) {
      return false;
    }

    lastActivityAt = Date.now();

    schedule(getTimeoutMs());

    return true;
  }

  function handleActivity(event) {
    if (
      event.isTrusted !== true ||
      !running ||
      !enabled
    ) {
      return;
    }

    // Check actual elapsed time after
    // a suspended or sleeping browser.

    if (
      lastActivityAt !== null &&
      Date.now() - lastActivityAt >=
        getTimeoutMs()
    ) {
      void checkIdle();

      return;
    }

    reset();
  }

  function handleWake() {
    if (running && enabled) {
      void checkIdle();
    }
  }

  function handleVisibilityChange() {
    if (!document.hidden) {
      handleWake();
    }
  }

  // ------------------------------------------------
  // Lifecycle control
  // ------------------------------------------------

  function resume() {
    if (destroyed || !started) {
      return false;
    }

    if (running) {
      return true;
    }

    generation++;
    runGeneration++;

    running = true;

    reset();

    return true;
  }

  function pause() {
    generation++;

    running = false;

    lastActivityAt = null;

    clearTimer();
  }

  function initialize() {
    if (destroyed) {
      throw new Error(
        "Idle monitor has been destroyed."
      );
    }

    if (started) {
      return getDiagnostics();
    }

    for (const eventName of ACTIVITY_EVENTS) {
      window.addEventListener(
        eventName,
        handleActivity,
        {
          capture: true,
          passive: true
        }
      );
    }

    window.addEventListener(
      "focus",
      handleWake
    );

    window.addEventListener(
      "pageshow",
      handleWake
    );

    document.addEventListener(
      "visibilitychange",
      handleVisibilityChange
    );

    started = true;

    return getDiagnostics();
  }

  // ------------------------------------------------
  // Settings contract
  // ------------------------------------------------

  function configure(options = {}) {
    if (destroyed) {
      return getDiagnostics();
    }

    if (
      options.enabled !== undefined &&
      typeof options.enabled !== "boolean"
    ) {
      throw new TypeError(
        "Idle monitor enabled must be boolean."
      );
    }

    const nextTimeout =
      options.timeoutMinutes !== undefined
        ? normalizeTimeout(
            options.timeoutMinutes
          )
        : timeoutMinutes;

    generation++;

    timeoutMinutes = nextTimeout;

    if (options.enabled !== undefined) {
      enabled = options.enabled;
    }

    clearTimer();

    if (enabled && running) {
      reset();
    }

    return getDiagnostics();
  }

  // ------------------------------------------------
  // Diagnostics
  // ------------------------------------------------

  function getDiagnostics() {
    const elapsed =
      running &&
      lastActivityAt !== null
        ? Math.max(
            0,
            Date.now() - lastActivityAt
          )
        : 0;

    return {
      version: IDLE_MONITOR_VERSION,

      initialized: started,

      destroyed,

      enabled,

      running,

      requesting,

      timeoutMinutes,

      idleMilliseconds: elapsed,

      remainingMilliseconds:
        enabled && running
          ? Math.max(
              0,
              getTimeoutMs() - elapsed
            )
          : null,

      automaticBreaks,

      policy: {
        scope: "application",

        persistentActivityTracking: false,

        measuresProductivity: false,

        endsSession: false,

        endsWorkingDay: false,

        requiresExplicitResume: true,

        operatingSystemActivityAccess: false
      }
    };
  }

  // ------------------------------------------------
  // Cleanup
  // ------------------------------------------------

  function destroy() {
    if (destroyed) return;

    pause();

    destroyed = true;

    for (const eventName of ACTIVITY_EVENTS) {
      window.removeEventListener(
        eventName,
        handleActivity,
        true
      );
    }

    window.removeEventListener(
      "focus",
      handleWake
    );

    window.removeEventListener(
      "pageshow",
      handleWake
    );

    document.removeEventListener(
      "visibilitychange",
      handleVisibilityChange
    );

    started = false;
  }

  return Object.freeze({
    initialize,

    resume,

    pause,

    reset,

    configure,

    checkIdle,

    getDiagnostics,

    destroy
  });
}

export default createIdleMonitor;
