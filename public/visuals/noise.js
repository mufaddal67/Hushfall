// Seeded noise and small maths helpers shared by every generator.
export function rng(seed = 1) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
// Polynomial smooth min / max for blending distance fields.
export const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
export const smax = (a, b, k) => -smin(-a, -b, k);

const P = new Uint8Array(512), GX = new Float32Array(512), GY = new Float32Array(512), GZ = new Float32Array(512);
{
  const r = rng(90210), p = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
  for (let i = 0; i < 512; i++) {
    P[i] = p[i & 255];
    const q = i & 255, z = 1 - (2 * q + 1) / 256, s = Math.sqrt(1 - z * z), a = q * 2.399963;
    GX[i] = Math.cos(a) * s; GY[i] = Math.sin(a) * s; GZ[i] = z;
  }
}
// 3D gradient noise, about -0.8..0.8.
export function noise3(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const fx = x - xi, fy = y - yi, fz = z - zi;
  const X = xi & 255, Y = yi & 255, Z = zi & 255;
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10), w = fz * fz * fz * (fz * (fz * 6 - 15) + 10);
  const A = P[X] + Y, B = P[X + 1] + Y;
  const AA = P[A] + Z, AB = P[A + 1] + Z, BA = P[B] + Z, BB = P[B + 1] + Z;
  const g = (h, a, b, c) => GX[h] * a + GY[h] * b + GZ[h] * c;
  const x00 = lerp(g(P[AA], fx, fy, fz), g(P[BA], fx - 1, fy, fz), u);
  const x10 = lerp(g(P[AB], fx, fy - 1, fz), g(P[BB], fx - 1, fy - 1, fz), u);
  const x01 = lerp(g(P[AA + 1], fx, fy, fz - 1), g(P[BA + 1], fx - 1, fy, fz - 1), u);
  const x11 = lerp(g(P[AB + 1], fx, fy - 1, fz - 1), g(P[BB + 1], fx - 1, fy - 1, fz - 1), u);
  return lerp(lerp(x00, x10, v), lerp(x01, x11, v), w);
}
export const ridge3 = (x, y, z) => 1 - 2 * Math.abs(noise3(x, y, z));
