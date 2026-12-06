
// ==================================================
// DUAL. — Upcoming Event Ticket
// ==================================================

import {
  getActiveProfileId
} from "../../core/profiles.js";

import {
  calendarManager as calendar
} from "../../core/calendar.js";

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
  createCleanupGroup
} from "../dom.js";

// --------------------------------------------------
// Configuration
// --------------------------------------------------

const MONTHS = Object.freeze([

  "января",
  "февраля",
  "марта",
  "апреля",
  "мая",
  "июня",
  "июля",
  "августа",
  "сентября",
  "октября",
  "ноября",
  "декабря"

]);

// --------------------------------------------------
// Date formatting
// --------------------------------------------------

function getDateParts(date) {

  if (

    typeof date !== "string" ||

    !/^\d{4}-\d{2}-\d{2}$/.test(date)

  ) {

    return null;

  }

  const [year, month, day] =

    date.split("-").map(Number);

  if (month < 1 || month > 12) {

    return null;

  }

  return {

    year,

    month,

    day,

    monthName: MONTHS[month - 1]

  };

}

function formatShortDate(date) {

  const parts = getDateParts(date);

  if (!parts) return "";

  return `${parts.day} ${parts.monthName}`;

}

// --------------------------------------------------
// Time formatting
// --------------------------------------------------

function formatTimeRange(start, end) {

  if (!start) return "";

  if (!end || start === end) {

    return start;

  }

  return `${start}–${end}`;

}

// --------------------------------------------------
// Ticket widget controller
// --------------------------------------------------

export function createTicketWidget({

  onOpenCalendar = () => {},

  onError = error => console.error(error)

} = {}) {

  const cleanup = createCleanupGroup();

  let destroyed = false;

  // ------------------------------------------------
  // Root element
  // ------------------------------------------------

  const element = createElement("section", {

    className: "ticket-widget desktop-widget",

    attributes: {

      "aria-label": "Ближайшее событие"

    }

  });

  // ------------------------------------------------
  // State helpers
  // ------------------------------------------------

  function activeProfile() {

    return getActiveProfileId();

  }

  function getTicket() {

    return calendar.getUpcomingTicket(

      activeProfile()

    );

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
  // Open selected event
  // ------------------------------------------------

  async function openEvent() {

    if (destroyed) return;

    const profileId = activeProfile();

    const ticket = calendar.getUpcomingTicket(

      profileId

    );

    if (!ticket.event) return;

    try {

      const selection = calendar.selectUpcomingEvent(

        profileId

      );

      await onOpenCalendar({

        mode: "event",

        profileId,

        eventId: ticket.event.eventId,

        eventScope: ticket.event.profileId,

        occurrenceDate:

          ticket.event.sourceStartDate,

        date:

          selection?.date ||

          ticket.event.localStartDate,

        source: "upcoming-ticket"

      });

    } catch (error) {

      onError(error);

    }

  }

  // ------------------------------------------------
  // Open calendar without selected event
  // ------------------------------------------------

  async function openCalendar({

    mode = "browse"

  } = {}) {

    if (destroyed) return;

    const profileId = activeProfile();

    const date = calendar.getToday();

    try {

      calendar.selectDate(date, {

        profileId,

        source: "upcoming-ticket"

      });

      await onOpenCalendar({

        mode,

        profileId,

        date,

        source: "upcoming-ticket"

      });

    } catch (error) {

      onError(error);

    }

  }

  // ------------------------------------------------
  // Ticket navigation
  // ------------------------------------------------

  function moveTicket(amount) {

    perform(() => {

      calendar.moveUpcomingTicket(

        amount,

        activeProfile()

      );

    });

  }

  function resetTicket() {

    perform(() => {

      calendar.resetUpcomingTicket(

        activeProfile()

      );
      
    });

  }

  // ------------------------------------------------
  // Date stub
  // ------------------------------------------------

  function createStub(event, display) {

    const date =

      display?.primaryDate ||

      event.localStartDate ||

      event.startDate;

    const parts = getDateParts(date);

    const stub = createElement(

      "button",

      {

        className: "ticket-stub",

        attributes: {

          type: "button",

          title: "Вернуться к ближайшему событию",

          "aria-label":

            "Вернуться к ближайшему событию"

        },

        style: {

          border: "0",

          cursor: "pointer",

          width: "100%"

        },

        on: {

          click: resetTicket

        }

      },

      createElement("span", {

        className: "ticket-day",

        text: parts?.day ?? "—"

      }),

      createElement("span", {

        className: "ticket-month",

        text: parts?.monthName || ""

      }),

      createElement("span", {

        className: "ticket-year",

        text: parts?.year ?? ""

      })

    );

    return stub;

  }

  // ------------------------------------------------
  // Ticket cutouts
  // ------------------------------------------------

  function createCutout(position) {

    return createElement("span", {

      className:

        `ticket-cutout ticket-cutout-${position}`,

      attributes: {

        "aria-hidden": "true"

      }

    });

  }

  // ------------------------------------------------
  // Countdown
  // ------------------------------------------------

  function createCountdown(event) {

    const countdown = event.countdown ||

      calendar.getCountdown(

        event.localStartDate ||

          event.startDate,

        {

          endDate:

            event.localEndDate ||

            event.endDate

        }

      );

    return createElement("span", {

      className: [

        "ticket-countdown",

        countdown.status === "today" &&

          "is-today"

      ],

      text: countdown.label || ""

    });

  }

  // ------------------------------------------------
  // Event time
  // ------------------------------------------------

  function createEventTime(event, display) {

    if (event.allDay || !display) {

      return null;

    }

    if (event.timeResolutionError) {

      return createElement("span", {

        className: "ticket-time",

        text: "Уточнить время события"

      });

    }

    const primaryTime = formatTimeRange(

      display.primaryTime,

      display.primaryEndTime

    );

    const secondaryTime = formatTimeRange(

      display.secondaryTime,

      display.secondaryEndTime

    );

    if (!primaryTime && !secondaryTime) {

      return null;

    }

    const secondaryParts = [];

    if (

      display.secondaryDate &&

      display.secondaryDate !== display.primaryDate

    ) {

      secondaryParts.push(

        formatShortDate(

          display.secondaryDate

        )

      );

    }

    if (secondaryTime) {

      secondaryParts.push(secondaryTime);

    }

    if (display.secondaryTimeZoneLabel) {

      secondaryParts.push(

        display.secondaryTimeZoneLabel

      );

    }

    return createElement(

      "span",

      {

        className: "ticket-time"

      },

      primaryTime

        ? createElement("span", {

            className: "ticket-time-primary",

            text: primaryTime,

            attributes: {

              title:

                display.primaryTimeZoneLabel ||

                "Местное время"

            }

          })

        : null,

      display.showSecondaryTime &&

        secondaryParts.length

        ? createElement("span", {

            className: "ticket-time-secondary",

            text: secondaryParts.join(" "),

            attributes: {

              title: "Исходное время события"

            }

          })

        : null

    );

  }

  // ------------------------------------------------
  // Event content
  // ------------------------------------------------

  function createEventContent(event, display) {

    return createElement(

      "button",

      {

        className: "ticket-open-button",

        attributes: {

          type: "button",

          title: event.title,

          "aria-label":

            `Открыть событие: ${event.title}`

        },

        on: {

          click: () => {

            void openEvent();

          }

        }

      },

      createElement("span", {

        className: "ticket-title",

        text: event.title

      }),

      createCountdown(event),

      createEventTime(event, display)

    );

  }

  // ------------------------------------------------
  // Ticket footer
  // ------------------------------------------------

  function createFooter(ticket) {

    const disabled = ticket.total <= 1;

    const previous = createIconButton(

      "chevron-left",

      "Предыдущее событие",

      () => moveTicket(-1),

      {

        className: "widget-icon-button",

        disabled

      }

    );

    const counter = createElement("span", {

      className: "widget-counter",

      text: `${ticket.position}/${ticket.total}`,

      attributes: {

        "aria-label":

          `Событие ${ticket.position} ` +

          `из ${ticket.total}`

      }

    });

    const next = createIconButton(

      "chevron-right",

      "Следующее событие",

      () => moveTicket(1),

      {

        className: "widget-icon-button",

        disabled

      }

    );

    return createElement(

      "footer",

      {

        className: "ticket-footer"

      },

      createElement(

        "div",

        {

          className: "widget-navigation"

        },

        previous,

        counter,

        next

      )

    );

  }

  // ------------------------------------------------
  // Empty ticket
  // ------------------------------------------------

  function createEmptyTicket() {

    return createElement(

      "div",

      {

        className: "ticket-empty-content"

      },

      createElement(

        "div",

        {},

        createElement("div", {

          className: "ticket-title",

          text: "Пока без планов"

        }),

        createElement("span", {

          className: "ticket-countdown",

          text: "Предстоящих событий нет."

        })

      ),

      createIconButton(

        "plus",

        "Создать событие",

        () => {

          void openCalendar({

            mode: "create"

          });

        },

        {

          className: "widget-icon-button"

        }

      )

    );

  }

  // ------------------------------------------------
  // Complete ticket rendering
  // ------------------------------------------------

  function render() {

    if (destroyed) return;

    const ticket = getTicket();

    const event = ticket.event;

    const empty = !event;

    const focused = element.contains(

      document.activeElement

    )

      ? document.activeElement.getAttribute(

          "aria-label"

        )

      : null;

    element.classList.toggle(

      "is-empty",

      empty

    );

    element.dataset.eventCount =

      String(ticket.total);

    if (empty) {

      delete element.dataset.eventId;

      replaceChildren(

        element,

        createEmptyTicket()

      );

      return;

    }

    element.dataset.eventId = event.eventId;

    const display =

      event.display ||

      calendar.getEventDisplay(event);

    const body = createElement(

      "div",

      {

        className: "ticket-body"

      },

      createEventContent(event, display),

      createFooter(ticket)

    );

    replaceChildren(

      element,

      createStub(event, display),

      body,

      createCutout("top"),

      createCutout("bottom")

    );

    if (focused) {

      const nextFocus = Array.from(

        element.querySelectorAll(

          "button:not([disabled])"

        )

      ).find(button =>

        button.getAttribute("aria-label") ===

          focused

      );

      nextFocus?.focus({

        preventScroll: true

      });

    }

  }

  // ------------------------------------------------
  // Keyboard navigation
  // ------------------------------------------------

  function handleKeyboard(event) {

    if (

      !event.altKey ||

      event.isComposing

    ) {

      return;

    }

    if (

      !["ArrowLeft", "ArrowRight"]

        .includes(event.key)

    ) {

      return;

    }

    event.preventDefault();

    moveTicket(

      event.key === "ArrowLeft"

        ? -1

        : 1

    );

  }

  element.addEventListener(

    "keydown",

    handleKeyboard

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

    render

  );


  subscribe(

    EVENTS.UPCOMING_EVENT_CHANGED,

    renderForProfile

  );

  subscribe(

    TIME_EVENTS.PROFILE_CLOCK_CHANGED,

    detail => {

      if (

        detail?.profileId !== activeProfile()

      ) {

        return;

      }

      const changes = detail.changes;

      if (

        !changes ||

        changes.initial ||

        changes.dateChanged ||

        changes.timezoneChanged

      ) {

        return;

      }

      if (

        changes.minuteChanged ||

        detail.force

      ) {

        render();

      }

    }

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

    cleanup.clear();

    element.remove();

  }

  // ------------------------------------------------
  // Public controller
  // ------------------------------------------------

  return Object.freeze({

    element,

    render,

    moveTicket,

    resetTicket,

    openEvent,

    openCalendar,

    destroy

  });

}

export default createTicketWidget;
