
/* ==================================================
   DUAL.
   Hosting Engine — Image Processing
   Version 1.4.0
================================================== */

import {
  optimizePNG,
  isPNGOptimizerAvailable
} from "./png-optimizer.js";

export const PROCESSING_VERSION = "1.4.0";

export const PROCESSING_MODES = Object.freeze({

  SMART: "smart",

  DETAIL: "detail",

  COMPACT: "compact",

  ORIGINAL: "original"

});

export const PROCESSING_POLICIES = Object.freeze({

  smart: Object.freeze({

    quality: 0.92,

    maxSide: 1400,

    minSaving: 0.10

  }),

  detail: Object.freeze({

    quality: 0.96,

    maxSide: 1600,

    minSaving: 0.10

  }),

  compact: Object.freeze({

    quality: 0.88,

    maxSide: 1200,

    minSaving: 0.10

  }),

  original: Object.freeze({

    quality: null,

    maxSide: null,

    minSaving: null

  })

});

export const PROCESSING_LIMITS = Object.freeze({

  inputBytes: 30 * 1024 * 1024,

  uploadBytes: 10 * 1024 * 1024,

  pixels: 25000000

});

export class ProcessingError extends Error {

  constructor(message, code) {

    super(message);

    this.name = "ProcessingError";

    this.code = code;

  }

}

function fail(message, code) {

  throw new ProcessingError(message, code);

}

function checkAbort(signal) {

  if (signal?.aborted) {

    fail("Обработка отменена.", "PROCESSING_ABORTED");

  }

}

/* ==================================================
   File signatures
================================================== */

export async function detectImageFormat(blob) {

  if (!(blob instanceof Blob) || blob.size === 0) {

    fail("Файл отсутствует.", "INVALID_IMAGE");

  }

  const bytes = new Uint8Array(

    await blob.slice(0, 64).arrayBuffer()

  );

  const ascii = (start, end) =>

    String.fromCharCode(...bytes.slice(start, end));

  if (

    bytes.length >= 8 &&

    bytes[0] === 137 &&

    ascii(1, 4) === "PNG" &&

    bytes[4] === 13 &&

    bytes[5] === 10 &&

    bytes[6] === 26 &&

    bytes[7] === 10

  ) return "image/png";

  if (

    bytes[0] === 255 &&

    bytes[1] === 216 &&

    bytes[2] === 255

  ) return "image/jpeg";

  if (

    ascii(0, 4) === "RIFF" &&

    ascii(8, 12) === "WEBP"

  ) return "image/webp";

  if (

    ascii(0, 6) === "GIF87a" ||

    ascii(0, 6) === "GIF89a"

  ) return "image/gif";

  if (ascii(4, 8) === "ftyp") {

    const brands = [ascii(8, 12)];

    for (let i = 16; i + 4 <= bytes.length; i += 4) {

      brands.push(ascii(i, i + 4));

    }

    if (

      brands.includes("avif") ||

      brands.includes("avis")

    ) return "image/avif";

  }

  fail(

    "Формат изображения не поддерживается.",

    "UNSUPPORTED_IMAGE_FORMAT"

  );

}

/* ==================================================
   Animation protection
================================================== */

async function requiresOriginal(blob, mimeType) {

  // Preserve GIF and AVIF without flattening
  // potentially animated images.

  if (

    mimeType === "image/gif" ||

    mimeType === "image/avif"

  ) return true;

  if (

    mimeType !== "image/png" &&

    mimeType !== "image/webp"

  ) return false;

  const buffer = await blob.arrayBuffer();

  const view = new DataView(buffer);

  const bytes = new Uint8Array(buffer);

  const ascii = (offset, length) =>

    String.fromCharCode(

      ...bytes.subarray(offset, offset + length)

    );

  if (mimeType === "image/png") {

    let offset = 8;

    while (offset + 12 <= bytes.length) {

      const length = view.getUint32(offset);

      const type = ascii(offset + 4, 4);

      if (offset + length + 12 > bytes.length) {

        fail("Повреждённый PNG.", "INVALID_IMAGE");

      }

      if (type === "acTL") return true;

      if (type === "IEND") break;

      offset += length + 12;

    }

  }

  if (mimeType === "image/webp") {

    let offset = 12;

    while (offset + 8 <= bytes.length) {

      const type = ascii(offset, 4);

      const length = view.getUint32(

        offset + 4,

        true

      );

      if (offset + length + 8 > bytes.length) {

        fail("Повреждённый WebP.", "INVALID_IMAGE");

      }

      if (

        type === "ANIM" ||

        type === "ANMF"

      ) return true;

      offset += 8 + length + (length % 2);

    }

  }

  return false;

}

/* ==================================================
   Integrity
================================================== */

// Blob contents are immutable.
// Cache only by object identity. New Blob objects
// are hashed independently.

const imageHashCache = new WeakMap();

export async function calculateImageHash(blob) {

  if (!(blob instanceof Blob)) {

    fail(

      "Некорректный файл.",

      "INVALID_IMAGE"

    );

  }

  let pending = imageHashCache.get(blob);

  if (!pending) {

    pending = (async () => {

      const digest = await crypto.subtle.digest(

        "SHA-256",

        await blob.arrayBuffer()

      );

      return Array.from(

        new Uint8Array(digest),

        byte => byte.toString(16).padStart(2, "0")

      ).join("");

    })();

    imageHashCache.set(blob, pending);

  }

  try {

    return await pending;

  } catch (error) {

    // Failed calculations must not remain cached.

    if (imageHashCache.get(blob) === pending) {

      imageHashCache.delete(blob);

    }

    throw error;

  }

}

export function calculateImageDimensions(

  width,

  height,

  maxSide = null

) {

  if (

    !Number.isSafeInteger(width) ||

    !Number.isSafeInteger(height) ||

    width < 1 ||

    height < 1 ||

    (

      maxSide !== null &&

      (

        !Number.isSafeInteger(maxSide) ||

        maxSide < 1

      )

    )

  ) {

    fail(

      "Некорректное разрешение.",

      "INVALID_DIMENSIONS"

    );

  }

  const scale = maxSide === null

    ? 1

    : Math.min(

        1,

        maxSide / Math.max(width, height)

      );

  return {

    width: Math.max(1, Math.round(width * scale)),

    height: Math.max(1, Math.round(height * scale))

  };

}

/* ==================================================
   Browser decoding
================================================== */

async function decodeImage(blob, signal) {

  checkAbort(signal);

  const url = URL.createObjectURL(blob);

  const image = new Image();

  try {

    await new Promise((resolve, reject) => {

      function finish(error) {

        image.onload = null;

        image.onerror = null;

        signal?.removeEventListener("abort", abort);

        if (error) reject(error);

        else resolve();

      }

      function abort() {

        finish(new ProcessingError(

          "Обработка отменена.",

          "PROCESSING_ABORTED"

        ));

      }

      image.onload = () => finish();

      image.onerror = () => finish(

        new ProcessingError(

          "Изображение не декодируется.",

          "IMAGE_DECODE_FAILED"

        )

      );

      signal?.addEventListener(

        "abort",

        abort,

        { once: true }

      );

      if (signal?.aborted) {

        abort();

        return;

      }

      image.src = url;

    });

    const width = image.naturalWidth;

    const height = image.naturalHeight;

    if (

      !width ||

      !height ||

      width * height > PROCESSING_LIMITS.pixels

    ) {

      fail(

        "Изображение превышает допустимое разрешение.",

        "IMAGE_DIMENSIONS_LIMIT"

      );

    }

    checkAbort(signal);

    return image;

  } finally {

    URL.revokeObjectURL(url);

  }

}

/* ==================================================
   Canvas
================================================== */

function createCanvas(image, width, height) {

  const canvas = document.createElement("canvas");

  canvas.width = width;

  canvas.height = height;

  const context = canvas.getContext(

    "2d",

    {

      alpha: true,

      willReadFrequently: true

    }

  );

  if (!context) {

    canvas.width = 0;

    canvas.height = 0;

    fail("Canvas недоступен.", "CANVAS_UNAVAILABLE");

  }

  try {

    context.clearRect(0, 0, width, height);

    context.imageSmoothingEnabled = true;

    context.imageSmoothingQuality = "high";

    context.drawImage(image, 0, 0, width, height);

    return { canvas, context };

  } catch (error) {

    canvas.width = 0;

    canvas.height = 0;

    throw error;

  }

}

function releaseCanvas(surface) {

  if (!surface) return;

  surface.canvas.width = 0;

  surface.canvas.height = 0;

}

function inspectAlpha(surface, signal) {

  const { canvas, context } = surface;

  let transparent = 0;

  let partial = 0;

  let opaque = 0;

  for (let y = 0; y < canvas.height; y += 128) {

    checkAbort(signal);

    const pixels = context.getImageData(

      0,

      y,

      canvas.width,

      Math.min(128, canvas.height - y)

    ).data;

    for (let i = 3; i < pixels.length; i += 4) {

      const alpha = pixels[i];

      if (alpha === 0) transparent++;

      else if (alpha < 255) partial++;

      else opaque++;

    }

  }

  return {

    hasAlpha: transparent > 0 || partial > 0,

    transparent,

    partial,

    opaque

  };

}

async function encodeCanvas(surface, mimeType, quality) {

  return new Promise((resolve, reject) => {

    surface.canvas.toBlob(

      blob => {

        if (!blob) {

          reject(new ProcessingError(

            "Не удалось закодировать изображение.",

            "IMAGE_ENCODE_FAILED"

          ));

          return;

        }

        resolve(blob);

      },

      mimeType,

      quality

    );

  });

}

/* ==================================================
   Pixel integrity comparison
================================================== */

function compareSurfaces(reference, candidate, signal) {

  const width = reference.canvas.width;

  const height = reference.canvas.height;

  if (

    candidate.canvas.width !== width ||

    candidate.canvas.height !== height

  ) {

    fail(

      "Разрешение результата изменилось.",

      "OUTPUT_DIMENSIONS_MISMATCH"

    );

  }

  let alphaMismatch = 0;

  let weightedError = 0;

  let weight = 0;

  for (let y = 0; y < height; y += 128) {

    checkAbort(signal);

    const rows = Math.min(128, height - y);

    const a = reference.context.getImageData(

      0, y, width, rows

    ).data;

    const b = candidate.context.getImageData(

      0, y, width, rows

    ).data;

    for (let i = 0; i < a.length; i += 4) {

      if (a[i + 3] !== b[i + 3]) {

        alphaMismatch++;

      }

      const opacity = a[i + 3] / 255;

      if (opacity === 0) continue;

      weightedError += opacity * (

        Math.abs(a[i] - b[i]) +

        Math.abs(a[i + 1] - b[i + 1]) +

        Math.abs(a[i + 2] - b[i + 2])

      );

      weight += 3 * opacity;

    }

  }

  return {

    alphaMismatch,

    alphaPreserved: alphaMismatch === 0,

    meanColorError:

      weight === 0

        ? 0

        : weightedError / weight

  };

}

/* ==================================================
   Metadata
================================================== */

async function metadata(blob, mimeType, image, alpha) {

  return {

    mimeType,

    width: image.naturalWidth,

    height: image.naturalHeight,

    size: blob.size,

    hasAlpha: alpha,

    sha256: await calculateImageHash(blob)

  };

}

function createResult({

  original,

  processed,

  blob,

  mode,

  reason,

  comparison = null,

  warnings = []

}) {

  const savedBytes = original.size - processed.size;

  return {

    version: PROCESSING_VERSION,

    mode,

    original,

    processed,

    blob,

    optimized: reason === "OPTIMIZED",

    reason,

    comparison,

    warnings,

    savedBytes,

    savedPercent: Number(

      (savedBytes / original.size * 100).toFixed(2)

    ),

    uploadable:

      blob.size <= PROCESSING_LIMITS.uploadBytes

  };

}

/* ==================================================
   Main image processing
================================================== */

export async function processImage(

  input,

  {

    mode = PROCESSING_MODES.SMART,

    requireTransparency = true,

    signal

  } = {}

) {

  checkAbort(signal);

  if (!Object.hasOwn(PROCESSING_POLICIES, mode)) {

    fail("Неизвестный режим.", "INVALID_MODE");

  }

  if (

    !(input instanceof Blob) ||

    input.size === 0 ||

    input.size > PROCESSING_LIMITS.inputBytes

  ) {

    fail(

      "Недопустимый размер файла.",

      "INVALID_IMAGE_SIZE"

    );

  }

  const policy = PROCESSING_POLICIES[mode];

  const mimeType = await detectImageFormat(input);

  const originalBlob = input.type === mimeType

    ? input

    : new Blob([input], { type: mimeType });

  const image = await decodeImage(originalBlob, signal);

  const preserveFormat = await requiresOriginal(

    originalBlob,

    mimeType

  );

  let source = null;

  let reference = null;

  let candidate = null;

  try {

    source = createCanvas(

      image,

      image.naturalWidth,

      image.naturalHeight

    );

    const originalAlpha = inspectAlpha(source, signal);

    const original = await metadata(

      originalBlob,

      mimeType,

      image,

      preserveFormat ? null : originalAlpha.hasAlpha

    );

    const warnings = [];

    if (requireTransparency && !originalAlpha.hasAlpha) {

      warnings.push("TRANSPARENCY_NOT_DETECTED");

    }

    if (preserveFormat) {

      warnings.push("ORIGINAL_FORMAT_PROTECTED");

    }

    function keepOriginal(reason) {

      return createResult({

        original,

        processed: { ...original },

        blob: originalBlob,

        mode,

        reason,

        warnings

      });

    }

    checkAbort(signal);

    if (mode === PROCESSING_MODES.ORIGINAL) {

      return keepOriginal("ORIGINAL_REQUESTED");

    }

    if (preserveFormat) {

      return keepOriginal("FORMAT_PROTECTED");

    }

    const target = calculateImageDimensions(

      original.width,

      original.height,

      policy.maxSide

    );

    const resized =

      target.width !== original.width ||

      target.height !== original.height;

    reference = resized

      ? createCanvas(image, target.width, target.height)

      : source;

    // The original alpha statistics and metadata
    // have already been recorded.
    //
    // Once the resized reference exists, the full-size
    // source canvas is no longer needed.

    if (resized) {

      releaseCanvas(source);

      source = null;

    }

    const referenceAlpha = inspectAlpha(reference, signal);

    if (

      originalAlpha.hasAlpha &&

      !referenceAlpha.hasAlpha

    ) {

      warnings.push("TRANSPARENCY_PROTECTED");

      return keepOriginal("ALPHA_PROTECTED");

    }

    if (

      originalAlpha.partial > 0 &&

      referenceAlpha.partial === 0

    ) {

      warnings.push("PARTIAL_ALPHA_PROTECTED");

      return keepOriginal("ALPHA_PROTECTED");

    }

    // Keep small, previously optimized WebP files
    // when further processing is unnecessary.

    if (

      !resized &&

      mode !== PROCESSING_MODES.COMPACT &&

      mimeType === "image/webp" &&

      originalBlob.size <= 150000

    ) {

      return keepOriginal("ALREADY_OPTIMIZED");

    }

    if (

      originalAlpha.transparent > 0 &&

      referenceAlpha.transparent === 0

    ) {

      warnings.push("TRANSPARENCY_PROTECTED");

      return keepOriginal("ALPHA_PROTECTED");

    }

    const maxColorError = {

      smart: 4,

      detail: 2.5,

      compact: 7

    }[mode];

    let output = null;

    let decoded = null;

    let comparison = null;

    let selectedMethod = null;

    let nativePNG = null;

    /* ==========================================
       Candidate validation
    ========================================== */

    async function consider(

      blob,

      method,

      exact = false

    ) {

      if (!blob) return false;

      checkAbort(signal);

      let surface = null;

      try {

        const candidateImage = await decodeImage(

          blob,

          signal

        );

        surface = createCanvas(

          candidateImage,

          candidateImage.naturalWidth,

          candidateImage.naturalHeight

        );

        const verification = compareSurfaces(

          reference,

          surface,

          signal

        );

        if (!verification.alphaPreserved) {

          return false;

        }

        const colorLimit = exact

          ? 0

          : method === "native-jpeg"

            ? Math.min(maxColorError, 2.5)

            : maxColorError;

        if (

          verification.meanColorError > colorLimit

        ) {

          return false;

        }

        if (!output || blob.size < output.size) {

          if (candidate) releaseCanvas(candidate);

          candidate = surface;

          surface = null;

          output = blob;

          decoded = candidateImage;

          comparison = verification;

          selectedMethod = method;

        }

        return true;

      } catch (error) {

        checkAbort(signal);

        return false;

      } finally {

        releaseCanvas(surface);

      }

    }

    /* ==========================================
       Native WebP
    ========================================== */

    try {

      const webp = await encodeCanvas(

        reference,

        "image/webp",

        policy.quality

      );

      checkAbort(signal);

      const actualType = await detectImageFormat(

        webp

      );

      if (actualType === "image/webp") {

        const accepted = await consider(

          webp,

          "native-webp"

        );

        if (!accepted) {

          warnings.push("PNG_ALPHA_FALLBACK");

        }

      } else {

        warnings.push("WEBP_ENCODER_UNAVAILABLE");

        if (actualType === "image/png") {

          nativePNG = webp;

        }

      }

    } catch (error) {

      checkAbort(signal);

      warnings.push("WEBP_ENCODER_UNAVAILABLE");

    }

    /* ==========================================
       Native fallback
    ========================================== */

    const webpAccepted =

      selectedMethod === "native-webp" &&

      output.size <=

        originalBlob.size * (1 - policy.minSaving);

    if (!webpAccepted) {

      // JPEG is allowed only when the original
      // and reference are fully opaque.

      if (

        !originalAlpha.hasAlpha &&

        !referenceAlpha.hasAlpha

      ) {

        try {

          const jpeg = await encodeCanvas(

            reference,

            "image/jpeg",

            policy.quality

          );

          checkAbort(signal);

          if (

            await detectImageFormat(jpeg) ===

            "image/jpeg"

          ) {

            await consider(

              jpeg,

              "native-jpeg"

            );

          }

        } catch (error) {

          checkAbort(signal);

        }

      }

      /* ========================================
         Native PNG
      ======================================== */

      try {

        if (!nativePNG) {

          nativePNG = await encodeCanvas(

            reference,

            "image/png"

          );

        }

        checkAbort(signal);

        if (

          await detectImageFormat(nativePNG) ===

          "image/png"

        ) {

          await consider(

            nativePNG,

            "native-png",

            true

          );

        }

      } catch (error) {

        checkAbort(signal);

      }

      /* ========================================
         DUAL lossless PNG optimizer
      ======================================== */

      if (isPNGOptimizerAvailable()) {

        try {

          const optimizedPNG = await optimizePNG(

            reference,

            { signal }

          );

          checkAbort(signal);

          if (optimizedPNG) {

            const accepted = await consider(

              optimizedPNG,

              "optimized-png",

              true

            );

            if (!accepted) {

              warnings.push(

                "PNG_OPTIMIZER_REJECTED"

              );

            }

          }

        } catch (error) {

          checkAbort(signal);

          warnings.push("PNG_OPTIMIZER_FAILED");

        }

      } else {

        warnings.push(

          "PNG_OPTIMIZER_UNAVAILABLE"

        );

      }

    }

    /* ==========================================
       Final selection
    ========================================== */

    checkAbort(signal);

    if (!output || !candidate || !comparison) {

      warnings.push("DETAIL_QUALITY_PROTECTED");

      return keepOriginal("QUALITY_PROTECTED");

    }

    if (selectedMethod === "optimized-png") {

      warnings.push("PNG_NATIVE_OPTIMIZED");

    }

    if (selectedMethod === "native-jpeg") {

      warnings.push("JPEG_FALLBACK");

    }

    const saving = 1 - output.size / originalBlob.size;

    if (saving < policy.minSaving) {

      return keepOriginal("INSUFFICIENT_SAVING");

    }

    const processedType = await detectImageFormat(output);

    const processedAlpha = inspectAlpha(candidate, signal);

    const processed = await metadata(

      output,

      processedType,

      decoded,

      processedAlpha.hasAlpha

    );

    checkAbort(signal);

    return createResult({

      original,

      processed,

      blob: output,

      mode,

      reason: "OPTIMIZED",

      comparison,

      warnings

    });

  } finally {

    if (candidate) releaseCanvas(candidate);

    if (reference && reference !== source) {

      releaseCanvas(reference);

    }

    releaseCanvas(source);

  }

}

/* ==================================================
   Sequential batch processing
================================================== */

export async function processImageBatch(

  files,

  {

    mode = PROCESSING_MODES.SMART,

    requireTransparency = true,

    signal,

    onProgress = () => {},

    onResult = () => {},

    collectResults = true

  } = {}

) {

  const items = Array.from(files || []);

  const results = [];

  let completed = 0;

  let failed = 0;

  let originalBytes = 0;

  let processedBytes = 0;

  for (let index = 0; index < items.length; index++) {

    checkAbort(signal);

    const file = items[index];

    let item;

    try {

      const result = await processImage(file, {

        mode,

        requireTransparency,

        signal

      });

      item = {

        index,

        name: file.name || `Image ${index + 1}`,

        status: "PASS",

        result

      };

      originalBytes += result.original.size;

      processedBytes += result.processed.size;

      completed++;

    } catch (error) {

      if (signal?.aborted) throw error;

      item = {

        index,

        name: file.name || `Image ${index + 1}`,

        status: "FAIL",

        code: error?.code || "PROCESSING_FAILED"

      };

      failed++;

    }

    await onResult(item);

    if (collectResults) results.push(item);

    onProgress({

      total: items.length,

      completed,

      failed,

      remaining: items.length - completed - failed

    });

  }

  return {

    total: items.length,

    completed,

    failed,

    originalBytes,

    processedBytes,

    savedBytes: originalBytes - processedBytes,

    results

  };

}
