
// ==================================================
// DUAL. — Dock Interface Controller
// ==================================================

import profiles from "../core/profiles.js";
import desktop from "../core/desktop.js";
import registry from "../core/registry.js";
import windows from "../core/windows.js";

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
// Permanent system applications
// --------------------------------------------------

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

// --------------------------------------------------
// Dock controller
// --------------------------------------------------

export function createDock({

  onOpenApplication = () => {},

  onOpenLibrary = () => {},

  onOpenCommandCenter = () => {},

  onOpenSettings = () => {},

  onError = error => console.error(error)

} = {}) {

  const cleanup = createCleanupGroup();

  let dragging = null;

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

    className: "dock-system-apps"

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

    return desktop.isEditing(activeProfile());

  }

  function perform(operation) {

    try {

      return operation();

    } catch (error) {

      onError(error);

      return null;

    }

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

    perform(() => {

      if (!registry.canOpenApp(

        appId,

        activeProfile()

      )) {

        return;

      }

      const state = getApplicationState(appId);

      if (!state.running) {

        onOpenApplication(appId);

        return;

      }

      const target = [...state.windows].sort(

        (a, b) => b.zIndex - a.zIndex

      )[0];

      if (target.mode === "minimized") {

        windows.restore(target.id);

        return;

      }

      windows.focus(target.id);

    });

  }

  // ------------------------------------------------
  // Resolve Dock applications
  //
  // Pinned applications are followed by temporary
  // entries for currently running applications.
  // ------------------------------------------------

  function getDockApplications() {

    const profileId = activeProfile();

    const pinned = desktop.getResolvedDockApps(

      profileId

    );

    const result = pinned.map(app => ({

      app,

      pinned: true

    }));

    const included = new Set(

      pinned.map(app => app.id)

    );

    const permanent = new Set(

      SYSTEM_ACTIONS.map(item => item.id)

    );

    for (const item of windows.getWindowsForProfile(

      profileId

    )) {

      if (

        included.has(item.appId) ||

        permanent.has(item.appId)

      ) {

        continue;

      }

      const app = registry.getApp(item.appId);

      if (

        !app ||

        !registry.canOpenApp(app.id, profileId)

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
  // Drag state
  // ------------------------------------------------

  function clearDragging() {

    dragging = null;

    for (const item of element.querySelectorAll(

      ".is-dragging, .is-drop-target"

    )) {

      item.classList.remove(

        "is-dragging",

        "is-drop-target"

      );

    }

  }

  function canDrop() {

    return Boolean(

      dragging &&

      isEditing() &&

      dragging.profileId === activeProfile()

    );

  }

  function moveDraggedApplication(index) {

    if (!canDrop()) return;

    const state = dragging;

    clearDragging();

    perform(() => {

      desktop.moveDockApp(

        state.appId,

        index,

        state.profileId

      );

      render();

    });

  }

  // ------------------------------------------------
  // Dock editing
  // ------------------------------------------------

  function addEditingControls(wrapper, app, pinned) {

    const profileId = activeProfile();

    if (!pinned) {

      wrapper.append(

        createIconButton(

          "plus",

          `Закрепить ${app.name} в Dock`,

          () => {

            perform(() => {

              desktop.pinDockApp(app.id, {

                profileId

              });

              render();

            });

          },

          {

            className: "dock-edit-button"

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

            if (isEditing()) return;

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

      profileId

    );

    const wrapper = createElement(

      "div",

      {

        className: "dock-app-wrapper",

        dataset: {

          appId: app.id,

          pinned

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

    // ----------------------------------------------
    // Drag and drop
    // ----------------------------------------------

    button.addEventListener(

      "dragstart",

      event => {

        dragging = {

          appId: app.id,

          profileId

        };

        event.dataTransfer.effectAllowed = "move";

        event.dataTransfer.setData(

          "text/plain",

          app.id

        );

        button.classList.add("is-dragging");

      }

    );

    button.addEventListener(

      "dragend",

      clearDragging

    );

    wrapper.addEventListener(

      "dragover",

      event => {

        if (!canDrop()) return;

        event.preventDefault();

        event.stopPropagation();

        event.dataTransfer.dropEffect = "move";

        wrapper.classList.add("is-drop-target");

      }

    );

    wrapper.addEventListener(

      "dragleave",

      () => {

        wrapper.classList.remove("is-drop-target");

      }

    );

    wrapper.addEventListener(

      "drop",

      event => {

        if (!canDrop()) return;

        event.preventDefault();

        event.stopPropagation();

        const index = desktop.getDock(

          profileId

        ).indexOf(app.id);

        moveDraggedApplication(index);

      }

    );

    // ----------------------------------------------
    // Keyboard reordering
    // ----------------------------------------------

    button.addEventListener(

      "keydown",

      event => {

        if (

          !event.altKey ||

          !["ArrowLeft", "ArrowRight"]

            .includes(event.key)

        ) {

          return;

        }

        event.preventDefault();

        const items = desktop.getDock(profileId);

        const index = items.indexOf(app.id);

        const direction =

          event.key === "ArrowLeft" ? -1 : 1;

        const target = Math.max(

          0,

          Math.min(

            items.length - 1,

            index + direction

          )

        );

        perform(() => {

          desktop.moveDockApp(

            app.id,

            target,

            profileId

          );

          render();

          const next = Array.from(

            pinnedContainer.querySelectorAll(

              ".dock-app"

            )

          ).find(

            item => item.dataset.appId === app.id

          );

          next?.focus();

        });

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

        onOpenLibrary({

          mode: "browse",

          profileId: activeProfile()

        });

      },

      "command-center": onOpenCommandCenter,

      settings: onOpenSettings

    };

    const buttons = SYSTEM_ACTIONS.map(action => {

      const state = getApplicationState(action.id);

      return createIconButton(

        action.icon,

        action.label,

        handlers[action.id],

        {

          className: [

            "dock-app",

            "dock-system-button",

            state.running && "is-running",

            state.active && "is-active"

          ],

          dataset: {

            actionId: action.id

          }

        }

      );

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

    return createIconButton(

      "plus",

      "Закрепить приложение в Dock",

      () => {

        onOpenLibrary({

          mode: "dock",

          profileId: activeProfile()

        });

      },

      {

        className: "dock-app dock-add-button"

      }

    );

  }

  // ------------------------------------------------
  // Complete render
  // ------------------------------------------------

  function render() {

    const editing = isEditing();

    const scrollLeft = pinnedContainer.scrollLeft;

    const applications = getDockApplications();

    const children = applications.map(

      createDockApplication

    );

    if (editing) {

      children.push(createAddButton());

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

    pinnedContainer.scrollLeft = scrollLeft;

    renderSystemActions();

  }

  // ------------------------------------------------
  // Drop at the end of the Dock
  // ------------------------------------------------

  pinnedContainer.addEventListener(

    "dragover",

    event => {

      if (!canDrop()) return;

      event.preventDefault();

    }

  );

  pinnedContainer.addEventListener(

    "drop",

    event => {

      if (!canDrop()) return;

      event.preventDefault();

      moveDraggedApplication(

        desktop.getDock(activeProfile()).length - 1

      );

    }

  );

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

  function renderForProfile(detail) {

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

  // ------------------------------------------------
  // Initialization
  // ------------------------------------------------

  render();

  // ------------------------------------------------
  // Destroy
  // ------------------------------------------------

  function destroy() {

    clearDragging();

    cleanup.clear();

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
