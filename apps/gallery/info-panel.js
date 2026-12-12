
// ==================================================
// DUAL. — Gallery Information Panel
// Version 1.0.0
// ==================================================

import {
  createElement,
  createIcon
} from "../../ui/dom.js";

import {
  createActionText,
  createMediaActionButton
} from "./media-actions.js";

import {
  formatBytes,
  formatDate,
  formatResolution,
  getStatusLabel
} from "./query.js";

export const GALLERY_INFO_PANEL_VERSION = "1.0.0";


// ==================================================
// 01. CONFIGURATION
// ==================================================

export const INFO_TABS = Object.freeze([

  {
    id: "general",
    label: "Основное"
  },

  {
    id: "file",
    label: "Файл"
  },

  {
    id: "relations",
    label: "Связи"
  }

].map(Object.freeze));


const APP_LABELS = Object.freeze({

  sole: "SÓLE.",

  extra: "EXTRA.",

  serpentarium: "Serpentarium",

  gallery: "Gallery"

});


const PROCESSING_LABELS = Object.freeze({

  smart: "Умная обработка",

  detail: "Приоритет деталей",

  compact: "Компактный размер",

  original: "Оригинал"

});


// ==================================================
// 02. SHARED PRESENTATION
// ==================================================

function text(tag, className, value) {

  return createActionText(
    tag,
    className,
    value
  );

}


function section(title = null) {

  const element = createElement("section", {

    className: "gallery-info-section"

  });

  if (title) {

    element.append(

      text(
        "h3",
        "gallery-info-section-title",
        title
      )

    );

  }

  return element;

}


function field(label, value, action = null) {

  const element = createElement("div", {

    className: "gallery-info-field"

  });

  const heading = text(

    "span",

    "gallery-info-label",

    label

  );

  const content = createElement("div", {

    className: "gallery-info-field-content"

  });

  if (value instanceof Node) {

    content.append(value);

  } else {

    content.append(

      text(

        "span",

        "gallery-info-value",

        value === null ||
        value === undefined ||
        value === ""

          ? "—"

          : value

      )

    );

  }

  if (action instanceof HTMLElement) {

    content.append(action);

  }

  element.append(heading, content);

  return element;

}


function note(value) {

  return text(

    "p",

    "gallery-info-note",

    value

  );

}


function actionButton(label, icon, onClick) {

  return createMediaActionButton({

    label,

    icon,

    className:

      "gallery-icon-button gallery-info-action",

    onClick

  });

}


function formatBoolean(value) {

  if (value === true) return "Да";

  if (value === false) return "Нет";

  return "Не определено";

}


function formatVisibility(value) {

  return {

    public: "Публичное",

    private: "Приватное"

  }[value] ?? "Не определено";

}


function formatOptimization(value) {

  if (!Number.isFinite(value)) {

    return "—";

  }

  if (value === 0) {

    return "Без изменения";

  }

  const percentage = Math.abs(value)

    .toLocaleString("ru-RU", {

      maximumFractionDigits: 1

    });

  return value > 0

    ? `−${percentage}%`

    : `+${percentage}%`;

}


function safeURL(value) {

  try {

    const url = new URL(value);

    if (

      !["http:", "https:"].includes(

        url.protocol

      ) ||

      url.username ||

      url.password

    ) return null;

    return url.href;

  } catch {

    return null;

  }

}


function externalLink(value, label = null) {

  const url = safeURL(value);

  if (!url) {

    return text(

      "span",

      "gallery-info-value",

      "Ссылка недоступна"

    );

  }

  const link = createElement("a", {

    className: "gallery-info-link",

    text: label ?? url,

    attributes: {

      href: url,

      target: "_blank",

      rel: "noopener noreferrer",

      title: url

    }

  });

  return link;

}


// ==================================================
// 03. PANEL CONTROLLER
// ==================================================

export function createInfoPanel(

  context,

  {

    image: initialImage = null,

    actions = null,

    initialTab = "general",

    open = false,

    onClose = null,

    onTabChange = null,

    onNavigateFolder = null,

    onNavigateBinding = null

  } = {}

) {

  const {

    profileId,

    data,

    media,

    signal

  } = context;

  let disposed = false;

  let visible = context.isVisible();

  let opened = open === true;

  let image = initialImage;

  let activeTab = INFO_TABS.some(

    tab => tab.id === initialTab

  )

    ? initialTab

    : "general";

  let generation = 0;

  let imageRevision = 0;

  let pendingRefreshes = 0;

  let linkRequest = null;

  const publicLinkCache = new Map();

  const tabButtons = new Map();

  const instanceId =

    `gallery-info-${crypto.randomUUID()}`;


  // ================================================
  // 04. ROOT AND HEADER
  // ================================================

  const root = createElement("aside", {

    className: "gallery-info-panel",

    attributes: {

      "aria-label": "Информация об изображении"

    }

  });

  root.hidden = !opened;

  const header = createElement("header", {

    className: "gallery-info-header"

  });

  const title = text(

    "h2",

    "gallery-info-title",

    "Информация"

  );

  const closeButton = actionButton(

    "Закрыть информацию",

    "close",

    () => close()

  );

  header.append(

    title,

    closeButton

  );


  // ================================================
  // 05. TAB NAVIGATION
  // ================================================

  const tabs = createElement("div", {

    className: "gallery-info-tabs",

    attributes: {

      role: "tablist",

      "aria-label": "Разделы информации"

    }

  });

  const body = createElement("div", {

    className: "gallery-info-body",

    attributes: {

      role: "tabpanel",

      tabindex: "0"

    }

  });

  body.id = `${instanceId}-body`;

  for (const tab of INFO_TABS) {

    const control = createElement("button", {

      className: "gallery-info-tab",

      text: tab.label,

      attributes: {

        type: "button",

        role: "tab",

        "aria-controls": body.id

      }

    });

    control.id =

      `${instanceId}-${tab.id}`;

    control.addEventListener(

      "click",

      () => setTab(tab.id)

    );

    tabButtons.set(tab.id, control);

    tabs.append(control);

  }

  tabs.addEventListener(

    "keydown",

    event => {

      if (

        ![

          "ArrowLeft",

          "ArrowRight",

          "Home",

          "End"

        ].includes(event.key)

      ) return;

      const index = INFO_TABS.findIndex(

        tab => tab.id === activeTab

      );

      let next;

      switch (event.key) {

        case "Home":

          next = 0;

          break;

        case "End":

          next = INFO_TABS.length - 1;

          break;

        case "ArrowRight":

          next =

            (index + 1) %

            INFO_TABS.length;

          break;

        default:

          next =

            (index - 1 + INFO_TABS.length) %

            INFO_TABS.length;

      }

      event.preventDefault();

      event.stopPropagation();

      const id = INFO_TABS[next].id;

      setTab(id);

      tabButtons.get(id)?.focus();

    }

  );

  root.append(

    header,

    tabs,

    body

  );


  // ================================================
  // 06. STATE GUARDS
  // ================================================

  function isCurrent() {

    return (

      !disposed &&

      !signal.aborted &&

      context.isCurrent()

    );

  }

  function canInteract() {

    return (

      isCurrent() &&

      visible &&

      opened &&

      context.isVisible()

    );

  }

  function canEdit() {

    return (

      canInteract() &&

      image?.state === "active" &&

      !actions?.isBusy?.()

    );

  }

  function reportError(error) {

    if (

      !isCurrent() ||

      error?.name === "AbortError"

    ) return;

    context.reportError(error);

  }


  // ================================================
  // 07. FOLDER LOCATION
  // ================================================

  function createLocation(current) {

    if (current.folderId === null) {

      return text(

        "span",

        "gallery-info-value",

        "Без папки"

      );

    }

    let folders;

    try {

      folders = data.getBreadcrumbs(

        current.folderId,

        profileId

      );

    } catch {

      return text(

        "span",

        "gallery-info-value",

        "Папка недоступна"

      );

    }

    if (!folders.length) {

      return text(

        "span",

        "gallery-info-value",

        "Папка недоступна"

      );

    }

    const path = createElement("div", {

      className: "gallery-info-location"

    });

    folders.forEach((folder, index) => {

      if (index > 0) {

        path.append(

          text(

            "span",

            "gallery-info-path-separator",

            "/"

          )

        );

      }

      if (

        folder.state !== "active" ||

        typeof onNavigateFolder !== "function"

      ) {

        path.append(

          text(

            "span",

            "gallery-info-path-name",

            folder.name

          )

        );

        return;

      }

      const control = createMediaActionButton({

        label: folder.name,

        className: "gallery-info-path-button",

        onClick: () => {

          if (!canInteract()) return;

          onNavigateFolder(folder.id);

        }

      });

      path.append(control);

    });

    return path;

  }


  // ================================================
  // 08. GENERAL TAB
  // ================================================

  function renderGeneral(current) {

    const content = section();

    const editable =

      current.state === "active";

    const rename =

      editable && actions

        ? actionButton(

            "Изменить название",

            "edit",

            () => {

              if (!canEdit()) return;

              actions.renameImage(current.id);

            }

          )

        : null;

    content.append(

      field(

        "Название",

        current.name,

        rename

      ),

      field(

        "Расположение",

        createLocation(current)

      )

    );


    // Tags

    const tags = createElement("div", {

      className: "gallery-info-tags"

    });

    for (const tag of current.tags ?? []) {

      tags.append(

        text(

          "span",

          "gallery-info-tag",

          tag

        )

      );

    }

    if (!tags.children.length) {

      tags.append(

        note("Нет тегов")

      );

    }

    const editTags =

      editable && actions

        ? actionButton(

            "Редактировать теги",

            "plus",

            () => {

              if (!canEdit()) return;

              actions.editTags([current.id]);

            }

          )

        : null;

    content.append(

      field(

        "Теги",

        tags,

        editTags

      )

    );

    const dates = section();

    dates.append(

      field(

        "Добавлено",

        formatDate(

          current.createdAt,

          { includeTime: true }

        )

      ),

      field(

        "Изменено",

        formatDate(

          current.updatedAt,

          { includeTime: true }

        )

      )

    );


    // Favorite

    const favorites = section();

    const favoriteButton =

      createMediaActionButton({

        label: current.favorite

          ? "В избранном"

          : "Добавить в избранное",

        icon: "star",

        className:

          "gallery-info-favorite",

        pressed: current.favorite === true,

        disabled: !editable || !actions,

        onClick: () => {

          if (!canEdit()) return;

          void actions.setFavorite(

            [current.id],

            !current.favorite

          );

        }

      });

    favorites.append(favoriteButton);

    if (!editable) {

      favorites.append(

        note(

          "Изображение находится в архиве."

        )

      );

    }

    body.append(

      content,

      dates,

      favorites

    );

  }


  // ================================================
  // 09. FILE METADATA
  // ================================================

  function renderFileMetadata(current) {

    const general = section("Изображение");

    general.append(

      field(

        "Исходное имя файла",

        current.originalName

      ),

      field(

        "Формат",

        current.format

      ),

      field(

        "Разрешение",

        formatResolution(current)

      ),

      field(

        "Размер файла",

        formatBytes(current.size)

      ),

      field(

        "Прозрачность",

        formatBoolean(current.hasAlpha)

      ),

      field(

        "Видимость",

        formatVisibility(current.visibility)

      ),

      field(

        "Состояние",

        getStatusLabel(current)

      )

    );

    body.append(general);


    // Optimization

    const optimization = current.optimization;

    const processing = section("Обработка");

    if (current.processingMode) {

      processing.append(

        field(

          "Режим",

          PROCESSING_LABELS[

            current.processingMode

          ] ?? current.processingMode

        )

      );

    }

    processing.append(

      field(

        "Исходный размер",

        formatBytes(

          optimization?.originalBytes ??

          current.original?.size

        )

      ),

      field(

        "После обработки",

        formatBytes(

          optimization?.processedBytes ??

          current.processed?.size

        )

      ),

      field(

        "Изменение размера",

        formatOptimization(

          optimization?.savedPercent

        )

      )

    );

    if (

      Number.isFinite(

        current.original?.width

      ) &&

      Number.isFinite(

        current.original?.height

      )

    ) {

      processing.append(

        field(

          "Исходное разрешение",

          formatResolution(current.original)

        )

      );

    }

    body.append(processing);

  }


  // ================================================
  // 10. VERIFIED PUBLIC LINK
  // ================================================

  function getLinkCacheKey(current) {

    return JSON.stringify([

      current.id,

      current.mediaRevision,

      current.visibility,

      current.status,

      current.publicLinkAvailable

    ]);

  }

  function clearLinkRequest() {

    linkRequest = null;

  }

  function renderPublicLinkResult(

    container,

    current,

    link

  ) {

    container.replaceChildren();

    if (!link?.url) {

      container.append(

        note(

          "Подтверждённая публичная ссылка недоступна."

        )

      );

      return;

    }

    const url = safeURL(link.url);

    if (!url) {

      container.append(

        note("Некорректная ссылка.")

      );

      return;

    }

    container.append(

      externalLink(url)

    );

    if (link.verifiedAt) {

      container.append(

        note(

          `Проверено: ${formatDate(

            link.verifiedAt,

            { includeTime: true }

          )}`

        )

      );

    }

    if (actions) {

      const controls = createElement("div", {

        className: "gallery-info-link-actions"

      });

      controls.append(

        createMediaActionButton({

          label: "URL",

          icon: "copy",

          className: "gallery-secondary-button",

          onClick: () => {

            if (!canInteract()) return;

            void actions.copyImages(

              [current.id],

              { format: "url" }

            );

          }

        }),

        createMediaActionButton({

          label: "BBCode",

          icon: "copy",

          className: "gallery-secondary-button",

          onClick: () => {

            if (!canInteract()) return;

            void actions.copyImages(

              [current.id],

              { format: "bbcode" }

            );

          }

        })

      );

      container.append(controls);

    }

  }

  function renderPublicLink(current) {

    const content = section("Публичная ссылка");

    const container = createElement("div", {

      className: "gallery-info-public-link"

    });

    content.append(container);

    body.append(content);

    if (

      current.visibility !== "public" ||

      !current.publicLinkAvailable ||

      current.status !== "published"

    ) {

      renderPublicLinkResult(

        container,

        current,

        null

      );

      return;

    }

    const key = getLinkCacheKey(current);

    if (publicLinkCache.has(key)) {

      renderPublicLinkResult(

        container,

        current,

        publicLinkCache.get(key)

      );

      return;

    }

    if (!visible || !opened) return;

    const expected = generation;

    const request = {};

    linkRequest = request;

    container.append(

      note("Получение ссылки…")

    );

    function isRequestCurrent() {

      return (

        isCurrent() &&

        visible &&

        opened &&

        expected === generation &&

        linkRequest === request &&

        image?.id === current.id &&

        activeTab === "file"

      );

    }

    void Promise.resolve()

      .then(() => {

        if (!isRequestCurrent()) {

          return null;

        }

        return media.getPublicLink(

          current.id,

          { profileId }

        );

      })

      .then(link => {

        if (!isRequestCurrent()) return;

        if (link?.url) {

          publicLinkCache.set(key, link);

          while (publicLinkCache.size > 30) {

            publicLinkCache.delete(

              publicLinkCache.keys().next().value

            );

          }

        }

        renderPublicLinkResult(

          container,

          current,

          link

        );

      })

      .catch(error => {

        if (!isRequestCurrent()) return;

        container.replaceChildren(

          note(

            error?.message ||

            "Не удалось получить ссылку."

          ),

          createMediaActionButton({

            label: "Повторить",

            className: "gallery-text-button",

            onClick: () => render()

          })

        );

      })

      .finally(() => {

        if (linkRequest === request) {

          linkRequest = null;

        }

      });

  }


  // ================================================
  // 11. FILE DIAGNOSTICS
  // ================================================

  function renderFileDiagnostics(current) {

    const warnings = Array.isArray(

      current.warnings

    )

      ? current.warnings

      : [];

    if (

      !warnings.length &&

      !current.lastError &&

      !current.requiresTransparencyApproval &&

      !current.missing

    ) return;

    const content = section("Состояние файла");

    if (current.missing) {

      content.append(

        note(

          "Запись существует, но файл изображения недоступен."

        )

      );

    }

    if (current.requiresTransparencyApproval) {

      content.append(

        note(

          "Требуется подтверждение изображения без прозрачности."

        )

      );

    }

    for (const warning of warnings) {

      const message = typeof warning === "string"

        ? warning

        : warning?.message ??

          warning?.code ??

          "Предупреждение обработки";

      content.append(note(message));

    }

    if (current.lastError) {

      content.append(

        note(

          typeof current.lastError === "string"

            ? current.lastError

            : current.lastError.message ??

              current.lastError.code ??

              "Ошибка обработки файла"

        )

      );

    }

    body.append(content);

  }

  function renderFile(current) {

    renderFileMetadata(current);

    renderPublicLink(current);

    renderFileDiagnostics(current);

  }


  // ================================================
  // 12. PUBLICATION PLACES
  // ================================================

  function renderPublications(current) {

    const publications =

      current.publications ?? [];

    const content = section(

      "Места публикации"

    );

    if (!publications.length) {

      content.append(

        note(

          "Места публикации пока не добавлены."

        )

      );

    }

    for (const publication of publications) {

      const item = createElement("article", {

        className: "gallery-info-relation"

      });

      const heading = createElement("div", {

        className:

          "gallery-info-relation-heading"

      });

      heading.append(

        createIcon("link", { size: 15 }),

        text(

          "span",

          "gallery-info-relation-name",

          publication.name

        )

      );

      item.append(

        heading,

        externalLink(publication.url)

      );

      content.append(item);

    }

    body.append(content);

  }


  // ================================================
  // 13. APPLICATION BINDINGS
  // ================================================

  function renderBindings(current) {

    const bindings = current.bindings ?? [];

    const content = section(

      "Связи с приложениями"

    );

    if (!bindings.length) {

      content.append(

        note(

          "Изображение не связано с другими приложениями."

        )

      );

    }

    for (const binding of bindings) {

      const item = createElement("article", {

        className: "gallery-info-relation"

      });

      const heading = createElement("div", {

        className:

          "gallery-info-relation-heading"

      });

      const label =

        APP_LABELS[binding.appId] ??

        binding.appId;

      heading.append(

        createIcon("link", { size: 15 }),

        text(

          "span",

          "gallery-info-relation-name",

          label

        )

      );

      if (

        typeof onNavigateBinding === "function"

      ) {

        heading.append(

          actionButton(

            "Открыть связанный объект",

            "arrow-right",

            () => {

              if (!canInteract()) return;

              try {

                Promise.resolve(

                  onNavigateBinding(binding)

                ).catch(reportError);

              } catch (error) {

                reportError(error);

              }

            }

          )

        );

      }

      item.append(

        heading,

        field(

          "ID карточки",

          binding.cardId

        ),

        field(

          "ID источника",

          binding.sourceId

        )

      );

      content.append(item);

    }

    body.append(content);

  }

  function renderRelations(current) {

    renderPublications(current);

    renderBindings(current);

  }


  // ================================================
  // 14. MAIN RENDER
  // ================================================

  function render() {

    if (!isCurrent()) return;

    generation++;

    clearLinkRequest();

    root.hidden = !opened;

    root.dataset.tab = activeTab;

    root.dataset.mediaId = image?.id ?? "";

    for (const [id, control] of tabButtons) {

      const selected = id === activeTab;

      control.setAttribute(

        "aria-selected",

        String(selected)

      );

      control.tabIndex = selected ? 0 : -1;

      if (selected) {

        body.setAttribute(

          "aria-labelledby",

          control.id

        );

      }

    }

    body.replaceChildren();

    if (!opened) return;

    if (!image) {

      body.append(

        note(

          "Выберите изображение."

        )

      );

      return;

    }

    switch (activeTab) {

      case "file":

        renderFile(image);

        break;

      case "relations":

        renderRelations(image);

        break;

      default:

        renderGeneral(image);

    }

  }


  // ================================================
  // 15. PUBLIC STATE CHANGES
  // ================================================

  function setTab(id) {

    if (

      !isCurrent() ||

      !tabButtons.has(id)

    ) return false;

    if (activeTab === id) {

      return true;

    }

    activeTab = id;

    body.scrollTop = 0;

    render();

    onTabChange?.(id);

    return true;

  }

  function setImage(nextImage) {

    if (!isCurrent()) return false;

    const changed =

      image?.id !== nextImage?.id;

    imageRevision++;

    image = nextImage ?? null;

    if (changed) {

      body.scrollTop = 0;

    }

    render();

    return true;

  }

  async function refresh() {

    if (!isCurrent() || !image?.id) {

      return null;

    }

    const id = image.id;

    const expected = ++imageRevision;

    pendingRefreshes++;

    try {

      const updated = await media.getImage(

        id,

        {

          profileId,

          signal

        }

      );

      if (

        !isCurrent() ||

        expected !== imageRevision ||

        image?.id !== id

      ) return null;

      image = updated;

      publicLinkCache.clear();

      render();

      return updated;

    } catch (error) {

      if (

        expected === imageRevision &&

        isCurrent()

      ) {

        reportError(error);

      }

      return null;

    } finally {

      pendingRefreshes--;

    }

  }

  function setOpen(value) {

    if (!isCurrent()) return false;

    opened = value === true;

    if (!opened) {

      generation++;

      clearLinkRequest();

    }

    render();

    return opened;

  }

  function show(nextImage = undefined) {

    if (!isCurrent()) return false;

    if (nextImage !== undefined) {

      setImage(nextImage);

    }

    return setOpen(true);

  }

  function close() {

    if (!isCurrent() || !opened) {

      return false;

    }

    setOpen(false);

    onClose?.();

    return true;

  }

  function toggle() {

    if (opened) {

      close();

      return false;

    }

    return show();

  }


  // ================================================
  // 16. VISIBILITY AND CLEANUP
  // ================================================

  function onVisibilityChange(value) {

    visible = value === true;

    if (!visible) {

      generation++;

      clearLinkRequest();

      return;

    }

    render();

  }

  function destroy() {

    if (disposed) return;

    disposed = true;

    generation++;

    imageRevision++;

    clearLinkRequest();

    publicLinkCache.clear();

    tabButtons.clear();

    signal.removeEventListener(

      "abort",

      destroy

    );

    root.remove();

  }

  if (signal.aborted) {

    destroy();

  } else {

    signal.addEventListener(

      "abort",

      destroy,

      { once: true }

    );

    render();

  }


  // ================================================
  // 17. DIAGNOSTICS
  // ================================================

  function getDiagnostics() {

    return {

      version: GALLERY_INFO_PANEL_VERSION,

      profileId,

      opened,

      visible,

      activeTab,

      mediaId: image?.id ?? null,

      tabCount: INFO_TABS.length,

      editable: image?.state === "active",

      publicationCount:

        image?.publications?.length ?? 0,

      bindingCount:

        image?.bindings?.length ?? 0,

      pendingPublicLink:

        Boolean(linkRequest),

      cachedPublicLinks:

        publicLinkCache.size,

      pendingRefreshes,

      disposed

    };

  }


  // ================================================
  // 18. PUBLIC INTERFACE
  // ================================================

  return Object.freeze({

    element: root,

    version: GALLERY_INFO_PANEL_VERSION,

    setImage,

    setTab,

    setOpen,

    show,

    close,

    toggle,

    refresh,

    isOpen: () => opened,

    getTab: () => activeTab,

    getImage: () => image,

    onVisibilityChange,

    getDiagnostics,

    destroy

  });

}


export default createInfoPanel;
