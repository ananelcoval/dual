
// ==================================================
// DUAL. — Floating Dock
// Version 1.0.0
// ==================================================

import CONFIG from "../core/config.js";
import profiles from "../core/profiles.js";
import windows from "../core/windows.js";

import {
  EVENTS,
  on
} from "../core/events.js";

import {
  createElement,
  createIcon,
  createIconButton,
  createCleanupGroup
} from "./dom.js";


// --------------------------------------------------
// Configuration
// --------------------------------------------------

const STORAGE_PREFIX =
  `${CONFIG.storage.local.namespace}:floating-dock/v1`;

const DEFAULT_POSITION = Object.freeze({
  x: 0.5,
  y: 1
});

const CONFIGURATION = Object.freeze({
  margin: 12,
  dragThreshold: 6,
  sideThreshold: 0.30,
  bottomThreshold: 0.80,
  mobileWidth: 600
});

function clamp(value, min = 0, max = 1) {
  return Math.min(max, Math.max(min, value));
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

function readPosition(profileId) {
  try {
    return normalizePosition(
      JSON.parse(
        localStorage.getItem(
          `${STORAGE_PREFIX}:${profileId}`
        )
      )
    );
  } catch {
    return { ...DEFAULT_POSITION };
  }
}

function writePosition(profileId, position) {
  localStorage.setItem(
    `${STORAGE_PREFIX}:${profileId}`,
    JSON.stringify(normalizePosition(position))
  );
}


// ==================================================
// Controller
// ==================================================

export function createFloatingDock({

  root,

  dock,

  systemBar,

  onShowDesktop = () => {},

  onError = error => console.error(error)

} = {}) {

  if (!root || !dock?.element || !systemBar) {
    throw new Error(
      "Floating Dock requires workspace controllers."
    );
  }

  const cleanup = createCleanupGroup();

  const element = dock.element;

  let destroyed = false;
  let editorial = false;
  let expanded = false;
  let interaction = null;
  let suppressClickUntil = 0;
  let frame = null;

  let profileId = profiles.getActiveId();

  let position = readPosition(profileId);


  // ------------------------------------------------
  // Controls
  // ------------------------------------------------

  const systemHost = createElement("div", {
    className: "floating-dock-system",
    hidden: true
  });

  const desktopButton = createIconButton(
    "home",
    "Показать рабочий стол",
    () => {
      collapse();
      onShowDesktop();
    },
    {
      className: "floating-dock-desktop-button"
    }
  );

  systemHost.append(desktopButton);

  const toggle = createElement(
    "button",
    {
      className: "floating-dock-toggle",
      attributes: {
        type: "button",
        "aria-label": "Раскрыть Dock",
        "aria-expanded": "false",
        title: "Dock · перетащите для перемещения"
      }
    },
    createIcon("grid", { size: 20 })
  );

  element.prepend(toggle);
  element.append(systemHost);

  element.classList.add("is-floating-dock");


  // ------------------------------------------------
  // Presentation state
  // ------------------------------------------------

  function isMobile() {
    return (
      window.innerWidth <=
      CONFIGURATION.mobileWidth
    );
  }

  function isBottomPosition() {

    return (
      position.y >= CONFIGURATION.bottomThreshold &&

      position.x >= CONFIGURATION.sideThreshold &&

      position.x <= 1 - CONFIGURATION.sideThreshold
    );

  }

  function isCompact() {

    return (
      !dock.element.classList.contains("is-editing") &&

      !isBottomPosition() &&

      !expanded
    );

  }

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

    if (next === editorial) return;

    systemBar.closeAllMenus();

    editorial = next;

    systemBar.setDockHost(
      editorial ? systemHost : null
    );

    systemHost.hidden = !editorial;

    root.classList.toggle(
      "is-editorial-workspace",
      editorial
    );

  }


  // ------------------------------------------------
  // Position
  // ------------------------------------------------

  function getPositionBounds() {

    const width = window.innerWidth;
    const height = window.innerHeight;

    const margin = CONFIGURATION.margin;

    const top = editorial

      ? 56

      : Math.max(
          margin,
          systemBar.element
            .getBoundingClientRect().bottom + margin
        );

    return {
      width,
      height,
      margin,
      top
    };

  }

  function applyPosition() {

    if (destroyed || isMobile()) return;

    const {
      width,
      height,
      margin,
      top
    } = getPositionBounds();

    const rect = element.getBoundingClientRect();

    if (!rect.width || !rect.height) return;

    const minX = margin;

    const maxX = Math.max(
      minX,
      width - rect.width - margin
    );

    const minY = Math.min(
      top,
      Math.max(
        margin,
        height - rect.height - margin
      )
    );

    const maxY = Math.max(
      minY,
      height - rect.height - margin
    );

    const centerX = position.x * width;

    const centerY = position.y * height;

    const left = clamp(
      centerX - rect.width / 2,
      minX,
      maxX
    );

    const upper = clamp(
      centerY - rect.height / 2,
      minY,
      maxY
    );

    element.style.left = `${Math.round(left)}px`;

    element.style.top = `${Math.round(upper)}px`;

    element.style.bottom = "auto";

    element.style.right = "auto";

    element.dataset.menuDirection =

      upper + rect.height / 2 > height / 2

        ? "up"

        : "down";

  }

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

  function render() {

    if (destroyed) return;

    synchronizeEditorial();

    const mobile = isMobile();

    const compact = !mobile && isCompact();

    element.classList.toggle(
      "is-dock-compact",
      compact
    );

    element.classList.toggle(
      "is-dock-expanded",
      !mobile && !compact
    );

    element.dataset.position =

      isBottomPosition()

        ? "bottom"

        : position.x < 0.5

          ? "left"

          : "right";

    toggle.setAttribute(
      "aria-expanded",
      String(!compact)
    );

    toggle.setAttribute(
      "aria-label",

      compact

        ? "Раскрыть Dock"

        : "Свернуть или переместить Dock"
    );

    if (mobile) {

      clearPositionStyles();

      return;

    }

    applyPosition();

  }

  function scheduleRender() {

    if (destroyed || frame !== null) return;

    frame = requestAnimationFrame(() => {

      frame = null;

      render();

    });

  }

  function savePosition() {

    try {
      writePosition(profileId, position);
    } catch (error) {
      onError(error);
    }

  }


  // ------------------------------------------------
  // Expand / collapse
  // ------------------------------------------------

  function collapse() {

    systemBar.closeAllMenus();

    expanded = false;

    render();

  }

  function toggleExpanded() {

    if (
      destroyed ||
      isMobile() ||
      performance.now() < suppressClickUntil
    ) {
      return;
    }

    if (isBottomPosition()) {

      position = {
        x: 0.90,
        y: 0.65
      };

      expanded = false;

      savePosition();

    } else {

      if (expanded) {
        systemBar.closeAllMenus();
      }

      expanded = !expanded;

    }

    render();

  }

  toggle.addEventListener(
    "click",
    toggleExpanded
  );


  // ------------------------------------------------
  // Whole-Dock dragging
  // ------------------------------------------------

  function startDrag(event) {

    if (
      destroyed ||
      isMobile() ||
      event.button !== 0 ||
      !event.isPrimary ||
      interaction
    ) {
      return;
    }

    const rect = element.getBoundingClientRect();

    interaction = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      centerX: rect.left + rect.width / 2,
      centerY: rect.top + rect.height / 2,
      previous: { ...position },
      previousExpanded: expanded,
      moved: false
    };

    try {
      toggle.setPointerCapture(
        event.pointerId
      );
    } catch {}

  }

  function moveDrag(event) {

    const state = interaction;

    if (
      !state ||
      event.pointerId !== state.pointerId
    ) {
      return;
    }

    const dx = event.clientX - state.startX;

    const dy = event.clientY - state.startY;

    if (!state.moved) {

      if (
        Math.hypot(dx, dy) <
        CONFIGURATION.dragThreshold
      ) {
        return;
      }

      state.moved = true;

      systemBar.closeAllMenus();

      expanded = false;

      element.classList.add(
        "is-floating-dock-dragging"
      );

    }

    if (event.cancelable) {
      event.preventDefault();
    }

    position = {

      x: clamp(
        (state.centerX + dx) /
        Math.max(1, window.innerWidth)
      ),

      y: clamp(
        (state.centerY + dy) /
        Math.max(1, window.innerHeight)
      )

    };

    render();

  }

  function finishDrag(event, cancelled = false) {

    const state = interaction;

    if (!state) return;

    if (
      event &&
      event.pointerId !== state.pointerId
    ) {
      return;
    }

    interaction = null;

    if (cancelled) {

      position = state.previous;

      expanded = state.previousExpanded;

    } else if (state.moved) {

      expanded = false;

      savePosition();

    }

    if (state.moved) {
      suppressClickUntil =
        performance.now() + 250;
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

    render();

  }

  function pointerUp(event) {
    moveDrag(event);
    finishDrag(event);
  }

  function pointerCancel(event) {
    finishDrag(event, true);
  }

  function handleBlur() {
    finishDrag(null, true);
  }

  toggle.addEventListener(
    "pointerdown",
    startDrag
  );

  toggle.addEventListener(
    "pointermove",
    moveDrag
  );

  toggle.addEventListener(
    "pointerup",
    pointerUp
  );

  toggle.addEventListener(
    "pointercancel",
    pointerCancel
  );

  toggle.addEventListener(
    "lostpointercapture",
    pointerCancel
  );


  // ------------------------------------------------
  // Keyboard and outside interaction
  // ------------------------------------------------

  function handleKeyboard(event) {

    if (event.defaultPrevented) return;

    if (
      event.key === "Escape" &&
      interaction
    ) {

      event.preventDefault();

      finishDrag(null, true);

      return;

    }

    if (
      event.key === "Escape" &&
      expanded
    ) {

      event.preventDefault();

      collapse();

      toggle.focus({
        preventScroll: true
      });

    }

  }

  function handleToggleKeyboard(event) {

    if (!event.altKey || isMobile()) return;

    const directions = {
      ArrowLeft: [-0.05, 0],
      ArrowRight: [0.05, 0],
      ArrowUp: [0, -0.05],
      ArrowDown: [0, 0.05]
    };

    const direction = directions[event.key];

    if (!direction) return;

    event.preventDefault();

    systemBar.closeAllMenus();

    position = {
      x: clamp(position.x + direction[0]),
      y: clamp(position.y + direction[1])
    };

    expanded = false;

    savePosition();

    render();

  }

  function handleOutside(event) {

    if (
      !expanded ||
      interaction ||
      element.contains(event.target)
    ) {
      return;
    }

    collapse();

  }

  function handleDockClick(event) {

    if (
      !expanded ||
      interaction ||
      element.classList.contains("is-editing")
    ) {
      return;
    }

    if (
      event.target.closest(
        ".dock-pinned-apps .dock-app, " +
        ".dock-system-apps .dock-app, " +
        ".system-notifications"
      )
    ) {

      collapse();

    }

  }

  toggle.addEventListener(
    "keydown",
    handleToggleKeyboard
  );

  element.addEventListener(
    "click",
    handleDockClick
  );

  document.addEventListener(
    "pointerdown",
    handleOutside
  );

  document.addEventListener(
    "keydown",
    handleKeyboard
  );

  window.addEventListener(
    "blur",
    handleBlur
  );

  function handleResize() {

    finishDrag(null, true);

    systemBar.closeAllMenus();

    scheduleRender();

  }

  window.addEventListener(
    "resize",
    handleResize
  );

  cleanup.add(() => {

    document.removeEventListener(
      "pointerdown",
      handleOutside
    );

    document.removeEventListener(
      "keydown",
      handleKeyboard
    );

    window.removeEventListener(
      "blur",
      handleBlur
    );

    window.removeEventListener(
      "resize",
      handleResize
    );

  });


  // ------------------------------------------------
  // System subscriptions
  // ------------------------------------------------

  function subscribe(eventName, handler) {

    if (typeof eventName !== "string") return;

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
    EVENTS.DEVICE_MODE_CHANGED,
    scheduleRender
  );

  subscribe(
    EVENTS.PROFILE_CHANGED,
    () => {

      finishDrag(null, true);

      systemBar.closeAllMenus();

      profileId = profiles.getActiveId();

      position = readPosition(profileId);

      expanded = false;

      render();

    }
  );

  subscribe(
    EVENTS.DESKTOP_EDIT_STARTED,
    scheduleRender
  );

  subscribe(
    EVENTS.DESKTOP_EDIT_SAVED,
    scheduleRender
  );

  subscribe(
    EVENTS.DESKTOP_EDIT_CANCELLED,
    scheduleRender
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
    EVENTS.LIFECYCLE_STATE_CHANGED,
    () => {

      collapse();

    }
  );

  if (typeof ResizeObserver === "function") {

    const observer = new ResizeObserver(
      scheduleRender
    );

    observer.observe(element);

    cleanup.add(() => observer.disconnect());

  }


  // ------------------------------------------------
  // Reset and diagnostics
  // ------------------------------------------------

  function resetPosition() {

    position = { ...DEFAULT_POSITION };

    expanded = false;

    savePosition();

    render();

  }

  function getDiagnostics() {

    return {
      profileId,
      editorial,
      expanded,
      compact: isCompact(),
      position: { ...position },
      dragging: Boolean(interaction),
      independentLayer:
        element.parentElement === root,
      mobile: isMobile()
    };

  }


  // ------------------------------------------------
  // Cleanup
  // ------------------------------------------------

  function destroy() {

    if (destroyed) return;

    finishDrag(null, true);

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

    clearPositionStyles();

    toggle.remove();

    systemHost.remove();

  }

  scheduleRender();

  return Object.freeze({
    render,
    collapse,
    resetPosition,
    getDiagnostics,
    destroy
  });

}

export default createFloatingDock;
