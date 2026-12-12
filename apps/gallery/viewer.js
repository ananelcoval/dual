
// ==================================================
// DUAL. — Gallery Viewer
// Version 1.0.0
// ==================================================

import {
  createElement,
  createIcon
} from "../../ui/dom.js";

import {
  getAdjacentMedia,
  normalizePresentation
} from "./query.js";

import {
  createMediaActions,
  createMediaActionButton
} from "./media-actions.js";

import {
  createInfoPanel
} from "./info-panel.js";

export const GALLERY_VIEWER_VERSION = "1.0.0";

const MIN_ZOOM = 0.25;
const MAX_ZOOM = 8;
const ZOOM_STEP = 1.25;

const FILMSTRIP_RADIUS = 12;
const PREVIEW_CONCURRENCY = 3;

const COLLECTION_SOURCES = Object.freeze([
  "all",
  "favorites",
  "unfiled",
  "folder",
  "search",
  "archive"
]);


// ==================================================
// 01. UTILITIES
// ==================================================

function text(tag, className, value) {

  return createElement(tag, {
    className,
    text: String(value ?? "")
  });

}

function button(
  label,
  icon,
  onClick,
  className = "gallery-icon-button"
) {

  return createMediaActionButton({
    label,
    icon,
    className,
    onClick
  });

}

function clamp(value, minimum, maximum) {

  return Math.max(
    minimum,
    Math.min(maximum, value)
  );

}

function editableTarget(target) {

  return target instanceof HTMLElement &&

    (
      target.matches("input, textarea, select") ||
      target.isContentEditable
    );

}

function normalizeIds(value) {

  return Array.isArray(value)

    ? [...new Set(

        value.filter(id =>
          typeof id === "string" &&
          id.length > 0
        )

      )]

    : [];

}


// ==================================================
// 02. VIEWER CONTROLLER
// ==================================================

export function createGalleryViewer(context) {

  const {
    profileId,
    navigation,
    data,
    media,
    settings,
    signal
  } = context;

  const initialId =
    navigation.parameters.mediaId;

  const snapshot =
    context.getViewerCollection?.() ?? null;

  const requestedSource =
    snapshot?.source ??
    navigation.parameters.source;

  const source =
    COLLECTION_SOURCES.includes(requestedSource)
      ? requestedSource
      : "all";

  const folderId =
    snapshot?.folderId ??
    navigation.parameters.folderId ??
    null;

  const archived =
    snapshot?.archived === true ||
    source === "archive";

  let orderedIds =
    normalizeIds(snapshot?.ids);

  let selectedIds =
    new Set(
      normalizeIds(snapshot?.selectedIds)
    );

  let activeId = initialId;

  let currentImage = null;

  let disposed = false;

  let visible = context.isVisible();

  let initialized = false;

  let loading = false;

  let loadingCollection = false;

  let imageGeneration = 0;

  let stripGeneration = 0;

  let imageController = null;

  let stripController =
    new AbortController();

  let mainResource = null;

  let mainImage = null;

  let infoPanel = null;

  let resizeObserver = null;

  let zoom = 1;

  let fitScale = 1;

  let naturalWidth = 0;

  let naturalHeight = 0;

  let panX = 0;

  let panY = 0;

  let panInteraction = null;

  let checkerboard =
    settings.getSection(
      "appearance",
      profileId
    ).checkerboard === true;

  let infoOpen =
    snapshot?.info === true ||
    context.getState().infoPanelOpen === true;

  const imageIndex = new Map();

  const stripNodes = new Map();

  const stripResources = new Map();

  const stripPending = new Map();

  let stripQueue = [];

  let runningPreviews = 0;

  let stripObserver = null;

  let stripStart = -1;

  let stripEnd = -1;


  // ================================================
  // 03. STATE GUARDS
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

      context.isVisible()

    );

  }

  function reportError(error) {

    if (

      !isCurrent() ||

      error?.name === "AbortError"

    ) return;

    context.reportError(error);

  }

  function getImage(id) {

    return imageIndex.get(id) ?? null;

  }

  function getCurrentPosition() {

    return getAdjacentMedia(
      orderedIds,
      activeId
    );

  }


  // ================================================
  // 04. ROOT
  // ================================================

  const root = createElement("section", {

    className:
      "gallery-screen gallery-viewer",

    attributes: {

      tabindex: "0",

      "aria-label": "Просмотр изображения"

    }

  });

  const header = createElement("header", {

    className: "gallery-viewer-header"

  });

  const backButton = button(

    "Назад",

    "arrow-left",

    () => goBack(),

    "gallery-back-button"

  );

  const identity = createElement("div", {

    className: "gallery-viewer-identity"

  });

  const title = text(

    "h1",

    "gallery-viewer-title",

    "Изображение"

  );

  const breadcrumbs = createElement("nav", {

    className: "gallery-viewer-breadcrumbs",

    attributes: {

      "aria-label": "Расположение изображения"

    }

  });

  identity.append(title, breadcrumbs);

  const headerActions = createElement("div", {

    className: "gallery-viewer-actions"

  });

  const favoriteButton = button(

    "В избранное",

    "star",

    () => {

      if (

        !canInteract() ||

        !currentImage

      ) return;

      void actions.setFavorite(

        [activeId],

        !currentImage.favorite

      );

    }

  );

  const copyButton = button(

    "Копировать",

    "copy",

    () => {

      if (!canInteract()) return;

      void actions.copyImages([activeId]);

    }

  );

  const copyOptions = button(

    "Формат копирования",

    "chevron-down",

    event => {

      const bounds =
        event.currentTarget.getBoundingClientRect();

      actions.openCopyMenu(

        [activeId],

        bounds.right,

        bounds.bottom

      );

    }

  );

  const infoButton = button(

    "Информация",

    "info",

    () => setInfoOpen(!infoOpen)

  );

  const optionsButton = button(

    "Действия",

    "more-horizontal",

    event => {

      const bounds =
        event.currentTarget.getBoundingClientRect();

      actions.openContextMenu({

        mediaId: activeId,

        x: bounds.left,

        y: bounds.bottom

      });

    }

  );

  headerActions.append(

    favoriteButton,

    copyButton,

    copyOptions,

    infoButton,

    optionsButton

  );

  header.append(

    backButton,

    identity,

    headerActions

  );


  // ================================================
  // 05. IMAGE WORKSPACE
  // ================================================

  const workspace = createElement("div", {

    className: "gallery-viewer-workspace"

  });

  const main = createElement("div", {

    className: "gallery-viewer-main"

  });

  const stage = createElement("div", {

    className: "gallery-viewer-stage"

  });

  const viewport = createElement("div", {

    className: "gallery-viewer-viewport",

    attributes: {

      tabindex: "0",

      "aria-label": "Изображение"

    }

  });

  const imageHost = createElement("div", {

    className: "gallery-viewer-image-host"

  });

  const placeholder = text(

    "p",

    "gallery-viewer-placeholder",

    "Загрузка…"

  );

  imageHost.append(placeholder);

  viewport.append(imageHost);

  const previousButton = button(

    "Предыдущее изображение",

    "chevron-left",

    () => move(-1),

    "gallery-viewer-arrow gallery-viewer-previous"

  );

  const nextButton = button(

    "Следующее изображение",

    "chevron-right",

    () => move(1),

    "gallery-viewer-arrow gallery-viewer-next"

  );

  stage.append(

    viewport,

    previousButton,

    nextButton

  );

  main.append(stage);

  workspace.append(main);


  // ================================================
  // 06. IMAGE CONTROLS
  // ================================================

  const imageControls = createElement("div", {

    className: "gallery-viewer-controls",

    attributes: {

      role: "toolbar",

      "aria-label": "Управление изображением"

    }

  });

  const checkerboardButton = button(

    "Сетка прозрачности",

    "grid",

    () => toggleCheckerboard()

  );

  const zoomOutButton = button(

    "Уменьшить",

    "minus",

    () => changeZoom(zoom / ZOOM_STEP)

  );

  const zoomLabel = text(

    "button",

    "gallery-viewer-zoom-label",

    "100%"

  );

  zoomLabel.type = "button";

  zoomLabel.title = "Масштаб 100%";

  zoomLabel.addEventListener(

    "click",

    () => actualSize()

  );

  const zoomInButton = button(

    "Увеличить",

    "plus",

    () => changeZoom(zoom * ZOOM_STEP)

  );

  const fitButton = button(

    "Вписать изображение",

    "maximize",

    () => fitImage()

  );

  imageControls.append(

    checkerboardButton,

    zoomOutButton,

    zoomLabel,

    zoomInButton,

    fitButton

  );

  main.append(imageControls);


  // ================================================
  // 07. FILMSTRIP
  // ================================================

  const footer = createElement("footer", {

    className: "gallery-viewer-footer"

  });

  const strip = createElement("div", {

    className: "gallery-viewer-filmstrip",

    attributes: {

      role: "listbox",

      "aria-label": "Фотографии коллекции"

    }

  });

  const positionLabel = text(

    "span",

    "gallery-viewer-position",

    ""

  );

  positionLabel.setAttribute(

    "aria-live",

    "polite"

  );

  footer.append(strip, positionLabel);

  root.append(

    header,

    workspace,

    footer

  );


  // ================================================
  // 08. SHARED ACTIONS
  // ================================================

  const actions = createMediaActions(context, {

    root,

    getOrderedIds: () => [...orderedIds],

    getImages: () => [
      ...imageIndex.values()
    ],

    onOpen: id => {

      void activate(id);

    },

    onQuickLook: id => {

      void activate(id);

      fitImage();

    },

    onShowInfo: id => {

      if (id !== activeId) {

        void activate(id);

      }

      setInfoOpen(true);

    },

    onChanged: ({ ids }) => {

      for (const id of ids) {

        void refreshMetadata(id);

      }

    },

    onBusyChange: () => {

      updateHeader();

    }

  });


  // ================================================
  // 09. INFORMATION PANEL
  // ================================================

  infoPanel = createInfoPanel(context, {

    image: null,

    actions,

    open: infoOpen,

    initialTab: snapshot?.infoTab ?? "general",

    onClose: () => {

      setInfoOpen(false);

    },

    onNavigateFolder: id => {

      if (!canInteract()) return;

      context.navigate("folder", {

        folderId: id

      });

    }

  });

  workspace.append(infoPanel.element);

  function setInfoOpen(value) {

    infoOpen = value === true;

    root.dataset.infoOpen = String(infoOpen);

    infoButton.setAttribute(

      "aria-pressed",

      String(infoOpen)

    );

    infoPanel.setOpen(infoOpen);

    context.setInfoPanelOpen(infoOpen);

    requestFitUpdate();

  }


  // ================================================
  // 10. COLLECTION INITIALIZATION
  // ================================================

  async function initializeCollection() {

    loadingCollection = true;

    try {

      if (orderedIds.length) {

        const available = new Set([

          ...data.getLibrary(profileId).images,

          ...data.getLibrary(

            profileId,

            { archived: true }

          ).images

        ].map(image => image.id));

        orderedIds = orderedIds.filter(

          id => available.has(id)

        );

      }

      if (!orderedIds.length) {

        const appearance = settings.getSection(

          "appearance",

          profileId

        );

        const presentation =
          source === "folder" && folderId

            ? settings.getFolderView(

                folderId,

                profileId

              )

            : normalizePresentation({

                ...appearance,

                columns: appearance.photoColumns

              });

        const result = await media.queryCollection({

          profileId,

          ...(source === "folder" && folderId

            ? { folderId }

            : source === "unfiled"

              ? { folderId: null }

              : source === "search" && folderId

                ? { folderId }

                : {}),

          includeDescendants:

            snapshot?.includeDescendants === true ||

            source === "search",

          archived,

          favoritesOnly: source === "favorites",

          query: snapshot?.query ?? "",

          filters: snapshot?.filters ?? {},

          presentation:

            snapshot?.presentation ??

            presentation,

          signal

        });

        if (!isCurrent()) return;

        orderedIds = normalizeIds(result.ids);

        for (const image of result.items) {

          imageIndex.set(image.id, image);

        }

      }

      if (

        initialId &&

        !orderedIds.includes(initialId)

      ) {

        const image = await media.getImage(

          initialId,

          { profileId, signal }

        );

        if (!isCurrent()) return;

        if (image) {

          orderedIds.push(initialId);

          imageIndex.set(initialId, image);

        }

      }

      selectedIds = new Set(

        [...selectedIds].filter(

          id => orderedIds.includes(id)

        )

      );

    } finally {

      loadingCollection = false;

    }

  }


  // ================================================
  // 11. METADATA AND BREADCRUMBS
  // ================================================

  function renderBreadcrumbs(image) {

    breadcrumbs.replaceChildren();

    if (!image) return;

    const home = button(

      "Gallery",

      null,

      () => {

        context.navigate("home");

      },

      "gallery-breadcrumb-item"

    );

    breadcrumbs.append(home);

    let path = [];

    try {

      path = data.getBreadcrumbs(

        image.folderId,

        profileId

      );

    } catch {

      path = [];

    }

    if (!path.length) {

      breadcrumbs.append(

        text(

          "span",

          "gallery-breadcrumb-separator",

          "/"

        ),

        text(

          "span",

          "gallery-breadcrumb-item",

          image.folderId

            ? "Недоступная папка"

            : "Без папки"

        )

      );

      return;

    }

    for (const folder of path) {

      breadcrumbs.append(

        text(

          "span",

          "gallery-breadcrumb-separator",

          "/"

        )

      );

      if (folder.state !== "active") {

        breadcrumbs.append(

          text(

            "span",

            "gallery-breadcrumb-item",

            folder.name

          )

        );

        continue;

      }

      breadcrumbs.append(

        button(

          folder.name,

          null,

          () => {

            context.navigate("folder", {

              folderId: folder.id

            });

          },

          "gallery-breadcrumb-item"

        )

      );

    }

  }

  function updateHeader() {

    if (!isCurrent()) return;

    title.textContent =
      currentImage?.name || "Изображение";

    title.title = title.textContent;

    const favorite =
      currentImage?.favorite === true;

    favoriteButton.setAttribute(

      "aria-pressed",

      String(favorite)

    );

    favoriteButton.title = favorite

      ? "Убрать из избранного"

      : "В избранное";

    favoriteButton.setAttribute(

      "aria-label",

      favoriteButton.title

    );

    favoriteButton.disabled =

      !currentImage ||

      currentImage.state !== "active" ||

      actions.isBusy();

    copyButton.disabled =

      !currentImage ||

      !actions.canCopy([activeId]) ||

      actions.isBusy();

    copyOptions.disabled = copyButton.disabled;

    optionsButton.disabled =

      !currentImage ||

      actions.isBusy();

    infoButton.setAttribute(

      "aria-pressed",

      String(infoOpen)

    );

    renderBreadcrumbs(currentImage);

  }

  async function refreshMetadata(id) {

    if (!isCurrent()) return null;

    try {

      const image = await media.getImage(

        id,

        { profileId, signal }

      );

      if (!isCurrent()) return null;

      if (!image) return null;

      imageIndex.set(id, image);

      const item = stripNodes.get(id);

      if (item) {

        item.title = image.name;

        item.setAttribute(

          "aria-label",

          image.name

        );

      }

      if (activeId === id) {

        currentImage = image;

        infoPanel.setImage(image);

        updateHeader();

      }

      return image;

    } catch (error) {

      reportError(error);

      return null;

    }

  }


  // ================================================
  // 12. FIT AND IMAGE GEOMETRY
  // ================================================

  function calculateFitScale() {

    if (

      !naturalWidth ||

      !naturalHeight ||

      !viewport.clientWidth ||

      !viewport.clientHeight

    ) return 1;

    const padding = 16;

    const width = Math.max(

      1,

      viewport.clientWidth - padding * 2

    );

    const height = Math.max(

      1,

      viewport.clientHeight - padding * 2

    );

    return Math.min(

      width / naturalWidth,

      height / naturalHeight,

      1

    );

  }

  function constrainPan() {

    const scale = fitScale * zoom;

    const width = naturalWidth * scale;

    const height = naturalHeight * scale;

    const maxX = Math.max(

      0,

      (width - viewport.clientWidth) / 2

    );

    const maxY = Math.max(

      0,

      (height - viewport.clientHeight) / 2

    );

    panX = clamp(panX, -maxX, maxX);

    panY = clamp(panY, -maxY, maxY);

  }

  function updateTransform() {

    constrainPan();

    if (mainImage) {

      mainImage.style.width =

        `${naturalWidth * fitScale}px`;

      mainImage.style.height =

        `${naturalHeight * fitScale}px`;

      mainImage.style.transform =

        `translate3d(${panX}px, ${panY}px, 0) scale(${zoom})`;

    }

    const percentage = Math.round(

      fitScale * zoom * 100

    );

    zoomLabel.textContent =
      `${percentage}%`;

    viewport.dataset.zoomed =
      String(zoom > 1.001);

    zoomOutButton.disabled =

      !mainImage || zoom <= MIN_ZOOM;

    zoomInButton.disabled =

      !mainImage || zoom >= MAX_ZOOM;

    fitButton.disabled = !mainImage;

    fitButton.setAttribute(

      "aria-pressed",

      String(

        Math.abs(zoom - 1) < 0.001 &&

        Math.abs(panX) < 1 &&

        Math.abs(panY) < 1

      )

    );

  }

  function requestFitUpdate() {

    if (!isCurrent()) return;

    fitScale = calculateFitScale();

    updateTransform();

  }

  function fitImage() {

    zoom = 1;

    panX = 0;

    panY = 0;

    requestFitUpdate();

  }

  function actualSize() {

    if (

      !mainImage ||

      !fitScale

    ) return;

    changeZoom(

      clamp(

        1 / fitScale,

        MIN_ZOOM,

        MAX_ZOOM

      )

    );

  }

  function changeZoom(

    value,

    point = null

  ) {

    if (

      !canInteract() ||

      !mainImage

    ) return;

    const next = clamp(

      value,

      MIN_ZOOM,

      MAX_ZOOM

    );

    const ratio = next / zoom;

    if (point) {

      const bounds =
        viewport.getBoundingClientRect();

      const x =

        point.x -

        bounds.left -

        bounds.width / 2;

      const y =

        point.y -

        bounds.top -

        bounds.height / 2;

      panX =

        x - (x - panX) * ratio;

      panY =

        y - (y - panY) * ratio;

    } else {

      panX *= ratio;

      panY *= ratio;

    }

    zoom = next;

    updateTransform();

  }


  // ================================================
  // 13. TRANSPARENCY BACKGROUND
  // ================================================

  function applyCheckerboard() {

    root.dataset.checkerboard =
      String(checkerboard);

    checkerboardButton.setAttribute(

      "aria-pressed",

      String(checkerboard)

    );

  }

  function toggleCheckerboard() {

    if (!canInteract()) return;

    checkerboard = !checkerboard;

    applyCheckerboard();

  }


  // ================================================
  // 14. PAN INTERACTION
  // ================================================

  function cancelPan() {

    if (!panInteraction) return;

    const state = panInteraction;

    panInteraction = null;

    viewport.classList.remove(

      "is-panning"

    );

    if (

      viewport.hasPointerCapture?.(

        state.pointerId

      )

    ) {

      viewport.releasePointerCapture(

        state.pointerId

      );

    }

  }

  viewport.addEventListener(

    "pointerdown",

    event => {

      if (

        !canInteract() ||

        !mainImage ||

        !event.isPrimary ||

        event.button !== 0 ||

        zoom <= 1 ||

        panInteraction

      ) return;

      event.preventDefault();

      panInteraction = {

        pointerId: event.pointerId,

        startX: event.clientX,

        startY: event.clientY,

        panX,

        panY

      };

      viewport.setPointerCapture(

        event.pointerId

      );

      viewport.classList.add(

        "is-panning"

      );

    }

  );

  viewport.addEventListener(

    "pointermove",

    event => {

      const state = panInteraction;

      if (

        !state ||

        state.pointerId !== event.pointerId

      ) return;

      panX =

        state.panX +

        event.clientX -

        state.startX;

      panY =

        state.panY +

        event.clientY -

        state.startY;

      updateTransform();

    }

  );

  for (const name of [

    "pointerup",

    "pointercancel",

    "lostpointercapture"

  ]) {

    viewport.addEventListener(

      name,

      event => {

        if (

          panInteraction?.pointerId ===

          event.pointerId

        ) {

          cancelPan();

        }

      }

    );

  }

  viewport.addEventListener(

    "wheel",

    event => {

      if (

        !canInteract() ||

        !mainImage

      ) return;

      event.preventDefault();

      const factor = Math.exp(

        -event.deltaY * 0.0015

      );

      changeZoom(

        zoom * factor,

        {

          x: event.clientX,

          y: event.clientY

        }

      );

    },

    { passive: false }

  );

  viewport.addEventListener(

    "dblclick",

    event => {

      if (!mainImage) return;

      if (zoom > 1.001) {

        fitImage();

      } else {

        changeZoom(

          2,

          {

            x: event.clientX,

            y: event.clientY

          }

        );

      }

    }

  );


  // ================================================
  // 15. MAIN IMAGE RESOURCE
  // ================================================

  function releaseMainImage() {

    imageGeneration++;

    imageController?.abort();

    imageController = null;

    mainResource?.release();

    mainResource = null;

    mainImage = null;

    naturalWidth = 0;

    naturalHeight = 0;

    cancelPan();

    imageHost.replaceChildren();

    updateTransform();

  }

  function showImageMessage(message) {

    imageHost.replaceChildren(

      text(

        "p",

        "gallery-viewer-placeholder",

        message

      )

    );

  }

  async function loadMainImage(id) {

    releaseMainImage();

    if (

      !isCurrent() ||

      !visible

    ) return false;

    const expected = imageGeneration;

    const controller = new AbortController();

    imageController = controller;

    loading = true;

    root.dataset.loading = "true";

    showImageMessage("Загрузка…");

    let acquired = null;

    function valid() {

      return (

        isCurrent() &&

        visible &&

        expected === imageGeneration &&

        imageController === controller &&

        !controller.signal.aborted &&

        activeId === id

      );

    }

    try {

      // Use the existing Hosting acquisition
      // contract. Never request raw URLs directly.

      acquired = await media.acquireImage(

        id,

        {

          profileId,

          variant: "preview",

          preferLocal: true,

          allowRemote: true,

          signal: controller.signal

        }

      );

      if (!valid()) {

        acquired?.release();

        return false;

      }

      if (!acquired) {

        throw new Error(

          "Изображение недоступно."

        );

      }

      mainResource = acquired;

      const image = createElement("img", {

        className: "gallery-viewer-image",

        attributes: {

          alt: currentImage?.name ?? "",

          draggable: "false",

          decoding: "async"

        }

      });

      await new Promise((resolve, reject) => {

        function cleanup() {

          image.removeEventListener(

            "load",

            loaded

          );

          image.removeEventListener(

            "error",

            failed

          );

          controller.signal.removeEventListener(

            "abort",

            aborted

          );

        }

        function loaded() {

          cleanup();

          resolve();

        }

        function failed() {

          cleanup();

          reject(new Error(

            "Не удалось открыть изображение."

          ));

        }

        function aborted() {

          cleanup();

          image.removeAttribute("src");

          reject(new DOMException(

            "Загрузка отменена.",

            "AbortError"

          ));

        }

        image.addEventListener(

          "load",

          loaded,

          { once: true }

        );

        image.addEventListener(

          "error",

          failed,

          { once: true }

        );

        controller.signal.addEventListener(

          "abort",

          aborted,

          { once: true }

        );

        if (controller.signal.aborted) {

          aborted();

          return;

        }

        image.src = acquired.url;

        if (

          image.complete &&

          image.naturalWidth > 0

        ) {

          loaded();

        }

      });

      if (!valid()) {

        acquired.release();

        return false;

      }

      mainImage = image;

      naturalWidth = image.naturalWidth;

      naturalHeight = image.naturalHeight;

      imageHost.replaceChildren(image);

      fitImage();

      return true;

    } catch (error) {

      acquired?.release();

      if (

        mainResource === acquired

      ) {

        mainResource = null;

      }

      if (valid()) {

        showImageMessage(

          error?.message ||

          "Изображение недоступно."

        );

        imageHost.append(

          button(

            "Повторить",

            null,

            () => void loadMainImage(id),

            "gallery-secondary-button"

          )

        );

      }

      return false;

    } finally {

      if (expected === imageGeneration) {

        loading = false;

        root.dataset.loading = "false";

      }

    }

  }


  // ================================================
  // 16. FILMSTRIP RESOURCE MANAGEMENT
  // ================================================

  function releaseStripResource(id) {

    const resource = stripResources.get(id);

    if (!resource) return;

    stripResources.delete(id);

    resource.release();

  }

  function resetStripResources() {

    stripGeneration++;

    stripController.abort();

    stripController = new AbortController();

    stripObserver?.disconnect();

    stripObserver = null;

    stripPending.clear();

    stripQueue = [];

    for (const id of stripResources.keys()) {

      releaseStripResource(id);

    }

    stripNodes.clear();

    stripStart = -1;

    stripEnd = -1;

    strip.replaceChildren();

  }

  async function loadStripPreview(task) {

    const {

      id,

      target,

      expected,

      localSignal

    } = task;

    let acquired = null;

    function valid() {

      return (

        isCurrent() &&

        visible &&

        expected === stripGeneration &&

        !localSignal.aborted &&

        stripNodes.has(id)

      );

    }

    try {

      if (!valid()) return;

      acquired = await media.acquireImage(

        id,

        {

          profileId,

          variant: "preview",

          preferLocal: true,

          allowRemote: true,

          signal: localSignal

        }

      );

      if (!valid()) {

        acquired?.release();

        return;

      }

      if (!acquired) return;

      stripResources.set(

        id,

        acquired

      );

      const image = createElement("img", {

        attributes: {

          alt: "",

          decoding: "async",

          loading: "lazy",

          draggable: "false"

        }

      });

      image.addEventListener(

        "error",

        () => {

          if (

            stripResources.get(id) === acquired

          ) {

            releaseStripResource(id);

          }

          if (valid()) {

            target.replaceChildren(

              createIcon("gallery", {

                size: 18

              })

            );

          }

        },

        { once: true }

      );

      image.src = acquired.url;

      target.replaceChildren(image);

    } catch {

      acquired?.release();

      if (

        stripResources.get(id) === acquired

      ) {

        stripResources.delete(id);

      }

    }

  }

  function drainStripQueue() {

    while (

      isCurrent() &&

      visible &&

      runningPreviews < PREVIEW_CONCURRENCY &&

      stripQueue.length

    ) {

      const task = stripQueue.shift();

      if (

        task.expected !== stripGeneration ||

        task.localSignal.aborted

      ) continue;

      runningPreviews++;

      void loadStripPreview(task)

        .finally(() => {

          runningPreviews--;

          if (

            stripPending.get(task.id) === task

          ) {

            stripPending.delete(task.id);

          }

          drainStripQueue();

        });

    }

  }

  function queueStripPreview(id, target) {

    if (

      !isCurrent() ||

      !visible ||

      stripPending.has(id) ||

      stripResources.has(id)

    ) return;

    const task = {

      id,

      target,

      expected: stripGeneration,

      localSignal: stripController.signal

    };

    stripPending.set(id, task);

    stripQueue.push(task);

    drainStripQueue();

  }

  function observeStripPreview(id, target) {

    if (!visible) return;

    if (

      typeof IntersectionObserver !== "function"

    ) {

      queueStripPreview(id, target);

      return;

    }

    if (!stripObserver) {

      stripObserver = new IntersectionObserver(

        entries => {

          for (const entry of entries) {

            if (!entry.isIntersecting) continue;

            stripObserver?.unobserve(

              entry.target

            );

            queueStripPreview(

              entry.target.dataset.mediaId,

              entry.target

            );

          }

        },

        {

          root: strip,

          rootMargin: "0px 100px"

        }

      );

    }

    stripObserver.observe(target);

  }


  // ================================================
  // 17. FILMSTRIP PRESENTATION
  // ================================================

  function createStripItem(id) {

    const image = getImage(id);

    const organization =

      image ??

      data.getImage(id, profileId);

    const name =

      organization?.name ??

      "Изображение";

    const control = createElement("button", {

      className: "gallery-filmstrip-item",

      dataset: {

        mediaId: id

      },

      attributes: {

        type: "button",

        title: name,

        "aria-label": name

      }

    });

    const preview = createElement("span", {

      className: "gallery-filmstrip-preview",

      dataset: {

        mediaId: id

      }

    });

    preview.append(

      createIcon("gallery", { size: 18 })

    );

    control.append(preview);

    if (selectedIds.has(id)) {

      const check = createElement("span", {

        className: "gallery-filmstrip-check",

        attributes: {

          "aria-hidden": "true"

        }

      });

      check.append(

        createIcon("check", { size: 10 })

      );

      control.append(check);

    }

    control.addEventListener(

      "click",

      () => {

        void activate(id);

      }

    );

    stripNodes.set(id, control);

    return control;

  }

  function synchronizeStrip() {

    for (const [id, control] of stripNodes) {

      const active = id === activeId;

      control.dataset.active =
        String(active);

      control.dataset.selected =
        String(selectedIds.has(id));

      control.setAttribute(

        "aria-current",

        active ? "true" : "false"

      );

    }

    const position = getCurrentPosition();

    positionLabel.textContent =

      position.index < 0

        ? "Изображение недоступно"

        : `${position.index + 1} из ${position.total}`;

    previousButton.disabled =

      !position.previous;

    nextButton.disabled =

      !position.next;

    previousButton.hidden =

      orderedIds.length < 2;

    nextButton.hidden =

      orderedIds.length < 2;

  }

  function renderFilmstrip() {

    if (!isCurrent()) return;

    const position = getCurrentPosition();

    const index = Math.max(

      0,

      position.index

    );

    const start = Math.max(

      0,

      index - FILMSTRIP_RADIUS

    );

    const end = Math.min(

      orderedIds.length,

      index + FILMSTRIP_RADIUS + 1

    );

    // Keep the existing thumbnails while
    // moving inside the current filmstrip.

    if (

      stripNodes.size &&

      index >= stripStart &&

      index < stripEnd &&

      (

        index > stripStart + 3 ||

        stripStart === 0

      ) &&

      (

        index < stripEnd - 4 ||

        stripEnd === orderedIds.length

      )

    ) {

      synchronizeStrip();

    } else {

      resetStripResources();

      stripStart = start;

      stripEnd = end;

      const fragment =
        document.createDocumentFragment();

      for (const id of orderedIds.slice(

        start,

        end

      )) {

        fragment.append(

          createStripItem(id)

        );

      }

      strip.append(fragment);

      synchronizeStrip();

      for (const [id, node] of stripNodes) {

        const preview = node.querySelector(

          ".gallery-filmstrip-preview"

        );

        if (preview) {

          observeStripPreview(

            id,

            preview

          );

        }

      }

    }

    stripNodes.get(activeId)

      ?.scrollIntoView({

        block: "nearest",

        inline: "center",

        behavior: "instant"

      });

  }


  // ================================================
  // 18. ACTIVE IMAGE NAVIGATION
  // ================================================

  async function activate(

    id,

    {

      force = false,

      loadResource = true

    } = {}

  ) {

    if (

      !isCurrent() ||

      !orderedIds.includes(id)

    ) return false;

    if (

      !force &&

      id === activeId &&

      currentImage &&

      mainImage

    ) return true;

    releaseMainImage();

    activeId = id;

    currentImage = getImage(id);

    if (visible) {

      context.setActiveMedia(id);

    }

    updateHeader();

    infoPanel.setImage(currentImage);

    renderFilmstrip();

    showImageMessage("Загрузка…");

    const expected = imageGeneration;

    try {

      const image = await media.getImage(

        id,

        { profileId, signal }

      );

      if (

        !isCurrent() ||

        activeId !== id ||

        expected !== imageGeneration

      ) return false;

      if (!image) {

        currentImage = null;

        infoPanel.setImage(null);

        updateHeader();

        showImageMessage(

          "Изображение недоступно."

        );

        return false;

      }

      currentImage = image;

      imageIndex.set(id, image);

      infoPanel.setImage(image);

      updateHeader();

      if (

        visible &&

        loadResource

      ) {

        return await loadMainImage(id);

      }

      return true;

    } catch (error) {

      if (

        isCurrent() &&

        activeId === id &&

        expected === imageGeneration

      ) {

        showImageMessage(

          error?.message ||

          "Не удалось открыть изображение."

        );

        reportError(error);

      }

      return false;

    }

  }

  function move(step) {

    if (

      !canInteract() ||

      actions.hasOpenDialog() ||

      actions.isBusy()

    ) return;

    const index = orderedIds.indexOf(

      activeId

    );

    const next = orderedIds[index + step];

    if (next) {

      void activate(next);

    }

  }

  function goBack() {

    if (!canInteract()) return;

    actions.closeMenu();

    // The application controller restores
    // the source screen selection and scroll.

    context.goBack();

  }


  // ================================================
  // 19. KEYBOARD SHORTCUTS
  // ================================================

  function handleKeyboard(event) {

    if (

      !canInteract() ||

      event.defaultPrevented ||

      event.isComposing ||

      editableTarget(event.target) ||

      actions.hasOpenMenu() ||

      actions.hasOpenDialog()

    ) return;

    if (

      event.target.closest?.(

        ".gallery-info-panel"

      ) &&

      event.key !== "Escape"

    ) return;

    const modifier =

      event.metaKey ||

      event.ctrlKey;

    const key = event.key.toLowerCase();

    function consume() {

      event.preventDefault();

      event.stopPropagation();

    }

    if (

      modifier &&

      key === "c"

    ) {

      consume();

      void actions.copyImages([activeId]);

      return;

    }

    if (

      modifier &&

      key === "i"

    ) {

      consume();

      setInfoOpen(!infoOpen);

      return;

    }

    if (key === "escape") {

      consume();

      if (panInteraction) {

        cancelPan();

      } else if (infoOpen) {

        setInfoOpen(false);

      } else {

        goBack();

      }

      return;

    }

    if (

      modifier ||

      event.altKey

    ) return;

    if (

      event.code === "Space" &&

      !event.target.closest?.("button, a")

    ) {

      consume();

      goBack();

      return;

    }

    switch (event.key) {

      case "ArrowLeft":

        consume();

        move(-1);

        break;

      case "ArrowRight":

        consume();

        move(1);

        break;

      case "Home":

        consume();

        if (orderedIds[0]) {

          void activate(orderedIds[0]);

        }

        break;

      case "End":

        consume();

        if (orderedIds.length) {

          void activate(orderedIds.at(-1));

        }

        break;

      case "+":

      case "=":

        consume();

        changeZoom(zoom * ZOOM_STEP);

        break;

      case "-":

        consume();

        changeZoom(zoom / ZOOM_STEP);

        break;

      case "0":

        consume();

        fitImage();

        break;

      case "1":

        consume();

        actualSize();

        break;

    }

  }

  root.addEventListener(

    "keydown",

    handleKeyboard

  );


  // ================================================
  // 20. CONTEXT MENU
  // ================================================

  viewport.addEventListener(

    "contextmenu",

    event => {

      if (

        !canInteract() ||

        !currentImage

      ) return;

      event.preventDefault();

      event.stopPropagation();

      actions.openContextMenu({

        mediaId: activeId,

        x: event.clientX,

        y: event.clientY

      });

    }

  );


  // ================================================
  // 21. VISIBILITY AND RESOURCE RECOVERY
  // ================================================

  function onVisibilityChange(value) {

    if (!isCurrent()) return;

    visible = value === true;

    actions.onVisibilityChange(visible);

    infoPanel.onVisibilityChange(visible);

    if (!visible) {

      cancelPan();

      releaseMainImage();

      resetStripResources();

      return;

    }

    if (!initialized) return;

    if (activeId) {

      context.setActiveMedia(activeId);

    }

    renderFilmstrip();

    if (activeId && !mainImage) {

      void activate(activeId, {

        force: true

      });

    }

    requestFitUpdate();

  }


  // ================================================
  // 22. METADATA REFRESH
  // ================================================

  async function refresh() {

    if (!isCurrent()) return false;

    const available = new Set([

      ...data.getLibrary(profileId).images,

      ...data.getLibrary(

        profileId,

        { archived: true }

      ).images

    ].map(image => image.id));

    const previousIndex =

      orderedIds.indexOf(activeId);

    orderedIds = orderedIds.filter(

      id => available.has(id)

    );

    for (const id of imageIndex.keys()) {

      if (!available.has(id)) {

        imageIndex.delete(id);

      }

    }

    selectedIds = new Set(

      [...selectedIds].filter(

        id => orderedIds.includes(id)

      )

    );

    if (!orderedIds.includes(activeId)) {

      const replacement = orderedIds[

        Math.max(

          0,

          Math.min(

            previousIndex,

            orderedIds.length - 1

          )

        )

      ];

      if (replacement) {

        resetStripResources();

        return activate(replacement, {

          force: true

        });

      }

      releaseMainImage();

      resetStripResources();

      currentImage = null;

      activeId = null;

      infoPanel.setImage(null);

      updateHeader();

      synchronizeStrip();

      showImageMessage(

        "Изображение больше недоступно."

      );

      return false;

    }

    await refreshMetadata(activeId);

    if (!isCurrent()) return false;

    synchronizeStrip();

    return true;

  }


  // ================================================
  // 23. RESIZE
  // ================================================

  if (

    typeof ResizeObserver === "function"

  ) {

    resizeObserver = new ResizeObserver(

      () => {

        requestFitUpdate();

      }

    );

    resizeObserver.observe(viewport);

  }


  // ================================================
  // 24. CLEANUP
  // ================================================

  function destroy() {

    if (disposed) return;

    disposed = true;

    cancelPan();

    releaseMainImage();

    resetStripResources();

    stripController.abort();

    resizeObserver?.disconnect();

    infoPanel.destroy();

    actions.destroy();

    root.removeEventListener(

      "keydown",

      handleKeyboard

    );

    signal.removeEventListener(

      "abort",

      destroy

    );

    imageIndex.clear();

    selectedIds.clear();

    orderedIds = [];

  }

  signal.addEventListener(

    "abort",

    destroy,

    { once: true }

  );


  // ================================================
  // 25. INITIALIZATION
  // ================================================

  applyCheckerboard();

  root.dataset.infoOpen =

    String(infoOpen);

  const ready = (async () => {

    await initializeCollection();

    if (!isCurrent()) return false;

    initialized = true;

    if (!orderedIds.length) {

      showImageMessage(

        "В коллекции нет доступных изображений."

      );

      synchronizeStrip();

      return false;

    }

    if (!orderedIds.includes(activeId)) {

      activeId = orderedIds[0];

    }

    await activate(activeId, {

      force: true,

      loadResource: visible

    });

    return true;

  })();


  // ================================================
  // 26. DIAGNOSTICS
  // ================================================

  function getDiagnostics() {

    const position = getCurrentPosition();

    return {

      version: GALLERY_VIEWER_VERSION,

      profileId,

      source,

      folderId,

      archived,

      initialized,

      visible,

      activeId,

      total: orderedIds.length,

      index: position.index,

      selected: selectedIds.size,

      preservedCollection:

        Boolean(snapshot?.ids?.length),

      loading,

      loadingCollection,

      mainResource:

        Boolean(mainResource),

      naturalWidth,

      naturalHeight,

      fitScale,

      zoom,

      actualScale:

        fitScale * zoom,

      pan: {

        x: panX,

        y: panY,

        active: Boolean(panInteraction)

      },

      checkerboard,

      strip: {

        rendered: stripNodes.size,

        resources: stripResources.size,

        pending: stripPending.size,

        running: runningPreviews,

        maximumVisibleRange:

          FILMSTRIP_RADIUS * 2 + 1

      },

      info:

        infoPanel.getDiagnostics(),

      actions:

        actions.getDiagnostics(),

      disposed

    };

  }


  // ================================================
  // 27. PUBLIC INTERFACE
  // ================================================

  return Object.freeze({

    element: root,

    ready,

    destroy,

    refresh,

    activate,

    onVisibilityChange,

    getDiagnostics,

    getActiveId: () => activeId,

    getOrderedIds: () => [...orderedIds],

    getState: () => ({

      activeId,

      selectedIds: [...selectedIds],

      infoOpen,

      infoTab: infoPanel.getTab(),

      zoom,

      panX,

      panY,

      checkerboard

    })

  });

}


// ==================================================
// 28. SCREEN REGISTRATION CONTRACT
// ==================================================

export async function renderViewerScreen(context) {

  const viewer = createGalleryViewer(context);

  try {

    await viewer.ready;

    if (context.signal.aborted) {

      throw new DOMException(

        "Раздел закрыт.",

        "AbortError"

      );

    }

    return viewer;

  } catch (error) {

    viewer.destroy();

    throw error;

  }

}


export default renderViewerScreen;
