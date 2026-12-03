
// ==================================================
// DUAL. — Desktop Interface Controller
// Unified Applications Panel
// ==================================================

import profiles from "../core/profiles.js";
import desktop from "../core/desktop.js";
import registry from "../core/registry.js";

import {
  EVENTS,
  on
} from "../core/events.js";

import {
  createElement,
  createButton,
  createIconButton,
  createApplicationIcon,
  replaceChildren,
  createCleanupGroup
} from "./dom.js";

// --------------------------------------------------
// Configuration
// --------------------------------------------------

const DESKTOP_UI_CONFIG = Object.freeze({

  touchDragThreshold: 8,

  scrollEdge: 64,

  scrollSpeed: 16,

  maxAppsPerGroup: 60

});

// --------------------------------------------------
// Application classification
// --------------------------------------------------

function getApplicationKind(app) {

  return app.desktop?.kind === "tool"

    ? "tool"

    : "application";

}

function isToolApplication(app) {

  return getApplicationKind(app) === "tool";

}

function getGroupDisplayName(group) {

  if (
    group.id === "default-business" &&
    group.name === "Магазины"
  ) {

    return "Приложения";

  }

  if (
    group.id === "default-utilities" &&
    group.name === "Инструменты"
  ) {

    return "Основные";

  }

  return group.name;

}

// --------------------------------------------------
// Editorial hero
// --------------------------------------------------

export function createDesktopHero() {

  return createElement(

    "section",

    {
      className: "desktop-hero"
    },

    createElement(

      "h1",

      {
        className: "desktop-hero-title"
      },

      createElement("span", {

        className: "desktop-hero-line",
        text: "Всё под"

      }),

      createElement(

        "span",

        {
          className: "desktop-hero-line"
        },

        "контролем",

        createElement("span", {

          className: "desktop-hero-dot",
          text: "."

        })

      )

    ),

    createElement("span", {

      className: "desktop-hero-caption",
      text: "почти."

    })

  );

}

// ==================================================
// Desktop controller
// ==================================================

export function createDesktop({

  onOpenApplication = () => {},

  onOpenLibrary = () => {},

  onError = error => console.error(error)

} = {}) {

  const cleanup = createCleanupGroup();

  let dragging = null;

  let touchInteraction = null;

  let touchScrollFrame = null;

  let saving = false;

  let destroyed = false;

  let groupEditor = null;

  let toolsPickerOpen = false;

  let resetConfirmationOpen = false;

  // ------------------------------------------------
  // Root elements
  // ------------------------------------------------

  const hero = createDesktopHero();

  const editButton = createIconButton(

    "edit",

    "Редактировать рабочий стол",

    beginEdit,

    {

      className:
        "widget-icon-button desktop-edit-button"

    }

  );

  const toolbar = createElement("div", {

    className: "desktop-groups-toolbar",

    hidden: true

  });

  const groupList = createElement("div", {

    className: "desktop-group-list"

  });

  const toolsList = createElement("div", {

    className: "desktop-tools-grid"

  });

  const toolsControls = createElement("div", {

    className: "desktop-tools-controls",

    hidden: true

  });

  const toolsPicker = createElement("div", {

    className: "desktop-tools-picker",

    hidden: true

  });

  const toolsSection = createElement(

    "section",

    {

      className: "desktop-tools-section",

      hidden: true,

      attributes: {

        "aria-label": "Инструменты"

      }

    },

    createElement("h3", {

      className: "desktop-tools-title",

      text: "Инструменты"

    }),

    toolsList,

    toolsControls,

    toolsPicker

  );

  const resetConfirmation = createElement("div", {

    className: "desktop-reset-confirmation",

    hidden: true

  });

  const groups = createElement(

    "section",

    {

      className:
        "desktop-groups desktop-applications-panel",

      attributes: {

        "aria-label": "Приложения и инструменты"

      }

    },

    createElement(

      "header",

      {

        className: "desktop-applications-header"

      },

      createElement("h2", {

        className: "desktop-applications-title",

        text: "Приложения"

      }),

      editButton

    ),

    toolbar,

    resetConfirmation,

    groupList,

    toolsSection

  );

  const ticket = createElement("section", {

    className: "desktop-ticket",

    id: "dual-ticket-widget"

  });

  const polaroid = createElement("section", {

    className: "desktop-polaroid",

    id: "dual-polaroid-widget"

  });

  const calendar = createElement("section", {

    className: "desktop-calendar",

    id: "dual-calendar-widget"

  });

  const notes = createElement("section", {

    className: "desktop-notes",

    id: "dual-notes-widget"

  });

  const leftColumn = createElement(

    "div",

    {

      className:
        "desktop-column desktop-column-left"

    },

    hero,

    groups

  );

  const centerColumn = createElement(

    "div",

    {

      className:
        "desktop-column desktop-column-center"

    },

    ticket,

    polaroid

  );

  const rightColumn = createElement(

    "div",

    {

      className:
        "desktop-column desktop-column-right"

    },

    calendar,

    notes

  );

  const primaryColumns = createElement(

    "div",

    {

      className: "desktop-primary-columns"

    },

    leftColumn,

    centerColumn

  );

  const content = createElement(

    "main",

    {

      className: "desktop-content",

      id: "dual-desktop-content"

    },

    primaryColumns,

    rightColumn

  );

  const element = createElement(

    "div",

    {

      className: "dual-desktop",

      id: "dual-desktop"

    },

    content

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

  function canEdit(profileId = activeProfile()) {

    return (

      !destroyed &&

      !saving &&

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

  function getResolvedGroups(

    profileId = activeProfile()

  ) {

    return desktop.getResolvedGroups(profileId);

  }

  function findGroup(

    groupId,

    profileId = activeProfile()

  ) {

    return getResolvedGroups(profileId).find(

      group => group.id === groupId

    ) || null;

  }

  function findApplication(

    appId,

    profileId = activeProfile()

  ) {

    for (const group of getResolvedGroups(profileId)) {

      const app = group.apps.find(

        item => item.id === appId

      );

      if (app) {

        return {

          app,

          group,

          kind: getApplicationKind(app)

        };

      }

    }

    return null;

  }

  function getOrderedTools(

    profileId = activeProfile()

  ) {

    return getResolvedGroups(profileId).flatMap(

      group => group.apps

        .filter(isToolApplication)

        .map(app => ({

          app,

          group

        }))

    );

  }

  function focusApplication(appId) {

    const tile = Array.from(

      groups.querySelectorAll(

        "[data-app-id]"

      )

    ).find(

      node => node.dataset.appId === appId

    );

    tile?.querySelector(

      ".desktop-app"

    )?.focus({

      preventScroll: true

    });

  }

  function resetTransientState() {

    groupEditor = null;

    toolsPickerOpen = false;

    resetConfirmationOpen = false;

    clearDragging();

  }

  // ------------------------------------------------
  // Edit lifecycle
  // ------------------------------------------------

  function beginEdit() {

    if (destroyed || saving) return;

    perform(() => {

      desktop.beginEdit(activeProfile());

      render();

    });

  }

  async function saveEdit() {

    if (!canEdit()) return;

    const profileId = activeProfile();

    saving = true;

    clearDragging();

    render();

    try {

      await desktop.saveEdit(profileId);

      if (activeProfile() === profileId) {

        resetTransientState();

      }

    } catch (error) {

      onError(error);

    } finally {

      saving = false;

      if (!destroyed) {

        render();

      }

    }

  }

  function cancelEdit() {

    if (!canEdit()) return;

    perform(() => {

      resetTransientState();

      desktop.cancelEdit(activeProfile());

      render();

      editButton.focus({

        preventScroll: true

      });

    });

  }

  // ------------------------------------------------
  // Toolbar
  // ------------------------------------------------

  function renderToolbar() {

    const editing = isEditing();

    element.classList.toggle(

      "is-editing",

      editing

    );

    if (!editing) {

      replaceChildren(toolbar);

      toolbar.hidden = true;

      editButton.hidden = false;

      resetConfirmation.hidden = true;

      return;

    }

    const addGroup = createButton({

      text: "Группа",

      icon: "plus",

      className: "btn btn-secondary btn-sm",

      disabled: saving,

      onClick: () => {

        if (!canEdit()) return;

        toolsPickerOpen = false;

        groupEditor = {

          mode: "create",

          profileId: activeProfile(),

          name: ""

        };

        renderGroups();

        focusGroupEditor();

      }

    });

    const reset = createButton({

      text: "Сбросить",

      className: "btn btn-ghost btn-sm",

      disabled: saving,

      onClick: () => {

        if (!canEdit()) return;

        resetConfirmationOpen =
          !resetConfirmationOpen;

        renderResetConfirmation();

      }

    });

    const cancel = createButton({

      text: "Отмена",

      className: "btn btn-ghost btn-sm",

      disabled: saving,

      onClick: cancelEdit

    });

    const save = createButton({

      text: saving

        ? "Сохранение…"

        : "Готово",

      icon: "check",

      className: "btn btn-primary btn-sm",

      disabled: saving,

      onClick: saveEdit

    });

    replaceChildren(

      toolbar,

      addGroup,

      createElement(

        "div",

        {

          className: "desktop-edit-actions"

        },

        reset,

        cancel,

        save

      )

    );

    toolbar.hidden = false;

    editButton.hidden = true;

    renderResetConfirmation();

  }

  // ------------------------------------------------
  // Reset confirmation
  // ------------------------------------------------

  function renderResetConfirmation() {

    if (

      !isEditing() ||

      !resetConfirmationOpen

    ) {

      resetConfirmation.hidden = true;

      replaceChildren(resetConfirmation);

      return;

    }

    replaceChildren(

      resetConfirmation,

      createElement("p", {

        text:

          "Восстановить стандартную компоновку " +

          "рабочего стола и Dock? " +

          "Изменения вступят в силу после сохранения."

      }),

      createElement(

        "div",

        {

          className: "desktop-edit-actions"

        },

        createButton({

          text: "Отмена",

          className: "btn btn-ghost btn-sm",

          disabled: saving,

          onClick: () => {

            resetConfirmationOpen = false;

            renderResetConfirmation();

          }

        }),

        createButton({

          text: "Восстановить",

          className: "btn btn-danger btn-sm",

          disabled: saving,

          onClick: () => {

            if (!canEdit()) return;

            perform(() => {

              resetTransientState();

              desktop.reset(activeProfile());

              render();

            });

          }

        })

      )

    );

    resetConfirmation.hidden = false;

  }

  // ------------------------------------------------
  // Group editor
  // ------------------------------------------------

  function focusGroupEditor() {

    const input = groupList.querySelector(

      "[data-group-name-input]"

    );

    input?.focus();

    input?.select();

  }

  function createGroupEditor() {

    const state = groupEditor;

    if (

      !state ||

      state.profileId !== activeProfile()

    ) {

      return null;

    }

    const input = createElement("input", {

      className: "input",

      attributes: {

        type: "text",

        maxlength: 80,

        placeholder: "Название группы",

        "aria-label": "Название группы",

        "data-group-name-input": ""

      }

    });

    input.value = state.name || "";

    input.disabled = saving;

    input.addEventListener("input", () => {

      state.name = input.value;

    });

    function submit() {

      if (!canEdit(state.profileId)) return;

      const name = input.value.trim();

      if (!name) {

        input.focus();

        return;

      }

      perform(() => {

        if (state.mode === "create") {

          desktop.createGroup(name, {

            profileId: state.profileId

          });

        } else {

          desktop.renameGroup(

            state.groupId,

            name,

            state.profileId

          );

        }

        groupEditor = null;

        renderGroups();

      });

    }

    return createElement(

      "form",

      {

        className: "desktop-group",

        on: {

          submit: event => {

            event.preventDefault();

            submit();

          }

        }

      },

      input,

      createElement(

        "div",

        {

          className: "desktop-edit-actions",

          style: {

            marginTop: "12px"

          }

        },

        createButton({

          text: "Отмена",

          className: "btn btn-ghost btn-sm",

          disabled: saving,

          onClick: () => {

            groupEditor = null;

            renderGroups();

          }

        }),

        createElement("button", {

          className: "btn btn-primary btn-sm",

          text: "Сохранить",

          attributes: {

            type: "submit",

            disabled: saving

          }

        })

      )

    );

  }

  // ------------------------------------------------
  // Group deletion
  // ------------------------------------------------

  function createGroupDeleteConfirmation(group) {

    return createElement(

      "div",

      {

        className: "desktop-group",

        style: {

          marginTop: "8px"

        }

      },

      createElement("p", {

        text:

          `Убрать группу «${getGroupDisplayName(group)}»? ` +

          "Её ярлыки будут удалены с рабочего стола, " +

          "но сами приложения останутся в библиотеке."

      }),

      createElement(

        "div",

        {

          className: "desktop-edit-actions",

          style: {

            marginTop: "12px"

          }

        },

        createButton({

          text: "Отмена",

          className: "btn btn-ghost btn-sm",

          disabled: saving,

          onClick: () => {

            groupEditor = null;

            renderGroups();

          }

        }),

        createButton({

          text: "Убрать",

          className: "btn btn-danger btn-sm",

          disabled: saving,

          onClick: () => {

            if (!canEdit()) return;

            perform(() => {

              desktop.removeGroup(group.id, {

                profileId: activeProfile(),

                confirmed: true

              });

              groupEditor = null;

              renderGroups();

            });

          }

        })

      )

    );

  }

  // =================================================
  // Application movement
  // =================================================

  function canDrop(kind = null) {

    return Boolean(

      dragging &&

      canEdit(dragging.profileId) &&

      (

        kind === null ||

        dragging.kind === kind

      )

    );

  }

  function createDragState(appId, profileId) {

    if (!canEdit(profileId)) return null;

    const source = findApplication(

      appId,

      profileId

    );

    if (!source) return null;

    return {

      appId,

      groupId: source.group.id,

      profileId,

      kind: source.kind

    };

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

    node?.classList.add("is-drop-target");

  }

  function clearDragging() {

    const interaction = touchInteraction;

    touchInteraction = null;

    dragging = null;

    if (touchScrollFrame !== null) {

      cancelAnimationFrame(touchScrollFrame);

      touchScrollFrame = null;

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

  }

  // ------------------------------------------------
  // Insertion position
  //
  // Core removes the moving item before inserting it.
  // Calculate the position in that resulting array.
  // ------------------------------------------------

  function getRelativePosition(

    appId,

    targetGroupId,

    targetAppId,

    after,

    profileId

  ) {

    const targetGroup = findGroup(

      targetGroupId,

      profileId

    );

    if (!targetGroup) return null;

    const ids = targetGroup.appIds.filter(

      id => id !== appId

    );

    const index = ids.indexOf(targetAppId);

    if (index < 0) return null;

    return index + (after ? 1 : 0);

  }

  function moveApplication(

    appId,

    groupId,

    index,

    profileId

  ) {

    if (!canEdit(profileId)) return false;

    const source = findApplication(

      appId,

      profileId

    );

    const target = findGroup(

      groupId,

      profileId

    );

    if (!source || !target) return false;

    const ids = target.appIds.filter(

      id => id !== appId

    );

    if (

      ids.length >=

      DESKTOP_UI_CONFIG.maxAppsPerGroup

    ) {

      onError(new Error(

        "В группе нет свободного места."

      ));

      return false;

    }

    const position = Math.max(

      0,

      Math.min(

        index ?? ids.length,

        ids.length

      )

    );

    if (

      source.group.id === target.id &&

      source.group.appIds.indexOf(appId)

        === position

    ) {

      return false;

    }

    const result = perform(() =>

      desktop.moveApp(

        appId,

        groupId,

        position,

        profileId

      )

    );

    if (!result) return false;

    renderGroups();

    return true;

  }

  function moveRelative(

    source,

    target,

    after = false

  ) {

    if (!source || !target) return false;

    if (

      source.appId === target.app.id ||

      source.kind !== target.kind

    ) {

      return false;

    }

    const index = getRelativePosition(

      source.appId,

      target.group.id,

      target.app.id,

      after,

      source.profileId

    );

    if (index === null) return false;

    return moveApplication(

      source.appId,

      target.group.id,

      index,

      source.profileId

    );

  }

  // ------------------------------------------------
  // Drop target resolution
  // ------------------------------------------------

  function resolveDropTarget(node, x, y) {

    if (!canDrop() || !node) return null;

    if (!groups.contains(node)) return null;

    const profileId = dragging.profileId;

    const tile = node.closest("[data-app-id]");

    if (tile) {

      const target = findApplication(

        tile.dataset.appId,

        profileId

      );

      if (

        !target ||

        target.kind !== dragging.kind ||

        target.app.id === dragging.appId

      ) {

        return null;

      }

      const rect = tile.getBoundingClientRect();

      let after;

      if (target.kind === "tool") {

        after =

          x >= rect.left + rect.width / 2;

      } else {

        after =

          x >= rect.left + rect.width / 2;

      }

      return {

        type: "relative",

        target,

        after,

        element: tile

      };

    }

    if (

      dragging.kind === "tool" &&

      toolsSection.contains(node)

    ) {

      const tools = getOrderedTools(profileId)

        .filter(

          item => item.app.id !== dragging.appId

        );

      const last = tools.at(-1);

      if (!last) return null;

      return {

        type: "relative",

        target: {

          ...last,

          kind: "tool"

        },

        after: true,

        element: toolsSection

      };

    }

    const groupNode = node.closest(

      ".desktop-group[data-group-id]"

    );

    if (

      groupNode &&

      dragging.kind === "application"

    ) {

      const group = findGroup(

        groupNode.dataset.groupId,

        profileId

      );

      if (!group) return null;

      return {

        type: "group",

        group,

        element: groupNode

      };

    }

    return null;

  }

  function applyDropTarget(target) {

    if (!canDrop() || !target) {

      clearDragging();

      return false;

    }

    const source = { ...dragging };

    clearDragging();

    if (target.type === "relative") {

      return moveRelative(

        source,

        target.target,

        target.after

      );

    }

    if (

      target.type === "group" &&

      source.kind === "application"

    ) {

      const group = findGroup(

        target.group.id,

        source.profileId

      );

      if (!group) return false;

      return moveApplication(

        source.appId,

        group.id,

        group.appIds.filter(

          id => id !== source.appId

        ).length,

        source.profileId

      );

    }

    return false;

  }

  // ------------------------------------------------
  // Desktop drag and drop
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

    if (event.dataTransfer) {

      event.dataTransfer.dropEffect = "move";

    }

    markDropTarget(target.element);

  }

  function handleNativeDrop(event) {

    if (!canDrop()) return;

    event.preventDefault();

    const target = resolveDropTarget(

      event.target,

      event.clientX,

      event.clientY

    );

    applyDropTarget(target);

  }

  function handleNativeDragLeave(event) {

    if (!groups.contains(event.relatedTarget)) {

      clearDropTargets();

    }

  }

  // ------------------------------------------------
  // Touch dragging
  // ------------------------------------------------

  function startTouchInteraction(

    event,

    app,

    button

  ) {

    if (

      !canEdit() ||

      event.pointerType !== "touch" ||

      !event.isPrimary ||

      touchInteraction

    ) {

      return;

    }

    clearDragging();

    const state = createDragState(

      app.id,

      activeProfile()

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

    touchScrollFrame = null;

    const interaction = touchInteraction;

    if (

      !interaction ||

      !interaction.started ||

      !canDrop()

    ) {

      return;

    }

    const edge = DESKTOP_UI_CONFIG.scrollEdge;

    const speed = DESKTOP_UI_CONFIG.scrollSpeed;

    let delta = 0;

    if (interaction.y < edge) {

      delta = -speed *

        Math.min(

          1,

          (edge - interaction.y) / edge

        );

    } else if (

      interaction.y >

      window.innerHeight - edge

    ) {

      delta = speed *

        Math.min(

          1,

          (

            interaction.y -

            (window.innerHeight - edge)

          ) / edge

        );

    }

    if (delta !== 0) {

      window.scrollBy(0, delta);

      updateTouchTarget();

    }

    touchScrollFrame = requestAnimationFrame(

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

        DESKTOP_UI_CONFIG.touchDragThreshold

      ) {

        return;

      }

      interaction.started = true;

      dragging = {

        appId: interaction.appId,

        groupId: interaction.groupId,

        profileId: interaction.profileId,

        kind: interaction.kind

      };

      interaction.button.classList.add(

        "is-dragging"

      );

      touchScrollFrame = requestAnimationFrame(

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
  // Keyboard-accessible reordering
  // ------------------------------------------------

  function moveWithKeyboard(app, event) {

    if (

      !event.altKey ||

      !canEdit()

    ) {

      return;

    }

    const directions = [

      "ArrowLeft",

      "ArrowRight",

      "ArrowUp",

      "ArrowDown"

    ];

    if (!directions.includes(event.key)) return;

    event.preventDefault();

    const profileId = activeProfile();

    const source = createDragState(

      app.id,

      profileId

    );

    if (!source) return;

    const allGroups = getResolvedGroups(profileId);

    const backwards =

      event.key === "ArrowLeft" ||

      event.key === "ArrowUp";

    const offset = backwards ? -1 : 1;

    let moved = false;

    if (source.kind === "tool") {

      const tools = getOrderedTools(profileId);

      const index = tools.findIndex(

        item => item.app.id === app.id

      );

      if (index < 0) return;

      const target = tools[index + offset];

      if (!target) return;

      moved = moveRelative(

        source,

        {

          ...target,

          kind: "tool"

        },

        !backwards

      );

    } else {

      const groupIndex = allGroups.findIndex(

        item => item.id === source.groupId

      );

      if (groupIndex < 0) return;

      const current = allGroups[groupIndex];

      const siblings = current.apps.filter(

        item => !isToolApplication(item)

      );

      const index = siblings.findIndex(

        item => item.id === app.id

      );

      if (index < 0) return;

      if (

        event.key === "ArrowLeft" ||

        event.key === "ArrowRight"

      ) {

        const target = siblings[index + offset];

        if (!target) return;

        moved = moveRelative(

          source,

          {

            app: target,

            group: current,

            kind: "application"

          },

          !backwards

        );

      } else {

        const targetGroup =

          allGroups[groupIndex + offset];

        if (!targetGroup) return;

        const targetApps = targetGroup.apps.filter(

          item => !isToolApplication(item)

        );

        const targetApp = targetApps[index];

        const targetIndex = targetApp

          ? getRelativePosition(

              app.id,

              targetGroup.id,

              targetApp.id,

              false,

              profileId

            )

          : targetGroup.appIds.length;

        if (targetIndex === null) return;

        moved = moveApplication(

          app.id,

          targetGroup.id,

          targetIndex,

          profileId

        );

      }

    }

    if (moved) {

      focusApplication(app.id);

    }

  }

  // =================================================
  // Application tiles
  // =================================================

  function createApplicationTile(app, group) {

    const profileId = activeProfile();

    const editing = isEditing();

    const isTool = isToolApplication(app);

    const tile = createElement("div", {

      className: isTool

        ? "desktop-tool-tile"

        : "desktop-app-tile",

      style: {

        position: "relative",

        minWidth: "0"

      },

      dataset: {

        appId: app.id,

        groupId: group.id,

        kind: getApplicationKind(app)

      }

    });

    const icon = createApplicationIcon(app, {

      profileId

    });

    icon.classList.add(

      isTool

        ? "desktop-tool-icon"

        : "desktop-app-icon"

    );

    const button = createElement(

      "button",

      {

        className: isTool

          ? "desktop-app desktop-tool"

          : "desktop-app",

        attributes: {

          type: "button",

          title: app.name,

          "aria-label": app.name,

          draggable: editing && !saving,

          disabled: saving

        },

        on: {

          click: () => {

            if (

              isEditing() ||

              saving ||

              destroyed ||

              activeProfile() !== profileId

            ) {

              return;

            }

            runAsync(() =>

              onOpenApplication(app.id)

            );

          }

        }

      },

      icon,

      createElement("span", {

        className: isTool

          ? "desktop-tool-label"

          : "desktop-app-label",

        text: app.shortName || app.name

      })

    );

    tile.append(button);

    if (!editing) {

      return tile;

    }

    // Prevent native touch scrolling when moving
    // a shortcut directly in edit mode.
    // Empty spaces remain available for scrolling.

    button.style.touchAction = "none";

    button.style.webkitUserSelect = "none";

    button.style.userSelect = "none";

    const remove = createIconButton(

      "close",

      `Убрать ${app.name} с рабочего стола`,

      () => {

        if (!canEdit(profileId)) return;

        perform(() => {

          desktop.unpinApp(

            app.id,

            profileId

          );

          renderGroups();

        });

      },

      {

        className: "desktop-app-remove",

        disabled: saving

      }

    );

    tile.append(remove);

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

      }

    );

    button.addEventListener(

      "dragend",

      clearDragging

    );

    // Touch interaction

    button.addEventListener(

      "pointerdown",

      event => {

        startTouchInteraction(

          event,

          app,

          button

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

    // Keyboard interaction

    button.addEventListener(

      "keydown",

      event => {

        moveWithKeyboard(app, event);

      }

    );

    return tile;

  }

  // ------------------------------------------------
  // Group controls
  // ------------------------------------------------

  function createGroupControls(group, index, total) {

    const profileId = activeProfile();

    return createElement(

      "div",

      {

        className: "desktop-edit-controls"

      },

      createIconButton(

        "chevron-up",

        "Переместить группу выше",

        () => {

          if (!canEdit(profileId)) return;

          perform(() => {

            desktop.moveGroup(

              group.id,

              index - 1,

              profileId

            );

            renderGroups();

          });

        },

        {

          className: "widget-icon-button",

          disabled: saving || index === 0

        }

      ),

      createIconButton(

        "chevron-down",

        "Переместить группу ниже",

        () => {

          if (!canEdit(profileId)) return;

          perform(() => {

            desktop.moveGroup(

              group.id,

              index + 1,

              profileId

            );

            renderGroups();

          });

        },

        {

          className: "widget-icon-button",

          disabled: saving || index === total - 1

        }

      ),

      createIconButton(

        "edit",

        "Переименовать группу",

        () => {

          if (!canEdit(profileId)) return;

          groupEditor = {

            mode: "rename",

            groupId: group.id,

            profileId,

            name: getGroupDisplayName(group)

          };

          renderGroups();

          focusGroupEditor();

        },

        {

          className: "widget-icon-button",

          disabled: saving

        }

      ),

      createIconButton(

        "trash",

        "Убрать группу",

        () => {

          if (!canEdit(profileId)) return;

          groupEditor = {

            mode: "delete",

            groupId: group.id,

            profileId

          };

          renderGroups();

        },

        {

          className: "widget-icon-button is-danger",

          disabled: saving

        }

      )

    );

  }

  // ------------------------------------------------
  // Application group
  // ------------------------------------------------

  function createGroup(group, index, total) {

    const editing = isEditing();

    const profileId = activeProfile();

    const section = createElement("section", {

      className: "desktop-group",

      dataset: {

        groupId: group.id

      }

    });

    const displayName = getGroupDisplayName(group);

    const hideHeader =

      !editing &&

      displayName === "Приложения";

    const header = createElement(

      "div",

      {

        className: "desktop-group-header",

        hidden: hideHeader

      },

      createElement("h2", {

        className: "desktop-group-title",

        text: displayName

      }),

      editing

        ? createGroupControls(

            group,

            index,

            total

          )

        : null

    );

    const applications = group.apps.filter(

      app => !isToolApplication(app)

    );

    const grid = createElement(

      "div",

      {

        className: "desktop-app-grid",

        hidden:

          !editing && applications.length === 0

      },

      applications.map(

        app => createApplicationTile(app, group)

      )

    );

    if (editing) {

      grid.append(

        createIconButton(

          "plus",

          "Добавить приложение",

          () => {

            if (!canEdit(profileId)) return;

            runAsync(() =>

              onOpenLibrary({

                mode: "pin",

                groupId: group.id,

                profileId

              })

            );

          },

          {

            className: "desktop-add-app",

            disabled:

              saving ||

              group.appIds.length >=

                DESKTOP_UI_CONFIG.maxAppsPerGroup

          }

        )

      );

    }

    section.append(

      header,

      grid

    );

    if (

      editing &&

      groupEditor?.groupId === group.id &&

      groupEditor.profileId === profileId

    ) {

      if (groupEditor.mode === "rename") {

        section.append(

          createGroupEditor()

        );

      }

      if (groupEditor.mode === "delete") {

        section.append(

          createGroupDeleteConfirmation(group)

        );

      }

    }

    return section;

  }

  // =================================================
  // Unified tools section
  // =================================================

  function getAvailableTools() {

    const profileId = activeProfile();

    return registry.getAppsForProfile(profileId)

      .filter(app =>

        isToolApplication(app) &&

        app.desktop?.visible !== false &&

        registry.canOpenApp(

          app.id,

          profileId

        ) &&

        !desktop.isAppPinned(

          app.id,

          profileId

        )

      )

      .sort((a, b) =>

        a.desktop.order - b.desktop.order ||

        a.name.localeCompare(b.name, "ru")

      );

  }

  function pinTool(appId) {

    if (!canEdit()) return;

    const profileId = activeProfile();

    const available = getAvailableTools();

    const app = available.find(

      item => item.id === appId

    );

    if (!app) return;

    perform(() => {

      const allGroups = getResolvedGroups(profileId);

      let group = allGroups.find(

        item =>

          item.appIds.length <

            DESKTOP_UI_CONFIG.maxAppsPerGroup &&

          item.apps.some(isToolApplication)

      );

      if (!group) {

        group = allGroups.find(

          item =>

            item.appIds.length <

              DESKTOP_UI_CONFIG.maxAppsPerGroup

        );

      }

      if (!group) {

        group = desktop.createGroup(

          "Инструменты",

          { profileId }

        );

      }

      desktop.pinApp(

        appId,

        group.id,

        { profileId }

      );

      toolsPickerOpen = false;

      renderGroups();

      focusApplication(appId);

    });

  }

  function renderToolsPicker(available) {

    if (

      !canEdit() ||

      !toolsPickerOpen

    ) {

      replaceChildren(toolsPicker);

      toolsPicker.hidden = true;

      return;

    }

    const children = available.map(app =>

      createButton({

        text: app.shortName || app.name,

        icon: app.icon || "plus",

        className: "btn btn-secondary btn-sm",

        disabled: saving,

        onClick: () => {

          pinTool(app.id);

        }

      })

    );

    if (children.length === 0) {

      children.push(

        createElement("p", {

          className: "desktop-widget-empty",

          text:

            "Нет доступных инструментов для добавления."

        })

      );

    }

    children.push(

      createButton({

        text: "Закрыть",

        className: "btn btn-ghost btn-sm",

        onClick: () => {

          toolsPickerOpen = false;

          renderGroups();

        }

      })

    );

    replaceChildren(

      toolsPicker,

      children

    );

    toolsPicker.hidden = false;

  }

  function renderTools(resolvedGroups) {

    const editing = isEditing();

    const tools = resolvedGroups.flatMap(

      group => group.apps

        .filter(isToolApplication)

        .map(app =>

          createApplicationTile(app, group)

        )

    );

    const available = editing

      ? getAvailableTools()

      : [];

    replaceChildren(

      toolsList,

      tools

    );

    toolsList.hidden = tools.length === 0;

    toolsSection.hidden =

      !editing && tools.length === 0;

    if (!editing) {

      toolsControls.hidden = true;

      toolsPicker.hidden = true;

      replaceChildren(toolsControls);

      replaceChildren(toolsPicker);

      return;

    }

    replaceChildren(

      toolsControls,

      createButton({

        text: "Добавить инструмент",

        icon: "plus",

        className: "btn btn-secondary btn-sm",

        disabled:

          saving || available.length === 0,

        onClick: () => {

          if (!canEdit()) return;

          toolsPickerOpen = !toolsPickerOpen;

          renderToolsPicker(

            getAvailableTools()

          );

        }

      })

    );

    toolsControls.hidden = false;

    renderToolsPicker(available);

  }

  // ------------------------------------------------
  // Groups rendering
  // ------------------------------------------------

  function renderGroups() {

    if (destroyed) return;

    // An external state update invalidates old
    // references to rendered shortcuts.

    clearDragging();

    const editing = isEditing();

    const resolved = getResolvedGroups();

    const visible = resolved.filter(

      group => editing || group.apps.some(

        app => !isToolApplication(app)

      )

    );

    const sections = visible.map(

      group => createGroup(

        group,

        resolved.findIndex(

          item => item.id === group.id

        ),

        resolved.length

      )

    );

    if (

      editing &&

      groupEditor?.mode === "create" &&

      groupEditor.profileId === activeProfile()

    ) {

      sections.push(

        createGroupEditor()

      );

    }

    const hasTools = resolved.some(

      group => group.apps.some(

        isToolApplication

      )

    );

    if (

      !sections.length &&

      (editing || !hasTools)

    ) {

      sections.push(

        createElement(

          "div",

          {

            className: "desktop-group"

          },

          createElement("p", {

            className: "desktop-widget-empty",

            text:

              "На рабочем столе пока нет приложений."

          }),

          createButton({

            text: editing

              ? "Создать группу"

              : "Настроить рабочий стол",

            icon: "plus",

            className: "btn btn-secondary",

            disabled: saving,

            onClick: () => {

              if (saving || destroyed) return;

              if (!isEditing()) {

                beginEdit();

                return;

              }

              groupEditor = {

                mode: "create",

                profileId: activeProfile(),

                name: ""

              };

              renderGroups();

              focusGroupEditor();

            }

          })

        )

      );

    }

    replaceChildren(

      groupList,

      sections

    );

    groupList.hidden = sections.length === 0;

    renderTools(resolved);

  }

  // ------------------------------------------------
  // Widget mounting
  // ------------------------------------------------

  const widgetContainers = Object.freeze({

    calendar,

    notes,

    ticket,

    polaroid

  });

  function mountWidget(name, widgetElement) {

    const container = widgetContainers[name];

    if (!container) {

      throw new Error(

        `Unknown desktop widget: ${name}`

      );

    }

    replaceChildren(

      container,

      widgetElement

    );

    return container;

  }

  function setPolaroidVisible(visible) {

    polaroid.hidden = !visible;

    element.classList.toggle(

      "has-no-polaroid",

      !visible

    );

  }

  // ------------------------------------------------
  // Render
  // ------------------------------------------------

  function render() {

    if (destroyed) return;

    renderToolbar();

    renderGroups();

  }

  // ------------------------------------------------
  // Native drag listeners
  // ------------------------------------------------

  groups.addEventListener(

    "dragover",

    handleNativeDragOver

  );

  groups.addEventListener(

    "drop",

    handleNativeDrop

  );

  groups.addEventListener(

    "dragleave",

    handleNativeDragLeave

  );

  // ------------------------------------------------
  // Global pointer listeners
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

  window.addEventListener(

    "blur",

    clearDragging

  );

  function handleGlobalKeydown(event) {

    if (

      event.key === "Escape" &&

      (dragging || touchInteraction)

    ) {

      event.preventDefault();

      clearDragging();

    }

  }

  document.addEventListener(

    "keydown",

    handleGlobalKeydown

  );

  cleanup.add(() => {

    groups.removeEventListener(

      "dragover",

      handleNativeDragOver

    );

    groups.removeEventListener(

      "drop",

      handleNativeDrop

    );

    groups.removeEventListener(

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

    window.removeEventListener(

      "blur",

      clearDragging

    );

  });

  // ------------------------------------------------
  // System event subscriptions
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

      resetTransientState();

      render();

    }

  );

  subscribe(

    EVENTS.DESKTOP_CHANGED,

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

    EVENTS.THEME_CHANGED,

    render

  );

  subscribe(

    EVENTS.THEME_PREVIEW_CHANGED,

    render

  );

  subscribe(

    EVENTS.TYPOGRAPHY_CHANGED,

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

  // ------------------------------------------------
  // Initialization
  // ------------------------------------------------

  setPolaroidVisible(false);

  render();

  // ------------------------------------------------
  // Destroy
  // ------------------------------------------------

  function destroy() {

    if (destroyed) return;

    destroyed = true;

    resetTransientState();

    cleanup.clear();

    element.remove();

  }

  // ------------------------------------------------
  // Public controller
  // ------------------------------------------------

  return Object.freeze({

    element,

    content,

    hero,

    groups,

    widgetContainers,

    mountWidget,

    setPolaroidVisible,

    render,

    renderGroups,

    beginEdit,

    saveEdit,

    cancelEdit,

    destroy

  });

}

export default createDesktop;
