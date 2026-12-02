
// ==================================================
// DUAL. — Calendar Widget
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

const WEEKDAYS = Object.freeze([

  "Пн",
  "Вт",
  "Ср",
  "Чт",
  "Пт",
  "Сб",
  "Вс"

]);

const MONTHS = Object.freeze([

  "Январь",
  "Февраль",
  "Март",
  "Апрель",
  "Май",
  "Июнь",
  "Июль",
  "Август",
  "Сентябрь",
  "Октябрь",
  "Ноябрь",
  "Декабрь"

]);

const MAX_EVENT_DOTS = 3;

const LONG_PRESS_DURATION = 500;

// --------------------------------------------------
// Event color
// --------------------------------------------------

function getEventColor(value) {

  const semantic = [

    "primary",
    "accent",
    "secondary",
    "tertiary"

  ];

  if (semantic.includes(value)) {

    return `var(--color-${value})`;

  }

  if (

    typeof value === "string" &&

    /^#[0-9a-f]{6}$/i.test(value)

  ) {

    return value;

  }

  return "var(--color-accent)";

}

// --------------------------------------------------
// Date label
// --------------------------------------------------

function formatDateLabel(date) {

  const [year, month, day] =

    date.split("-").map(Number);

  return new Intl.DateTimeFormat(

    "ru-RU",

    {

      day: "numeric",

      month: "long",

      year: "numeric",

      weekday: "long",

      timeZone: "UTC"

    }

  ).format(

    new Date(

      Date.UTC(year, month - 1, day)

    )

  );

}

// --------------------------------------------------
// Calendar widget controller
// --------------------------------------------------

export function createCalendarWidget({

  onOpenCalendar = () => {},

  onError = error => console.error(error)

} = {}) {

  const cleanup = createCleanupGroup();

  let destroyed = false;

  let tooltipAnchor = null;

  let longPressTimer = null;

  let touchStart = null;

  let suppressClick = false;

  let suppressClickTimer = null;

  // ------------------------------------------------
  // State helpers
  // ------------------------------------------------

  function activeProfile() {

    return getActiveProfileId();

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
  // Month heading
  // ------------------------------------------------

  const monthName = createElement("span", {

    className: "calendar-month-name"

  });

  const yearLabel = createElement("span", {

    className: "calendar-year"

  });

  const monthButton = createElement(

    "button",

    {

      className: "calendar-month-button",

      attributes: {

        type: "button",

        title: "Вернуться к текущему месяцу",

        "aria-label":

          "Вернуться к текущему месяцу"

      },

      on: {

        click: () => {

          perform(() =>

            calendar.resetWidgetMonth(

              activeProfile()

            )

          );

        }

      }

    },

    monthName,

    yearLabel

  );

  // ------------------------------------------------
  // Month navigation
  // ------------------------------------------------

  function moveMonth(amount) {

    hideTooltip();

    perform(() =>

      calendar.moveWidgetMonth(

        amount,

        activeProfile()

      )

    );

  }

  const previousButton = createIconButton(

    "chevron-left",

    "Предыдущий месяц",

    () => moveMonth(-1),

    {

      className: "widget-icon-button"

    }

  );

  const nextButton = createIconButton(

    "chevron-right",

    "Следующий месяц",

    () => moveMonth(1),

    {

      className: "widget-icon-button"

    }

  );

  const navigation = createElement(

    "div",

    {

      className: "calendar-month-navigation"

    },

    previousButton,

    nextButton

  );

  const header = createElement(

    "header",

    {

      className: "calendar-widget-header"

    },

    monthButton,

    navigation

  );

  // ------------------------------------------------
  // Weekdays
  // ------------------------------------------------

  const weekdays = createElement(

    "div",

    {

      className: "calendar-weekdays",

      attributes: {

        "aria-hidden": "true"

      }

    },

    WEEKDAYS.map((day, index) =>

      createElement("span", {

        className: [

          "calendar-weekday",

          index >= 5 && "is-weekend"

        ],

        text: day

      })

    )

  );

  // ------------------------------------------------
  // Days grid
  // ------------------------------------------------

  const days = createElement("div", {

    className: "calendar-days",

    attributes: {

      role: "group",

      "aria-label": "Дни месяца"

    }

  });

  // ------------------------------------------------
  // Open calendar
  // ------------------------------------------------

  async function openCalendar(date) {

    const profileId = activeProfile();

    hideTooltip();

    try {

      calendar.selectDate(date, {

        profileId,

        source: "desktop-widget"

      });

      await onOpenCalendar({

        profileId,

        date,

        source: "desktop-widget"

      });

    } catch (error) {

      onError(error);

    }

  }

  function openDisplayedMonth() {

    const profileId = activeProfile();

    const current = calendar.getWidgetMonth(

      profileId

    );

    const today = calendar.getToday();

    const prefix =

      `${current.year}-` +

      `${String(current.month).padStart(2, "0")}`;

    const date = today.startsWith(prefix)

      ? today

      : `${prefix}-01`;

    void openCalendar(date);

  }

  const footer = createElement(

    "footer",

    {

      className: "calendar-widget-footer"

    },

    createButton({

      text: "Открыть календарь",

      className: "calendar-open-button",

      onClick: openDisplayedMonth

    })

  );

  // ------------------------------------------------
  // Root element
  // ------------------------------------------------

  const element = createElement(

    "section",

    {

      className: "calendar-widget desktop-widget",

      attributes: {

        "aria-label": "Календарь"

      }

    },

    header,

    weekdays,

    days,

    footer

  );

  // ------------------------------------------------
  // Event tooltip
  // ------------------------------------------------

  const tooltip = createElement("div", {

    id: "dual-calendar-event-tooltip",

    className: "calendar-event-tooltip",

    hidden: true,

    attributes: {

      role: "tooltip"

    }

  });

  function hideTooltip() {

    tooltip.hidden = true;

    if (tooltipAnchor) {

      tooltipAnchor.removeAttribute(

        "aria-describedby"

      );

    }

    tooltipAnchor = null;

  }

  function positionTooltip(anchor) {

    if (tooltip.hidden) return;

    const rect = anchor.getBoundingClientRect();

    const width = tooltip.offsetWidth;

    const height = tooltip.offsetHeight;

    const margin = 12;

    const gap = 8;

    let left =

      rect.left +

      rect.width / 2 -

      width / 2;

    left = Math.max(

      margin,

      Math.min(

        left,

        window.innerWidth - width - margin

      )

    );

    let top = rect.bottom + gap;

    if (

      top + height >

      window.innerHeight - margin

    ) {

      top = rect.top - height - gap;

    }

    top = Math.max(margin, top);

    tooltip.style.left = `${left}px`;

    tooltip.style.top = `${top}px`;

  }

  // ------------------------------------------------
  // Tooltip event rendering
  // ------------------------------------------------

  function createTooltipEvent(event) {

    const display = calendar.getEventDisplay(

      event

    );

    const timeLabel = display?.timeLabel || "";

    return createElement(

      "div",

      {

        className: "calendar-tooltip-event"

      },

      createElement("span", {

        className: "calendar-tooltip-event-dot",

        variables: {

          "--event-color":

            getEventColor(event.color)

        }

      }),

      createElement(

        "div",

        {},

        createElement("div", {

          text: event.title

        }),

        timeLabel

          ? createElement("div", {

              className: "calendar-tooltip-time",

              text: timeLabel

            })

          : null

      )

    );

  }

  function showTooltip(cell, anchor) {

    if (

      destroyed ||

      !cell.events?.length

    ) {

      return;

    }

    hideTooltip();

    if (!tooltip.isConnected) {

      document.body.append(tooltip);

    }

    tooltipAnchor = anchor;

    const visibleEvents = cell.events.slice(0, 6);

    const remaining =

      cell.events.length - visibleEvents.length;

    replaceChildren(

      tooltip,

      createElement("div", {

        className: "calendar-tooltip-date",

        text: formatDateLabel(cell.date)

      }),

      visibleEvents.map(createTooltipEvent),

      remaining > 0

        ? createElement("div", {

            className: "calendar-tooltip-time",

            text: `Ещё событий: ${remaining}`

          })

        : null

    );

    tooltip.hidden = false;

    anchor.setAttribute(

      "aria-describedby",

      tooltip.id

    );

    positionTooltip(anchor);

  }

  // ------------------------------------------------
  // Long press helpers
  // ------------------------------------------------

  function clearLongPress() {

    if (longPressTimer !== null) {

      clearTimeout(longPressTimer);

    }

    longPressTimer = null;

    touchStart = null;

  }

  function resetClickSuppression() {

    clearTimeout(suppressClickTimer);

    suppressClickTimer = null;

    suppressClick = false;

  }

  function scheduleClickReset() {

    clearTimeout(suppressClickTimer);

    suppressClickTimer = setTimeout(

      resetClickSuppression,

      700

    );

  }

  // ------------------------------------------------
  // Event indicators
  // ------------------------------------------------

  function createEventDots(cell) {

    const events = cell.events || [];

    if (!events.length) {

      return null;

    }

    const visible = events.slice(

      0,

      MAX_EVENT_DOTS

    );

    return createElement(

      "span",

      {

        className: "calendar-event-dots",

        attributes: {

          "aria-hidden": "true"

        }

      },

      visible.map(event =>

        createElement("span", {

          className: "calendar-event-dot",

          variables: {

            "--event-color":

              getEventColor(event.color)

          }

        })

      ),

      events.length > MAX_EVENT_DOTS

        ? createElement("span", {

            className: "calendar-event-overflow",

            text: "+"

          })

        : null

    );

  }

  // ------------------------------------------------
  // Calendar day
  // ------------------------------------------------

  function createDay(cell, selectedDate) {

    const selected =

      selectedDate === cell.date;

    const eventCount =

      cell.events?.length || 0;

    const label = [

      formatDateLabel(cell.date),

      cell.isToday ? "Сегодня" : null,

      eventCount > 0

        ? `Событий: ${eventCount}`

        : null

    ].filter(Boolean).join(". ");

    const button = createElement(

      "button",

      {

        className: [

          "calendar-day",

          cell.isToday && "is-today",

          cell.isWeekend && "is-weekend",

          !cell.isCurrentMonth &&

            "is-outside-month",

          selected && "is-selected",

          eventCount > 0 && "has-events"

        ],

        attributes: {

          type: "button",

          "aria-label": label,

          "aria-current":

            cell.isToday ? "date" : null,

          "aria-pressed": selected

        },

        dataset: {

          date: cell.date

        },

        on: {

          click: event => {

            if (suppressClick) {

              event.preventDefault();

              resetClickSuppression();

              return;

            }

            void openCalendar(cell.date);

          }

        }

      },

      createElement("span", {

        className: "calendar-day-number",

        text: cell.day

      }),

      createEventDots(cell)

    );

    // ----------------------------------------------
    // Mouse and keyboard tooltips
    // ----------------------------------------------

    if (eventCount > 0) {

      button.addEventListener(

        "pointerenter",

        event => {

          if (event.pointerType === "mouse") {

            showTooltip(cell, button);

          }

        }

      );

      button.addEventListener(

        "pointerleave",

        event => {

          if (

            event.pointerType === "mouse" &&

            !button.matches(":focus-visible")

          ) {

            hideTooltip();

          }

        }

      );

      button.addEventListener(

        "focus",

        () => {

          if (button.matches(":focus-visible")) {

            showTooltip(cell, button);

          }

        }

      );

      button.addEventListener(

        "blur",

        hideTooltip

      );

      // --------------------------------------------
      // Touch long press
      // --------------------------------------------

      button.addEventListener(

        "pointerdown",

        event => {

          if (

            event.pointerType !== "touch" &&

            event.pointerType !== "pen"

          ) return;

          clearLongPress();

          resetClickSuppression();

          hideTooltip();

          touchStart = {

            x: event.clientX,

            y: event.clientY,

            pointerId: event.pointerId

          };

          longPressTimer = setTimeout(() => {

            suppressClick = true;

            showTooltip(cell, button);

          }, LONG_PRESS_DURATION);

        }

      );

      button.addEventListener(

        "pointermove",

        event => {

          if (

            !touchStart ||

            event.pointerId !== touchStart.pointerId

          ) return;

          const distance = Math.hypot(

            event.clientX - touchStart.x,

            event.clientY - touchStart.y

          );

          if (distance > 10) {

            clearLongPress();

            hideTooltip();

          }

        }

      );

      button.addEventListener(

        "pointerup",

        () => {

          clearLongPress();

          if (suppressClick) {

            scheduleClickReset();

          }

        }

      );

      button.addEventListener(

        "pointercancel",

        () => {

          clearLongPress();

          resetClickSuppression();

          hideTooltip();

        }

      );

      button.addEventListener(

        "contextmenu",

        event => {

          if (touchStart || suppressClick) {

            event.preventDefault();

          }

        }

      );

    }

    return button;

  }

  // ------------------------------------------------
  // Keyboard calendar navigation
  // ------------------------------------------------

  function focusDate(date) {

    const target = Array.from(

      days.querySelectorAll("[data-date]")

    ).find(button =>

      button.dataset.date === date

    );

    target?.focus();

    return Boolean(target);

  }

  function handleDayKeyboard(event) {

    const button = event.target.closest(

      ".calendar-day"

    );

    if (!button) return;

    const offsets = {

      ArrowLeft: -1,

      ArrowRight: 1,

      ArrowUp: -7,

      ArrowDown: 7

    };

    if (!Object.hasOwn(offsets, event.key)) {

      return;

    }

    event.preventDefault();

    const date = calendar.addDays(

      button.dataset.date,

      offsets[event.key]

    );

    if (focusDate(date)) return;

    const [year, month] =

      date.split("-").map(Number);

    perform(() => {

      calendar.setWidgetMonth(

        year,

        month,

        activeProfile()

      );

      render();

      focusDate(date);

    });

  }

  days.addEventListener(

    "keydown",

    handleDayKeyboard

  );

  // ------------------------------------------------
  // Render calendar
  // ------------------------------------------------

  function render() {

    if (destroyed) return;

    hideTooltip();

    clearLongPress();

    const profileId = activeProfile();

    const current = calendar.getWidgetMonth(

      profileId

    );

    const grid = calendar.getWidgetGrid(

      profileId

    );

    const selection = calendar.getSelection(

      profileId

    );

    const focusedDate =

      days.contains(document.activeElement)

        ? document.activeElement.dataset.date

        : null;

    monthName.textContent =

      MONTHS[current.month - 1];

    yearLabel.textContent =

      String(current.year);

    days.setAttribute(

      "aria-label",

      `${MONTHS[current.month - 1]} ${current.year}`

    );

    const cells = grid.weeks.flat();

    replaceChildren(

      days,

      cells.map(cell =>

        createDay(

          cell,

          selection?.date

        )

      )

    );

    if (focusedDate) {

      focusDate(focusedDate);

    }

  }

  // ------------------------------------------------
  // Tooltip outside interaction
  // ------------------------------------------------

  function handleOutsidePointer(event) {

    if (!tooltipAnchor) return;

    if (

      !tooltipAnchor.contains(event.target)

    ) {

      hideTooltip();

    }

  }

  function handleEscape(event) {

    if (

      event.key === "Escape" &&

      !tooltip.hidden

    ) {

      event.preventDefault();

      hideTooltip();

    }

  }

  document.addEventListener(

    "pointerdown",

    handleOutsidePointer

  );

  document.addEventListener(

    "keydown",

    handleEscape

  );

  window.addEventListener(

    "resize",

    hideTooltip

  );

  window.addEventListener(

    "scroll",

    hideTooltip,

    true

  );

  cleanup.add(() => {

    document.removeEventListener(

      "pointerdown",

      handleOutsidePointer

    );

    document.removeEventListener(

      "keydown",

      handleEscape

    );

    window.removeEventListener(

      "resize",

      hideTooltip

    );

    window.removeEventListener(

      "scroll",

      hideTooltip,

      true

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

    EVENTS.CALENDAR_CHANGED,

    renderForProfile

  );

  subscribe(

    EVENTS.CALENDAR_MONTH_CHANGED,

    renderForProfile

  );

  subscribe(

    EVENTS.CALENDAR_DATE_SELECTED,

    renderForProfile

  );

  subscribe(

    EVENTS.CALENDAR_EVENT_SELECTED,

    renderForProfile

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

    clearLongPress();

    resetClickSuppression();

    hideTooltip();

    cleanup.clear();

    tooltip.remove();

    element.remove();

  }

  // ------------------------------------------------
  // Public controller
  // ------------------------------------------------

  return Object.freeze({

    element,

    render,

    moveMonth,

    openCalendar,

    openDisplayedMonth,

    hideTooltip,

    destroy

  });

}

export default createCalendarWidget;
