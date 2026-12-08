
/* ==================================================
   DUAL.
   Hosting Engine — Native PNG Optimizer
   Version 1.0.0
================================================== */

export const PNG_OPTIMIZER_VERSION = "1.0.0";

const SIGNATURE = new Uint8Array([
  137, 80, 78, 71, 13, 10, 26, 10
]);

const MAX_PIXELS = 25000000;

const CRC_TABLE = new Uint32Array(256);

/* ==================================================
   Availability
================================================== */

export function isPNGOptimizerAvailable() {

  return typeof CompressionStream !== "undefined";

}

function checkAbort(signal) {

  if (signal?.aborted) {

    const error = new Error("Обработка отменена.");

    error.code = "PROCESSING_ABORTED";

    throw error;

  }

}

function yieldControl() {

  return new Promise(resolve => setTimeout(resolve, 0));

}

/* ==================================================
   CRC-32
================================================== */

for (let n = 0; n < 256; n++) {

  let c = n;

  for (let k = 0; k < 8; k++) {

    c = c & 1
      ? 0xedb88320 ^ (c >>> 1)
      : c >>> 1;

  }

  CRC_TABLE[n] = c >>> 0;

}

function crc32(bytes) {

  let crc = 0xffffffff;

  for (let i = 0; i < bytes.length; i++) {

    crc =
      CRC_TABLE[(crc ^ bytes[i]) & 255] ^
      (crc >>> 8);

  }

  return (crc ^ 0xffffffff) >>> 0;

}

/* ==================================================
   PNG chunks
================================================== */

function createChunk(type, data) {

  const result = new Uint8Array(data.length + 12);

  const view = new DataView(result.buffer);

  view.setUint32(0, data.length);

  for (let i = 0; i < 4; i++) {

    result[4 + i] = type.charCodeAt(i);

  }

  result.set(data, 8);

  view.setUint32(
    data.length + 8,
    crc32(result.subarray(4, data.length + 8))
  );

  return result;

}

/* ==================================================
   Adaptive PNG filtering
================================================== */

function paeth(a, b, c) {

  const p = a + b - c;

  const pa = Math.abs(p - a);

  const pb = Math.abs(p - b);

  const pc = Math.abs(p - c);

  if (pa <= pb && pa <= pc) return a;

  if (pb <= pc) return b;

  return c;

}

async function filterPixels(surface, signal) {

  const { canvas, context } = surface;

  const width = canvas.width;

  const height = canvas.height;

  const stride = width * 4;

  const output = new Uint8Array(
    (stride + 1) * height
  );

  let previous = new Uint8Array(stride);

  const candidate = new Uint8Array(stride);

  const best = new Uint8Array(stride);

  for (let y = 0; y < height; y++) {

    if (y % 128 === 0) {

      checkAbort(signal);

      await yieldControl();

    }

    checkAbort(signal);

    const row = new Uint8Array(

      context.getImageData(
        0, y, width, 1
      ).data

    );

    // Normalize invisible RGB values only.

    for (let x = 0; x < stride; x += 4) {

      if (row[x + 3] === 0) {

        row[x] = 0;

        row[x + 1] = 0;

        row[x + 2] = 0;

      }

    }

    let bestScore = Infinity;

    let bestFilter = 0;

    for (let filter = 0; filter <= 4; filter++) {

      let score = 0;

      for (let i = 0; i < stride; i++) {

        const left = i >= 4
          ? row[i - 4]
          : 0;

        const above = previous[i];

        const corner = i >= 4
          ? previous[i - 4]
          : 0;

        let prediction = 0;

        if (filter === 1) prediction = left;

        if (filter === 2) prediction = above;

        if (filter === 3) {

          prediction = (left + above) >>> 1;

        }

        if (filter === 4) {

          prediction = paeth(left, above, corner);

        }

        const value = (row[i] - prediction) & 255;

        candidate[i] = value;

        score += Math.min(value, 256 - value);

      }

      if (score < bestScore) {

        bestScore = score;

        bestFilter = filter;

        best.set(candidate);

      }

    }

    const offset = y * (stride + 1);

    output[offset] = bestFilter;

    output.set(best, offset + 1);

    previous = row;

  }

  return output;

}

/* ==================================================
   Public optimizer
================================================== */

export async function optimizePNG(
  surface,
  { signal } = {}
) {

  checkAbort(signal);

  if (!isPNGOptimizerAvailable()) {

    return null;

  }

  const canvas = surface?.canvas;

  const context = surface?.context;

  if (
    !canvas ||
    !context ||
    !canvas.width ||
    !canvas.height ||
    canvas.width * canvas.height > MAX_PIXELS
  ) {

    throw new Error("Недопустимая поверхность PNG.");

  }

  const width = canvas.width;

  const height = canvas.height;

  const raw = await filterPixels(surface, signal);

  checkAbort(signal);

  const stream = new Blob([raw])

    .stream()

    .pipeThrough(
      new CompressionStream("deflate")
    );

  const compressed = new Uint8Array(

    await new Response(stream).arrayBuffer()

  );

  checkAbort(signal);

  const header = new Uint8Array(13);

  const view = new DataView(header.buffer);

  view.setUint32(0, width);

  view.setUint32(4, height);

  header[8] = 8;  // Bit depth

  header[9] = 6;  // RGBA

  header[10] = 0; // Compression

  header[11] = 0; // Filter method

  header[12] = 0; // No interlace

  return new Blob([

    SIGNATURE,

    createChunk("IHDR", header),

    createChunk("sRGB", new Uint8Array([0])),

    createChunk("IDAT", compressed),

    createChunk("IEND", new Uint8Array())

  ], {

    type: "image/png"

  });

}
