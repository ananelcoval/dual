
// ==================================================
// DUAL. — Desktop Interface Controller
// ==================================================

import profiles from "../core/profiles.js";
import desktop from "../core/desktop.js";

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

// --------------------------------------------------
// Desktop controller
// --------------------------------------------------

export function createDesktop({

  onOpenApplication = () => {},

  onOpenLibrary = () => {},

  onError = error => console.error(error)

} = {}) {

  const cleanup = createCleanupGroup();

  let dragging = null;
  let saving = false;
  let groupEditor = null;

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

    toolsList

  );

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
      className: "desktop-column desktop-column-left"
    },
    hero,
    groups
  );

  const centerColumn = createElement(
    "div",
    {
      className: "desktop-column desktop-column-center"
    },
    ticket,
    polaroid
  );

  const rightColumn = createElement(
    "div",
    {
      className: "desktop-column desktop-column-right"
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

  function perform(operation) {

    try {

      return operation();

    } catch (error) {

      onError(error);

      return null;

    }

  }

  // ------------------------------------------------
  // Edit lifecycle
  // ------------------------------------------------

  function beginEdit() {

    perform(() => {

      desktop.beginEdit(activeProfile());

      render();

    });

  }

  async function saveEdit() {

    if (saving) return;

    const profileId = activeProfile();

    saving = true;

    renderToolbar();

    try {

      await desktop.saveEdit(profileId);

      groupEditor = null;

    } catch (error) {

      onError(error);

    } finally {

      saving = false;

      render();

    }

  }

  function cancelEdit() {

    if (saving) return;

    perform(() => {

      groupEditor = null;

      desktop.cancelEdit(activeProfile());

      render();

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

      return;

    }

    const addGroup = createButton({

      text: "Группа",

      icon: "plus",

      className: "btn btn-secondary btn-sm",

      disabled: saving,

      onClick: () => {

        groupEditor = {

          mode: "create",

          profileId: activeProfile(),

          name: ""

        };

        renderGroups();

        focusGroupEditor();

      }

    });

    const cancel = createButton({

      text: "Отмена",

      className: "btn btn-ghost btn-sm",

      disabled: saving,

      onClick: cancelEdit

    });

    const save = createButton({

      text: saving ? "Сохранение…" : "Готово",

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

        cancel,

        save

      )

    );

    toolbar.hidden = false;

    editButton.hidden = true;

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

    input.addEventListener("input", () => {

      state.name = input.value;

    });

    function submit() {

      const name = input.value.trim();

      if (!name) {

        input.focus();

        return;

      }

      perform(() => {

        groupEditor = null;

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

        renderGroups();

      });

    }

    const form = createElement(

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

          style: {

            display: "flex",

            justifyContent: "flex-end",

            gap: "8px",

            marginTop: "12px"

          }

        },

        createButton({

          text: "Отмена",

          className: "btn btn-ghost btn-sm",

          onClick: () => {

            groupEditor = null;

            renderGroups();

          }

        }),

        createElement("button", {

          className: "btn btn-primary btn-sm",

          text: "Сохранить",

          attributes: {

            type: "submit"

          }

        })

      )

    );

    return form;

  }

  // ------------------------------------------------
  // Group deletion
  // --------------------------------------------------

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

          `Убрать группу «${group.name}»? ` +

          "Приложения останутся в библиотеке."

      }),

      createElement(

        "div",

        {

          style: {

            display: "flex",

            justifyContent: "flex-end",

            gap: "8px"

          }

        },

        createButton({

          text: "Отмена",

          className: "btn btn-ghost btn-sm",

          onClick: () => {

            groupEditor = null;

            renderGroups();

          }

        }),

        createButton({

          text: "Убрать",

          className: "btn btn-danger btn-sm",

          onClick: () => {

            perform(() => {

              groupEditor = null;

              desktop.removeGroup(group.id, {

                profileId: activeProfile(),

                confirmed: true

              });

              renderGroups();

            });

          }

        })

      )

    );

  }

  // ------------------------------------------------
  // Application tile
  // ------------------------------------------------

  function createApplicationTile(app, group) {

    const profileId = activeProfile();

    const editing = isEditing();

    const isTool =
      app.desktop?.kind === "tool";

    const tile = createElement("div", {

      style: {

        position: "relative",

        minWidth: "0"

      },

      dataset: {

        appId: app.id,

        groupId: group.id

      }

    });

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

            if (editing || saving) return;

            onOpenApplication(app.id);

          }

        }

      },

      createApplicationIcon(app, {

        profileId,

        className: isTool
          ? "desktop-tool-icon"
          : "desktop-app-icon"

      }),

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

    const remove = createIconButton(

      "close",

      `Убрать ${app.name} с рабочего стола`,

      () => {

        perform(() => {

          desktop.unpinApp(app.id, profileId);

          renderGroups();

        });

      },

      {

        className: "desktop-app-remove",

        disabled: saving

      }

    );

    tile.append(remove);

    // ----------------------------------------------
    // Application drag and drop
    // ----------------------------------------------

    button.addEventListener(

      "dragstart",

      event => {

        if (saving) {

          event.preventDefault();

          return;

        }

        dragging = {

          appId: app.id,

          groupId: group.id,

          profileId,

          kind: isTool ? "tool" : "application"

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

    tile.addEventListener(

      "dragover",

      event => {

        if (!canDrop(isTool ? "tool" : "application")) {

          event.stopPropagation();

          return;

        }

        event.preventDefault();

        event.stopPropagation();

        event.dataTransfer.dropEffect = "move";

      }

    );

    tile.addEventListener(

      "drop",

      event => {

        if (!canDrop(isTool ? "tool" : "application")) {

          event.stopPropagation();

          return;

        }

        if (dragging.appId === app.id) {

          event.preventDefault();

          event.stopPropagation();

          clearDragging();

          return;

        }

        event.preventDefault();

        event.stopPropagation();

        const index = group.appIds.indexOf(app.id);

        moveDraggedApplication(

          group.id,

          index

        );

      }

    );

    // ----------------------------------------------
    // Keyboard-accessible reordering
    // ----------------------------------------------

     button.addEventListener(
      "keydown",
      event => {

        if (!event.altKey || saving) return;

        const directions = [
          "ArrowLeft",
          "ArrowRight",
          "ArrowUp",
          "ArrowDown"
        ];

        if (!directions.includes(event.key)) {
          return;
        }

        event.preventDefault();

        const allGroups =
          desktop.getResolvedGroups(profileId);

        const currentGroup = allGroups.find(
          item => item.id === group.id
        );

        if (!currentGroup) return;

        function matchingApps(item) {

          return item.apps.filter(
            candidate =>
              (candidate.desktop?.kind === "tool")
                === isTool
          );

        }

        let targetGroup = currentGroup;
        let targetIndex = null;

        if (isTool) {

          const orderedTools = allGroups.flatMap(
            item => matchingApps(item).map(
              candidate => ({
                appId: candidate.id,
                group: item
              })
            )
          );

          const position = orderedTools.findIndex(
            item => item.appId === app.id
          );

          if (position < 0) return;

          const offset =
            event.key === "ArrowLeft" ||
            event.key === "ArrowUp"
              ? -1
              : 1;

          const target =
            orderedTools[position + offset];

          if (!target) return;

          targetGroup = target.group;

          targetIndex =
            targetGroup.appIds.indexOf(
              target.appId
            );

          if (targetIndex < 0) return;

          if (
            targetGroup.id !== currentGroup.id &&
            offset > 0
          ) {

            targetIndex++;

          }

        } else {

          const groupIndex = allGroups.findIndex(
            item => item.id === group.id
          );

          const siblings =
            matchingApps(currentGroup);

          const position = siblings.findIndex(
            candidate => candidate.id === app.id
          );

          if (position < 0) return;

          if (
            event.key === "ArrowLeft" ||
            event.key === "ArrowRight"
          ) {

            const offset =
              event.key === "ArrowLeft"
                ? -1
                : 1;

            const target =
              siblings[position + offset];

            if (!target) return;

            targetIndex =
              currentGroup.appIds.indexOf(
                target.id
              );

          } else {

            const offset =
              event.key === "ArrowUp"
                ? -1
                : 1;

            targetGroup =
              allGroups[groupIndex + offset];

            if (!targetGroup) return;

            const targetApps =
              matchingApps(targetGroup);

            const target =
              targetApps[position];

            targetIndex = target

              ? targetGroup.appIds.indexOf(
                  target.id
                )

              : targetGroup.appIds.length;

          }

        }

        if (targetIndex === null) return;

        perform(() => {

          desktop.moveApp(
            app.id,
            targetGroup.id,
            targetIndex,
            profileId
          );

          renderGroups();

          const nextTile = Array.from(

            groups.querySelectorAll(
              "[data-app-id]"
            )

          ).find(
            item => item.dataset.appId === app.id
          );

          nextTile?.querySelector(
            ".desktop-app"
          )?.focus();

        });

      }
    );

    return tile;

  }

  // ------------------------------------------------
  // Drag state
  // ------------------------------------------------

  function canDrop(kind = null) {

    return Boolean(

      dragging &&

      isEditing() &&

      !saving &&

      dragging.profileId === activeProfile() &&

      (
        kind === null ||
        dragging.kind === kind
      )

    );

  }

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

  function moveDraggedApplication(groupId, index) {

    if (!canDrop()) return;

    const state = dragging;

    clearDragging();

    perform(() => {

      desktop.moveApp(

        state.appId,

        groupId,

        index,

        state.profileId

      );

      renderGroups();

    });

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

          groupEditor = {

            mode: "rename",

            groupId: group.id,

            profileId,

            name: group.name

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

    const section = createElement("section", {

      className: "desktop-group",

      dataset: {

        groupId: group.id

      }

    });

    const header = createElement(

      "div",

      {

        className: "desktop-group-header"

      },

      createElement("h2", {

        className: "desktop-group-title",

        hidden: !editing && (

          group.id === "default-business" &&
          group.name === "Магазины"

        ),

        text:

          group.id === "default-business" &&
          group.name === "Магазины"

            ? "Приложения"

            : group.name

      }),

      editing

        ? createGroupControls(group, index, total)

        : null

    );

    const applications = group.apps.filter(

      app => app.desktop?.kind !== "tool"

    );

    const grid = createElement(

      "div",

      {

        className: "desktop-app-grid",

        hidden: !editing && applications.length === 0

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

            onOpenLibrary({

              mode: "pin",

              groupId: group.id,

              profileId: activeProfile()

            });

          },

          {

            className: "desktop-add-app",

            disabled: saving

          }

        )

      );

      section.addEventListener(

        "dragover",

        event => {

          if (!canDrop("application")) return;

          event.preventDefault();

          section.classList.add(

            "is-drop-target"

          );

        }

      );

      section.addEventListener(

        "dragleave",

        event => {

          if (!section.contains(event.relatedTarget)) {

            section.classList.remove(

              "is-drop-target"

            );

          }

        }

      );

      section.addEventListener(

        "drop",

        event => {

          if (!canDrop("application")) return;

          event.preventDefault();

          moveDraggedApplication(

            group.id,

            group.appIds.length

          );

        }

      );

    }

    section.append(

      header,

      grid,

    );

    if (

      editing &&

      groupEditor?.groupId === group.id &&

      groupEditor.profileId === activeProfile()

    ) {

      if (groupEditor.mode === "rename") {

        section.append(createGroupEditor());

      }

      if (groupEditor.mode === "delete") {

        section.append(

          createGroupDeleteConfirmation(group)

        );

      }

    }

    return section;

  }

  // ------------------------------------------------
  // Groups rendering
  // ------------------------------------------------

  function renderGroups() {

    const editing = isEditing();

    const resolved = desktop.getResolvedGroups(

      activeProfile()

    );

    const visible = resolved.filter(

      group => editing || group.apps.some(

        app => app.desktop?.kind !== "tool"

      )

    );

    const sections = visible.map(

      (group, index) => createGroup(

        group,

        index,

        visible.length

      )

    );

    if (

      editing &&

      groupEditor?.mode === "create"

    ) {

      sections.push(createGroupEditor());

    }

    const hasTools = resolved.some(

      group => group.apps.some(

        app => app.desktop?.kind === "tool"

      )

    );

    if (!sections.length && (editing || !hasTools)) {

      sections.push(

        createElement(

          "div",

          {

            className: "desktop-group"

          },

          createElement("p", {

            className: "desktop-widget-empty",

            text: "На рабочем столе пока нет приложений."

          }),

          createButton({

            text: editing

              ? "Создать группу"

              : "Настроить рабочий стол",

            icon: "plus",

            className: "btn btn-secondary",

            onClick: () => {

              if (!editing) {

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

        replaceChildren(groupList, sections);

    renderTools(resolved);

  }

  // ------------------------------------------------
  // Unified tools section
  // ------------------------------------------------

  function renderTools(resolvedGroups) {

    const tools = resolvedGroups.flatMap(

      group => group.apps

        .filter(app => app.desktop?.kind === "tool")

        .map(app => createApplicationTile(app, group))

    );

    replaceChildren(toolsList, tools);

    toolsSection.hidden = tools.length === 0;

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

    replaceChildren(container, widgetElement);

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

    renderToolbar();

    renderGroups();

  }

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

      groupEditor = null;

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

    EVENTS.APP_REGISTERED,

    render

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

    clearDragging();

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
