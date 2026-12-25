// Scratches Joan left on the way down: only eyes, or a few long limbs. The three
// in the shelter are the first that show all of it, and say what it does.
import * as THREE from 'three';
import { Kit, box, cyl, V } from './kit.js';
import { surf } from './surface.js';
import { rng, noise3, lerp, smooth } from './noise.js';
import { at, groundAt } from './layout.js';
import { field } from './terrain.js';
import { ground } from './props.js';

const PI = Math.PI, TAU = PI * 2;
/** Letters as strokes on a 4 by 6 grid, y down: pairs of digits; a space lifts the point. */
const GLYPH = { A: '062046 1434', B: '00063645443303 00304233', C: '412001052645', D: '000626454120 0020', E: '40000646 0333', F: '400006 0333', G: '4120010526454323', H: '0006 4046 0343', I: '2026', K: '0006 400346', L: '000646', M: '0600234046', N: '06004640', O: '20010526454120', P: '060030413203', R: '060030413203 2346', S: '4110021343453605', T: '0040 2026', U: '0005264540', V: '002640', W: '0016233640', Y: '002340 2326', 0: '20010526454120', 3: '0040234345361605', 5: '40000343453605', 7: '004016', 9: '4333120110304346', 8: '2001123344362605133220', '.': '1626', '?': '0110414223 2526' };
const clampO = (v) => Math.max(-1, Math.min(1, v));
/** A hand holding something: every stroke wobbles, and is gone over twice. */
export class Hand {
  constructor(W, H, seed, { col, w, passes = 2, wob = 2.2, alpha = 0.8 }) { this.c = new OffscreenCanvas(W, H); this.x = this.c.getContext('2d'); Object.assign(this, { W, H, r: rng(seed), col, w, passes, wob, alpha }); this.x.lineCap = this.x.lineJoin = 'round'; }
  /** Points in 0..1 of the sheet's height, with x running to W/H. */
  line(pts, w = 1, taper = 0) { const { x, H, r } = this; for (let p = 0; p < this.passes; p++) { const ph = r() * 9, q = this.wob * (H / 512); let last = null; const n = pts.length; for (let i = 0; i < n; i++) { const X = pts[i][0] * H + Math.sin(i * 1.3 + ph) * q + (r() - 0.5) * q, Y = pts[i][1] * H + Math.cos(i * 1.7 + ph) * q + (r() - 0.5) * q; if (last) { x.globalAlpha = this.alpha * (0.55 + 0.45 * r()); x.strokeStyle = this.col; x.lineWidth = Math.max(0.8, this.w * w * (H / 512) * (1 - taper * (i / n)) * (0.75 + r() * 0.5)); x.beginPath(); x.moveTo(...last); x.lineTo(X, Y); x.stroke(); } last = [X, Y]; } } x.globalAlpha = 1; return this; }
  curve(ctrl, w, taper, n = 26) { return this.line(new THREE.CatmullRomCurve3(ctrl.map((p) => V(p[0], p[1], 0))).getPoints(n).map((p) => [p.x, p.y]), w, taper); }
  ring(cx, cy, rx, ry, w, a0 = 0, a1 = TAU) { const p = []; for (let i = 0; i <= 26; i++) { const a = lerp(a0, a1, i / 26); p.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]); } return this.line(p, w); }
  /** One thin scratch through points in sheet pixels. */
  scratch(p, w, al) { const { x } = this; if (p.length < 2) return; x.globalAlpha = Math.min(1, al * this.alpha); x.strokeStyle = this.col; x.lineWidth = Math.max(0.7, w * this.H / 640); x.beginPath(); x.moveTo(p[0][0], p[0][1]); for (let i = 1; i < p.length; i++) x.lineTo(p[i][0], p[i][1]); x.stroke(); x.globalAlpha = 1; }
  /** Something long and soft: a bundle of scratches that thins from w0 to w1 (in sheet heights) and frays. */
  strand(ctrl, w0, w1, n = 9, w = 1.3) {
    const { H, r } = this, N = 34, P = new THREE.CatmullRomCurve3(ctrl.map((p) => V(p[0], p[1], 0))).getPoints(N);
    n = Math.ceil(n * 1.5); for (let s = 0; s < n; s++) { const o = n > 1 ? (s / (n - 1)) * 2 - 1 : 0, edge = r() < 0.4, i0 = edge ? 0 : Math.floor(r() * N * 0.55), i1 = edge ? N : Math.min(N, i0 + 6 + Math.floor(r() * N * 0.7)), ph = r() * 9, q = []; for (let i = i0; i <= i1; i++) { const a = P[Math.max(0, i - 1)], b = P[Math.min(N, i + 1)], l = Math.hypot(b.x - a.x, b.y - a.y) || 1, u = i / N, d = clampO(o + 0.75 * Math.sin(i * 0.13 + ph * 3)) * lerp(w0, w1, u) * 0.5 + Math.sin(i * 0.9 + ph) * 0.0016 + Math.sin(i * 0.31 + ph * 2) * lerp(w0, w1, u) * 0.12; q.push([(P[i].x - ((b.y - a.y) / l) * d) * H, (P[i].y + ((b.x - a.x) / l) * d) * H]); } this.scratch(q, w * (0.6 + r() * 0.9), edge ? 0.95 : 0.4 + r() * 0.6); }
    return this;
  }
  /** Rubbed in with the side of the point: short strokes that fill an ellipse. */
  rub(cx, cy, rx, ry, tilt = 0, n = 70, dir = 1.1, al = 0.45) { const { H, r } = this, c = Math.cos(tilt), s = Math.sin(tilt); for (let i = 0; i < n; i++) { const a = r() * TAU, d = Math.sqrt(r()), X = Math.cos(a) * d * rx, Y = Math.sin(a) * d * ry, l = 0.55 * Math.min(rx, ry) * (0.5 + r()), t = dir + (r() - 0.5) * 0.5, q = []; for (let k = -2; k <= 2; k++) { const px = X + Math.cos(t) * l * k * 0.5, py = Y + Math.sin(t) * l * k * 0.5 + k * k * l * 0.03; q.push([(cx + px * c - py * s) * H, (cy + px * s + py * c) * H]); } this.scratch(q, 0.8 + r() * 1.2, al * (0.5 + r())); } return this; }
  /** Scraped back to the bare surface: eye pits, open mouths. */
  pit(cx, cy, rx, ry, tilt = 0) { const { x, H } = this; x.save(); x.globalCompositeOperation = 'destination-out'; x.translate(cx * H, cy * H); x.rotate(tilt); x.scale(rx * H, ry * H); const g = x.createRadialGradient(0, 0, 0.55, 0, 0, 1); g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.beginPath(); x.arc(0, 0, 1, 0, TAU); x.fill(); x.restore(); return this; }
  /** A person, drawn too long. `hands` are where the arms end; without them they hang past the knees. */
  figure(cx, cy, s, { tilt = 0.25, hands, legs = 1, gape = 1 } = {}) {
    const q = (x, y) => [cx + x * s, cy + y * s], hd = q(Math.sin(tilt) * 0.12, -0.78), H = hands || [q(-0.3, 0.42), q(0.27, 0.46)];
    this.strand([q(0, -0.56), q(0.015, -0.3), q(0, 0.02)], 0.26 * s, 0.13 * s, 26, 1.1);
    H.forEach((h, i) => { const e = i ? 1 : -1, sh = q(e * 0.12, -0.5), el = [lerp(sh[0], h[0], 0.5) + e * 0.09 * s, lerp(sh[1], h[1], 0.5) + 0.05 * s]; this.strand([sh, el, h], 0.065 * s, 0.022 * s, 8, 1); const a = Math.atan2(h[1] - el[1], h[0] - el[0]); for (let f = -2; f <= 2; f++) this.strand([h, [h[0] + Math.cos(a + f * 0.2) * 0.07 * s, h[1] + Math.sin(a + f * 0.2) * 0.07 * s], [h[0] + Math.cos(a + f * 0.13) * 0.16 * s, h[1] + Math.sin(a + f * 0.13) * 0.16 * s]], 0.007 * s, 0.002 * s, 2, 0.9); });
    if (legs) for (const e of [-1, 1]) this.strand([q(e * 0.045, 0), q(e * 0.075, 0.36), q(e * 0.045, 0.7), q(e * 0.055, 0.84)], 0.09 * s, 0.012 * s, 11, 1);
    // No face. Whoever drew it went over the head until there was nothing left of it.
    if (gape) { const H = this.H, r = this.r; for (let k = 0; k < 3; k++) { const p = []; let a = r() * 6; for (let i = 0; i < 46; i++) { a += 2.4 + r() * 1.3; const d = (0.1 + 0.13 * Math.pow(r(), 1.6)) * s; p.push([(hd[0] + Math.cos(a) * d * 0.9) * H, (hd[1] + Math.sin(a) * d * 1.15) * H]); } this.scratch(p, 1.5, 0.95); } }
    this.rub(hd[0], hd[1], 0.12 * s, 0.17 * s, tilt, 130, 0.9, 0.9);
    return this;
  }
  /** Fingers dragged down through it. */
  drag(cx, cy, s, tilt = 0) { for (let f = 0; f < 4; f++) { const x = cx + (f - 1.5) * 0.035 * s, y = cy + Math.abs(f - 1.4) * 0.03 * s, L = (0.42 + 0.14 * Math.sin(f * 2.3)) * s; this.rub(x, y, 0.014 * s, 0.024 * s, tilt, 22, 1.3, 0.8); this.strand([[x, y], [x + tilt * L * 0.5 + 0.006, y + L * 0.5], [x + tilt * L, y + L]], 0.024 * s, 0.006 * s, 7, 1); } return this; }
  /** Letters cut with a point, each a little different. */
  text(str, x, y, px, rot = 0) { const { H, r } = this, c = Math.cos(rot), n = Math.sin(rot); let X = 0; for (const ch of str.toUpperCase()) { const g = GLYPH[ch]; if (g) { const j = (r() - 0.5) * 0.16, z = 0.9 + r() * 0.25; for (const st of g.split(' ')) for (let p = 0; p < 2; p++) { const q = []; for (let i = 0; i < st.length; i += 2) { const u = (X + (+st[i] / 4 + j * (+st[i + 1] / 6)) * 0.62) * px + (r() - 0.5) * 0.07 * px, v = (+st[i + 1] / 6 - 1) * z * px + (r() - 0.5) * 0.07 * px; q.push([(x + u * c - v * n) * H, (y + u * n + v * c) * H]); } this.scratch(q, 1.5 * Math.max(0.6, px / 0.04), 0.55 + r() * 0.45); } } X += ch === ' ' ? 0.5 : 0.82; } return this; }
  /** Rubbed out by time. */
  wear(k = 0.4) { const { x, r, W, H } = this; x.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 220; i++) { x.globalAlpha = r() * k; x.beginPath(); x.ellipse(r() * W, r() * H, r() * W * 0.035, r() * H * 0.02, r() * 3, 0, TAU); x.fill(); } x.globalAlpha = 1; x.globalCompositeOperation = 'source-over'; return this; }
  /** Edges broken off unevenly, so no line ends in a ruled border. */
  fray(k = 0.09) { const { x, r, W, H } = this; x.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 520; i++) { const e = i % 4, u = r(), d = Math.pow(r(), 2.2) * k * H * (0.4 + 1.2 * Math.abs(Math.sin(u * 9 + e * 2) * Math.sin(u * 23 + e))), X = e < 2 ? u * W : e === 2 ? d : W - d, Y = e < 2 ? (e ? d : H - d) : u * H; x.globalAlpha = 0.35 + 0.65 * r(); x.beginPath(); x.ellipse(X, Y, H * (0.008 + 0.02 * r()), H * (0.008 + 0.02 * r()), r() * 3, 0, TAU); x.fill(); } x.globalAlpha = 1; x.globalCompositeOperation = 'source-over'; return this; }
  /** Soot rubbed into the rock first, so pale lines carry in the lamp. */
  soot(a = 0.82) { const { x, r, W, H } = this; x.globalCompositeOperation = 'destination-over'; for (let i = 0; i < 60; i++) { const X = W * (0.14 + 0.72 * r()), Y = H * (0.14 + 0.72 * r()), R = Math.max(1, Math.min(H * (0.2 + 0.25 * r()), X, W - X, Y, H - Y)), g = x.createRadialGradient(X, Y, 0, X, Y, R); g.addColorStop(0, `rgba(9,10,11,${a * 0.5})`); g.addColorStop(1, 'rgba(9,10,11,0)'); x.fillStyle = g; x.fillRect(0, 0, W, H); } x.globalCompositeOperation = 'source-over'; return this; }
  texture() { const t = new THREE.CanvasTexture(this.c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
}
export const decal = (tex, w, h, nx = 1, ny = 1, glowK = 0.012) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h, nx, ny), new THREE.MeshStandardMaterial({ map: tex, color: 0xb4b4ae, transparent: true, depthWrite: false, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: glowK })); m.receiveShadow = true; m.userData.decal = true; return m; };

/** The thing itself: low, wide, no neck, limbs with knees above its back. Rubbed on in black; the eyes are scraped back to bare metal. */
export function theShape(h, cx, cy, R, { black = '#090807', pale = '#e9e6da', limbs = 7, reach = 1, eye = 0.07, seed = 5 } = {}) {
  const r = rng(seed), was = h.col, al = h.alpha; h.col = black; h.alpha = 1;
  for (let k = 0; k < 3; k++) h.rub(cx + (r() - 0.5) * R * 0.2, cy + (r() - 0.5) * R * 0.08, R * 0.72, R * 0.34, 0.06, 260, 0.4 + k, 0.85); h.rub(cx + R * 0.2, cy - R * 0.22, R * 0.4, R * 0.2, 0, 120, 1.2, 0.8);
  for (const s of [-1, 1]) for (let i = 0; i < limbs; i++) { const u = i / (limbs - 1), k = R * (0.65 + u * 0.8) * reach, up = R * (1.15 - u * 0.55 + (r() - 0.5) * 0.3), f = R * (0.75 + u * 1.25) * reach, d = cy + R * (0.95 - u * 0.2); h.strand([[cx + s * R * 0.35, cy], [cx + s * k * 0.75, cy - up * 0.72], [cx + s * k, cy - up], [cx + s * lerp(k, f, 0.5), lerp(cy - up, d, 0.55)], [cx + s * f, d], [cx + s * (f + R * 0.1), d + R * 0.04]], R * 0.12, R * 0.02, 12, 1.4); }
  h.col = pale; for (const [x, y, q] of [[-0.24, 0.02, 1], [0.2, -0.03, 0.9]]) { h.pit(cx + x * R, cy + y * R, R * eye * q, R * eye * 0.8 * q); for (let k = 0; k < 5; k++) h.ring(cx + x * R, cy + y * R, R * eye * (0.55 + 0.12 * k) * q, R * eye * (0.45 + 0.1 * k) * q, 0.35); h.rub(cx + x * R, cy + y * R, R * eye * 0.6 * q, R * eye * 0.5 * q, 0, 40, 0.8, 1); }
  h.col = was; h.alpha = al; return h;
}
/** Sound, as hard lines bursting outward from a mouth, between angles a and b. */
const burst = (h, x, y, a, b, r0, r1, n, seed) => { const r = rng(seed); for (let i = 0; i < n; i++) { const t = lerp(a, b, i / (n - 1)) + (r() - 0.5) * 0.05, l = r1 * (0.7 + r() * 0.45); for (let k = 0; k < 3; k++) h.line([[x + Math.cos(t) * r0, y + Math.sin(t) * r0], [x + Math.cos(t + 0.03) * lerp(r0, l, 0.5), y + Math.sin(t + 0.03) * lerp(r0, l, 0.5)], [x + Math.cos(t) * l, y + Math.sin(t) * l]], 0.55, 0.5); } };
const PALE = '#ece9dd', INK = '#0a0908';
/** Joan's three, scratched into the shelter's paint. Sheets 1.6 wide to 1 high. */
export const ROOM_DRAWINGS = [
  () => { const h = new Hand(1024, 640, 101, { col: PALE, w: 4.4, passes: 1, wob: 2 }); theShape(h, 1.06, 0.42, 0.25, { seed: 3 }); h.alpha = 1; h.figure(0.24, 0.52, 0.17, { tilt: 0.3, gape: 0 }); burst(h, 0.26, 0.39, -0.95, 0.8, 0.055, 0.36, 9, 4); words(h, 'IT FOLLOWS SOUND'); return h; },
  () => { const h = new Hand(1024, 640, 102, { col: PALE, w: 4.4, passes: 1, wob: 2 }), r = rng(6); theShape(h, 0.46, 0.42, 0.33, { seed: 8, eye: 0.085, reach: 0.85 }); h.alpha = 1; burst(h, 0.5, 0.52, -0.62, 0.3, 0.05, 0.6, 8, 9); h.figure(1.28, 0.48, 0.3, { tilt: 0.1, gape: 0 });
    for (const c of [INK, PALE, INK]) { h.col = c; for (let i = 0; i < 9; i++) { const a = r() * 0.7 - 0.2; h.scratch(Array.from({ length: 9 }, (_, k) => [(1.28 + (k % 2 ? 1 : -1) * (0.09 + r() * 0.05) + a * 0.05) * 640, (0.18 + k * 0.065 + (r() - 0.5) * 0.05) * 640]), 2.2, 0.8); } } h.col = PALE; words(h, 'IT USES THEIR VOICES'); return h; },
  () => { const h = new Hand(1024, 640, 103, { col: PALE, w: 4.4, passes: 1, wob: 2 }), r = rng(14); h.alpha = 1; h.figure(0.46, 0.5, 0.24, { tilt: 0.2, gape: 0 }); burst(h, 0.47, 0.32, -3, 0.1, 0.06, 0.2, 9, 5); h.figure(1.3, 0.5, 0.24, { tilt: -0.1, gape: 0 }); h.col = INK;
    for (let i = 0; i < 15; i++) { const a = (i / 15) * TAU + r() * 0.2, c = Math.cos(a), s = Math.sin(a), q = 0.13 + r() * 0.05, t = a + 1.7; h.strand([[0.46 + c * 0.75, 0.44 + s * 0.62], [0.46 + c * 0.42, 0.44 + s * 0.42], [0.46 + c * q * 1.3, 0.45 + s * q * 1.6], [0.46 + Math.cos(t) * q, 0.45 + Math.sin(t) * q * 1.5], [0.46 + Math.cos(t + 1.3) * q * 0.9, 0.45 + Math.sin(t + 1.3) * q * 1.4]], 0.05, 0.012, 12, 1.4); }
    for (const [y0, y1, y2] of [[0.1, 0.07, 0.13], [0.2, 0.1, 0.05], [0.68, 0.78, 0.74]]) h.strand([[0.7, y0], [1.0, y1], [1.35, y2], [1.62, y1]], 0.04, 0.012, 11, 1.4); h.col = PALE; words(h, 'DO NOT ANSWER', 3); return h; },
];
/** Joan's block letters along the bottom. The last word is gone over `deep` times. */
function words(h, str, deep = 1) { const px = Math.min(0.09, 1.36 / (str.length * 0.8)), w = str.length * 0.8 * px, x = (h.W / h.H - w) / 2, cut_ = str.lastIndexOf(' ') + 1; h.text(str, x, 0.945, px); h.text(str, x, 0.945, px); for (let i = 1; i < deep; i++) h.text(str.slice(cut_), x + adv(str.slice(0, cut_)) * px, 0.945 + 0.002 * i, px); }
const adv = (q) => [...q].reduce((a, c) => a + (c === ' ' ? 0.5 : 0.82), 0);
/** The same sheet on its painted panel, for showing large. */
export function onPanel(h, paint = '#66705f') { const c = new OffscreenCanvas(h.W, h.H), x = c.getContext('2d'), r = rng(2); x.fillStyle = paint; x.fillRect(0, 0, h.W, h.H); for (let i = 0; i < 500; i++) { x.fillStyle = `rgba(${r() < 0.4 ? '92,52,24' : '20,24,20'},${r() * 0.1})`; x.beginPath(); x.ellipse(r() * h.W, r() * h.H, 4 + r() * 60, 3 + r() * 30, r() * 3, 0, TAU); x.fill(); } x.drawImage(h.c, 0, 0); const g = x.createRadialGradient(h.W / 2, h.H / 2, h.H * 0.35, h.W / 2, h.H / 2, h.W * 0.62); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.75)'); x.fillStyle = g; x.fillRect(0, 0, h.W, h.H); return c; }

/** A broken slab: flat where the drawing is, ragged round the edge. */
const slabKit = (m, w, h, d) => { const g = new THREE.BoxGeometry(w, h, d, 16, 12, 3), p = g.attributes.position; for (let i = 0; i < p.count; i++) { let x = p.getX(i), y = p.getY(i), z = p.getZ(i); const u = x / w * 2, v = y / h * 2, q = Math.pow(Math.abs(u), 3) + Math.pow(Math.abs(v), 3), out = smooth(0.35, 1.7, q), n = noise3(u * 1.7 + w, v * 1.7, 4), k = 1 - 0.2 * smooth(0.9, 2, q) + n * 0.24 * out; x *= k; y *= k * (1 + noise3(u * 2.3, 9, w) * 0.14 * out); const back = 0.5 - z / d; z += -out * d * 0.22 + noise3(x * 2.4, y * 2.4, 1) * (0.012 + 0.16 * out) * (1 + back) - back * Math.abs(noise3(x * 1.3, y * 1.3, 2)) * 0.4; p.setXYZ(i, x, y, z); } g.computeVertexNormals(); return new Kit().add(m, g); };

export function drawings(tex) {
  const g = new THREE.Group(); g.name = 'drawings'; const A = {}, solids = [], rock = surf(tex.rock, { color: 0x4c5052, rough: 0.85, scale: 0.55, bump: 0.7, grime: 0.35, grimeColor: 0x6d6556 }), steel = surf(tex.metal, { color: 0x6d7274, rough: 0.45, metal: 0.7, scale: 1.4, wear: 0.4, grime: 0.4 }), plate = surf(tex.metal, { color: 0xa9aca2, rough: 0.5, metal: 0.15, scale: 1.6, bump: 0.25, wear: 0.25, grime: 0.35 });
  const put = (id, o, group) => { group.updateMatrixWorld(true); A['drawing_' + id] = o.getWorldPosition(V(0, 0, 0)); };
  /** Beside the route at z, turned toward a diver who is still `back` metres up the slope. */
  const beside = (z, off, back = 3) => { const o = new THREE.Group(), x = at('x', z) + off; o.position.set(x, ground(x, z), z); o.rotation.order = 'YXZ'; o.rotation.y = Math.atan2(at('x', z + back) - x, back); g.add(o); return o; };

  { // Narrows, on the wall itself: a few limbs, reaching along the rock the way you are going.
    const h = new Hand(1024, 640, 21, { col: '#f3f1e6', w: 5, passes: 1, wob: 2.4 }), r = rng(33);
    for (let i = 0; i < 6; i++) { const y = 0.12 + i * 0.15, k = (r() - 0.5) * 0.3; h.strand([[1.6, y + 0.12], [1.2, y + k], [0.8, y + 0.1 - k * 0.6], [0.42 - r() * 0.2, y + 0.04 + k * 0.3]], 0.06, 0.006, 10, 1.3); } h.wear(0.4).fray(0.24).soot();
    const z0 = -224, W = 1.5, H = 0.94, d = decal(h.texture(), W, H, 24, 15, 0.02), p = d.geometry.attributes.position, cx = at('x', z0), y0 = ground(cx, z0) + 1.55, side = 1, c = V(0, 0, 0); for (let i = 0; i < p.count; i++) { const z = z0 + p.getX(i) * side, y = y0 + p.getY(i); let x = at('x', z), q = 0; while (q < 3.2 && field(x + side * q, y, z) > 0.0) q += 0.03; c.set(x + side * (q - 0.07), y, z); p.setXYZ(i, c.x, c.y, c.z); } smoothX(p, 25, 16); d.geometry.computeVertexNormals(); d.geometry.computeBoundingSphere(); d.material.side = THREE.DoubleSide; d.material.polygonOffsetFactor = -30; d.material.polygonOffsetUnits = -300; g.add(d); A.drawing_narrows_1 = d.geometry.boundingSphere.center.clone();
  }
  { // Whale Fall: two eyes, wide apart, on a fallen wall. Nothing round them.
    const h = new Hand(1280, 800, 41, { col: '#e6e1d2', w: 5, passes: 1, wob: 3 }); for (const [x, y, q] of [[0.52, 0.5, 1], [1.08, 0.46, 0.9]]) { h.rub(x, y, 0.085 * q, 0.06 * q, 0, 240, 0.7, 0.9); for (let k = 0; k < 6; k++) h.ring(x, y, (0.09 + 0.012 * k) * q, (0.066 + 0.01 * k) * q, 0.4); h.pit(x, y, 0.022, 0.03); } h.wear(0.35).fray(0.24).soot();
    const o = beside(-322, -3.1, 4); o.add(slabKit(rock, 3.3, 2.5, 0.75).build('slab')); o.children[0].position.y = 1.05; o.rotation.x = -0.14; const d = decal(h.texture(), 2.55, 1.6); d.position.set(0, 1.25, 0.388); o.add(d); put('fall_1', d, o); solids.push({ x: o.position.x, z: -322, r: 1.15, y0: -99, y1: o.position.y + 2.3 });
  }
  { // Station: scratched through the paint of a robot. Knees, and two eyes under them.
    const h = new Hand(1536, 480, 55, { col: '#e9ecec', w: 4.6, passes: 1, wob: 1.6, alpha: 0.95 }), r = rng(9); for (let i = 0; i < 9; i++) { const x = 0.35 + i * 0.3, k = 0.12 + r() * 0.25; h.strand([[x, 1.05], [x + 0.05 - r() * 0.1, 0.6], [x + 0.12, k], [x + 0.26, 0.5 + r() * 0.2], [x + 0.3, 1.04]], 0.035, 0.012, 8, 1.2); } for (const x of [1.42, 1.72]) h.rub(x, 0.82, 0.045, 0.03, 0, 90, 0.8, 1); h.wear(0.3).fray(0.05); const paint = surf(tex.metal, { color: 0x4a1a10, rough: 0.6, scale: 1.6, bump: 0.25, wear: 0.2, grime: 0.4 }), x = -1.7, z = -386, d = decal(h.texture(), 1.82, 0.47 * 1.21, 1, 1, 0.01); const o = new THREE.Group(), k = new Kit(); k.add(paint, box(0.03, 0.66, 1.96, 0.012, 2), [0.735, 1.31, 0]); for (const b of [-1, 1]) for (const a of [-0.9, 0, 0.9]) k.add(steel, cyl(0.014, 0.014, 0.02, 6), [0.752, 1.31 + b * 0.295, a], [0, 0, PI / 2]); o.position.set(x, ground(x, z), z); o.add(k.build('hull_panel')); d.position.set(0.756, 1.31, 0); d.rotation.y = PI / 2; o.add(d); g.add(o); put('station_1', d, o);
  }
  { // Stair: pressed into the silt at the top, as you arrive.
    const h = new Hand(800, 1000, 66, { col: '#0e0c09', w: 7, passes: 1, wob: 4, alpha: 0.95 }), r = rng(71); h.H = 640; for (let i = 0; i < 7; i++) { const y = 1.42 - i * 0.16; h.strand([[0.12 + i * 0.05, y], [0.5, y - 0.02], [1.12 - i * 0.045, y]], 0.02, 0.012, 5, 1.4); }
    for (let i = 0; i < 7; i++) { const x = 0.14 + i * 0.16; h.strand([[x + (r() - 0.5) * 0.2, 1.58], [x + 0.06, 1.1], [x - 0.05, 0.7 + r() * 0.2], [x + (r() - 0.5) * 0.16, 0.2 + r() * 0.2]], 0.07, 0.008, 9, 1.9); } h.H = 1000; h.wear(0.2);
    // A pale lip beside every furrow makes it read as pressed in.
    const c = new OffscreenCanvas(800, 1000), x = c.getContext('2d'); x.filter = 'brightness(0) invert(.72) sepia(.25)'; x.globalAlpha = 0.6; x.drawImage(h.c, 5, 7); x.filter = 'none'; x.globalAlpha = 1; x.drawImage(h.c, 0, 0); h.c = c; const z0 = -456.6, cx = at('x', z0) - 0.1, d = decal(h.texture(), 1.5, 1.88, 12, 14, 0), p = d.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const X = cx + p.getX(i), Z = z0 - p.getY(i); p.setXYZ(i, X, groundAt(X, Z) + 0.075, Z); } d.geometry.computeVertexNormals(); d.geometry.computeBoundingSphere(); d.material.polygonOffsetFactor = -20; d.material.polygonOffsetUnits = -200; g.add(d); A.drawing_stair_1 = d.geometry.boundingSphere.center.clone();
  }
  g.userData = { at: A, solids }; return g;
}
/** Average neighbouring depths so a sheet lies on lumpy rock without folding. */
function smoothX(p, nx, ny) { for (let k = 0; k < 2; k++) { const X = Array.from({ length: p.count }, (_, i) => p.getX(i)); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { let s = 0, n = 0, m = 1e9; for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) { const I = i + a, J = j + b; if (I < 0 || J < 0 || I >= nx || J >= ny) continue; const v = X[J * nx + I]; s += v; n++; m = Math.min(m, v); } p.setX(j * nx + i, Math.min(s / n, X[j * nx + i])); } } }
