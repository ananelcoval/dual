
// ==================================================
// DUAL. — Settings Application
// Foundation 01.9
// Version: 1.0.0
// ==================================================

import settings from "../../core/settings-registry.js";
import profiles from "../../core/profiles.js";

export const SETTINGS_APP_VERSION = "1.0.0";

const TYPES = settings.types;

const STYLE_URL = new URL(
  "./styles.css",
  import.meta.url
).href;

// ==================================================
// 01. DOM UTILITIES
// ==================================================

function element(tag, className = "", text = null) {
  const node = document.createElement(tag);

  if (className) {
    node.className = className;
  }

  if (text !== null) {
    node.textContent = String(text);
  }

  return node;
}

function button(text, className = "settings-button") {
  const node = element("button", className, text);

  node.type = "button";

  return node;
}

function formatValue(value) {
  if (value === null || value === undefined) {
    return "Недоступно";
  }

  if (typeof value === "boolean") {
    return value ? "Да" : "Нет";
  }

  return String(value);
}

function errorText(error) {
  return error?.message ||
    "Не удалось выполнить операцию.";
}

function installStyles() {
  const existing = document.querySelector(
    'link[data-dual-settings-styles]'
  );

  if (existing) return;

  const link = document.createElement("link");

  link.rel = "stylesheet";
  link.href = STYLE_URL;
  link.dataset.dualSettingsStyles = "true";

  document.head.append(link);
}

// ==================================================
// 02. APPLICATION INSTANCE
// ==================================================

export async function mount(context) {

  installStyles();

  const profileId = context.profileId;

  const root = element(
    "div",
    "settings-app"
  );

  root.dataset.settingsProfile = profileId;

  let destroyed = false;
  let visible = true;
  let currentSectionId = null;
  let mobileDetailOpen = false;

  let renderController = null;
  let renderGeneration = 0;

  let unsubscribe = null;
  let refreshPending = false;

  let activeOperations = 0;

  const pendingKeys = new Set();

  const customCleanups = new Set();

  // ==================================================
  // 03. APPLICATION STRUCTURE
  // ==================================================

  const sidebar = element(
    "aside",
    "settings-sidebar"
  );

  const sidebarHeader = element(
    "div",
    "settings-sidebar-header"
  );

  const title = element(
    "h2",
    "settings-sidebar-title",
    "Настройки"
  );

  const profileName = element(
    "div",
    "settings-profile",
    profileId === "ananel"
      ? "Ananel"
      : profileId === "milena"
        ? "Milena"
        : profileId
  );

  sidebarHeader.append(
    title,
    profileName
  );

  const search = element(
    "input",
    "settings-search"
  );

  search.type = "search";
  search.placeholder = "Поиск настроек";
  search.autocomplete = "off";

  search.setAttribute(
    "aria-label",
    "Поиск настроек"
  );

  const navigation = element(
    "nav",
    "settings-navigation"
  );

  navigation.setAttribute(
    "aria-label",
    "Разделы настроек"
  );

  sidebar.append(
    sidebarHeader,
    search,
    navigation
  );

  const main = element(
    "section",
    "settings-main"
  );

  const header = element(
    "header",
    "settings-main-header"
  );

  const back = button(
    "← Настройки",
    "settings-back"
  );

  const heading = element(
    "h2",
    "settings-main-title",
    "Настройки"
  );

  const description = element(
    "p",
    "settings-main-description"
  );

  const headingGroup = element(
    "div",
    "settings-heading-group"
  );

  headingGroup.append(
    heading,
    description
  );

  header.append(
    back,
    headingGroup
  );

  const content = element(
    "div",
    "settings-content"
  );

  const status = element(
    "div",
    "settings-status"
  );

  status.setAttribute("role", "status");
  status.setAttribute("aria-live", "polite");

  status.hidden = true;

  main.append(
    header,
    status,
    content
  );

  root.append(
    sidebar,
    main
  );

  // ==================================================
  // 04. LIFECYCLE GUARDS
  // ==================================================

  function isAlive() {

    return (
      !destroyed &&
      !context.signal?.aborted
    );

  }

  function canInteract() {

    return (
      isAlive() &&
      visible &&
      profiles.getActiveId() === profileId
    );

  }

  function isCurrent(generation, signal) {

    return (
      isAlive() &&
      renderGeneration === generation &&
      !signal?.aborted
    );

  }

  function showStatus(text = "", error = false) {

    if (!isAlive()) return;

    status.textContent = text;

    status.hidden = !text;

    status.classList.toggle(
      "is-error",
      error
    );

  }

  function updateMobileNavigation() {

    root.classList.toggle(
      "is-detail-open",
      mobileDetailOpen
    );

  }

  // ==================================================
  // 05. RESOURCE MANAGEMENT
  // ==================================================

  function disposeCustomInterfaces() {

    for (const cleanup of customCleanups) {

      try {
        cleanup();
      } catch (error) {
        console.error(
          "[DUAL Settings] Cleanup failed.",
          error
        );
      }

    }

    customCleanups.clear();

  }

  function beginRender() {

    renderGeneration++;

    renderController?.abort();

    disposeCustomInterfaces();

    renderController = new AbortController();

    return {
      generation: renderGeneration,
      signal: renderController.signal
    };

  }

  function scheduleRefresh() {

    if (
      !isAlive() ||
      refreshPending
    ) {
      return;
    }

    if (!visible || activeOperations > 0) {
      refreshPending = true;
      return;
    }

    refreshPending = true;

    queueMicrotask(() => {

      refreshPending = false;

      if (
        !isAlive() ||
        !visible
      ) {
        return;
      }

      if (activeOperations > 0) {

        refreshPending = true;

        return;

      }

      renderAll();

    });

  }

  // ==================================================
  // 06. SECTION NAVIGATION
  // ==================================================

  function getSections() {

    return settings.getSections({
      profileId
    });

  }

  function selectSection(
    sectionId,
    {
      clearSearch = true,
      openDetail = true
    } = {}
  ) {

    if (!canInteract()) return false;

    const section = settings.getSection(
      sectionId,
      { profileId }
    );

    if (!section) return false;

    currentSectionId = section.id;

    if (clearSearch) {
      search.value = "";
    }

    if (openDetail) {
      mobileDetailOpen = true;
    }

    showStatus();

    renderAll();

    return true;

  }

  function readNavigation(request = null) {

    const navigationState =
      request?.navigation ||
      request ||
      context.getNavigation?.() ||
      context.navigation;

    const parameters =
      navigationState?.parameters || {};

    const sectionId = parameters.section;

    if (typeof sectionId === "string") {

      const section = settings.getSection(
        sectionId,
        { profileId }
      );

      if (section) {

        currentSectionId = section.id;

        mobileDetailOpen = true;

        search.value = "";

      }

    }

    if (!currentSectionId) {

      currentSectionId =
        getSections()[0]?.id || null;

    }

  }

  // ==================================================
  // 07. SIDEBAR
  // ==================================================

  function renderSidebar() {

    navigation.replaceChildren();

    const groups = settings.getGroups({
      profileId
    });

    const query = search.value.trim();

    const matchedSections = query
      ? new Set(
          settings.search(
            query,
            { profileId }
          ).map(item => item.sectionId)
        )
      : null;

    for (const group of groups) {

      const available = group.sections.filter(
        section =>
          !matchedSections ||
          matchedSections.has(section.id)
      );

      if (!available.length) continue;

      const groupNode = element(
        "div",
        "settings-nav-group"
      );

      const groupTitle = element(
        "div",
        "settings-nav-group-title",
        group.name
      );

      groupNode.append(groupTitle);

      for (const section of available) {

        const item = button(
          section.name,
          "settings-nav-item"
        );

        item.dataset.sectionId = section.id;

        item.classList.toggle(
          "is-active",
          !query &&
          currentSectionId === section.id
        );

        if (
          !query &&
          currentSectionId === section.id
        ) {

          item.setAttribute(
            "aria-current",
            "page"
          );

        }

        item.addEventListener(
          "click",
          () => selectSection(section.id)
        );

        groupNode.append(item);

      }

      navigation.append(groupNode);

    }

    if (!navigation.childElementCount) {

      navigation.append(
        element(
          "p",
          "settings-empty",
          "Разделы не найдены."
        )
      );

    }

  }

  // ==================================================
  // 08. SETTING ROW
  // ==================================================

  function createRow(setting) {

    const row = element(
      "div",
      "settings-row"
    );

    row.dataset.settingId = setting.id;

    const label = element(
      "div",
      "settings-row-label"
    );

    const name = element(
      "div",
      "settings-row-name",
      setting.name
    );

    label.append(name);

    if (setting.description) {

      label.append(
        element(
          "p",
          "settings-row-description",
          setting.description
        )
      );

    }

    const control = element(
      "div",
      "settings-row-control"
    );

    const message = element(
      "div",
      "settings-field-message"
    );

    message.setAttribute("role", "status");

    message.hidden = true;

    row.append(
      label,
      control,
      message
    );

    function setMessage(
      text = "",
      error = false
    ) {

      message.hidden = !text;

      message.textContent = text;

      message.classList.toggle(
        "is-error",
        error
      );

    }

    return {
      row,
      control,
      setMessage
    };

  }

  // ==================================================
  // 09. SETTING OPERATIONS
  // ==================================================

  async function performOperation(
    section,
    setting,
    operation,
    {
      updateBusy = () => {},
      setMessage = () => {}
    } = {}
  ) {

    if (!canInteract()) return;

    const key =
      `${section.id}/${setting.id}`;

    if (pendingKeys.has(key)) return;

    if (
      setting.confirmation &&
      !window.confirm(setting.confirmation)
    ) {
      return;
    }

    pendingKeys.add(key);

    activeOperations++;

    updateBusy(true);

    setMessage();

    try {

      const result = await operation();

      if (isAlive()) {

        showStatus("Изменения применены.");

      }

      return result;

    } catch (error) {

      if (isAlive()) {

        setMessage(
          errorText(error),
          true
        );

        showStatus(
          errorText(error),
          true
        );

      }

      return undefined;

    } finally {

      pendingKeys.delete(key);

      activeOperations--;

      if (isAlive()) {

        updateBusy(false);

        if (
          activeOperations === 0 &&
          refreshPending
        ) {

          refreshPending = false;

          scheduleRefresh();

        }

      }

    }

  }

  function saveValue(
    section,
    setting,
    value,
    controls
  ) {

    return performOperation(
      section,
      setting,
      () => settings.setValue(
        section.id,
        setting.id,
        value,
        {
          profileId,
          confirmed: true
        }
      ),
      controls
    );

  }

  // ==================================================
  // 10. INFORMATION
  // ==================================================

  async function renderInformation(
    section,
    setting,
    row,
    render
  ) {

    const valueNode = element(
      "span",
      "settings-information",
      "…"
    );

    row.control.append(valueNode);

    const value = await settings.getValue(
      section.id,
      setting.id,
      { profileId }
    );

    if (!isCurrent(
      render.generation,
      render.signal
    )) {
      return;
    }

    valueNode.textContent =
      formatValue(value);

  }

  // ==================================================
  // 11. TOGGLE
  // ==================================================

  async function renderToggle(
    section,
    setting,
    row,
    render
  ) {

    const input = element(
      "input",
      "settings-toggle-input"
    );

    input.type = "checkbox";

    input.disabled = true;

    input.setAttribute(
      "aria-label",
      setting.name
    );

    const toggle = element(
      "label",
      "settings-toggle"
    );

    const track = element(
      "span",
      "settings-toggle-track"
    );

    track.setAttribute("aria-hidden", "true");

    toggle.append(input, track);

    row.control.append(toggle);

    let saved = await settings.getValue(
      section.id,
      setting.id,
      { profileId }
    );

    if (!isCurrent(
      render.generation,
      render.signal
    )) {
      return;
    }

    input.checked = saved === true;

    input.disabled = !setting.enabled;

    input.addEventListener(
      "change",
      async () => {

        const requested = input.checked;

        // Display the last confirmed value until
        // the controller has accepted the change.

        input.checked = saved === true;

        const result = await saveValue(
          section,
          setting,
          requested,
          {
            setMessage: row.setMessage,

            updateBusy(busy) {
              input.disabled =
                busy || !setting.enabled;
            }
          }
        );

        if (
          !isCurrent(
            render.generation,
            render.signal
          )
        ) {
          return;
        }

        if (typeof result === "boolean") {
          saved = result;
        }

        input.checked = saved === true;

      }
    );

  }

  // ==================================================
  // 12. SELECT
  // ==================================================

  async function renderSelect(
    section,
    setting,
    row,
    render
  ) {

    const input = element(
      "select",
      "settings-select"
    );

    input.setAttribute(
      "aria-label",
      setting.name
    );

    input.disabled = true;

    for (
      const [index, option]
      of setting.options.entries()
    ) {

      const node = element(
        "option",
        "",
        option.label
      );

      node.value = String(index);

      input.append(node);

    }

    row.control.append(input);

    let saved = await settings.getValue(
      section.id,
      setting.id,
      { profileId }
    );

    if (!isCurrent(
      render.generation,
      render.signal
    )) {
      return;
    }

    function applyValue(value) {

      input.selectedIndex =
        setting.options.findIndex(
          option => Object.is(
            option.value,
            value
          )
        );

    }

    applyValue(saved);

    input.disabled = !setting.enabled;

    input.addEventListener(
      "change",
      async () => {

        const option =
          setting.options[input.selectedIndex];

        applyValue(saved);

        if (!option) return;

        const result = await saveValue(
          section,
          setting,
          option.value,
          {
            setMessage: row.setMessage,

            updateBusy(busy) {
              input.disabled =
                busy || !setting.enabled;
            }
          }
        );

        if (
          !isCurrent(
            render.generation,
            render.signal
          )
        ) {
          return;
        }

        if (result !== undefined) {
          saved = result;
        }

        applyValue(saved);

      }
    );

  }

  // ==================================================
  // 13. TEXT AND NUMBER SETTINGS
  // ==================================================

  async function renderInput(
    section,
    setting,
    row,
    render
  ) {

    const editor = element(
      "div",
      "settings-inline-editor"
    );

    const input = element(
      "input",
      "settings-input"
    );

    const numeric =
      setting.type === TYPES.NUMBER;

    input.type = numeric
      ? "number"
      : "text";

    input.placeholder =
      setting.placeholder || "";

    input.setAttribute(
      "aria-label",
      setting.name
    );

    if (numeric) {

      if (setting.min !== null) {
        input.min = String(setting.min);
      }

      if (setting.max !== null) {
        input.max = String(setting.max);
      }

      input.step = setting.step === null
        ? "any"
        : String(setting.step);

    } else if (setting.maxLength !== null) {

      input.maxLength = setting.maxLength;

    }

    const save = button(
      "Сохранить"
    );

    input.disabled = true;
    save.disabled = true;

    editor.append(input);

    if (setting.unit) {

      editor.append(
        element(
          "span",
          "settings-input-unit",
          setting.unit
        )
      );

    }

    editor.append(save);

    row.control.append(editor);

    let saved = await settings.getValue(
      section.id,
      setting.id,
      { profileId }
    );

    if (!isCurrent(
      render.generation,
      render.signal
    )) {
      return;
    }

    function applyValue(value) {

      input.value =
        value === null ||
        value === undefined
          ? ""
          : String(value);

    }

    function getInputValue() {

      return numeric
        ? input.valueAsNumber
        : input.value;

    }

    function updateControls(busy = false) {

      input.disabled =
        busy || !setting.enabled;

      save.disabled =
        busy ||
        !setting.enabled ||
        !input.checkValidity() ||
        (
          numeric &&
          !Number.isFinite(input.valueAsNumber)
        ) ||
        Object.is(
          getInputValue(),
          saved
        );

    }

    async function submit() {

      if (save.disabled) return;

      const result = await saveValue(
        section,
        setting,
        getInputValue(),
        {
          setMessage: row.setMessage,

          updateBusy: updateControls
        }
      );

      if (!isCurrent(
        render.generation,
        render.signal
      )) {
        return;
      }

      if (result !== undefined) {

        saved = result;

        applyValue(saved);

      }

      updateControls();

    }

    applyValue(saved);

    updateControls();

    input.addEventListener(
      "input",
      () => updateControls()
    );

    input.addEventListener(
      "keydown",
      event => {

        if (event.key === "Enter") {

          event.preventDefault();

          void submit();

        }

      }
    );

    save.addEventListener(
      "click",
      submit
    );

  }

  // ==================================================
  // 14. ACTIONS
  // ==================================================

  function renderAction(
    section,
    setting,
    row
  ) {

    const control = button(
      setting.confirmation
        ? "Выполнить"
        : "Открыть"
    );

    control.disabled = !setting.enabled;

    control.setAttribute(
      "aria-label",
      setting.name
    );

    if (setting.confirmation) {

      control.classList.add(
        "is-confirmed-action"
      );

    }

    control.addEventListener(
      "click",
      () => performOperation(
        section,
        setting,
        () => settings.runAction(
          section.id,
          setting.id,
          {
            profileId,
            confirmed: true
          }
        ),
        {
          setMessage: row.setMessage,

          updateBusy(busy) {

            control.disabled =
              busy || !setting.enabled;

          }
        }
      )
    );

    row.control.append(control);

  }

  // ==================================================
  // 15. CUSTOM SETTING INTERFACES
  // ==================================================

  async function renderCustom(
    section,
    setting,
    row,
    render
  ) {

    row.row.classList.add(
      "is-custom"
    );

    if (!setting.enabled) {

      row.control.append(
        element(
          "span",
          "settings-information",
          "Недоступно"
        )
      );

      return;

    }

    const container = element(
      "div",
      "settings-custom-container"
    );

    row.control.append(container);

    const cleanup = await settings.mountCustom(
      section.id,
      setting.id,
      container,
      {
        profileId,
        signal: render.signal
      }
    );

    if (!isCurrent(
      render.generation,
      render.signal
    )) {

      cleanup();

      return;

    }

    customCleanups.add(cleanup);

  }

  // ==================================================
  // 16. UNIVERSAL SETTING RENDERER
  // ==================================================

  function renderSetting(
    section,
    setting,
    render
  ) {

    const row = createRow(setting);

    row.row.classList.toggle(
      "is-disabled",
      !setting.enabled
    );

    async function initialize() {

      try {

        switch (setting.type) {

          case TYPES.INFORMATION:

            await renderInformation(
              section,
              setting,
              row,
              render
            );

            break;

          case TYPES.TOGGLE:

            await renderToggle(
              section,
              setting,
              row,
              render
            );

            break;

          case TYPES.SELECT:

            await renderSelect(
              section,
              setting,
              row,
              render
            );

            break;

          case TYPES.NUMBER:
          case TYPES.TEXT:

            await renderInput(
              section,
              setting,
              row,
              render
            );

            break;

          case TYPES.ACTION:

            renderAction(
              section,
              setting,
              row
            );

            break;

          case TYPES.CUSTOM:

            await renderCustom(
              section,
              setting,
              row,
              render
            );

            break;

          default:

            throw new Error(
              "Неизвестный тип настройки."
            );

        }

      } catch (error) {

        if (
          !isCurrent(
            render.generation,
            render.signal
          )
        ) {
          return;
        }

        row.control.replaceChildren();

        row.setMessage(
          errorText(error),
          true
        );

      }

    }

    void initialize();

    return row.row;

  }

  // ==================================================
  // 17. SECTION CONTENT
  // ==================================================

  function renderSection(section, render) {

    heading.textContent = section.name;

    description.textContent =
      section.description || "";

    description.hidden =
      !section.description;

    const group = element(
      "div",
      "settings-card"
    );

    for (const setting of section.settings) {

      group.append(
        renderSetting(
          section,
          setting,
          render
        )
      );

    }

    content.append(group);

  }

  // ==================================================
  // 18. SEARCH RESULTS
  // ==================================================

  function renderSearch(query) {

    heading.textContent =
      "Результаты поиска";

    description.textContent = query;

    description.hidden = false;

    const results = settings.search(
      query,
      { profileId }
    );

    if (!results.length) {

      content.append(
        element(
          "div",
          "settings-empty",
          "Настройки не найдены."
        )
      );

      return;

    }

    const group = element(
      "div",
      "settings-card"
    );

    for (const result of results) {

      const item = button(
        "",
        "settings-search-result"
      );

      const label = element(
        "div",
        "settings-search-result-title",
        result.setting.name
      );

      const path = element(
        "div",
        "settings-search-result-path",
        result.sectionName
      );

      item.append(label, path);

      item.addEventListener(
        "click",
        () => {

          if (!selectSection(
            result.sectionId
          )) {
            return;
          }

          const target = [

            ...content.querySelectorAll(
              "[data-setting-id]"
            )

          ].find(node =>

            node.dataset.settingId ===
            result.setting.id

          );

          if (target) {

            target.scrollIntoView({
              block: "nearest"
            });

            target.classList.add(
              "is-highlighted"
            );

          }

        }
      );

      group.append(item);

    }

    content.append(group);

  }

  // ==================================================
  // 19. MAIN RENDER
  // ==================================================

  function renderAll() {

    if (!isAlive()) return;

    const render = beginRender();

    content.replaceChildren();

    try {

      const available = getSections();

      if (
        !available.some(
          item => item.id === currentSectionId
        )
      ) {

        currentSectionId =
          available[0]?.id || null;

      }

      renderSidebar();

      updateMobileNavigation();

      const query = search.value.trim();

      if (query) {

        renderSearch(query);

        return;

      }

      const section = available.find(
        item => item.id === currentSectionId
      );

      if (!section) {

        heading.textContent = "Настройки";

        description.hidden = true;

        content.append(
          element(
            "div",
            "settings-empty",
            "Нет доступных разделов."
          )
        );

        return;

      }

      renderSection(section, render);

    } catch (error) {

      content.append(
        element(
          "div",
          "settings-empty is-error",
          errorText(error)
        )
      );

    }

  }

  // ==================================================
  // 20. UI EVENTS
  // ==================================================

  function handleSearch() {

    if (!canInteract()) return;

    if (search.value.trim()) {

      mobileDetailOpen = true;

    } else {

      mobileDetailOpen = false;

    }

    showStatus();

    renderAll();

  }

  function handleBack() {

    if (!canInteract()) return;

    search.value = "";

    mobileDetailOpen = false;

    renderAll();

  }

  search.addEventListener(
    "input",
    handleSearch
  );

  back.addEventListener(
    "click",
    handleBack
  );

  // ==================================================
  // 21. SETTINGS EVENTS
  // ==================================================

  unsubscribe = settings.subscribe(event => {

    if (!isAlive()) return;

    switch (event.type) {

      case "operation-started":

        // Do not rebuild active input controls.

        break;

      case "operation-finished":

        // The current control restores its own
        // busy state after completion.

        break;

      default:

        scheduleRefresh();

        break;

    }

  });

  // ==================================================
  // 22. INITIALIZATION
  // ==================================================

  try {

    const discovered =
      await settings.discoverApplications({
        profileId
      });

    for (const result of discovered) {

      if (result.error) {

        console.warn(
          "[DUAL Settings] Application settings:",
          result.appId,
          result.error
        );

      }

    }

    if (isAlive()) {

      readNavigation();

      renderAll();

    }

  } catch (error) {

    if (isAlive()) {

      showStatus(
        errorText(error),
        true
      );

      renderAll();

    }

  }

  // ==================================================
  // 23. WINDOW INTEGRATION
  // ==================================================

  function onNavigationChange(request) {

    if (!isAlive()) return;

    readNavigation(request);

    renderAll();

  }

  function onVisibilityChange(value) {

    visible = Boolean(value);

    if (!visible) {

      renderController?.abort();

      disposeCustomInterfaces();

      return;

    }

    if (isAlive()) {

      refreshPending = false;

      renderAll();

    }

  }

  // ==================================================
  // 24. CLEANUP
  // ==================================================

  function destroy() {

    if (destroyed) return;

    destroyed = true;

    renderGeneration++;

    renderController?.abort();

    renderController = null;

    disposeCustomInterfaces();

    unsubscribe?.();

    unsubscribe = null;

    search.removeEventListener(
      "input",
      handleSearch
    );

    back.removeEventListener(
      "click",
      handleBack
    );

    context.signal?.removeEventListener(
      "abort",
      destroy
    );

    root.remove();

  }

  if (context.signal?.aborted) {

    destroy();

  } else {

    context.signal?.addEventListener(
      "abort",
      destroy,
      { once: true }
    );

  }

  return {

    element: root,

    destroy,

    onNavigationChange,

    onVisibilityChange

  };

}

export default mount;
