
// ==================================================
// DUAL. — Gallery Media Actions
// Version 1.0.0
// ==================================================

import {
  createElement,
  createIcon
} from "../../ui/dom.js";

import {
  GALLERY_COPY_FORMATS
} from "./settings.js";

export const GALLERY_MEDIA_ACTIONS_VERSION = "1.0.0";


// ==================================================
// 01. SHARED CONTROLS
// ==================================================

export function createActionText(
  tag,
  className,
  value
) {
  return createElement(tag, {
    className,
    text: String(value ?? "")
  });
}


export function createMediaActionButton({

  label,
  icon = null,
  className = "gallery-secondary-button",
  onClick = null,
  disabled = false,
  pressed = null,
  danger = false

} = {}) {

  const control = createElement("button", {

    className,

    attributes: {
      type: "button",
      title: label,
      "aria-label": label
    }

  });

  if (icon) {
    control.append(
      createIcon(icon, { size: 16 })
    );
  }

  if (label) {
    control.append(
      createActionText(
        "span",
        "gallery-button-label",
        label
      )
    );
  }

  control.disabled = disabled;

  if (pressed !== null) {
    control.setAttribute(
      "aria-pressed",
      String(pressed)
    );
  }

  if (danger) {
    control.dataset.danger = "true";
  }

  if (typeof onClick === "function") {
    control.addEventListener(
      "click",
      onClick
    );
  }

  return control;

}


function normalizeIds(value) {

  const input = Array.isArray(value)
    ? value
    : [value];

  return [...new Set(
    input.filter(id =>
      typeof id === "string" &&
      id.length > 0
    )
  )];

}


function isEditableTarget(target) {

  return target instanceof HTMLElement &&

    (
      target.matches(
        "input, textarea, select"
      ) ||

      target.isContentEditable
    );

}


// ==================================================
// 02. ACTION CONTROLLER
// ==================================================

export function createMediaActions(

  context,

  {

    root,

    getOrderedIds = () => [],

    getImages = () => [],

    onOpen = null,

    onQuickLook = null,

    onShowInfo = null,

    onChanged = null,

    extraActions = null,

    onBusyChange = null

  } = {}

) {

  if (!(root instanceof HTMLElement)) {

    throw new TypeError(
      "Контейнер действий Gallery не найден."
    );

  }

  const {

    profileId,

    data,

    media,

    settings,

    signal

  } = context;

  let disposed = false;

  let busy = false;

  let menu = null;

  let dialog = null;


  // ================================================
  // 03. CONTROLLER STATE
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

      context.isVisible() &&

      !busy &&

      !dialog

    );

  }

  function getHost() {

    return root.closest(".gallery-app") ||
      root;

  }

  function setBusy(value) {

    busy = value === true;

    if (isCurrent()) {
      onBusyChange?.(busy);
    }

  }

  function getSelectedIds() {

    const selected = new Set(
      context.getState().selection.ids
    );

    return getOrderedIds().filter(
      id => selected.has(id)
    );

  }

  function getImage(id) {

    return getImages().find(
      image => image.id === id
    ) ?? null;

  }

  function resolveImages(ids) {

    const selected = normalizeIds(ids);

    return selected.map(getImage)
      .filter(Boolean);

  }

  function requireImages(ids) {

    const selected = normalizeIds(ids);

    const images = resolveImages(selected);

    if (

      !selected.length ||

      images.length !== selected.length

    ) {

      throw new Error(
        "Выбранные изображения недоступны."
      );

    }

    return images;

  }

  function reportError(error) {

    if (

      !isCurrent() ||

      error?.name === "AbortError"

    ) return;

    context.reportError(error);

  }

  async function perform(operation) {

    if (!canInteract()) return null;

    setBusy(true);

    try {

      return await operation();

    } catch (error) {

      reportError(error);

      return null;

    } finally {

      setBusy(false);

    }

  }

  function notifyChanged(reason, ids) {

    if (!isCurrent()) return;

    onChanged?.({

      reason,

      ids: normalizeIds(ids)

    });

  }


  // ================================================
  // 04. OPEN AND INSPECT
  // ================================================

  function openImage(id) {

    if (!canInteract() || !getImage(id)) {

      return false;

    }

    closeMenu();

    context.setActiveMedia(id);

    if (typeof onOpen === "function") {

      onOpen(id);

      return true;

    }

    const navigation = context.navigation;

    context.navigate("viewer", {

      mediaId: id,

      source: navigation.route,

      ...(navigation.parameters.folderId

        ? {
            folderId:
              navigation.parameters.folderId
          }

        : {})

    });

    return true;

  }

  function quickLook(id) {

    if (!canInteract() || !getImage(id)) {

      return false;

    }

    closeMenu();

    context.setActiveMedia(id);

    if (typeof onQuickLook === "function") {

      onQuickLook(id);

      return true;

    }

    return openImage(id);

  }

  function showInformation(id) {

    if (!canInteract() || !getImage(id)) {

      return false;

    }

    closeMenu();

    context.setActiveMedia(id);

    context.setInfoPanelOpen(true);

    if (typeof onShowInfo === "function") {

      onShowInfo(id);

      return true;

    }

    return openImage(id);

  }


  // ================================================
  // 05. FAVORITES
  // ================================================

  function setFavorite(ids, favorite = null) {

    return perform(async () => {

      const images = requireImages(ids);

      if (
        images.some(
          image => image.state !== "active"
        )
      ) {

        throw new Error(
          "Архивные изображения недоступны для редактирования."
        );

      }

      const next = typeof favorite === "boolean"

        ? favorite

        : !images.every(image => image.favorite);

      const selected = images.map(
        image => image.id
      );

      const result = await data.setFavorite(

        selected,

        next,

        profileId

      );

      if (!isCurrent()) return result;

      context.showFeedback(

        next

          ? `Добавлено в избранное: ${selected.length}`

          : `Убрано из избранного: ${selected.length}`

      );

      notifyChanged("favorites", selected);

      return result;

    });

  }


  // ================================================
  // 06. VERIFIED CLIPBOARD CONTENT
  // ================================================

  function canCopy(ids) {

    const selected = normalizeIds(ids);

    if (!selected.length) return false;

    const images = resolveImages(selected);

    return (

      images.length === selected.length &&

      images.every(image =>

        image.publicLinkAvailable === true

      )

    );

  }

  function copyImages(

    ids,

    overrides = {}

  ) {

    if (!canInteract()) {

      return Promise.resolve(null);

    }

    const selected = normalizeIds(ids);

    if (!selected.length) {

      return Promise.resolve(null);

    }

    if (!canCopy(selected)) {

      context.showFeedback(

        "Не все изображения имеют подтверждённые публичные ссылки.",

        { type: "warning" }

      );

      return Promise.resolve(null);

    }

    closeMenu();

    setBusy(true);


    // Start preparing content directly
    // inside the user interaction.

    let contentPromise;

    try {

      contentPromise = Promise.resolve(

        media.buildCopyContent(

          selected,

          {

            profileId,

            overrides,

            signal

          }

        )

      ).then(result => {

        if (

          !result.complete ||

          !result.text

        ) {

          throw new Error(
            "Не все ссылки подтверждены."
          );

        }

        if (

          !isCurrent() ||

          !context.isVisible()

        ) {

          throw new DOMException(
            "Копирование отменено.",
            "AbortError"
          );

        }

        return result;

      });

    } catch (error) {

      setBusy(false);

      reportError(error);

      return Promise.resolve(null);

    }


    // Safari requires clipboard.write to begin
    // while user activation is still available.

    let clipboardPromise = null;

    try {

      if (

        typeof ClipboardItem !== "undefined" &&

        navigator.clipboard?.write

      ) {

        const blobPromise =
          contentPromise.then(result =>

            new Blob(

              [result.text],

              { type: "text/plain" }

            )

          );

        blobPromise.catch(() => {});

        clipboardPromise =
          navigator.clipboard.write([

            new ClipboardItem({

              "text/plain": blobPromise

            })

          ]);

        clipboardPromise.catch(() => {});

      }

    } catch {

      clipboardPromise = null;

    }

    return (async () => {

      try {

        const result = await contentPromise;

        if (

          !isCurrent() ||

          !context.isVisible()

        ) return null;

        try {

          if (clipboardPromise) {

            await clipboardPromise;

          } else {

            if (!navigator.clipboard?.writeText) {

              throw new Error(
                "Буфер обмена недоступен."
              );

            }

            await navigator.clipboard.writeText(
              result.text
            );

          }

          if (isCurrent()) {

            context.showFeedback(

              `Скопировано: ${selected.length}`

            );

          }

          return {

            ...result,

            copied: true

          };

        } catch {

          if (

            isCurrent() &&

            context.isVisible()

          ) {

            showCopyFallback(result.text);

          }

          return {

            ...result,

            copied: false

          };

        }

      } catch (error) {

        reportError(error);

        return null;

      } finally {

        setBusy(false);

      }

    })();

  }


  // ================================================
  // 07. DIALOG LIFECYCLE
  // ================================================

  function closeDialog({

    restoreFocus = true,

    force = false

  } = {}) {

    if (!dialog) return false;

    if (dialog.saving && !force) {

      return false;

    }

    const previous = dialog;

    dialog = null;

    if (previous.element.open) {

      previous.element.close();

    }

    previous.element.remove();

    if (

      restoreFocus &&

      previous.focus instanceof HTMLElement &&

      previous.focus.isConnected &&

      isCurrent()

    ) {

      previous.focus.focus({

        preventScroll: true

      });

    }

    return true;

  }

  function createDialog(title) {

    if (

      !isCurrent() ||

      !context.isVisible()

    ) return null;

    if (

      dialog &&

      !closeDialog()

    ) return null;

    closeMenu();

    const focus = document.activeElement;

    const element = createElement("dialog", {

      className:
        "gallery-comparison-dialog gallery-media-action-dialog",

      attributes: {

        "aria-label": title

      }

    });

    const header = createElement("header", {

      className: "gallery-dialog-header"

    });

    header.append(

      createActionText(

        "h2",

        "gallery-dialog-title",

        title

      ),

      createMediaActionButton({

        label: "Закрыть",

        icon: "close",

        className: "gallery-icon-button",

        onClick: () => closeDialog()

      })

    );

    const body = createElement("div", {

      className: "gallery-dialog-body"

    });

    const footer = createElement("footer", {

      className: "gallery-dialog-footer"

    });

    const error = createActionText(

      "p",

      "gallery-dialog-error",

      ""

    );

    error.hidden = true;

    error.setAttribute("role", "alert");

    body.append(error);

    element.append(

      header,

      body,

      footer

    );

    const state = {

      element,

      header,

      body,

      footer,

      error,

      focus,

      saving: false

    };

    dialog = state;

    element.addEventListener(

      "cancel",

      event => {

        event.preventDefault();

        event.stopPropagation();

        closeDialog();

      }

    );

    element.addEventListener(

      "keydown",

      event => {

        event.stopPropagation();

      }

    );

    getHost().append(element);

    function show() {

      if (

        dialog !== state ||

        !isCurrent()

      ) return false;

      try {

        element.showModal();

        return true;

      } catch (error) {

        closeDialog({ force: true });

        reportError(error);

        return false;

      }

    }

    function setError(message = "") {

      error.textContent = message;

      error.hidden = !message;

    }

    function setSaving(value) {

      state.saving = value === true;

      element.dataset.busy =
        String(state.saving);

      element.setAttribute(

        "aria-busy",

        String(state.saving)

      );

      for (const control of
        element.querySelectorAll(

          "button, input, select, textarea"

        )
      ) {

        control.disabled = state.saving;

      }

    }

    return {

      ...state,

      show,

      setError,

      setSaving

    };

  }


  // ================================================
  // 08. CLIPBOARD FALLBACK
  // ================================================

  function showCopyFallback(content) {

    const panel = createDialog("Копирование");

    if (!panel) return false;

    const output = createElement("textarea", {

      className:
        "gallery-textarea gallery-copy-output",

      attributes: {

        readonly: "",

        "aria-label": "Подготовленные ссылки"

      }

    });

    output.value = content;

    const hint = createActionText(

      "p",

      "gallery-field-description",

      "Автоматическое копирование недоступно. Скопируйте подготовленный текст вручную."

    );

    panel.body.append(hint, output);

    const selectButton = createMediaActionButton({

      label: "Выделить всё",

      icon: "copy",

      onClick: () => {

        output.focus();

        output.select();

      }

    });

    const closeButton = createMediaActionButton({

      label: "Закрыть",

      className: "gallery-primary-button",

      onClick: () => closeDialog()

    });

    panel.footer.append(

      selectButton,

      closeButton

    );

    if (!panel.show()) return false;

    output.focus();

    output.select();

    return true;

  }


  // ================================================
  // 09. RENAME IMAGE
  // ================================================

  function renameImage(id) {

    if (!canInteract()) return false;

    const image = getImage(id);

    if (

      !image ||

      image.state !== "active"

    ) return false;

    const panel = createDialog(
      "Переименование"
    );

    if (!panel) return false;

    const label = createElement("label", {

      className: "gallery-field"

    });

    const input = createElement("input", {

      className: "gallery-input",

      attributes: {

        type: "text",

        maxlength: "180",

        required: "",

        autocomplete: "off",

        "aria-label": "Название изображения"

      }

    });

    input.value = image.name;

    label.append(

      createActionText(

        "span",

        "gallery-field-label",

        "Название"

      ),

      input

    );

    panel.body.append(label);

    async function save() {

      if (

        !isCurrent() ||

        !context.isVisible() ||

        busy

      ) return;

      const name = input.value.trim();

      if (

        !name ||

        name.length > 180

      ) {

        panel.setError(
          "Введите корректное название."
        );

        return;

      }

      if (name === image.name) {

        closeDialog();

        return;

      }

      panel.setError();

      panel.setSaving(true);

      setBusy(true);

      try {

        await data.updateImage(

          id,

          { name },

          { profileId }

        );

        if (isCurrent()) {

          closeDialog({ force: true });

          context.showFeedback(
            "Название изменено."
          );

          notifyChanged("rename", [id]);

        }

      } catch (error) {

        if (isCurrent()) {

          panel.setSaving(false);

          panel.setError(

            error?.message ||

            "Не удалось изменить название."

          );

        }

      } finally {

        setBusy(false);

      }

    }

    panel.footer.append(

      createMediaActionButton({

        label: "Отмена",

        onClick: () => closeDialog()

      }),

      createMediaActionButton({

        label: "Сохранить",

        className: "gallery-primary-button",

        onClick: () => void save()

      })

    );

    input.addEventListener(

      "keydown",

      event => {

        if (event.key === "Enter") {

          event.preventDefault();

          void save();

        }

      }

    );

    if (!panel.show()) return false;

    input.focus();

    input.select();

    return true;

  }


  // ================================================
  // 10. EDIT IMAGE TAGS
  // ================================================

  function editTags(ids) {

    if (!canInteract()) return false;

    let images;

    try {

      images = requireImages(ids);

    } catch (error) {

      reportError(error);

      return false;

    }

    if (

      images.some(
        image => image.state !== "active"
      )

    ) return false;

    const selected = images.map(
      image => image.id
    );

    const single = images.length === 1;

    const panel = createDialog("Теги");

    if (!panel) return false;

    function createTagField(label, value = "") {

      const field = createElement("label", {

        className: "gallery-field"

      });

      const input = createElement("textarea", {

        className: "gallery-textarea",

        attributes: {

          rows: "3",

          placeholder:
            "Теги через запятую или новую строку"

        }

      });

      input.value = value;

      field.append(

        createActionText(

          "span",

          "gallery-field-label",

          label

        ),

        input

      );

      panel.body.append(field);

      return input;

    }

    const additions = createTagField(

      single ? "Теги изображения" : "Добавить теги",

      single

        ? (images[0].tags ?? []).join("\n")

        : ""

    );

    const removals = single

      ? null

      : createTagField("Удалить теги");

    if (!single) {

      panel.body.append(

        createActionText(

          "p",

          "gallery-field-description",

          `Изменения применяются к выбранным изображениям: ${selected.length}. Остальные теги сохраняются.`

        )

      );

    }

    function parseTags(value) {

      const tags = new Map();

      for (const part of value.split(/[,\n]+/)) {

        const tag = part.trim();

        if (!tag) continue;

        tags.set(

          tag.toLocaleLowerCase("ru-RU"),

          tag

        );

      }

      const result = [...tags.values()];

      if (

        result.length > 100 ||

        result.some(tag => tag.length > 60)

      ) {

        throw new Error(

          "Допустимо до 100 тегов длиной не более 60 символов."

        );

      }

      return result;

    }

    async function save() {

      if (

        !isCurrent() ||

        !context.isVisible() ||

        busy

      ) return;

      panel.setError();

      let add;

      let remove;

      try {

        add = parseTags(additions.value);

        remove = removals

          ? parseTags(removals.value)

          : [];

      } catch (error) {

        panel.setError(error.message);

        return;

      }

      panel.setSaving(true);

      setBusy(true);

      try {

        if (single) {

          await data.updateImage(

            selected[0],

            { tags: add },

            { profileId }

          );

        } else {

          await data.updateTags(

            selected,

            {

              add,

              remove,

              profileId

            }

          );

        }

        if (isCurrent()) {

          closeDialog({ force: true });

          context.showFeedback(
            "Теги сохранены."
          );

          notifyChanged("tags", selected);

        }

      } catch (error) {

        if (isCurrent()) {

          panel.setSaving(false);

          panel.setError(

            error?.message ||

            "Не удалось сохранить теги."

          );

        }

      } finally {

        setBusy(false);

      }

    }

    panel.footer.append(

      createMediaActionButton({

        label: "Отмена",

        onClick: () => closeDialog()

      }),

      createMediaActionButton({

        label: "Сохранить",

        className: "gallery-primary-button",

        onClick: () => void save()

      })

    );

    if (!panel.show()) return false;

    additions.focus();

    return true;

  }


  // ================================================
  // 11. CONTEXT MENU LIFECYCLE
  // ================================================

  function closeMenu({

    restoreFocus = false

  } = {}) {

    if (!menu) return false;

    const previous = menu;

    menu = null;

    document.removeEventListener(

      "pointerdown",

      previous.outside,

      true

    );

    document.removeEventListener(

      "keydown",

      previous.keyboard,

      true

    );

    previous.element.remove();

    if (

      restoreFocus &&

      previous.focus instanceof HTMLElement &&

      previous.focus.isConnected &&

      isCurrent()

    ) {

      previous.focus.focus({

        preventScroll: true

      });

    }

    return true;

  }

  function showMenu({

    actions,

    x,

    y,

    label = "Действия"

  }) {

    if (!canInteract()) return false;

    closeMenu();

    const host = getHost();

    const focus = document.activeElement;

    const panel = createElement("div", {

      className: "gallery-context-menu",

      attributes: {

        role: "menu",

        "aria-label": label

      }

    });

    panel.tabIndex = -1;

    for (const action of actions) {

      if (action === null || action.divider) {

        panel.append(

          createElement("div", {

            className:
              "gallery-context-divider",

            attributes: {

              role: "separator"

            }

          })

        );

        continue;

      }

      if (action.hidden) continue;

      const control = createMediaActionButton({

        label: action.label,

        icon: action.icon,

        className: "gallery-context-item",

        disabled: action.disabled === true,

        danger: action.danger === true,

        onClick: event => {

          event.stopPropagation();

          closeMenu({

            restoreFocus: true

          });

          if (!canInteract()) return;

          try {

            Promise.resolve(

              action.execute?.()

            ).catch(reportError);

          } catch (error) {

            reportError(error);

          }

        }

      });

      control.setAttribute("role", "menuitem");

      panel.append(control);

    }

    if (!panel.children.length) {

      return false;

    }

    host.append(panel);

    const bounds = host.getBoundingClientRect();

    const size = panel.getBoundingClientRect();

    panel.style.left = `${Math.max(

      4,

      Math.min(

        x - bounds.left,

        bounds.width - size.width - 4

      )

    )}px`;

    panel.style.top = `${Math.max(

      4,

      Math.min(

        y - bounds.top,

        bounds.height - size.height - 4

      )

    )}px`;

    function outside(event) {

      if (!panel.contains(event.target)) {

        closeMenu();

      }

    }

    function keyboard(event) {

      if (event.key === "Escape") {

        event.preventDefault();

        event.stopPropagation();

        closeMenu({

          restoreFocus: true

        });

        return;

      }

      if (

        !panel.contains(
          document.activeElement
        )

      ) return;

      if (event.key === "Tab") {

        event.preventDefault();

        closeMenu({

          restoreFocus: true

        });

        return;

      }

      if (

        ![

          "ArrowDown",

          "ArrowUp",

          "Home",

          "End"

        ].includes(event.key)

      ) return;

      const controls = [

        ...panel.querySelectorAll(

          "button:not(:disabled)"

        )

      ];

      if (!controls.length) return;

      const index = controls.indexOf(

        document.activeElement

      );

      let next;

      switch (event.key) {

        case "Home":

          next = 0;

          break;

        case "End":

          next = controls.length - 1;

          break;

        case "ArrowDown":

          next = (index + 1) % controls.length;

          break;

        default:

          next = index < 0

            ? controls.length - 1

            : (

                index - 1 +

                controls.length

              ) % controls.length;

      }

      event.preventDefault();

      event.stopPropagation();

      controls[next]?.focus({

        preventScroll: true

      });

    }

    menu = {

      element: panel,

      outside,

      keyboard,

      focus

    };

    document.addEventListener(

      "pointerdown",

      outside,

      true

    );

    document.addEventListener(

      "keydown",

      keyboard,

      true

    );

    const first = panel.querySelector(

      "button:not(:disabled)"

    );

    (first || panel).focus({

      preventScroll: true

    });

    return true;

  }


  // ================================================
  // 12. COPY FORMAT MENU
  // ================================================

  function openCopyMenu(ids, x, y) {

    const selected = normalizeIds(ids);

    if (!selected.length) return false;

    const current = settings.getSection(

      "copy",

      profileId

    );

    const available = canCopy(selected);

    return showMenu({

      x,

      y,

      label: "Формат копирования",

      actions: [

        {

          label: "Копировать по умолчанию",

          icon: "copy",

          disabled: !available,

          execute: () => copyImages(selected)

        },

        null,

        ...GALLERY_COPY_FORMATS.map(format => ({

          label: format.label,

          icon: format.id === current.format

            ? "check"

            : null,

          disabled: !available,

          execute: () => copyImages(

            selected,

            { format: format.id }

          )

        }))

      ]

    });

  }


  // ================================================
  // 13. IMAGE CONTEXT ACTIONS
  // ================================================

  function openContextMenu({

    mediaId,

    x,

    y

  } = {}) {

    if (!canInteract()) return false;

    const image = getImage(mediaId);

    if (!image) return false;

    let selected = getSelectedIds();

    if (!selected.includes(mediaId)) {

      context.replaceSelection([mediaId]);

      selected = [mediaId];

    }

    context.setActiveMedia(mediaId);

    const images = resolveImages(selected);

    const single = selected.length === 1;

    const active = images.length > 0 &&

      images.every(
        item => item.state === "active"
      );

    const allFavorite = images.length > 0 &&

      images.every(item => item.favorite);

    const copyAvailable = canCopy(selected);

    const actions = [

      {

        label: "Открыть",

        icon: "gallery",

        hidden: !single,

        execute: () => openImage(mediaId)

      },

      {

        label: "Быстрый просмотр",

        icon: "eye",

        hidden: !single,

        execute: () => quickLook(mediaId)

      },

      {

        label: "Информация",

        icon: "info",

        hidden: !single,

        execute: () => showInformation(mediaId)

      },

      null,

      {

        label: "Копировать",

        icon: "copy",

        disabled: !copyAvailable,

        execute: () => copyImages(selected)

      },

      {

        label: "Копировать как…",

        icon: "link",

        disabled: !copyAvailable,

        execute: () => openCopyMenu(

          selected,

          x,

          y

        )

      }

    ];

    if (active) {

      actions.push(

        null,

        {

          label: allFavorite

            ? "Убрать из избранного"

            : "В избранное",

          icon: "star",

          execute: () => setFavorite(

            selected,

            !allFavorite

          )

        },

        {

          label: "Переименовать",

          icon: "edit",

          hidden: !single,

          execute: () => renameImage(mediaId)

        },

        {

          label: "Редактировать теги",

          icon: "tag",

          execute: () => editTags(selected)

        }

      );

    }


    // Management can extend the context menu
    // without changing the existing actions.

    if (typeof extraActions === "function") {

      const extensions = extraActions({

        ids: [...selected],

        images,

        active,

        single,

        mediaId

      });

      if (

        Array.isArray(extensions) &&

        extensions.length

      ) {

        actions.push(null, ...extensions);

      }

    }

    return showMenu({

      x,

      y,

      label: single

        ? image.name

        : `Выбрано: ${selected.length}`,

      actions

    });

  }


  // ================================================
  // 14. KEYBOARD SHORTCUTS
  // ================================================

  function handleKeyboard(event) {

    if (

      !canInteract() ||

      event.defaultPrevented ||

      event.isComposing ||

      isEditableTarget(event.target)

    ) return false;

    const key = event.key.toLowerCase();

    const modifier =

      event.metaKey ||

      event.ctrlKey;

    const selected = getSelectedIds();

    const state = context.getState();

    const active = state.activeMediaId &&

      getImage(state.activeMediaId)

      ? state.activeMediaId

      : selected[0] ?? null;

    function consume() {

      event.preventDefault();

      event.stopPropagation();

    }

    if (

      modifier &&

      !event.altKey &&

      key === "a"

    ) {

      consume();

      context.replaceSelection(

        getOrderedIds()

      );

      return true;

    }

    if (

      modifier &&

      !event.altKey &&

      key === "c" &&

      selected.length

    ) {

      consume();

      void copyImages(selected);

      return true;

    }

    if (

      key === "escape" &&

      selected.length

    ) {

      consume();

      context.clearSelection();

      return true;

    }

    if (

      !modifier &&

      !event.altKey &&

      event.code === "Space" &&

      active

    ) {

      if (

        event.target instanceof HTMLElement &&

        event.target.closest(

          "button:not(.gallery-photo-main), " +

          "a, [role='menuitem']"

        )

      ) return false;

      consume();

      if (!event.repeat) {

        quickLook(active);

      }

      return true;

    }

    if (

      modifier &&

      key === "i" &&

      active

    ) {

      consume();

      showInformation(active);

      return true;

    }

    return false;

  }


  // ================================================
  // 15. VISIBILITY AND CLEANUP
  // ================================================

  function onVisibilityChange(visible) {

    if (visible !== true) {

      closeMenu();

      closeDialog({

        restoreFocus: false,

        force: true

      });

    }

  }

  function destroy() {

    if (disposed) return;

    disposed = true;

    closeMenu();

    closeDialog({

      restoreFocus: false,

      force: true

    });

    signal.removeEventListener(

      "abort",

      destroy

    );

  }

  if (signal.aborted) {

    destroy();

  } else {

    signal.addEventListener(

      "abort",

      destroy,

      { once: true }

    );

  }


  // ================================================
  // 16. PUBLIC INTERFACE
  // ================================================

  return Object.freeze({

    version: GALLERY_MEDIA_ACTIONS_VERSION,

    isBusy: () => busy,

    hasOpenMenu: () => Boolean(menu),

    hasOpenDialog: () => Boolean(dialog),

    getSelectedIds,

    canCopy,

    openImage,

    quickLook,

    showInformation,

    setFavorite,

    copyImages,

    renameImage,

    editTags,

    openCopyMenu,

    openContextMenu,

    showMenu,

    closeMenu,

    closeDialog,

    handleKeyboard,

    onVisibilityChange,

    destroy,

    getDiagnostics: () => ({

      version: GALLERY_MEDIA_ACTIONS_VERSION,

      profileId,

      busy,

      menuOpen: Boolean(menu),

      dialogOpen: Boolean(dialog),

      selected: getSelectedIds().length,

      disposed

    })

  });

}


export default createMediaActions;
