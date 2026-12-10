
// ==================================================
// DUAL. — Dock Interface Controller
// ==================================================

import profiles from "../core/profiles.js";

import desktop, {
  DESKTOP_CONFIG
} from "../core/desktop.js";
import registry from "../core/registry.js";

import windows from "../core/windows.js";

import applicationAppearance
  from "../core/application-appearance.js";

import {
  EVENTS,
  on
} from "../core/events.js";

import {
  createElement,
  createIcon,
  createIconButton,
  applyApplicationColors,
  replaceChildren,
  createCleanupGroup
} from "./dom.js";

// --------------------------------------------------
// Configuration
// --------------------------------------------------

const DOCK_UI_CONFIG = Object.freeze({
  touchDragThreshold: 8,
  scrollEdge: 44,
  scrollSpeed: 12
});

const SYSTEM_ACTIONS = Object.freeze([

  {
    id: "app-library",
    icon: "grid",
    label: "Библиотека приложений"
  },

  {
    id: "command-center",
    icon: "search",
    label: "Быстрый поиск"
  },

  {
    id: "settings",
    icon: "settings",
    label: "Настройки"
  }

]);

const SYSTEM_IDS = new Set([
  "settings",
  "launcher",
  "command-center",
  "app-library",
  "quick-search"
]);

// ==================================================
// Dock controller
// ==================================================

export function createDock({

  onOpenApplication = () => {},

  onOpenLibrary = () => {},

  onOpenCommandCenter = () => {},

  onOpenSettings = () => {},

  onError = error => console.error(error)

} = {}) {

  const cleanup = createCleanupGroup();

  let dragging = null;
  let touchInteraction = null;
  let scrollFrame = null;

  let destroyed = false;

  let renderedProfileId = null;

  const profileScrollPositions = new Map();

  // ------------------------------------------------
  // Root elements
  // ------------------------------------------------

  const pinnedContainer = createElement("div", {

    className: "dock-pinned-apps",

    attributes: {
      "aria-label": "Приложения"
    }

  });

  const divider = createElement("span", {

    className: "dock-divider",

    attributes: {
      "aria-hidden": "true"
    }

  });

  const systemContainer = createElement("div", {

    className: "dock-system-apps",

    attributes: {
      "aria-label": "Системные приложения"
    }

  });

  const element = createElement(

    "nav",

    {

      className: "desktop-dock",

      id: "dual-dock",

      attributes: {
        "aria-label": "Панель приложений DUAL"
      }

    },

    pinnedContainer,

    divider,

    systemContainer

  );

  // ------------------------------------------------
  // State helpers
  // ------------------------------------------------

  function activeProfile() {

    return profiles.getActiveId();

  }

  function isEditing() {

    return desktop.isEditing(
      activeProfile()
    );

  }

  function canEdit(

    profileId = activeProfile()

  ) {

    return (

      !destroyed &&

      profileId === activeProfile() &&

      desktop.isEditing(profileId)

    );

  }

  function perform(operation) {

    if (destroyed) return null;

    try {

      return operation();

    } catch (error) {

      onError(error);

      return null;

    }

  }

  function runAsync(operation) {

    if (destroyed) return;

    try {

      Promise.resolve(
        operation()
      ).catch(onError);

    } catch (error) {

      onError(error);

    }

  }

  function isDockFull(

    profileId = activeProfile()

  ) {

    return (

      desktop.getDock(profileId).length >=

      DESKTOP_CONFIG.maxDockApps

    );

  }

  function isPinned(

    appId,

    profileId = activeProfile()

  ) {

    return desktop.isAppInDock(

      appId,

      profileId

    );

  }

  // ------------------------------------------------
  // Application window state
  // ------------------------------------------------

  function getApplicationWindows(appId) {

    return windows.getWindowsForProfile(

      activeProfile()

    ).filter(

      item => item.appId === appId

    );

  }

  function getApplicationState(appId) {

    const items = getApplicationWindows(appId);

    const activeId = windows.getActiveWindowId();

    return {

      running: items.length > 0,

      active: items.some(

        item => item.id === activeId

      ),

      minimized:

        items.length > 0 &&

        items.every(

          item => item.mode === "minimized"

        ),

      count: items.length,

      windows: items

    };

  }

  // ------------------------------------------------
  // Application activation
  // ------------------------------------------------

  function activateApplication(appId) {

    if (destroyed) return;

    return perform(() => {

      if (!registry.canOpenApp(

        appId,

        activeProfile()

      )) {

        return;

      }

      const state = getApplicationState(appId);

      if (!state.running) {

        runAsync(() =>

          onOpenApplication(appId)

        );

        return;

      }

      const target = [...state.windows].sort(

        (a, b) => b.zIndex - a.zIndex

      )[0];

      if (!target) return;

      if (target.mode === "minimized") {

        windows.restore(target.id);

        return;

      }

      windows.focus(target.id);

    });

  }

  // ------------------------------------------------
  // Resolve Dock applications
  // ------------------------------------------------

  function getDockApplications() {

    const profileId = activeProfile();

    const pinned = desktop.getResolvedDockApps(

      profileId

    ).filter(

      app => !SYSTEM_IDS.has(app.id)

    );

    const result = pinned.map(app => ({

      app,

      pinned: true

    }));

    const included = new Set(

      pinned.map(app => app.id)

    );

    for (const item of windows.getWindowsForProfile(

      profileId

    )) {

      if (

        included.has(item.appId) ||

        SYSTEM_IDS.has(item.appId)

      ) {

        continue;

      }

      const app = registry.getApp(item.appId);

      if (

        !app ||

        !registry.canOpenApp(

          app.id,

          profileId

        )

      ) {

        continue;

      }

      included.add(app.id);

      result.push({

        app,

        pinned: false

      });

    }

    return result;

  }

  // ------------------------------------------------
  // Focus helpers
  // ------------------------------------------------

  function focusApplication(appId) {

    const button = Array.from(

      pinnedContainer.querySelectorAll(

        ".dock-app[data-app-id]"

      )

    ).find(

      item => item.dataset.appId === appId

    );

    if (!button) return;

    button.focus({

      preventScroll: true

    });

    ensureApplicationVisible(button);

  }

  function ensureApplicationVisible(button) {

    const viewport =

      pinnedContainer.getBoundingClientRect();

    const rect = button.getBoundingClientRect();

    const padding = 8;

    if (rect.left < viewport.left + padding) {

      pinnedContainer.scrollLeft -=

        viewport.left + padding - rect.left;

    } else if (

      rect.right > viewport.right - padding

    ) {

      pinnedContainer.scrollLeft +=

        rect.right - viewport.right + padding;

    }

  }

  // =================================================
  // Drag state
  // =================================================

  function createDragState(appId, profileId) {

    if (

      !canEdit(profileId) ||

      !isPinned(appId, profileId)

    ) {

      return null;

    }

    return {

      appId,

      profileId

    };

  }

  function canDrop() {

    return Boolean(

      dragging &&

      canEdit(dragging.profileId) &&

      isPinned(

        dragging.appId,

        dragging.profileId

      )

    );

  }

  function clearDropTargets() {

    for (const node of element.querySelectorAll(

      ".is-drop-target"

    )) {

      node.classList.remove(

        "is-drop-target"

      );

    }

  }

  function markDropTarget(node) {

    clearDropTargets();

    node?.classList.add(

      "is-drop-target"

    );

  }

  function clearDragging() {

    const interaction = touchInteraction;

    touchInteraction = null;

    dragging = null;

    if (scrollFrame !== null) {

      cancelAnimationFrame(scrollFrame);

      scrollFrame = null;

    }

    if (interaction) {

      try {

        if (

          interaction.button.hasPointerCapture(

            interaction.pointerId

          )

        ) {

          interaction.button.releasePointerCapture(

            interaction.pointerId

          );

        }

      } catch {}

    }

    for (const node of element.querySelectorAll(

      ".is-dragging, .is-drop-target"

    )) {

      node.classList.remove(

        "is-dragging",

        "is-drop-target"

      );

    }

    element.classList.remove(

      "is-dragging"

    );

  }

  // ------------------------------------------------
  // Position calculation
  //
  // The core removes the application before
  // inserting it into the destination position.
  // ------------------------------------------------

  function getRelativePosition(

    appId,

    targetAppId,

    after,

    profileId

  ) {

    const remaining = desktop.getDock(

      profileId

    ).filter(

      id => id !== appId

    );

    const index = remaining.indexOf(

      targetAppId

    );

    if (index < 0) return null;

    return index + (after ? 1 : 0);

  }

  function moveApplication(

    appId,

    index,

    profileId

  ) {

    if (

      !canEdit(profileId) ||

      !isPinned(appId, profileId)

    ) {

      return false;

    }

    if (!Number.isInteger(index)) {

      return false;

    }

    const items = desktop.getDock(

      profileId

    );

    const current = items.indexOf(appId);

    if (current < 0) return false;

    const position = Math.max(

      0,

      Math.min(

        index,

        items.length - 1

      )

    );

    if (current === position) {

      return false;

    }

    const result = perform(() =>

      desktop.moveDockApp(

        appId,

        position,

        profileId

      )

    );

    if (!result) return false;

    render();

    return true;

  }

  function moveRelative(

    state,

    targetAppId,

    after = false

  ) {

    if (

      !state ||

      state.appId === targetAppId

    ) {

      return false;

    }

    const index = getRelativePosition(

      state.appId,

      targetAppId,

      after,

      state.profileId

    );

    if (index === null) return false;

    return moveApplication(

      state.appId,

      index,

      state.profileId

    );

  }

  // ------------------------------------------------
  // Drop target resolution
  // ------------------------------------------------

  function getPinnedWrappers() {

    return Array.from(

      pinnedContainer.querySelectorAll(

        ".dock-app-wrapper"

      )

    ).filter(

      node => node.dataset.pinned === "true"

    );

  }

  function resolveDropTarget(node, x, y) {

    if (!canDrop() || !node) {

      return null;

    }

    if (!pinnedContainer.contains(node)) {

      return null;

    }

    const wrapper = node.closest(

      ".dock-app-wrapper"

    );

    if (wrapper) {

      if (

        wrapper.dataset.pinned !== "true" ||

        wrapper.dataset.appId === dragging.appId

      ) {

        return null;

      }

      const targetAppId = wrapper.dataset.appId;

      if (!isPinned(

        targetAppId,

        dragging.profileId

      )) {

        return null;

      }

      const rect = wrapper.getBoundingClientRect();

      return {

        appId: targetAppId,

        after: x >= rect.left + rect.width / 2,

        element: wrapper

      };

    }

    // Empty spaces are resolved against the
    // nearest visible pinned shortcut.

    const wrappers = getPinnedWrappers().filter(

      item =>

        item.dataset.appId !== dragging.appId

    );

    if (!wrappers.length) return null;

    for (const item of wrappers) {

      const rect = item.getBoundingClientRect();

      if (x < rect.left + rect.width / 2) {

        return {

          appId: item.dataset.appId,

          after: false,

          element: item

        };

      }

    }

    const last = wrappers.at(-1);

    return {

      appId: last.dataset.appId,

      after: true,

      element: last

    };

  }

  function applyDropTarget(target) {

    if (!canDrop() || !target) {

      clearDragging();

      return false;

    }

    const state = {

      ...dragging

    };

    clearDragging();

    const moved = moveRelative(

      state,

      target.appId,

      target.after

    );

    if (moved) {

      focusApplication(state.appId);

    }

    return moved;

  }

  // ------------------------------------------------
  // Native drag and drop
  // ------------------------------------------------

  function handleNativeDragOver(event) {

    if (!canDrop()) return;

    const target = resolveDropTarget(

      event.target,

      event.clientX,

      event.clientY

    );

    if (!target) {

      clearDropTargets();

      if (event.dataTransfer) {

        event.dataTransfer.dropEffect = "none";

      }

      return;

    }

    event.preventDefault();

    event.stopPropagation();

    if (event.dataTransfer) {

      event.dataTransfer.dropEffect = "move";

    }

    markDropTarget(

      target.element

    );

  }

  function handleNativeDrop(event) {

    if (!canDrop()) return;

    event.preventDefault();

    event.stopPropagation();

    const target = resolveDropTarget(

      event.target,

      event.clientX,

      event.clientY

    );

    applyDropTarget(target);

  }

  function handleNativeDragLeave(event) {

    if (

      !pinnedContainer.contains(

        event.relatedTarget

      )

    ) {

      clearDropTargets();

    }

  }

  // =================================================
  // Touch interaction
  // =================================================

  function startTouchInteraction(

    event,

    appId,

    button,

    profileId

  ) {

    if (

      !canEdit(profileId) ||

      event.pointerType !== "touch" ||

      !event.isPrimary ||

      touchInteraction

    ) {

      return;

    }

    clearDragging();

    const state = createDragState(

      appId,

      profileId

    );

    if (!state) return;

    touchInteraction = {

      ...state,

      button,

      pointerId: event.pointerId,

      startX: event.clientX,

      startY: event.clientY,

      x: event.clientX,

      y: event.clientY,

      started: false,

      target: null

    };

    try {

      button.setPointerCapture(

        event.pointerId

      );

    } catch {}

  }

  function updateTouchTarget() {

    const interaction = touchInteraction;

    if (

      !interaction ||

      !interaction.started

    ) {

      return;

    }

    const node = document.elementFromPoint(

      interaction.x,

      interaction.y

    );

    interaction.target = resolveDropTarget(

      node,

      interaction.x,

      interaction.y

    );

    markDropTarget(

      interaction.target?.element || null

    );

  }

  function scrollDuringTouchDrag() {

    scrollFrame = null;

    const interaction = touchInteraction;

    if (

      !interaction ||

      !interaction.started ||

      !canDrop()

    ) {

      return;

    }

    const rect =

      pinnedContainer.getBoundingClientRect();

    const edge = Math.min(

      DOCK_UI_CONFIG.scrollEdge,

      rect.width / 3

    );

    const speed = DOCK_UI_CONFIG.scrollSpeed;

    let delta = 0;

    const withinVerticalBounds =

      interaction.y >= rect.top - 12 &&

      interaction.y <= rect.bottom + 12;

    if (

      withinVerticalBounds &&

      edge > 0

    ) {

      if (

        interaction.x >= rect.left - 12 &&

        interaction.x < rect.left + edge

      ) {

        delta = -speed *

          Math.min(

            1,

            (

              rect.left + edge -

              interaction.x

            ) / edge

          );

      } else if (

        interaction.x <= rect.right + 12 &&

        interaction.x > rect.right - edge

      ) {

        delta = speed *

          Math.min(

            1,

            (

              interaction.x -

              (rect.right - edge)

            ) / edge

          );

      }

    }

    if (delta !== 0) {

      pinnedContainer.scrollLeft += delta;

      updateTouchTarget();

    }

    scrollFrame = requestAnimationFrame(

      scrollDuringTouchDrag

    );

  }

  function handleTouchMove(event) {

    const interaction = touchInteraction;

    if (

      !interaction ||

      event.pointerId !== interaction.pointerId

    ) {

      return;

    }

    if (!canEdit(interaction.profileId)) {

      clearDragging();

      return;

    }

    interaction.x = event.clientX;

    interaction.y = event.clientY;

    if (!interaction.started) {

      const distance = Math.hypot(

        interaction.x - interaction.startX,

        interaction.y - interaction.startY

      );

      if (

        distance <

        DOCK_UI_CONFIG.touchDragThreshold

      ) {

        return;

      }

      interaction.started = true;

      dragging = {

        appId: interaction.appId,

        profileId: interaction.profileId

      };

      interaction.button.classList.add(

        "is-dragging"

      );

      element.classList.add(

        "is-dragging"

      );

      scrollFrame = requestAnimationFrame(

        scrollDuringTouchDrag

      );

    }

    if (event.cancelable) {

      event.preventDefault();

    }

    updateTouchTarget();

  }

  function handleTouchEnd(event) {

    const interaction = touchInteraction;

    if (

      !interaction ||

      event.pointerId !== interaction.pointerId

    ) {

      return;

    }

    if (

      event.type !== "pointerup" ||

      !interaction.started ||

      !canDrop()

    ) {

      clearDragging();

      return;

    }

    interaction.x = event.clientX;

    interaction.y = event.clientY;

    updateTouchTarget();

    const target = interaction.target;

    if (event.cancelable) {

      event.preventDefault();

    }

    applyDropTarget(target);

  }

  // ------------------------------------------------
  // Keyboard reordering
  // ------------------------------------------------

  function moveWithKeyboard(

    appId,

    profileId,

    event

  ) {

    if (

      !event.altKey ||

      !canEdit(profileId) ||

      !["ArrowLeft", "ArrowRight"]

        .includes(event.key)

    ) {

      return;

    }

    event.preventDefault();

    const source = createDragState(

      appId,

      profileId

    );

    if (!source) return;

    const items = desktop.getResolvedDockApps(

      profileId

    ).filter(

      app => !SYSTEM_IDS.has(app.id)

    );

    const index = items.findIndex(

      app => app.id === appId

    );

    if (index < 0) return;

    const backwards = event.key === "ArrowLeft";

    const target = items[

      index + (backwards ? -1 : 1)

    ];

    if (!target) return;

    const moved = moveRelative(

      source,

      target.id,

      !backwards

    );

    if (moved) {

      focusApplication(appId);

    }

  }

  // =================================================
  // Dock editing controls
  // =================================================

  function addEditingControls(

    wrapper,

    app,

    pinned

  ) {

    const profileId = activeProfile();

    if (!pinned) {

      wrapper.append(

        createIconButton(

          "plus",

          `Закрепить ${app.name} в Dock`,

          () => {

            if (

              !canEdit(profileId) ||

              isDockFull(profileId)

            ) {

              return;

            }

            perform(() => {

              desktop.pinDockApp(

                app.id,

                { profileId }

              );

              render();

              focusApplication(app.id);

            });

          },

          {

            className: "dock-edit-button",

            disabled: isDockFull(profileId)

          }

        )

      );

      return;

    }

    wrapper.append(

      createIconButton(

        "close",

        `Открепить ${app.name} из Dock`,

        () => {

          if (!canEdit(profileId)) return;

          perform(() => {

            desktop.unpinDockApp(

              app.id,

              profileId

            );

            render();

          });

        },

        {

          className: "dock-edit-button"

        }

      )

    );

  }

  // ------------------------------------------------
  // Application button
  // ------------------------------------------------

  function createDockApplication({

    app,

    pinned

  }) {

    const profileId = activeProfile();

    const editing = isEditing();

    const state = getApplicationState(app.id);

    const status = [

      app.name,

      state.running

        ? `Открытых окон: ${state.count}`

        : null,

      state.minimized

        ? "Свёрнуто"

        : null,

      !pinned

        ? "Не закреплено"

        : null

    ].filter(Boolean).join(" · ");

    const button = createElement(

      "button",

      {

        className: [

          "dock-app",

          state.running && "is-running",

          state.active && "is-active",

          state.minimized && "is-minimized",

          !pinned && "is-temporary"

        ],

        attributes: {

          type: "button",

          title: status,

          "aria-label": status,

          "aria-pressed": state.active,

          draggable: editing && pinned

        },

        dataset: {

          appId: app.id

        },

        on: {

          click: () => {

            if (

              destroyed ||

              isEditing() ||

              activeProfile() !== profileId

            ) {

              return;

            }

            activateApplication(app.id);

          }

        }

      },

      createIcon(

        app.icon || "app",

        { size: 22 }

      )

    );

    applyApplicationColors(

      button,

      app.color,

      profileId,

      app.id

    );

    const wrapper = createElement(

      "div",

      {

        className: "dock-app-wrapper",

        dataset: {

          appId: app.id,

          pinned: String(pinned)

        }

      },

      button

    );

    if (!editing) {

      return wrapper;

    }

    addEditingControls(

      wrapper,

      app,

      pinned

    );

    if (!pinned) {

      return wrapper;

    }

    // Touch scrolling is disabled only on
    // movable shortcuts while editing.

    button.style.touchAction = "none";

    button.style.webkitUserSelect = "none";

    button.style.userSelect = "none";

    // Native drag and drop

    button.addEventListener(

      "dragstart",

      event => {

        if (

          !canEdit(profileId) ||

          touchInteraction ||

          !event.dataTransfer

        ) {

          event.preventDefault();

          return;

        }

        clearDragging();

        dragging = createDragState(

          app.id,

          profileId

        );

        if (!dragging) {

          event.preventDefault();

          return;

        }

        event.dataTransfer.effectAllowed = "move";

        event.dataTransfer.setData(

          "text/plain",

          app.id

        );

        button.classList.add(

          "is-dragging"

        );

        element.classList.add(

          "is-dragging"

        );

      }

    );

    button.addEventListener(

      "dragend",

      clearDragging

    );

    // Touch drag and drop

    button.addEventListener(

      "pointerdown",

      event => {

        startTouchInteraction(

          event,

          app.id,

          button,

          profileId

        );

      }

    );

    button.addEventListener(

      "contextmenu",

      event => {

        if (

          touchInteraction ||

          dragging

        ) {

          event.preventDefault();

        }

      }

    );

    // Keyboard reordering

    button.addEventListener(

      "keydown",

      event => {

        moveWithKeyboard(

          app.id,

          profileId,

          event

        );

      }

    );

    return wrapper;

  }

  // ------------------------------------------------
  // System buttons
  // ------------------------------------------------

  function renderSystemActions() {

    const handlers = {

      "app-library": () => {

        runAsync(() =>

          onOpenLibrary({

            mode: "browse",

            profileId: activeProfile()

          })

        );

      },

      "command-center": () => {

        runAsync(onOpenCommandCenter);

      },

      settings: () => {

        runAsync(onOpenSettings);

      }

    };

    const buttons = SYSTEM_ACTIONS.map(action => {

      const state = getApplicationState(action.id);

      const button = createIconButton(

        action.icon,

        action.label,

        handlers[action.id],

        {

          className: [

            "dock-app",

            "dock-system-button",

            action.id === "settings" &&
              "dock-system-settings",

            state.running && "is-running",

            state.active && "is-active"

          ],

          dataset: {

            actionId: action.id

          }

        }

      );

      if (action.id === "settings") {

        const app = registry.getApp("settings");

        applyApplicationColors(

          button,

          app?.color ?? "primary",

          activeProfile(),

          "settings"

        );

      }

      return button;

    });

    replaceChildren(

      systemContainer,

      buttons

    );

  }

  // ------------------------------------------------
  // Add pinned application
  // ------------------------------------------------

  function createAddButton() {

    const profileId = activeProfile();

    const full = isDockFull(profileId);

    return createIconButton(

      "plus",

      full

        ? "Dock заполнен"

        : "Закрепить приложение в Dock",

      () => {

        if (

          !canEdit(profileId) ||

          isDockFull(profileId)

        ) {

          return;

        }

        runAsync(() =>

          onOpenLibrary({

            mode: "dock",

            profileId

          })

        );

      },

      {

        className: "dock-app dock-add-button",

        disabled: full

      }

    );

  }

  // =================================================
  // Complete render
  // =================================================

  function render() {

    if (destroyed) return;

    clearDragging();

    const profileId = activeProfile();

    const editing = isEditing();

    if (renderedProfileId) {

      profileScrollPositions.set(

        renderedProfileId,

        pinnedContainer.scrollLeft

      );

    }

    const previousScroll =

      profileScrollPositions.get(profileId)

      || 0;

    const focused = document.activeElement;

    const restoreApplicationId =

      renderedProfileId === profileId &&

      pinnedContainer.contains(focused)

        ? focused?.closest(

            ".dock-app-wrapper"

          )?.dataset.appId

        : null;

    const restoreActionId =

      renderedProfileId === profileId &&

      systemContainer.contains(focused)

        ? focused?.dataset.actionId

        : null;

    const restoreAddButton = Boolean(

      renderedProfileId === profileId &&

      focused?.classList.contains(

        "dock-add-button"

      )

    );

    const applications = getDockApplications();

    const children = applications.map(

      createDockApplication

    );

    if (editing) {

      children.push(

        createAddButton()

      );

    }

    element.classList.toggle(

      "is-editing",

      editing

    );

    replaceChildren(

      pinnedContainer,

      children

    );

    divider.hidden = children.length === 0;

    pinnedContainer.hidden = children.length === 0;

    pinnedContainer.scrollLeft = previousScroll;

    renderedProfileId = profileId;

    renderSystemActions();

    // Restore keyboard focus after replacement
    // without unexpectedly moving the page.

    if (restoreApplicationId) {

      const button = Array.from(

        pinnedContainer.querySelectorAll(

          ".dock-app[data-app-id]"

        )

      ).find(

        item =>

          item.dataset.appId === restoreApplicationId

      );

      button?.focus({

        preventScroll: true

      });

    } else if (restoreActionId) {

      Array.from(

        systemContainer.querySelectorAll(

          "[data-action-id]"

        )

      ).find(

        item => item.dataset.actionId === restoreActionId

      )?.focus({

        preventScroll: true

      });

    } else if (restoreAddButton) {

      pinnedContainer.querySelector(

        ".dock-add-button:not([disabled])"

      )?.focus({

        preventScroll: true

      });

    }

  }

  // ------------------------------------------------
  // Drag listeners
  // ------------------------------------------------

  pinnedContainer.addEventListener(

    "dragover",

    handleNativeDragOver

  );

  pinnedContainer.addEventListener(

    "drop",

    handleNativeDrop

  );

  pinnedContainer.addEventListener(

    "dragleave",

    handleNativeDragLeave

  );

  // ------------------------------------------------
  // Pointer listeners
  // ------------------------------------------------

  document.addEventListener(

    "pointermove",

    handleTouchMove,

    { passive: false }

  );

  document.addEventListener(

    "pointerup",

    handleTouchEnd

  );

  document.addEventListener(

    "pointercancel",

    handleTouchEnd

  );

  document.addEventListener(

    "lostpointercapture",

    handleTouchEnd

  );

  // ------------------------------------------------
  // Interaction cancellation
  // ------------------------------------------------

  function handleGlobalKeydown(event) {

    if (

      event.key === "Escape" &&

      (dragging || touchInteraction)

    ) {

      event.preventDefault();

      clearDragging();

    }

  }

  function handleVisibilityChange() {

    if (document.hidden) {

      clearDragging();

    }

  }

  document.addEventListener(

    "keydown",

    handleGlobalKeydown

  );

  document.addEventListener(

    "visibilitychange",

    handleVisibilityChange

  );

  window.addEventListener(

    "blur",

    clearDragging

  );

  // ------------------------------------------------
  // Cleanup
  // ------------------------------------------------

  cleanup.add(() => {

    pinnedContainer.removeEventListener(

      "dragover",

      handleNativeDragOver

    );

    pinnedContainer.removeEventListener(

      "drop",

      handleNativeDrop

    );

    pinnedContainer.removeEventListener(

      "dragleave",

      handleNativeDragLeave

    );

    document.removeEventListener(

      "pointermove",

      handleTouchMove

    );

    document.removeEventListener(

      "pointerup",

      handleTouchEnd

    );

    document.removeEventListener(

      "pointercancel",

      handleTouchEnd

    );

    document.removeEventListener(

      "lostpointercapture",

      handleTouchEnd

    );

    document.removeEventListener(

      "keydown",

      handleGlobalKeydown

    );

    document.removeEventListener(

      "visibilitychange",

      handleVisibilityChange

    );

    window.removeEventListener(

      "blur",

      clearDragging

    );

  });

  // =================================================
  // System subscriptions
  // =================================================

  function subscribe(eventName, handler) {

    if (typeof eventName !== "string") {

      return;

    }

    const unsubscribe = on(

      eventName,

      handler

    );

    if (

      typeof unsubscribe === "function"

    ) {

      cleanup.add(unsubscribe);

    }

  }

  function renderForProfile(detail) {

    if (destroyed) return;

    if (

      detail?.profileId &&

      detail.profileId !== activeProfile()

    ) {

      return;

    }

    render();

  }

  subscribe(

    EVENTS.PROFILE_CHANGED,

    () => {

      clearDragging();

      render();

    }

  );

  subscribe(

    EVENTS.DOCK_CHANGED,

    renderForProfile

  );

  subscribe(

    EVENTS.DESKTOP_EDIT_STARTED,

    renderForProfile

  );

  subscribe(

    EVENTS.DESKTOP_EDIT_SAVED,

    renderForProfile

  );

  subscribe(

    EVENTS.DESKTOP_EDIT_CANCELLED,

    renderForProfile

  );

  subscribe(

    EVENTS.WINDOWS_CHANGED,

    renderForProfile

  );

  subscribe(

    EVENTS.THEME_CHANGED,

    render

  );

  subscribe(

    EVENTS.THEME_PREVIEW_CHANGED,

    render

  );

  subscribe(

    EVENTS.APP_REGISTERED,

    render

  );

  subscribe(

    EVENTS.APP_REGISTRY_CHANGED,

    render

  );

  subscribe(

    EVENTS.DEVICE_MODE_CHANGED,

    () => {

      clearDragging();

      render();

    }

  );
  cleanup.add(

    applicationAppearance.subscribe(detail => {

      if (destroyed) return;

      if (

        detail.profileId &&

        detail.profileId !== activeProfile()

      ) {

        return;

      }

      const profileId = activeProfile();

      for (const button of pinnedContainer.querySelectorAll(

        ".dock-app[data-app-id]"

      )) {

        const app = registry.getApp(

          button.dataset.appId

        );

        if (!app) continue;

        applyApplicationColors(

          button,

          app.color,

          profileId,

          app.id

        );

      }

      const settingsButton =
        systemContainer.querySelector(
          '[data-action-id="settings"]'
        );

      if (settingsButton) {

        const app = registry.getApp("settings");

        applyApplicationColors(

          settingsButton,

          app?.color ?? "primary",

          profileId,

          "settings"

        );

      }

    })

  );
  // ------------------------------------------------
  // Initialization
  // ------------------------------------------------

  render();

  // ------------------------------------------------
  // Destroy
  // ------------------------------------------------

  function destroy() {

    if (destroyed) return;

    destroyed = true;

    clearDragging();

    cleanup.clear();

    profileScrollPositions.clear();

    element.remove();

  }

  // ------------------------------------------------
  // Public controller
  // ------------------------------------------------

  return Object.freeze({

    element,

    render,

    getDockApplications,

    getApplicationState,

    activateApplication,

    destroy

  });

}

export default createDock;
