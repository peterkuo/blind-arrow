// Original Blind Arrow artwork: deep nautical chart slate, brass compass bezel & crisp vector arrow.
import { deflateSync, crc32 } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';

function u32(n) {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(n >>> 0);
  return b;
}

function chunk(type, data) {
  const input = Buffer.concat([Buffer.from(type), data]);
  return Buffer.concat([u32(data.length), input, u32(crc32(input))]);
}

function clamp01(v) { return Math.max(0, Math.min(1, v)); }
function blend(bg, fg, a) {
  const t = clamp01(a);
  return [
    Math.round(bg[0] + (fg[0] - bg[0]) * t),
    Math.round(bg[1] + (fg[1] - bg[1]) * t),
    Math.round(bg[2] + (fg[2] - bg[2]) * t)
  ];
}

function sdSegment(px, py, ax, ay, bx, by) {
  const pax = px - ax, pay = py - ay;
  const bax = bx - ax, bay = by - ay;
  const h = clamp01((pax * bax + pay * bay) / (bax * bax + bay * bay));
  return Math.hypot(pax - bax * h, pay - bay * h);
}

function sdTriangle(px, py, ax, ay, bx, by, cx, cy) {
  const e0x = bx - ax, e0y = by - ay;
  const e1x = cx - bx, e1y = cy - by;
  const e2x = ax - cx, e2y = ay - cy;
  const v0x = px - ax, v0y = py - ay;
  const v1x = px - bx, v1y = py - by;
  const v2x = px - cx, v2y = py - cy;
  const c0 = v0x * e0y - v0y * e0x;
  const c1 = v1x * e1y - v1y * e1x;
  const c2 = v2x * e2y - v2y * e2x;
  const inside = (c0 >= 0 && c1 >= 0 && c2 >= 0) || (c0 <= 0 && c1 <= 0 && c2 <= 0);
  const d = Math.min(
    sdSegment(px, py, ax, ay, bx, by),
    sdSegment(px, py, bx, by, cx, cy),
    sdSegment(px, py, cx, cy, ax, ay)
  );
  return inside ? -d : d;
}

const SLATE_BG = [15, 20, 25];
const SLATE_DIAL = [21, 28, 36];
const IVORY = [244, 241, 234];
const BRASS = [217, 155, 38];
const CRIMSON = [217, 72, 72];
const MUTED = [74, 88, 104];

mkdirSync('icons', { recursive: true });
for (const n of [180, 192, 512]) {
  const aa = 1.6 / n;
  const raw = Buffer.alloc((n * 3 + 1) * n);
  for (let y = 0; y < n; y++) {
    raw[y * (n * 3 + 1)] = 0;
    for (let x = 0; x < n; x++) {
      const u = (x + 0.5) / n - 0.5;
      const v = (y + 0.5) / n - 0.5;
      const r = Math.hypot(u, v);
      const ang = Math.atan2(v, u);

      // Subtle radial instrument surface
      let col = blend(SLATE_DIAL, SLATE_BG, r * 1.45);

      // Outer precision compass bezel ring
      const outerRing = Math.abs(r - 0.365) - 0.014;
      col = blend(col, BRASS, 1 - outerRing / aa);

      // Secondary inner hairline ring
      const innerRing = Math.abs(r - 0.312) - 0.005;
      col = blend(col, MUTED, 1 - innerRing / aa);

      // Innermost pivot ring
      const hubRing = Math.abs(r - 0.068) - 0.011;
      col = blend(col, IVORY, 1 - hubRing / aa);

      // 12 precision radial tick marks
      for (let i = 0; i < 12; i++) {
        const a = (i * Math.PI) / 6;
        const isMajor = i % 3 === 0;
        const r0 = isMajor ? 0.252 : 0.285;
        const r1 = 0.338;
        const d = sdSegment(u, v, Math.cos(a) * r0, Math.sin(a) * r0, Math.cos(a) * r1, Math.sin(a) * r1) - (isMajor ? 0.011 : 0.006);
        if (d < aa) col = blend(col, isMajor ? IVORY : MUTED, 1 - d / aa);
      }

      // Mirror shield arc on upper-right quadrant (subtle brass arc)
      const shieldAng = ang + 0.85;
      const wrapped = Math.atan2(Math.sin(shieldAng), Math.cos(shieldAng));
      if (Math.abs(wrapped) < 0.62) {
        const shieldD = Math.abs(r - 0.415) - 0.012;
        if (shieldD < aa) col = blend(col, BRASS, 0.9 * (1 - shieldD / aa));
      }

      // Crisp diagonal compass arrow pointing toward upper-right (target)
      const ax = -0.19, ay = 0.19;
      const bx = 0.20, by = -0.20;
      const shaft = sdSegment(u, v, ax, ay, bx * 0.72, by * 0.72) - 0.018;
      if (shaft < aa) col = blend(col, CRIMSON, 1 - shaft / aa);

      const head = sdTriangle(u, v, 0.245, -0.245, 0.055, -0.165, 0.165, -0.055);
      if (head < aa) col = blend(col, CRIMSON, 1 - head / aa);

      // Center brass pivot pin
      const pin = r - 0.032;
      if (pin < aa) col = blend(col, BRASS, 1 - pin / aa);

      const idx = y * (n * 3 + 1) + 1 + x * 3;
      raw[idx] = col[0];
      raw[idx + 1] = col[1];
      raw[idx + 2] = col[2];
    }
  }
  const png = Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', Buffer.concat([u32(n), u32(n), Buffer.from([8, 2, 0, 0, 0])])),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0))
  ]);
  writeFileSync('icons/app-' + n + '.png', png);
}
console.log('Generated Blind Arrow icons (180, 192, 512)');
