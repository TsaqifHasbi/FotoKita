// GIF89a LZW encoder with per-frame Median-Cut 256-color Local Color Tables and Floyd-Steinberg dithering.

interface ColorBox {
  bins: number[];
  count: number;
  rMin: number;
  rMax: number;
  gMin: number;
  gMax: number;
  bMin: number;
  bMax: number;
}

function makeBox(bins: number[], counts: Int32Array): ColorBox {
  let count = 0;
  let rMin = 31;
  let rMax = 0;
  let gMin = 31;
  let gMax = 0;
  let bMin = 31;
  let bMax = 0;
  for (let i = 0; i < bins.length; i++) {
    const idx = bins[i];
    count += counts[idx];
    const r = (idx >> 10) & 31;
    const g = (idx >> 5) & 31;
    const b = idx & 31;
    if (r < rMin) rMin = r;
    if (r > rMax) rMax = r;
    if (g < gMin) gMin = g;
    if (g > gMax) gMax = g;
    if (b < bMin) bMin = b;
    if (b > bMax) bMax = b;
  }
  return { bins, count, rMin, rMax, gMin, gMax, bMin, bMax };
}

function buildAdaptivePalette(data: Uint8ClampedArray): Uint8Array {
  const HIST_SIZE = 32768;
  const counts = new Int32Array(HIST_SIZE);
  const sumR = new Int32Array(HIST_SIZE);
  const sumG = new Int32Array(HIST_SIZE);
  const sumB = new Int32Array(HIST_SIZE);

  for (let p = 0; p < data.length; p += 4) {
    const r = data[p];
    const g = data[p + 1];
    const b = data[p + 2];
    const idx15 = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
    counts[idx15] += 1;
    sumR[idx15] += r;
    sumG[idx15] += g;
    sumB[idx15] += b;
  }

  const occupied: number[] = [];
  for (let i = 0; i < HIST_SIZE; i++) {
    if (counts[i] > 0) occupied.push(i);
  }

  const palette = new Uint8Array(256 * 3);
  if (occupied.length <= 256) {
    for (let i = 0; i < occupied.length; i++) {
      const idx = occupied[i];
      const c = counts[idx];
      palette[i * 3] = Math.round(sumR[idx] / c);
      palette[i * 3 + 1] = Math.round(sumG[idx] / c);
      palette[i * 3 + 2] = Math.round(sumB[idx] / c);
    }
    return palette;
  }

  const boxes: ColorBox[] = [makeBox(occupied, counts)];

  while (boxes.length < 256) {
    let bestIdx = -1;
    let bestScore = -1;
    for (let i = 0; i < boxes.length; i++) {
      const bx = boxes[i];
      if (bx.bins.length <= 1) continue;
      const span = Math.max(bx.rMax - bx.rMin, bx.gMax - bx.gMin, bx.bMax - bx.bMin);
      const score = span * Math.sqrt(bx.count);
      if (score > bestScore) {
        bestScore = score;
        bestIdx = i;
      }
    }
    if (bestIdx === -1) break;

    const target = boxes[bestIdx];
    const rSpan = target.rMax - target.rMin;
    const gSpan = target.gMax - target.gMin;
    const bSpan = target.bMax - target.bMin;

    const channelShift = rSpan >= gSpan && rSpan >= bSpan ? 10 : gSpan >= bSpan ? 5 : 0;
    target.bins.sort((a, b) => ((a >> channelShift) & 31) - ((b >> channelShift) & 31));

    const halfCount = target.count / 2;
    let running = 0;
    let split = 1;
    for (let i = 0; i < target.bins.length - 1; i++) {
      running += counts[target.bins[i]];
      split = i + 1;
      if (running >= halfCount) break;
    }

    const leftBins = target.bins.slice(0, split);
    const rightBins = target.bins.slice(split);
    boxes[bestIdx] = makeBox(leftBins, counts);
    boxes.push(makeBox(rightBins, counts));
  }

  for (let i = 0; i < boxes.length; i++) {
    const bx = boxes[i];
    let tr = 0;
    let tg = 0;
    let tb = 0;
    for (let j = 0; j < bx.bins.length; j++) {
      const idx = bx.bins[j];
      tr += sumR[idx];
      tg += sumG[idx];
      tb += sumB[idx];
    }
    const c = Math.max(1, bx.count);
    palette[i * 3] = Math.round(tr / c);
    palette[i * 3 + 1] = Math.round(tg / c);
    palette[i * 3 + 2] = Math.round(tb / c);
  }

  return palette;
}

function quantizeFloydSteinberg(imageData: ImageData, palette: Uint8Array): Uint8Array {
  const { data, width, height } = imageData;
  const pixelCount = width * height;
  const indices = new Uint8Array(pixelCount);

  const buf = new Float32Array(pixelCount * 3);
  for (let i = 0, p = 0, q = 0; i < pixelCount; i++, p += 4, q += 3) {
    buf[q] = data[p];
    buf[q + 1] = data[p + 1];
    buf[q + 2] = data[p + 2];
  }

  // Lazy RGB555 -> palette index cache avoids scanning all 256 entries per pixel.
  const cache = new Int16Array(32768).fill(-1);
  const nearest = (r: number, g: number, b: number): number => {
    const k15 = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
    const cached = cache[k15];
    if (cached !== -1) return cached;

    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < 256; i++) {
      const dr = r - palette[i * 3];
      const dg = g - palette[i * 3 + 1];
      const db = b - palette[i * 3 + 2];
      // Luminance-weighted Euclidean distance preserves skin tones & neutral darks.
      const dist = 2 * dr * dr + 4 * dg * dg + 3 * db * db;
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = i;
        if (dist === 0) break;
      }
    }
    cache[k15] = bestIdx;
    return bestIdx;
  };

  const clampByte = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : Math.round(v));
  const clampErr = (e: number) => (e < -48 ? -48 : e > 48 ? 48 : e);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const q = i * 3;
      const r = clampByte(buf[q]);
      const g = clampByte(buf[q + 1]);
      const b = clampByte(buf[q + 2]);

      const palIdx = nearest(r, g, b);
      indices[i] = palIdx;

      const er = clampErr(r - palette[palIdx * 3]);
      const eg = clampErr(g - palette[palIdx * 3 + 1]);
      const eb = clampErr(b - palette[palIdx * 3 + 2]);

      if (x + 1 < width) {
        const k = q + 3;
        buf[k] += er * (7 / 16);
        buf[k + 1] += eg * (7 / 16);
        buf[k + 2] += eb * (7 / 16);
      }
      if (y + 1 < height) {
        if (x > 0) {
          const k = ((y + 1) * width + (x - 1)) * 3;
          buf[k] += er * (3 / 16);
          buf[k + 1] += eg * (3 / 16);
          buf[k + 2] += eb * (3 / 16);
        }
        const kDown = ((y + 1) * width + x) * 3;
        buf[kDown] += er * (5 / 16);
        buf[kDown + 1] += eg * (5 / 16);
        buf[kDown + 2] += eb * (5 / 16);
        if (x + 1 < width) {
          const k = ((y + 1) * width + (x + 1)) * 3;
          buf[k] += er * (1 / 16);
          buf[k + 1] += eg * (1 / 16);
          buf[k + 2] += eb * (1 / 16);
        }
      }
    }
  }

  return indices;
}

function lzwEncodeMin8(indices: Uint8Array): Uint8Array {
  const minCodeSize = 8;
  const clearCode = 1 << minCodeSize;
  const endCode = clearCode + 1;
  const out: number[] = [];

  let bitBuf = 0;
  let bitCount = 0;
  const subBlock: number[] = [];

  const flushSubBlock = () => {
    if (subBlock.length === 0) return;
    out.push(subBlock.length);
    for (let i = 0; i < subBlock.length; i++) out.push(subBlock[i]);
    subBlock.length = 0;
  };

  const emitCode = (code: number, size: number) => {
    bitBuf |= code << bitCount;
    bitCount += size;
    while (bitCount >= 8) {
      subBlock.push(bitBuf & 0xff);
      if (subBlock.length === 255) flushSubBlock();
      bitBuf >>= 8;
      bitCount -= 8;
    }
  };

  let codeSize = minCodeSize + 1;
  let nextCode = endCode + 1;
  let dict = new Map<number, number>();

  emitCode(clearCode, codeSize);
  if (indices.length === 0) {
    emitCode(endCode, codeSize);
  } else {
    let prefix = indices[0];
    for (let i = 1; i < indices.length; i++) {
      const k = indices[i];
      const key = (prefix << 8) | k;
      const hit = dict.get(key);
      if (hit !== undefined) {
        prefix = hit;
      } else {
        emitCode(prefix, codeSize);
        if (nextCode < 4096) {
          dict.set(key, nextCode++);
          if (nextCode > (1 << codeSize) && codeSize < 12) {
            codeSize += 1;
          }
        } else {
          emitCode(clearCode, codeSize);
          dict = new Map<number, number>();
          codeSize = minCodeSize + 1;
          nextCode = endCode + 1;
        }
        prefix = k;
      }
    }
    emitCode(prefix, codeSize);
    emitCode(endCode, codeSize);
  }

  if (bitCount > 0) {
    subBlock.push(bitBuf & 0xff);
  }
  flushSubBlock();
  out.push(0);
  return new Uint8Array(out);
}

export function encodeAnimatedGif89a(
  frames: ImageData[],
  delayMs: number,
): Blob {
  if (frames.length === 0) {
    throw new Error("Tidak ada frame untuk diekspor ke GIF.");
  }
  const width = frames[0].width;
  const height = frames[0].height;
  const delayCs = Math.max(4, Math.round(delayMs / 10));
  const chunks: Uint8Array[] = [];

  const pushBytes = (...vals: number[]) => chunks.push(new Uint8Array(vals));
  const u16 = (v: number) => [v & 0xff, (v >> 8) & 0xff];

  const firstPalette = buildAdaptivePalette(frames[0].data);

  // Header GIF89a + Logical Screen Descriptor (Global Color Table 256 colors = flag 0xf7)
  pushBytes(0x47, 0x49, 0x46, 0x38, 0x39, 0x61);
  pushBytes(...u16(width), ...u16(height), 0xf7, 0x00, 0x00);
  chunks.push(firstPalette);

  // NETSCAPE2.0 Infinite Loop Application Extension
  pushBytes(
    0x21, 0xff, 0x0b,
    0x4e, 0x45, 0x54, 0x53, 0x43, 0x41, 0x50, 0x45, 0x32, 0x2e, 0x30,
    0x03, 0x01, 0x00, 0x00, 0x00,
  );

  for (let i = 0; i < frames.length; i++) {
    const frame = frames[i];
    const palette = i === 0 ? firstPalette : buildAdaptivePalette(frame.data);

    // Graphic Control Extension
    pushBytes(0x21, 0xf9, 0x04, 0x04, ...u16(delayCs), 0x00, 0x00);
    // Image Descriptor with Local Color Table flag (0x87 = 256 colors)
    pushBytes(0x2c, 0x00, 0x00, 0x00, 0x00, ...u16(width), ...u16(height), 0x87);
    chunks.push(palette);
    // LZW Minimum Code Size + Compressed Data
    pushBytes(0x08);
    chunks.push(lzwEncodeMin8(quantizeFloydSteinberg(frame, palette)));
  }

  // Trailer
  pushBytes(0x3b);
  return new Blob(chunks as BlobPart[], { type: "image/gif" });
}
