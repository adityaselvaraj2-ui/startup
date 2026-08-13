// Generates app icons (favicon.ico, 192, 512, maskable 512) with ZERO
// dependencies — pure Node (zlib + manual PNG chunks).
// Theme: near-black navy backdrop with a golden lightning bolt + soft glow,
// matching the app's dark aurora palette.
//
// Usage: node scripts/generate-icons.mjs

import { deflateSync } from "node:zlib";
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = join(__dirname, "..");
const outDir = join(rootDir, "public", "icons");
mkdirSync(outDir, { recursive: true });

// --- Minimal PNG encoder -------------------------------------------------
const crcTable = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c;
  }
  return t;
})();

function crc32(buf) {
  let c = ~0;
  for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return ~c >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const typeBuf = Buffer.from(type, "ascii");
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])));
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePng(size, pixelFn) {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type: RGBA
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) {
    const rowStart = y * (size * 4 + 1);
    raw[rowStart] = 0; // filter: none
    for (let x = 0; x < size; x++) {
      const [r, g, b, a] = pixelFn(x, y, size);
      const o = rowStart + 1 + x * 4;
      raw[o] = r;
      raw[o + 1] = g;
      raw[o + 2] = b;
      raw[o + 3] = a;
    }
  }
  const idat = deflateSync(raw, { level: 9 });
  return Buffer.concat([sig, chunk("IHDR", ihdr), chunk("IDAT", idat), chunk("IEND", Buffer.alloc(0))]);
}

// --- Lightning bolt geometry ----------------------------------------------
// Lucide "zap" bolt polygon in a 24x24 viewBox, normalized to [0,1].
const BOLT_RAW = [
  [13, 2],
  [3, 14],
  [12, 14],
  [11, 22],
  [21, 10],
  [12, 10],
];
const BOLT_MIN = [3, 2];
const BOLT_SPAN = [18, 20];
const BOLT = BOLT_RAW.map(([x, y]) => [(x - BOLT_MIN[0]) / BOLT_SPAN[0], (y - BOLT_MIN[1]) / BOLT_SPAN[1]]);

function boltPoint(nx, ny, size, fit) {
  // Center the normalized bolt and scale the max dimension (1.0) to fit*size.
  return [
    size / 2 + (nx - 0.5) * fit * size,
    size / 2 + (ny - 0.5) * fit * size,
  ];
}

// Signed distance from point p to polygon edge segments (negative = inside).
function polySignedDist(px, py, poly) {
  let inside = false;
  let minDist = Infinity;
  const n = poly.length;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const [x1, y1] = poly[j];
    const [x2, y2] = poly[i];
    // inside test (ray casting)
    if (y1 > py !== y2 > py && px < ((x2 - x1) * (py - y1)) / (y2 - y1) + x1) inside = !inside;
    // point-to-segment distance
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len2 = dx * dx + dy * dy;
    let t = len2 === 0 ? 0 : ((px - x1) * dx + (py - y1) * dy) / len2;
    t = Math.max(0, Math.min(1, t));
    const cx = x1 + t * dx - px;
    const cy = y1 + t * dy - py;
    minDist = Math.min(minDist, Math.hypot(cx, cy));
  }
  return inside ? -minDist : minDist;
}

// --- Icon pixel function --------------------------------------------------
// fit: 0.66 for regular icons, 0.52 for maskable (PWA safe zone).
// rounded: round the canvas corners (false for maskable, which must fill).
function boltPixel(x, y, size, fit, rounded) {
  const SS = 4; // supersampling factor for antialiasing
  const backdrop = [7, 10, 18]; // near-black navy (matches --background)
  const glowColor = [250, 204, 21]; // soft amber glow
  const glowMax = 0.9;
  const glowR = size * 0.05;
  const cornerR = size * 0.2;

  // Polygon in pixel space
  const poly = BOLT.map(([nx, ny]) => boltPoint(nx, ny, size, fit));
  let yMin = Infinity;
  let yMax = -Infinity;
  for (const [, ny] of poly) {
    yMin = Math.min(yMin, ny);
    yMax = Math.max(yMax, ny);
  }

  let r = 0;
  let g = 0;
  let b = 0;
  let a = 0;

  for (let sy = 0; sy < SS; sy++) {
    for (let sx = 0; sx < SS; sx++) {
      const px = x + (sx + 0.5) / SS;
      const py = y + (sy + 0.5) / SS;

      // Rounded corners (skip samples outside the rounded rect)
      if (rounded) {
        const rx = Math.max(cornerR - px, px - (size - cornerR), 0);
        const ry = Math.max(cornerR - py, py - (size - cornerR), 0);
        if (rx * rx + ry * ry > cornerR * cornerR) continue;
      }

      const d = polySignedDist(px, py, poly);
      if (d <= 0) {
        // Solid bolt with a vertical golden gradient
        const t = Math.max(0, Math.min(1, (py - yMin) / (yMax - yMin)));
        const cr = Math.round(253 + (245 - 253) * t);
        const cg = Math.round(230 + (158 - 230) * t);
        const cb = Math.round(138 + (11 - 138) * t);
        r += cr;
        g += cg;
        b += cb;
        a += 1;
      } else if (d < glowR) {
        // Soft glow falloff around the bolt
        const k = Math.pow(1 - d / glowR, 2) * glowMax;
        r += backdrop[0] + (glowColor[0] - backdrop[0]) * k;
        g += backdrop[1] + (glowColor[1] - backdrop[1]) * k;
        b += backdrop[2] + (glowColor[2] - backdrop[2]) * k;
        a += 1;
      } else {
        r += backdrop[0];
        g += backdrop[1];
        b += backdrop[2];
        a += 1;
      }
    }
  }

  const samples = SS * SS;
  if (a === 0) return [0, 0, 0, 0];
  const scale = samples / a;
  return [Math.round(r * scale), Math.round(g * scale), Math.round(b * scale), Math.round((a / samples) * 255)];
}

// --- ICO writer (PNG-compressed entry, supported by all modern browsers) --
function encodeIco(png, size) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type: icon
  header.writeUInt16LE(1, 4); // count
  const entry = Buffer.alloc(16);
  entry[0] = size >= 256 ? 0 : size; // width
  entry[1] = size >= 256 ? 0 : size; // height
  entry[2] = 0; // palette
  entry[3] = 0; // reserved
  entry.writeUInt16LE(1, 4); // planes
  entry.writeUInt16LE(32, 6); // bit count
  entry.writeUInt32LE(png.length, 8);
  entry.writeUInt32LE(22, 12); // image offset
  return Buffer.concat([header, entry, png]);
}

const icons = [
  { name: "icon-192.png", size: 192, fit: 0.66, rounded: true },
  { name: "icon-512.png", size: 512, fit: 0.66, rounded: true },
  { name: "maskable-512.png", size: 512, fit: 0.52, rounded: false },
];

for (const ic of icons) {
  const png = encodePng(ic.size, (x, y, s) => boltPixel(x, y, s, ic.fit, ic.rounded));
  writeFileSync(join(outDir, ic.name), png);
  console.log(`✓ public/icons/${ic.name} (${ic.size}x${ic.size}, ${png.length} bytes)`);
}

// favicon.ico — 192px PNG-compressed ICO
const icoPng = encodePng(192, (x, y, s) => boltPixel(x, y, s, 0.66, true));
writeFileSync(join(rootDir, "public", "favicon.ico"), encodeIco(icoPng, 192));
console.log(`✓ public/favicon.ico (${icoPng.length + 22} bytes)`);
