/**
 * DUAL.
 * Illustration Resolver
 *
 * Foundation — 01.8
 * Version: 1.0.0
 *
 * Responsibilities:
 * - Scoped illustration selection
 * - Personal photograph protection
 * - Appearance illustration resolution
 * - Base appearance illustration fallback
 * - Existing polaroid placeholder integration
 * - Private media reference resolution
 * - Mobile illustration suppression
 * - Image loading verification
 * - Temporary object URL management
 * - Stale request protection
 *
 * This module does not:
 * - Store photographs
 * - Modify profile themes
 * - Upload files
 * - Modify appearance settings
 * - Access public image hosting
 * - Synchronize media between devices
 * - Automatically replace saved user photographs
 */

import {
    APPEARANCE_SCOPES,
    DEFAULT_APPEARANCE_ID,
    DEFAULT_SYSTEM_ILLUSTRATION,
    DEFAULT_ILLUSTRATION_POLICY,
    DEFAULT_ILLUSTRATION_FORMATS,

    isAppearanceScope,
    getAppearancePreset
} from "./appearance-presets.js";

import sessionAppearance from "./session-appearance.js";

/* =========================================================
   01. CONFIGURATION
   ========================================================= */

export const ILLUSTRATION_SCHEMA_VERSION = 1;
export const ILLUSTRATION_RESOLVER_VERSION = "1.0.0";

const PROJECT_ROOT_URL =
    new URL("../", import.meta.url);

const MOBILE_MEDIA_QUERY =
    "(max-width: 600px)";

const DEFAULT_LOAD_TIMEOUT_MS = 8000;

const MAX_SOURCE_LENGTH = 2048;

const SUPPORTED_IMAGE_TYPES = Object.freeze([
    "image/png",
    "image/jpeg",
    "image/webp",
    "image/avif"
]);

const SCOPES = Object.freeze(
    Object.values(APPEARANCE_SCOPES)
);

/* =========================================================
   02. CONSTANTS
   ========================================================= */

export const ILLUSTRATION_SOURCES = Object.freeze({
    USER_PHOTOGRAPH: "user-photograph",

    ACTIVE_APPEARANCE: "active-appearance",

    BASE_APPEARANCE: "base-appearance",

    PROFILE_PLACEHOLDER: "profile-placeholder",

    SYSTEM_DEFAULT: "system-default",

    EMPTY: "empty",

    HIDDEN: "hidden"
});

export const ILLUSTRATION_REFERENCE_TYPES =
    Object.freeze({
        ASSET: "asset",
        PRIVATE_MEDIA: "private-media"
    });

export const ILLUSTRATION_REASONS = Object.freeze({
    RESOLVED: "resolved",

    NO_SOURCE: "no-source",

    NO_AVAILABLE_IMAGE: "no-available-image",

    MOBILE_HIDDEN: "mobile-hidden",

    ILLUSTRATION_DISABLED: "illustration-disabled",

    SCREEN_ILLUSTRATION_DISABLED:
        "screen-illustration-disabled",

    AUTOMATIC_DISABLED: "automatic-disabled",

    PRIVATE_MEDIA_UNAVAILABLE:
        "private-media-unavailable",

    IMAGE_LOAD_FAILED: "image-load-failed",

    IMAGE_LOAD_TIMEOUT: "image-load-timeout",

    INVALID_REFERENCE: "invalid-reference",

    REQUEST_CANCELLED: "request-cancelled"
});

/* =========================================================
   03. ERROR CONTRACT
   ========================================================= */

export class IllustrationError extends Error {
    constructor(
        message,
        {
            code = "ILLUSTRATION_ERROR",
            cause = null
        } = {}
    ) {
        super(message);

        this.name = "IllustrationError";
        this.code = code;

        if (cause) {
            this.cause = cause;
        }
    }
}

function fail(code, message) {
    throw new IllustrationError(
        message,
        { code }
    );
}

/* =========================================================
   04. INTERNAL STATE
   ========================================================= */

let initialized = false;
let generation = 0;

let appearanceUnsubscribe = null;
let mobileMediaQuery = null;

let mediaProvider = null;

let lastError = null;

const listeners = new Set();

const profileProviders = new Map();

const activeRequests = new Map();

const activeResults = new Map();

const ownedObjectURLs = new Set();

const requestCounters = new Map();

const statistics = {
    totalRequests: 0,
    completedRequests: 0,
    cancelledRequests: 0,

    userPhotographSelections: 0,
    appearanceSelections: 0,
    baseSelections: 0,
    fallbackSelections: 0,

    hiddenSelections: 0,
    emptySelections: 0,

    loadFailures: 0,

    objectURLsCreated: 0,
    objectURLsRevoked: 0
};

/* =========================================================
   05. UTILITIES
   ========================================================= */

function clone(value) {
    if (
        typeof globalThis.structuredClone ===
        "function"
    ) {
        return globalThis.structuredClone(value);
    }

    return JSON.parse(JSON.stringify(value));
}

function isObject(value) {
    return (
        value !== null &&
        typeof value === "object" &&
        !Array.isArray(value)
    );
}

function nowISO() {
    return new Date().toISOString();
}

function assertScope(scope) {
    if (!isAppearanceScope(scope)) {
        fail(
            "INVALID_SCOPE",
            `Unknown illustration scope: ${scope}`
        );
    }
}

function assertProfileScope(scope) {
    assertScope(scope);

    if (scope === APPEARANCE_SCOPES.SYSTEM) {
        fail(
            "INVALID_PROFILE_SCOPE",
            "A workspace profile is required."
        );
    }
}

function assertInitialized() {
    if (!initialized) {
        fail(
            "NOT_INITIALIZED",
            "Illustration resolver is not initialized."
        );
    }
}

function normalizeTimeout(value) {
    if (
        typeof value !== "number" ||
        !Number.isFinite(value)
    ) {
        return DEFAULT_LOAD_TIMEOUT_MS;
    }

    return Math.max(
        1000,
        Math.min(30000, value)
    );
}

function createAbortError() {
    return new IllustrationError(
        "Illustration request was cancelled.",
        {
            code: "REQUEST_CANCELLED"
        }
    );
}

function assertNotAborted(signal) {
    if (signal?.aborted) {
        throw createAbortError();
    }
}

function isAbortError(error) {
    return (
        error?.name === "AbortError" ||
        error?.code === "REQUEST_CANCELLED"
    );
}

function rememberError(error) {
    lastError = {
        code:
            error?.code ||
            "ILLUSTRATION_ERROR",

        message:
            error?.message ||
            String(error),

        timestamp:
            nowISO()
    };
}

/* =========================================================
   06. CHANGE NOTIFICATIONS
   ========================================================= */

function publish(type, detail = {}) {
    const event = {
        type,

        timestamp: nowISO(),

        ...clone(detail)
    };

    for (const listener of [...listeners]) {
        try {
            listener(clone(event));
        } catch (error) {
            console.error(
                "[DUAL Illustrations] Listener failed.",
                error
            );
        }
    }
}

export function subscribe(listener) {
    if (typeof listener !== "function") {
        fail(
            "INVALID_LISTENER",
            "Illustration listener must be a function."
        );
    }

    listeners.add(listener);

    return () => {
        listeners.delete(listener);
    };
}

/* =========================================================
   07. REFERENCE VALIDATION
   ========================================================= */

/**
 * Persisted illustration sources may reference:
 *
 * assets/graphics/example.png
 * media:private-media-id
 *
 * Arbitrary external URLs are not accepted.
 * Temporary blob URLs are never persisted.
 */

export function normalizeIllustrationReference(
    value
) {
    if (
        value === null ||
        value === undefined ||
        value === ""
    ) {
        return null;
    }

    if (
        typeof value !== "string" ||
        value.length > MAX_SOURCE_LENGTH
    ) {
        fail(
            "INVALID_REFERENCE",
            "Invalid illustration reference."
        );
    }

    const reference = value.trim();

    const assetPattern =
        /^assets\/[a-zA-Z0-9_./-]+\.(png|jpe?g|webp|avif)$/i;

    if (
        assetPattern.test(reference) &&
        !reference.includes("..") &&
        !reference.includes("//")
    ) {
        return {
            type:
                ILLUSTRATION_REFERENCE_TYPES.ASSET,

            reference
        };
    }

    const mediaMatch =
        /^media:([a-zA-Z0-9_-]{1,160})$/
            .exec(reference);

    if (mediaMatch) {
        return {
            type:
                ILLUSTRATION_REFERENCE_TYPES
                    .PRIVATE_MEDIA,

            reference,

            mediaId:
                mediaMatch[1]
        };
    }

    fail(
        "INVALID_REFERENCE",
        "Unsupported illustration reference."
    );
}

export function isIllustrationReference(value) {
    try {
        return (
            normalizeIllustrationReference(value) !==
            null
        );
    } catch {
        return false;
    }
}

/* =========================================================
   08. REPOSITORY ASSET URL RESOLUTION
   ========================================================= */

/**
 * Resolve assets against the actual DUAL project root.
 *
 * This works when DUAL is hosted inside:
 *
 * https://example.github.io/dual/
 *
 * It avoids accidental resolution against:
 *
 * /core/assets/
 * /tests/appearance/assets/
 * /apps/.../assets/
 */

export function resolveAssetURL(reference) {
    const normalized =
        normalizeIllustrationReference(reference);

    if (
        !normalized ||
        normalized.type !==
            ILLUSTRATION_REFERENCE_TYPES.ASSET
    ) {
        fail(
            "INVALID_ASSET_REFERENCE",
            "A repository asset reference is required."
        );
    }

    const url = new URL(
        normalized.reference,
        PROJECT_ROOT_URL
    );

    if (
        !url.href.startsWith(
            PROJECT_ROOT_URL.href
        )
    ) {
        fail(
            "INVALID_ASSET_LOCATION",
            "Asset is outside the project root."
        );
    }

    return url.href;
}

/* =========================================================
   09. PRIVATE MEDIA PROVIDER
   ========================================================= */

/**
 * The future private media service registers:
 *
 * registerMediaProvider({
 *     id: "local-private-media",
 *
 *     async resolveBlob({
 *         mediaId,
 *         scope,
 *         signal
 *     }) {
 *         return Blob | null;
 *     }
 * });
 *
 * The provider must use local/private storage.
 *
 * This resolver does not assume a particular
 * IndexedDB database or invent existing media paths.
 */

export function registerMediaProvider(provider) {
    if (
        !isObject(provider) ||
        typeof provider.id !== "string" ||
        !provider.id.trim() ||
        typeof provider.resolveBlob !== "function"
    ) {
        fail(
            "INVALID_MEDIA_PROVIDER",
            "Invalid illustration media provider."
        );
    }

    const registered = {
        id: provider.id,

        resolveBlob:
            provider.resolveBlob
    };

    mediaProvider = registered;

    publish(
        "illustration-media-provider-registered",
        {
            providerId:
                registered.id
        }
    );

    return () => {
        if (
            mediaProvider !== registered
        ) {
            return;
        }

        mediaProvider = null;

        invalidateAll({
            reason:
                "media-provider-unregistered"
        });
    };
}

export function hasMediaProvider() {
    return mediaProvider !== null;
}

/* =========================================================
   10. EXISTING POLAROID INTEGRATION
   ========================================================= */

/**
 * The existing polaroid implementation owns
 * the original photographs and placeholders.
 *
 * Do not duplicate their storage or invent
 * replacement asset paths.
 *
 * The desktop integration registers one provider
 * for each existing workspace profile.
 *
 * registerProfileProvider("ananel", {
 *     getUserPhoto: async ({ signal }) => {
 *         return null
 *             | { reference: "media:..." }
 *             | { reference: "assets/..." }
 *             | { blob: Blob };
 *     },
 *
 *     getPlaceholder: async ({ signal }) => {
 *         return { reference: "assets/..." }
 *             | { blob: Blob }
 *             | null;
 *     }
 * });
 *
 * Existing private photo blobs can be passed
 * without migrating or duplicating the photo.
 */

export function registerProfileProvider(
    scope,
    provider
) {
    assertProfileScope(scope);

    if (
        !isObject(provider) ||
        typeof provider.getUserPhoto !== "function" ||
        typeof provider.getPlaceholder !== "function"
    ) {
        fail(
            "INVALID_PROFILE_PROVIDER",
            "Invalid profile illustration provider."
        );
    }

    const registered = {
        getUserPhoto:
            provider.getUserPhoto,

        getPlaceholder:
            provider.getPlaceholder
    };

    profileProviders.set(
        scope,
        registered
    );

    publish(
        "illustration-profile-provider-registered",
        {
            scope
        }
    );

    return () => {
        if (
            profileProviders.get(scope) !==
            registered
        ) {
            return;
        }

        profileProviders.delete(scope);

        invalidateScope(scope, {
            reason:
                "profile-provider-unregistered"
        });
    };
}

export function hasProfileProvider(scope) {
    assertProfileScope(scope);

    return profileProviders.has(scope);
}

/* =========================================================
   11. DEVICE POLICY
   ========================================================= */

export function isMobileViewport() {
    if (
        typeof globalThis.matchMedia !==
        "function"
    ) {
        return false;
    }

    return globalThis.matchMedia(
        MOBILE_MEDIA_QUERY
    ).matches;
}

export function getIllustrationFormat(scope) {
    assertScope(scope);

    switch (scope) {
        case "system":
            return clone(
                DEFAULT_ILLUSTRATION_FORMATS.SYSTEM
            );

        case "ananel":
            return clone(
                DEFAULT_ILLUSTRATION_FORMATS.ANANEL
            );

        case "milena":
            return clone(
                DEFAULT_ILLUSTRATION_FORMATS.MILENA
            );

        default:
            fail(
                "INVALID_SCOPE",
                `Unknown scope: ${scope}`
            );
    }
}

export function shouldDisplayIllustration({
    scope = "system",

    mobile = isMobileViewport(),

    enabled = true,

    screenIllustrationEnabled = true
} = {}) {
    assertScope(scope);

    if (
        scope === "system" &&
        mobile &&
        DEFAULT_ILLUSTRATION_POLICY
            .system.hideOnMobile
    ) {
        return {
            visible: false,

            loadAllowed: false,

            reason:
                ILLUSTRATION_REASONS
                    .MOBILE_HIDDEN
        };
    }

    if (!enabled) {
        return {
            visible: false,

            loadAllowed: false,

            reason:
                ILLUSTRATION_REASONS
                    .ILLUSTRATION_DISABLED
        };
    }

    if (
        scope === "system" &&
        !screenIllustrationEnabled
    ) {
        return {
            visible: false,

            loadAllowed: false,

            reason:
                ILLUSTRATION_REASONS
                    .SCREEN_ILLUSTRATION_DISABLED
        };
    }

    return {
        visible: true,

        loadAllowed: true,

        reason:
            ILLUSTRATION_REASONS.RESOLVED
    };
}

/* =========================================================
   12. OBJECT URL MANAGEMENT
   ========================================================= */

function createOwnedObjectURL(blob) {
    if (
        typeof Blob === "undefined" ||
        !(blob instanceof Blob)
    ) {
        fail(
            "INVALID_MEDIA_BLOB",
            "Illustration media must be a Blob."
        );
    }

    if (
        !SUPPORTED_IMAGE_TYPES.includes(
            blob.type.toLowerCase()
        )
    ) {
        fail(
            "UNSUPPORTED_IMAGE_TYPE",
            `Unsupported image type: ${blob.type}`
        );
    }

    if (blob.size <= 0) {
        fail(
            "EMPTY_IMAGE",
            "Illustration image is empty."
        );
    }

    if (
        typeof URL.createObjectURL !==
        "function"
    ) {
        fail(
            "OBJECT_URL_UNAVAILABLE",
            "Temporary image URLs are unavailable."
        );
    }

    const url =
        URL.createObjectURL(blob);

    ownedObjectURLs.add(url);

    statistics.objectURLsCreated += 1;

    return url;
}

function revokeOwnedObjectURL(url) {
    if (!ownedObjectURLs.has(url)) {
        return false;
    }

    ownedObjectURLs.delete(url);

    URL.revokeObjectURL(url);

    statistics.objectURLsRevoked += 1;

    return true;
}

function releaseMaterializedImage(image) {
    if (image?.ownedObjectURL) {
        revokeOwnedObjectURL(
            image.url
        );
    }
}

function releaseAllObjectURLs() {
    for (const url of [
        ...ownedObjectURLs
    ]) {
        revokeOwnedObjectURL(url);
    }
}

/* =========================================================
   13. PROVIDER OUTPUT NORMALIZATION
   ========================================================= */

function normalizeProviderImage(value) {
    if (
        value === null ||
        value === undefined
    ) {
        return null;
    }

    if (typeof value === "string") {
        return {
            reference: value,
            blob: null
        };
    }

    if (
        typeof Blob !== "undefined" &&
        value instanceof Blob
    ) {
        return {
            reference: null,
            blob: value
        };
    }

    if (!isObject(value)) {
        fail(
            "INVALID_PROVIDER_IMAGE",
            "Invalid provider image result."
        );
    }

    if (
        typeof Blob !== "undefined" &&
        value.blob instanceof Blob
    ) {
        return {
            reference: null,
            blob: value.blob
        };
    }

    if (
        typeof value.reference === "string"
    ) {
        return {
            reference:
                value.reference,

            blob: null
        };
    }

    fail(
        "INVALID_PROVIDER_IMAGE",
        "Provider must return an image reference or Blob."
    );
}

/* =========================================================
   14. IMAGE MATERIALIZATION
   ========================================================= */

async function materializeReference(
    reference,
    {
        scope,
        signal
    }
) {
    assertNotAborted(signal);

    const normalized =
        normalizeIllustrationReference(
            reference
        );

    if (!normalized) {
        return null;
    }

    if (
        normalized.type ===
        ILLUSTRATION_REFERENCE_TYPES.ASSET
    ) {
        return {
            url:
                resolveAssetURL(reference),

            reference,

            referenceType:
                normalized.type,

            ownedObjectURL: false
        };
    }

    const provider =
        mediaProvider;

    if (!provider) {
        fail(
            "PRIVATE_MEDIA_UNAVAILABLE",
            "Private illustration media provider is unavailable."
        );
    }

    const blob = await provider.resolveBlob({
        mediaId:
            normalized.mediaId,

        scope,
        signal
    });

    assertNotAborted(signal);

    if (
        provider !== mediaProvider
    ) {
        throw createAbortError();
    }

    if (!blob) {
        fail(
            "PRIVATE_MEDIA_NOT_FOUND",
            "Private illustration media was not found."
        );
    }

    return {
        url:
            createOwnedObjectURL(blob),

        reference,

        referenceType:
            normalized.type,

        ownedObjectURL: true
    };
}

async function materializeCandidate(
    candidate,
    {
        scope,
        signal
    }
) {
    assertNotAborted(signal);

    if (candidate.blob) {
        return {
            url:
                createOwnedObjectURL(
                    candidate.blob
                ),

            reference: null,

            referenceType:
                ILLUSTRATION_REFERENCE_TYPES
                    .PRIVATE_MEDIA,

            ownedObjectURL: true
        };
    }

    return materializeReference(
        candidate.reference,
        {
            scope,
            signal
        }
    );
}

/* =========================================================
   15. IMAGE LOAD VERIFICATION
   ========================================================= */

/**
 * Verify that the selected image can actually load.
 *
 * The resolver never fetches arbitrary remote URLs.
 *
 * Images originate from the DUAL project root or
 * from temporary URLs created from private blobs.
 */

export function verifyImageLoad(
    url,
    {
        signal = null,
        timeoutMs =
            DEFAULT_LOAD_TIMEOUT_MS
    } = {}
) {
    assertNotAborted(signal);

    const isOwnedURL =
        ownedObjectURLs.has(url);

    const isLocalAsset =
        typeof url === "string" &&
        url.startsWith(
            `${PROJECT_ROOT_URL.href}assets/`
        );

    if (
        !isOwnedURL &&
        !isLocalAsset
    ) {
        return Promise.reject(
            new IllustrationError(
                "Image URL is not an approved local source.",
                {
                    code: "UNAPPROVED_IMAGE_URL"
                }
            )
        );
    }

    if (
        typeof globalThis.Image !== "function"
    ) {
        return Promise.reject(
            new IllustrationError(
                "Browser image loading is unavailable.",
                {
                    code: "IMAGE_LOADER_UNAVAILABLE"
                }
            )
        );
    }

    return new Promise(
        (resolve, reject) => {
            const image =
                new globalThis.Image();

            let settled = false;
            let timer = null;

            function cleanup() {
                if (timer !== null) {
                    clearTimeout(timer);
                    timer = null;
                }

                image.onload = null;
                image.onerror = null;

                signal?.removeEventListener(
                    "abort",
                    onAbort
                );
            }

            function finish(
                error,
                result = null
            ) {
                if (settled) {
                    return;
                }

                settled = true;

                cleanup();

                if (error) {
                    image.removeAttribute("src");

                    reject(error);
                } else {
                    resolve(result);
                }
            }

            function onAbort() {
                finish(
                    createAbortError()
                );
            }

            signal?.addEventListener(
                "abort",
                onAbort,
                {
                    once: true
                }
            );

            if (signal?.aborted) {
                onAbort();
                return;
            }

            image.onload = () => {
                if (
                    image.naturalWidth <= 0 ||
                    image.naturalHeight <= 0
                ) {
                    finish(
                        new IllustrationError(
                            "Illustration has invalid dimensions.",
                            {
                                code: "INVALID_IMAGE_DIMENSIONS"
                            }
                        )
                    );

                    return;
                }

                finish(
                    null,
                    {
                        loaded: true,

                        width:
                            image.naturalWidth,

                        height:
                            image.naturalHeight,

                        aspectRatio:
                            image.naturalWidth /
                            image.naturalHeight
                    }
                );
            };

            image.onerror = () => {
                finish(
                    new IllustrationError(
                        "Illustration could not be loaded.",
                        {
                            code: "IMAGE_LOAD_FAILED"
                        }
                    )
                );
            };

            timer = setTimeout(
                () => {
                    finish(
                        new IllustrationError(
                            "Illustration loading timed out.",
                            {
                                code: "IMAGE_LOAD_TIMEOUT"
                            }
                        )
                    );
                },

                normalizeTimeout(
                    timeoutMs
                )
            );

            image.decoding = "async";

            image.src = url;
        }
    );
}

/* =========================================================
   16. APPEARANCE CONTEXT
   ========================================================= */

function getAppearanceContext(
    scope,
    {
        includePreview = true,
        resolution = null,
        settings = null
    } = {}
) {
    assertScope(scope);

    const scopeSettings =
        settings ||
        sessionAppearance.getScopeSettings(
            scope
        );

    const activeResolution =
        resolution ||
        sessionAppearance.getResolution(
            scope,
            {
                includePreview
            }
        );

    const appearance =
        activeResolution?.appearance ||
        null;

    let baseAppearance = null;

    if (scope === "system") {
        const baseId =
            scopeSettings.baseAppearanceId ||
            DEFAULT_APPEARANCE_ID;

        baseAppearance =
            sessionAppearance.getAppearance(
                baseId
            ) ||
            getAppearancePreset(
                DEFAULT_APPEARANCE_ID
            );
    }

    return {
        scope,

        settings:
            scopeSettings,

        resolution:
            activeResolution,

        appearance,
        baseAppearance
    };
}

/* =========================================================
   17. CANDIDATE CONSTRUCTION
   ========================================================= */

function createCandidate({
    source,

    reference = null,
    blob = null,

    appearanceId = null,

    personal = false
}) {
    if (
        !reference &&
        !blob
    ) {
        return null;
    }

    return {
        source,

        reference,
        blob,

        appearanceId,

        personal,

        protected:
            personal
    };
}

function appendCandidate(
    candidates,
    candidate
) {
    if (!candidate) {
        return;
    }

    const duplicate =
        candidates.some(item => {
            if (
                candidate.reference &&
                item.reference ===
                    candidate.reference
            ) {
                return true;
            }

            if (
                candidate.blob &&
                item.blob ===
                    candidate.blob
            ) {
                return true;
            }

            return false;
        });

    if (!duplicate) {
        candidates.push(candidate);
    }
}

function createProviderCandidate(
    value,
    {
        source,
        personal = false
    }
) {
    const normalized =
        normalizeProviderImage(value);

    if (!normalized) {
        return null;
    }

    return createCandidate({
        source,

        reference:
            normalized.reference,

        blob:
            normalized.blob,

        personal
    });
}

/* =========================================================
   18. PURE SELECTION CONTRACT
   ========================================================= */

/**
 * Creates the ordered illustration references.
 *
 * The same selection rules apply to manual
 * and automatic appearance activation.
 *
 * A profile photograph remains independent
 * from the selected calendar appearance.
 */

export function buildIllustrationCandidates({
    scope = "system",

    settings = {},

    appearance = null,

    baseAppearance = null,

    existingUserPhoto = null,

    existingPlaceholder = null
} = {}) {
    assertScope(scope);

    const candidates = [];

    const illustration =
        settings.illustration || {};

    /*
     * 1. Existing personal photograph.
     *
     * The existing polaroid service remains
     * authoritative for its stored photograph.
     */

    if (existingUserPhoto) {
        appendCandidate(
            candidates,

            createProviderCandidate(
                existingUserPhoto,
                {
                    source:
                        ILLUSTRATION_SOURCES
                            .USER_PHOTOGRAPH,

                    personal: true
                }
            )
        );
    }

    /*
     * 2. Personal photograph selected through
     * the new appearance settings.
     */

    appendCandidate(
        candidates,

        createCandidate({
            source:
                ILLUSTRATION_SOURCES
                    .USER_PHOTOGRAPH,

            reference:
                illustration.userSource,

            personal: true
        })
    );

    /*
     * 3. Active appearance illustration.
     *
     * Separate illustration references for:
     * system, ananel and milena.
     */

    const activeIllustration =
        appearance?.illustrations?.[scope];

    const automaticAllowed =
        illustration.automatic !== false &&
        activeIllustration?.automatic !== false;

    if (
        automaticAllowed &&
        activeIllustration?.source
    ) {
        appendCandidate(
            candidates,

            createCandidate({
                source:
                    appearance.collectionId === "basic"
                        ? ILLUSTRATION_SOURCES
                            .BASE_APPEARANCE
                        : ILLUSTRATION_SOURCES
                            .ACTIVE_APPEARANCE,

                reference:
                    activeIllustration.source,

                appearanceId:
                    appearance.id
            })
        );
    }

    /*
     * 4. Selected system base appearance.
     *
     * If a holiday or season does not have
     * its own horizontal illustration,
     * use the selected base color scheme.
     *
     * Base illustrations are not profile-based.
     */

    if (scope === "system") {
        const baseIllustration =
            baseAppearance?.illustrations?.system;

        if (baseIllustration?.source) {
            appendCandidate(
                candidates,

                createCandidate({
                    source:
                        ILLUSTRATION_SOURCES
                            .BASE_APPEARANCE,

                    reference:
                        baseIllustration.source,

                    appearanceId:
                        baseAppearance.id
                })
            );
        }
    }

    /*
     * 5. Existing workspace placeholder.
     *
     * No cross-profile fallback:
     * Ananel does not inherit Milena images,
     * and Milena does not inherit Ananel images.
     */

    if (
        scope !== "system" &&
        existingPlaceholder
    ) {
        appendCandidate(
            candidates,

            createProviderCandidate(
                existingPlaceholder,
                {
                    source:
                        ILLUSTRATION_SOURCES
                            .PROFILE_PLACEHOLDER
                }
            )
        );
    }

    /*
     * 6. Configured default source.
     */

    appendCandidate(
        candidates,

        createCandidate({
            source:
                scope === "system"
                    ? ILLUSTRATION_SOURCES
                        .SYSTEM_DEFAULT
                    : ILLUSTRATION_SOURCES
                        .PROFILE_PLACEHOLDER,

            reference:
                illustration.defaultSource
        })
    );

    /*
     * 7. Guaranteed system fallback reference.
     *
     * The actual asset still requires
     * successful browser loading.
     */

    if (scope === "system") {
        appendCandidate(
            candidates,

            createCandidate({
                source:
                    ILLUSTRATION_SOURCES
                        .SYSTEM_DEFAULT,

                reference:
                    DEFAULT_SYSTEM_ILLUSTRATION
            })
        );
    }

    return candidates;
}

/* =========================================================
   19. REQUEST MANAGEMENT
   ========================================================= */

function nextRequestId(scope) {
    const next =
        (
            requestCounters.get(scope) ||
            0
        ) + 1;

    requestCounters.set(
        scope,
        next
    );

    return `${scope}-${next}`;
}

function cancelRequest(scope) {
    const request =
        activeRequests.get(scope);

    if (!request) {
        return false;
    }

    activeRequests.delete(scope);

    request.controller.abort();

    return true;
}

function beginRequest(scope, externalSignal) {
    cancelRequest(scope);

    const controller =
        new AbortController();

    const request = {
        id:
            nextRequestId(scope),

        generation,

        controller,

        startedAt:
            nowISO(),

        cleanup:
            null
    };

    if (externalSignal) {
        const forwardAbort = () => {
            controller.abort();
        };

        externalSignal.addEventListener(
            "abort",
            forwardAbort,
            {
                once: true
            }
        );

        request.cleanup = () => {
            externalSignal.removeEventListener(
                "abort",
                forwardAbort
            );
        };

        if (externalSignal.aborted) {
            controller.abort();
        }
    }

    activeRequests.set(
        scope,
        request
    );

    statistics.totalRequests += 1;

    return request;
}

function isCurrentRequest(scope, request) {
    return (
        initialized &&
        request.generation === generation &&
        activeRequests.get(scope) === request &&
        !request.controller.signal.aborted
    );
}

function assertCurrentRequest(
    scope,
    request
) {
    if (
        !isCurrentRequest(
            scope,
            request
        )
    ) {
        throw createAbortError();
    }
}

function finishRequest(scope, request) {
    request.cleanup?.();

    if (
        activeRequests.get(scope) === request
    ) {
        activeRequests.delete(scope);
    }
}

/* =========================================================
   20. PROFILE DATA RESOLUTION
   ========================================================= */

async function getExistingProfileImages(
    scope,
    signal,
    {
        existingUserPhoto = undefined,
        existingPlaceholder = undefined
    } = {}
) {
    if (scope === "system") {
        return {
            userPhoto: null,
            placeholder: null,

            providerRegistered: false,

            userPhotoLookupFailed: false,

            failures: []
        };
    }

    const provider =
        profileProviders.get(scope);

    const failures = [];

    let userPhoto =
        existingUserPhoto ?? null;

    let placeholder =
        existingPlaceholder ?? null;

    let userPhotoLookupFailed = false;

    /*
     * Undefined means the caller has not
     * supplied the existing image.
     *
     * Explicit null means no image is stored.
     */

    if (
        existingUserPhoto === undefined &&
        provider
    ) {
        try {
            assertNotAborted(signal);

            userPhoto =
                await provider.getUserPhoto({
                    scope,
                    signal
                });

            assertNotAborted(signal);
        } catch (error) {
            if (
                signal.aborted ||
                isAbortError(error)
            ) {
                throw createAbortError();
            }

            userPhotoLookupFailed = true;

            failures.push({
                stage:
                    "profile-user-photo",

                code:
                    error.code ||
                    "PROFILE_PHOTO_READ_FAILED"
            });
        }
    }

    /*
     * Do not treat a failed photograph lookup
     * as proof that no personal photo exists.
     */

    if (userPhotoLookupFailed) {
        return {
            userPhoto: null,
            placeholder: null,

            providerRegistered:
                Boolean(provider),

            userPhotoLookupFailed: true,

            failures
        };
    }

    if (
        existingPlaceholder === undefined &&
        provider
    ) {
        try {
            assertNotAborted(signal);

            placeholder =
                await provider.getPlaceholder({
                    scope,
                    signal
                });

            assertNotAborted(signal);
        } catch (error) {
            if (
                signal.aborted ||
                isAbortError(error)
            ) {
                throw createAbortError();
            }

            failures.push({
                stage:
                    "profile-placeholder",

                code:
                    error.code ||
                    "PROFILE_PLACEHOLDER_READ_FAILED"
            });
        }
    }

    return {
        userPhoto,
        placeholder,

        providerRegistered:
            Boolean(provider),

        userPhotoLookupFailed: false,

        failures
    };
}

/* =========================================================
   21. RESOLUTION RESULT
   ========================================================= */

function createResult({
    scope,
    requestId,

    source =
        ILLUSTRATION_SOURCES.EMPTY,

    appearanceId = null,

    image = null,

    dimensions = null,

    reason =
        ILLUSTRATION_REASONS.RESOLVED,

    visible = true,

    failures = [],

    preserveExistingDisplay = false,

    personalPhotographExists = false
}) {
    const format =
        getIllustrationFormat(scope);

    return {
        schemaVersion:
            ILLUSTRATION_SCHEMA_VERSION,

        scope,
        requestId,

        source,
        appearanceId,

        reference:
            image?.reference ||
            null,

        url:
            image?.url ||
            null,

        visible,

        loaded:
            dimensions?.loaded === true,

        verified:
            dimensions?.loaded === true,

        width:
            dimensions?.width ||
            null,

        height:
            dimensions?.height ||
            null,

        actualAspectRatio:
            dimensions?.aspectRatio ||
            null,

        expectedAspectRatio:
            format.aspectRatio,

        recommendedWidth:
            format.width,

        recommendedHeight:
            format.height,

        fit: "contain",

        reason,

        failures:
            clone(failures),

        preserveExistingDisplay,

        personalPhotographExists,

        personalPhotographProtected: true,

        ownedObjectURL:
            image?.ownedObjectURL === true,

        persisted: false,

        storedPhotographModified: false,

        resolvedAt:
            nowISO()
    };
}

/* =========================================================
   22. ACTIVE IMAGE MANAGEMENT
   ========================================================= */

/**
 * Previous object URLs are released after
 * the consumer has committed the replacement.
 *
 * The consumer calls acknowledgeDisplay()
 * after assigning the new image to the DOM.
 */

const retiredObjectURLs = new Map();

function retireResult(result) {
    if (
        !result?.ownedObjectURL ||
        !result.url
    ) {
        return;
    }

    retiredObjectURLs.set(
        result.url,
        result.scope
    );
}

function adoptResult(scope, result) {
    const previous =
        activeResults.get(scope);

    if (
        previous?.url &&
        previous.url !== result.url
    ) {
        retireResult(previous);
    }

    activeResults.set(
        scope,
        result
    );

    return clone(result);
}

export function acknowledgeDisplay(
    scope,
    requestId
) {
    assertScope(scope);

    const result =
        activeResults.get(scope);

    if (
        !result ||
        result.requestId !== requestId
    ) {
        return {
            acknowledged: false,
            released: 0
        };
    }

    let released = 0;

    for (const [url, ownerScope] of [
        ...retiredObjectURLs.entries()
    ]) {
        if (
            ownerScope !== scope ||
            url === result.url
        ) {
            continue;
        }

        retiredObjectURLs.delete(url);

        if (revokeOwnedObjectURL(url)) {
            released += 1;
        }
    }

    return {
        acknowledged: true,
        released
    };
}

function recordSelection(result) {
    statistics.completedRequests += 1;

    switch (result.source) {
        case ILLUSTRATION_SOURCES.USER_PHOTOGRAPH:
            statistics.userPhotographSelections += 1;
            break;

        case ILLUSTRATION_SOURCES.ACTIVE_APPEARANCE:
            statistics.appearanceSelections += 1;
            break;

        case ILLUSTRATION_SOURCES.BASE_APPEARANCE:
            statistics.baseSelections += 1;
            break;

        case ILLUSTRATION_SOURCES.PROFILE_PLACEHOLDER:
        case ILLUSTRATION_SOURCES.SYSTEM_DEFAULT:
            statistics.fallbackSelections += 1;
            break;

        case ILLUSTRATION_SOURCES.HIDDEN:
            statistics.hiddenSelections += 1;
            break;

        default:
            statistics.emptySelections += 1;
    }
}

/* =========================================================
   23. PRIMARY ILLUSTRATION RESOLVER
   ========================================================= */

export async function resolveIllustration(
    scope,
    {
        mobile = isMobileViewport(),

        includePreview = true,

        resolution = null,
        settings = null,

        existingUserPhoto = undefined,
        existingPlaceholder = undefined,

        signal = null,

        timeoutMs =
            DEFAULT_LOAD_TIMEOUT_MS
    } = {}
) {
    assertInitialized();
    assertScope(scope);

    const request =
        beginRequest(
            scope,
            signal
        );

    const requestSignal =
        request.controller.signal;

    let materializedImage = null;

    try {
        assertCurrentRequest(
            scope,
            request
        );

        const context =
            getAppearanceContext(
                scope,
                {
                    includePreview,
                    resolution,
                    settings
                }
            );

        /*
         * Evaluate visibility before:
         *
         * - reading private media
         * - invoking profile providers
         * - creating object URLs
         * - loading image files
         */

        const visibility =
            shouldDisplayIllustration({
                scope,
                mobile,

                enabled:
                    context.settings
                        .illustration?.enabled !== false,

                screenIllustrationEnabled:
                    context.settings
                        .screen?.showIllustration !== false
            });

        if (!visibility.loadAllowed) {
            const result =
                createResult({
                    scope,

                    requestId:
                        request.id,

                    source:
                        ILLUSTRATION_SOURCES.HIDDEN,

                    visible: false,

                    reason:
                        visibility.reason
                });

            recordSelection(result);

            return adoptResult(
                scope,
                result
            );
        }

        /*
         * Existing polaroid providers.
         */

        const profileImages =
            await getExistingProfileImages(
                scope,
                requestSignal,
                {
                    existingUserPhoto,
                    existingPlaceholder
                }
            );

        assertCurrentRequest(
            scope,
            request
        );

        const failures = [
            ...profileImages.failures
        ];

        if (
            profileImages.userPhotoLookupFailed
        ) {
            const result =
                createResult({
                    scope,

                    requestId:
                        request.id,

                    reason:
                        "personal-photo-status-unverified",

                    preserveExistingDisplay: true,

                    failures
                });

            recordSelection(result);

            return result;
        }

        /*
         * Until desktop integration registers
         * its providers, preserve the existing
         * polaroid instead of replacing it.
         */

        if (
            scope !== "system" &&
            !profileImages.providerRegistered &&
            existingUserPhoto === undefined
        ) {
            const result =
                createResult({
                    scope,

                    requestId:
                        request.id,

                    reason:
                        "profile-photo-provider-required",

                    preserveExistingDisplay: true,

                    failures
                });

            recordSelection(result);

            return result;
        }

        const candidates =
            buildIllustrationCandidates({
                scope,

                settings:
                    context.settings,

                appearance:
                    context.appearance,

                baseAppearance:
                    context.baseAppearance,

                existingUserPhoto:
                    profileImages.userPhoto,

                existingPlaceholder:
                    profileImages.placeholder
            });

        const personalPhotographExists =
            candidates.some(
                candidate =>
                    candidate.personal
            );

        /*
         * Try sources in their priority order.
         */

        for (const candidate of candidates) {
            assertCurrentRequest(
                scope,
                request
            );

            try {
                materializedImage =
                    await materializeCandidate(
                        candidate,
                        {
                            scope,

                            signal:
                                requestSignal
                        }
                    );

                assertCurrentRequest(
                    scope,
                    request
                );

                if (!materializedImage) {
                    continue;
                }

                const dimensions =
                    await verifyImageLoad(
                        materializedImage.url,
                        {
                            signal:
                                requestSignal,

                            timeoutMs
                        }
                    );

                assertCurrentRequest(
                    scope,
                    request
                );

                const result =
                    createResult({
                        scope,

                        requestId:
                            request.id,

                        source:
                            candidate.source,

                        appearanceId:
                            candidate.appearanceId,

                        image:
                            materializedImage,

                        dimensions,

                        failures,

                        personalPhotographExists
                    });

                /*
                 * Ownership passes to the active
                 * result after successful resolution.
                 */

                materializedImage = null;

                recordSelection(result);

                lastError = null;

                return adoptResult(
                    scope,
                    result
                );
            } catch (error) {
                releaseMaterializedImage(
                    materializedImage
                );

                materializedImage = null;

                if (
                    requestSignal.aborted ||
                    isAbortError(error)
                ) {
                    throw createAbortError();
                }

                statistics.loadFailures += 1;

                failures.push({
                    source:
                        candidate.source,

                    code:
                        error.code ||
                        "IMAGE_LOAD_FAILED"
                });

                /*
                 * A personal photograph may
                 * temporarily be unavailable.
                 *
                 * Never interpret this as permission
                 * to replace it with a holiday image.
                 */

                if (candidate.personal) {
                    const result =
                        createResult({
                            scope,

                            requestId:
                                request.id,

                            reason:
                                "personal-photograph-unavailable",

                            personalPhotographExists:
                                true,

                            preserveExistingDisplay:
                                true,

                            failures
                        });

                    recordSelection(result);

                    return result;
                }
            }
        }

        /*
         * No image can be displayed.
         *
         * The interface must use its neutral
         * non-image placeholder.
         */

        assertCurrentRequest(
            scope,
            request
        );

        const result =
            createResult({
                scope,

                requestId:
                    request.id,

                reason:
                    ILLUSTRATION_REASONS
                        .NO_AVAILABLE_IMAGE,

                failures,

                personalPhotographExists
            });

        recordSelection(result);

        return adoptResult(
            scope,
            result
        );
    } catch (error) {
        releaseMaterializedImage(
            materializedImage
        );

        if (
            requestSignal.aborted ||
            isAbortError(error)
        ) {
            statistics.cancelledRequests += 1;

            throw createAbortError();
        }

        rememberError(error);

        publish(
            "illustration-resolution-failed",
            {
                scope,

                requestId:
                    request.id,

                code:
                    error.code ||
                    "ILLUSTRATION_ERROR"
            }
        );

        throw error;
    } finally {
        finishRequest(
            scope,
            request
        );
    }
}

/* =========================================================
   24. PUBLIC RESOLUTION SHORTCUTS
   ========================================================= */

export function resolveSystemIllustration(
    options = {}
) {
    return resolveIllustration(
        "system",
        options
    );
}

export function resolvePolaroidIllustration(
    scope,
    options = {}
) {
    assertProfileScope(scope);

    return resolveIllustration(
        scope,
        options
    );
}

export function getCurrentIllustration(scope) {
    assertScope(scope);

    const result =
        activeResults.get(scope);

    return result
        ? clone(result)
        : null;
}

/* =========================================================
   25. INVALIDATION
   ========================================================= */

/**
 * Invalidation does not modify storage.
 *
 * Consumers re-resolve their visible image
 * when receiving an invalidation event.
 *
 * Existing displayed images are retained
 * until a replacement is ready.
 */

export function invalidateScope(
    scope,
    {
        reason = "manual-invalidation"
    } = {}
) {
    assertScope(scope);

    cancelRequest(scope);

    publish(
        "illustration-invalidated",
        {
            scope,
            reason
        }
    );
}

export function invalidateAll({
    reason = "manual-invalidation"
} = {}) {
    for (const scope of SCOPES) {
        cancelRequest(scope);
    }

    publish(
        "illustrations-invalidated",
        {
            scopes: [...SCOPES],
            reason
        }
    );
}

export function notifyProfilePhotoChanged(scope) {
    assertProfileScope(scope);

    invalidateScope(scope, {
        reason:
            "profile-photo-changed"
    });
}

/* =========================================================
   26. EXPLICIT RELEASE
   ========================================================= */

export function releaseScope(scope) {
    assertScope(scope);

    cancelRequest(scope);

    const result =
        activeResults.get(scope);

    activeResults.delete(scope);

    if (
        result?.ownedObjectURL &&
        result.url
    ) {
        revokeOwnedObjectURL(
            result.url
        );
    }

    for (const [url, ownerScope] of [
        ...retiredObjectURLs.entries()
    ]) {
        if (ownerScope === scope) {
            retiredObjectURLs.delete(url);

            revokeOwnedObjectURL(url);
        }
    }

    return {
        scope,
        released: Boolean(result)
    };
}

/* =========================================================
   27. APPEARANCE CHANGE INTEGRATION
   ========================================================= */

function onAppearanceChanged(event) {
    switch (event.type) {
        case "appearance-preview-started":
        case "appearance-preview-cleared":
            if (
                isAppearanceScope(
                    event.scope
                )
            ) {
                invalidateScope(
                    event.scope,
                    {
                        reason:
                            event.type
                    }
                );

                return;
            }

            break;

        case "appearance-resolved":
        case "appearance-saved":
        case "appearance-initialized":
        case "appearance-previews-cleared":
            invalidateAll({
                reason:
                    event.type
            });

            return;

        default:
            return;
    }
}

/* =========================================================
   28. RESPONSIVE INTEGRATION
   ========================================================= */

function onMobileViewportChanged() {
    invalidateScope(
        "system",
        {
            reason:
                "viewport-changed"
        }
    );
}

function startResponsiveMonitoring() {
    if (
        typeof globalThis.matchMedia !==
        "function"
    ) {
        return;
    }

    mobileMediaQuery =
        globalThis.matchMedia(
            MOBILE_MEDIA_QUERY
        );

    if (
        typeof mobileMediaQuery.addEventListener ===
        "function"
    ) {
        mobileMediaQuery.addEventListener(
            "change",
            onMobileViewportChanged
        );
    } else if (
        typeof mobileMediaQuery.addListener ===
        "function"
    ) {
        mobileMediaQuery.addListener(
            onMobileViewportChanged
        );
    }
}

function stopResponsiveMonitoring() {
    if (!mobileMediaQuery) {
        return;
    }

    if (
        typeof mobileMediaQuery.removeEventListener ===
        "function"
    ) {
        mobileMediaQuery.removeEventListener(
            "change",
            onMobileViewportChanged
        );
    } else if (
        typeof mobileMediaQuery.removeListener ===
        "function"
    ) {
        mobileMediaQuery.removeListener(
            onMobileViewportChanged
        );
    }

    mobileMediaQuery = null;
}

/* =========================================================
   29. INITIALIZATION
   ========================================================= */

export function initialize() {
    if (initialized) {
        return getState();
    }

    const appearanceState =
        sessionAppearance.getState();

    if (!appearanceState.initialized) {
        fail(
            "APPEARANCE_CONTROLLER_REQUIRED",
            "Initialize session appearance before illustrations."
        );
    }

    generation += 1;

    initialized = true;

    try {
        appearanceUnsubscribe =
            sessionAppearance.subscribe(
                onAppearanceChanged
            );

        startResponsiveMonitoring();

        publish(
            "illustration-resolver-initialized",
            {
                scopes:
                    [...SCOPES]
            }
        );

        return getState();
    } catch (error) {
        destroy();

        rememberError(error);

        throw error;
    }
}

/* =========================================================
   30. CLEANUP
   ========================================================= */

export function destroy() {
    generation += 1;

    initialized = false;

    if (appearanceUnsubscribe) {
        appearanceUnsubscribe();
        appearanceUnsubscribe = null;
    }

    stopResponsiveMonitoring();

    for (const scope of SCOPES) {
        releaseScope(scope);
    }

    releaseAllObjectURLs();

    retiredObjectURLs.clear();
    activeRequests.clear();
    activeResults.clear();

    profileProviders.clear();

    listeners.clear();

    mediaProvider = null;

    lastError = null;
}

/* =========================================================
   31. DISPLAY CONTRACT
   ========================================================= */

/**
 * A renderer may use this helper to update
 * its existing HTML image element.
 *
 * If a personal photo is unavailable,
 * the existing display is preserved.
 *
 * When no illustration is available,
 * the renderer can show its neutral placeholder.
 *
 * The resolver does not create interface markup.
 */

export function applyIllustrationToImage(
    imageElement,
    result,
    {
        alt = ""
    } = {}
) {
    if (
        !imageElement ||
        typeof imageElement.setAttribute !==
            "function" ||
        typeof imageElement.removeAttribute !==
            "function"
    ) {
        fail(
            "INVALID_IMAGE_ELEMENT",
            "A valid image element is required."
        );
    }

    if (
        !isObject(result) ||
        !isAppearanceScope(result.scope)
    ) {
        fail(
            "INVALID_ILLUSTRATION_RESULT",
            "Invalid illustration result."
        );
    }

    if (result.preserveExistingDisplay) {
        return {
            applied: false,

            preserved: true,

            reason:
                result.reason
        };
    }

    const active =
        activeResults.get(
            result.scope
        );

    if (
        !active ||
        active.requestId !== result.requestId
    ) {
        return {
            applied: false,

            preserved: true,

            reason:
                "stale-illustration-result"
        };
    }

    if (
        !active.visible ||
        !active.url ||
        !active.verified
    ) {
        imageElement.removeAttribute("src");
        imageElement.removeAttribute("srcset");

        imageElement.hidden = true;

        acknowledgeDisplay(
            active.scope,
            active.requestId
        );

        return {
            applied: true,

            visible: false,

            reason:
                active.reason
        };
    }

    imageElement.removeAttribute("srcset");

    imageElement.alt = alt;

    imageElement.decoding = "async";

    imageElement.style.objectFit =
        active.fit;

    imageElement.src =
        active.url;

    imageElement.hidden = false;

    acknowledgeDisplay(
        active.scope,
        active.requestId
    );

    return {
        applied: true,

        visible: true,

        source:
            active.source
    };
}

/* =========================================================
   32. STATE
   ========================================================= */

export function getState() {
    return {
        schemaVersion:
            ILLUSTRATION_SCHEMA_VERSION,

        version:
            ILLUSTRATION_RESOLVER_VERSION,

        initialized,

        mobileViewport:
            isMobileViewport(),

        privateMediaProviderRegistered:
            hasMediaProvider(),

        profileProviders: {
            ananel:
                profileProviders.has("ananel"),

            milena:
                profileProviders.has("milena")
        },

        pendingRequests:
            activeRequests.size,

        activeIllustrations:
            Object.fromEntries(
                SCOPES.map(scope => {
                    const result =
                        activeResults.get(scope);

                    return [
                        scope,

                        result
                            ? {
                                source:
                                    result.source,

                                appearanceId:
                                    result.appearanceId,

                                visible:
                                    result.visible,

                                loaded:
                                    result.loaded,

                                personal:
                                    result.personalPhotographExists,

                                requestId:
                                    result.requestId
                            }
                            : null
                    ];
                })
            ),

        ownedObjectURLs:
            ownedObjectURLs.size,

        retiredObjectURLs:
            retiredObjectURLs.size,

        lastError:
            lastError
                ? clone(lastError)
                : null
    };
}

/* =========================================================
   33. DIAGNOSTICS
   ========================================================= */

export function getDiagnostics() {
    return {
        ...getState(),

        formats: {
            system:
                getIllustrationFormat("system"),

            ananel:
                getIllustrationFormat("ananel"),

            milena:
                getIllustrationFormat("milena")
        },

        policy: {
            defaultSystemIllustration:
                DEFAULT_SYSTEM_ILLUSTRATION,

            priority: [
                "personal-photograph",
                "active-appearance",
                "selected-base-appearance",
                "existing-profile-placeholder",
                "default-source"
            ],

            preservePersonalPhotographs: true,

            preserveExistingDisplayOnPhotoReadFailure:
                true,

            systemIllustrationLoadsOnMobile: false,

            profileIllustrationLoadsOnMobile: true,

            crossProfileFallback: false,

            automaticImageCropping: false,

            externalImageURLsAllowed: false,

            storedPhotographsModified: false
        },

        supportedImageTypes: [
            ...SUPPORTED_IMAGE_TYPES
        ],

        statistics:
            clone(statistics),

        memory: {
            managedObjectURLs:
                ownedObjectURLs.size,

            awaitingDisplayAcknowledgement:
                retiredObjectURLs.size,

            activeRequestCount:
                activeRequests.size
        },

        integration: {
            appearanceController:
                sessionAppearance
                    .getState()
                    .initialized,

            existingPolaroidProviders:
                profileProviders.size,

            privateMediaProvider:
                hasMediaProvider(),

            mediaUploadImplementedHere: false,

            mediaSynchronizationImplementedHere:
                false,

            browserVisualTestsCompleted: false
        }
    };
}

/* =========================================================
   34. PURE SELF-CHECK
   ========================================================= */

export function validateIllustrationResolver() {
    const tests = [];

    function check(name, callback) {
        try {
            const passed =
                callback() === true;

            tests.push({
                name,

                status:
                    passed
                        ? "PASS"
                        : "FAIL",

                error:
                    passed
                        ? null
                        : "Unexpected result."
            });
        } catch (error) {
            tests.push({
                name,

                status: "FAIL",

                error:
                    error.message
            });
        }
    }

    const base =
        getAppearancePreset("coffee");

    const holiday =
        getAppearancePreset("christmas");

    holiday.illustrations.system.source =
        "assets/graphics/session/christmas.png";

    holiday.illustrations.ananel.source =
        "assets/graphics/polaroids/ananel-christmas.png";

    holiday.illustrations.milena.source =
        "assets/graphics/polaroids/milena-christmas.png";

    check(
        "System PNG asset accepted",
        () =>
            isIllustrationReference(
                DEFAULT_SYSTEM_ILLUSTRATION
            )
    );

    check(
        "Private media reference accepted",
        () =>
            isIllustrationReference(
                "media:example-private-image"
            )
    );

    check(
        "External URL rejected",
        () =>
            !isIllustrationReference(
                "https://example.com/image.png"
            )
    );

    check(
        "SVG source rejected",
        () =>
            !isIllustrationReference(
                "assets/graphics/example.svg"
            )
    );

    check(
        "Path traversal rejected",
        () =>
            !isIllustrationReference(
                "assets/../private.png"
            )
    );

    check(
        "Temporary URL rejected",
        () =>
            !isIllustrationReference(
                "blob:example"
            )
    );

    check(
        "System uses horizontal format",
        () =>
            getIllustrationFormat(
                "system"
            ).aspectRatio === "16:9"
    );

    check(
        "Ananel uses square format",
        () =>
            getIllustrationFormat(
                "ananel"
            ).aspectRatio === "1:1"
    );

    check(
        "Milena uses square format",
        () =>
            getIllustrationFormat(
                "milena"
            ).aspectRatio === "1:1"
    );

    check(
        "System illustration does not load on mobile",
        () =>
            shouldDisplayIllustration({
                scope: "system",
                mobile: true
            }).loadAllowed === false
    );

    check(
        "Mobile polaroid remains available",
        () =>
            shouldDisplayIllustration({
                scope: "ananel",
                mobile: true
            }).loadAllowed === true
    );

    check(
        "Disabled illustration does not load",
        () =>
            shouldDisplayIllustration({
                scope: "system",
                mobile: false,
                enabled: false
            }).loadAllowed === false
    );

    check(
        "User photograph overrides holiday",
        () => {
            const candidates =
                buildIllustrationCandidates({
                    scope: "system",

                    appearance:
                        holiday,

                    baseAppearance:
                        base,

                    settings: {
                        illustration: {
                            userSource:
                                "media:personal-photo",

                            automatic: true
                        }
                    }
                });

            return (
                candidates[0].source ===
                    "user-photograph" &&

                candidates[0].reference ===
                    "media:personal-photo"
            );
        }
    );

    check(
        "Existing polaroid overrides theme",
        () => {
            const candidates =
                buildIllustrationCandidates({
                    scope: "ananel",

                    appearance:
                        holiday,

                    existingUserPhoto: {
                        reference:
                            "media:existing-polaroid"
                    }
                });

            return (
                candidates[0].personal === true &&
                candidates[0].reference ===
                    "media:existing-polaroid"
            );
        }
    );

    check(
        "System holiday image selected",
        () => {
            const candidates =
                buildIllustrationCandidates({
                    scope: "system",

                    appearance:
                        holiday,

                    baseAppearance:
                        base
                });

            return (
                candidates[0].source ===
                    "active-appearance"
            );
        }
    );

    check(
        "Ananel receives its own illustration",
        () => {
            const candidates =
                buildIllustrationCandidates({
                    scope: "ananel",

                    appearance:
                        holiday
                });

            return (
                candidates[0].reference ===
                holiday.illustrations.ananel.source
            );
        }
    );

    check(
        "Milena receives its own illustration",
        () => {
            const candidates =
                buildIllustrationCandidates({
                    scope: "milena",

                    appearance:
                        holiday
                });

            return (
                candidates[0].reference ===
                holiday.illustrations.milena.source
            );
        }
    );

    check(
        "No cross-profile image fallback",
        () => {
            const appearance =
                clone(holiday);

            appearance.illustrations.milena.source =
                null;

            const candidates =
                buildIllustrationCandidates({
                    scope: "milena",

                    appearance,

                    existingPlaceholder: {
                        reference:
                            "assets/graphics/test-milena.png"
                    }
                });

            return (
                candidates.length === 1 &&

                candidates[0].source ===
                    "profile-placeholder"
            );
        }
    );

    check(
        "Missing holiday image uses system base",
        () => {
            const appearance =
                clone(holiday);

            appearance.illustrations.system.source =
                null;

            const candidates =
                buildIllustrationCandidates({
                    scope: "system",

                    appearance,

                    baseAppearance:
                        base
                });

            return (
                candidates[0].reference ===
                    DEFAULT_SYSTEM_ILLUSTRATION &&

                candidates[0].source ===
                    "base-appearance"
            );
        }
    );

    check(
        "Automatic image replacement can be disabled",
        () => {
            const candidates =
                buildIllustrationCandidates({
                    scope: "system",

                    appearance:
                        holiday,

                    baseAppearance:
                        base,

                    settings: {
                        illustration: {
                            automatic: false
                        }
                    }
                });

            return (
                candidates.every(
                    candidate =>
                        candidate.source !==
                        "active-appearance"
                )
            );
        }
    );

    check(
        "Duplicate fallback reference removed",
        () => {
            const candidates =
                buildIllustrationCandidates({
                    scope: "system",

                    appearance:
                        base,

                    baseAppearance:
                        base,

                    settings: {
                        illustration: {
                            defaultSource:
                                DEFAULT_SYSTEM_ILLUSTRATION
                        }
                    }
                });

            return candidates.length === 1;
        }
    );

    check(
        "No profile placeholder path invented",
        () => {
            const candidates =
                buildIllustrationCandidates({
                    scope: "ananel"
                });

            return candidates.length === 0;
        }
    );

    const passed =
        tests.filter(
            test => test.status === "PASS"
        ).length;

    const failed =
        tests.filter(
            test => test.status === "FAIL"
        ).length;

    return {
        valid:
            failed === 0,

        schemaVersion:
            ILLUSTRATION_SCHEMA_VERSION,

        version:
            ILLUSTRATION_RESOLVER_VERSION,

        total:
            tests.length,

        passed,
        failed,

        tests,

        browserLoadingTested: false,

        privateMediaLoadingTested: false
    };
}

/* =========================================================
   35. PUBLIC API
   ========================================================= */

const illustrationResolver = Object.freeze({
    version:
        ILLUSTRATION_RESOLVER_VERSION,

    schemaVersion:
        ILLUSTRATION_SCHEMA_VERSION,

    sources:
        ILLUSTRATION_SOURCES,

    referenceTypes:
        ILLUSTRATION_REFERENCE_TYPES,

    reasons:
        ILLUSTRATION_REASONS,

    initialize,
    destroy,

    subscribe,

    normalizeIllustrationReference,
    isIllustrationReference,

    resolveAssetURL,

    registerMediaProvider,
    hasMediaProvider,

    registerProfileProvider,
    hasProfileProvider,

    isMobileViewport,

    getIllustrationFormat,

    shouldDisplayIllustration,

    buildIllustrationCandidates,

    verifyImageLoad,

    resolveIllustration,
    resolveSystemIllustration,
    resolvePolaroidIllustration,

    getCurrentIllustration,

    acknowledgeDisplay,

    invalidateScope,
    invalidateAll,

    notifyProfilePhotoChanged,

    releaseScope,

    applyIllustrationToImage,

    getState,
    getDiagnostics,

    validateIllustrationResolver
});

export default illustrationResolver;
