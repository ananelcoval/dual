/* ==================================================
   DUAL.
   Diagnostics — Isolated Rendering Configuration
   Version 1.0.0
================================================== */

import originalConfig
  from "../../../core/config.js?rendering-original=1";

export * from "../../../core/config.js?rendering-original=1";

export const DIAGNOSTIC_NAMESPACE =
  `dual.diagnostics.rendering.${crypto.randomUUID()}`;

export const CONFIG = Object.freeze({

  ...originalConfig,

  storage: Object.freeze({

    ...originalConfig.storage,

    local: Object.freeze({

      ...originalConfig.storage.local,

      namespace: DIAGNOSTIC_NAMESPACE

    })

  })

});

export default CONFIG;
