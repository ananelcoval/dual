
// ==================================================
// DUAL. — Polaroid Widget — Version 1.1.0
// ==================================================

import {
  getActiveProfileId
} from "../../core/profiles.js";

import {
  mediaManager as media
} from "../../core/media.js";
import illustrationResolver
  from "../../core/illustration-resolver.js";
import {
  EVENTS,
  on
} from "../../core/events.js";

import {
  TIME_EVENTS
} from "../../core/time.js";

import {
  createElement,
  createIconButton,
  createCleanupGroup
} from "../dom.js";

// --------------------------------------------------
// Polaroid widget controller
// --------------------------------------------------

export function createPolaroidWidget({

  onOpenSettings = () => {},

  onVisibilityChange = () => {},

  onError = error => console.error(error)

} = {}) {

  const cleanup = createCleanupGroup();

  let destroyed = false;

  let generation = 0;

  let currentProfile = null;

  let currentUrl = null;

  let visible = false;

  // ------------------------------------------------
  // Image
  // ------------------------------------------------

  const image = createElement("img", {

    className: "polaroid-image",

    attributes: {

      alt: "Фотография рабочего стола",

      draggable: "false",

      decoding: "async"

    }

  });

  // ------------------------------------------------
  // Caption
  // ------------------------------------------------

  const caption = createElement("figcaption", {

    className: "polaroid-caption"

  });

  // ------------------------------------------------
  // Settings navigation
  // ------------------------------------------------

  async function openSettings() {

    if (destroyed) return;

    try {

      await onOpenSettings({

        section: "appearance",

        subsection: "polaroid",

        profileId: getActiveProfileId(),

        source: "desktop-widget"

      });

    } catch (error) {

      onError(error);

    }

  }

  // ------------------------------------------------
  // Image button
  // ------------------------------------------------

  const imageButton = createElement(

    "button",

    {

      className: "polaroid-image-button",

      attributes: {

        type: "button",

        "aria-label": "Настроить фотографию",

        title: "Настроить фотографию"

      },

      on: {

        click: () => {

          void openSettings();

        }

      }

    },

    image

  );

  // ------------------------------------------------
  // Edit button
  // ------------------------------------------------

  const editButton = createIconButton(

    "edit",

    "Настроить полароид",

    () => {

      void openSettings();

    },

    {

      className: "polaroid-edit-button"

    }

  );

  // ------------------------------------------------
  // Frame
  // ------------------------------------------------

  const frame = createElement(

    "figure",

    {

      className: "polaroid-frame",

      style: {

        margin: "0"

      }

    },

    imageButton,

    editButton,

    caption

  );

  // ------------------------------------------------
  // Root
  // ------------------------------------------------

  const element = createElement(

    "section",

    {

      className: [

        "polaroid-widget",

        "desktop-widget",

        "is-empty"

      ],

      hidden: true,

      attributes: {

        "aria-label": "Полароид"

      }

    },

    frame

  );

  // ------------------------------------------------
  // Visibility
  // ------------------------------------------------

  function setVisibility(value) {

    const next = Boolean(value);

    element.hidden = !next;

    element.classList.toggle(

      "is-empty",

      !next

    );

    if (visible === next) {

      return;

    }

    visible = next;

    onVisibilityChange(next);

  }

  // ------------------------------------------------
  // Clear displayed image
  //
  // Object URLs are managed by their source owners.
  // Release illustration resources through
  // the illustration resolver.
  // ------------------------------------------------

  function clearImage() {

    currentUrl = null;

    image.removeAttribute("src");

    caption.textContent = "";

    delete element.dataset.captionMode;

    delete element.dataset.imageSource;

    if (currentProfile) {

      illustrationResolver.releaseScope(

        currentProfile

      );

    }

    setVisibility(false);

  }

  // ------------------------------------------------
  // Check asynchronous operation
  // ------------------------------------------------

  function isCurrent(requestId, profileId) {

    return (

      !destroyed &&

      requestId === generation &&

      profileId === getActiveProfileId()

    );

  }

  // ------------------------------------------------
  // Decode image before displaying it
  // ------------------------------------------------

  async function prepareImage(url) {

    const candidate = new Image();

    candidate.decoding = "async";

    candidate.src = url;

    if (typeof candidate.decode === "function") {

      await candidate.decode();

      return;

    }

    if (

      candidate.complete &&

      candidate.naturalWidth > 0

    ) {

      return;

    }

    await new Promise((resolve, reject) => {

      candidate.addEventListener(

        "load",

        resolve,

        { once: true }

      );

      candidate.addEventListener(

        "error",

        () => reject(

          new Error(

            "Не удалось загрузить фотографию."

          )

        ),

        { once: true }

      );

    });

  }

  // ------------------------------------------------
  // Caption rendering
  // ------------------------------------------------

  function applyCaption(settings) {

    caption.textContent =

      settings.caption ?? "";

    element.dataset.captionMode =

      settings.mode || "auto";

  }

  // ------------------------------------------------
  // Complete render
  // ------------------------------------------------

    async function render() {

    if (destroyed) return false;

    const profileId = getActiveProfileId();
    const requestId = ++generation;

    if (currentProfile !== profileId) {

      clearImage();
      currentProfile = profileId;

    }

    element.dataset.profileId = profileId;

    try {

      const settings =
        await media.getDisplayedPolaroid(profileId);

      if (!isCurrent(requestId, profileId)) {
        return false;
      }

      if (!settings.hasImage || !settings.url) {

        clearImage();
        return false;

      }

      const url = settings.url;

      if (url !== currentUrl) {

        await prepareImage(url);

        if (!isCurrent(requestId, profileId)) {
          return false;
        }

        image.src = url;
        currentUrl = url;

      }

      element.dataset.imageSource =
        settings.source;

      applyCaption(settings);

      setVisibility(true);

      if (

        settings.displayScope === profileId &&

        settings.displayRequestId

      ) {

        illustrationResolver.acknowledgeDisplay(

          settings.displayScope,

          settings.displayRequestId

        );

      } else {

        illustrationResolver.releaseScope(

          profileId

        );

      }

      return true;

    } catch (error) {

      if (!isCurrent(requestId, profileId)) {
        return false;
      }

      clearImage();
      onError(error);

      return false;

    }

  }

  // ------------------------------------------------
  // Caption refresh
  //
  // Used for automatic month changes.
  // Custom captions remain unchanged.
  // ------------------------------------------------

  async function refreshCaption() {

    if (destroyed || !visible) return;

    const profileId = getActiveProfileId();

    const requestId = generation;

    try {

      const settings =
        await media.getCaptionSettings(profileId);

      if (!isCurrent(requestId, profileId)) {

        return;

      }

      applyCaption(settings);

    } catch (error) {

      if (isCurrent(requestId, profileId)) {

        onError(error);

      }

    }

  }

  // ------------------------------------------------
  // Image loading failure
  // ------------------------------------------------

  image.addEventListener("error", () => {

    if (

      destroyed ||

      !currentUrl ||

      currentProfile !== getActiveProfileId()

    ) {

      return;

    }

    generation++;

    clearImage();

    onError(

      new Error(

        "Не удалось отобразить фотографию полароида."

      )

    );

  });

  // ------------------------------------------------
  // Profile changes
  // ------------------------------------------------

  function handleProfileChange() {

    void render();

  }

  // ------------------------------------------------
  // Media changes
  // ------------------------------------------------

    function handleMediaChange(detail) {

    if (
      detail?.profileId &&
      detail.profileId !== getActiveProfileId()
    ) {
      return;
    }

    void render();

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

  subscribe(

    EVENTS.PROFILE_CHANGED,

    handleProfileChange

  );

  subscribe(

    EVENTS.POLAROID_CHANGED,

    handleMediaChange

  );

  subscribe(

    TIME_EVENTS.DATE_CHANGED,

    () => {

      void refreshCaption();

    }

  );

  subscribe(

    TIME_EVENTS.TIMEZONE_CHANGED,

    () => {

      void refreshCaption();

    }

  );

  // ------------------------------------------------
  // Initialization
  // ------------------------------------------------

  const ready = render();

  // ------------------------------------------------
  // Destroy
  // ------------------------------------------------

  function destroy() {

    if (destroyed) return;

    destroyed = true;

    generation++;

    cleanup.clear();

    clearImage();

    element.remove();

  }

  // ------------------------------------------------
  // Public controller
  // ------------------------------------------------

  return Object.freeze({

    element,

    ready,

    render,

    refreshCaption,

    openSettings,

    isVisible: () => visible,

    destroy

  });

}

export default createPolaroidWidget;
