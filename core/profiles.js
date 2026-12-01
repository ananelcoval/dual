
// ==================================================
// DUAL. — Profile Management
// ==================================================

import { CONFIG } from "./config.js";

// --------------------------------------------------
// Configuration
// --------------------------------------------------

const STORAGE_KEY =
  `${CONFIG.storage.local.namespace}.activeProfile`;

export const PROFILE_CHANGE_EVENT =
  "dual:profile-changed";

// --------------------------------------------------
// Profile definitions
// --------------------------------------------------

export const PROFILES = Object.freeze({

  ananel: Object.freeze({

    id: "ananel",

    name: "Ananel",

    displayName: "ananel.",

    initials: "AC",

    description: "Hogwarts workspace",

    theme: "ananel",

    defaultThemeId: "default",

    enabled: true

  }),

  milena: Object.freeze({

    id: "milena",

    name: "Milena",

    displayName: "milena.",

    initials: "M",

    description: "Personal workspace",

    theme: "milena",

    defaultThemeId: "default",

    enabled: true

  })

});

// --------------------------------------------------
// Validation
// --------------------------------------------------

export function isValidProfile(profileId) {

  return (

    typeof profileId === "string" &&

    Object.prototype.hasOwnProperty.call(
      PROFILES,
      profileId
    ) &&

    PROFILES[profileId].enabled === true

  );

}

// --------------------------------------------------
// Default profile
// --------------------------------------------------

function getDefaultProfileId() {

  const configured =
    CONFIG.app.defaultProfile;

  if (isValidProfile(configured)) {

    return configured;

  }

  return Object.keys(PROFILES).find(

    profileId => isValidProfile(profileId)

  );

}

// --------------------------------------------------
// Persistent profile preference
// --------------------------------------------------

function readSavedProfile() {

  try {

    const saved =
      localStorage.getItem(STORAGE_KEY);

    if (isValidProfile(saved)) {

      return saved;

    }

  } catch (error) {

    console.warn(

      "[DUAL.] Cannot read profile preference.",

      error

    );

  }

  return getDefaultProfileId();

}

function saveProfilePreference(profileId) {

  try {

    localStorage.setItem(

      STORAGE_KEY,

      profileId

    );

    return true;

  } catch (error) {

    console.warn(

      "[DUAL.] Cannot save profile preference.",

      error

    );

    return false;

  }

}

// --------------------------------------------------
// State
// --------------------------------------------------

let activeProfileId = readSavedProfile();

// --------------------------------------------------
// Profile lookup
// --------------------------------------------------

export function getProfile(profileId) {

  if (!isValidProfile(profileId)) {

    return null;

  }

  return PROFILES[profileId];

}

export function getProfiles() {

  return Object.values(PROFILES).filter(

    profile => profile.enabled

  );

}

export function getActiveProfileId() {

  return activeProfileId;

}

export function getActiveProfile() {

  return getProfile(activeProfileId);

}

// --------------------------------------------------
// Base profile appearance
// --------------------------------------------------

// This function sets the profile identity and the
// fallback CSS theme.
//
// Custom palettes are managed by themes.js.
//
// data-profile  = active workspace
// data-theme    = base CSS theme family
// data-theme-id = selected palette, managed by themes.js

export function applyProfileTheme(

  profileId = activeProfileId

) {

  const profile = getProfile(profileId);

  if (!profile) {

    throw new Error(

      `Invalid profile: ${profileId}`

    );

  }

  const root = document.documentElement;

  root.dataset.profile = profile.id;

  root.dataset.theme = profile.theme;

  return profile;

}

// --------------------------------------------------
// Profile change event
// --------------------------------------------------

function dispatchProfileChange({

  previousProfileId,

  profileId,

  persisted

}) {

  window.dispatchEvent(

    new CustomEvent(

      PROFILE_CHANGE_EVENT,

      {

        detail: {

          previousProfileId,

          profileId,

          profile: getProfile(profileId),

          persisted

        }

      }

    )

  );

}

// --------------------------------------------------
// Switch active profile
// --------------------------------------------------

export function setActiveProfile(

  profileId,

  { persist = true } = {}

) {

  if (!isValidProfile(profileId)) {

    throw new Error(

      `Invalid profile: ${profileId}`

    );

  }

  const previousProfileId =
    activeProfileId;

  activeProfileId = profileId;

  // Apply the profile identity and fallback theme.

  applyProfileTheme(profileId);

  // Save the selected workspace independently
  // from its selected color palette.

  const persisted = persist

    ? saveProfilePreference(profileId)

    : false;

  // Other system modules react to this event.
  // Theme Manager restores the selected palette.
  // Window Manager restores the profile workspace.

  if (previousProfileId !== profileId) {

    dispatchProfileChange({

      previousProfileId,

      profileId,

      persisted

    });

  }

  return getActiveProfile();

}

// --------------------------------------------------
// Application availability
// --------------------------------------------------

export function isAvailableForProfile(

  allowedProfiles = [],

  profileId = activeProfileId

) {

  if (!isValidProfile(profileId)) {

    return false;

  }

  if (!Array.isArray(allowedProfiles)) {

    return false;

  }

  return (

    allowedProfiles.includes("*") ||

    allowedProfiles.includes(profileId)

  );

}

// --------------------------------------------------
// Reset profile
// --------------------------------------------------

export function resetActiveProfile(

  { persist = true } = {}

) {

  return setActiveProfile(

    getDefaultProfileId(),

    { persist }

  );

}

// --------------------------------------------------
// Initialization
// --------------------------------------------------

export function initializeProfiles() {

  const profileId = readSavedProfile();

  return setActiveProfile(

    profileId,

    { persist: false }

  );

}

// --------------------------------------------------
// Public interface
// --------------------------------------------------

export const profileManager = Object.freeze({

  get: getProfile,

  getAll: getProfiles,

  getActive: getActiveProfile,

  getActiveId: getActiveProfileId,

  setActive: setActiveProfile,

  isValid: isValidProfile,

  isAvailable: isAvailableForProfile,

  applyTheme: applyProfileTheme,

  reset: resetActiveProfile,

  initialize: initializeProfiles

});

export default profileManager;
