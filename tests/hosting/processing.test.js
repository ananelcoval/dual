
/* ==================================================
   DUAL.
   Hosting — Image Processing Diagnostics
   Version 1.1.0
================================================== */

import {

  detectImageFormat,

  calculateImageHash,

  calculateImageDimensions,

  processImage,

  processImageBatch,

  PROCESSING_POLICIES

} from "../../engines/hosting/processing.js";

import {
  optimizePNG,
  isPNGOptimizerAvailable
} from "../../engines/hosting/png-optimizer.js";

export async function runProcessingTests() {

  const results = [];

  function assert(condition, message = "Assertion failed") {

    if (!condition) throw new Error(message);

  }

  async function rejects(operation, code) {

    try {

      await operation();

    } catch (error) {

      assert(

        error.code === code,

        `Expected ${code}, received ${error.code}`

      );

      return;

    }

    throw new Error("Expected rejection");

  }

  async function test(name, operation) {

    const started = performance.now();

    try {

      await operation();

      results.push({

        group: "Image Processing",

        name,

        status: "PASS",

        duration: performance.now() - started

      });

    } catch (error) {

      results.push({

        group: "Image Processing",

        name,

        status: "FAIL",

        error: error.message,

        duration: performance.now() - started

      });

    }

  }

  async function image({

    width = 128,

    height = 96,

    alpha = true,

    type = "image/png"

  } = {}) {

    const canvas = document.createElement("canvas");

    canvas.width = width;

    canvas.height = height;

    try {

      const context = canvas.getContext("2d");

      assert(context);

      if (!alpha) {

        context.fillStyle = "#ffffff";

        context.fillRect(0, 0, width, height);

      }

      context.fillStyle = "#102e22";

      context.fillRect(

        width / 4,

        height / 4,

        width / 2,

        height / 2

      );

      if (alpha) {

        context.fillStyle = "rgba(148,19,79,0.5)";

        context.fillRect(

          width / 8,

          height / 8,

          width / 4,

          height / 4

        );

      }

      return await new Promise((resolve, reject) => {

        canvas.toBlob(

          blob => blob

            ? resolve(blob)

            : reject(new Error("Encoding failed")),

          type,

          0.95

        );

      });

    } finally {

      canvas.width = 0;

      canvas.height = 0;

    }

  }

  await test("Configuration / Four processing modes", () => {

    assert(Object.keys(PROCESSING_POLICIES).length === 4);

  });

  await test("Configuration / Detail protects quality", () => {

    assert(

      PROCESSING_POLICIES.detail.quality >

      PROCESSING_POLICIES.smart.quality

    );

  });

  await test("Configuration / Compact reduces dimensions", () => {

    assert(

      PROCESSING_POLICIES.compact.maxSide <

      PROCESSING_POLICIES.smart.maxSide

    );

  });

  await test("Format / PNG signature", async () => {

    assert(

      await detectImageFormat(await image()) ===

      "image/png"

    );

  });

  await test("Format / JPEG signature", async () => {

    const blob = await image({

      type: "image/jpeg",

      alpha: false

    });

    assert(await detectImageFormat(blob) === "image/jpeg");

  });

  await test("Format / Actual signature precedes MIME", async () => {

    const png = await image();

    const incorrect = new Blob(

      [png],

      { type: "image/jpeg" }

    );

    assert(

      await detectImageFormat(incorrect) === "image/png"

    );

  });

  await test("Format / Empty file rejected", async () => {

    await rejects(

      () => detectImageFormat(new Blob()),

      "INVALID_IMAGE"

    );

  });

  await test("Format / Invalid signature rejected", async () => {

    await rejects(

      () => detectImageFormat(new Blob(["invalid"])),

      "UNSUPPORTED_IMAGE_FORMAT"

    );

  });

  await test("Dimensions / Landscape proportions", () => {

    const result = calculateImageDimensions(

      4000, 2000, 2048

    );

    assert(result.width === 2048);

    assert(result.height === 1024);

  });

  await test("Dimensions / Portrait proportions", () => {

    const result = calculateImageDimensions(

      2000, 4000, 2048

    );

    assert(result.width === 1024);

    assert(result.height === 2048);

  });

  await test("Dimensions / No enlargement", () => {

    const result = calculateImageDimensions(

      800, 600, 2048

    );

    assert(result.width === 800);

    assert(result.height === 600);

  });

  await test("Dimensions / Minimum one pixel", () => {

    const result = calculateImageDimensions(

      1, 4000, 1600

    );

    assert(result.width === 1);

    assert(result.height === 1600);

  });

  await test("Dimensions / Invalid value rejected", async () => {

    await rejects(

      () => calculateImageDimensions(0, 100, 2048),

      "INVALID_DIMENSIONS"

    );

  });

  await test("Integrity / SHA-256 known vector", async () => {

    const hash = await calculateImageHash(

      new Blob(["abc"])

    );

    assert(

      hash ===

      "ba7816bf8f01cfea414140de5dae2223" +

      "b00361a396177a9cb410ff61f20015ad"

    );

  });

  await test("Integrity / Original mode preserves bytes", async () => {

    const blob = await image();

    const result = await processImage(blob, {

      mode: "original"

    });

    assert(result.blob === blob);

    assert(result.original.sha256 === result.processed.sha256);

    assert(result.savedBytes === 0);

  });

  await test("Integrity / Input MIME corrected", async () => {

    const blob = new Blob(

      [await image()],

      { type: "image/jpeg" }

    );

    const result = await processImage(blob, {

      mode: "original"

    });

    assert(result.blob.type === "image/png");

    assert(result.original.mimeType === "image/png");

  });

  await test("Transparency / Transparent pixels detected", async () => {

    const result = await processImage(await image(), {

      mode: "original"

    });

    assert(result.original.hasAlpha === true);

    assert(result.processed.hasAlpha === true);

  });

  await test("Transparency / Opaque image warning", async () => {

    const result = await processImage(

      await image({ alpha: false }),

      { mode: "original" }

    );

    assert(result.original.hasAlpha === false);

    assert(

      result.warnings.includes(

        "TRANSPARENCY_NOT_DETECTED"

      )

    );

  });

  await test("Transparency / Background explicitly allowed", async () => {

    const result = await processImage(

      await image({ alpha: false }),

      {

        mode: "original",

        requireTransparency: false

      }

    );

    assert(

      !result.warnings.includes(

        "TRANSPARENCY_NOT_DETECTED"

      )

    );

  });

  await test("Transparency / Smart mode preserves alpha", async () => {

    const result = await processImage(await image());

    assert(result.processed.hasAlpha === true);

    if (result.optimized) {

      assert(result.comparison.alphaPreserved);

      assert(result.comparison.alphaMismatch === 0);

    }

  });

  await test("Transparency / Compact mode preserves alpha", async () => {

    const result = await processImage(await image(), {

      mode: "compact"

    });

    assert(result.processed.hasAlpha === true);

    if (result.optimized) {

      assert(result.comparison.alphaMismatch === 0);

    }

  });

  await test("Processing / Small WebP is protected", async () => {

    const blob = await image({

      type: "image/webp"

    });

    const format = await detectImageFormat(blob);

    const result = await processImage(blob);

    if (format === "image/webp") {

      assert(result.reason === "ALREADY_OPTIMIZED");

      assert(result.original.sha256 === result.processed.sha256);

    } else {

      // Browser may fall back to PNG encoding.

      assert(format === "image/png");

      assert(result.processed.hasAlpha === true);

    }

  });

  await test("Processing / Result never exceeds original size", async () => {

    const result = await processImage(await image());

    assert(result.processed.size <= result.original.size);

  });

  await test(
    "Configuration / Final resolution policy",
    () => {

      assert(
        PROCESSING_POLICIES.smart.maxSide === 1400
      );

      assert(
        PROCESSING_POLICIES.detail.maxSide === 1600
      );

      assert(
        PROCESSING_POLICIES.compact.maxSide === 1200
      );

      assert(
        PROCESSING_POLICIES.original.maxSide === null
      );

    }
  );

  await test(
    "Processing / Actual optimization required",
    async () => {

      const blob = await image({

        width: 2400,

        height: 1200,

        alpha: true

      });

      const result = await processImage(blob, {

        mode: "smart"

      });

      assert(
        result.optimized === true,
        "Image was not optimized"
      );

      assert(
        result.savedPercent >= 10
      );

      assert(
        result.processed.width === 1400
      );

      assert(
        result.processed.height === 700
      );

      assert(
        result.processed.hasAlpha === true
      );

      assert(
        result.comparison.alphaPreserved
      );

      assert(
        result.comparison.alphaMismatch === 0
      );

      assert(
        result.original.sha256 ===
        await calculateImageHash(blob)
      );

      assert(
        result.uploadable === true
      );

    }
  );

  await test(
    "PNG Optimizer / Exact visible pixels",
    async () => {

      const canvas = document.createElement(
        "canvas"
      );

      const decodedCanvas = document.createElement(
        "canvas"
      );

      canvas.width = 128;

      canvas.height = 96;

      decodedCanvas.width = 128;

      decodedCanvas.height = 96;

      let url = null;

      try {

        const context = canvas.getContext(

          "2d",

          { alpha: true }

        );

        assert(context);

        context.fillStyle = "#102e22";

        context.fillRect(20, 20, 60, 40);

        context.fillStyle = "rgba(255,0,0,0.5)";

        context.fillRect(5, 5, 30, 30);

        const original = context.getImageData(

          0, 0, 128, 96

        ).data;

        const blob = await optimizePNG({

          canvas,

          context

        });

        if (!isPNGOptimizerAvailable()) {

          assert(blob === null);

          return;

        }

        assert(blob instanceof Blob);

        assert(blob.type === "image/png");

        assert(

          await detectImageFormat(blob) ===
          "image/png"

        );

        url = URL.createObjectURL(blob);

        const decoded = new Image();

        await new Promise((resolve, reject) => {

          decoded.onload = resolve;

          decoded.onerror = reject;

          decoded.src = url;

        });

        assert(decoded.naturalWidth === 128);

        assert(decoded.naturalHeight === 96);

        const decodedContext =
          decodedCanvas.getContext(

            "2d",

            { alpha: true }

          );

        assert(decodedContext);

        decodedContext.drawImage(decoded, 0, 0);

        const actual = decodedContext.getImageData(

          0, 0, 128, 96

        ).data;

        let transparent = 0;

        let partial = 0;

        let opaque = 0;

        for (let i = 0; i < original.length; i += 4) {

          assert(
            original[i + 3] === actual[i + 3],
            "Alpha mismatch"
          );

          if (original[i + 3] === 0) {

            transparent++;

            continue;

          }

          if (original[i + 3] < 255) {

            partial++;

          } else {

            opaque++;

          }

          for (let c = 0; c < 3; c++) {

            assert(

              original[i + c] === actual[i + c],

              "Visible pixel mismatch"

            );

          }

        }

        assert(transparent > 0);

        assert(partial > 0);

        assert(opaque > 0);

      } finally {

        if (url) URL.revokeObjectURL(url);

        canvas.width = 0;

        canvas.height = 0;

        decodedCanvas.width = 0;

        decodedCanvas.height = 0;

      }

    }
  );

  await test("Processing / Metadata matches output bytes", async () => {

    const result = await processImage(await image());

    assert(result.processed.size === result.blob.size);

    assert(result.processed.mimeType === result.blob.type);

    assert(

      result.processed.sha256 ===

      await calculateImageHash(result.blob)

    );

  });

  await test("Validation / Invalid mode rejected", async () => {

    const blob = await image();

    await rejects(

      () => processImage(blob, { mode: "unknown" }),

      "INVALID_MODE"

    );

  });

  await test("Cancellation / Pre-aborted processing", async () => {

    const controller = new AbortController();

    controller.abort();

    const blob = await image();

    await rejects(

      () => processImage(blob, {

        signal: controller.signal

      }),

      "PROCESSING_ABORTED"

    );

  });

  await test("Batch / Multiple images processed", async () => {

    const files = [

      await image(),

      await image({ alpha: false }),

      await image()

    ];

    const result = await processImageBatch(files, {

      mode: "original"

    });

    assert(result.total === 3);

    assert(result.completed === 3);

    assert(result.failed === 0);

  });

  await test("Batch / Failure does not stop collection", async () => {

    const result = await processImageBatch([

      await image(),

      new Blob(["invalid"]),

      await image()

    ]);

    assert(result.completed === 2);

    assert(result.failed === 1);

  });

  await test("Batch / Processing order preserved", async () => {

    const order = [];

    await processImageBatch([

      await image(),

      await image(),

      await image()

    ], {

      onResult: item => {

        order.push(item.index);

      }

    });

    assert(order.join(",") === "0,1,2");

  });

  await test("Batch / Progress reports completion", async () => {

    let progress = null;

    await processImageBatch([

      await image(),

      await image()

    ], {

      onProgress: value => {

        progress = value;

      }

    });

    assert(progress.completed === 2);

    assert(progress.remaining === 0);

  });

  await test("Batch / Streaming avoids retaining output blobs", async () => {

    let delivered = 0;

    const result = await processImageBatch([

      await image(),

      await image()

    ], {

      collectResults: false,

      onResult: item => {

        if (item.status === "PASS") delivered++;

      }

    });

    assert(delivered === 2);

    assert(result.results.length === 0);

  });

  const passed = results.filter(

    item => item.status === "PASS"

  ).length;

  return {

    suite: "hosting-processing",

    name: "Image Processing Diagnostics",

    version: "1.1.0",

    foundation: "02.04",

    valid: passed === results.length,

    total: results.length,

    passed,

    failed: results.length - passed,

    skipped: 0,

    coverage: {

      formatDetection: true,

      dimensions: true,

      hashing: true,

      transparency: true,

      optimizationPolicy: true,

      batchProcessing: true,

      cancellation: true,

      visualQualityAcceptance: false,

      remoteUpload: false

    },

    results

  };

}
