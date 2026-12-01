
// ==================================================
// DUAL. — Profile Management
// ==================================================

import { CONFIG } from "./config.js";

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
    enabled: true
  }),

  milena: Object.freeze({
    id: "milena",
    name: "Milena",
    displayName: "milena.",
    initials: "M",
    description: "Personal workspace",
    theme: "milena",
    enabled: true
  })

});

// --------------------------------------------------
// Constants
// --------------------------------------------------

const STORAGE_KEY =
  `${CONFIG.storage.local.namespace}.activeProfile`;

export const PROFILE_CHANGE_EVENT =
  "dual:profile-changed";

// --------------------------------------------------
// Profile validation
// --------------------------------------------------

export function isValidProfile(profileId) {
  return (
    typeof profileId === "string" &&
    Object.hasOwn(PROFILES, profileId) &&
    PROFILES[profileId].enabled === true
  );
}

export function getProfile(profileId) {
  return isValidProfile(profileId)
    ? PROFILES[profileId]
    : null;
}

export function getProfiles() {
  return Object.values(PROFILES)
    .filter(profile => profile.enabled);
}

// --------------------------------------------------
// Default profile
// --------------------------------------------------

function getDefaultProfileId() {

  if (isValidProfile(CONFIG.app.defaultProfile)) {
    return CONFIG.app.defaultProfile;
  }

  const fallback = getProfiles()[0];

  if (!fallback) {
    throw new Error("No enabled profiles found.");
  }

  return fallback.id;
}

// --------------------------------------------------
// Saved profile
// --------------------------------------------------

function readSavedProfile() {

  try {

    const saved = localStorage.getItem(STORAGE_KEY);

    if (isValidProfile(saved)) {
      return saved;
    }

  } catch (error) {

    console.warn(
      "[DUAL.] Unable to read profile preference.",
      error
    );

  }

  return getDefaultProfileId();
}

function saveProfile(profileId) {

  try {

    localStorage.setItem(STORAGE_KEY, profileId);

    return true;

  } catch (error) {

    console.warn(
      "[DUAL.] Unable to save profile preference.",
      error
    );

    return false;

  }
}

// --------------------------------------------------
// Active profile state
// --------------------------------------------------

let activeProfileId = readSavedProfile();

export function getActiveProfileId() {
  return activeProfileId;
}

export function getActiveProfile() {
  return PROFILES[activeProfileId];
}

// --------------------------------------------------
// Apply profile theme
// --------------------------------------------------

export function applyProfileTheme(
  profileId = activeProfileId
) {

  const profile = getProfile(profileId);

  if (!profile) {
    throw new Error(`Invalid profile: ${profileId}`);
  }

  document.documentElement.dataset.profile =
    profile.id;

  document.documentElement.dataset.theme =
    profile.theme;

  return profile;
}

// --------------------------------------------------
// Switch profile
// --------------------------------------------------

export function setActiveProfile(
  profileId,
  { persist = true } = {}
) {

  if (!isValidProfile(profileId)) {
    throw new Error(`Invalid profile: ${profileId}`);
  }

  const previousProfileId = activeProfileId;

  activeProfileId = profileId;

  const profile = applyProfileTheme(profileId);

  const persisted = persist
    ? saveProfile(profileId)
    : false;

  if (previousProfileId !== profileId) {

    window.dispatchEvent(

      new CustomEvent(PROFILE_CHANGE_EVENT, {

        detail: {
          previousProfileId,
          profileId,
          profile,
          persisted
        }

      })

    );

  }

  return profile;
}

// --------------------------------------------------
// Profile availability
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

export function resetActiveProfile() {
  return setActiveProfile(getDefaultProfileId());
}

// --------------------------------------------------
// Initialization
// --------------------------------------------------

export function initializeProfiles() {
  return applyProfileTheme(activeProfileId);
}
