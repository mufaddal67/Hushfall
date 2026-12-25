// The shelter Danny's crew worked from: a steel room bolted into the rock, eleven years empty.
// Joan hid here. Three drawings down the left, his headset on the right, one way out ahead.
import * as THREE from 'three';
import { Kit, box, cyl, sph, tor, lathe, tube, V, glow } from './kit.js';
import { surf } from './surface.js';
import { rng, lerp, smooth, damp } from './noise.js';
import { ground } from './props.js';
import { suitMats } from './suit.js';
import { Hand, ROOM_DRAWINGS, decal, onPanel } from './drawings.js';

const PI = Math.PI, CZ = -475.4;
export const DOOR_Z = -480.5;
/** A lamp in a wire cage on a short arm. */
export function cagedLamp(k, steel) { k.add(steel, tube([[0, 0, -0.12], [0, 0.05, 0.05], [0, 0.02, 0.16]], 0.014, 8, 6)); k.add(steel, lathe([[0.075, -0.02], [0.05, 0.05], [0.02, 0.07], [0, 0.07]], 18), [0, 0, 0.16]); for (let i = 0; i < 4; i++) { const a = i * PI / 2; k.add(steel, tube([[Math.cos(a) * 0.06, 0, Math.sin(a) * 0.06], [Math.cos(a) * 0.055, -0.08, Math.sin(a) * 0.055], [0, -0.125, 0]], 0.004, 6, 4), [0, 0, 0.16]); } }

export function shelter(tex) {
  const g = new THREE.Group(); g.name = 'room'; const y0 = ground(0, CZ) - 0.03, r = rng(1108); g.position.set(0, y0, CZ);
  const rust = surf(tex.metal, { color: 0x5b4334, rough: 0.82, metal: 0.25, scale: 1.1, bump: 1, wear: 0.3, wearColor: 0x8a5a34, grime: 0.65, grimeColor: 0x2c1c12 }), wall = surf(tex.metal, { color: 0x474a3d, rough: 0.78, metal: 0.1, scale: 0.7, bump: 0.6, wear: 0.45, wearColor: 0x6e432a, wearMetal: 0, grime: 0.6, grimeColor: 0x3a2417 }), deck = surf(tex.metal, { color: 0x3b3834, rough: 0.75, metal: 0.4, scale: 1.6, bump: 0.9, wear: 0.25, wearColor: 0x7c4f30, grime: 0.7, grimeColor: 0x57503f }), dark = surf(tex.rubber, { color: 0x15171a, rough: 0.3, scale: 5, bump: 0.2, grime: 0.35 }), china = surf(tex.rubber, { color: 0xb9b4a4, rough: 0.4, scale: 6, bump: 0.1, grime: 0.45 });
  const k = new Kit(), B = (m, x, y, z, w, h, d, q = 0.02, rot) => k.add(m, box(w, h, d, q, 2), [x, y, z], rot);
  // Deck plates, not quite level any more, and hoops against the rock.
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) B(deck, s * 0.92, 0.015 + 0.012 * r(), 5.6 - i * 1.98, 1.83, 0.04, 1.96, 0.012, [(r() - 0.5) * 0.02, 0, (r() - 0.5) * 0.02]);
  for (const z of [6.4, 3.4, 0.4, -2.6]) { const q = z > 6 ? 0.82 : 1; k.add(rust, tube([[-3.75 * q, -0.4, 0], [-3.7 * q, 1.8, 0], [-3.1 * q, 3.1 * q, 0], [0, 3.72 * q, 0], [3.1 * q, 3.1 * q, 0], [3.7 * q, 1.8, 0], [3.75 * q, -0.4, 0]], 0.085, 34, 7), [0, 0, z]); }
  k.add(rust, tube([[-1.4, 3.5, 6.5], [-1.45, 3.42, 1], [-1.35, 3.5, -4.9]], 0.05, 16, 7)); k.add(dark, tube([[-1.1, 3.55, 6.5], [-1.0, 3.1, 4.6], [-1.05, 3.5, 2.4], [-0.9, 2.9, 0], [-1.05, 3.5, -4.9]], 0.018, 24, 5));
  // The way in: a round frame with its hatch hanging open.
  k.add(rust, tor(1.42, 0.13, 40, 9), [0, 1.35, 8.6]); k.at([1.5, 1.35, 8.4], [0, -1.15, 0], () => { k.add(wall, cyl(1.25, 1.25, 0.12, 32), [1.2, 0, 0], [PI / 2, 0, 0]); k.add(rust, tor(0.3, 0.03, 26, 7), [1.2, 0, 0.12]); for (let i = 0; i < 3; i++) k.add(rust, cyl(0.018, 0.018, 0.6, 6), [1.2, 0, 0.12], [0, 0, i * PI / 3]); });
  // Desk against the right wall, where the operator sat with his back to the room.
  const DX = 2.25, DZ = -0.5, at = (x, y, z) => V(DX - z, y, DZ + x); // desk space: x along it, -z toward the wall
  k.at([DX, 0, DZ], [0, -PI / 2, 0], () => {
    B(wall, 0, 0.74, -0.55, 2.1, 0.05, 0.8, 0.012); for (const s of [-1, 1]) { B(wall, s * 0.8, 0.37, -0.55, 0.44, 0.7, 0.72, 0.012); for (let i = 0; i < 3; i++) { const out = s > 0 && i === 1 ? 0.14 : 0; B(rust, s * 0.8, 0.15 + i * 0.22, -0.18 + out, 0.38, 0.19, 0.03, 0.006); k.add(dark, box(0.12, 0.02, 0.02, 0.006), [s * 0.8, 0.16 + i * 0.22, -0.155 + out]); } }
    for (const [x, y, z, ry, h] of [[-0.55, 1.02, -0.78, 0.3, 0.32], [0.05, 1.05, -0.82, 0, 0.38]]) k.at([x, y, z], [0, ry, 0], () => { k.add(wall, box(h * 1.4, h * 1.2, 0.34, 0.03, 3), [0, 0, -0.08]); k.add(dark, box(h * 1.12, h * 0.9, 0.03, 0.03, 3), [0, 0.02, 0.09]); for (let i = 0; i < 4; i++) k.add(dark, cyl(0.012, 0.012, 0.02, 8), [h * (0.2 + i * 0.12), -h * 0.52, 0.1], [PI / 2, 0, 0]); });
    k.at([0.66, 0.77, -0.7], [0, -0.35, 0], () => { k.add(wall, box(0.5, 0.42, 0.34, 0.02, 2), [0, 0.21, 0]); k.add(dark, box(0.42, 0.13, 0.02, 0.01), [0, 0.31, 0.172]); for (let i = 0; i < 5; i++) k.add(dark, cyl(0.024, 0.026, 0.03, 12), [-0.17 + i * 0.085, 0.12, 0.18], [PI / 2, 0, 0]); }); // the radio
    k.add(china, lathe([[0, 0.004], [0.038, 0.004], [0.042, 0.02], [0.042, 0.098], [0.0375, 0.098], [0.036, 0.02], [0, 0.016]], 26), [-0.42, 0.767, -0.27]); k.add(china, tor(0.026, 0.0065, 18, 7, PI), [-0.461, 0.818, -0.27], [0, 0, PI / 2]);
    for (let i = 0; i < 4; i++) B(china, -0.05 + i * 0.006, 0.77 + i * 0.006, -0.42, 0.21, 0.004, 0.29, 0.001, [0, 0.12 * (i - 2), 0]);
    k.at([0.35, 0, 0.55], [0, 2.4, 0], () => { B(dark, 0, 0.47, 0, 0.44, 0.07, 0.42, 0.03); B(dark, 0, 0.85, 0.21, 0.4, 0.46, 0.05, 0.03, [0.13, 0, 0]); k.add(rust, cyl(0.03, 0.03, 0.4, 10), [0, 0.25, 0]); for (let i = 0; i < 5; i++) { const a = i * 1.2566; k.add(rust, tube([[0, 0.09, 0], [Math.cos(a) * 0.28, 0.03, Math.sin(a) * 0.28]], 0.02, 5, 5)); } });
  });
  // Lockers, one still open.
  for (let i = 0; i < 4; i++) { const z = 4.7 - i * 0.62; B(wall, 2.95, 0.98, z, 0.5, 1.92, 0.58, 0.015); if (i !== 2) B(wall, 2.69, 0.98, z, 0.02, 1.8, 0.52, 0.006); else { B(dark, 2.695, 0.98, z, 0.012, 1.78, 0.5, 0.004); k.at([2.69, 0.98, z + 0.26], [0, -1.2, 0], () => B(wall, -0.01, 0, -0.26, 0.02, 1.8, 0.52, 0.006)); } for (let q = 0; q < 3; q++) B(dark, 2.676, 1.6 - q * 0.05, z, 0.008, 0.012, 0.28, 0.002); }
  // Far wall and the frame of its door.
  const WZ = DOOR_Z - CZ; for (const s of [-1, 1]) { B(wall, s * 2.6, 1.9, WZ, 3.6, 4.6, 0.14, 0.02); for (let i = 0; i < 3; i++) B(rust, s * (1.25 + i * 1.05), 1.9, WZ + 0.09, 0.09, 4.4, 0.07, 0.01); B(rust, s * 0.83, 1.2, WZ + 0.06, 0.14, 2.5, 0.3, 0.02); } B(wall, 0, 3.35, WZ, 1.8, 1.8, 0.14, 0.02); B(rust, 0, 2.43, WZ + 0.06, 1.8, 0.14, 0.3, 0.02); B(rust, 0.9, 2.62, WZ + 0.13, 3.4, 0.07, 0.07, 0.01);
  // The three panels, each turned a little toward the way in, with a lamp over it.
  const PAN = [[-2.72, 2.7], [-2.86, 0.0], [-2.6, -2.7]], RY = PI / 2 - 0.42, H0 = 1.52, spots = [];
  for (const [x, z] of PAN) k.at([x, 0, z], [0, RY, 0], () => { B(wall, 0, H0, 0, 2.05, 1.5, 0.05, 0.015); for (const s of [-1, 1]) { B(rust, s * 0.95, H0 - 0.1, -0.06, 0.07, 3.1, 0.07, 0.01); for (const q of [-1, 1]) k.add(rust, sph(0.022, 8, 6), [s * 0.97, H0 + q * 0.68, 0.03]); } k.at([0, H0 + 0.94, 0.1], null, () => cagedLamp(k, rust)); });
  const main = k.build('room_steel'); g.add(main);
  const sheets = ROOM_DRAWINGS.map((fn, i) => { const h = fn(), [x, z] = PAN[i], d = decal(h.texture(), 1.9, 1.1875, 1, 1, 0.05); d.position.set(x + Math.sin(RY) * 0.034, H0, z + Math.cos(RY) * 0.034); d.rotation.y = RY; d.name = 'sheet'; g.add(d);
    const bulb = new THREE.Mesh(sph(0.034, 14, 10), new THREE.MeshBasicMaterial({ toneMapped: false })); bulb.position.set(x + Math.sin(RY) * 0.26, H0 + 0.9, z + Math.cos(RY) * 0.26); g.add(bulb); spots.push({ level: 0, target: 0, bulb, seed: i * 2.3, p: V(x + Math.sin(RY) * 0.75, y0 + H0 + 0.62, CZ + z + Math.cos(RY) * 0.75) }); return h; });
  // The door itself, on its rail.
  const door = (() => { const q = new Kit(); q.add(wall, box(1.6, 2.36, 0.1, 0.02, 2), [0, 1.2, 0]); for (const y of [0.35, 1.2, 2.05]) q.add(rust, box(1.6, 0.1, 0.05, 0.01), [0, y, 0.07]); q.add(rust, tor(0.2, 0.024, 26, 7), [0, 1.45, 0.16]); for (let i = 0; i < 3; i++) q.add(rust, cyl(0.014, 0.014, 0.4, 6), [0, 1.45, 0.16], [0, 0, i * PI / 3]); q.add(rust, cyl(0.03, 0.03, 0.12, 8), [0, 1.45, 0.1], [PI / 2, 0, 0]); const d = q.build('room_door'); d.position.z = WZ + 0.13; g.add(d); return d; })();
  // The one thing nobody else would have kept.
  const sm = suitMats(tex), hk = new Kit(), pl = surf(tex.rubber, { color: 0x121314, rough: 0.35, scale: 10, bump: 0.3, grime: 0.2 }), foam = surf(tex.rubber, { color: 0x2b2624, rough: 0.95, scale: 14, bump: 1, grime: 0.2 });
  hk.add(pl, tor(0.088, 0.0075, 40, 10, PI), [0, 0.085, 0], null, [1, 1.05, 2.6]); for (const q of [-1, 1]) { hk.add(sm.steel, box(0.006, 0.05, 0.012, 0.002), [q * 0.088, 0.07, 0]); hk.add(pl, cyl(0.036, 0.04, 0.022, 26), [q * 0.09, 0.042, 0], [0, 0, PI / 2]); hk.add(foam, tor(0.027, 0.0115, 26, 9), [q * 0.074, 0.042, 0], [0, PI / 2, 0]); } hk.add(pl, tube([[-0.1, 0.03, 0], [-0.11, 0.0, -0.05], [-0.075, -0.012, -0.1], [-0.03, -0.01, -0.118]], 0.0035, 14, 5)); hk.add(foam, sph(0.011, 12, 8), [-0.026, -0.01, -0.119]); hk.add(pl, tube([[0.1, 0.02, 0], [0.13, -0.02, 0.03], [0.2, -0.045, 0.0], [0.24, -0.045, 0.1], [0.14, -0.045, 0.16]], 0.003, 24, 5));
  const headset = hk.build('headset'); { const p = at(0.05, 0.815, -0.2); headset.position.copy(p); headset.rotation.set(-0.22, -PI / 2 - 0.35, 0, 'YXZ'); headset.scale.setScalar(1.35);
    const t = new Hand(256, 64, 12, { col: '#15120e', w: 9, passes: 1, wob: 1.2, alpha: 1 }); t.x.fillStyle = '#d8d2bd'; t.x.fillRect(0, 0, 256, 64); for (let i = 0; i < 3; i++) t.text('DANNY', 0.42, 0.83, 0.75); const tag = decal(t.texture(), 0.092, 0.023, 1, 1, 0.25); tag.position.set(0, 0.172, 0.022); tag.rotation.x = -0.5; headset.add(tag); }
  g.add(headset); const led = new THREE.Mesh(sph(0.012, 8, 6), glow(0xff7a20, 4)); led.position.copy(at(0.84, 0.9, -0.5)); g.add(led);

  const W = (p) => V(p.x, y0 + p.y, CZ + p.z), solids = []; const post = (x, z, q, h) => solids.push({ x, z: CZ + z, r: q, y0: y0 - 9, y1: y0 + h });
  for (const x of [-0.8, 0, 0.8]) { const p = at(x, 0, -0.6); post(p.x, p.z, 0.5, 1.25); } { const p = at(0.35, 0, 0.55); post(p.x, p.z, 0.26, 0.9); } for (let i = 0; i < 4; i++) post(2.98, 4.7 - i * 0.62, 0.34, 1.9); for (const [x, z] of PAN) for (const s of [-0.7, 0, 0.7]) post(x + Math.cos(RY) * s - 0.1, z - Math.sin(RY) * s, 0.16, 2.2);
  let open = 0, to = 0, t0 = 0; const st = {
    headset, mug: W(at(-0.42, 0.82, -0.27)), headsetPos: W(at(0.05, 0.9, -0.2)), lampPos: W(at(0.84, 0.95, -0.4)), drawings: PAN.map(([x, z]) => V(x + Math.sin(RY) * 0.05, y0 + H0, CZ + z + Math.cos(RY) * 0.05)), sheets, panel: (i) => onPanel(sheets[i]), spots, solids,
    /** How shut in it is, 1 to 0; and how far the far door has gone, 0 to 1. */ get power() { return 0.55 * (1 - open); }, get open() { return open; },
    /** Light drawing n (1 to 3); the ones before it stay on, low. */ light(n) { spots.forEach((s, i) => { s.target = i === n - 1 ? 1 : i < n - 1 ? 0.3 : 0; }); },
    unbar(now) { to = 1; if (now) { open = 1; st.light(4); } }, reset() { open = to = t0 = 0; headset.visible = true; for (const s of spots) s.level = s.target = 0; door.position.x = 0; },
    update(dt, t) {
      if (to && open < 1) { t0 += dt; const grab = Math.sin(t0 * 5.3) * Math.sin(t0 * 2.1); open = Math.min(1, open + dt * 0.24 * (grab > 0.45 ? 0.1 : 1)); } door.position.x = 1.72 * open + (to && open < 1 ? Math.sin(t * 61) * 0.004 : 0);
      for (const s of spots) { s.level = damp(s.level, s.target, s.target > s.level ? 2.2 : 0.8, dt); const b = s.level * (0.9 + 0.1 * Math.sin(t * 3 + s.seed) * Math.sin(t * 7.7)) * (s.target === 1 && s.level < 0.9 && Math.sin(t * 40) > 0.3 ? 0.3 : 1); s.now = b; s.bulb.material.color.setRGB(0.03 + 6 * b, 0.02 + 3.6 * b, 0.012 + 1.5 * b); }
    } }; g.userData = st; return g;
}
