
// ==================================================
// DUAL. — Floating Dock
// Version 1.1.1
// ==================================================

import profiles from "../core/profiles.js";
import windows from "../core/windows.js";
import desktop from "../core/desktop.js";
import notifications from "../core/notifications.js";
import { storage } from "../core/storage.js";

import {
  EVENTS,
  on
} from "../core/events.js";

import {
  createElement,
  createIconButton,
  createCleanupGroup
} from "./dom.js";


// ==================================================
// 01. CONFIGURATION
// ==================================================

const STORAGE_KEY = "desktop/floating-dock";

const SCHEMA_VERSION = 1;

const DEFAULT_POSITION = Object.freeze({

  x: 0.5,

  y: 1

});

const DOCK_CONFIG = Object.freeze({

  margin: 12,

  dragThreshold: 6,

  sideThreshold: 0.30,

  bottomThreshold: 0.80,

  mobileWidth: 600,

  keyboardStep: 0.04,

  clickSuppression: 300

});


// ==================================================
// 02. POSITION VALIDATION
// ==================================================

function clamp(value, min = 0, max = 1) {

  return Math.min(
    max,
    Math.max(min, value)
  );

}

function normalizePosition(value) {

  if (

    !value ||

    !Number.isFinite(value.x) ||

    !Number.isFinite(value.y)

  ) {

    return { ...DEFAULT_POSITION };

  }

  return {

    x: clamp(value.x),

    y: clamp(value.y)

  };

}

function positionsEqual(first, second) {

  return (

    first.x === second.x &&

    first.y === second.y

  );

}


// ==================================================
// 03. PERSISTENT STORAGE
// ==================================================

async function readPosition(profileId) {

  const record = await storage.read(

    STORAGE_KEY,

    {

      provider: "local",

      scope: profileId,

      fallback: null,

      maxSchemaVersion: SCHEMA_VERSION

    }

  );

  return normalizePosition(
    record?.position
  );

}

async function writePosition(
  profileId,
  position
) {

  return storage.write(

    STORAGE_KEY,

    {

      position: normalizePosition(position)

    },

    {

      provider: "local",

      scope: profileId,

      schemaVersion: SCHEMA_VERSION,

      visibility: "private",

      source: "floating-dock"

    }

  );

}


// ==================================================
// 04. FLOATING DOCK CONTROLLER
// ==================================================

export function createFloatingDock({

  root,

  dock,

  systemBar,

  onShowDesktop = () => {},

  canInteract = () => true,

  onError = error => console.error(error)

} = {}) {

  if (

    !(root instanceof HTMLElement) ||

    !(dock?.element instanceof HTMLElement) ||

    !(systemBar?.element instanceof HTMLElement)

  ) {

    throw new Error(
      "Floating Dock requires workspace controllers."
    );

  }

  if (

    typeof systemBar.setDockHost !== "function"

  ) {

    throw new Error(
      "System Bar does not support Floating Dock."
    );

  }

  const cleanup = createCleanupGroup();

  const element = dock.element;

  const positions = new Map();

  const revisions = new Map();

  const loadedProfiles = new Set();

  const pendingLoads = new Map();

  const pendingSaves = new Map();

  let destroyed = false;

  let editorial = false;

  let expanded = false;

  let manuallyCollapsed = false;

  let interaction = null;

  let frame = null;

  let suppressClickUntil = 0;

  let storageError = null;

  let profileId = profiles.getActiveId();

  let position = { ...DEFAULT_POSITION };


// ==================================================
// 05. ROOT CONTROLS
// ==================================================

  const notificationCount = createElement(

    "span",

    {

      className:
        "floating-dock-notification-count",

      hidden: true,

      attributes: {

        "aria-hidden": "true"

      }

    }

  );
  function createDockGripIcon() {

    const namespace =
      "http://www.w3.org/2000/svg";

    const svg = document.createElementNS(
      namespace,
      "svg"
    );

    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("width", "20");
    svg.setAttribute("height", "20");
    svg.setAttribute("fill", "currentColor");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("focusable", "false");

    for (const x of [9, 15]) {

      for (const y of [6, 12, 18]) {

        const dot = document.createElementNS(
          namespace,
          "circle"
        );

        dot.setAttribute("cx", String(x));
        dot.setAttribute("cy", String(y));
        dot.setAttribute("r", "1.7");

        svg.append(dot);

      }

    }

    return svg;

  }
  
  const toggle = createElement(

    "button",

    {

      className: "floating-dock-toggle",

      attributes: {

        type: "button",

        "aria-label": "Раскрыть Dock",

        "aria-expanded": "false",

        title:
          "Dock · перетащите для перемещения"

      }

    },

    createDockGripIcon(),

    notificationCount

  );

  const systemHost = createElement(

    "div",

    {

      className: "floating-dock-system",

      hidden: true,

      attributes: {

        "aria-label": "Системные функции"

      }

    }

  );

  const desktopButton = createIconButton(

    "home",

    "Показать рабочий стол",

    () => {

      if (!isInteractive()) return;

      collapse();

      try {

        Promise.resolve(
          onShowDesktop()
        ).catch(reportError);

      } catch (error) {

        reportError(error);

      }

    },

    {

      className:
        "floating-dock-desktop-button"

    }

  );

  systemHost.append(desktopButton);

  element.prepend(toggle);

  element.append(systemHost);

  element.classList.add(
    "is-floating-dock"
  );


// ==================================================
// 06. ERROR HANDLING
// ==================================================

  function reportError(error) {

    storageError = {

      message:

        error?.message ||

        String(error),

      code:

        error?.code ?? null,

      timestamp:

        new Date().toISOString()

    };

    try {

      onError(error);

    } catch {

      console.error(error);

    }

  }


// ==================================================
// 07. STATE HELPERS
// ==================================================

  function isMobile() {

    return (

      window.innerWidth <=

      DOCK_CONFIG.mobileWidth

    );

  }

  function isInteractive() {

    return (

      !destroyed &&

      !isMobile() &&

      !element.inert &&

      !element.closest("[inert]") &&

      canInteract()

    );

  }

  function isEditing() {

    return desktop.isEditing(profileId);

  }

  function isBottomPosition() {

    return (

      position.y >=

        DOCK_CONFIG.bottomThreshold &&

      position.x >=

        DOCK_CONFIG.sideThreshold &&

      position.x <=

        1 - DOCK_CONFIG.sideThreshold

    );

  }

  function isCompact() {

    if (

      isMobile() ||

      isEditing()

    ) {

      return false;

    }

    if (expanded) {

      return false;

    }

    return (

      manuallyCollapsed ||

      !isBottomPosition()

    );

  }

  function getPositionName() {

    if (isBottomPosition()) {

      return "bottom";

    }

    if (

      position.x <

      DOCK_CONFIG.sideThreshold

    ) {

      return "left";

    }

    if (

      position.x >

      1 - DOCK_CONFIG.sideThreshold

    ) {

      return "right";

    }

    return "floating";

  }


// ==================================================
// 08. PROFILE POSITION LOADING
// ==================================================

  function loadProfilePosition(targetProfile) {

    if (loadedProfiles.has(targetProfile)) {

      return Promise.resolve(

        positions.get(targetProfile) ||

        { ...DEFAULT_POSITION }

      );

    }

    if (pendingLoads.has(targetProfile)) {

      return pendingLoads.get(targetProfile);

    }

    const revision =

      revisions.get(targetProfile) ?? 0;

    const task = readPosition(targetProfile)

      .then(value => {

        if (destroyed) return value;

        if (

          (revisions.get(targetProfile) ?? 0)

          === revision

        ) {

          positions.set(

            targetProfile,

            normalizePosition(value)

          );

        }

        loadedProfiles.add(targetProfile);

        if (

          targetProfile === profileId &&

          !interaction

        ) {

          position = {

            ...(positions.get(targetProfile) ||

              DEFAULT_POSITION)

          };

          scheduleRender();

        }

        return positions.get(targetProfile);

      })

      .catch(error => {

        reportError(error);

        return (

          positions.get(targetProfile) ||

          { ...DEFAULT_POSITION }

        );

      })

      .finally(() => {

        if (

          pendingLoads.get(targetProfile) === task

        ) {

          pendingLoads.delete(targetProfile);

        }

      });

    pendingLoads.set(
      targetProfile,
      task
    );

    return task;

  }


// ==================================================
// 09. POSITION PERSISTENCE
// ==================================================

  function savePosition(

    targetProfile = profileId,

    value = position

  ) {

    const snapshot = normalizePosition(value);

    positions.set(
      targetProfile,
      snapshot
    );

    revisions.set(

      targetProfile,

      (revisions.get(targetProfile) ?? 0) + 1

    );

    const previous =

      pendingSaves.get(targetProfile) ||

      Promise.resolve();

    const task = previous

      .catch(() => {})

      .then(async () => {

        await writePosition(
          targetProfile,
          snapshot
        );

        loadedProfiles.add(targetProfile);

        storageError = null;

        return true;

      })

      .catch(error => {

        reportError(error);

        return false;

      })

      .finally(() => {

        if (

          pendingSaves.get(targetProfile) === task

        ) {

          pendingSaves.delete(targetProfile);

        }

      });

    pendingSaves.set(
      targetProfile,
      task
    );

    return task;

  }


// ==================================================
// 10. SYSTEM MENU COORDINATION
// ==================================================

  function closeSystemMenus() {

    systemBar.closeWorkspaceMenu({

      restoreFocus: false

    });

  }

  function hasOpenSystemMenu() {

    return Boolean(

      systemHost.querySelector(

        ".workspace-menu:not([hidden])"

      )

    );

  }


// ==================================================
// 11. EDITORIAL WORKSPACE
// ==================================================

  function getEditorialMode() {

    if (isMobile()) return false;

    return windows.getVisibleWindows(

      profiles.getActiveId()

    ).some(item =>

      item.mode === "maximized"

    );

  }

  function synchronizeEditorial() {

    const next = getEditorialMode();

    if (next !== editorial) {

      const leavingEditorial =
        editorial && !next && !isMobile();

      closeSystemMenus();

      systemBar.setDockHost(
        next ? systemHost : null
      );

      editorial = next;

      if (leavingEditorial) {

        position = { ...DEFAULT_POSITION };

        expanded = true;

        manuallyCollapsed = false;

        void savePosition(profileId, position);

      }

    }

    systemHost.hidden = !editorial;

    root.classList.toggle(
      "is-editorial-workspace",
      editorial
    );

  }


// ==================================================
// 12. NOTIFICATION INDICATOR
// ==================================================

  function renderNotifications() {

    let count = 0;

    try {

      count = notifications.getUnreadCount({

        scope: profileId

      });

    } catch (error) {

      reportError(error);

    }

    const visible = Number(count) > 0;

    notificationCount.hidden = !visible;

    notificationCount.textContent =

      count > 99

        ? "99+"

        : String(count);

    const label = isCompact()

      ? "Раскрыть Dock"

      : "Свернуть Dock";

    toggle.setAttribute(

      "aria-label",

      visible

        ? `${label} · уведомлений: ${count}`

        : label

    );

  }


// ==================================================
// 13. VIEWPORT SAFE AREAS
// ==================================================

  function readCSSNumber(style, property) {

    const value = parseFloat(

      style.getPropertyValue(property)

    );

    return Number.isFinite(value)

      ? Math.max(0, value)

      : 0;

  }

  function getPositionBounds() {

    const width = Math.max(
      1,
      window.innerWidth
    );

    const height = Math.max(
      1,
      window.innerHeight
    );

    const style = getComputedStyle(
      document.documentElement
    );

    const margin = DOCK_CONFIG.margin;

    const safeTop = readCSSNumber(

      style,

      "--dual-safe-area-top"

    );

    const left = margin;

    const right = margin;

    const bottom = margin;

    let top = margin + safeTop;

    if (editorial) {

      const header = root.querySelector(

        ".dual-window.is-active" +

        "[data-mode='maximized'] " +

        ".window-header"

      );

      const headerBottom =

        header?.getBoundingClientRect()

          .bottom ?? 44;

      top = Math.max(

        top,

        headerBottom + margin

      );

    } else {

      const barRect =

        systemBar.element.getBoundingClientRect();

      top = Math.max(

        top,

        barRect.bottom + margin

      );

    }

    return {

      width,

      height,

      left,

      right,

      top,

      bottom

    };

  }


// ==================================================
// 14. FLOATING GEOMETRY
// ==================================================

  function clearPositionStyles() {

    for (const property of [

      "left",

      "right",

      "top",

      "bottom"

    ]) {

      element.style.removeProperty(property);

    }

  }

  function applyPosition() {

    if (

      destroyed ||

      isMobile() ||

      !element.isConnected

    ) {

      return;

    }

    const area = getPositionBounds();

    const rect = element.getBoundingClientRect();

    if (

      rect.width <= 0 ||

      rect.height <= 0

    ) {

      return;

    }

    const minX = area.left;

    const maxX = Math.max(

      minX,

      area.width -

        rect.width -

        area.right

    );

    const maxY = Math.max(

      DOCK_CONFIG.margin,

      area.height -

        rect.height -

        area.bottom

    );

    const minY = Math.min(

      area.top,

      maxY

    );

    const left = clamp(

      position.x * area.width -

        rect.width / 2,

      minX,

      maxX

    );

    const top = clamp(

      position.y * area.height -

        rect.height / 2,

      minY,

      maxY

    );

    element.style.left =

      `${Math.round(left)}px`;

    element.style.top =

      `${Math.round(top)}px`;

    element.style.right = "auto";

    element.style.bottom = "auto";

    element.dataset.menuDirection =

      top + rect.height / 2 >

        area.height / 2

          ? "up"

          : "down";

  }


// ==================================================
// 15. MAIN RENDER
// ==================================================

  function render() {

    if (destroyed) return;

    synchronizeEditorial();

    const compact = isCompact();

    const mobile = isMobile();

    element.classList.toggle(

      "is-dock-compact",

      !mobile && compact

    );

    element.classList.toggle(

      "is-dock-expanded",

      !mobile && !compact

    );

    element.dataset.position =

      getPositionName();

    element.dataset.editorial =

      String(editorial);

    toggle.setAttribute(

      "aria-expanded",

      String(!compact)

    );

    toggle.title = compact

      ? "Раскрыть Dock · перетащите для перемещения"

      : "Свернуть Dock · перетащите для перемещения";

    const activeWindow =

      windows.getActiveWindow();

    const activeElement = activeWindow

      ? Array.from(

          root.querySelectorAll(".dual-window")

        ).find(node =>

          node.dataset.windowId === activeWindow.id

        )

      : null;

    if (editorial && activeElement) {

      const style = getComputedStyle(activeElement);

      const color = style.getPropertyValue(

        "--window-header-background"

      ).trim();

      const text = style.getPropertyValue(

        "--window-header-text"

      ).trim();

      if (color) {

        element.style.setProperty(

          "--floating-dock-accent",

          color

        );

      } else {

        element.style.removeProperty(

          "--floating-dock-accent"

        );

      }

      if (text) {

        element.style.setProperty(

          "--floating-dock-on-accent",

          text

        );

      } else {

        element.style.removeProperty(

          "--floating-dock-on-accent"

        );

      }

    } else {

      element.style.removeProperty(

        "--floating-dock-accent"

      );

      element.style.removeProperty(

        "--floating-dock-on-accent"

      );

    }

    renderNotifications();

    if (mobile) {

      clearPositionStyles();

      return;

    }

    applyPosition();

  }

  function scheduleRender() {

    if (

      destroyed ||

      frame !== null

    ) {

      return;

    }

    frame = requestAnimationFrame(() => {

      frame = null;

      try {

        render();

      } catch (error) {

        reportError(error);

      }

    });

  }


// ==================================================
// 16. EXPAND AND COLLAPSE
// ==================================================

  function expand() {

    if (!isInteractive()) {

      return false;

    }

    manuallyCollapsed = false;

    expanded = true;

    render();

    return true;

  }

  function collapse({

    force = false,

    restoreFocus = false

  } = {}) {

    if (destroyed) return false;

    closeSystemMenus();

    expanded = false;

    if (force && !isEditing()) {

      manuallyCollapsed = true;

    }

    render();

    if (

      restoreFocus &&

      isInteractive()

    ) {

      toggle.focus({

        preventScroll: true

      });

    }

    return true;

  }

  function toggleExpanded() {

    if (

      !isInteractive() ||

      interaction ||

      performance.now() < suppressClickUntil

    ) {

      return;

    }

    if (isEditing()) return;

    if (isCompact()) {

      expand();

    } else {

      collapse({

        force: true,

        restoreFocus: true

      });

    }

  }


// ==================================================
// 17. DRAG START
// ==================================================

  function startDrag(event) {

    if (

      !isInteractive() ||

      event.button !== 0 ||

      !event.isPrimary ||

      interaction ||

      isEditing()

    ) {

      return;

    }

    const rect =

      toggle.getBoundingClientRect();

    interaction = {

      pointerId: event.pointerId,

      profileId,

      startX: event.clientX,

      startY: event.clientY,

      handleX:

        event.clientX -

        (rect.left + rect.width / 2),

      handleY:

        event.clientY -

        (rect.top + rect.height / 2),

      previous: { ...position },

      previousExpanded: expanded,

      previousCollapsed: manuallyCollapsed,

      moved: false

    };

    try {

      toggle.setPointerCapture(

        event.pointerId

      );

    } catch {}

  }


// ==================================================
// 18. DRAG MOVEMENT
// ==================================================

  function moveDrag(event) {

    const state = interaction;

    if (

      !state ||

      state.pointerId !== event.pointerId ||

      state.profileId !== profileId

    ) {

      return;

    }

    if (!isInteractive()) {

      finishDrag(null, true);

      return;

    }

    const distance = Math.hypot(

      event.clientX - state.startX,

      event.clientY - state.startY

    );

    if (!state.moved) {

      if (

        distance <

        DOCK_CONFIG.dragThreshold

      ) {

        return;

      }

      state.moved = true;

      closeSystemMenus();

      expanded = false;

      manuallyCollapsed = true;

      element.classList.add(

        "is-floating-dock-dragging"

      );

    }

    if (event.cancelable) {

      event.preventDefault();

    }

    const width = Math.max(
      1,
      window.innerWidth
    );

    const height = Math.max(
      1,
      window.innerHeight
    );

    position = {

      x: clamp(

        (event.clientX - state.handleX) /

        width

      ),

      y: clamp(

        (event.clientY - state.handleY) /

        height

      )

    };

    render();

  }


// ==================================================
// 19. FINISH OR CANCEL DRAG
// ==================================================

  function finishDrag(

    event = null,

    cancelled = false

  ) {

    const state = interaction;

    if (!state) return;

    if (

      event &&

      state.pointerId !== event.pointerId

    ) {

      return;

    }

    interaction = null;

    if (cancelled) {

      position = state.previous;

      expanded = state.previousExpanded;

      manuallyCollapsed =

        state.previousCollapsed;

    } else if (state.moved) {

      expanded = false;

      manuallyCollapsed = false;

      if (

        !positionsEqual(

          position,

          state.previous

        )

      ) {

        void savePosition(

          state.profileId,

          position

        );

      }

    }

    if (state.moved) {

      suppressClickUntil =

        performance.now() +

        DOCK_CONFIG.clickSuppression;

    }

    element.classList.remove(

      "is-floating-dock-dragging"

    );

    try {

      if (

        toggle.hasPointerCapture(

          state.pointerId

        )

      ) {

        toggle.releasePointerCapture(

          state.pointerId

        );

      }

    } catch {}

    if (!destroyed) {

      render();

    }

  }

  function handlePointerUp(event) {

    moveDrag(event);

    finishDrag(event);

  }

  function handlePointerCancel(event) {

    finishDrag(event, true);

  }


// ==================================================
// 20. KEYBOARD INTERACTION
// ==================================================

  function handleToggleKeyboard(event) {

    if (

      !isInteractive() ||

      !event.altKey ||

      isEditing()

    ) {

      return;

    }

    const step = DOCK_CONFIG.keyboardStep;

    const directions = {

      ArrowLeft: [-step, 0],

      ArrowRight: [step, 0],

      ArrowUp: [0, -step],

      ArrowDown: [0, step]

    };

    const direction = directions[event.key];

    if (!direction) return;

    event.preventDefault();

    event.stopPropagation();

    closeSystemMenus();

    position = {

      x: clamp(position.x + direction[0]),

      y: clamp(position.y + direction[1])

    };

    expanded = false;

    manuallyCollapsed = false;

    void savePosition();

    render();

  }

  function handleKeyboard(event) {

    if (

      event.defaultPrevented ||

      event.key !== "Escape" ||

      !isInteractive()

    ) {

      return;

    }

    if (interaction) {

      event.preventDefault();

      finishDrag(null, true);

      return;

    }

    if (hasOpenSystemMenu()) {

      return;

    }

    if (

      expanded &&

      element.contains(document.activeElement)

    ) {

      event.preventDefault();

      collapse({

        restoreFocus: true

      });

    }

  }


// ==================================================
// 21. OUTSIDE INTERACTION
// ==================================================

  function handleOutside(event) {

    if (

      destroyed ||

      !expanded ||

      interaction ||

      isEditing() ||

      element.contains(event.target)

    ) {

      return;

    }

    collapse();

  }

  function handleDockClick(event) {

    if (

      destroyed ||

      interaction ||

      isEditing() ||

      isCompact()

    ) {

      return;

    }

    if (!(event.target instanceof Element)) {

      return;

    }

    const button = event.target.closest(

      ".dock-pinned-apps .dock-app, " +

      ".dock-system-apps .dock-app, " +

      ".system-notifications"

    );

    if (!button || button.disabled) {

      return;

    }

    if (!isBottomPosition()) {

      collapse();

    }

  }


// ==================================================
// 22. RESPONSIVE INTERACTION
// ==================================================

  function handleResize() {

    finishDrag(null, true);

    closeSystemMenus();

    if (isMobile()) {

      expanded = false;

      manuallyCollapsed = false;

    }

    scheduleRender();

  }

  function handleBlur() {

    finishDrag(null, true);

  }

  function handlePageShow() {

    scheduleRender();

  }

  function handleVisibility() {

    if (document.hidden) {

      finishDrag(null, true);

    } else {

      scheduleRender();

    }

  }


// ==================================================
// 23. EVENT LISTENERS
// ==================================================

  function listen(

    target,

    name,

    handler,

    options

  ) {

    target.addEventListener(

      name,

      handler,

      options

    );

    cleanup.add(() => {

      target.removeEventListener(

        name,

        handler,

        options

      );

    });

  }

  listen(

    toggle,

    "click",

    toggleExpanded

  );

  listen(

    toggle,

    "pointerdown",

    startDrag

  );

  listen(

    toggle,

    "pointermove",

    moveDrag

  );

  listen(

    toggle,

    "pointerup",

    handlePointerUp

  );

  listen(

    toggle,

    "pointercancel",

    handlePointerCancel

  );

  listen(

    toggle,

    "lostpointercapture",

    handlePointerCancel

  );

  listen(

    toggle,

    "keydown",

    handleToggleKeyboard

  );

  listen(

    element,

    "click",

    handleDockClick

  );

  listen(

    document,

    "pointerdown",

    handleOutside

  );

  listen(

    document,

    "keydown",

    handleKeyboard

  );

  listen(

    document,

    "visibilitychange",

    handleVisibility

  );

  listen(

    window,

    "resize",

    handleResize

  );

  listen(

    window,

    "orientationchange",

    handleResize

  );

  listen(

    window,

    "blur",

    handleBlur

  );

  listen(

    window,

    "pageshow",

    handlePageShow

  );


// ==================================================
// 24. PROFILE CHANGES
// ==================================================

  function handleProfileChange() {

    finishDrag(null, true);

    closeSystemMenus();

    profileId = profiles.getActiveId();

    position = {

      ...(positions.get(profileId) ||

        DEFAULT_POSITION)

    };

    expanded = false;

    manuallyCollapsed = false;

    render();

    void loadProfilePosition(profileId);

  }


// ==================================================
// 25. DESKTOP EDITING
// ==================================================

  function handleEditStart() {

    finishDrag(null, true);

    closeSystemMenus();

    expanded = true;

    manuallyCollapsed = false;

    scheduleRender();

  }

  function handleEditEnd() {

    expanded = false;

    manuallyCollapsed = false;

    scheduleRender();

  }


// ==================================================
// 26. SYSTEM EVENTS
// ==================================================

  const subscribedEvents = new Set();

  function subscribe(eventName, handler) {

    if (

      typeof eventName !== "string" ||

      subscribedEvents.has(eventName)

    ) {

      return;

    }

    subscribedEvents.add(eventName);

    const unsubscribe = on(

      eventName,

      handler

    );

    if (typeof unsubscribe === "function") {

      cleanup.add(unsubscribe);

    }

  }

  subscribe(

    EVENTS.WINDOWS_CHANGED,

    scheduleRender

  );

  subscribe(

    EVENTS.WINDOW_FOCUSED,

    scheduleRender

  );

  subscribe(

    EVENTS.DEVICE_MODE_CHANGED,

    handleResize

  );

  subscribe(

    EVENTS.PROFILE_CHANGED,

    handleProfileChange

  );

  subscribe(

    EVENTS.DESKTOP_EDIT_STARTED,

    handleEditStart

  );

  subscribe(

    EVENTS.DESKTOP_EDIT_SAVED,

    handleEditEnd

  );

  subscribe(

    EVENTS.DESKTOP_EDIT_CANCELLED,

    handleEditEnd

  );

  subscribe(

    EVENTS.DOCK_CHANGED,

    scheduleRender

  );

  subscribe(

    EVENTS.THEME_CHANGED,

    scheduleRender

  );

  subscribe(

    EVENTS.THEME_PREVIEW_CHANGED,

    scheduleRender

  );

  subscribe(

    EVENTS.TYPOGRAPHY_CHANGED,

    scheduleRender

  );

  subscribe(

    EVENTS.NOTIFICATIONS_CHANGED,

    scheduleRender

  );

  subscribe(

    EVENTS.NOTIFICATION_CHANGED,

    scheduleRender

  );

  subscribe(

    EVENTS.NOTIFICATION_CREATED,

    scheduleRender

  );

  subscribe(

    EVENTS.NOTIFICATION_UPDATED,

    scheduleRender

  );

  subscribe(

    EVENTS.NOTIFICATION_REMOVED,

    scheduleRender

  );

  subscribe(

    EVENTS.LIFECYCLE_STATE_CHANGED,

    () => {

      finishDrag(null, true);

      collapse();

    }

  );


// ==================================================
// 27. RESIZE OBSERVATION
// ==================================================

  if (typeof ResizeObserver === "function") {

    const observer = new ResizeObserver(

      scheduleRender

    );

    observer.observe(element);

    observer.observe(systemBar.element);

    cleanup.add(() => {

      observer.disconnect();

    });

  }


// ==================================================
// 28. NOTIFICATION OBSERVATION
// ==================================================

  if (typeof MutationObserver === "function") {

    const observer = new MutationObserver(

      scheduleRender

    );

    const observed =

      systemBar.element.querySelectorAll(

        ".system-notification-count"

      );

    for (const node of observed) {

      observer.observe(node, {

        childList: true,

        characterData: true,

        subtree: true,

        attributes: true,

        attributeFilter: ["hidden"]

      });

    }

    cleanup.add(() => {

      observer.disconnect();

    });

  }


// ==================================================
// 29. RESET POSITION
// ==================================================

  async function resetPosition() {

    if (!isInteractive()) {

      return false;

    }

    finishDrag(null, true);

    closeSystemMenus();

    position = { ...DEFAULT_POSITION };

    expanded = false;

    manuallyCollapsed = false;

    render();

    return savePosition();

  }


// ==================================================
// 30. DIAGNOSTICS
// ==================================================

  function getDiagnostics() {

    const bounds =

      element.getBoundingClientRect();

    return {

      version: "1.1.1",

      profileId,

      editorial,

      expanded: !isCompact(),

      compact: isCompact(),

      manuallyCollapsed,

      position: { ...position },

      placement: getPositionName(),

      dragging: Boolean(interaction),

      editing: isEditing(),

      mobile: isMobile(),

      independentLayer:

        element.parentElement === root,

      systemControlsMounted:

        Boolean(

          systemHost.querySelector(

            ".system-bar-actions"

          )

        ),

      systemMenuOpen:

        hasOpenSystemMenu(),

      storage: {

        key: STORAGE_KEY,

        provider: "local",

        profileScoped: true,

        loaded:

          loadedProfiles.has(profileId),

        pendingLoads:

          pendingLoads.size,

        pendingSaves:

          pendingSaves.size,

        error: storageError

      },

      bounds: {

        x: bounds.left,

        y: bounds.top,

        width: bounds.width,

        height: bounds.height

      },

      insideViewport:

        bounds.left >= -1 &&

        bounds.top >= -1 &&

        bounds.right <= window.innerWidth + 1 &&

        bounds.bottom <= window.innerHeight + 1,

      destroyed

    };

  }


// ==================================================
// 31. CLEANUP
// ==================================================

  function destroy() {

    if (destroyed) return;

    finishDrag(null, true);

    closeSystemMenus();

    destroyed = true;

    if (frame !== null) {

      cancelAnimationFrame(frame);

      frame = null;

    }

    cleanup.clear();

    systemBar.setDockHost(null);

    root.classList.remove(

      "is-editorial-workspace"

    );

    element.classList.remove(

      "is-floating-dock",

      "is-dock-compact",

      "is-dock-expanded",

      "is-floating-dock-dragging"

    );

    delete element.dataset.position;

    delete element.dataset.editorial;

    delete element.dataset.menuDirection;

    clearPositionStyles();

    element.style.removeProperty(

      "--floating-dock-accent"

    );

    element.style.removeProperty(

      "--floating-dock-on-accent"

    );

    toggle.remove();

    systemHost.remove();

    positions.clear();

    revisions.clear();

    loadedProfiles.clear();

  }


// ==================================================
// 32. INITIALIZATION
// ==================================================

  const ready = loadProfilePosition(profileId);

  scheduleRender();

  return Object.freeze({

    ready,

    render,

    expand,

    collapse,

    resetPosition,

    getDiagnostics,

    destroy

  });

}

export default createFloatingDock;
