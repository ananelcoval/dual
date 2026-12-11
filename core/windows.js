
// ==================================================
// DUAL. — Window Management System
// ==================================================

import {
  getActiveProfileId,
  hasProfile
} from "./profiles.js";

import {
  getApp,
  canOpenApp,
  resolveAppNavigation
} from "./registry.js";

import {
  EVENTS,
  emit,
  on
} from "./events.js";

// --------------------------------------------------
// Configuration
// --------------------------------------------------

export const WINDOW_CONFIG = Object.freeze({

  minWidth: 320,
  minHeight: 240,

  mobileBreakpoint: 600,
  tabletBreakpoint: 1024,

  initialZIndex: 100,
  cascadeOffset: 24

});

export const WINDOW_MODE = Object.freeze({

  NORMAL: "normal",
  MINIMIZED: "minimized",
  MAXIMIZED: "maximized",
  FULLSCREEN: "fullscreen"

});

export const DEVICE_MODE = Object.freeze({

  DESKTOP: "desktop",
  TABLET: "tablet",
  MOBILE: "mobile"

});

const WINDOW_EVENTS = Object.freeze({

  UPDATED:
    EVENTS.WINDOW_UPDATED ||
    "dual:window-updated",

  MAXIMIZED:
    EVENTS.WINDOW_MAXIMIZED ||
    "dual:window-maximized",

  NAVIGATION_CHANGED:
    EVENTS.APP_NAVIGATION_CHANGED ||
    "dual:app-navigation-changed"

});

// --------------------------------------------------
// State
// --------------------------------------------------

const windows = new Map();

const mobileSelections = new Map();

const profileFocus = new Map();

let activeWindowId = null;

let zIndexCounter =
  WINDOW_CONFIG.initialZIndex;

let windowCounter = 0;

let initialized = false;

let workspaceOverride = null;

let viewport = readViewport();

// --------------------------------------------------
// Errors
// --------------------------------------------------

export class WindowError extends Error {

  constructor(message, code = "WINDOW_ERROR") {

    super(message);

    this.name = "WindowError";
    this.code = code;

  }

}

// --------------------------------------------------
// Viewport
// --------------------------------------------------

function readViewport() {

  const width = Math.max(
    1,
    window.innerWidth
  );

  const height = Math.max(
    1,
    window.innerHeight
  );

  const mode =

    width <= WINDOW_CONFIG.mobileBreakpoint

      ? DEVICE_MODE.MOBILE

      : width <= WINDOW_CONFIG.tabletBreakpoint

        ? DEVICE_MODE.TABLET

        : DEVICE_MODE.DESKTOP;

  return {

    width,
    height,
    mode

  };

}

export function getViewport() {

  return { ...viewport };

}

export function getDeviceMode() {

  return viewport.mode;

}

export function isMobileMode() {

  return viewport.mode === DEVICE_MODE.MOBILE;

}

// --------------------------------------------------
// Available workspace
// --------------------------------------------------

export function getWorkspaceBounds() {

  if (workspaceOverride) {

    const x = Math.min(

      workspaceOverride.x,

      viewport.width - 1

    );

    const y = Math.min(

      workspaceOverride.y,

      viewport.height - 1

    );

    return {

      x,

      y,

      width: Math.max(

        1,

        Math.min(

          workspaceOverride.width,

          viewport.width - x

        )

      ),

      height: Math.max(

        1,

        Math.min(

          workspaceOverride.height,

          viewport.height - y

        )

      )

    };

  }

  if (isMobileMode()) {
    return {
      x: 0,
      y: 0,
      width: viewport.width,
      height: viewport.height
    };
  }

  const margin =

    viewport.mode === DEVICE_MODE.TABLET

      ? 12

      : 20;

  const top = Math.min(

    80,

    Math.floor(viewport.height / 4)

  );

  const bottom = 0;

  return {

    x: margin,

    y: top,

    width: Math.max(

      1,

      viewport.width - margin * 2

    ),

    height: Math.max(

      1,

      viewport.height - top - bottom

    )

  };

}

export function setWorkspaceBounds(bounds = null) {

  if (bounds === null) {

    workspaceOverride = null;

  } else {

    const { x, y, width, height } = bounds;

    if (

      ![x, y, width, height].every(Number.isFinite) ||

      x < 0 ||

      y < 0 ||

      width <= 0 ||

      height <= 0

    ) {

      throw new WindowError(

        "Invalid workspace bounds.",

        "INVALID_BOUNDS"

      );

    }

    workspaceOverride = {

      x,

      y,

      width,

      height

    };

  }

  emitWindowsChanged();

  return getWorkspaceBounds();

}

// --------------------------------------------------
// Helpers
// --------------------------------------------------

function clone(value) {

  return structuredClone(value);

}

function clamp(value, min, max) {

  return Math.min(

    max,

    Math.max(min, value)

  );

}

function createWindowId(appId) {

  windowCounter++;

  return `${appId}-${Date.now()}-${windowCounter}`;

}

function belongsToActiveProfile(windowState) {

  return (

    windowState.profileId ===

    getActiveProfileId()

  );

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

function requireActiveWindow(windowId) {

  const windowState = requireWindow(windowId);

  if (!belongsToActiveProfile(windowState)) {

    throw new WindowError(

      "Window belongs to another profile.",

      "PROFILE_MISMATCH"

    );

  }

  return windowState;

}

function normalizeOptions(value) {

  if (

    !value ||

    typeof value !== "object" ||

    Array.isArray(value)

  ) {

    throw new WindowError(

      "Invalid window options.",

      "INVALID_OPTIONS"

    );

  }

  try {

    return clone(value);

  } catch {

    throw new WindowError(

      "Window options must be cloneable.",

      "INVALID_OPTIONS"

    );

  }

}

// --------------------------------------------------
// Fit window into available workspace
// --------------------------------------------------

function fitBounds(bounds) {

  const area = getWorkspaceBounds();

  const minWidth = Math.min(

    WINDOW_CONFIG.minWidth,

    area.width

  );

  const minHeight = Math.min(

    WINDOW_CONFIG.minHeight,

    area.height

  );

  const width = clamp(

    bounds.width,

    minWidth,

    area.width

  );

  const height = clamp(

    bounds.height,

    minHeight,

    area.height

  );

  const defaultX =

    area.x + (area.width - width) / 2;

  const defaultY =

    area.y + (area.height - height) / 2;

  const x = clamp(

    Number.isFinite(bounds.x)

      ? bounds.x

      : defaultX,

    area.x,

    area.x + area.width - width

  );

  const y = clamp(

    Number.isFinite(bounds.y)

      ? bounds.y

      : defaultY,

    area.y,

    area.y + area.height - height

  );

  return {

    x: Math.round(x),

    y: Math.round(y),

    width: Math.round(width),

    height: Math.round(height)

  };

}

// --------------------------------------------------
// Mobile window selection
// --------------------------------------------------

function getMobileSelection(profileId) {

  const windowId =

    mobileSelections.get(profileId);

  const selected =

    windows.get(windowId);

  if (

    !selected ||

    selected.profileId !== profileId

  ) {

    return null;

  }

  return selected.id;

}

function setMobileSelection(

  profileId,

  windowId

) {

  mobileSelections.set(

    profileId,

    windowId || null

  );

}

// --------------------------------------------------
// Effective window mode
// --------------------------------------------------

function getEffectiveMode(windowState) {

  if (isMobileMode()) {

    return (

      getMobileSelection(windowState.profileId) ===

      windowState.id

    )

      ? WINDOW_MODE.FULLSCREEN

      : WINDOW_MODE.MINIMIZED;

  }

  return windowState.mode;

}

function getEffectiveBounds(windowState) {

  const mode = getEffectiveMode(windowState);

  // Desktop Editorial mode.
  // Maximized windows occupy the complete viewport.
  // The Dock remains an independent overlay.

  if (
    !isMobileMode() &&
    mode === WINDOW_MODE.MAXIMIZED
  ) {

    return {

      x: 0,

      y: 0,

      width: viewport.width,

      height: viewport.height

    };

  }

  // Preserve the existing mobile workspace contract.

  if (mode === WINDOW_MODE.FULLSCREEN) {

    return getWorkspaceBounds();

  }

  if (isMobileMode()) {

    return { ...windowState.bounds };

  }

  return fitBounds(windowState.bounds);

}

// --------------------------------------------------
// Navigation preparation
// --------------------------------------------------

function createNavigationState(

  appId,

  profileId,

  options,

  previous = null

) {

  const hasRoute =

    Object.hasOwn(options, "route");

  const hasParameters =

    Object.hasOwn(options, "parameters");

  const route = hasRoute

    ? options.route

    : previous?.route ?? null;

  const parameters = hasParameters

    ? options.parameters

    : hasRoute

      ? {}

      : previous?.parameters ?? {};

  let resolved;

  try {

    resolved = resolveAppNavigation(

      appId,

      {

        profileId,

        route,

        parameters

      }

    );

  } catch (error) {

    throw new WindowError(

      error.message,

      error.code || "INVALID_NAVIGATION"

    );

  }

  return {

    route: resolved.route,

    parameters: clone(resolved.parameters),

    revision: (previous?.revision ?? 0) + 1,

    updatedAt: new Date().toISOString()

  };

}

function getApplicationOptions(options) {

  const {

    title,

    width,

    height,

    x,

    y,

    route,

    parameters,

    ...applicationOptions

  } = options;

  return clone(applicationOptions);

}

function hasNavigationRequest(options) {

  return (

    Object.hasOwn(options, "route") ||

    Object.hasOwn(options, "parameters")

  );

}

function hasApplicationOptions(options) {

  return Object.keys(

    getApplicationOptions(options)

  ).length > 0;

}

// --------------------------------------------------
// Public window snapshot
// --------------------------------------------------

function snapshot(windowState) {

  if (!windowState) {

    return null;

  }

  const mobile = isMobileMode();

  return {

    ...windowState,

    // Effective mode used by the interface.

    mode: getEffectiveMode(windowState),

    // Original desktop mode is preserved.

    desktopMode: windowState.mode,

    bounds: getEffectiveBounds(windowState),

    desktopBounds: {

      ...windowState.bounds

    },

    restoreBounds: windowState.restoreBounds

      ? { ...windowState.restoreBounds }

      : null,

    navigation: clone(windowState.navigation),

    options: clone(windowState.options),

    draggable: !mobile,

    resizable:

      !mobile && windowState.resizable,

    maximizable:

      !mobile && windowState.maximizable,

    minimizable: !mobile,

    deviceMode: viewport.mode

  };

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

export function getApplicationWindows(

  appId,

  {

    profileId = getActiveProfileId(),

    allProfiles = false

  } = {}

) {

  return getAllWindows()

    .filter(windowState =>

      windowState.appId === appId &&

      (

        allProfiles ||

        windowState.profileId === profileId

      )

    )

    .sort((a, b) =>

      a.zIndex - b.zIndex

    );

}

// --------------------------------------------------
// System events
// --------------------------------------------------

function emitWindowsChanged() {

  emit(EVENTS.WINDOWS_CHANGED, {

    profileId: getActiveProfileId(),

    deviceMode: viewport.mode,

    activeWindowId,

    windows: getWindowsForProfile()

  });

}

function emitWindowUpdated(windowState) {

  emit(WINDOW_EVENTS.UPDATED, {

    windowId: windowState.id,

    window: snapshot(windowState)

  });

  emitWindowsChanged();

}

function emitNavigationChanged(

  windowState,

  previous,

  source

) {

  emit(WINDOW_EVENTS.NAVIGATION_CHANGED, {

    windowId: windowState.id,

    appId: windowState.appId,

    profileId: windowState.profileId,

    source,

    previous: clone(previous),

    navigation: clone(windowState.navigation),

    options: clone(windowState.options),

    requestRevision: windowState.requestRevision

  });

}

// --------------------------------------------------
// Focus management
// --------------------------------------------------

function rememberFocus(profileId, windowId) {

  profileFocus.set(

    profileId,

    windowId || null

  );

}

function selectNextActiveWindow() {

  const profileId = getActiveProfileId();

  if (isMobileMode()) {

    activeWindowId =

      getMobileSelection(profileId);

  } else {

    const candidates =

      getVisibleWindows(profileId);

    activeWindowId =

      candidates.at(-1)?.id || null;

  }

  rememberFocus(

    profileId,

    activeWindowId

  );

  const next = getActiveWindow();

  emit(EVENTS.WINDOW_FOCUSED, {

    windowId: activeWindowId,

    window: next

  });

  return next;

}

function normalizeZIndexes() {

  if (zIndexCounter < 9000) {

    return;

  }

  const ordered = [...windows.values()]

    .sort((a, b) =>

      a.zIndex - b.zIndex

    );

  zIndexCounter =

    WINDOW_CONFIG.initialZIndex;

  for (const windowState of ordered) {

    windowState.zIndex = ++zIndexCounter;

  }

}

export function focusWindow(windowId) {

  const windowState =

    requireActiveWindow(windowId);

  if (isMobileMode()) {

    setMobileSelection(

      windowState.profileId,

      windowId

    );

  } else if (

    windowState.mode === WINDOW_MODE.MINIMIZED

  ) {

    return restoreWindow(windowId);

  }

  normalizeZIndexes();

  windowState.zIndex = ++zIndexCounter;

  activeWindowId = windowId;

  rememberFocus(

    windowState.profileId,

    windowId

  );

  emit(EVENTS.WINDOW_FOCUSED, {

    windowId,

    window: snapshot(windowState)

  });

  emitWindowsChanged();

  return snapshot(windowState);

}

// --------------------------------------------------
// Navigation lookup
// --------------------------------------------------

export function getWindowNavigation(windowId) {

  const windowState = requireWindow(windowId);

  return clone(windowState.navigation);

}

export function getWindowOptions(windowId) {

  const windowState = requireWindow(windowId);

  return clone(windowState.options);

}

// --------------------------------------------------
// Navigate existing window
// --------------------------------------------------

export function navigateWindow(

  windowId,

  request = {}

) {

  const windowState =

    requireActiveWindow(windowId);

  const options = normalizeOptions(request);

  const previous = clone(

    windowState.navigation

  );

  const nextNavigation = createNavigationState(

    windowState.appId,

    windowState.profileId,

    options,

    windowState.navigation

  );

  const nextOptions = getApplicationOptions(

    options

  );

  windowState.navigation = nextNavigation;

  windowState.options = {

    ...windowState.options,

    ...nextOptions

  };

  windowState.requestRevision++;

  windowState.updatedAt =

    new Date().toISOString();

  emitNavigationChanged(

    windowState,

    previous,

    "window-navigation"

  );

  emitWindowUpdated(windowState);

  return snapshot(windowState);

}

// --------------------------------------------------
// Reuse existing window
// --------------------------------------------------

function reuseWindow(windowState, options) {

  const navigationRequested =

    hasNavigationRequest(options);

  const applicationOptionsRequested =

    hasApplicationOptions(options);

  if (

    navigationRequested ||

    applicationOptionsRequested

  ) {

    const previous = clone(

      windowState.navigation

    );

    const nextNavigation = navigationRequested

      ? createNavigationState(

          windowState.appId,

          windowState.profileId,

          options,

          windowState.navigation

        )

      : windowState.navigation;

    const nextOptions = getApplicationOptions(

      options

    );

    windowState.navigation = nextNavigation;

    windowState.options = {

      ...windowState.options,

      ...nextOptions

    };

    windowState.requestRevision++;

    windowState.updatedAt =

      new Date().toISOString();

    emitNavigationChanged(

      windowState,

      previous,

      "application-reopened"

    );

    emitWindowUpdated(windowState);

  }

  return focusWindow(windowState.id);

}

// --------------------------------------------------
// Open application window
// --------------------------------------------------

export function openWindow(

  appId,

  options = {}

) {

  const normalizedOptions =

    normalizeOptions(options);

  const {

    title,

    width,

    height,

    x,

    y

  } = normalizedOptions;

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

  // Reuse singleton applications.
  // Mobile also reuses existing app windows.

  if (

    app.window.singleton ||

    isMobileMode()

  ) {

    const existing = [...windows.values()]

      .filter(windowState =>

        windowState.appId === appId &&

        windowState.profileId === profileId

      )

      .sort((a, b) =>

        b.zIndex - a.zIndex

      )[0];

    if (existing) {

      return reuseWindow(

        existing,

        normalizedOptions

      );

    }

  }

  // Validate navigation before creating the window.

  const navigation = createNavigationState(

    appId,

    profileId,

    normalizedOptions

  );

  const applicationOptions =

    getApplicationOptions(normalizedOptions);

  const id = createWindowId(appId);

  normalizeZIndexes();

  const offset =

    (

      getWindowsForProfile(profileId).length % 5

    ) * WINDOW_CONFIG.cascadeOffset;

  const area = getWorkspaceBounds();

  const initialWidth = Number.isFinite(width)

    ? Math.max(WINDOW_CONFIG.minWidth, width)

    : app.window.width;

  const initialHeight = Number.isFinite(height)

    ? Math.max(WINDOW_CONFIG.minHeight, height)

    : app.window.height;

  const now = new Date().toISOString();

  const windowState = {

    id,

    appId,

    profileId,

    title:

      typeof title === "string" && title.trim()

        ? title.trim()

        : app.name,

    mode: WINDOW_MODE.NORMAL,

    previousMode: WINDOW_MODE.NORMAL,

    zIndex: ++zIndexCounter,

    bounds: {

      x: Number.isFinite(x)

        ? x

        : isMobileMode()

          ? null

          : area.x +

            (area.width - initialWidth) / 2 +

            offset,

      y: Number.isFinite(y)

        ? y

        : isMobileMode()

          ? null

          : area.y +

            (area.height - initialHeight) / 2 +

            offset,

      width: initialWidth,

      height: initialHeight

    },

    restoreBounds: null,

    resizable: app.window.resizable,

    maximizable: app.window.maximizable,

    navigation,

    options: applicationOptions,

    requestRevision: 1,

    createdAt: now,

    updatedAt: now

  };

  windows.set(id, windowState);

  if (isMobileMode()) {

    setMobileSelection(profileId, id);

  }

  activeWindowId = id;

  rememberFocus(profileId, id);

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

  emitWindowsChanged();

  return snapshot(windowState);

}

// --------------------------------------------------
// Minimize window
// --------------------------------------------------

export function minimizeWindow(windowId) {

  const windowState =

    requireActiveWindow(windowId);

  // Preserve the existing mobile contract.

  if (isMobileMode()) {

    return snapshot(windowState);

  }

  if (

    windowState.mode === WINDOW_MODE.MINIMIZED

  ) {

    return snapshot(windowState);

  }

  windowState.previousMode =

    windowState.mode;

  windowState.mode =

    WINDOW_MODE.MINIMIZED;

  windowState.updatedAt =

    new Date().toISOString();

  if (activeWindowId === windowId) {

    selectNextActiveWindow();

  }

  emit(EVENTS.WINDOW_MINIMIZED, {

    windowId,

    window: snapshot(windowState)

  });

  emitWindowsChanged();

  return snapshot(windowState);

}

// --------------------------------------------------
// Maximize window
// --------------------------------------------------

export function maximizeWindow(windowId) {

  const windowState =

    requireActiveWindow(windowId);

  if (

    isMobileMode() ||

    !windowState.maximizable

  ) {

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

  windowState.mode =

    WINDOW_MODE.MAXIMIZED;

  windowState.updatedAt =

    new Date().toISOString();

  focusWindow(windowId);

  emit(WINDOW_EVENTS.MAXIMIZED, {

    windowId,

    window: snapshot(windowState)

  });

  emitWindowsChanged();

  return snapshot(windowState);

}

// --------------------------------------------------
// Restore window
// --------------------------------------------------

export function restoreWindow(windowId) {

  const windowState =

    requireActiveWindow(windowId);

  if (isMobileMode()) {

    return focusWindow(windowId);

  }

  if (

    windowState.mode === WINDOW_MODE.MINIMIZED

  ) {

    windowState.mode =

      windowState.previousMode;

  } else if (

    windowState.mode === WINDOW_MODE.MAXIMIZED

  ) {

    windowState.mode =

      WINDOW_MODE.NORMAL;

    if (windowState.restoreBounds) {

      windowState.bounds = {

        ...windowState.restoreBounds

      };

    }

    windowState.restoreBounds = null;

  }

  windowState.previousMode =

    windowState.mode;

  windowState.updatedAt =

    new Date().toISOString();

  focusWindow(windowId);

  emit(EVENTS.WINDOW_RESTORED, {

    windowId,

    window: snapshot(windowState)

  });

  emitWindowsChanged();

  return snapshot(windowState);

}

// --------------------------------------------------
// Toggle maximized mode
// --------------------------------------------------

export function toggleMaximize(windowId) {

  const windowState =

    requireActiveWindow(windowId);

  if (isMobileMode()) {

    return snapshot(windowState);

  }

  return windowState.mode === WINDOW_MODE.MAXIMIZED

    ? restoreWindow(windowId)

    : maximizeWindow(windowId);

}

// --------------------------------------------------
// Update window title
// --------------------------------------------------

export function setWindowTitle(windowId, title) {

  const windowState =

    requireActiveWindow(windowId);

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

  windowState.updatedAt =

    new Date().toISOString();

  emitWindowUpdated(windowState);

  return snapshot(windowState);

}

// --------------------------------------------------
// Update window position and size
// --------------------------------------------------

export function setWindowBounds(

  windowId,

  bounds = {}

) {

  const windowState =

    requireActiveWindow(windowId);

  if (

    isMobileMode() ||

    windowState.mode !== WINDOW_MODE.NORMAL

  ) {

    return snapshot(windowState);

  }

  const next = getEffectiveBounds(windowState);

  if (Number.isFinite(bounds.x)) {

    next.x = bounds.x;

  }

  if (Number.isFinite(bounds.y)) {

    next.y = bounds.y;

  }

  if (windowState.resizable) {

    if (Number.isFinite(bounds.width)) {

      next.width = bounds.width;

    }

    if (Number.isFinite(bounds.height)) {

      next.height = bounds.height;

    }

  }

  windowState.bounds = fitBounds(next);

  windowState.updatedAt =

    new Date().toISOString();

  emitWindowUpdated(windowState);

  return snapshot(windowState);

}

// --------------------------------------------------
// Close window
// --------------------------------------------------

export function closeWindow(windowId) {

  const windowState =

    requireActiveWindow(windowId);

  const closed = snapshot(windowState);

  windows.delete(windowId);

  if (

    mobileSelections.get(closed.profileId) ===

    windowId

  ) {

    setMobileSelection(

      closed.profileId,

      null

    );

  }

  if (

    profileFocus.get(closed.profileId) ===

    windowId

  ) {

    rememberFocus(

      closed.profileId,

      null

    );

  }

  if (activeWindowId === windowId) {

    // On mobile, closing the current app
    // returns to the desktop.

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

  emitWindowsChanged();

  return closed;

}

// --------------------------------------------------
// Close all windows of the active profile
// --------------------------------------------------

export function closeProfileWindows(

  {

    profileId = getActiveProfileId(),

    confirmed = false

  } = {}

) {

  if (profileId !== getActiveProfileId()) {

    throw new WindowError(

      "Cannot close windows of an inactive profile.",

      "PROFILE_MISMATCH"

    );

  }

  if (confirmed !== true) {

    throw new WindowError(

      "Closing all windows requires confirmation.",

      "CONFIRMATION_REQUIRED"

    );

  }

  const ids = getWindowsForProfile(profileId)

    .map(windowState => windowState.id);

  const closed = [];

  for (const id of ids) {

    if (windows.has(id)) {

      closed.push(closeWindow(id));

    }

  }

  return closed;

}

// --------------------------------------------------
// Show desktop
// --------------------------------------------------

export function showDesktop() {

  if (isMobileMode()) {

    const current = getActiveWindow();

    if (current) {

      closeWindow(current.id);

    }

    setMobileSelection(

      getActiveProfileId(),

      null

    );

  } else {

    const visibleWindows =

      getVisibleWindows();

    for (const windowState of visibleWindows) {

      minimizeWindow(windowState.id);

    }

  }

  activeWindowId = null;

  rememberFocus(

    getActiveProfileId(),

    null

  );

  emitWindowsChanged();

  return getWindowsForProfile();

}

// --------------------------------------------------
// Responsive viewport updates
// --------------------------------------------------

export function refreshViewport() {

  const previous = viewport;

  const next = readViewport();

  if (

    previous.width === next.width &&

    previous.height === next.height &&

    previous.mode === next.mode

  ) {

    return getViewport();

  }

  const profileId = getActiveProfileId();

  const previousActiveWindowId =

    activeWindowId;

  viewport = next;

  if (

    previous.mode !== DEVICE_MODE.MOBILE &&

    next.mode === DEVICE_MODE.MOBILE

  ) {

    mobileSelections.clear();

    // Restore the remembered focused window
    // independently for every workspace.

    for (const [id, windowId] of profileFocus) {

      const selected = windows.get(windowId);

      if (

        selected &&

        selected.profileId === id &&

        selected.mode !== WINDOW_MODE.MINIMIZED

      ) {

        setMobileSelection(

          id,

          selected.id

        );

      }

    }

    const selected =

      windows.get(previousActiveWindowId);

    setMobileSelection(

      profileId,

      selected?.profileId === profileId

        ? selected.id

        : null

    );

  }

  if (

    previous.mode === DEVICE_MODE.MOBILE &&

    next.mode !== DEVICE_MODE.MOBILE

  ) {

    mobileSelections.clear();

    // Original desktop modes and bounds
    // remain unchanged.

  }

  document.documentElement.dataset.device =

    next.mode;

  selectNextActiveWindow();

  emit(EVENTS.VIEWPORT_CHANGED, {

    previous: { ...previous },

    viewport: { ...next }

  });

  if (previous.mode !== next.mode) {

    emit(EVENTS.DEVICE_MODE_CHANGED, {

      previousMode: previous.mode,

      mode: next.mode

    });

  }

  emitWindowsChanged();

  return getViewport();

}

// --------------------------------------------------
// Session layout export
// --------------------------------------------------

// Export layout only.
//
// Application drafts, navigation parameters,
// form values and private content are excluded.
//
// This is not automatic session restoration.

export function exportWindowSession(

  profileId = getActiveProfileId()

) {

  if (!hasProfile(profileId)) {

    throw new WindowError(

      "Unknown workspace.",

      "INVALID_PROFILE"

    );

  }

  const items = getWindowsForProfile(profileId)

    .map(windowState => ({

      appId: windowState.appId,

      mode: windowState.desktopMode,

      previousMode: windowState.previousMode,

      bounds: {

        ...windowState.desktopBounds

      },

      restoreBounds: windowState.restoreBounds

        ? { ...windowState.restoreBounds }

        : null,

      zIndex: windowState.zIndex,

      focused:

        profileFocus.get(profileId) ===

        windowState.id

    }));

  return {

    format: "dual-window-session",

    version: 1,

    profileId,

    exportedAt: new Date().toISOString(),

    windows: items

  };

}

// --------------------------------------------------
// Diagnostics
// --------------------------------------------------

export function getWindowDiagnostics() {

  const all = getAllWindows();

  const active = getActiveWindow();

  return {

    initialized,

    viewport: getViewport(),

    workspace: getWorkspaceBounds(),

    activeProfileId: getActiveProfileId(),

    activeWindowId,

    total: all.length,

    visible: getVisibleWindows().length,

    minimized: all.filter(

      item => item.mode === WINDOW_MODE.MINIMIZED

    ).length,

    activeProfileConsistent:

      !active ||

      active.profileId === getActiveProfileId(),

    windows: all.map(item => ({

      id: item.id,

      appId: item.appId,

      profileId: item.profileId,

      mode: item.mode,

      desktopMode: item.desktopMode,

      requestRevision: item.requestRevision,

      navigationRevision:

        item.navigation.revision,

      available:

        canOpenApp(

          item.appId,

          item.profileId

        )

    }))

  };

}

// --------------------------------------------------
// Initialization
// --------------------------------------------------

export function initializeWindows() {

  if (!initialized) {

    refreshViewport();

    document.documentElement.dataset.device =

      viewport.mode;

    window.addEventListener(

      "resize",

      refreshViewport

    );

    initialized = true;

  }

  return getViewport();

}

// --------------------------------------------------
// Profile switching
// --------------------------------------------------

on(EVENTS.PROFILE_CHANGED, () => {

  selectNextActiveWindow();

  emitWindowsChanged();

});

// --------------------------------------------------
// Public interface
// --------------------------------------------------

export const windowManager = Object.freeze({

  // Existing API

  initialize: initializeWindows,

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

  getViewport,

  getDeviceMode,

  isMobileMode,

  getWorkspaceBounds,

  setWorkspaceBounds,

  refreshViewport,

  showDesktop,

  // Navigation

  navigate: navigateWindow,

  getNavigation: getWindowNavigation,

  getOptions: getWindowOptions,

  // Application windows

  getApplicationWindows,

  closeProfileWindows,

  // Session preparation

  exportSession: exportWindowSession,

  // Diagnostics

  getDiagnostics: getWindowDiagnostics

});

export default windowManager;
