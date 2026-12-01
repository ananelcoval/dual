
// ==================================================
// DUAL. — Window Management System
// ==================================================

import {
  getActiveProfileId
} from "./profiles.js";

import {
  getApp,
  canOpenApp
} from "./registry.js";

import {
  EVENTS,
  emit,
  on
} from "./events.js";

// --------------------------------------------------
// Window state
// --------------------------------------------------

const windows = new Map();

let activeWindowId = null;
let zIndexCounter = 100;
let windowCounter = 0;

// --------------------------------------------------
// Window modes
// --------------------------------------------------

export const WINDOW_MODE = Object.freeze({

  NORMAL: "normal",
  MINIMIZED: "minimized",
  MAXIMIZED: "maximized"

});

// --------------------------------------------------
// Window error
// --------------------------------------------------

export class WindowError extends Error {

  constructor(message, code = "WINDOW_ERROR") {

    super(message);

    this.name = "WindowError";
    this.code = code;

  }

}

// --------------------------------------------------
// Helpers
// --------------------------------------------------

function createWindowId(appId) {

  windowCounter++;

  return `${appId}-${Date.now()}-${windowCounter}`;

}

function snapshot(windowState) {

  if (!windowState) {
    return null;
  }

  return {

    ...windowState,

    bounds: {
      ...windowState.bounds
    },

    restoreBounds: windowState.restoreBounds
      ? { ...windowState.restoreBounds }
      : null

  };

}

function requireWindow(windowId) {

  const windowState = windows.get(windowId);

  if (!windowState) {

    throw new WindowError(
      `Window not found: ${windowId}`,
      "WINDOW_NOT_FOUND"
    );

  }

  return windowState;

}

function belongsToActiveProfile(windowState) {

  return (
    windowState.profileId ===
    getActiveProfileId()
  );

}

// --------------------------------------------------
// Window lookup
// --------------------------------------------------

export function getWindow(windowId) {

  return snapshot(
    windows.get(windowId)
  );

}

export function getAllWindows() {

  return [...windows.values()]
    .map(snapshot);

}

export function getWindowsForProfile(
  profileId = getActiveProfileId()
) {

  return [...windows.values()]

    .filter(windowState =>
      windowState.profileId === profileId
    )

    .sort((a, b) =>
      a.zIndex - b.zIndex
    )

    .map(snapshot);

}

export function getVisibleWindows(
  profileId = getActiveProfileId()
) {

  return getWindowsForProfile(profileId)

    .filter(windowState =>
      windowState.mode !== WINDOW_MODE.MINIMIZED
    );

}

export function getActiveWindow() {

  return activeWindowId
    ? getWindow(activeWindowId)
    : null;

}

export function getActiveWindowId() {

  return activeWindowId;

}

// --------------------------------------------------
// Focus management
// --------------------------------------------------

function selectNextActiveWindow() {

  const candidates = getVisibleWindows();

  const next = candidates.at(-1);

  activeWindowId = next?.id || null;

  emit(EVENTS.WINDOW_FOCUSED, {

    windowId: activeWindowId,

    window: next || null

  });

  return next || null;

}

export function focusWindow(windowId) {

  const windowState = requireWindow(windowId);

  if (!belongsToActiveProfile(windowState)) {

    throw new WindowError(
      "Window belongs to another profile.",
      "PROFILE_MISMATCH"
    );

  }

  if (
    windowState.mode === WINDOW_MODE.MINIMIZED
  ) {

    return restoreWindow(windowId);

  }

  windowState.zIndex = ++zIndexCounter;

  activeWindowId = windowId;

  emit(EVENTS.WINDOW_FOCUSED, {

    windowId,

    window: snapshot(windowState)

  });

  return snapshot(windowState);

}

// --------------------------------------------------
// Open application window
// --------------------------------------------------

export function openWindow(
  appId,
  {
    title,
    width,
    height,
    x,
    y
  } = {}
) {

  const profileId = getActiveProfileId();

  const app = getApp(appId);

  if (!app) {

    throw new WindowError(
      `Application not found: ${appId}`,
      "APP_NOT_FOUND"
    );

  }

  if (!canOpenApp(appId, profileId)) {

    throw new WindowError(
      `Application unavailable: ${appId}`,
      "APP_UNAVAILABLE"
    );

  }

  // Reuse an existing window when required.

  if (app.window.singleton) {

    const existing = [...windows.values()]

      .find(windowState =>

        windowState.appId === appId &&

        windowState.profileId === profileId

      );

    if (existing) {

      return focusWindow(existing.id);

    }

  }

  const id = createWindowId(appId);

  const windowState = {

    id,

    appId,

    profileId,

    title: title || app.name,

    mode: WINDOW_MODE.NORMAL,

    previousMode: WINDOW_MODE.NORMAL,

    zIndex: ++zIndexCounter,

    bounds: {

      x: Number.isFinite(x) ? x : null,

      y: Number.isFinite(y) ? y : null,

      width: Number.isFinite(width)
        ? Math.max(320, width)
        : app.window.width,

      height: Number.isFinite(height)
        ? Math.max(240, height)
        : app.window.height

    },

    restoreBounds: null,

    resizable: app.window.resizable,

    maximizable: app.window.maximizable,

    createdAt: new Date().toISOString()

  };

  windows.set(id, windowState);

  activeWindowId = id;

  emit(EVENTS.WINDOW_OPENED, {

    windowId: id,

    window: snapshot(windowState)

  });

  emit(EVENTS.APP_OPENED, {

    appId,

    profileId,

    windowId: id

  });

  emit(EVENTS.WINDOW_FOCUSED, {

    windowId: id,

    window: snapshot(windowState)

  });

  return snapshot(windowState);

}

// --------------------------------------------------
// Minimize window
// --------------------------------------------------

export function minimizeWindow(windowId) {

  const windowState = requireWindow(windowId);

  if (
    windowState.mode === WINDOW_MODE.MINIMIZED
  ) {

    return snapshot(windowState);

  }

  windowState.previousMode = windowState.mode;

  windowState.mode = WINDOW_MODE.MINIMIZED;

  if (activeWindowId === windowId) {

    selectNextActiveWindow();

  }

  emit(EVENTS.WINDOW_MINIMIZED, {

    windowId,

    window: snapshot(windowState)

  });

  return snapshot(windowState);

}

// --------------------------------------------------
// Maximize window
// --------------------------------------------------

export function maximizeWindow(windowId) {

  const windowState = requireWindow(windowId);

  if (!belongsToActiveProfile(windowState)) {

    throw new WindowError(
      "Window belongs to another profile.",
      "PROFILE_MISMATCH"
    );

  }

  if (!windowState.maximizable) {

    return snapshot(windowState);

  }

  if (
    windowState.mode === WINDOW_MODE.MINIMIZED
  ) {

    restoreWindow(windowId);

  }

  if (
    windowState.mode === WINDOW_MODE.MAXIMIZED
  ) {

    return focusWindow(windowId);

  }

  windowState.restoreBounds = {

    ...windowState.bounds

  };

  windowState.mode = WINDOW_MODE.MAXIMIZED;

  focusWindow(windowId);

  emit("dual:window-maximized", {

    windowId,

    window: snapshot(windowState)

  });

  return snapshot(windowState);

}

// --------------------------------------------------
// Restore window
// --------------------------------------------------

export function restoreWindow(windowId) {

  const windowState = requireWindow(windowId);

  if (!belongsToActiveProfile(windowState)) {

    throw new WindowError(
      "Window belongs to another profile.",
      "PROFILE_MISMATCH"
    );

  }

  if (
    windowState.mode === WINDOW_MODE.MINIMIZED
  ) {

    windowState.mode = windowState.previousMode;

  } else if (
    windowState.mode === WINDOW_MODE.MAXIMIZED
  ) {

    windowState.mode = WINDOW_MODE.NORMAL;

    if (windowState.restoreBounds) {

      windowState.bounds = {

        ...windowState.restoreBounds

      };

    }

    windowState.restoreBounds = null;

  }

  windowState.previousMode = windowState.mode;

  focusWindow(windowId);

  emit(EVENTS.WINDOW_RESTORED, {

    windowId,

    window: snapshot(windowState)

  });

  return snapshot(windowState);

}

// --------------------------------------------------
// Toggle maximized mode
// --------------------------------------------------

export function toggleMaximize(windowId) {

  const windowState = requireWindow(windowId);

  return windowState.mode === WINDOW_MODE.MAXIMIZED

    ? restoreWindow(windowId)

    : maximizeWindow(windowId);

}

// --------------------------------------------------
// Update window title
// --------------------------------------------------

export function setWindowTitle(windowId, title) {

  const windowState = requireWindow(windowId);

  if (
    typeof title !== "string" ||
    !title.trim()
  ) {

    throw new WindowError(
      "Invalid window title.",
      "INVALID_TITLE"
    );

  }

  windowState.title = title.trim();

  emit("dual:window-updated", {

    windowId,

    window: snapshot(windowState)

  });

  return snapshot(windowState);

}

// --------------------------------------------------
// Update window position and size
// --------------------------------------------------

export function setWindowBounds(
  windowId,
  bounds = {}
) {

  const windowState = requireWindow(windowId);

  if (
    windowState.mode !== WINDOW_MODE.NORMAL
  ) {

    return snapshot(windowState);

  }

  if (Number.isFinite(bounds.x)) {

    windowState.bounds.x = bounds.x;

  }

  if (Number.isFinite(bounds.y)) {

    windowState.bounds.y = bounds.y;

  }

  if (windowState.resizable) {

    if (Number.isFinite(bounds.width)) {

      windowState.bounds.width =
        Math.max(320, bounds.width);

    }

    if (Number.isFinite(bounds.height)) {

      windowState.bounds.height =
        Math.max(240, bounds.height);

    }

  }

  emit("dual:window-updated", {

    windowId,

    window: snapshot(windowState)

  });

  return snapshot(windowState);

}

// --------------------------------------------------
// Close window
// --------------------------------------------------

export function closeWindow(windowId) {

  const windowState = requireWindow(windowId);

  const closed = snapshot(windowState);

  windows.delete(windowId);

  if (activeWindowId === windowId) {

    selectNextActiveWindow();

  }

  emit(EVENTS.WINDOW_CLOSED, {

    windowId,

    window: closed

  });

  emit(EVENTS.APP_CLOSED, {

    appId: closed.appId,

    profileId: closed.profileId,

    windowId

  });

  return closed;

}

// --------------------------------------------------
// Show desktop
// --------------------------------------------------

export function showDesktop() {

  const visibleWindows = getVisibleWindows();

  for (const windowState of visibleWindows) {

    minimizeWindow(windowState.id);

  }

  activeWindowId = null;

  return getWindowsForProfile();

}

// --------------------------------------------------
// Profile switching
// --------------------------------------------------

on(EVENTS.PROFILE_CHANGED, () => {

  selectNextActiveWindow();

  emit("dual:windows-changed", {

    profileId: getActiveProfileId(),

    windows: getWindowsForProfile()

  });

});

// --------------------------------------------------
// Public interface
// --------------------------------------------------

export const windowManager = Object.freeze({

  open: openWindow,

  close: closeWindow,

  focus: focusWindow,

  minimize: minimizeWindow,

  maximize: maximizeWindow,

  restore: restoreWindow,

  toggleMaximize,

  setTitle: setWindowTitle,

  setBounds: setWindowBounds,

  getWindow,

  getAllWindows,

  getWindowsForProfile,

  getVisibleWindows,

  getActiveWindow,

  getActiveWindowId,

  showDesktop

});

export default windowManager;
