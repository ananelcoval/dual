
// ==================================================
// DUAL. — Appearance Media Integration
// Foundation 01.8
// Version: 1.0.0
// ==================================================

import media from "./media.js";
import profiles from "./profiles.js";
import sessionAppearance from "./session-appearance.js";
import illustrationResolver from "./illustration-resolver.js";

import {
  EVENTS,
  on
} from "./events.js";

// ==================================================
// Configuration
// ==================================================

export const APPEARANCE_MEDIA_VERSION = "1.0.0";

const PROVIDER_ID = "calendar-appearance";

const PROFILE_SCOPES = Object.freeze([
  "ananel",
  "milena"
]);

// ==================================================
// Runtime state
// ==================================================

let initialized = false;

let generation = 0;

const subscriptions = [];

const pendingRequests = new Map();

const statistics = {
  requests: 0,
  resolved: 0,
  fallbacks: 0,
  cancelled: 0,
  failures: 0,
  invalidations: 0
};

// ==================================================
// Utilities
// ==================================================

function isProfileScope(scope) {
  return PROFILE_SCOPES.includes(scope);
}

function isCurrent(requestGeneration) {
  return (
    initialized &&
    generation === requestGeneration
  );
}

function rememberSubscription(unsubscribe) {
  if (typeof unsubscribe === "function") {
    subscriptions.push(unsubscribe);
  }
}

function isCancellation(error) {
  return (
    error?.name === "AbortError" ||
    error?.code === "REQUEST_CANCELLED"
  );
}

// ==================================================
// Existing profile photographs
// ==================================================

async function getUserPhoto(profileId, signal) {
  if (signal?.aborted) {
    throw new DOMException(
      "Request cancelled.",
      "AbortError"
    );
  }

  const record = await media.get(profileId);

  if (signal?.aborted) {
    throw new DOMException(
      "Request cancelled.",
      "AbortError"
    );
  }

  if (!record) return null;

  if (!(record.blob instanceof Blob)) {
    throw new Error(
      "Stored polaroid photograph is unavailable."
    );
  }

  return {
    blob: record.blob
  };
}

function getPlaceholder(profileId) {
  const fallback = media.getDefaultPolaroid(
    profileId
  );

  if (
    !fallback ||
    typeof fallback.filename !== "string"
  ) {
    return null;
  }

  const reference =
    `assets/images/polaroids/${fallback.filename}`;

  if (
    !illustrationResolver
      .isIllustrationReference(reference)
  ) {
    return null;
  }

  if (
    illustrationResolver.resolveAssetURL(reference) !==
    fallback.url
  ) {
    return null;
  }

  return {
    reference
  };
}

// ==================================================
// Profile provider registration
// ==================================================

function registerProfileProviders() {
  for (const profileId of PROFILE_SCOPES) {
    const unregister =
      illustrationResolver.registerProfileProvider(
        profileId,
        {
          getUserPhoto: ({ signal } = {}) =>
            getUserPhoto(profileId, signal),

          getPlaceholder: () =>
            getPlaceholder(profileId)
        }
      );

    rememberSubscription(unregister);
  }
}

// ==================================================
// Request cancellation
// ==================================================

function cancelPending(profileId) {
  const request = pendingRequests.get(profileId);

  if (!request) return false;

  pendingRequests.delete(profileId);

  request.controller.abort();

  return true;
}

function cancelAllPending() {
  for (const profileId of [
    ...pendingRequests.keys()
  ]) {
    cancelPending(profileId);
  }
}

// ==================================================
// Resolve appearance photograph
// ==================================================

async function performResolution(
  profileId,
  request
) {
  statistics.requests++;

  const requestGeneration = generation;

  const signal = request.controller.signal;

  try {
    if (
      !isCurrent(requestGeneration) ||
      signal.aborted
    ) {
      return null;
    }

    const settings =
      sessionAppearance.getScopeSettings(
        profileId
      );

    // Existing photographs and profile placeholders
    // remain independent of calendar decoration.

    if (settings?.illustration?.enabled === false) {
      statistics.fallbacks++;
      return null;
    }

    const result =
      await illustrationResolver
        .resolvePolaroidIllustration(
          profileId,
          {
            signal,
            includePreview: true,

            // media.js has already established
            // that no stored personal photo exists.
            existingUserPhoto: null
          }
        );

    if (
      !isCurrent(requestGeneration) ||
      signal.aborted ||
      pendingRequests.get(profileId) !== request
    ) {
      statistics.cancelled++;
      return null;
    }

    if (
      result.preserveExistingDisplay ||
      !result.visible ||
      !result.loaded ||
      !result.verified ||
      !result.url
    ) {
      statistics.fallbacks++;
      return null;
    }

    const acceptedSources = [
      illustrationResolver.sources.USER_PHOTOGRAPH,

      illustrationResolver.sources.ACTIVE_APPEARANCE,

      illustrationResolver.sources.BASE_APPEARANCE
    ];

    if (!acceptedSources.includes(result.source)) {
      statistics.fallbacks++;
      return null;
    }

    // The existing widget does not yet acknowledge
    // display of resolver-owned temporary URLs.
    // Until the private media display contract is
    // connected, accept repository assets only.

    if (result.ownedObjectURL) {
      illustrationResolver.releaseScope(profileId);

      statistics.fallbacks++;

      return null;
    }

    // A repository asset requires no temporary
    // URL ownership transfer to the existing widget.

    statistics.resolved++;

    return {
      id: result.reference || result.url,

      imageId:
        result.reference ||
        result.appearanceId ||
        result.url,

      url: result.url
    };

  } catch (error) {
    if (
      signal.aborted ||
      isCancellation(error) ||
      !isCurrent(requestGeneration)
    ) {
      statistics.cancelled++;

      return null;
    }

    statistics.failures++;

    console.warn(
      "[DUAL Appearance Media] Resolution failed.",
      error
    );

    return null;

  } finally {
    if (
      pendingRequests.get(profileId) === request
    ) {
      pendingRequests.delete(profileId);
    }
  }
}

// ==================================================
// External media provider
// ==================================================

function resolveAppearancePolaroid({
  profileId
} = {}) {
  if (
    !initialized ||
    !isProfileScope(profileId)
  ) {
    return Promise.resolve(null);
  }

  // Concurrent requests for the same profile
  // share the existing resolution.

  const existing =
    pendingRequests.get(profileId);

  if (existing) {
    return existing.promise;
  }

  const request = {
    controller: new AbortController(),

    promise: null
  };

  pendingRequests.set(
    profileId,
    request
  );

  request.promise = Promise.resolve().then(
    () => performResolution(
      profileId,
      request
    )
  );

  return request.promise;
}

function registerMediaPresentationProvider() {
  const unregister =
    media.registerPolaroidProvider({
      id: PROVIDER_ID,

      resolve: resolveAppearancePolaroid
    });

  rememberSubscription(unregister);
}

// ==================================================
// Appearance invalidation
// ==================================================

function refreshProfile(profileId) {
  if (
    !initialized ||
    !isProfileScope(profileId)
  ) {
    return;
  }

  cancelPending(profileId);

  statistics.invalidations++;

  if (
    profiles.getActiveId() === profileId
  ) {
    media.notifyPolaroidPresentationChanged(
      profileId
    );
  }
}

function handleIllustrationEvent(event) {
  if (!initialized || !event) return;

  switch (event.type) {
    case "illustration-invalidated":
      if (
        event.reason ===
        "profile-photo-changed"
      ) {
        // The original media event already
        // refreshes the desktop widget.

        cancelPending(event.scope);

        return;
      }

      refreshProfile(event.scope);

      break;

    case "illustrations-invalidated":
      for (const profileId of PROFILE_SCOPES) {
        refreshProfile(profileId);
      }

      break;

    default:
      break;
  }
}

// ==================================================
// Personal media changes
// ==================================================

function handleMediaChange(detail = {}) {
  if (!initialized) return;

  // Presentation-only changes must not
  // invalidate the resolver recursively.

  if (
    detail.operation === "presentation" ||
    detail.persistent === false
  ) {
    return;
  }

  const profileId = detail.profileId;

  if (!isProfileScope(profileId)) {
    return;
  }

  if (detail.operation === "caption") {
    return;
  }

  cancelPending(profileId);

  illustrationResolver
    .notifyProfilePhotoChanged(profileId);
}

// ==================================================
// Profile switching
// ==================================================

function handleProfileChange() {
  if (!initialized) return;

  const activeProfile = profiles.getActiveId();

  for (const profileId of PROFILE_SCOPES) {
    if (profileId !== activeProfile) {
      cancelPending(profileId);

      illustrationResolver.releaseScope(
        profileId
      );
    }
  }

  // The existing polaroid widget subscribes
  // to PROFILE_CHANGED independently.
}

// ==================================================
// Initialization
// ==================================================

export function initialize() {
  if (initialized) {
    return getDiagnostics();
  }

  if (
    !illustrationResolver.getState().initialized
  ) {
    throw new Error(
      "Initialize the illustration resolver first."
    );
  }

  if (
    !sessionAppearance.getState().initialized
  ) {
    throw new Error(
      "Initialize the appearance controller first."
    );
  }

  initialized = true;

  generation++;

  try {
    registerProfileProviders();

    rememberSubscription(
      illustrationResolver.subscribe(
        handleIllustrationEvent
      )
    );

    rememberSubscription(
      on(
        EVENTS.POLAROID_CHANGED,
        handleMediaChange
      )
    );

    rememberSubscription(
      on(
        EVENTS.PROFILE_CHANGED,
        handleProfileChange
      )
    );

    registerMediaPresentationProvider();

    return getDiagnostics();

  } catch (error) {
    destroy();

    throw error;
  }
}

// ==================================================
// Cleanup
// ==================================================

export function destroy() {
  initialized = false;

  generation++;

  cancelAllPending();

  // Remove subscriptions in reverse
  // registration order.

  while (subscriptions.length) {
    const unsubscribe = subscriptions.pop();

    try {
      unsubscribe();

    } catch (error) {
      console.warn(
        "[DUAL Appearance Media] Cleanup failed.",
        error
      );
    }
  }

  for (const profileId of PROFILE_SCOPES) {
    illustrationResolver.releaseScope(profileId);
  }
}

// ==================================================
// Manual refresh
// ==================================================

export function refresh(
  profileId = profiles.getActiveId()
) {
  if (
    !initialized ||
    !isProfileScope(profileId)
  ) {
    return false;
  }

  illustrationResolver.invalidateScope(
    profileId,
    {
      reason: "appearance-media-refresh"
    }
  );

  return true;
}

// ==================================================
// Diagnostics
// ==================================================

export function getDiagnostics() {
  return {
    version: APPEARANCE_MEDIA_VERSION,

    initialized,

    providerId: PROVIDER_ID,

    pendingRequests: pendingRequests.size,

    profiles: Object.fromEntries(
      PROFILE_SCOPES.map(profileId => [
        profileId,
        {
          registered:
            illustrationResolver
              .hasProfileProvider(profileId)
        }
      ])
    ),

    statistics: {
      ...statistics
    },

    capabilities: {
      personalPhotographPriority: true,

      appearancePhotographs: true,

      calendarInvalidation: true,

      manualAppearancePreview: true,

      existingPlaceholderFallback: true,

      crossProfileFallback: false,

      privateAppearanceMedia: false,

      persistentPhotoModification: false,

      databaseMigrationRequired: false,

      browserIntegrationVerified: false
    }
  };
}

// ==================================================
// Public interface
// ==================================================

const appearanceMedia = Object.freeze({
  version: APPEARANCE_MEDIA_VERSION,

  initialize,

  destroy,

  refresh,

  getDiagnostics
});

export default appearanceMedia;
