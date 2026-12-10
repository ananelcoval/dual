
// ==================================================
// DUAL. — Application Library
// ==================================================

import profiles from "../core/profiles.js";
import registry from "../core/registry.js";

import applicationAppearance
  from "../core/application-appearance.js";
import desktop, {
  DESKTOP_CONFIG
} from "../core/desktop.js";

import {
  EVENTS,
  on
} from "../core/events.js";

import {
  createElement,
  createIcon,
  createIconButton,
  createButton,
  createApplicationIcon,
  applyApplicationColors,
  replaceChildren,
  createCleanupGroup,
  onEscape
} from "./dom.js";

// --------------------------------------------------
// Configuration
// --------------------------------------------------

const SYSTEM_IDS = new Set([
  "settings",
  "launcher",
  "command-center",
  "app-library",
  "quick-search"
]);

const CATEGORY_LABELS = Object.freeze({
  system: "Система",
  business: "Магазины",
  productivity: "Продуктивность",
  utilities: "Инструменты",
  home: "Дом",
  personal: "Личное",
  hogwarts: "Хогвартс",
  media: "Медиа",
  other: "Прочее"
});

const MODES = Object.freeze({
  BROWSE: "browse",
  PIN: "pin",
  DOCK: "dock"
});

const KINDS = Object.freeze({
  ALL: "all",
  APPLICATION: "application",
  TOOL: "tool"
});

// --------------------------------------------------
// Application classification
// --------------------------------------------------

function getApplicationKind(app) {
  return app.desktop?.kind === "tool"
    ? KINDS.TOOL
    : KINDS.APPLICATION;
}

function isTool(app) {
  return getApplicationKind(app) === KINDS.TOOL;
}

function getKindLabel(app) {
  return isTool(app)
    ? "Инструмент"
    : "Приложение";
}

function getCategoryLabel(value) {
  return CATEGORY_LABELS[value]
    || value
    || "Прочее";
}

function getGroupDisplayName(group) {
  if (!group) return "—";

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

// ==================================================
// Application library controller
// ==================================================

export function createAppLibrary({

  onOpenApplication = () => {},

  onError = error => console.error(error)

} = {}) {

  const cleanup = createCleanupGroup();

  let opened = false;
  let destroyed = false;
  let busy = false;

  let previousFocus = null;
  let sessionRevision = 0;

  let mode = MODES.BROWSE;
  let profileId = null;
  let groupId = null;

  let category = "all";
  let kind = KINDS.ALL;

  // ------------------------------------------------
  // Header
  // ------------------------------------------------

  const title = createElement("h2", {
    className: "app-library-title",
    text: "Библиотека приложений"
  });

  const description = createElement("p", {
    className: "app-library-description"
  });

  const closeButton = createIconButton(
    "close",
    "Закрыть библиотеку",
    () => close(),
    {
      className: "widget-icon-button"
    }
  );

  const header = createElement(
    "header",
    {
      className: "app-library-header"
    },
    createElement(
      "div",
      {
        className: "app-library-heading"
      },
      title,
      description
    ),
    closeButton
  );

  // ------------------------------------------------
  // Search
  // ------------------------------------------------

  const input = createElement("input", {
    className: "app-library-search-input",
    attributes: {
      type: "search",
      placeholder: "Найти приложение…",
      autocomplete: "off",
      "aria-label": "Поиск приложений"
    }
  });

  const searchContainer = createElement(
    "div",
    {
      className: "app-library-search"
    },
    createIcon("search", { size: 18 }),
    input
  );

  // ------------------------------------------------
  // Filters
  // ------------------------------------------------

  const kindFilters = createElement("div", {
    className: "app-library-categories",
    attributes: {
      "aria-label": "Тип ярлыка"
    }
  });

  const categories = createElement("div", {
    className: "app-library-categories",
    attributes: {
      "aria-label": "Категории приложений"
    }
  });

  const applicationGrid = createElement("div", {
    className: "app-library-grid",
    attributes: {
      "aria-label": "Доступные приложения"
    }
  });

  const status = createElement("div", {
    className: "app-library-status",
    hidden: true,
    attributes: {
      role: "status",
      "aria-live": "polite"
    }
  });

  const count = createElement("span", {
    className: "app-library-count"
  });

  // ------------------------------------------------
  // Footer
  // ------------------------------------------------

  const footerButton = createButton({
    text: "Закрыть",
    className: "btn btn-secondary btn-sm",
    onClick: () => close()
  });

  const footer = createElement(
    "footer",
    {
      className: "app-library-footer"
    },
    count,
    footerButton
  );

  // ------------------------------------------------
  // Root
  // ------------------------------------------------

  const panel = createElement(
    "section",
    {
      className: "app-library-panel",
      attributes: {
        role: "dialog",
        "aria-modal": "true",
        "aria-label": "Библиотека приложений"
      }
    },
    header,
    searchContainer,
    kindFilters,
    categories,
    status,
    applicationGrid,
    footer
  );

  const element = createElement(
    "div",
    {
      id: "dual-app-library",
      className: "app-library-overlay",
      hidden: true
    },
    panel
  );

  // ------------------------------------------------
  // Session helpers
  // ------------------------------------------------

  function isCurrentSession(revision) {
    return (
      opened &&
      !destroyed &&
      revision === sessionRevision &&
      profileId === profiles.getActiveId()
    );
  }

  function canModifyDesktop() {
    return (
      opened &&
      !destroyed &&
      profileId === profiles.getActiveId() &&
      desktop.isEditing(profileId)
    );
  }

  function setStatus(message = "", error = false) {
    status.textContent = message;
    status.hidden = !message;
    status.classList.toggle("is-error", error);
  }

  // ------------------------------------------------
  // Group lookup
  // ------------------------------------------------

  function getTargetGroup() {
    if (!profileId || !groupId) return null;

    return desktop.getGroups(profileId)
      .find(group => group.id === groupId)
      || null;
  }

  // ------------------------------------------------
  // Application availability
  // ------------------------------------------------

  function getAvailableApplications() {
    if (!profileId) return [];

    return registry.getAppsForProfile(
      profileId,
      {
        includePlanned: false,
        includeDevelopment: false
      }
    ).filter(app => {

      if (!registry.canOpenApp(
        app.id,
        profileId
      )) {
        return false;
      }

      if (
        mode !== MODES.BROWSE &&
        SYSTEM_IDS.has(app.id)
      ) {
        return false;
      }

      // Ordinary desktop groups accept applications.
      // Tools have their own unified desktop section.

      if (
        mode === MODES.PIN &&
        isTool(app)
      ) {
        return false;
      }

      return true;
    });
  }

  function getKindFilteredApplications() {
    const available = getAvailableApplications();

    if (kind === KINDS.ALL) {
      return available;
    }

    return available.filter(
      app => getApplicationKind(app) === kind
    );
  }

  // ------------------------------------------------
  // Search and category filtering
  // ------------------------------------------------

  function getFilteredApplications() {
    const query = input.value.trim();

    const available =
      getKindFilteredApplications();

    let result = available;

    if (query) {

      const matches = registry.searchApps(
        query,
        {
          profileId,
          includePlanned: false,
          includeDevelopment: false
        }
      );

      const allowed = new Set(
        available.map(app => app.id)
      );

      result = matches.filter(
        app => allowed.has(app.id)
      );
    }

    if (category !== "all") {
      result = result.filter(
        app => (
          app.category || "other"
        ) === category
      );
    }

    return result;
  }

  // ------------------------------------------------
  // Focus helpers
  // ------------------------------------------------

  function focusFilter(container, property, value) {
    Array.from(
      container.querySelectorAll("button")
    ).find(button =>
      button.dataset[property] === value
    )?.focus({
      preventScroll: true
    });
  }

  function focusApplication(appId) {
    const item = Array.from(
      applicationGrid.querySelectorAll(
        "[data-app-id]"
      )
    ).find(node =>
      node.dataset.appId === appId &&
      !node.disabled
    );

    if (item) {
      item.focus({
        preventScroll: true
      });
      return;
    }

    input.focus({
      preventScroll: true
    });
  }

  // ------------------------------------------------
  // Kind filters
  // ------------------------------------------------

  function renderKindFilters() {

    if (mode === MODES.PIN) {
      kind = KINDS.APPLICATION;
      replaceChildren(kindFilters);
      kindFilters.hidden = true;
      return;
    }

    const available =
      getAvailableApplications();

    const availableKinds = new Set(
      available.map(getApplicationKind)
    );

    const options = [
      {
        id: KINDS.ALL,
        label: "Все"
      }
    ];

    if (
      availableKinds.has(KINDS.APPLICATION)
    ) {
      options.push({
        id: KINDS.APPLICATION,
        label: "Приложения"
      });
    }

    if (
      availableKinds.has(KINDS.TOOL)
    ) {
      options.push({
        id: KINDS.TOOL,
        label: "Инструменты"
      });
    }

    if (
      !options.some(item => item.id === kind)
    ) {
      kind = KINDS.ALL;
    }

    replaceChildren(
      kindFilters,
      options.map(option =>
        createButton({
          text: option.label,
          className: [
            "app-library-category",
            kind === option.id && "is-active"
          ],
          attributes: {
            "aria-pressed": kind === option.id
          },
          dataset: {
            kind: option.id
          },
          disabled: busy,
          onClick: () => {

            kind = option.id;
            category = "all";

            setStatus();

            renderKindFilters();
            renderCategories();
            renderApplications();

            focusFilter(
              kindFilters,
              "kind",
              option.id
            );
          }
        })
      )
    );

    kindFilters.hidden =
      availableKinds.size < 2;
  }

  // ------------------------------------------------
  // Category filters
  // ------------------------------------------------

  function renderCategories() {

    const available =
      getKindFilteredApplications();

    const ids = [
      "all",
      ...new Set(
        available.map(
          app => app.category || "other"
        )
      )
    ];

    if (!ids.includes(category)) {
      category = "all";
    }

    replaceChildren(
      categories,
      ids.map(id =>
        createButton({
          text: id === "all"
            ? "Все категории"
            : getCategoryLabel(id),
          className: [
            "app-library-category",
            category === id && "is-active"
          ],
          attributes: {
            "aria-pressed": category === id
          },
          dataset: {
            category: id
          },
          disabled: busy,
          onClick: () => {

            category = id;

            setStatus();

            renderCategories();
            renderApplications();

            focusFilter(
              categories,
              "category",
              id
            );
          }
        })
      )
    );

    categories.hidden = ids.length <= 1;
  }

  // ------------------------------------------------
  // Application placement
  // ------------------------------------------------

  function getPlacement(appId) {

    const group = desktop.getGroups(profileId)
      .find(item =>
        item.appIds.includes(appId)
      ) || null;

    return {
      group,
      inTargetGroup: Boolean(
        group && group.id === groupId
      ),
      inDock: desktop.isAppInDock(
        appId,
        profileId
      )
    };
  }

  // ------------------------------------------------
  // Capacity checks
  // ------------------------------------------------

  function isTargetGroupFull() {
    const target = getTargetGroup();

    return (
      !target ||
      target.appIds.length >=
        DESKTOP_CONFIG.maxAppsPerGroup
    );
  }

  function isDockFull() {
    return (
      desktop.getDock(profileId).length >=
        DESKTOP_CONFIG.maxDockApps
    );
  }

  // ------------------------------------------------
  // Application status
  // ------------------------------------------------

  function getApplicationStatus(app) {

    const placement = getPlacement(app.id);

    if (mode === MODES.DOCK) {

      if (placement.inDock) {
        return {
          selected: true,
          disabled: true,
          label: "В Dock"
        };
      }

      const full = isDockFull();

      return {
        selected: false,
        disabled: full || busy,
        label: full
          ? "Dock заполнен"
          : "Закрепить"
      };
    }

    if (mode === MODES.PIN) {

      if (placement.inTargetGroup) {
        return {
          selected: true,
          disabled: true,
          label: "В этой группе"
        };
      }

      const full = isTargetGroupFull();

      return {
        selected: false,
        disabled: full || busy,
        label: full
          ? "Группа заполнена"
          : placement.group
            ? `Из группы «${
                getGroupDisplayName(
                  placement.group
                )
              }»`
            : "Добавить"
      };
    }

    return {
      selected: false,
      disabled: busy,
      label: isTool(app)
        ? "Инструмент"
        : getCategoryLabel(app.category)
    };
  }

  // ------------------------------------------------
  // Application selection
  // ------------------------------------------------

  async function activateApplication(app) {

    if (busy || destroyed) return;

    if (
      !opened ||
      profileId !== profiles.getActiveId()
    ) {
      close({
        restoreFocus: false
      });
      return;
    }

    const revision = sessionRevision;
    const selectedProfile = profileId;
    const selectedMode = mode;
    const selectedGroup = groupId;

    try {

      // Resolve fresh metadata instead of trusting
      // the state of a previously rendered card.

      const currentApp =
        getAvailableApplications().find(
          item => item.id === app.id
        );

      if (!currentApp) {
        throw new Error(
          "Приложение недоступно."
        );
      }

      if (selectedMode === MODES.BROWSE) {

        close({
          restoreFocus: false
        });

        await onOpenApplication(
          currentApp.id
        );

        return;
      }

      if (!canModifyDesktop()) {
        throw new Error(
          "Режим редактирования завершён."
        );
      }

      if (SYSTEM_IDS.has(currentApp.id)) {
        throw new Error(
          "Системное приложение нельзя закрепить здесь."
        );
      }

      busy = true;

      let message = "";

      if (selectedMode === MODES.PIN) {

        if (isTool(currentApp)) {
          throw new Error(
            "Добавляйте инструменты через раздел «Инструменты»."
          );
        }

        const target = getTargetGroup();

        if (!target) {
          throw new Error(
            "Выбранная группа больше не существует."
          );
        }

        const placement =
          getPlacement(currentApp.id);

        if (placement.inTargetGroup) {
          return;
        }

        if (isTargetGroupFull()) {
          throw new Error(
            "Группа заполнена."
          );
        }

        if (placement.group) {

          desktop.moveApp(
            currentApp.id,
            selectedGroup,
            target.appIds.length,
            selectedProfile
          );

        } else {

          desktop.pinApp(
            currentApp.id,
            selectedGroup,
            {
              profileId: selectedProfile
            }
          );
        }

        message =
          `${currentApp.name}: добавлено в группу ` +
          `«${getGroupDisplayName(target)}».`;
      }

      if (selectedMode === MODES.DOCK) {

        if (
          desktop.isAppInDock(
            currentApp.id,
            selectedProfile
          )
        ) {
          return;
        }

        if (isDockFull()) {
          throw new Error(
            "Dock заполнен."
          );
        }

        desktop.pinDockApp(
          currentApp.id,
          {
            profileId: selectedProfile
          }
        );

        message =
          `${currentApp.name}: закреплено в Dock.`;
      }

      if (isCurrentSession(revision)) {
        setStatus(message);
      }

    } catch (error) {

      onError(error);

      if (isCurrentSession(revision)) {
        setStatus(
          error?.message ||
            "Не удалось выполнить действие.",
          true
        );
      }

    } finally {

      if (isCurrentSession(revision)) {

        busy = false;

        render();

        input.focus({
          preventScroll: true
        });

      }
    }
  }

  // ------------------------------------------------
  // Application card
  // ------------------------------------------------

  function createApplicationCard(app) {

    const state =
      getApplicationStatus(app);

    const icon = createApplicationIcon(
      app,
      {
        className: "app-library-icon",
        size: 26,
        profileId
      }
    );

    const indicator = mode !== MODES.BROWSE
      ? createElement(
          "span",
          {
            className: [
              "app-library-indicator",
              state.selected && "is-selected"
            ]
          },
          createIcon(
            state.selected
              ? "check"
              : "plus",
            { size: 12 }
          )
        )
      : null;

    return createElement(
      "button",
      {
        className: [
          "app-library-item",
          isTool(app) && "is-tool",
          state.selected && "is-selected"
        ],
        attributes: {
          type: "button",
          disabled: state.disabled,
          title: [
            app.name,
            getKindLabel(app),
            app.description,
            state.label
          ].filter(Boolean).join(" — "),
          "aria-label":
            `${app.name}: ${state.label}`
        },
        dataset: {
          appId: app.id,
          kind: getApplicationKind(app)
        },
        on: {
          click: () => {
            void activateApplication(app);
          }
        }
      },
      createElement(
        "span",
        {
          className: "app-library-icon-wrapper"
        },
        icon,
        indicator
      ),
      createElement("span", {
        className: "app-library-item-name",
        text: app.shortName || app.name
      }),
      createElement("span", {
        className: "app-library-item-status",
        text: state.label
      })
    );
  }

  // ------------------------------------------------
  // Empty state
  // ------------------------------------------------

  function createEmptyState() {

    const available =
      getAvailableApplications();

    const hasFilters = Boolean(
      input.value.trim() ||
      category !== "all" ||
      (
        mode !== MODES.PIN &&
        kind !== KINDS.ALL
      )
    );

    let heading = "Приложения не найдены";
    let message = "Измените запрос или категорию.";

    if (!available.length) {

      heading = "Нет доступных приложений";

      message = mode === MODES.PIN
        ? "В этом пространстве пока нет приложений для добавления."
        : "Приложения появятся здесь после подключения.";

    } else if (kind === KINDS.TOOL) {

      heading = "Инструменты не найдены";

    }

    return createElement(
      "div",
      {
        className: "app-library-empty"
      },
      createIcon("grid", {
        size: 30
      }),
      createElement("h3", {
        text: heading
      }),
      createElement("p", {
        text: message
      }),
      hasFilters
        ? createButton({
            text: "Сбросить фильтры",
            className:
              "btn btn-secondary btn-sm",
            onClick: () => {

              input.value = "";
              category = "all";

              kind = mode === MODES.PIN
                ? KINDS.APPLICATION
                : KINDS.ALL;

              setStatus();
              render();
              input.focus();

            }
          })
        : null
    );
  }

  // ------------------------------------------------
  // Render applications
  // ------------------------------------------------

  function renderApplications() {

    const applications =
      getFilteredApplications();

    replaceChildren(
      applicationGrid,
      applications.length
        ? applications.map(
            createApplicationCard
          )
        : createEmptyState()
    );

    const applicationCount =
      applications.filter(
        app => !isTool(app)
      ).length;

    const toolCount =
      applications.length -
      applicationCount;

    if (mode === MODES.PIN) {

      const target = getTargetGroup();

      count.textContent =
        `Приложений: ${applicationCount}` +
        (
          target
            ? ` · В группе: ${target.appIds.length}/${
                DESKTOP_CONFIG.maxAppsPerGroup
              }`
            : ""
        );

      return;
    }

    if (mode === MODES.DOCK) {

      count.textContent =
        `В Dock: ${
          desktop.getDock(profileId).length
        }/${DESKTOP_CONFIG.maxDockApps}`;

      return;
    }

    count.textContent =
      `Приложений: ${applicationCount}` +
      (
        toolCount
          ? ` · Инструментов: ${toolCount}`
          : ""
      );
  }

  // ------------------------------------------------
  // Header rendering
  // ------------------------------------------------

  function renderHeader() {

    if (mode === MODES.PIN) {

      const group = getTargetGroup();

      title.textContent =
        "Добавить приложения";

      description.textContent =
        `Группа: ${getGroupDisplayName(group)}`;

      input.placeholder =
        "Найти приложение…";

    } else if (mode === MODES.DOCK) {

      title.textContent =
        "Настроить Dock";

      description.textContent =
        "Выберите приложения и инструменты для закрепления.";

      input.placeholder =
        "Найти ярлык…";

    } else {

      title.textContent =
        "Библиотека приложений";

      description.textContent =
        `Пространство: ${profileId}.`;

      input.placeholder =
        "Найти приложение или инструмент…";
    }

    panel.setAttribute(
      "aria-label",
      title.textContent
    );

    const footerLabel =
      mode === MODES.BROWSE
        ? "Закрыть"
        : "Готово";

    const label =
      footerButton.querySelector("span");

    if (label) {
      label.textContent = footerLabel;
    } else {
      footerButton.textContent =
        footerLabel;
    }

    input.disabled = busy;
  }

  // ------------------------------------------------
  // Complete render
  // ------------------------------------------------

  function render() {

    if (!opened || destroyed) return;

    renderHeader();
    renderKindFilters();
    renderCategories();
    renderApplications();

  }

  // ------------------------------------------------
  // Open library
  // ------------------------------------------------

  function open(options = {}) {

    if (destroyed) return;

    const nextMode =
      options.mode || MODES.BROWSE;

    const nextProfile =
      options.profileId ||
      profiles.getActiveId();

    const nextKind = options.kind ||
      (
        nextMode === MODES.PIN
          ? KINDS.APPLICATION
          : KINDS.ALL
      );

    try {

      if (
        !Object.values(MODES)
          .includes(nextMode)
      ) {
        throw new Error(
          `Unknown library mode: ${nextMode}`
        );
      }

      if (
        !Object.values(KINDS)
          .includes(nextKind)
      ) {
        throw new Error(
          `Unknown application kind: ${nextKind}`
        );
      }

      if (
        nextProfile !== profiles.getActiveId()
      ) {
        throw new Error(
          "Нельзя открыть библиотеку другого пространства."
        );
      }

      if (
        nextMode !== MODES.BROWSE &&
        !desktop.isEditing(nextProfile)
      ) {
        throw new Error(
          "Сначала включите редактирование рабочего стола."
        );
      }

      if (nextMode === MODES.PIN) {

        const exists =
          desktop.getGroups(nextProfile)
            .some(group =>
              group.id === options.groupId
            );

        if (!exists) {
          throw new Error(
            "Группа приложений не найдена."
          );
        }

        if (nextKind === KINDS.TOOL) {
          throw new Error(
            "Инструменты добавляются через отдельный раздел."
          );
        }
      }

    } catch (error) {
      onError(error);
      return;
    }

    if (!opened) {
      previousFocus =
        document.activeElement;
    }

    sessionRevision++;
    busy = false;

    mode = nextMode;
    profileId = nextProfile;
    groupId = options.groupId || null;

    kind = nextMode === MODES.PIN
      ? KINDS.APPLICATION
      : nextKind;

    category = "all";
    input.value = "";

    opened = true;
    element.hidden = false;

    element.dataset.mode = mode;

    setStatus();
    render();

    input.focus();

  }

  // ------------------------------------------------
  // Close library
  // ------------------------------------------------

  function close({

    restoreFocus = true

  } = {}) {

    if (!opened) return;

    sessionRevision++;

    opened = false;
    busy = false;

    element.hidden = true;

    setStatus();

    if (restoreFocus) {

      if (
        previousFocus?.isConnected &&
        !previousFocus.disabled &&
        previousFocus.getClientRects().length
      ) {

        previousFocus.focus({
          preventScroll: true
        });

      } else {

        const fallback =
          document.querySelector(
            ".desktop-groups-toolbar " +
            "button:not([disabled])"
          ) ||
          document.querySelector(
            ".desktop-edit-button:not([hidden])"
          );

        fallback?.focus({
          preventScroll: true
        });
      }
    }

    previousFocus = null;
    profileId = null;
    groupId = null;

    category = "all";
    kind = KINDS.ALL;

    input.value = "";

    replaceChildren(applicationGrid);
    replaceChildren(categories);
    replaceChildren(kindFilters);

  }

  // ------------------------------------------------
  // Search events
  // ------------------------------------------------

  input.addEventListener("input", () => {

    if (!opened || busy) return;

    setStatus();
    renderApplications();

  });

  input.addEventListener("keydown", event => {

    if (
      !opened ||
      busy ||
      event.key !== "Enter" ||
      event.isComposing
    ) {
      return;
    }

    const available =
      applicationGrid.querySelectorAll(
        ".app-library-item:not([disabled])"
      );

    if (available.length === 1) {

      event.preventDefault();
      available[0].click();

    }
  });

  // ------------------------------------------------
  // Outside interaction
  // ------------------------------------------------

  element.addEventListener("click", event => {

    if (event.target === element) {
      close();
    }

  });

  cleanup.add(
    onEscape(event => {

      if (!opened) return;

      event.preventDefault();
      close();

    })
  );

  // ------------------------------------------------
  // Focus containment
  // ------------------------------------------------

  function handleTab(event) {

    if (
      !opened ||
      event.key !== "Tab"
    ) {
      return;
    }

    const items = Array.from(
      panel.querySelectorAll(
        "button:not([disabled]), " +
        "input:not([disabled]), " +
        "[tabindex='0']"
      )
    ).filter(item =>
      !item.closest("[hidden]") &&
      item.getClientRects().length > 0
    );

    if (!items.length) {

      event.preventDefault();
      return;

    }

    const first = items[0];
    const last = items[items.length - 1];

    if (
      !panel.contains(document.activeElement)
    ) {

      event.preventDefault();

      (
        event.shiftKey ? last : first
      ).focus();

      return;
    }

    if (
      event.shiftKey &&
      document.activeElement === first
    ) {

      event.preventDefault();
      last.focus();

    } else if (
      !event.shiftKey &&
      document.activeElement === last
    ) {

      event.preventDefault();
      first.focus();

    }
  }

  document.addEventListener(
    "keydown",
    handleTab
  );

  cleanup.add(() => {

    document.removeEventListener(
      "keydown",
      handleTab
    );

  });

  // ------------------------------------------------
  // System subscriptions
  // ------------------------------------------------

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

  function refreshPlacement(detail) {

    if (!opened || destroyed) return;

    if (
      detail?.profileId &&
      detail.profileId !== profileId
    ) {
      return;
    }

    if (
      profileId !== profiles.getActiveId()
    ) {

      close({
        restoreFocus: false
      });

      return;
    }

    if (
      mode !== MODES.BROWSE &&
      !desktop.isEditing(profileId)
    ) {
      close();
      return;
    }

    if (
      mode === MODES.PIN &&
      !getTargetGroup()
    ) {
      close();
      return;
    }

    // The operation itself performs its final
    // render after updating the desktop draft.

    if (busy) return;

    const focusedAppId =
      document.activeElement
        ?.closest(".app-library-item")
        ?.dataset.appId;

    render();

    if (focusedAppId) {
      focusApplication(focusedAppId);
    }
  }

  subscribe(
    EVENTS.PROFILE_CHANGED,
    () => close({
      restoreFocus: false
    })
  );

  subscribe(
    EVENTS.DESKTOP_CHANGED,
    refreshPlacement
  );

  subscribe(
    EVENTS.DOCK_CHANGED,
    refreshPlacement
  );

  subscribe(
    EVENTS.DESKTOP_EDIT_SAVED,
    refreshPlacement
  );

  subscribe(
    EVENTS.DESKTOP_EDIT_CANCELLED,
    refreshPlacement
  );

  subscribe(
    EVENTS.APP_REGISTERED,
    refreshPlacement
  );

  subscribe(
    EVENTS.APP_REGISTRY_CHANGED,
    refreshPlacement
  );

  subscribe(
    EVENTS.THEME_CHANGED,
    refreshPlacement
  );

  subscribe(
    EVENTS.THEME_PREVIEW_CHANGED,
    refreshPlacement
  );
  cleanup.add(

    applicationAppearance.subscribe(detail => {

      if (!opened || destroyed) return;

      if (

        detail.profileId &&

        detail.profileId !== profileId

      ) {

        return;

      }

      for (const item of applicationGrid.querySelectorAll(

        ".app-library-item[data-app-id]"

      )) {

        const app = registry.getApp(

          item.dataset.appId

        );

        const icon = item.querySelector(

          ".app-library-icon"

        );

        if (!app || !icon) continue;

        applyApplicationColors(

          icon,

          app.color,

          profileId,

          app.id

        );

      }

    })

  );
  // ------------------------------------------------
  // Destroy
  // ------------------------------------------------

  function destroy() {

    if (destroyed) return;

    close({
      restoreFocus: false
    });

    destroyed = true;

    cleanup.clear();

    element.remove();

  }

  // ------------------------------------------------
  // Public controller
  // ------------------------------------------------

  return Object.freeze({

    element,

    open,

    close,

    render,

    isOpen: () => opened,

    destroy

  });

}

export default createAppLibrary;
