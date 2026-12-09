/**
 * Malý rastr a kodér PNG bez nativních závislostí.
 *
 * Kolik jich je potřebuje obrázek, ze kterého počet nejde vyčíst v kódu
 * stránky (SVG by šlo prostě spočítat). `sharp` by na Vercelu znamenal
 * nativní binárku ve funkci, tohle stačí na pár tvarů s vyhlazenými hranami.
 */

import { deflateSync } from 'node:zlib';

export interface Raster {
  width: number;
  height: number;
  data: Uint8Array;
}

export type Rgb = readonly [number, number, number];

export function createRaster(width: number, height: number, background: Rgb): Raster {
  const data = new Uint8Array(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    data[i * 4] = background[0];
    data[i * 4 + 1] = background[1];
    data[i * 4 + 2] = background[2];
    data[i * 4 + 3] = 255;
  }
  return { width, height, data };
}

function blend(r: Raster, x: number, y: number, color: Rgb, alpha: number): void {
  if (alpha <= 0 || x < 0 || y < 0 || x >= r.width || y >= r.height) return;
  const i = (y * r.width + x) * 4;
  const a = Math.min(1, alpha);
  r.data[i] = Math.round(r.data[i]! * (1 - a) + color[0] * a);
  r.data[i + 1] = Math.round(r.data[i + 1]! * (1 - a) + color[1] * a);
  r.data[i + 2] = Math.round(r.data[i + 2]! * (1 - a) + color[2] * a);
}

/** Kruh s vyhlazeným okrajem. */
export function fillCircle(r: Raster, cx: number, cy: number, radius: number, color: Rgb): void {
  const x0 = Math.floor(cx - radius - 1);
  const x1 = Math.ceil(cx + radius + 1);
  const y0 = Math.floor(cy - radius - 1);
  const y1 = Math.ceil(cy + radius + 1);
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
      blend(r, x, y, color, radius + 0.5 - d);
    }
  }
}

function inside(poly: readonly (readonly [number, number])[], x: number, y: number): boolean {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i]!;
    const [xj, yj] = poly[j]!;
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}

/** Mnohoúhelník, vyhlazený 4×4 vzorky na pixel. */
export function fillPolygon(r: Raster, poly: readonly (readonly [number, number])[], color: Rgb): void {
  const xs = poly.map((p) => p[0]);
  const ys = poly.map((p) => p[1]);
  const x0 = Math.floor(Math.min(...xs));
  const x1 = Math.ceil(Math.max(...xs));
  const y0 = Math.floor(Math.min(...ys));
  const y1 = Math.ceil(Math.max(...ys));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      let covered = 0;
      for (let sy = 0; sy < 4; sy++) {
        for (let sx = 0; sx < 4; sx++) {
          if (inside(poly, x + (sx + 0.5) / 4, y + (sy + 0.5) / 4)) covered++;
        }
      }
      if (covered) blend(r, x, y, color, covered / 16);
    }
  }
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (const b of bytes) c = CRC_TABLE[(c ^ b) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, payload: Uint8Array): Buffer {
  const out = Buffer.alloc(12 + payload.length);
  out.writeUInt32BE(payload.length, 0);
  out.write(type, 4, 'ascii');
  Buffer.from(payload).copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + payload.length)), 8 + payload.length);
  return out;
}

/** RGB PNG (bez průhlednosti, menší soubor). */
export function encodePng(r: Raster): Buffer {
  const stride = r.width * 3 + 1;
  const raw = Buffer.alloc(stride * r.height);
  for (let y = 0; y < r.height; y++) {
    raw[y * stride] = 0;
    for (let x = 0; x < r.width; x++) {
      const i = (y * r.width + x) * 4;
      const o = y * stride + 1 + x * 3;
      raw[o] = r.data[i]!;
      raw[o + 1] = r.data[i + 1]!;
      raw[o + 2] = r.data[i + 2]!;
    }
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(r.width, 0);
  header.writeUInt32BE(r.height, 4);
  header[8] = 8; // bitová hloubka
  header[9] = 2; // RGB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw, { level: 6 })),
    chunk('IEND', new Uint8Array(0)),
  ]);
}
