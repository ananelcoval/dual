/* ==================================================
   DUAL. — Dynamic Workspace Favicon
   ================================================== */

import profiles from "../core/profiles.js";
import { EVENTS, on } from "../core/events.js";

const FAVICONS = Object.freeze({
  ananel: "favicon-ananel.png",
  milena: "favicon-milena.png"
});

export function updateFavicon() {
  const profileId = profiles.getActiveId();

  const filename =
    FAVICONS[profileId] || FAVICONS.ananel;

  const favicon = document.getElementById(
    "dual-favicon"
  );

  if (!favicon) return;

  const url = new URL(
    `../assets/icons/${filename}`,
    import.meta.url
  ).href;

  favicon.type = "image/png";

  if (favicon.href !== url) {
    favicon.href = url;
  }
}

updateFavicon();

on(EVENTS.PROFILE_CHANGED, updateFavicon);
