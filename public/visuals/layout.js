// The whole descent as one line of stations. World units are metres; the route
// runs toward -Z. `depth` is the story depth shown on the HUD, not world height.
import { lerp, smooth, noise3, clamp } from './noise.js';

// z, x = centre line; y = floor; w = half width; h = headroom; r = roughness of walls; s = silt cover
const N = [
  { z: 60, x: 0, y: 1.5, w: 9, h: 30, r: 1.4, s: 0.6 },
  { z: 22, x: 0, y: 0, w: 15, h: 40, r: 1.6, s: 0.6 },
  { z: 0, x: 0, y: 0, w: 15, h: 40, r: 1.6, s: 0.55 },
  { z: -22, x: 2, y: -3, w: 9, h: 40, r: 1.8, s: 0.45 },
  { z: -48, x: 9, y: -13, w: 7.5, h: 34, r: 2.0, s: 0.5 },
  { z: -72, x: 11, y: -19, w: 14, h: 26, r: 2.2, s: 0.75 },
  { z: -104, x: 6, y: -24, w: 13, h: 26, r: 2.0, s: 0.75 },
  { z: -126, x: 0, y: -30, w: 8, h: 30, r: 2.0, s: 0.6 },
  { z: -150, x: -4, y: -34, w: 22, h: 40, r: 1.6, s: 1.0 },
  { z: -172, x: -6, y: -35, w: 21, h: 40, r: 1.6, s: 1.0 },
  { z: -190, x: -8, y: -37, w: 6, h: 20, r: 1.6, s: 0.6 },
  { z: -200, x: -9, y: -39, w: 1.55, h: 13, r: 0.55, s: 0.35 },
  { z: -216, x: -5, y: -43, w: 1.15, h: 11, r: 0.4, s: 0.3 },
  { z: -230, x: -10, y: -47, w: 1.25, h: 9, r: 0.45, s: 0.3 },
  { z: -243, x: -7, y: -50, w: 1.6, h: 12, r: 0.6, s: 0.4 },
  { z: -258, x: -4, y: -54, w: 12, h: 34, r: 1.8, s: 0.8 },
  { z: -290, x: 0, y: -60, w: 19, h: 42, r: 1.8, s: 0.95 },
  { z: -325, x: 3, y: -66, w: 17, h: 42, r: 1.8, s: 0.95 },
  { z: -345, x: 4, y: -70, w: 8, h: 28, r: 1.8, s: 0.7 },
  { z: -365, x: 2, y: -72, w: 17, h: 34, r: 1.4, s: 1.0 },
  { z: -388, x: 0, y: -72.5, w: 16, h: 34, r: 1.4, s: 1.0 },
  { z: -402, x: 0, y: -72.5, w: 8, h: 34, r: 1.3, s: 0.6 },
  { z: -450, x: 0, y: -52, w: 7, h: 34, r: 1.3, s: 0.2 },
  { z: -458, x: 0, y: -51.5, w: 4, h: 10, r: 0.6, s: 0.5 },
  { z: -464, x: 0, y: -51.5, w: 2, h: 3.4, r: 0.25, s: 0.8 },
  { z: -470, x: 0, y: -51.5, w: 4.4, h: 4.2, r: 0.22, s: 1.0 },
  { z: -478, x: 0, y: -51.5, w: 4.4, h: 4.2, r: 0.22, s: 1.0 },
  { z: -485, x: 0, y: -51.8, w: 1.8, h: 3.2, r: 0.25, s: 1.0 },
  { z: -496, x: 0, y: -52.2, w: 3.5, h: 8, r: 0.6, s: 1.0 },
  { z: -512, x: 0, y: -52.5, w: 30, h: 50, r: 1.5, s: 1.0 },
  { z: -540, x: 0, y: -52.5, w: 90, h: 80, r: 1.5, s: 1.0 },
];
// Walking order. `at` is the beacon or focal point, `look` the first view, `from` the z where the zone begins.
export const ZONES = [
  { id: 'sub', depth: 0, from: 1e9, at: [0, 0, 9], ambient: 62 },
  { id: 'sill', depth: 7900, from: 60, at: [2.2, 0, -9], ambient: 58 },
  { id: 'garden', depth: 8240, from: -56, at: [9, 0, -92], ambient: 44 },
  { id: 'array', depth: 8700, from: -128, at: [-5, 0, -161], ambient: 27 },
  { id: 'narrows', depth: 9100, from: -190, at: [-7.4, 0, -244], ambient: 12 },
  { id: 'fall', depth: 9700, from: -250, at: [2, 0, -312], ambient: 4 },
  { id: 'station', depth: 10300, from: -346, at: [2.6, 0, -380], ambient: 0 },
  { id: 'stair', depth: 10900, from: -400, at: [1.6, 0, -453], ambient: -9 },
  { id: 'room', depth: 11200, from: -461, at: [0, 0, -475.4], ambient: -30 },
  { id: 'floor', depth: 11400, from: -487, at: [0, 0, -575], ambient: null },
];
export const Z_MAX = 48, Z_MIN = -524, PLAIN_Y = -52.5;
export const STAIR = { z0: -404, z1: -449 };

const STEP = 0.25, COUNT = Math.ceil((60 - -700) / STEP) + 2;
const T = { x: new Float32Array(COUNT), y: new Float32Array(COUNT), w: new Float32Array(COUNT), h: new Float32Array(COUNT), r: new Float32Array(COUNT), s: new Float32Array(COUNT), k: new Float32Array(COUNT) };
{
  let j = 0;
  for (let i = 0; i < COUNT; i++) {
    const z = 60 - i * STEP;
    while (j < N.length - 2 && z < N[j + 1].z) j++;
    const a = N[j], b = N[j + 1], u = clamp((a.z - z) / (a.z - b.z)), e = u * u * (3 - 2 * u);
    for (const k of ['x', 'y', 'w', 'h', 'r', 's']) T[k][i] = lerp(a[k], b[k], k === 'y' ? lerp(u, e, 0.55) : e);
  }
  for (let i = 1; i < COUNT - 1; i++) T.k[i] = 1 / Math.hypot(1, (T.x[i + 1] - T.x[i - 1]) / (2 * STEP));
}
export function at(key, z) { const f = clamp((60 - z) / STEP, 0, COUNT - 2), i = f | 0; return lerp(T[key][i], T[key][i + 1], f - i); }

const PADS = ZONES.filter((q) => q.id !== 'sub' && q.id !== 'room' && q.id !== 'floor');
function beaconPad(x, z) { for (const q of PADS) { const dz = z - q.at[2]; if (dz > -4 && dz < 4) return smooth(4, 1.6, Math.hypot(x - q.at[0], dz)) * 0.8; } return 0; }

// The black drop beside the Sill: the floor falls away on the +X side.
export function dropAt(x, z) {
  const band = smooth(30, 14, z) * smooth(-46, -26, z);
  if (band <= 0) return 0;
  const edge = lerp(6.2, 5.2, band) + at('x', z) + noise3(z * 0.11, 3.1, 0) * 3.0 + noise3(z * 0.5, 9.1, 0) * 0.8;
  return smooth(edge, edge + 5, x) * band * 46;
}
/** How far the +X wall is pulled back over the drop. */
export const voidAt = (z) => smooth(34, 12, z) * smooth(-50, -28, z);
/** Hollows in the Whale Fall: metres off the middle, z, radius, depth. The first one holds the pool. */
export const HOLLOWS = [[5.6, -331, 4.4, 1.5], [6.5, -264, 3.4, 1.5], [-7.4, -274, 2.8, 1.2], [-6.6, -325, 3.2, 1.6], [10.5, -300, 4.2, 1.9], [-11.5, -303, 3.6, 1.7]];
const band = (z, a, b, f = 8) => smooth(a + f, a - f, z) * smooth(b - f, b + f, z); // 1 between a (upper) and b (lower)
/** What makes one stretch of sea bed unlike the next: ledges, a dry channel, sand waves, hollows, cracked mud. */
function relief(x, z) {
  const off = Math.abs(x - at('x', z)); let k, y = 0;
  if ((k = band(z, 34, -52)) > 0) { const s = (noise3(x * 0.075 + 3, 1.3, z * 0.075) * 2.6 + z * 0.02) / 0.75, f = Math.floor(s); y += k * 0.75 * (f + smooth(0.36, 0.64, s - f) - s + 0.4 * noise3(x * 0.2, 6, z * 0.2)) * 1.7; } // rock ledges
  if ((k = band(z, -60, -124)) > 0) { const c = x - at('x', z) - 5.5 * Math.sin(z * 0.115 + 0.6), w = 1.7 + 0.6 * Math.sin(z * 0.31); y += k * (noise3(x * 0.17, 2.2, z * 0.17) * 1.5 - 1.45 * Math.exp(-((c / w) ** 4)) + 0.35 * Math.exp(-(((Math.abs(c) - w - 0.9) / 0.7) ** 2))); } // hummocks and a dry channel
  if ((k = band(z, -130, -186)) > 0) { const p = (z + 0.4 * x + noise3(x * 0.06, 4, z * 0.06) * 9) * 0.115, u = p - Math.floor(p); y += k * 1.15 * (u < 0.72 ? smooth(0, 0.72, u) : 1 - smooth(0.72, 1, u)) - k * 0.5; } // sand waves, steep on the side away from the current
  if ((k = band(z, -200, -244, 4)) > 0) y += k * noise3(x * 0.55, 7, z * 0.4) * 0.42;
  if ((k = band(z, -256, -346)) > 0) { y += k * noise3(x * 0.12 + 7, 3, z * 0.12) * 1.3 * lerp(0.35, 1, smooth(2, 7, off)); }
  if ((k = band(z, -350, -400, 5)) > 0) { const r = 1 - Math.abs(noise3(x * 0.15 + 20, 5, z * 0.15)) * 5; y += k * (noise3(x * 0.1, 9, z * 0.1) * 0.9 - 0.95 * smooth(0.25, 0.75, r)); } // cracked mud, wide troughs
  return y * lerp(0.6, 1, smooth(1.5, 5, off));
}
function hollows(x, z, y) {
  if (z > -255 || z < -346) return y;
  for (const [o, hz, r, d] of HOLLOWS) { const q = Math.hypot(x - at('x', hz) - o, z - hz) / r; if (q < 1.7) y += -d * (1 - smooth(0.25, 1, q)) + 0.28 * Math.exp(-(((q - 1.12) / 0.2) ** 2)); } return y;
}
// Things lying on the Floor keep level ground: x, z, radius.
const LEVEL = [[2.9, -508, 3], [-2.5, -523, 3], [2.8, -539, 3], [-9.2, -553, 9.5], [9.5, -521, 4], [-10, -532, 3], [-4.6, -541, 3], [6.8, -556, 3.5], [4.8, -566, 3], [-5.4, -567, 3]];
/** The last plain is not flat either: long low ridges, all part of one very large curl. */
export function plainAt(x, z) {
  const dx = x, dz = z + 576.5, r = Math.hypot(dx, dz); let a = smooth(7, 17, r) * smooth(-512, -530, z); if (z > -578) a *= smooth(3, 8, Math.abs(x)); if (a <= 0) return PLAIN_Y;
  for (const [X, Z, q] of LEVEL) a *= smooth(q, q + 4, Math.hypot(x - X, z - Z)); const u = 0.5 + 0.5 * Math.cos((r / 8.5) * Math.PI * 2 - Math.atan2(dz, dx));
  return PLAIN_Y + a * (1.5 * u * u + 0.35 * noise3(x * 0.12, 2, z * 0.12));
}
/** Height of the walkable floor. */
export function groundAt(x, z) {
  if (z < Z_MIN) return plainAt(x, z);
  const s = at('s', z), narrow = smooth(1, 5, at('w', z));
  const flat = smooth(-486, -500, z);
  let y = at('y', z) + (noise3(x * 0.09, 1.7, z * 0.09) * 1.5 * narrow + noise3(x * 0.35, 5.2, z * 0.35) * 0.32 * (0.4 + narrow * 0.6)) * (1 - flat);
  if (z > -405) y = hollows(x, z, y + relief(x, z)); else if (z < -512) y += plainAt(x, z) - PLAIN_Y;
  if (z < STAIR.z0 && z > STAIR.z1 - 4) y = at('y', z);
  if (z < -462 && z > -484) y = at('y', z) + noise3(x * 0.5, 5.2, z * 0.5) * 0.06;
  // Level pads under the sub, the masts and the parked vehicles.
  const pad = Math.max(smooth(12, 5, Math.hypot(x, z - 10)), smooth(18, 8, Math.hypot(x + 5, z + 161)) * 0.75, smooth(15, 8, Math.hypot(x + 3, z + 383)) * 0.85, beaconPad(x, z));
  y = lerp(y, at('y', z), pad);
  return y - dropAt(x, z) + s * 0;
}
export const depthAt = (z) => {
  for (let i = 1; i < ZONES.length - 1; i++) { const a = ZONES[i].at[2], b = ZONES[i + 1].at[2]; if (z > b) return lerp(ZONES[i].depth, ZONES[i + 1].depth, clamp((a - z) / (a - b))); }
  return 11400;
};
export const zoneAt = (z) => { let r = ZONES[1]; for (let i = 1; i < ZONES.length; i++) if (z <= ZONES[i].from) r = ZONES[i]; return r; };
