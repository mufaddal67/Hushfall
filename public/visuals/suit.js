// The Halden-type descent suit: a fluid-filled soft suit with rigid cuffs.
// `buildDiver` is a full posed body; `Arms` is the first-person pair.
import * as THREE from 'three';
import { Kit, box, cyl, sph, tor, cap, lathe, tube, V, glow, flatten } from './kit.js';
import { surf } from './surface.js';
import { damp, clamp, smooth, lerp } from './noise.js';

const PI = Math.PI;
export function suitMats(tex, old = false) {
  return {
    cloth: surf(tex.weave, { color: old ? 0x4a483f : 0x8d9396, rough: 0.82, scale: old ? 3 : 4.4, bump: old ? 0.75 : 0.4, wear: 0.35, wearMetal: 0, wearColor: 0x55595a, grime: old ? 0.95 : 0.3, grimeColor: 0x575042 }),
    dark: surf(tex.weave, { color: 0x23282d, rough: 0.8, scale: 5, bump: 0.7, grime: old ? 0.9 : 0.25, grimeColor: 0x575042 }),
    rubber: surf(tex.rubber, { color: 0x191c1f, rough: 0.62, scale: 9, bump: 0.55, grime: old ? 0.8 : 0.22 }),
    plate: surf(tex.metal, { color: old ? 0x625f54 : 0xa4a7a3, rough: 0.42, scale: 2.6, bump: 0.3, wear: 0.75, grime: old ? 0.95 : 0.35, clearcoat: 0.25, clearcoatRoughness: 0.4 }),
    steel: surf(tex.metal, { color: 0x83878c, rough: 0.34, metal: 0.95, scale: 4, bump: 0.3, wear: 0.2, grime: old ? 0.8 : 0.3 }),
    amber: glow(0xff8d28, 3.2), hazard: surf(tex.metal, { color: 0xc27a1a, rough: 0.5, scale: 3, bump: 0.2, wear: 0.7, grime: old ? 0.9 : 0.3 }),
  };
}
const sleeve = (r0, r1, len, folds, amp) => lathe(Array.from({ length: 41 }, (_, i) => { const t = i / 40, f = Math.pow(Math.abs(Math.sin(t * PI * folds)), 0.6); return [lerp(r0, r1, t) + amp * f * (0.5 + 0.5 * Math.sin(t * 9 + 1)), t * len]; }), 28);

/** Hand: palm along -Z, back of hand +Y, thumb toward +X * side. Origin at the wrist. */
function buildHand(m, side) {
  const root = new THREE.Group(), k = new Kit();
  k.add(m.rubber, box(0.078, 0.034, 0.088, 0.015, 4), [0, 0, -0.056]); k.add(m.rubber, box(0.07, 0.036, 0.05, 0.017, 4), [0, -0.002, -0.026]);
  k.add(m.plate, box(0.066, 0.012, 0.062, 0.0055, 3), [0, 0.02, -0.055], [0.04, 0, 0]); for (let i = 0; i < 4; i++) k.add(m.plate, sph(0.0095, 12, 8), [(-1.5 + i) * 0.0195, 0.015, -0.097], null, [1, 0.7, 1.1]);
  k.add(m.steel, tor(0.037, 0.006, 32, 8), [0, 0, 0.004]); root.add(k.build());
  const fingers = [], F = (x, z, len, r, yaw, thumb) => {
    const base = new THREE.Group(); base.position.set(x, thumb ? -0.008 : 0.001, z); base.rotation.y = yaw; if (thumb) base.rotation.z = side * -0.7; root.add(base);
    const js = []; let p = base; [1, 0.68, 0.56].forEach((s, i) => {
      const j = new THREE.Group(); if (i) j.position.z = -len * [1, 0.68][i - 1]; p.add(j); const L = len * s, kk = new Kit(), rr = r * (1 - i * 0.1);
      kk.add(m.rubber, cap(rr, L * 0.82, 14), [0, 0, -L / 2], [PI / 2, 0, 0]); if (i < 2) kk.add(m.dark, tor(rr * 0.98, rr * 0.16, 18, 6), [0, 0, -L * 0.5]); kk.add(m.plate, box(rr * 1.35, rr * 0.5, L * 0.55, 0.002, 2), [0, rr * 0.86, -L * 0.48]); if (i === 2) kk.add(m.dark, sph(rr * 0.92, 12, 10), [0, -rr * 0.14, -L * 0.84], null, [1, 0.95, 1.1]);
      j.add(kk.build()); js.push(j); p = j;
    }); fingers.push(js);
  };
  F(side * -0.0005 + side * 0.044, -0.03, 0.036, 0.0115, side * -0.75, true);
  for (let i = 0; i < 4; i++) F(side * (0.0292 - i * 0.0195), -0.1, [0.041, 0.045, 0.042, 0.034][i], [0.0104, 0.0106, 0.0102, 0.0092][i], side * (-0.05 + i * 0.035), false);
  // curl 0 = flat, 1 = fist; spread opens the fingers.
  root.userData.pose = (curl, spread = 0, thumb = curl) => {
    fingers.forEach((js, i) => { const c = i === 0 ? thumb : Array.isArray(curl) ? curl[i - 1] : curl; if (i === 0) { js[0].rotation.set(-c * 0.35, side * c * 0.75, 0); js[1].rotation.x = -c * 0.6; js[2].rotation.x = -c * 0.7; } else { js[0].rotation.set(-c * 1.35, side * spread * (i - 2.5) * 0.14, 0); js[1].rotation.x = -c * 1.6; js[2].rotation.x = -c * 1.05; } });
  };
  root.userData.pose(0.3); return root;
}
function forearm(m, side, gauge) {
  const g = new THREE.Group(), k = new Kit(); // elbow at origin, wrist at z = -0.27
  k.add(m.cloth, sleeve(0.062, 0.045, 0.25, 7, 0.0045), [0, 0, 0.0], [-PI / 2, 0, 0]);
  k.add(m.rubber, sleeve(0.044, 0.04, 0.05, 4, 0.004), [0, 0, -0.232], [-PI / 2, 0, 0]);
  k.add(m.plate, lathe([[0.049, 0], [0.0525, 0.006], [0.051, 0.03], [0.047, 0.036]], 36), [0, 0, -0.205], [-PI / 2, 0, 0]); k.add(m.hazard, tor(0.0525, 0.0022, 40, 6), [0, 0, -0.216]);
  k.add(m.plate, box(0.066, 0.02, 0.13, 0.009, 3), [0, 0.053, -0.095], [0.06, 0, 0]); k.add(m.dark, box(0.014, 0.118, 0.022, 0.004), [side * 0.0, 0, -0.045]); k.add(m.dark, tor(0.0605, 0.004, 32, 6), [0, 0, -0.045], null, [1, 1, 3]); k.add(m.dark, tor(0.0545, 0.004, 32, 6), [0, 0, -0.15], null, [1, 1, 3]);
  k.add(m.rubber, tube([[side * 0.05, 0.02, 0.03], [side * 0.062, 0.028, -0.06], [side * 0.052, 0.02, -0.17], [side * 0.036, 0.018, -0.25]], 0.0065, 24, 8));
  if (gauge) { k.add(m.dark, box(0.074, 0.02, 0.056, 0.008, 3), [0, 0.068, -0.15], [0.05, 0, 0]); k.add(m.amber, box(0.006, 0.003, 0.03, 0.001), [0.044 * side, 0.066, -0.15], [0.05, 0, 0]); }
  g.add(k.build()); return g;
}
function upperArm(m) { const k = new Kit(); k.add(m.cloth, sleeve(0.075, 0.062, 0.31, 6, 0.007), null, [-PI / 2, 0, 0]); k.add(m.dark, sph(0.066, 20, 14), [0, 0, -0.3]); return k.build(); }
export function buildFlashlight(m) {
  const k = new Kit(), lens = glow(0xf2f7ff, 12); // points along -Z, gripped at the origin
  k.add(m.steel, lathe([[0, 0.085], [0.017, 0.085], [0.019, 0.075], [0.019, -0.05], [0.022, -0.06], [0.033, -0.095], [0.0345, -0.135], [0.031, -0.139], [0.029, -0.128], [0, -0.126]].map(([r, y]) => [r, -y]), 36), null, [PI / 2 + PI, 0, 0]);
  for (let i = 0; i < 9; i++) k.add(m.rubber, tor(0.0195, 0.0016, 28, 6), [0, 0, 0.06 - i * 0.012]); for (let i = 0; i < 12; i++) { const a = (i / 12) * PI * 2; k.add(m.dark, box(0.004, 0.005, 0.03, 0.001), [Math.cos(a) * 0.0335, Math.sin(a) * 0.0335, -0.112], [0, 0, a - PI / 2]); }
  k.add(m.hazard, tor(0.0225, 0.0022, 30, 8), [0, 0, -0.06]); k.add(m.rubber, tube([[0, -0.012, 0.085], [0.012, -0.05, 0.12], [0.004, -0.09, 0.1], [-0.01, -0.06, 0.08], [0, -0.012, 0.085]], 0.0022, 24, 5));
  const g = k.build('flashlight'), l = new THREE.Mesh(new THREE.CircleGeometry(0.0285, 28), lens); l.rotation.y = PI; l.position.z = -0.1335; l.userData.keep = true; g.add(l); g.userData.lens = lens; return g;
}

/** A diver, facing -Z. Seated: one hand to the helmet as if holding a phone, seat height 0.45 m. `stand`: upright, arms hanging, boots at y = 0. `clean`: Nell's suit. Every visor is solid and dark, so nobody can tell whether a suit is empty. */
export function buildDiver(tex, { stand = false, clean = false } = {}) {
  const m = suitMats(tex, !clean), g = new THREE.Group(); g.name = 'pryce'; const k = new Kit();
  const siltM = surf(tex.silt, { color: 0x5e574a, rough: 0.95, scale: 1.6, bump: 0.8, grime: 0 });
  k.add(m.cloth, lathe([[0.17, 0], [0.205, 0.08], [0.2, 0.24], [0.235, 0.42], [0.225, 0.54], [0.15, 0.62]], 32, 36), [0, 0.5, 0], [0.1, 0, 0], [1.1, 1, 0.85]);
  k.add(m.plate, box(0.36, 0.26, 0.13, 0.05, 5), [0, 0.92, -0.14], [0.1, 0, 0]); k.add(m.dark, box(0.4, 0.05, 0.3, 0.02, 3), [0, 0.62, 0.02]); k.add(m.amber, cyl(0.012, 0.012, 0.01, 14), [0.1, 0.96, -0.208], [PI / 2 + 0.1, 0, 0]);
  k.add(m.plate, box(0.34, 0.5, 0.18, 0.07, 5), [0, 0.86, 0.24], [0.1, 0, 0]); for (const s of [-1, 1]) k.add(m.steel, cap(0.06, 0.36, 16), [s * 0.09, 0.86, 0.36], [0.1, 0, 0]);
  k.at([0, 1.23, 0.035], [0.2, 0.05, 0.09], () => { // Helmet, bowed slightly
    k.add(m.steel, tor(0.165, 0.026, 40, 12), [0, -0.08, 0], [PI / 2, 0, 0]); k.add(m.plate, sph(0.2, 40, 28, 0, PI * 2, 0, PI * 0.78), [0, 0.09, 0], [0.55, 0, 0]);
    k.add(m.steel, tor(0.142, 0.017, 40, 10), [0, 0.085, -0.142], [-0.1, 0, 0]); k.add(clean ? surf(tex.rubber, { color: 0x06080a, rough: 0.07, bump: 0, grime: 0.12 }) : surf(tex.rubber, { color: 0x050607, rough: 0.2, bump: 0.05, grime: 0.12 }), sph(0.141, 32, 20), [0, 0.085, -0.112], null, [1, 1, 0.74]);
    k.add(m.dark, box(0.05, 0.05, 0.09, 0.012, 3), [0.19, 0.16, -0.06]); k.add(m.amber, cyl(0.019, 0.019, 0.012, 16), [0.19, 0.16, -0.108], [PI / 2, 0, 0]);
  });
  const limb = (a, b, r0, r1, mt, folds = 7) => { const d = V(...b).sub(V(...a)), L = d.length(), q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()); k.add(mt, sleeve(r0, r1, L, folds, 0.009), a, q); };
  if (stand) {
    for (const s of [-1, 1]) { limb([s * 0.1, 0.56, 0.01], [s * 0.125, 0.09, -0.04], 0.1, 0.08, m.cloth); k.add(m.dark, sph(0.084, 20, 14), [s * 0.125, 0.08, -0.045]); k.add(m.plate, box(0.1, 0.13, 0.05, 0.02, 3), [s * 0.125, 0.08, -0.12]); limb([s * 0.125, 0.07, -0.04], [s * 0.13, -0.32, 0.03], 0.078, 0.064, m.cloth, 6); k.add(m.steel, tor(0.068, 0.012, 28, 8), [s * 0.13, -0.32, 0.03], [PI / 2, 0, 0]); k.add(m.rubber, box(0.115, 0.1, 0.27, 0.04, 4), [s * 0.13, -0.395, -0.02]);
      k.add(m.dark, sph(0.095, 20, 14), [s * 0.235, 1.05, 0.03]); limb([s * 0.245, 1.04, 0.03], [s * 0.32, 0.75, 0.045], 0.076, 0.062, m.cloth, 6); k.add(m.dark, sph(0.066, 18, 12), [s * 0.32, 0.75, 0.045]); limb([s * 0.32, 0.75, 0.045], [s * 0.315, 0.49, -0.03], 0.06, 0.046, m.cloth, 6); }
  } else {
  for (const s of [-1, 1]) { // Legs together, neat
    limb([s * 0.1, 0.55, 0], [s * 0.115, 0.53, -0.46], 0.1, 0.078, m.cloth); k.add(m.dark, sph(0.085, 20, 14), [s * 0.115, 0.53, -0.47]); k.add(m.plate, box(0.1, 0.12, 0.05, 0.02, 3), [s * 0.115, 0.52, -0.55], [0.3, 0, 0]);
    limb([s * 0.115, 0.52, -0.47], [s * 0.115, 0.13, -0.5], 0.077, 0.062, m.cloth, 6); k.add(m.rubber, box(0.115, 0.1, 0.27, 0.04, 4), [s * 0.115, 0.055, -0.55]); k.add(m.steel, tor(0.068, 0.012, 28, 8), [s * 0.115, 0.14, -0.5], [PI / 2, 0, 0]);
    k.add(m.dark, sph(0.095, 20, 14), [s * 0.235, 1.05, 0.03]);
  }
  limb([-0.24, 1.04, 0.03], [-0.29, 0.76, -0.06], 0.076, 0.062, m.cloth, 6); k.add(m.dark, sph(0.066, 18, 12), [-0.29, 0.76, -0.06]); limb([-0.29, 0.76, -0.06], [-0.14, 0.65, -0.27], 0.06, 0.045, m.cloth, 6);
  limb([0.24, 1.04, 0.03], [0.4, 0.88, -0.17], 0.076, 0.062, m.cloth, 6); k.add(m.dark, sph(0.066, 18, 12), [0.4, 0.88, -0.17]); limb([0.4, 0.88, -0.17], [0.285, 1.19, -0.075], 0.06, 0.045, m.cloth, 6);
  }
  // Silt settled on every upward surface.
  if (!clean) { k.add(siltM, sph(0.13, 24, 14), [-0.02, 1.47, 0.07], null, [1.15, 0.3, 1.1]); k.add(siltM, sph(0.1, 20, 12), [-0.24, 1.125, 0.03], null, [1, 0.32, 1]); k.add(siltM, sph(0.1, 20, 12), [0.23, 1.125, 0.03], null, [1, 0.32, 1]); if (!stand) k.add(siltM, sph(0.13, 24, 12), [0, 0.62, -0.27], null, [1.5, 0.28, 1.7]); }
  g.add(k.build());
  const L = buildHand(m, 1), R = buildHand(m, -1); L.position.set(-0.13, 0.645, -0.29); L.rotation.set(-0.15, -0.5, 0); L.userData.pose(0.25); R.position.set(0.28, 1.2, -0.075); R.rotation.set(PI / 2 - 0.12, PI / 2 + 0.25, 0.16, 'YXZ'); R.userData.pose(0.2, 0.2, 0.15); g.add(L, R);
  if (stand) for (const [h, q] of [[L, -1], [R, 1]]) { h.position.set(q * 0.315, 0.475, -0.035); h.rotation.set(-PI / 2 + 0.25, 0, q * 1.35, 'YXZ'); h.userData.pose(0.35); }
  const f = flatten(g); f.name = 'diver'; if (stand) f.children.forEach((c) => c.geometry.translate(0, 0.445, 0)); f.userData.amber = m.amber; return f;
}

// ---- First person -------------------------------------------------------
const UA = 0.3, FA = 0.27, A = V(0, 0, 0), B = V(0, 0, 0), C = V(0, 0, 0), D = V(0, 0, 0), FWD = V(0, 0, -1);
const mq = new THREE.Matrix4(), UP = V(0, 1, 0);
function aim(o, from, to, up) { o.position.copy(from); mq.lookAt(from, to, up); o.quaternion.setFromRotationMatrix(mq); }
export class Arms {
  constructor(tex) {
    const m = (this.m = suitMats(tex)); this.root = new THREE.Group(); this.root.name = 'arms'; this.act = null; this.stroke = 0; this.t = 0; this.sway = new THREE.Vector2(); this.swim = 0; this.hold = 1;
    this.arms = [-1, 1].map((side) => { const up = upperArm(m), fo = forearm(m, side, side < 0), ha = buildHand(m, -side); this.root.add(up, fo, ha); return { side, up, fo, ha, p: V(side * 0.22, -0.3, -0.42), r: new THREE.Euler(0, 0, 0, 'YXZ'), curl: 0.35, spread: 0.3 }; });
    this.lamp = buildFlashlight(m); this.arms[1].ha.add(this.lamp); this.lamp.position.set(0.002, -0.03, -0.072); this.lamp.rotation.set(0.03, 0.03, 0);
    this.lampTip = new THREE.Object3D(); this.lampTip.position.z = -0.16; this.lamp.add(this.lampTip);
    // Wrist screen: depth and a level trace.
    this.cv = new OffscreenCanvas(256, 176); this.cx = this.cv.getContext('2d'); this.ct = new THREE.CanvasTexture(this.cv); this.ct.colorSpace = THREE.SRGBColorSpace; this.ct.generateMipmaps = false; this.ct.minFilter = THREE.LinearFilter; this.scrT = 9; this.trace = new Float32Array(64);
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.06, 0.042), new THREE.MeshBasicMaterial({ map: this.ct, color: new THREE.Color(1.1, 1.1, 1.1) })); scr.position.set(0, 0.0789, -0.15); scr.rotation.x = -PI / 2 + 0.05; scr.userData.keep = true; this.arms[0].fo.add(scr); this.scr = scr;
    this.root.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; o.frustumCulled = false; } });
  }
  play(name, dur = 2.2) { this.act = { name, t: 0, dur }; }
  /** Hit the dying lamp with the flat of the left hand, landing at exactly these times (seconds from now). */ knock(hits) { this.play('knock', hits.at(-1) + 0.85); this.act.hits = hits.map((t, i) => [t, hits.length > 2 && i === hits.length - 1 ? 1.25 : 0.85]); }
  screen(s) {
    const x = this.cx, w = 256, h = 176; x.fillStyle = '#080502'; x.fillRect(0, 0, w, h); x.fillStyle = '#ffb35c'; x.font = '600 20px sans-serif'; x.globalAlpha = 0.65; x.fillText('DEPTH', 16, 30); x.fillText('AMBIENT', 16, 108); x.globalAlpha = 1;
    x.font = '600 50px sans-serif'; x.fillText(Math.round(s.depth || 0).toLocaleString('en-US'), 14, 76); x.font = '600 30px sans-serif'; const a = s.ambient; x.fillText(a == null ? '- -' : `${Math.round(a)} dB`, 120, 109);
    this.trace.copyWithin(0, 1); const k = clamp((a ?? 0) / 62); this.trace[63] = (Math.random() - 0.5) * k; x.strokeStyle = '#ff9a3c'; x.lineWidth = 3; x.beginPath(); for (let i = 0; i < 64; i++) x.lineTo(16 + i * 3.6, 143 + this.trace[i] * 46); x.stroke(); this.ct.needsUpdate = true;
  }
  update(dt, s, env) {
    this.t += dt; const t = this.t, v = s.velocity, sp = v ? Math.hypot(v.x, v.y, v.z) : 0, moving = smooth(0.25, 1.4, sp); this.swim = damp(this.swim, moving, 2.5, dt); this.stroke += dt * (0.32 + 0.3 * this.swim);
    // The whole rig lags behind head turns, like something heavy in water.
    const yv = (s.yaw ?? 0) - (this.py ?? s.yaw ?? 0), pv = (s.pitch ?? 0) - (this.pp ?? s.pitch ?? 0); this.py = s.yaw ?? 0; this.pp = s.pitch ?? 0; const wrap = Math.atan2(Math.sin(yv), Math.cos(yv)), id = 1 / Math.max(dt, 1e-3);
    this.sway.x = damp(this.sway.x, clamp(wrap * id * 0.10, -0.2, 0.2), 4, dt); this.sway.y = damp(this.sway.y, clamp(pv * id * 0.10, -0.16, 0.16), 4, dt);
    this.root.rotation.set(-this.sway.y * 0.9, -this.sway.x * 0.9, this.sway.x * 0.35); const br = (s.breath ?? 0.5) - 0.5; this.root.position.set(this.sway.x * 0.05, br * 0.012 + Math.sin(t * 0.7) * 0.003, 0);
    const q = (this.stroke % 1), pull = smooth(0.1, 0.52, q) * (1 - smooth(0.62, 1, q)), reach = Math.sin(clamp(q / 0.22) * PI) * 0.5 + smooth(0.75, 1, q) * 0.5, tremble = (s.stress || 0) * 0.0028;
    const tr = (n) => tremble * (Math.sin(t * 23 + n * 7) + Math.sin(t * 31.7 + n * 3)); let act = 0, name = '';
    if (this.act) { this.act.t += dt; const a = this.act.t / this.act.dur; act = this.act.name === 'knock' ? smooth(0, 0.26, this.act.t) * (1 - smooth(this.act.dur - 0.5, this.act.dur, this.act.t)) : this.act.dur > 90 ? smooth(0, 1.4, this.act.t) : smooth(0, 0.28, a) * (1 - smooth(0.72, 1, a)); name = this.act.name; if (a >= 1) this.act = null; }
    for (const a of this.arms) {
      const L = a.side < 0, w = this.swim * (L ? 1 : 0.34), P = A, idle = Math.sin(t * 0.55 + a.side) * 0.007;
      if (L) { P.set(-0.215, -0.265 + idle, -0.4); a.tr = [0.32, -0.3, 0.32]; a.tc = 0.42; a.ts = 0.35; } else { P.set(0.19, -0.215 + idle * 0.6, -0.385); a.tr = [0.04, 0.05, -0.12]; a.tc = 0.86; a.ts = 0; }
      if (env?.seated && act === 0) { P.set(a.side * 0.345, -0.345 + idle * 0.3, -0.47); a.tr = [-0.12, a.side * -0.1, a.side * -0.5]; a.tc = 0.74; a.ts = 0; }
      if (L) { P.x += w * (0.02 * reach - 0.27 * pull); P.y += w * (0.09 * reach - 0.06 * pull + 0.02); P.z += w * (-0.17 * reach + 0.12 * pull); a.tr[0] -= w * 0.35 * reach; a.tr[1] += w * (0.55 * pull); a.tr[2] += w * (0.75 * pull); a.tc = lerp(a.tc, 0.14, w); }
      else { P.y += w * 0.035 * Math.sin(this.stroke * PI * 2); P.x += w * 0.04 * pull; P.z += w * -0.03 * reach; a.tr[0] += w * 0.05 * Math.sin(this.stroke * PI * 2); }
      if (act > 0) {
        if (name === 'touch' && L) { P.lerp(B.set(-0.04, -0.12, -0.55), act); a.tr = [lerp(a.tr[0], 0.15, act), lerp(a.tr[1], -0.15, act), lerp(a.tr[2], 0.1, act)]; a.tc = lerp(a.tc, 0.16, act); }
        if (name === 'gauge' && L) { P.lerp(B.set(-0.02, -0.13, -0.33), act); a.tr = [lerp(a.tr[0], 0.55, act), lerp(a.tr[1], -1.05, act), lerp(a.tr[2], 0.45, act)]; a.tc = lerp(a.tc, 0.6, act); }
        if (name === 'ear' && L) { P.lerp(B.set(-0.2, -0.05, -0.2), act); a.tr = [lerp(a.tr[0], 1.15, act), lerp(a.tr[1], -0.3, act), lerp(a.tr[2], -0.5, act)]; a.tc = lerp(a.tc, 0.35, act); }
        if (name === 'seal') { P.lerp(B.set(a.side * 0.13, -0.1, -0.24), act); a.tr = [lerp(a.tr[0], 0.9, act), lerp(a.tr[1], a.side * 0.3, act), lerp(a.tr[2], a.side * -0.4, act)]; a.tc = lerp(a.tc, 0.4, act); }
        if (name === 'knock') { // the lamp held across her, the flat of the other hand on its barrel
          if (L) { P.lerp(B.set(-0.15, -0.07, -0.36), act); a.tr = [lerp(a.tr[0], 0.5, act), lerp(a.tr[1], -0.55, act), lerp(a.tr[2], -0.75, act)]; a.tc = lerp(a.tc, 0.1, act); a.ts = 0.25; } else { P.lerp(B.set(0.085, -0.165, -0.34), act); a.tr = [lerp(a.tr[0], 0.22, act), lerp(a.tr[1], 0.75, act), lerp(a.tr[2], -0.1, act)]; } }
        if (name === 'wall' && L) { P.lerp(B.set(-0.33, -0.05, -0.42), act); a.tr = [lerp(a.tr[0], 1.1, act), lerp(a.tr[1], 0.4, act), lerp(a.tr[2], 0.6, act)]; a.tc = lerp(a.tc, 0.08, act); a.ts = 0.9; }
      }
      P.x += tr(a.side); P.y += tr(a.side + 2);
      const hr = name === 'knock' ? 20 : 9; a.p.x = damp(a.p.x, P.x, hr, dt); a.p.y = damp(a.p.y, P.y, hr, dt); a.p.z = damp(a.p.z, P.z, hr, dt); a.r.x = damp(a.r.x, a.tr[0], hr - 1, dt); a.r.y = damp(a.r.y, a.tr[1], hr - 1, dt); a.r.z = damp(a.r.z, a.tr[2], hr - 1, dt); a.curl = damp(a.curl, a.tc, 7, dt); a.spread = damp(a.spread, a.ts, 6, dt);
      a.ha.position.copy(a.p); a.ha.quaternion.setFromEuler(a.r);
      if (name === 'knock' && this.act) { let hit = 0, jolt = 0; for (const [at, f] of this.act.hits) { const u = this.act.t - at; if (u > -0.3 && u < 0.32) hit += u < 0 ? (u < -0.1 ? -0.3 * f * smooth(-0.3, -0.1, u) : lerp(-0.3 * f, 1, (u + 0.1) / 0.1)) : 1 - smooth(0.03, 0.32, u); if (u >= 0 && u < 0.4) jolt += f * Math.exp(-u * 13) * Math.cos(u * 42); } if (L) { a.ha.position.add(B.set(0.125, -0.085, -0.04).multiplyScalar(hit)); a.ha.rotateX(-0.25 * hit); } else { a.ha.position.add(B.set(0.016, -0.02, 0).multiplyScalar(jolt)); a.ha.rotateZ(-0.12 * jolt); a.ha.rotateX(-0.08 * jolt); } }
      // Two-bone reach from a shoulder just out of view.
      const hp = a.ha.position, sh = B.set(a.side * 0.24, -0.27, 0.1), d = C.copy(hp).sub(sh); let l = d.length(); const ml = (UA + FA) * 0.995; if (l > ml) { sh.addScaledVector(d.normalize(), l - ml); l = ml; d.multiplyScalar(ml); }
      const x = (UA * UA - FA * FA + l * l) / (2 * l), h = Math.sqrt(Math.max(0, UA * UA - x * x)); d.normalize(); D.set(a.side * 0.75, -1, 0.1); D.addScaledVector(d, -D.dot(d)).normalize();
      const el = sh.clone().addScaledVector(d, x).addScaledVector(D, h); const hu = V(0, 1, 0).applyQuaternion(a.ha.quaternion); aim(a.up, sh, el, UP); aim(a.fo, el, hp, hu);
      a.ha.userData.pose(L ? a.curl : [0.92, 0.96, 1, 1].map((q2) => q2 * a.curl / 0.86 * 0.8), a.spread, L ? a.curl * 0.8 : 0.75);
    }
    this.scrT += dt; if (this.scrT > 0.12) { this.scrT = 0; this.screen(s); }
  }
}
/** The inside edge of the helmet, always at the border of view. */
export function buildHelmetRim(tex) {
  const m = suitMats(tex), flat = (c, r, me) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: me }), k = new Kit(), r = 0.2, mr = flat(0x111315, 0.6, 0), ms = flat(0x4a4e52, 0.38, 0.9), md = flat(0x0c0d0f, 0.8, 0);
  // Oval opening: sized in update() to the screen shape.
  k.add(mr, tor(r, 0.013, 96, 12), [0, 0, 0]); k.add(ms, tor(r + 0.021, 0.012, 96, 10), [0, 0, 0.012]); k.add(md, lathe([[r + 0.012, 0], [r + 0.06, 0.05], [r + 0.075, 0.13]], 72), null, [PI / 2, 0, 0]);
  for (let i = 0; i < 28; i++) { const a = ((i + 0.5) / 28) * PI * 2; k.add(ms, cyl(0.0035, 0.0035, 0.006, 6), [Math.cos(a) * (r + 0.02), Math.sin(a) * (r + 0.02), -0.001], [PI / 2, 0, 0]); }
  k.add(m.amber, box(0.012, 0.0022, 0.002, 0.0008), [0.05, -r + 0.003, -0.013]); k.add(m.amber, box(0.012, 0.0022, 0.002, 0.0008), [-0.05, -r + 0.003, -0.013]);
  const g = k.build('rim'); g.children.forEach((c) => { const p = c.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), l = Math.hypot(x, y), u = Math.abs(x / l), v = Math.abs(y / l), f = Math.pow(u ** 3.4 + v ** 3.4, -1 / 3.4); p.setXY(i, x * f, y * f); } }); g.traverse((o) => { o.castShadow = false; o.receiveShadow = false; o.frustumCulled = false; }); return g;
}
