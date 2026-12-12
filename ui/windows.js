
// ==================================================
// DUAL. — Window Interface Controller
// ==================================================

import profiles from "../core/profiles.js";
import registry from "../core/registry.js";
import windows from "../core/windows.js";
import {
  getSystemBarDate
} from "./system-bar.js";

import {
  TIME_EVENTS
} from "../core/time.js";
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

const WINDOW_UI_CONFIG = Object.freeze({
  compactNavigationWidth: 600,
  mobileViewportWidth: 600,
  fallbackMinWidth: 320,
  fallbackMinHeight: 240
});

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

// ==================================================
// Window interface
// ==================================================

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
  let responsiveFrame = null;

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

    if (destroyed) return null;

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

          createIcon("alert", {
            size: 24
          })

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

          onClick: () => {
            void mountApplication(view);
          }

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

  // =================================================
  // Application visibility
  // =================================================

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

  // =================================================
  // Responsive navigation
  // =================================================

  function isViewVisible(view) {

    return Boolean(

      !destroyed &&

      !view.disposed &&

      !view.element.hidden &&

      view.profileId === profiles.getActiveId() &&

      view.state?.mode !== "minimized"

    );

  }

  function isCompactNavigation(view) {

    const width =
      view.state?.bounds?.width ||
      view.element.clientWidth ||
      window.innerWidth;

    return (

      window.innerWidth <=
        WINDOW_UI_CONFIG.mobileViewportWidth ||

      width <=
        WINDOW_UI_CONFIG.compactNavigationWidth

    );

  }

  // ------------------------------------------------
  // Application window presentation
  // ------------------------------------------------

  function supportsToggleableNavigation(view) {

    return view.app.id === "gallery";

  }

  function formatWindowTitle(app, title) {

    const value =

      typeof title === "string" && title.trim()

        ? title.trim()

        : app.name;

    if (app.id !== "gallery") {

      return value;

    }

    return `${value.replace(/\.+$/, "")}.`;

  }

  // ==================================================
  // Editorial window presentation
  // ==================================================

  function updateEditorialDate(view) {

    if (

      view.disposed ||

      !view.editorialDate ||

      view.state?.mode !== "maximized" ||

      view.state?.deviceMode === "mobile"

    ) {

      return;

    }

    const value = getSystemBarDate(

      view.profileId

    );

    const label =

      `${value.day} ${value.monthName} · ` +

      value.weekday;

    if (

      view.editorialDate.textContent !== label

    ) {

      view.editorialDate.textContent = label;

    }

    view.editorialDate.dateTime = value.date;

    view.editorialDate.title = value.label;

  }

  function updateEditorialHeader(view) {

    if (

      destroyed ||

      view.disposed ||

      !view.editorialHeading ||

      !view.editorialDate

    ) {

      return;

    }

    const enabled =

      view.state?.mode === "maximized" &&

      view.state?.deviceMode !== "mobile";

    // Only change the DOM structure when switching
    // between normal and Editorial presentation.

    if (view.editorialActive !== enabled) {

      const focused = document.activeElement;

      const navigationHadFocus =

        focused === view.navigationButton;

      if (enabled) {

        // The left identity contains only the
        // application icon and navigation control.

        if (

          view.navigationButton.parentElement !==

          view.identity

        ) {

          view.identity.append(

            view.navigationButton

          );

        }

        // Move the original title. The application
        // continues updating the same DOM element.

        view.editorialHeading.prepend(

          view.title

        );

        view.editorialHeading.hidden = false;

        view.editorialDate.hidden = false;

      } else {

        // Restore the exact original header
        // composition for each application type.

        if (view.centeredHeader) {

          view.identity.append(

            view.navigationButton

          );

          view.header.insertBefore(

            view.title,

            view.editorialHeading

          );

        } else {

          view.header.insertBefore(

            view.navigationButton,

            view.identity

          );

          view.identity.append(

            view.title

          );

        }

        view.editorialHeading.hidden = true;

        view.editorialDate.hidden = true;

      }

      view.editorialActive = enabled;

      if (

        navigationHadFocus &&

        !view.navigationButton.hidden &&

        isViewVisible(view)

      ) {

        focusWithoutScrolling(

          view.navigationButton

        );

      }

    }

    if (enabled) {

      updateEditorialDate(view);

    }

  }

  function getNavigationNodes(view) {

    const layout = view.content.querySelector(
      ".app-layout"
    );

    const sidebar = layout?.querySelector(
      ".app-sidebar"
    ) || null;

    const content = layout?.querySelector(
      ".app-content"
    ) || null;

    return {
      layout,
      sidebar,
      content
    };

  }

  function getFocusableElements(root) {

    if (!root) return [];

    return Array.from(

      root.querySelectorAll(

        "button:not([disabled]), " +

        "a[href], " +

        "input:not([disabled]), " +

        "select:not([disabled]), " +

        "textarea:not([disabled]), " +

        "[tabindex]:not([tabindex='-1'])"

      )

    ).filter(node =>

      !node.closest("[hidden]") &&

      !node.closest("[inert]") &&

      node.getClientRects().length > 0

    );

  }

  function focusWithoutScrolling(node) {

    if (

      !node ||

      !node.isConnected ||

      node.disabled ||

      !node.getClientRects().length

    ) {
      return false;
    }

    try {

      node.focus({
        preventScroll: true
      });

      return document.activeElement === node;

    } catch {

      return false;

    }

  }

  // ------------------------------------------------
  // Preserve application-owned inert state
  // ------------------------------------------------

  function releaseNavigationRestrictions(view) {

    for (const [node, previous] of
      view.navigationRestrictions
    ) {

      if (previous.hadAttribute) {

        node.setAttribute(
          "inert",
          previous.value || ""
        );

      } else {

        node.removeAttribute("inert");

      }

    }

    view.navigationRestrictions.clear();

  }

  function restrictNavigationNode(view, node) {

    if (
      !node ||
      view.navigationRestrictions.has(node)
    ) {
      return;
    }

    view.navigationRestrictions.set(

      node,

      {
        hadAttribute: node.hasAttribute("inert"),
        value: node.getAttribute("inert")
      }

    );

    node.setAttribute("inert", "");

  }

  function synchronizeNavigationRestrictions(view) {

    releaseNavigationRestrictions(view);

    if (!isViewVisible(view)) return;

    const toggleable =
      supportsToggleableNavigation(view);

    if (

      !view.compactNavigation &&

      !toggleable

    ) {

      return;

    }

    const { sidebar, content } =
      getNavigationNodes(view);

    if (!sidebar) return;

    const open =
      view.element.classList.contains(
        "is-navigation-open"
      );

    if (!open) {

      restrictNavigationNode(view, sidebar);

      return;

    }

    // Desktop sidebars must not block content.

    if (!view.compactNavigation) {

      return;

    }

    // Compact navigation behaves as an overlay.

    if (

      content &&

      !content.contains(sidebar) &&

      !sidebar.contains(content)

    ) {

      restrictNavigationNode(view, content);

    }

  }

  // ------------------------------------------------
  // Navigation backdrop placement
  // ------------------------------------------------

  function restoreNavigationBackdrop(view) {

    if (

      view.navigationBackdrop.parentElement !==
      view.body

    ) {

      view.body.append(
        view.navigationBackdrop
      );

    }

  }

  function placeNavigationBackdrop(view, layout) {

    if (!layout) {

      restoreNavigationBackdrop(view);

      return;

    }

    if (

      view.navigationBackdrop.parentElement !==
      layout

    ) {

      layout.append(
        view.navigationBackdrop
      );

    }

  }

  // ------------------------------------------------
  // Navigation focus
  // ------------------------------------------------

  function focusNavigationSidebar(view) {

    const { sidebar } =
      getNavigationNodes(view);

    if (!sidebar) return;

    const activeItem = sidebar.querySelector(

      ".app-nav-item[aria-current='page'], " +

      ".app-nav-item.is-active"

    );

    if (focusWithoutScrolling(activeItem)) {

      return;

    }

    const first =
      getFocusableElements(sidebar)[0];

    if (focusWithoutScrolling(first)) {

      return;

    }

    focusWithoutScrolling(
      view.navigationButton
    );

  }

  function restoreNavigationFocus(view) {

    const previous = view.navigationPreviousFocus;

    view.navigationPreviousFocus = null;

    if (!isViewVisible(view)) return;

    const { sidebar } =
      getNavigationNodes(view);

    if (

      previous &&

      view.element.contains(previous) &&

      !sidebar?.contains(previous) &&

      previous !== view.navigationBackdrop &&

      focusWithoutScrolling(previous)

    ) {

      return;

    }

    focusWithoutScrolling(
      view.navigationButton
    );

  }

  // ------------------------------------------------
  // Open or close navigation
  // ------------------------------------------------

  function setNavigationOpen(

    view,

    open,

    {

      restoreFocus = true,

      moveFocus = true

    } = {}

  ) {

    if (view.disposed || destroyed) return;

    const { layout, sidebar } =
      getNavigationNodes(view);

    const available = Boolean(
      layout && sidebar
    );

    const wasOpen =
      view.element.classList.contains(
        "is-navigation-open"
      );

    const toggleable =
      supportsToggleableNavigation(view);

    const next = Boolean(

      open &&

      available &&

      (

        view.compactNavigation ||

        toggleable

      ) &&

      isViewVisible(view)

    );

    const overlay =

      next &&

      view.compactNavigation;

    if (next && !wasOpen) {

      view.navigationPreviousFocus =

        view.element.contains(
          document.activeElement
        )

          ? document.activeElement

          : view.navigationButton;

    }

    if (overlay) {

      placeNavigationBackdrop(view, layout);

    } else {

      restoreNavigationBackdrop(view);

    }

    view.element.classList.toggle(

      "is-navigation-open",

      next

    );

    view.navigationButton.setAttribute(

      "aria-expanded",

      String(next)

    );

    view.navigationButton.setAttribute(

      "aria-label",

      next
        ? "Скрыть боковую панель"
        : "Показать боковую панель"

    );

    view.navigationButton.title =

      next
        ? "Скрыть боковую панель"
        : "Показать боковую панель";

    view.navigationBackdrop.hidden =
      !overlay;

    synchronizeNavigationRestrictions(view);

    if (next && !wasOpen && moveFocus) {

      focusNavigationSidebar(view);

    }

    if (!next && wasOpen) {

      if (restoreFocus) {

        restoreNavigationFocus(view);

      } else {

        view.navigationPreviousFocus = null;

      }

    }

  }

  // ------------------------------------------------
  // Navigation availability
  // ------------------------------------------------

  function updateNavigationAvailability(view) {

    if (view.disposed || destroyed) return;

    const { layout, sidebar } =
      getNavigationNodes(view);

    const available = Boolean(
      layout && sidebar
    );

    const previousCompact =
      view.compactNavigation;

    const compact =

      available &&

      isCompactNavigation(view);

    const toggleable =

      available &&

      supportsToggleableNavigation(view);

    const navigationAvailable =

      available &&

      (compact || toggleable);

    const wasOpen =
      view.element.classList.contains(
        "is-navigation-open"
      );

    view.compactNavigation = compact;

    view.element.classList.toggle(

      "is-compact-navigation",

      compact

    );

    view.element.classList.toggle(

      "has-toggleable-navigation",

      toggleable

    );

    view.navigationButton.hidden =
      !navigationAvailable;

    if (sidebar) {

      if (!sidebar.id) {

        sidebar.id =
          `navigation-${view.id}`;

      }

      view.navigationButton.setAttribute(

        "aria-controls",

        sidebar.id

      );

    } else {

      view.navigationButton.removeAttribute(
        "aria-controls"
      );

    }

    const shouldRemainOpen =

      navigationAvailable &&

      isViewVisible(view) &&

      wasOpen;

    setNavigationOpen(

      view,

      shouldRemainOpen,

      {

        restoreFocus: false,

        moveFocus: false

      }

    );

    // If desktop navigation becomes an overlay,
    // move focus away from the restricted content.

    if (

      !previousCompact &&

      compact &&

      shouldRemainOpen

    ) {

      focusNavigationSidebar(view);

    }

    // Preserve the original navigation behavior
    // for applications with permanent sidebars.

    if (

      previousCompact &&

      !compact &&

      !toggleable &&

      document.activeElement ===
        view.navigationButton &&

      isViewVisible(view)

    ) {

      const activeItem =
        sidebar?.querySelector(

          ".app-nav-item[aria-current='page'], " +

          ".app-nav-item.is-active"

        );

      if (!focusWithoutScrolling(activeItem)) {

        focusWithoutScrolling(

          getFocusableElements(sidebar)[0]

        );

      }

    }

  }

  // ------------------------------------------------
  // Refresh navigation for resized windows
  // ------------------------------------------------

  function refreshResponsiveNavigation() {

    if (destroyed) return;

    for (const view of views.values()) {

      updateNavigationAvailability(view);

    }

  }

  function scheduleResponsiveRefresh() {

    if (destroyed) return;

    if (responsiveFrame !== null) return;

    responsiveFrame = requestAnimationFrame(() => {

      responsiveFrame = null;

      refreshResponsiveNavigation();

    });

  }

  // ------------------------------------------------
  // Reset navigation before replacing app content
  // ------------------------------------------------

  function resetNavigation(view) {

    setNavigationOpen(

      view,

      false,

      {
        restoreFocus: false,
        moveFocus: false
      }

    );

    releaseNavigationRestrictions(view);

    restoreNavigationBackdrop(view);

    view.compactNavigation = false;

    view.navigationPreviousFocus = null;

    view.navigationButton.hidden = true;

    view.navigationButton.removeAttribute(
      "aria-controls"
    );

    view.element.classList.remove(

      "is-compact-navigation",

      "is-navigation-open",

      "has-toggleable-navigation"

    );

    view.navigationBackdrop.hidden = true;

  }

  // =================================================
  // Application lifecycle
  //
  // Supported application contract:
  //
  // export function mount(context) {
  //   return {
  //     element: HTMLElement,
  //     destroy() {},
  //     onVisibilityChange(visible) {},
  //     async onNavigationChange(request) {}
  //   };
  // }
  //
  // A default exported mount function is supported.
  // =================================================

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

    resetNavigation(view);

    view.content.classList.remove(
      "is-app-shell"
    );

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

      const initialState =
        windows.getWindow(view.id);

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

            profiles.getActiveId() !==
              view.profileId

          ) {

            return null;

          }

          return perform(() =>

            windows.navigate(
              view.id,
              request
            )

          );

        },

        // Window controls

        close: () => {

          if (!isCurrent()) return;

          perform(() =>
            windows.close(view.id)
          );

        },

        setTitle: title => {

          if (!isCurrent()) return;

          perform(() =>

            windows.setTitle(
              view.id,
              title
            )

          );

        },

        // Open another application

        openApplication: async (
          appId,
          options = {}
        ) => {

          if (

            !isCurrent() ||

            profiles.getActiveId() !==
              view.profileId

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

      if (
        !(applicationElement instanceof HTMLElement)
      ) {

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

      notifyVisibility(

        view,

        isViewVisible(view)

      );

      // The initial request was supplied
      // through mount(context).

      view.deliveredRequestRevision =

        initialState.requestRevision;

      view.deliveredNavigation =

        structuredClone(initialState.navigation);

      // Deliver navigation changes made
      // while the application was loading.

      scheduleNavigation(view);

    } catch (error) {

      if (view.instance === instance) {

        view.instance = null;

      }

      await disposeApplication(instance);

      if (!isCurrent()) return;

      resetNavigation(view);

      view.content.classList.remove(
        "is-app-shell"
      );

      renderError(view, error);

      onError(error);

    }

  }

  // =================================================
  // Resize handles
  // =================================================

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

  // =================================================
  // Create window view
  // =================================================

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

      // Navigation request lifecycle

      navigationController: null,

      navigationScheduled: false,

      navigationRunning: false,

      deliveredRequestRevision: 0,

      deliveredNavigation: null,

      // Responsive navigation state

      compactNavigation: false,

      navigationPreviousFocus: null,

      navigationRestrictions: new Map()

    };

    // ----------------------------------------------
    // Identity
    // ----------------------------------------------

    const title = createElement("h2", {

      className: "window-title",

      id: `title-${state.id}`,

      text: formatWindowTitle(
        app,
        state.title
      )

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

      supportsToggleableNavigation(view)
        ? null
        : title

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

      supportsToggleableNavigation(view)
        ? "sidebar"
        : "menu",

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

    const centeredHeader =
      supportsToggleableNavigation(view);

    if (centeredHeader) {

      identity.append(navigationButton);

    }

    const header = createElement(

      "header",

      {

        className: centeredHeader

          ? "window-header window-header-centered"

          : "window-header"

      },

      centeredHeader
        ? identity
        : navigationButton,

      centeredHeader
        ? title
        : identity,

      controls

    );

        // ----------------------------------------------
    // Editorial heading
    // ----------------------------------------------

    const editorialDate = createElement(

      "time",

      {

        className:
          "window-editorial-date",

        hidden: true

      }

    );

    const editorialHeading = createElement(

      "div",

      {

        className:
          "window-editorial-heading",

        hidden: true

      },

      editorialDate

    );

    header.insertBefore(

      editorialHeading,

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

          tabindex: "-1",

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
      
      identity,

      controls,

      centeredHeader,

      editorialHeading,

      editorialDate,

      editorialActive: false,
      
      title,

      body,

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

          isViewVisible(view) &&

          windows.getActiveWindowId() !== view.id

        ) {

          perform(() =>
            windows.focus(view.id)
          );

        }

      }

    );

    windowElement.addEventListener(

      "focusin",

      () => {

        if (

          isViewVisible(view) &&

          windows.getActiveWindowId() !== view.id

        ) {

          perform(() =>
            windows.focus(view.id)
          );

        }

      }

    );

    // ----------------------------------------------
    // Window dragging
    // ----------------------------------------------

    header.addEventListener(

      "pointerdown",

      event => {

        if (
          event.target.closest("button")
        ) {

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

        if (
          event.target.closest("button")
        ) {

          return;

        }

        if (

          !view.state.maximizable ||

          view.state.mode === "fullscreen" ||

          !isViewVisible(view)

        ) {

          return;

        }

        perform(() =>

          windows.toggleMaximize(view.id)

        );

      }

    );

    // ----------------------------------------------
    // Close compact navigation after selecting
    // an application navigation item.
    // ----------------------------------------------

    content.addEventListener(

      "click",

      event => {

        if (

          !view.compactNavigation ||

          !view.element.classList.contains(
            "is-navigation-open"
          )

        ) {

          return;

        }

        const item =
          event.target.closest(".app-nav-item");

        const { sidebar } =
          getNavigationNodes(view);

        if (

          !item ||

          !sidebar?.contains(item) ||

          item.disabled ||

          item.getAttribute("aria-disabled") ===
            "true" ||

          event.defaultPrevented

        ) {

          return;

        }

        setNavigationOpen(view, false);

      }

    );

    // ----------------------------------------------
    // Keyboard navigation
    // ----------------------------------------------

    windowElement.addEventListener(

      "keydown",

      event => {

        const navigationOpen =
          windowElement.classList.contains(

            "is-navigation-open"

          );

        if (!navigationOpen) return;

        if (event.key === "Escape") {

          event.preventDefault();

          event.stopPropagation();

          setNavigationOpen(view, false);

        }

      }

    );

    views.set(state.id, view);

    element.append(windowElement);

    updateView(view, state);

    return view;

  }

  // =================================================
  // Apply core window state
  // =================================================

  function updateView(view, state) {

    if (view.disposed || destroyed) return;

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

    const activeProfile =
      profiles.getActiveId();

    const activeWindow =
      windows.getActiveWindowId();

    const visible =

      state.profileId === activeProfile &&

      state.mode !== "minimized";

    const active =
      state.id === activeWindow;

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

    // Core-controlled geometry remains
    // the single source of window bounds.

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

    const nextTitle = formatWindowTitle(
      view.app,
      state.title
    );

    if (view.title.textContent !== nextTitle) {

      view.title.textContent = nextTitle;

    }
    
    // Synchronize the header without remounting
    // the application or duplicating its title.

    updateEditorialHeader(view);
    
    view.minimize.disabled =
      !state.minimizable;

    view.maximize.disabled =
      !state.maximizable;

    const maximized =
      state.mode === "maximized";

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

          maximized
            ? "restore"
            : "maximize"

        )

      );

      view.maximize.title = maximizeLabel;

      view.maximize.setAttribute(

        "aria-label",

        maximizeLabel

      );

    }

    // Preserve desktop navigation when resizing
    // or maximizing a toggleable application.

    if (

      !visible ||

      (

        previous?.mode !== state.mode &&

        (

          view.compactNavigation ||

          !supportsToggleableNavigation(view)

        )

      )

    ) {

      setNavigationOpen(

        view,

        false,

        {
          restoreFocus: false,
          moveFocus: false
        }

      );

    }

    updateNavigationAvailability(view);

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

  // =================================================
  // Application navigation lifecycle
  // =================================================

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

      if (generation !== view.generation) {

        return;

      }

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

    const handler =
      instance.onNavigationChange;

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

      ? structuredClone(

          view.deliveredNavigation

        )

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

          profiles.getActiveId() !==
            state.profileId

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

        view.deliveredRequestRevision =
          revision;

        view.deliveredNavigation =

          structuredClone(state.navigation);

        updateNavigationAvailability(view);

      }

    } catch (error) {

      if (request.isCurrent()) {

        // Acknowledge a failed request to
        // prevent an endless retry loop.

        view.deliveredRequestRevision =
          revision;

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

        const latest =
          windows.getWindow(view.id);

        if (

          latest &&

          latest.profileId ===
            profiles.getActiveId() &&

          latest.requestRevision >

            view.deliveredRequestRevision

        ) {

          scheduleNavigation(view);

        }

      }

    }

  }

  // =================================================
  // Theme updates
  // =================================================

  function updateColors() {

    if (destroyed) return;

    for (const view of views.values()) {

      applyApplicationColors(

        view.element,

        view.app.color,

        view.profileId,

        view.app.id,

        { windowScope: true }

      );

    }

  }

  // =================================================
  // Pointer interaction
  // =================================================

  function startInteraction(

    view,

    event,

    type,

    direction = null

  ) {

    if (

      destroyed ||

      view.disposed ||

      interaction ||

      event.button !== 0 ||

      !event.isPrimary ||

      !isViewVisible(view)

    ) {

      return;

    }

    const state =
      windows.getWindow(view.id);

    if (!state || state.mode !== "normal") {

      return;

    }

    if (type === "drag" && !state.draggable) {

      return;

    }

    if (type === "resize" && !state.resizable) {

      return;

    }

    if (

      type === "resize" &&

      !RESIZE_DIRECTIONS.includes(direction)

    ) {

      return;

    }

    if (event.cancelable) {

      event.preventDefault();

    }

    if (

      view.compactNavigation ||

      !supportsToggleableNavigation(view)

    ) {

      setNavigationOpen(

        view,

        false,

        {
          restoreFocus: false,
          moveFocus: false
        }

      );

    }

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

      bounds: {
        ...state.bounds
      },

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

      target.setPointerCapture(
        event.pointerId
      );

    } catch {}

  }

  // ------------------------------------------------
  // Calculate requested bounds
  // ------------------------------------------------

  function calculateBounds(state) {

    const dx = state.latestX - state.startX;

    const dy = state.latestY - state.startY;

    const original = state.bounds;

    const bounds = {
      ...original
    };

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

        WINDOW_UI_CONFIG.fallbackMinWidth

    );

    const minimumHeight = Math.min(

      original.height,

      state.view.state.minHeight ||

        state.view.app.window?.minHeight ||

        WINDOW_UI_CONFIG.fallbackMinHeight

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

      state.view.disposed ||

      current.profileId !== profiles.getActiveId() ||

      current.mode !== "normal"

    ) {

      stopInteraction();

      return;

    }

    if (

      state.type === "drag" &&
      !current.draggable

    ) {

      stopInteraction();

      return;

    }

    if (

      state.type === "resize" &&
      !current.resizable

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

    if (event.cancelable) {

      event.preventDefault();

    }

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

      state.frame = null;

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

  // =================================================
  // Dispose window view
  // =================================================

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

    releaseNavigationRestrictions(view);

    restoreNavigationBackdrop(view);

    view.navigationPreviousFocus = null;

    view.navigationRestrictions.clear();

    views.delete(view.id);

    const instance = view.instance;

    view.instance = null;

    view.element.remove();

    void disposeApplication(instance);

  }

  // =================================================
  // Synchronize all windows
  // =================================================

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

            view.profileId,

            view.app.id,

            { windowScope: true }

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

      state.profileId ===
        profiles.getActiveId() &&

      state.mode === "fullscreen"

    );

    element.classList.toggle(

      "has-fullscreen-window",

      fullscreen

    );

  }

  // =================================================
  // Public window operations
  // ==================================================

  function openApplication(

    appId,

    options = {}

  ) {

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

  // =================================================
  // System subscriptions
  // ==================================================

  function subscribe(eventName, handler) {

    if (typeof eventName !== "string") {

      return;

    }

    const unsubscribe = on(

      eventName,

      handler

    );

    if (typeof unsubscribe === "function") {

      cleanup.add(unsubscribe);

    }

  }
  // Editorial dates follow the existing Time Service.

  function refreshEditorialDates() {

    if (destroyed) return;

    for (const view of views.values()) {

      if (

        !view.disposed &&

        view.state?.mode === "maximized" &&

        view.state?.deviceMode !== "mobile"

      ) {

        updateEditorialDate(view);

      }

    }

  }

  subscribe(

    TIME_EVENTS.CLOCK_REFRESHED,

    refreshEditorialDates

  );

  subscribe(

    TIME_EVENTS.SETTINGS_CHANGED,

    refreshEditorialDates

  );

  subscribe(

    TIME_EVENTS.DATE_CHANGED,

    refreshEditorialDates

  );

  subscribe(

    TIME_EVENTS.TIMEZONE_CHANGED,

    refreshEditorialDates

  );
  
  subscribe(

    EVENTS.WINDOWS_CHANGED,

    render

  );

  subscribe(

    EVENTS.PROFILE_CHANGED,

    () => {

      stopInteraction();

      for (const view of views.values()) {

        setNavigationOpen(

          view,

          false,

          {
            restoreFocus: false,
            moveFocus: false
          }

        );

      }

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

    EVENTS.TYPOGRAPHY_CHANGED,

    scheduleResponsiveRefresh

  );

  subscribe(

    EVENTS.DEVICE_MODE_CHANGED,

    () => {

      stopInteraction();

      render();

      scheduleResponsiveRefresh();

    }

  );

  // =================================================
  // Global pointer listeners
  // ==================================================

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

  // ------------------------------------------------
  // Global interaction cancellation
  // ------------------------------------------------

  function handleVisibilityChange() {

    if (document.hidden) {

      stopInteraction();

    }

  }

  function handleGlobalKeydown(event) {

    if (event.defaultPrevented) return;

    if (

      event.key === "Escape" &&

      interaction

    ) {

      event.preventDefault();

      stopInteraction();

    }

  }

  document.addEventListener(

    "visibilitychange",

    handleVisibilityChange

  );

  document.addEventListener(

    "keydown",

    handleGlobalKeydown

  );

  // ------------------------------------------------
  // Responsive viewport listeners
  // ------------------------------------------------

  function handleViewportResize() {

    if (interaction) {

      stopInteraction();

    }

    scheduleResponsiveRefresh();

  }

  window.addEventListener(

    "resize",

    handleViewportResize

  );

  window.addEventListener(

    "orientationchange",

    handleViewportResize

  );

  // ------------------------------------------------
  // Cleanup
  // ------------------------------------------------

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

    document.removeEventListener(

      "visibilitychange",

      handleVisibilityChange

    );

    document.removeEventListener(

      "keydown",

      handleGlobalKeydown

    );

    window.removeEventListener(

      "blur",

      stopInteraction

    );

    window.removeEventListener(

      "resize",

      handleViewportResize

    );

    window.removeEventListener(

      "orientationchange",

      handleViewportResize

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

    if (responsiveFrame !== null) {

      cancelAnimationFrame(responsiveFrame);

      responsiveFrame = null;

    }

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
