
// ==================================================
// DUAL. — Window Interface Controller
// ==================================================

import profiles from "../core/profiles.js";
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
  createButton,
  applyApplicationColors,
  replaceChildren,
  createCleanupGroup
} from "./dom.js";

// --------------------------------------------------
// Configuration
// --------------------------------------------------

const RESIZE_DIRECTIONS = Object.freeze([

  "n", "s", "e", "w",
  "ne", "nw", "se", "sw"

]);

// --------------------------------------------------
// Application module loading
// --------------------------------------------------

export async function loadApplicationModule(app) {

  if (

    typeof app.entry !== "string" ||

    !/^apps\/[a-z0-9_-]+\/(?:[a-z0-9_-]+\/)*[a-z0-9_-]+\.js$/i
      .test(app.entry)

  ) {

    throw new Error(

      `Invalid application entry: ${app.id}`

    );

  }

  const url = new URL(

    `../${app.entry}`,

    import.meta.url

  );

  return import(url.href);

}

// --------------------------------------------------
// Window interface
// --------------------------------------------------

export function createWindowInterface({

  onError = error => console.error(error),

  loadModule = loadApplicationModule,

  onOpenApplication = (appId, options = {}) =>

    windows.open(appId, options)

} = {}) {

  const cleanup = createCleanupGroup();

  const views = new Map();

  let interaction = null;
  let destroyed = false;

  const element = createElement("div", {

    className: "window-layer",

    id: "dual-window-layer",

    attributes: {

      "aria-label": "Окна приложений"

    }

  });

  // ------------------------------------------------
  // Error handling
  // ------------------------------------------------

  function perform(operation) {

    try {

      return operation();

    } catch (error) {

      onError(error);

      return null;

    }

  }

  // ------------------------------------------------
  // Loading state
  // ------------------------------------------------

  function renderLoading(view) {

    replaceChildren(

      view.content,

      createElement(

        "div",

        {

          className: "window-state",

          attributes: {

            role: "status",

            "aria-live": "polite"

          }

        },

        createElement("span", {

          className: "window-loading-spinner",

          attributes: {

            "aria-hidden": "true"

          }

        }),

        createElement("p", {

          className: "window-state-description",

          text: "Загрузка приложения…"

        })

      )

    );

  }

  // ------------------------------------------------
  // Application error state
  // ------------------------------------------------

  function renderError(view, error) {

    replaceChildren(

      view.content,

      createElement(

        "div",

        {

          className: "window-state",

          attributes: {

            role: "alert"

          }

        },

        createElement(

          "span",

          {

            className: "window-state-icon"

          },

          createIcon("alert", { size: 24 })

        ),

        createElement("h2", {

          className: "window-state-title",

          text: "Не удалось открыть приложение"

        }),

        createElement("p", {

          className: "window-state-description",

          text: error?.message ||

            "Неизвестная ошибка загрузки."

        }),

        createButton({

          text: "Повторить",

          icon: "refresh",

          className: "btn btn-primary",

          onClick: () => mountApplication(view)

        })

      )

    );

  }

  // ------------------------------------------------
  // Application cleanup
  // ------------------------------------------------

  async function disposeApplication(instance) {

    if (

      instance &&

      typeof instance.destroy === "function"

    ) {

      try {

        await instance.destroy();

      } catch (error) {

        onError(error);

      }

    }

  }

  // ------------------------------------------------
  // Application lifecycle
  //
  // Supported application contract:
  //
  // export function mount(context) {
  //
  //   return {
  //
  //     element: HTMLElement,
  //
  //     destroy() {},
  //
  //     onVisibilityChange(visible) {},
  //
  //     async onNavigationChange(request) {
  //
  //       // request.navigation
  //       // request.options
  //       // request.previous
  //       // request.requestRevision
  //       // request.signal
  //       // request.isCurrent()
  //
  //     }
  //
  //   };
  //
  // }
  //
  // A default exported mount function is supported.
  // ------------------------------------------------

  async function mountApplication(view) {

    if (view.disposed || destroyed) return;

    const generation = ++view.generation;

    view.abortController?.abort();
    
    view.navigationController?.abort();

    view.navigationController = null;

    view.navigationScheduled = false;

    view.navigationRunning = false;

    view.deliveredRequestRevision = 0;

    view.deliveredNavigation = null;

    const abortController = new AbortController();

    view.abortController = abortController;

    const previous = view.instance;

    view.instance = null;

    renderLoading(view);

    await disposeApplication(previous);

    function isCurrent() {

      return (

        !destroyed &&

        !view.disposed &&

        view.generation === generation &&

        !abortController.signal.aborted

      );

    }

    if (!isCurrent()) return;

    let instance = null;

    try {

      const module = await loadModule(view.app);

      if (!isCurrent()) return;

      const mount = module.mount || module.default;

      if (typeof mount !== "function") {

        throw new Error(

          "Приложение не экспортирует функцию mount()."

        );

      }

          const initialState = windows.getWindow(view.id);

      if (!initialState) {

        throw new Error(
          "Окно приложения больше не существует."
        );

      }

      const context = Object.freeze({

        // Application identity

        app: view.app,

        appId: view.app.id,

        profileId: view.profileId,

        windowId: view.id,

        signal: abortController.signal,

        // Initial navigation request

        navigation: initialState.navigation,

        options: initialState.options,

        requestRevision:
          initialState.requestRevision,

        // Current navigation state

        getNavigation: () => {

          if (!isCurrent()) return null;

          return windows.getNavigation(view.id);

        },

        getOptions: () => {

          if (!isCurrent()) return null;

          return windows.getOptions(view.id);

        },

        getWindowState: () => {

          if (!isCurrent()) return null;

          return windows.getWindow(view.id);

        },

        // Internal application navigation

        navigate: (request = {}) => {

          if (

            !isCurrent() ||

            profiles.getActiveId() !== view.profileId

          ) {

            return null;

          }

          return perform(() =>

            windows.navigate(view.id, request)

          );

        },

        // Window controls

        close: () => {

          if (!isCurrent()) return;

          perform(() => windows.close(view.id));

        },

        setTitle: title => {

          if (!isCurrent()) return;

          perform(() =>

            windows.setTitle(view.id, title)

          );

        },

        // Open another application

        openApplication: async (appId, options = {}) => {

          if (

            !isCurrent() ||

            profiles.getActiveId() !== view.profileId

          ) {

            return null;

          }

          try {

            return await onOpenApplication(

              appId,

              options

            );

          } catch (error) {

            if (isCurrent()) {

              onError(error);

            }

            return null;

          }

        },

        // Responsive application navigation

        setNavigationOpen: open => {

          if (!isCurrent()) return;

          setNavigationOpen(view, open);

        }

      });

      instance = await mount(context);

      if (!isCurrent()) {

        await disposeApplication(instance);

        return;

      }

      const applicationElement =

        instance instanceof HTMLElement

          ? instance

          : instance?.element;

      if (!(applicationElement instanceof HTMLElement)) {

        throw new Error(

          "Приложение не вернуло HTML-элемент."

        );

      }

      view.instance = instance;

      view.content.classList.toggle(

        "is-app-shell",

        applicationElement.classList.contains(

          "app-layout"

        )

      );

      replaceChildren(

        view.content,

        applicationElement

      );

      updateNavigationAvailability(view);

      notifyVisibility(view, !view.element.hidden);
      // The initial request was supplied through
      // mount(context).

      view.deliveredRequestRevision =

        initialState.requestRevision;

      view.deliveredNavigation =

        structuredClone(initialState.navigation);

      // Deliver a newer request if navigation
      // changed while the application was loading.

      scheduleNavigation(view);

    } catch (error) {

      await disposeApplication(instance);

      if (!isCurrent()) return;

      view.instance = null;

      view.content.classList.remove("is-app-shell");

      renderError(view, error);

      onError(error);

    }

  }

  // ------------------------------------------------
  // Application visibility
  // ------------------------------------------------

  function notifyVisibility(view, visible) {

    if (

      typeof view.instance?.onVisibilityChange !==

      "function"

    ) {

      return;

    }

    try {

      const result =

        view.instance.onVisibilityChange(visible);

      Promise.resolve(result).catch(onError);

    } catch (error) {

      onError(error);

    }

  }

  // ------------------------------------------------
  // Mobile navigation
  // ------------------------------------------------

  function updateNavigationAvailability(view) {

    const sidebar = view.content.querySelector(

      ".app-sidebar"

    );

    view.navigationButton.hidden = !sidebar;

    if (!sidebar) {

      setNavigationOpen(view, false);

    }

  }

  function setNavigationOpen(view, open) {

    const available = Boolean(

      view.content.querySelector(".app-sidebar")

    );

    const next = Boolean(

      open &&

      available &&

      view.state?.mode === "fullscreen"

    );

    view.element.classList.toggle(

      "is-navigation-open",

      next

    );

    view.navigationButton.setAttribute(

      "aria-expanded",

      String(next)

    );

    view.navigationBackdrop.hidden = !next;

  }

  // ------------------------------------------------
  // Resize handles
  // ------------------------------------------------

  function createResizeHandles(view) {

    return RESIZE_DIRECTIONS.map(direction => {

      const handle = createElement("span", {

        className:

          `window-resize-handle window-resize-${direction}`,

        dataset: {

          direction

        },

        attributes: {

          "aria-hidden": "true"

        }

      });

      handle.addEventListener(

        "pointerdown",

        event => {

          event.stopPropagation();

          startInteraction(

            view,

            event,

            "resize",

            direction

          );

        }

      );

      return handle;

    });

  }

  // ------------------------------------------------
  // Create window view
  // ------------------------------------------------

  function createView(state) {

    const app = registry.getApp(state.appId);

    if (!app) {

      throw new Error(

        `Unknown application: ${state.appId}`

      );

    }

    const view = {

      id: state.id,

      app,

      profileId: state.profileId,

      state,

      generation: 0,

      disposed: false,

      instance: null,

      abortController: null,

      // Navigation lifecycle

      navigationController: null,

      navigationScheduled: false,

      navigationRunning: false,

      deliveredRequestRevision: 0,

      deliveredNavigation: null

    };

    // ----------------------------------------------
    // Identity
    // ----------------------------------------------

    const title = createElement("h2", {

      className: "window-title",

      id: `title-${state.id}`,

      text: state.title || app.name

    });

    const appIcon = createElement(

      "span",

      {

        className: "window-app-icon",

        attributes: {

          "aria-hidden": "true"

        }

      },

      createIcon(app.icon || "app")

    );

    const identity = createElement(

      "div",

      {

        className: "window-header-identity"

      },

      appIcon,

      title

    );

    // ----------------------------------------------
    // Window controls
    // ----------------------------------------------

    const minimize = createIconButton(

      "minus",

      "Свернуть окно",

      () => perform(() =>

        windows.minimize(state.id)

      ),

      {

        className:

          "window-control window-control-minimize"

      }

    );

    const maximize = createIconButton(

      "maximize",

      "Развернуть окно",

      () => perform(() =>

        windows.toggleMaximize(state.id)

      ),

      {

        className:

          "window-control window-control-maximize"

      }

    );

    const close = createIconButton(

      "close",

      "Закрыть окно",

      () => perform(() =>

        windows.close(state.id)

      ),

      {

        className:

          "window-control window-control-close"

      }

    );

    const navigationButton = createIconButton(

      "menu",

      "Навигация приложения",

      () => {

        setNavigationOpen(

          view,

          !view.element.classList.contains(

            "is-navigation-open"

          )

        );

      },

      {

        className:

          "window-control window-navigation-toggle",

        attributes: {

          "aria-expanded": "false"

        }

      }

    );

    navigationButton.hidden = true;

    const controls = createElement(

      "div",

      {

        className: "window-controls"

      },

      minimize,

      maximize,

      close

    );

    const header = createElement(

      "header",

      {

        className: "window-header"

      },

      navigationButton,

      identity,

      controls

    );

    // ----------------------------------------------
    // Application content
    // ----------------------------------------------

    const content = createElement("div", {

      className: "window-content"

    });

    const navigationBackdrop = createElement(

      "button",

      {

        className: "window-navigation-backdrop",

        hidden: true,

        attributes: {

          type: "button",

          "aria-label": "Закрыть навигацию"

        },

        on: {

          click: () => {

            setNavigationOpen(view, false);

          }

        }

      }

    );

    const body = createElement(

      "div",

      {

        className: "window-body"

      },

      content,

      navigationBackdrop

    );

    // ----------------------------------------------
    // Window root
    // ----------------------------------------------

    const windowElement = createElement(

      "section",

      {

        className: "dual-window",

        attributes: {

          role: "dialog",

          "aria-labelledby": title.id,

          tabindex: "-1"

        },

        dataset: {

          windowId: state.id,

          appId: state.appId,

          profileId: state.profileId

        }

      },

      header,

      body

    );

    Object.assign(view, {

      element: windowElement,

      header,

      title,

      content,

      minimize,

      maximize,

      close,

      navigationButton,

      navigationBackdrop

    });

    windowElement.append(

      ...createResizeHandles(view)

    );

    // ----------------------------------------------
    // Window focus
    // ----------------------------------------------

    windowElement.addEventListener(

      "pointerdown",

      () => {

        if (

          windows.getActiveWindowId() !== view.id

        ) {

          perform(() => windows.focus(view.id));

        }

      }

    );

    windowElement.addEventListener(

      "focusin",

      () => {

        if (

          windows.getActiveWindowId() !== view.id

        ) {

          perform(() => windows.focus(view.id));

        }

      }

    );

    // ----------------------------------------------
    // Dragging
    // ----------------------------------------------

    header.addEventListener(

      "pointerdown",

      event => {

        if (event.target.closest("button")) {

          return;

        }

        startInteraction(

          view,

          event,

          "drag"

        );

      }

    );

    header.addEventListener(

      "dblclick",

      event => {

        if (event.target.closest("button")) {

          return;

        }

        if (!view.state.maximizable) return;

        perform(() =>

          windows.toggleMaximize(view.id)

        );

      }

    );

    // ----------------------------------------------
    // Keyboard shortcuts inside window
    // ----------------------------------------------

    windowElement.addEventListener(

      "keydown",

      event => {

        if (

          event.key === "Escape" &&

          windowElement.classList.contains(

            "is-navigation-open"

          )

        ) {

          event.preventDefault();

          event.stopPropagation();

          setNavigationOpen(view, false);

          navigationButton.focus();

        }

      }

    );

    views.set(state.id, view);

    element.append(windowElement);

    updateView(view, state);

    return view;

  }

  // ------------------------------------------------
  // Apply core window state
  // ------------------------------------------------

  function updateView(view, state) {

    const previous = view.state;

    const wasVisible = !view.element.hidden;

    view.state = state;

        // Cancel an outdated navigation request.

    if (

      previous?.requestRevision !==

      state.requestRevision

    ) {

      view.navigationController?.abort();

    }

    if (

      state.profileId !== profiles.getActiveId()

    ) {

      view.navigationController?.abort();

    } else {

      scheduleNavigation(view);

    }

    const activeProfile = profiles.getActiveId();

    const activeWindow = windows.getActiveWindowId();

    const visible =

      state.profileId === activeProfile &&

      state.mode !== "minimized";

    const active = state.id === activeWindow;

    const bounds = state.bounds;

    const node = view.element;

    node.hidden = !visible;

    node.inert = !visible;

    node.dataset.mode = state.mode;

    node.dataset.draggable =

      String(Boolean(state.draggable));

    node.dataset.resizable =

      String(Boolean(state.resizable));

    node.dataset.minimizable =

      String(Boolean(state.minimizable));

    node.dataset.maximizable =

      String(Boolean(state.maximizable));

    node.style.left = `${bounds.x}px`;

    node.style.top = `${bounds.y}px`;

    node.style.width = `${bounds.width}px`;

    node.style.height = `${bounds.height}px`;

    node.style.zIndex = String(state.zIndex);

    node.classList.toggle(

      "is-active",

      active && visible

    );

    node.classList.toggle(

      "is-minimized",

      state.mode === "minimized"

    );

    const nextTitle = state.title || view.app.name;

    if (view.title.textContent !== nextTitle) {

      view.title.textContent = nextTitle;

    }

    view.minimize.disabled = !state.minimizable;

    view.maximize.disabled = !state.maximizable;

    const maximized = state.mode === "maximized";

    const maximizeLabel = maximized

      ? "Восстановить размер окна"

      : "Развернуть окно";

    if (

      view.maximize.getAttribute("aria-label") !==

      maximizeLabel

    ) {

      replaceChildren(

        view.maximize,

        createIcon(

          maximized ? "restore" : "maximize"

        )

      );

      view.maximize.title = maximizeLabel;

      view.maximize.setAttribute(

        "aria-label",

        maximizeLabel

      );

    }

    if (

      state.mode !== "fullscreen" ||

      !visible

    ) {

      setNavigationOpen(view, false);

    }

    if (wasVisible !== visible) {

      notifyVisibility(view, visible);

    }

    if (

      interaction?.view === view &&

      (

        !visible ||

        previous?.mode !== state.mode

      )

    ) {

      stopInteraction();

    }

  }
  // ------------------------------------------------
  // Application navigation lifecycle
  // ------------------------------------------------

  function scheduleNavigation(view) {

    if (

      destroyed ||

      view.disposed ||

      !view.instance ||

      view.navigationScheduled

    ) return;

    view.navigationScheduled = true;

    const generation = view.generation;

    queueMicrotask(() => {

      if (generation !== view.generation) return;

      view.navigationScheduled = false;

      if (

        destroyed ||

        view.disposed ||

        !view.instance

      ) return;

      void deliverNavigation(view);

    });

  }

  async function deliverNavigation(view) {

    if (

      destroyed ||

      view.disposed ||

      !view.instance ||

      view.navigationRunning

    ) return;

    const state = windows.getWindow(view.id);

    if (!state) return;

    if (

      state.profileId !== profiles.getActiveId()

    ) return;

    if (

      state.requestRevision <=

      view.deliveredRequestRevision

    ) return;

    const instance = view.instance;

    const generation = view.generation;

    const revision = state.requestRevision;

    const handler = instance.onNavigationChange;

    if (typeof handler !== "function") {

      view.deliveredRequestRevision = revision;

      onError(new Error(

        `Application ${view.app.id} does not ` +

        "implement onNavigationChange()."

      ));

      return;

    }

    view.navigationController?.abort();

    const controller = new AbortController();

    view.navigationController = controller;

    view.navigationRunning = true;

    const previous = view.deliveredNavigation

      ? structuredClone(view.deliveredNavigation)

      : null;

    const request = Object.freeze({

      appId: state.appId,

      profileId: state.profileId,

      windowId: state.id,

      navigation: structuredClone(

        state.navigation

      ),

      options: structuredClone(

        state.options

      ),

      requestRevision: revision,

      previous,

      signal: controller.signal,

      isCurrent: () => {

        if (

          destroyed ||

          view.disposed ||

          view.generation !== generation ||

          controller.signal.aborted ||

          profiles.getActiveId() !== state.profileId

        ) return false;

        return (

          windows.getWindow(view.id)

            ?.requestRevision === revision

        );

      }

    });

     try {

      await handler.call(instance, request);

      if (request.isCurrent()) {

        view.deliveredRequestRevision = revision;

        view.deliveredNavigation =

          structuredClone(state.navigation);

        updateNavigationAvailability(view);

      }

    } catch (error) {

      if (request.isCurrent()) {

        // A failed request is acknowledged
        // to prevent an endless retry loop.

        view.deliveredRequestRevision = revision;

        if (error?.name !== "AbortError") {

          onError(error);

        }

      }

    } finally {

      if (

        !view.disposed &&

        !destroyed &&

        view.generation === generation

      ) {

        view.navigationRunning = false;

        if (

          view.navigationController === controller

        ) {

          view.navigationController = null;

        }

        const latest = windows.getWindow(view.id);

        if (

          latest &&

          latest.profileId === profiles.getActiveId() &&

          latest.requestRevision >

            view.deliveredRequestRevision

        ) {

          scheduleNavigation(view);

        }

      }

    }

  }
  // ------------------------------------------------
  // Theme updates
  // ------------------------------------------------

  function updateColors() {

    for (const view of views.values()) {

      applyApplicationColors(

        view.element,

        view.app.color,

        view.profileId

      );

    }

  }

  // ------------------------------------------------
  // Pointer interaction
  // ------------------------------------------------

  function startInteraction(

    view,

    event,

    type,

    direction = null

  ) {

    if (

      interaction ||

      event.button !== 0 ||

      !event.isPrimary

    ) {

      return;

    }

    const state = windows.getWindow(view.id);

    if (!state || state.mode !== "normal") {

      return;

    }

    if (type === "drag" && !state.draggable) {

      return;

    }

    if (type === "resize" && !state.resizable) {

      return;

    }

    event.preventDefault();

    perform(() => windows.focus(view.id));

    const target = event.currentTarget;

    interaction = {

      view,

      type,

      direction,

      pointerId: event.pointerId,

      target,

      startX: event.clientX,

      startY: event.clientY,

      bounds: { ...state.bounds },

      latestX: event.clientX,

      latestY: event.clientY,

      frame: null

    };

    view.element.classList.add(

      type === "drag"

        ? "is-dragging"

        : "is-resizing"

    );

    document.body.classList.add(

      "is-window-interacting"

    );

    try {

      target.setPointerCapture(event.pointerId);

    } catch {}

  }

  // ------------------------------------------------
  // Calculate requested bounds
  // ------------------------------------------------

  function calculateBounds(state) {

    const dx = state.latestX - state.startX;

    const dy = state.latestY - state.startY;

    const original = state.bounds;

    const bounds = { ...original };

    if (state.type === "drag") {

      bounds.x += dx;

      bounds.y += dy;

      return bounds;

    }

    const direction = state.direction;

    const minimumWidth = Math.min(

      original.width,

      state.view.state.minWidth ||

        state.view.app.window?.minWidth ||

        320

    );

    const minimumHeight = Math.min(

      original.height,

      state.view.state.minHeight ||

        state.view.app.window?.minHeight ||

        240

    );

    if (direction.includes("e")) {

      bounds.width = Math.max(

        minimumWidth,

        original.width + dx

      );

    }

    if (direction.includes("s")) {

      bounds.height = Math.max(

        minimumHeight,

        original.height + dy

      );

    }

    if (direction.includes("w")) {

      bounds.width = Math.max(

        minimumWidth,

        original.width - dx

      );

      bounds.x =

        original.x +

        original.width -

        bounds.width;

    }

    if (direction.includes("n")) {

      bounds.height = Math.max(

        minimumHeight,

        original.height - dy

      );

      bounds.y =

        original.y +

        original.height -

        bounds.height;

    }

    return bounds;

  }

  // ------------------------------------------------
  // Apply interaction
  // ------------------------------------------------

  function applyInteraction(state) {

    if (interaction !== state) return;

    state.frame = null;

    const current = windows.getWindow(

      state.view.id

    );

    if (

      !current ||

      current.profileId !== profiles.getActiveId() ||

      current.mode !== "normal"

    ) {

      stopInteraction();

      return;

    }

    perform(() =>

      windows.setBounds(

        state.view.id,

        calculateBounds(state)

      )

    );

  }

  function handlePointerMove(event) {

    const state = interaction;

    if (

      !state ||

      event.pointerId !== state.pointerId

    ) {

      return;

    }

    event.preventDefault();

    state.latestX = event.clientX;

    state.latestY = event.clientY;

    if (state.frame === null) {

      state.frame = requestAnimationFrame(

        () => applyInteraction(state)

      );

    }

  }

  // ------------------------------------------------
  // Stop interaction
  // ------------------------------------------------

  function stopInteraction() {

    const state = interaction;

    if (!state) return;

    interaction = null;

    if (state.frame !== null) {

      cancelAnimationFrame(state.frame);

    }

    try {

      if (

        state.target.hasPointerCapture(

          state.pointerId

        )

      ) {

        state.target.releasePointerCapture(

          state.pointerId

        );

      }

    } catch {}

    state.view.element.classList.remove(

      "is-dragging",

      "is-resizing"

    );

    document.body.classList.remove(

      "is-window-interacting"

    );

  }

  function handlePointerEnd(event) {

    const state = interaction;

    if (

      !state ||

      event.pointerId !== state.pointerId

    ) {

      return;

    }

    if (event.type === "pointerup") {

      state.latestX = event.clientX;

      state.latestY = event.clientY;

      if (state.frame !== null) {

        cancelAnimationFrame(state.frame);

        state.frame = null;

      }

      applyInteraction(state);

    }

    stopInteraction();

  }

  // ------------------------------------------------
  // Dispose window view
  // ------------------------------------------------

  function removeView(view) {

    if (view.disposed) return;

    view.disposed = true;

    view.generation++;

    view.navigationController?.abort();

    view.navigationController = null;

    view.abortController?.abort();

    if (interaction?.view === view) {

      stopInteraction();

    }

    views.delete(view.id);

    const instance = view.instance;

    view.instance = null;

    view.element.remove();

    void disposeApplication(instance);

  }

  // ------------------------------------------------
  // Synchronize all windows
  // ------------------------------------------------

  function render() {

    if (destroyed) return;

    const states = windows.getAllWindows();

    const ids = new Set(

      states.map(state => state.id)

    );

    for (const view of views.values()) {

      if (!ids.has(view.id)) {

        removeView(view);

      }

    }

    for (const state of states) {

      let view = views.get(state.id);

      if (!view) {

        try {

          view = createView(state);

          applyApplicationColors(

            view.element,

            view.app.color,

            view.profileId

          );

          void mountApplication(view);

        } catch (error) {

          onError(error);

          continue;

        }

      }

      updateView(view, state);

    }

    const fullscreen = states.some(state =>

      state.profileId === profiles.getActiveId() &&

      state.mode === "fullscreen"

    );

    element.classList.toggle(

      "has-fullscreen-window",

      fullscreen

    );

  }

  // ------------------------------------------------
  // Public window operations
  // ------------------------------------------------

  function openApplication(appId, options = {}) {

    return perform(() => {

      const state = windows.open(

        appId,

        options

      );

      render();

      return state;

    });

  }

  function closeApplication(windowId) {

    return perform(() =>

      windows.close(windowId)

    );

  }

  function showDesktop() {

    return perform(() =>

      windows.showDesktop()

    );

  }

  function getView(windowId) {

    return views.get(windowId)?.element || null;

  }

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

    render

  );

  subscribe(

    EVENTS.PROFILE_CHANGED,

    () => {

      stopInteraction();

      render();

      updateColors();

    }

  );

  subscribe(

    EVENTS.THEME_CHANGED,

    updateColors

  );

  subscribe(

    EVENTS.THEME_PREVIEW_CHANGED,

    updateColors

  );

  subscribe(

    EVENTS.DEVICE_MODE_CHANGED,

    () => {

      stopInteraction();

      render();

    }

  );

  // ------------------------------------------------
  // Global pointer listeners
  // ------------------------------------------------

  document.addEventListener(

    "pointermove",

    handlePointerMove,

    { passive: false }

  );

  document.addEventListener(

    "pointerup",

    handlePointerEnd

  );

  document.addEventListener(

    "pointercancel",

    handlePointerEnd

  );

  document.addEventListener(

    "lostpointercapture",

    handlePointerEnd

  );

  window.addEventListener(

    "blur",

    stopInteraction

  );

  cleanup.add(() => {

    document.removeEventListener(

      "pointermove",

      handlePointerMove

    );

    document.removeEventListener(

      "pointerup",

      handlePointerEnd

    );

    document.removeEventListener(

      "pointercancel",

      handlePointerEnd

    );

    document.removeEventListener(

      "lostpointercapture",

      handlePointerEnd

    );

    window.removeEventListener(

      "blur",

      stopInteraction

    );

  });

  // ------------------------------------------------
  // Initialization
  // ------------------------------------------------

  render();

  // ------------------------------------------------
  // Destroy controller
  // ------------------------------------------------

  function destroy() {

    if (destroyed) return;

    destroyed = true;

    stopInteraction();

    cleanup.clear();

    for (const view of [...views.values()]) {

      removeView(view);

    }

    element.remove();

  }

  // ------------------------------------------------
  // Public controller
  // ------------------------------------------------

  return Object.freeze({

    element,

    render,

    updateColors,

    openApplication,

    closeApplication,

    showDesktop,

    getView,

    destroy

  });

}

export default createWindowInterface;
