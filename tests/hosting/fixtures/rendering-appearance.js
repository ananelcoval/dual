/* ==================================================
   DUAL.
   Diagnostics — Isolated Appearance Controller
   Version 1.0.0
================================================== */

const listeners = new Set();

const scopes = new Map();

const resolutions = new Map();

let initialized = true;

export function setDiagnosticAppearance(
  scope,
  {
    settings = {},
    appearance = null
  } = {}
) {

  scopes.set(scope, {

    ...settings,

    illustration: {

      enabled: true,

      automatic: true,

      ...settings.illustration

    }

  });

  resolutions.set(scope, {

    appearance

  });

}

export function getState() {

  return { initialized };

}

export function getScopeSettings(scope) {

  return structuredClone(

    scopes.get(scope) || {

      illustration: {

        enabled: true,

        automatic: true

      }

    }

  );

}

export function getResolution(scope) {

  return structuredClone(

    resolutions.get(scope) || {

      appearance: null

    }

  );

}

export function getAppearance() {

  return null;

}

export function subscribe(listener) {

  listeners.add(listener);

  return () => listeners.delete(listener);

}

export function resetDiagnosticAppearance() {

  scopes.clear();

  resolutions.clear();

}

export function destroy() {

  initialized = false;

  listeners.clear();

  resetDiagnosticAppearance();

}

export default Object.freeze({

  getState,

  getScopeSettings,

  getResolution,

  getAppearance,

  subscribe,

  destroy

});
