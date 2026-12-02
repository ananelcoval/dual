
// ==================================================
// DUAL. — Notes Widget
// ==================================================

import {
  getActiveProfileId
} from "../../core/profiles.js";

import {
  notesManager as notes
} from "../../core/notes.js";

import {
  EVENTS,
  on
} from "../../core/events.js";

import {
  TIME_EVENTS
} from "../../core/time.js";

import {
  createElement,
  createButton,
  createIconButton,
  replaceChildren,
  setVariables,
  createCleanupGroup,
  onEscape
} from "../dom.js";

// --------------------------------------------------
// Configuration
// --------------------------------------------------

const CONFIG = Object.freeze({

  maxStackOffset: 9,

  maxStackRotation: 4,

  priorityColors: {

    low: "#487650",

    normal: "#B58A36",

    high: "var(--color-accent)"

  }

});

// --------------------------------------------------
// Notes widget controller
// --------------------------------------------------

export function createNotesWidget({

  onOpenNotes = () => {},

  onError = error => console.error(error)

} = {}) {

  const cleanup = createCleanupGroup();

  let destroyed = false;

  let busy = false;

  let confirmation = null;

  // ------------------------------------------------
  // Root elements
  // ------------------------------------------------

  const stack = createElement("div", {

    className: "notes-stack"

  });

  const element = createElement(

    "section",

    {

      className: "notes-widget desktop-widget",

      attributes: {

        "aria-label": "Записки"

      }

    },

    stack

  );

  // ------------------------------------------------
  // State helpers
  // ------------------------------------------------

  function activeProfile() {

    return getActiveProfileId();

  }

  function getWidget() {

    return notes.getWidget(activeProfile());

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
  // CSS variable resolution
  // ------------------------------------------------

  function variableReference(name, fallback) {

    if (

      typeof name === "string" &&

      /^--[a-z0-9-]+$/i.test(name)

    ) {

      return `var(${name}, ${fallback})`;

    }

    return fallback;

  }

  // ------------------------------------------------
  // Paper colors
  // ------------------------------------------------

  function applyPaperStyle(paper, note) {

    const display = notes.getDisplay(note, {

      profileId: activeProfile()

    });

    const style = display.paper;

    const fallbackBackground =

      note.color === "pink"

        ? "var(--color-note, #EAC1D2)"

        : "#FFF9E9";

    setVariables(paper, {

      "--paper-background":

        variableReference(

          style.backgroundVariable,

          fallbackBackground

        ),

      "--paper-text":

        variableReference(

          style.textVariable,

          "var(--color-text)"

        ),

      "--paper-border":

        variableReference(

          style.borderVariable,

          "var(--color-border)"

        ),

      "--paper-shadow":

        variableReference(

          style.shadowVariable,

          "0 3px 8px rgb(0 0 0 / 7%)"

        )

    });

    paper.dataset.paperColor = note.color;

    return paper;

  }

  // ------------------------------------------------
  // Background paper sheets
  // ------------------------------------------------

  function createBackgroundPaper(

    note,

    index,

    total

  ) {

    const ratio =

      index / Math.max(1, total - 1);

    const direction =

      index % 2 === 0 ? 1 : -1;

    const rotation =

      direction *

      (

        1 +

        ratio * (CONFIG.maxStackRotation - 1)

      );

    const offsetX =

      direction *

      ratio *

      CONFIG.maxStackOffset;

    const offsetY =

      ratio *

      CONFIG.maxStackOffset;

    const paper = createElement("div", {

      className: "notes-paper is-behind",

      attributes: {

        "aria-hidden": "true"

      },

      dataset: {

        noteId: note.id,

        noteScope: note.profileId

      },

      variables: {

        "--paper-layer": String(-index),

        "--paper-offset-x": `${offsetX}px`,

        "--paper-offset-y": `${offsetY}px`,

        "--paper-rotation": `${rotation}deg`

      }

    });

    return applyPaperStyle(paper, note);

  }

  // ------------------------------------------------
  // Priority indicator
  // ------------------------------------------------

  function createPriorityIndicator(display) {

    const info = display.priorityInfo;

    const count = Math.max(

      1,

      Math.min(3, Number(info.bars) || 1)

    );

    return createElement(

      "span",

      {

        className: "note-priority",

        attributes: {

          role: "img",

          title: info.label,

          "aria-label": info.label

        },

        dataset: {

          priority: info.priority

        },

        variables: {

          "--priority-color":

            variableReference(

              info.colorVariable,

              CONFIG.priorityColors[info.priority] ||

                "var(--color-secondary)"

            )

        }

      },

      Array.from(

        { length: count },

        () => createElement("span", {

          className: "note-priority-bar",

          attributes: {

            "aria-hidden": "true"

          }

        })

      )

    );

  }

  // ------------------------------------------------
  // Due date
  // ------------------------------------------------

  function createDueDate(display) {

    const due = display.due;

    return createElement("span", {

      className: [

        "note-due-date",

        due.status === "overdue" &&

          "is-overdue",

        due.status === "today" &&

          "is-today"

      ],

      text: due.label || "Без срока",

      attributes: {

        title: display.dueDate || "Без срока"

      }

    });

  }

  // ------------------------------------------------
  // Open selected note
  // ------------------------------------------------

  async function openNote(

    note,

    mode = "view"

  ) {

    if (destroyed || busy) return;

    const profileId = activeProfile();

    try {

      notes.select(

        note.id,

        {

          profileId,

          noteScope: note.profileId,

          source: "desktop-widget"

        }

      );

      await onOpenNotes({

        mode,

        profileId,

        noteId: note.id,

        noteScope: note.profileId,

        source: "desktop-widget"

      });

    } catch (error) {

      onError(error);

    }

  }

  // ------------------------------------------------
  // Create new note
  // ------------------------------------------------

  async function openNewNote() {

    if (destroyed || busy) return;

    try {

      await onOpenNotes({

        mode: "create",

        profileId: activeProfile(),

        source: "desktop-widget"

      });

    } catch (error) {

      onError(error);

    }

  }

  // ------------------------------------------------
  // Widget navigation
  // ------------------------------------------------

  function moveNote(amount) {

    if (busy) return;

    confirmation = null;

    perform(() => {

      notes.moveWidget(

        amount,

        activeProfile()

      );

      render();

    });

  }

  function resetNotePosition() {

    if (busy) return;

    confirmation = null;

    perform(() => {

      notes.resetWidget(

        activeProfile()

      );

      render();

    });

  }

  // ------------------------------------------------
  // Delete confirmation
  // ------------------------------------------------

  function requestDelete(note) {

    if (busy) return;

    confirmation = {

      id: note.id,

      noteScope: note.profileId,

      profileId: activeProfile()

    };

    render();

    stack.querySelector(

      "[data-note-cancel-delete]"

    )?.focus();

  }

  function cancelDelete() {

    if (!confirmation) return;

    confirmation = null;

    render();

    stack.querySelector(

      "[data-note-delete]"

    )?.focus();

  }

  async function confirmDelete() {

    if (

      busy ||

      !confirmation ||

      destroyed

    ) {

      return;

    }

    const target = confirmation;

    if (target.profileId !== activeProfile()) {

      confirmation = null;

      render();

      return;

    }

    const current = getWidget().note;

    if (

      !current ||

      current.id !== target.id ||

      current.profileId !== target.noteScope

    ) {

      confirmation = null;

      render();

      return;

    }

    busy = true;

    render();

    try {

      await notes.remove(

        target.id,

        {

          profileId: target.noteScope,

          confirmed: true

        }

      );

      confirmation = null;

    } catch (error) {

      onError(error);

    } finally {

      busy = false;

      if (!destroyed) {

        render();

      }

    }

  }

  function createDeleteConfirmation() {

    return createElement(

      "div",

      {

        className: "notes-delete-confirmation"

      },

      createElement("span", {

        text: "Удалить записку?"

      }),

      createElement(

        "div",

        {

          className: "notes-confirmation-actions"

        },

        createButton({

          text: "Отмена",

          className: "btn btn-ghost btn-sm",

          disabled: busy,

          dataset: {

            noteCancelDelete: ""

          },

          onClick: cancelDelete

        }),

        createButton({

          text: busy ? "Удаление…" : "Удалить",

          className: "btn btn-danger btn-sm",

          disabled: busy,

          onClick: () => {

            void confirmDelete();

          }

        })

      )

    );

  }

  // ------------------------------------------------
  // Paper header
  // ------------------------------------------------

  function createPaperHeader(display) {

    return createElement(

      "header",

      {

        className: "notes-paper-header"

      },

      createPriorityIndicator(display),

      createDueDate(display)

    );

  }

  // ------------------------------------------------
  // Note content
  // ------------------------------------------------

  function createNoteContent(note, display) {

    return createElement(

      "button",

      {

        className: "note-content",

        attributes: {

          type: "button",

          disabled: busy,

          "aria-label":

            `Открыть записку: ${display.displayTitle}`

        },

        on: {

          click: () => {

            void openNote(note);

          }

        }

      },

      createElement("span", {

        className: "note-title",

        text: display.displayTitle

      }),

      note.text

        ? createElement("span", {

            className: "note-text",

            text: note.text

          })

        : null,

      display.isShared

        ? createElement(

            "span",

            {

              className: "note-shared-label"

            },

            "Общая записка"

          )

        : null

    );

  }

  // ------------------------------------------------
  // Paper navigation
  // ------------------------------------------------

  function createNavigation(widget) {

    const disabled =

      busy || widget.total <= 1;

    const previous = createIconButton(

      "chevron-left",

      "Предыдущая записка",

      () => moveNote(-1),

      {

        className: "widget-icon-button",

        disabled

      }

    );

    const counter = createElement("span", {

      className: "widget-counter",

      text: `${widget.position}/${widget.total}`,

      attributes: {

        "aria-label":

          `Записка ${widget.position} из ${widget.total}`

      }

    });

    const next = createIconButton(

      "chevron-right",

      "Следующая записка",

      () => moveNote(1),

      {

        className: "widget-icon-button",

        disabled

      }

    );

    return createElement(

      "div",

      {

        className: "widget-navigation"

      },

      previous,

      counter,

      next

    );

  }

  // ------------------------------------------------
  // Paper footer
  // ------------------------------------------------

  function createPaperFooter(note, widget) {

    const edit = createIconButton(

      "edit",

      "Редактировать записку",

      () => {

        void openNote(note, "edit");

      },

      {

        className: "widget-icon-button",

        disabled: busy

      }

    );

    const remove = createIconButton(

      "trash",

      "Удалить записку",

      () => requestDelete(note),

      {

        className: "widget-icon-button is-danger",

        disabled: busy,

        dataset: {

          noteDelete: ""

        }

      }

    );

    const actions = createElement(

      "div",

      {

        className: "notes-paper-actions"

      },

      edit,

      remove

    );

    const add = createIconButton(

      "plus",

      "Создать записку",

      () => {

        void openNewNote();

      },

      {

        className:

          "widget-icon-button notes-paper-add",

        disabled: busy

      }

    );

    return createElement(

      "footer",

      {

        className: "notes-paper-footer"

      },

      actions,

      createNavigation(widget),

      add

    );

  }

  // ------------------------------------------------
  // Current paper
  // ------------------------------------------------

  function createCurrentPaper(note, widget) {

    const display = notes.getDisplay(

      note,

      {

        profileId: activeProfile()

      }

    );

    const paper = createElement(

      "article",

      {

        className: "notes-paper is-current",

        dataset: {

          noteId: note.id,

          noteScope: note.profileId

        }

      },

      createPaperHeader(display),

      createNoteContent(note, display),

      createPaperFooter(note, widget)

    );

    applyPaperStyle(paper, note);

    const confirming =

      confirmation &&

      confirmation.id === note.id &&

      confirmation.noteScope === note.profileId &&

      confirmation.profileId === activeProfile();

    if (confirming) {

      paper.append(

        createDeleteConfirmation()

      );

    }

    return paper;

  }

  // ------------------------------------------------
  // Empty widget
  // ------------------------------------------------

  function createEmptyPaper() {

    return createElement(

      "article",

      {

        className: "notes-paper is-current",

        variables: {

          "--paper-background":

            "var(--paper-ivory, #FFF9E9)",

          "--paper-text":

            "var(--paper-ivory-text, var(--color-text))"

        }

      },

      createElement(

        "div",

        {

          className: "notes-empty-content"

        },

        createElement("h3", {

          className: "notes-empty-title",

          text: "Чистый лист"

        }),

        createElement("p", {

          className: "notes-empty-description",

          text: "Активных записок пока нет."

        }),

        createButton({

          text: "Новая записка",

          icon: "plus",

          className: "btn btn-secondary btn-sm",

          onClick: () => {

            void openNewNote();

          }

        }),

        createButton({

          text: "Все записки",

          className: "btn btn-ghost btn-sm",

          onClick: async () => {

            try {

              await onOpenNotes({

                mode: "browse",

                profileId: activeProfile(),

                source: "desktop-widget"

              });

            } catch (error) {

              onError(error);

            }

          }

        })

      )

    );

  }

  // ------------------------------------------------
  // Render paper stack
  // ------------------------------------------------

  function render() {

    if (destroyed) return;

    const widget = getWidget();

    element.dataset.noteCount =

      String(widget.total);

    if (!widget.note) {

      confirmation = null;

      replaceChildren(

        stack,

        createEmptyPaper()

      );

      return;

    }

    if (

      confirmation &&

      (

        confirmation.id !== widget.note.id ||

        confirmation.noteScope !==

          widget.note.profileId ||

        confirmation.profileId !== activeProfile()

      )

    ) {

      confirmation = null;

    }

    const papers = widget.stack;

    const background = papers

      .slice(1)

      .map((note, index) =>

        createBackgroundPaper(

          note,

          index + 1,

          papers.length

        )

      )

      .reverse();

    replaceChildren(

      stack,

      background,

      createCurrentPaper(

        widget.note,

        widget

      )

    );

  }

  // ------------------------------------------------
  // Keyboard navigation
  // ------------------------------------------------

  function handleKeyboard(event) {

    if (

      busy ||

      confirmation ||

      event.isComposing

    ) return;

    if (!event.altKey) return;

    if (

      !["ArrowLeft", "ArrowRight"]

        .includes(event.key)

    ) return;

    event.preventDefault();

    moveNote(

      event.key === "ArrowLeft"

        ? -1

        : 1

    );

    stack.querySelector(

      ".note-content"

    )?.focus();

  }

  element.addEventListener(

    "keydown",

    handleKeyboard

  );

  cleanup.add(

    onEscape(event => {

      if (!confirmation) return;

      if (

        !element.contains(document.activeElement)

      ) return;

      event.preventDefault();

      cancelDelete();

    })

  );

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

      ![

        activeProfile(),

        "shared",

        "all",

        "system"

      ].includes(detail.profileId)

    ) {

      return;

    }

    render();

  }

  subscribe(

    EVENTS.PROFILE_CHANGED,

    () => {

      confirmation = null;

      render();

    }

  );

  subscribe(

    EVENTS.NOTES_CHANGED,

    renderForProfile

  );

  subscribe(

    EVENTS.NOTE_QUEUE_CHANGED,

    renderForProfile

  );

  subscribe(

    EVENTS.NOTE_SELECTED,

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

    TIME_EVENTS.DATE_CHANGED,

    render

  );

  subscribe(

    TIME_EVENTS.TIMEZONE_CHANGED,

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

    if (destroyed) return;

    destroyed = true;

    confirmation = null;

    cleanup.clear();

    element.remove();

  }

  // ------------------------------------------------
  // Public controller
  // ------------------------------------------------

  return Object.freeze({

    element,

    render,

    moveNote,

    resetNotePosition,

    openNote,

    openNewNote,

    destroy

  });

}

export default createNotesWidget;
