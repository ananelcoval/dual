
// ==================================================
// DUAL. — Gallery Media Integration
// Version 1.2.0
// ==================================================

import galleryData from "./data.js";
import gallerySettings from "./settings.js";
import {

  buildCollection,

  createFolderIndex,

  createImagePredicate,

  matchesQuery,

  tokenizeQuery,

  validateFilters

} from "./query.js";
import mediaService
  from "../../engines/hosting/service.js";
import {
  getActiveProfileId,
  isValidProfile
} from "../../core/profiles.js";

export const GALLERY_MEDIA_VERSION = "1.2.0";

const MEDIA_ID_PATTERN =
  /^media-[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;

const PROCESSING_MODES = Object.freeze([
  "smart",
  "detail",
  "compact",
  "original"
]);

const DUPLICATE_POLICIES = Object.freeze([
  "ask",
  "reuse",
  "skip",
  "allow"
]);


// ==================================================
// Errors and validation
// ==================================================

export class GalleryMediaError extends Error {

  constructor(message, code, details = null) {

    super(message);

    this.name = "GalleryMediaError";
    this.code = code;
    this.details = details;

  }

}

function fail(message, code, details = null) {

  throw new GalleryMediaError(
    message,
    code,
    details
  );

}

function validateProfile(profileId) {

  if (
    !["ananel", "milena"].includes(profileId) ||
    !isValidProfile(profileId)
  ) {

    fail(
      "Пространство недоступно.",
      "INVALID_PROFILE"
    );

  }

  return profileId;

}

function validateId(id) {

  if (
    typeof id !== "string" ||
    !MEDIA_ID_PATTERN.test(id)
  ) {

    fail(
      "Некорректный ID изображения.",
      "INVALID_MEDIA_ID"
    );

  }

  return id;

}

function normalizeIds(ids) {

  if (!Array.isArray(ids)) {

    fail(
      "Некорректный список изображений.",
      "INVALID_MEDIA_LIST"
    );

  }

  return [...new Set(ids.map(validateId))];

}

function validateVisibility(visibility) {

  if (!["public", "private"].includes(visibility)) {

    fail(
      "Некорректная видимость изображения.",
      "INVALID_VISIBILITY"
    );

  }

  return visibility;

}

function checkAbort(signal) {

  if (signal?.aborted) {

    throw new DOMException(
      "Операция отменена.",
      "AbortError"
    );

  }

}

function requireConfirmation(confirmed) {

  if (confirmed !== true) {

    fail(
      "Требуется подтверждение.",
      "CONFIRMATION_REQUIRED"
    );

  }

}

function normalizeName(name) {

  if (name == null || name === "") return null;

  if (
    typeof name !== "string" ||
    !name.trim() ||
    name.trim().length > 180
  ) {

    fail(
      "Некорректное название изображения.",
      "INVALID_NAME"
    );

  }

  return name.trim();

}

function errorDetails(error) {

  return {

    code:
      error?.code || "GALLERY_MEDIA_ERROR",

    message:
      error?.message || "Неизвестная ошибка."

  };

}

function notifySafely(callback, value) {

  if (typeof callback !== "function") return;

  try {

    Promise.resolve(callback(value))
      .catch(() => {

        console.warn(
          "[DUAL Gallery] Media callback failed."
        );

      });

  } catch {

    console.warn(
      "[DUAL Gallery] Media callback failed."
    );

  }

}


// ==================================================
// Media presentation
// ==================================================

function getExtension(metadata) {

  if (!metadata) return null;

  const extensions = {

    "image/png": "PNG",

    "image/jpeg": "JPEG",

    "image/webp": "WEBP",

    "image/gif": "GIF",

    "image/avif": "AVIF"

  };

  return extensions[metadata.mimeType] ?? null;

}

function getDisplayName(organization, media) {

  return organization?.name ||

    media?.name ||

    media?.originalName ||

    organization?.id ||

    "Изображение";

}

function getOptimization(original, processed) {

  const originalBytes = original?.size ?? null;

  const processedBytes = processed?.size ?? null;

  if (
    !Number.isFinite(originalBytes) ||
    !Number.isFinite(processedBytes) ||
    originalBytes <= 0
  ) {

    return {

      originalBytes,

      processedBytes,

      savedBytes: null,

      savedPercent: null

    };

  }

  const savedBytes =
    originalBytes - processedBytes;

  return {

    originalBytes,

    processedBytes,

    savedBytes,

    savedPercent:

      Math.round(
        savedBytes / originalBytes * 10000
      ) / 100

  };

}

function createImageView(
  organization,
  state
) {

  const media = state?.media ?? null;

  const original = media?.original ?? null;

  const processed = media?.processed ?? null;

  const metadata = processed || original;

  return {

    id: organization.id,

    reference: `media:${organization.id}`,

    name: getDisplayName(
      organization,
      media
    ),

    originalName:
      media?.originalName ?? null,

    ownerScope: organization.ownerScope,

    folderId: organization.folderId,

    state: organization.state,

    favorite: organization.favorite,

    tags: [...organization.tags],

    stackId: organization.stackId,

    publications:
      structuredClone(organization.publications),

    bindings:
      structuredClone(organization.bindings),

    createdAt: organization.createdAt,

    updatedAt: organization.updatedAt,

    visibility: media?.visibility ?? null,

    status: media?.status ?? null,

    missing: media === null,

    published:
      media?.status === "published",

    publicLinkAvailable: Boolean(

      media?.visibility === "public" &&

      state?.publication?.url &&

      state?.publication?.verifiedAt

    ),

    format: getExtension(metadata),

    mimeType: metadata?.mimeType ?? null,

    width: metadata?.width ?? null,

    height: metadata?.height ?? null,

    size: metadata?.size ?? null,

    hasAlpha: metadata?.hasAlpha ?? null,

    original:
      original ? { ...original } : null,

    processed:
      processed ? { ...processed } : null,

    optimization:
      getOptimization(original, processed),

    warnings: [...(state?.job?.warnings || [])],

    lastError: state?.job?.lastError ?? null,

    processingMode: state?.job?.mode ?? null,

    requiresTransparencyApproval: Boolean(

      state?.job?.requireTransparency &&

      !state?.job?.allowOpaque &&

      processed &&

      processed.hasAlpha !== true

    ),

    mediaRevision: state?.revision ?? null

  };

}


// ==================================================
// Copy formatting
// ==================================================

function escapeHTML(value) {

  return String(value)

    .replace(/&/g, "&amp;")

    .replace(/</g, "&lt;")

    .replace(/>/g, "&gt;")

    .replace(/"/g, "&quot;")

    .replace(/'/g, "&#39;");

}

function escapeMarkdown(value) {

  return String(value)

    .replace(/\\/g, "\\\\")

    .replace(/\[/g, "\\[")

    .replace(/\]/g, "\\]")

    .replace(/[\r\n]+/g, " ");

}

function formatPublicLink(
  url,
  name,
  settings
) {

  switch (settings.format) {

    case "url":

      return url;

    case "bbcode":

      return `[img]${url}[/img]`;

    case "bbcode-sized":

      return (
        `[img=${settings.sizedWidth}]` +
        `${url}[/img]`
      );

    case "bbcode-link":

      return (
        `[url=${url}]` +
        `[img]${url}[/img][/url]`
      );

    case "html":

      return (
        `<img src="${escapeHTML(url)}" ` +
        `alt="${escapeHTML(name)}">`
      );

    case "markdown":

      return `![${escapeMarkdown(name)}](${url})`;

    case "custom":

      return settings.customTemplate.replace(

        /\{(url|name)\}/g,

        (_, key) => key === "url"
          ? url
          : name

      );

    default:

      fail(
        "Неизвестный формат копирования.",
        "INVALID_COPY_FORMAT"
      );

  }

}


// ==================================================
// Integration service factory
// ==================================================

export function createGalleryMedia({

  data = galleryData,

  settings = gallerySettings,

  service = mediaService,

  activeProfile = getActiveProfileId,

  clipboard = null

} = {}) {

  const resources = new Set();

  let resourceGeneration = 0;


  // ================================================
  // Initialization and ownership
  // ================================================

  async function initialize(profileId) {

    validateProfile(profileId);

    await Promise.all([

      data.initialize(),

      settings.initialize(profileId)

    ]);

    return profileId;

  }

  function requireOrganization(
    id,
    profileId,
    { activeOnly = false } = {}
  ) {

    validateId(id);

    const image = data.getImage(
      id,
      profileId
    );

    if (!image) {

      fail(
        "Изображение недоступно.",
        "GALLERY_IMAGE_NOT_FOUND"
      );

    }

    if (
      activeOnly &&
      image.state !== "active"
    ) {

      fail(
        "Изображение находится в архиве.",
        "GALLERY_IMAGE_ARCHIVED"
      );

    }

    return image;

  }

  function verifyOwnership(
    organization,
    media,
    profileId
  ) {

    if (
      !media ||

      media.id !== organization.id ||

      media.ownerScope !== organization.ownerScope ||

      ![profileId, "shared"].includes(
        media.ownerScope
      )
    ) {

      fail(
        "Принадлежность изображения не подтверждена.",
        "MEDIA_OWNER_SCOPE_MISMATCH"
      );

    }

  }

  async function requireMedia(
    organization,
    profileId
  ) {

    const record = await service.getMedia(

      organization.id,

      { scope: profileId }

    );

    if (!record) {

      fail(
        "Файл изображения не найден.",
        "MEDIA_NOT_FOUND"
      );

    }

    verifyOwnership(
      organization,
      record.media,
      profileId
    );

    return record;

  }


  // ================================================
  // Import destination
  // ================================================

  async function resolveImportContext({

    profileId = activeProfile(),

    folderId = null,

    visibility = null,

    overrides = {}

  } = {}) {

    await initialize(profileId);

    let folder = null;

    if (folderId !== null) {

      folder = data.getFolder(
        folderId,
        profileId
      );

      if (
        !folder ||
        folder.state !== "active"
      ) {

        fail(
          "Папка недоступна.",
          "INVALID_IMPORT_FOLDER"
        );

      }

    }

    const ownerScope =
      folder?.ownerScope || profileId;

    if (
      ![profileId, "shared"].includes(ownerScope)
    ) {

      fail(
        "Папка принадлежит другому пространству.",
        "INVALID_IMPORT_OWNER"
      );

    }

    const effectiveVisibility =
      validateVisibility(

        visibility ??

        data.resolveFolderVisibility(
          folderId,
          profileId
        )

      );

    const effectiveSettings =
      settings.resolveImportSettings({

        profileId,

        folderSettings:
          folder?.settings ?? {},

        overrides,

        visibility: effectiveVisibility

      });

    if (
      !PROCESSING_MODES.includes(
        effectiveSettings.mode
      )
    ) {

      fail(
        "Неизвестный режим обработки.",
        "INVALID_PROCESSING_MODE"
      );

    }

    if (
      !DUPLICATE_POLICIES.includes(
        effectiveSettings.duplicatePolicy
      )
    ) {

      fail(
        "Неизвестная политика дубликатов.",
        "INVALID_DUPLICATE_POLICY"
      );

    }

    return {

      profileId,

      folderId,

      ownerScope,

      visibility: effectiveVisibility,

      settings: effectiveSettings

    };

  }


  // ================================================
  // Read one Gallery image
  // ================================================

  async function getImage(
    id,
    {
      profileId = activeProfile(),
      signal
    } = {}
  ) {

    await initialize(profileId);

    checkAbort(signal);

    const organization = data.getImage(
      validateId(id),
      profileId
    );

    if (!organization) return null;

    const state = await service.getMediaState(

      id,

      { scope: profileId }

    );

    checkAbort(signal);

    if (state) {

      verifyOwnership(
        organization,
        state.media,
        profileId
      );

    }

    return createImageView(
      organization,
      state
    );

  }


  // ================================================
  // Read Gallery collections
  // ================================================

  async function listImages({

    profileId = activeProfile(),

    folderId,

    includeDescendants = false,

    archived = false,

    favoritesOnly = false,

    offset = 0,

    limit = 100,

    signal

  } = {}) {

    await initialize(profileId);

    if (
      !Number.isSafeInteger(offset) ||
      offset < 0 ||
      !Number.isSafeInteger(limit) ||
      limit < 1 ||
      limit > 500
    ) {

      fail(
        "Некорректные параметры страницы.",
        "INVALID_PAGINATION"
      );

    }

    checkAbort(signal);

    let organizations;

    if (
      folderId !== undefined &&
      !archived
    ) {

      organizations = data.getFolderImages(

        folderId,

        {
          profileId,
          includeDescendants
        }

      );

    } else {

      organizations = data.getLibrary(

        profileId,

        { archived }

      ).images;

      if (folderId !== undefined) {

        organizations = organizations.filter(

          image => image.folderId === folderId

        );

      }

    }

    if (favoritesOnly) {

      organizations = organizations.filter(

        image => image.favorite

      );

    }

    const total = organizations.length;

    const selected = organizations.slice(

      offset,

      offset + limit

    );

    const items = [];

    for (const organization of selected) {

      checkAbort(signal);

      const state = await service.getMediaState(

        organization.id,

        { scope: profileId }

      );

      checkAbort(signal);

      if (state) {

        verifyOwnership(

          organization,

          state.media,

          profileId

        );

      }

      items.push(

        createImageView(
          organization,
          state
        )

      );

    }

    return {

      items,

      total,

      offset,

      limit,

      hasMore: offset + items.length < total

    };

  }

// ================================================
// Complete Gallery collection queries
// ================================================

  async function queryCollection({

    profileId = activeProfile(),

    folderId = undefined,

    includeDescendants = false,

    archived = false,

    favoritesOnly = false,

    query = "",

    filters = {},

    presentation = {},

    manualOrder = [],

    signal

  } = {}) {

    await initialize(profileId);

    checkAbort(signal);

    const normalizedQuery = String(
      query ?? ""
    ).slice(0, 2000);

    const normalizedFilters =
      validateFilters(filters);

    const tokens =
      tokenizeQuery(normalizedQuery);


    // Retry once if the organization changes
    // while metadata is being collected.

    for (let attempt = 0; attempt < 2; attempt++) {

      checkAbort(signal);

      const activeLibrary =
        data.getLibrary(profileId);

      const library = archived

        ? data.getLibrary(profileId, {
            archived: true
          })

        : activeLibrary;

      const revision = library.revision;


      // Include active parent folders when
      // resolving archived image paths.

      const folders = [

        ...new Map(

          [

            ...activeLibrary.folders,

            ...library.folders

          ].map(folder => [

            folder.id,

            folder

          ])

        ).values()

      ];


      const folderIndex =
        createFolderIndex(folders);

      const images = [];

      const knownIds = new Set();

      let offset = 0;

      let consistent = true;


      // Read metadata in bounded pages.
      // No image resources are acquired here.

      while (true) {

        checkAbort(signal);

        const page = await listImages({

          profileId,

          folderId,

          includeDescendants,

          archived,

          favoritesOnly,

          offset,

          limit: 500,

          signal

        });

        checkAbort(signal);

        const currentRevision =
          data.getLibrary(profileId).revision;

        if (currentRevision !== revision) {

          consistent = false;

          break;

        }

        for (const image of page.items) {

          if (knownIds.has(image.id)) {

            continue;

          }

          knownIds.add(image.id);

          images.push(image);

        }

        if (

          !page.hasMore ||

          !page.items.length

        ) break;

        offset += page.items.length;

      }

      if (!consistent) {

        continue;

      }


      // Search organization and file metadata first.
      // Only resolve public links for candidates
      // that do not already match the text query.

      const publicURLs = new Map();

      const linkWarnings = [];


      if (tokens.length) {

        const matchesFilters =
          createImagePredicate({

            filters: normalizedFilters,

            folderIndex

          });

        const candidates = images.filter(image =>

          image.publicLinkAvailable &&

          matchesFilters(image) &&

          !matchesQuery(

            image,

            tokens,

            folderIndex

          )

        );


        // Bound concurrent link lookups.

        let cursor = 0;

        async function resolveNextLink() {

          while (cursor < candidates.length) {

            checkAbort(signal);

            const image =
              candidates[cursor++];

            try {

              const link = await getPublicLink(

                image.id,

                { profileId }

              );

              checkAbort(signal);

              if (link?.url) {

                publicURLs.set(

                  image.id,

                  link.url

                );

              }

            } catch (error) {

              checkAbort(signal);

              if (error?.name === "AbortError") {

                throw error;

              }

              linkWarnings.push({

                id: image.id,

                code:

                  error?.code ||

                  "PUBLIC_LINK_LOOKUP_FAILED"

              });

            }

          }

        }

        await Promise.all(

          Array.from({

            length: Math.min(

              4,

              candidates.length

            )

          }, () => resolveNextLink())

        );

      }

      checkAbort(signal);


      // Do not combine different organization
      // revisions in a single collection.

      if (

        data.getLibrary(profileId).revision

        !== revision

      ) {

        continue;

      }


      const collection = buildCollection(

        images,

        {

          folders,

          query: normalizedQuery,

          filters: normalizedFilters,

          presentation,

          publicURLs,

          manualOrder,

          folderId,

          includeDescendants,

          favoritesOnly,

          archived

        }

      );

      return {

        ...collection,

        profileId,

        revision,

        sourceCount: images.length,

        archived,

        favoritesOnly,

        folderId: folderId ?? null,

        includeDescendants,

        warnings: linkWarnings,

        searchComplete: linkWarnings.length === 0

      };

    }


    fail(

      "Медиатека изменилась во время загрузки. Повторите действие.",

      "COLLECTION_REVISION_CONFLICT"

    );

  }

  // ================================================
  // Attach existing media
  // ================================================

  async function attachMedia(

    id,

    {

      profileId = activeProfile(),

      folderId = null,

      visibility = null,

      name = null,

      tags = [],

      signal

    } = {}

  ) {

    validateId(id);

    const context = await resolveImportContext({

      profileId,

      folderId,

      visibility

    });

    checkAbort(signal);

    const record = await service.getMedia(

      id,

      { scope: profileId }

    );

    checkAbort(signal);

    if (!record) {

      fail(
        "Изображение не найдено.",
        "MEDIA_NOT_FOUND"
      );

    }

    if (
      record.media.ownerScope !== context.ownerScope
    ) {

      fail(
        "Области владения не совпадают.",
        "MEDIA_OWNER_SCOPE_MISMATCH"
      );

    }

    if (
      record.media.visibility !== context.visibility
    ) {

      fail(
        "Видимость изображения не совпадает.",
        "VISIBILITY_MISMATCH"
      );

    }

    const existing = data.getImage(
      id,
      profileId
    );

    if (existing) {

      verifyOwnership(
        existing,
        record.media,
        profileId
      );

      return {

        id,

        attached: false,

        alreadyAttached: true,

        archived:
          existing.state === "archived",

        image: await getImage(
          id,
          { profileId }
        )

      };

    }

    await data.attachImage(

      record.media,

      {

        profileId,

        folderId,

        name: normalizeName(name),

        tags

      }

    );

    return {

      id,

      attached: true,

      alreadyAttached: false,

      archived: false,

      image: await getImage(
        id,
        { profileId }
      )

    };

  }


  // ================================================
  // Import images
  // ================================================

  async function importImages(

    input,

    {

      profileId = activeProfile(),

      folderId = null,

      visibility = null,

      overrides = {},

      names = null,

      tags = [],

      confirmedDuplicate = false,

      preferredStorageId = null,
      
      mediaIds = null,

      expectedOwnerScope = null,
      
      signal,

      onProgress

    } = {}

  ) {

    const files = Array.from(input || []);

    if (!files.length) {

      fail(
        "Выберите изображения.",
        "EMPTY_IMPORT"
      );

    }

    const context = await resolveImportContext({

      profileId,

      folderId,

      visibility,

      overrides

    });
    
    if (

      expectedOwnerScope !== null &&

      context.ownerScope !== expectedOwnerScope

    ) {

      fail(

        "Принадлежность папки изменилась.",

        "IMPORT_OWNER_CHANGED"

      );

    }
    
    const policy = context.settings.duplicatePolicy;

    const customNames = files.map((_, index) =>

      normalizeName(
        names?.[index] ?? null
      )

    );

    if (policy === "allow") {

      requireConfirmation(confirmedDuplicate);

    }

    checkAbort(signal);

    const imported = await service.importImages(

      files,

      {

        visibility: context.visibility,

        ownerScope: context.ownerScope,

        mode: context.settings.mode,

        requireTransparency:
          context.settings.preserveTransparency,

        allowOpaque: false,

        preferredStorageId,
        
        mediaIds,
        
        duplicatePolicy:

          policy === "allow"
            ? "allow"
            : "report",

        confirmedDuplicate:
          policy === "allow" &&
          confirmedDuplicate === true,

        signal,

        onProgress: progress => {

          notifySafely(onProgress, {

            ...progress,

            source: "hosting",

            profileId

          });

        }

      }

    );

    const results = [];

    for (const item of imported.results) {

      let result = {

        ...item,

        attached: false,

        reused: false,

        skipped: false,

        requiresDecision: false

      };

      if (item.duplicate) {

        if (policy === "ask") {

          result.requiresDecision = true;

          results.push(result);

          continue;

        }

        if (policy === "skip") {

          result.skipped = true;

          results.push(result);

          continue;

        }

      }

      const shouldAttach =

        item.ready === true ||

        (

          item.duplicate === true &&

          policy === "reuse"

        );

      if (shouldAttach && item.id) {

        try {

          // The source has already been saved by
          // Hosting. Gallery attachment is a
          // separate organizational operation.

          const attachment = await attachMedia(

            item.id,

            {

              profileId,

              folderId,

              visibility: context.visibility,

              name: customNames[item.index],

              tags

            }

          );

          result = {

            ...result,

            attached: attachment.attached,

            alreadyAttached:
              attachment.alreadyAttached,

            archived: attachment.archived,

            reused:
              item.duplicate === true,

            image: attachment.image,

            requiresDecision:
              attachment.archived

          };

        } catch (error) {

          result.attachmentError =
            errorDetails(error);

          result.requiresAttachment = true;

        }

      }

      results.push(result);

      notifySafely(onProgress, {

        phase: "organization",

        source: "gallery",

        profileId,

        total: imported.results.length,

        completed: results.length

      });

    }

    return {

      version: GALLERY_MEDIA_VERSION,

      profileId,

      folderId,

      ownerScope: context.ownerScope,

      visibility: context.visibility,

      total: imported.total,

      completed: imported.completed,

      failed: imported.failed,

      duplicates: imported.duplicates,

      attached: results.filter(

        item => item.attached

      ).length,

      reused: results.filter(

        item => item.reused

      ).length,

      skipped: results.filter(

        item => item.skipped

      ).length,

      pendingDecisions: results.filter(

        item => item.requiresDecision

      ).length,

      attachmentFailures: results.filter(

        item => item.attachmentError

      ).length,

      publicationRequested: false,

      autoCopyAfterUpload:
        context.settings.autoCopyAfterUpload,

      results

    };

  }


  // ================================================
  // Preview resources
  // ================================================

  async function acquireImage(

    id,

    {

      profileId = activeProfile(),

      variant = "preview",

      preferLocal = true,

      allowRemote = true,

      signal

    } = {}

  ) {

    const expected = resourceGeneration;

    await initialize(profileId);

    checkAbort(signal);

    const organization = requireOrganization(

      id,

      profileId

    );

    await requireMedia(
      organization,
      profileId
    );

    checkAbort(signal);

    if (expected !== resourceGeneration) {

      throw new DOMException(
        "Получение изображения отменено.",
        "AbortError"
      );

    }

    const resource = await service.acquireImage(

      id,

      {

        scope: profileId,

        variant,

        preferLocal,

        allowRemote,

        signal

      }

    );

    if (!resource) return null;

    if (

      signal?.aborted ||

      expected !== resourceGeneration ||

      resource.ownerScope !== organization.ownerScope

    ) {

      resource.release();

      if (
        signal?.aborted ||
        expected !== resourceGeneration
      ) {

        throw new DOMException(
          "Получение изображения отменено.",
          "AbortError"
        );

      }

      fail(
        "Принадлежность изображения не совпадает.",
        "MEDIA_OWNER_SCOPE_MISMATCH"
      );

    }

    let released = false;

    function release() {

      if (released) return;

      released = true;

      resources.delete(release);

      signal?.removeEventListener(
        "abort",
        release
      );

      resource.release();

    }

    resources.add(release);

    signal?.addEventListener(

      "abort",

      release,

      { once: true }

    );

    return {

      ...resource,

      release

    };

  }

  function releaseAllImages() {

    resourceGeneration++;

    for (const release of [...resources]) {

      release();

    }

  }


  // ================================================
  // Recover organization of prepared media
  // ================================================

  async function listUnattachedMedia({

    profileId = activeProfile(),

    offset = 0,

    limit = 100,

    signal

  } = {}) {

    await initialize(profileId);

    if (
      !Number.isSafeInteger(offset) ||
      offset < 0 ||
      !Number.isSafeInteger(limit) ||
      limit < 1 ||
      limit > 500
    ) {

      fail(
        "Некорректные параметры страницы.",
        "INVALID_PAGINATION"
      );

    }

    const known = new Set([

      ...data.getLibrary(profileId).images,

      ...data.getLibrary(

        profileId,

        { archived: true }

      ).images

    ].map(image => image.id));

    const items = [];

    let cursor = 0;

    let total = 0;

    while (true) {

      checkAbort(signal);

      const page = await service.listMedia({

        scope: profileId,

        offset: cursor,

        limit: 100

      });

      for (const record of page.items) {

        checkAbort(signal);

        const media = record.media;

        if (

          known.has(media.id) ||

          media.ownerScope !== profileId ||

          !media.processed

        ) continue;

        if (
          total >= offset &&
          items.length < limit
        ) {

          items.push({

            id: media.id,

            reference: `media:${media.id}`,

            name: media.name,

            ownerScope: media.ownerScope,

            visibility: media.visibility,

            status: media.status,

            createdAt: media.createdAt

          });

        }

        total++;

      }

      if (
        !page.hasMore ||
        !page.items.length
      ) break;

      cursor += page.items.length;

    }

    return {

      items,

      total,

      offset,

      limit,

      hasMore: offset + items.length < total

    };

  }


  // ================================================
  // Transparency approval
  // ================================================

  async function approveOpaque(

    id,

    {

      profileId = activeProfile(),

      confirmed = false

    } = {}

  ) {

    requireConfirmation(confirmed);

    await initialize(profileId);

    const organization = requireOrganization(

      id,

      profileId,

      { activeOnly: true }

    );

    await requireMedia(
      organization,
      profileId
    );

    return service.approveOpaque(

      id,

      { confirmed: true }

    );

  }


  // ================================================
  // Explicit publication
  // ================================================

  async function requestPublication(

    ids,

    {

      profileId = activeProfile(),

      confirmed = false,

      retryFailed = false

    } = {}

  ) {

    requireConfirmation(confirmed);

    await initialize(profileId);

    const selected = normalizeIds(ids);

    if (!selected.length) {

      fail(
        "Выберите изображения.",
        "EMPTY_SELECTION"
      );

    }

    // Validate the complete selection before
    // granting any publication permissions.

    for (const id of selected) {

      const organization = requireOrganization(

        id,

        profileId,

        { activeOnly: true }

      );

      await requireMedia(

        organization,

        profileId

      );

    }

    return service.requestPublication(

      selected,

      {

        confirmed: true,

        retryFailed: retryFailed === true

      }

    );

  }


  // ================================================
  // Pause selected publications
  // ================================================

  async function pausePublications(

    ids,

    {

      profileId = activeProfile()

    } = {}

  ) {

    await initialize(profileId);

    const selected = normalizeIds(ids);

    if (!selected.length) {

      return { paused: 0 };

    }

    for (const id of selected) {

      const organization = requireOrganization(

        id,

        profileId

      );

      await requireMedia(

        organization,

        profileId

      );

    }

    // Never pass null to Hosting here.
    // That would pause the entire system queue.

    return service.pausePublications(selected);

  }


  // ================================================
  // Publication state for selected Gallery media
  // ================================================

  async function getPublicationStates(

    ids,

    {

      profileId = activeProfile(),

      signal

    } = {}

  ) {

    await initialize(profileId);

    const selected = normalizeIds(ids);

    const allowed = new Set();

    for (const id of selected) {

      checkAbort(signal);

      const organization = data.getImage(

        id,

        profileId

      );

      if (!organization) continue;

      const record = await service.getMedia(

        id,

        { scope: profileId }

      );

      if (!record) continue;

      verifyOwnership(

        organization,

        record.media,

        profileId

      );

      allowed.add(id);

    }

    if (!allowed.size) return [];

    const records =

      await service.listPublicationIntents();

    checkAbort(signal);

    return records.filter(record =>

      allowed.has(record.intent.id)

    ).map(({ intent }) => ({

      id: intent.id,

      status: intent.status,

      failures: intent.failures,

      nextAttemptAt: intent.nextAttemptAt,

      lastError: intent.lastError,

      updatedAt: intent.updatedAt

    }));

  }

  // ================================================
  // Verified public links
  // ================================================

  async function getPublicLink(

    id,

    {

      profileId = activeProfile()

    } = {}

  ) {

    await initialize(profileId);

    const organization = requireOrganization(

      id,

      profileId

    );

    const record = await requireMedia(

      organization,

      profileId

    );

    if (

      record.media.visibility !== "public" ||

      record.media.status !== "published"

    ) return null;

    const link = await service.getPublicLink(

      id,

      { scope: profileId }

    );

    if (

      !link?.url ||

      !link.sha ||

      !link.verifiedAt ||

      link.verifiedAtPublication !== true ||

      link.ownerScope !== organization.ownerScope

    ) return null;

    return {

      ...link,

      name: getDisplayName(
        organization,
        record.media
      )

    };

  }


  // ================================================
  // Build copy content
  // ================================================

  async function buildCopyContent(

    ids,

    {

      profileId = activeProfile(),

      overrides = {},

      signal

    } = {}

  ) {

    await initialize(profileId);

    const selected = normalizeIds(ids);

    if (!selected.length) {

      fail(
        "Выберите изображения.",
        "EMPTY_SELECTION"
      );

    }

    const effective =
      settings.resolveCopySettings({

        profileId,

        overrides

      });

    const items = [];

    const unavailable = [];

    for (const id of selected) {

      checkAbort(signal);

      const link = await getPublicLink(

        id,

        { profileId }

      );

      checkAbort(signal);

      if (!link) {

        unavailable.push({

          id,

          code: "VERIFIED_PUBLIC_LINK_REQUIRED"

        });

        continue;

      }

      items.push({

        id,

        name: link.name,

        text: formatPublicLink(

          link.url,

          link.name,

          effective

        )

      });

    }

    return {

      profileId,

      format: effective.format,

      total: selected.length,

      available: items.length,

      complete: unavailable.length === 0,

      text: items.map(

        item => item.text

      ).join(effective.separatorText),

      items,

      unavailable

    };

  }


  // ================================================
  // Copy public links
  // ================================================

  async function copyImages(

    ids,

    {

      profileId = activeProfile(),

      overrides = {},

      allowPartial = false,

      signal

    } = {}

  ) {

    const result = await buildCopyContent(

      ids,

      {

        profileId,

        overrides,

        signal

      }

    );

    if (
      !result.complete &&
      allowPartial !== true
    ) {

      fail(

        "Не все изображения имеют подтверждённые ссылки.",

        "COPY_SELECTION_INCOMPLETE",

        result.unavailable

      );

    }

    if (!result.available || !result.text) {

      fail(

        "Нет доступных ссылок для копирования.",

        "NO_PUBLIC_LINKS"

      );

    }

    checkAbort(signal);

    const target =
      clipboard ?? navigator.clipboard;

    if (!target?.writeText) {

      fail(
        "Буфер обмена недоступен.",
        "CLIPBOARD_UNAVAILABLE"
      );

    }

    try {

      await target.writeText(result.text);

    } catch {

      fail(

        "Не удалось скопировать ссылки.",

        "CLIPBOARD_WRITE_FAILED",

        { text: result.text }

      );

    }

    return {

      ...result,

      copied: true

    };

  }


  // ================================================
  // Diagnostics
  // ================================================

  function getDiagnostics() {

    return {

      version: GALLERY_MEDIA_VERSION,

      activeResources: resources.size,

      resourceGeneration,

      capabilities: {
        
        completeCollectionQueries: true,

        metadataOnlyCollectionQueries: true,

        fullCollectionSorting: true,

        fullCollectionFiltering: true,

        verifiedURLSearch: true,

        collectionRevisionChecks: true,
        
        hostingServiceIntegration: true,

        profileOwnership: true,

        folderVisibilityInheritance: true,

        folderImportSettings: true,

        batchImport: true,

        duplicateReporting: true,

        duplicateReuse: true,

        explicitPublication: true,

        transparencyApproval: true,

        selectedPublicationPause: true,

        verifiedPublicLinks: true,

        copyFormatting: true,

        localPreview: true,

        temporaryResourceCleanup: true,

        unattachedMediaInspection: true,

        duplicatesBinaryFiles: false,

        persistsPublicURLs: false,

        automaticPublication: false,

        automaticDeletion: false

      }

    };

  }


  // ================================================
  // Public interface
  // ================================================

  return Object.freeze({

    version: GALLERY_MEDIA_VERSION,

    initialize,

    resolveImportContext,

    getImage,

    listImages,
    
    queryCollection,
    
    attachMedia,

    importImages,

    acquireImage,

    releaseAllImages,

    listUnattachedMedia,

    approveOpaque,

    requestPublication,

    pausePublications,
    
    getPublicationStates,
    
    getPublicLink,

    buildCopyContent,

    copyImages,

    getDiagnostics

  });

}


// ==================================================
// Production interface
// ==================================================

export const galleryMedia = createGalleryMedia();

export default galleryMedia;
