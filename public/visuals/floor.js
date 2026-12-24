// The Floor: everything down here once made a noise. It lies half sunk, leaning
// toward the middle, with small amber lights between. The pale grass is not grass.
import * as THREE from 'three';
import { Kit, box, cyl, sph, tor, cap, lathe, tube, V, glow, displace } from './kit.js';
import { surf } from './surface.js';
import { rng, noise3, lerp, damp, smooth } from './noise.js';
import { PLAIN_Y, groundAt } from './layout.js';
import { instance, place, byZ } from './props.js';

const PI = Math.PI, Y = PLAIN_Y, C = V(0, Y, -576.5);
/** Where each thing lies. r = how far to stay away. */
export const THINGS = { bell: [2.9, -508, 1.0], helmet: [-2.5, -523, 0.5], piano: [2.8, -539, 1.05], plane: [-9.2, -553, 0], danny: [0, -576.5, 0.55] };
/** Yaw that turns a thing's -Z toward the centre. */
const inward = (x, z) => Math.atan2(-(C.x - x), -(C.z - z));

/** One long soft arm: 2 m tall, thin, with fingers folded at the tip. */
export function armKit(m, fingers = 3) {
  const k = new Kit(); k.add(m, tube([[0, -0.35, 0], [0.03, 0.4, 0.02], [-0.02, 1.0, 0], [0.02, 1.62, 0.01]], (t) => 0.036 - 0.021 * t + 0.009 * Math.exp(-((t - 0.52) ** 2) * 160) + 0.007 * Math.exp(-((t - 0.97) ** 2) * 300), 11, 6));
  for (let i = 0; i < fingers; i++) { const a = (i / fingers) * PI * 2 + 0.4, c = Math.cos(a), s = Math.sin(a); k.add(m, tube([[0.02 + c * 0.008, 1.58, 0.01 + s * 0.008], [0.02 + c * 0.035, 1.76, 0.01 + s * 0.035], [0.02 + c * 0.012, 2.0 + (i % 2) * 0.07, 0.01 + s * 0.012]], (t) => 0.0095 * (1 - t * 0.8), 4, 4)); }
  return k;
}
export const armSkin = (tex, o = {}) => surf(tex.flesh, { color: 0xc9bcae, rough: 0.42, scale: 2.4, bump: 0.5, grime: 0.12, tint: 0xf3dcd0, emit: '{ float fr = pow( 1. - abs( dot( normalize( vViewPosition ), normal ) ), 2.5 ); totalEmissiveRadiance += vec3(.012,.013,.014) * fr; }', ...o });

export function floor(tex) {
  const g = new THREE.Group(); g.name = 'floor_things'; const r = rng(909), solids = [], amber = glow(0xff7d1c, 5);
  const bronze = surf(tex.metal, { color: 0x7d6233, rough: 0.42, metal: 0.8, scale: 1.6, bump: 0.5, wear: 0.35, wearColor: 0xc39a55, grime: 0.55, grimeColor: 0x3f5a4c }), iron = surf(tex.metal, { color: 0x3b332c, rough: 0.8, metal: 0.3, scale: 1.2, bump: 1, wear: 0.2, wearColor: 0x6b4a34, grime: 0.6 }), wood = surf(tex.rock, { color: 0x4a3322, rough: 0.6, scale: 0.8, bump: 0.45, grime: 0.45, tint: 0xc9a27c }), ivory = surf(tex.rubber, { color: 0xcfc6ae, rough: 0.35, scale: 6, bump: 0.15, grime: 0.18 }), black = surf(tex.rubber, { color: 0x101113, rough: 0.35, scale: 5, bump: 0.2, grime: 0.15 }), alu = surf(tex.metal, { color: 0x8f979a, rough: 0.42, metal: 0.65, scale: 0.55, bump: 0.45, wear: 0.4, grime: 0.6, side: THREE.DoubleSide }), canvas = surf(tex.weave, { color: 0x6d6148, rough: 0.95, scale: 3, bump: 1, grime: 0.5 }), lacquer = surf(tex.rubber, { color: 0x2a1710, rough: 0.32, scale: 1.2, bump: 0.35, wear: 0.4, wearColor: 0x7a5a3c, wearMetal: 0, grime: 0.45 }), silt = surf(tex.silt, { color: 0x5e574a, rough: 0.95, scale: 1.3, bump: 0.8, grime: 0 }), still = armSkin(tex);
  const spot = (name, tilt, sink, build, sc = 1) => { const [x, z, rad] = THINGS[name] || name, o = new THREE.Group(), ry = inward(x, z); o.position.set(x, Y - sink, z); o.rotation.set(-tilt, ry, 0, 'YXZ'); o.scale.setScalar(sc); const k = new Kit(); build(k, o); o.add(k.build('floor_' + (THINGS[name] ? name : 'extra'))); g.add(o); if (rad) solids.push({ x, z, r: rad, y0: Y - 9, y1: Y + 1.6 }); return o; };
  const drift = (k, x, z, w, h) => k.add(silt, displace(sph(1, 22, 10, 0, PI * 2, 0, PI / 2), (p) => noise3(p.x * 2 + x, p.y * 2, p.z * 2 + z) * 0.12), [x, -0.14, z], null, [w, h + 0.1, w]);

  // Ship's bell in the stump of its belfry.
  const swing = new THREE.Group(); const bell = spot('bell', 0.16, 0.12, (k) => {
    for (const s of [-1, 1]) { k.add(wood, box(0.16, 2.3, 0.18, 0.02, 2), [s * 0.72, 0.8, 0], [0, 0, s * 0.04]); k.add(wood, box(0.12, 1.1, 0.12, 0.02, 2), [s * 0.72, 0.35, 0.38], [-0.7, 0, 0]); k.add(iron, tor(0.12, 0.018, 20, 7), [s * 0.71, 1.5, 0], [PI / 2, 0, 0]); } k.add(wood, box(1.9, 0.17, 0.22, 0.03, 2), [0, 1.93, 0]); k.add(iron, tor(0.07, 0.018, 20, 8), [0, 1.82, 0]);
    k.add(iron, tube([[0.82, 1.9, 0.1], [1.2, 1.2, 0.5], [1.0, 0.2, 0.9], [1.6, 0.13, 1.4]], 0.018, 24, 6)); drift(k, 0.1, 0.2, 1.5, 0.3);
  }); swing.position.set(0, 1.76, 0); { const k = new Kit(); k.add(bronze, lathe([[0, 0], [0.09, -0.005], [0.2, -0.05], [0.25, -0.16], [0.27, -0.36], [0.33, -0.56], [0.43, -0.7], [0.445, -0.75], [0.4, -0.75], [0.3, -0.56], [0.22, -0.2], [0, -0.1]], 44, 30)); for (const [R, y] of [[0.262, -0.24], [0.3, -0.48], [0.4, -0.67]]) k.add(bronze, tor(R, 0.011, 44, 6), [0, y, 0], [PI / 2, 0, 0]); k.add(bronze, tor(0.05, 0.018, 16, 7), [0, 0.03, 0]); k.add(iron, cyl(0.012, 0.012, 0.6, 7), [0.03, -0.4, 0]); k.add(iron, sph(0.06, 14, 10), [0.03, -0.72, 0]); k.add(iron, tube([[0.03, -0.75, 0], [0.05, -0.95, 0.03], [0.02, -1.1, 0.01]], 0.013, 8, 5)); swing.add(k.build()); } bell.add(swing);

  // Brass helmet on its collar, the canvas suit gone flat beneath it.
  spot('helmet', 0.2, 0.05, (k) => {
    drift(k, 0, 0.1, 0.75, 0.32); k.add(canvas, displace(sph(0.5, 26, 12), (p) => noise3(p.x * 4, p.y * 5, p.z * 4) * 0.08), [0, 0.28, 0.1], null, [1.15, 0.34, 1.0]); k.add(canvas, tube([[0.4, 0.3, 0], [0.75, 0.2, -0.2], [0.95, 0.12, -0.6]], (t) => 0.12 - t * 0.04, 16, 9, 0.6)); k.add(bronze, lathe([[0.33, 0], [0.34, 0.03], [0.27, 0.1], [0.2, 0.14], [0.2, 0.18]], 40, 14), [0, 0.4, 0]);
    for (let i = 0; i < 12; i++) { const a = (i / 12) * PI * 2; k.add(bronze, cyl(0.014, 0.014, 0.04, 6), [Math.cos(a) * 0.31, 0.45, Math.sin(a) * 0.31]); } k.add(bronze, tor(0.2, 0.022, 40, 8), [0, 0.57, 0], [PI / 2, 0, 0]); k.add(bronze, sph(0.225, 40, 26, 0, PI * 2, 0, PI * 0.78), [0, 0.76, 0]);
    // The front window faces the way the diver comes from.
    for (const [a, w] of [[0, 0.09], [1.35, 0.07], [-1.35, 0.07]]) k.at([Math.sin(a) * 0.2, 0.77, Math.cos(a) * 0.2], [0, a, 0], () => { k.add(bronze, tor(w, 0.02, 32, 8), [0, 0, 0.02]); k.add(black, cyl(w, w, 0.02, 28), [0, 0, 0.015], [PI / 2, 0, 0]); for (let i = -1; i < 2; i++) { k.add(bronze, cyl(0.005, 0.005, w * 1.9, 6), [i * w * 0.5, 0, 0.04]); if (a) k.add(bronze, cyl(0.005, 0.005, w * 1.9, 6), [0, i * w * 0.5, 0.04], [0, 0, PI / 2]); } }); k.add(bronze, tube([[-0.1, 0.92, -0.14], [-0.14, 1.03, -0.26], [-0.2, 0.7, -0.5], [-0.5, 0.2, -0.8]], 0.022, 20, 7));
  }, 1.25);

  // Upright piano, keys toward you.
  const key = new THREE.Group(); const piano = spot('piano', 0.17, 0.2, (k) => {
    k.add(lacquer, box(1.5, 1.3, 0.34, 0.03, 3), [0, 0.65, -0.16]); k.add(lacquer, box(1.56, 0.05, 0.42, 0.015, 2), [0, 1.32, -0.16]); k.add(lacquer, box(1.5, 0.09, 0.36, 0.02, 2), [0, 0.66, 0.16]); for (const s of [-1, 1]) { k.add(lacquer, box(0.09, 0.26, 0.36, 0.03, 2), [s * 0.705, 0.76, 0.16]); k.add(lacquer, box(0.09, 0.66, 0.1, 0.02, 2), [s * 0.68, 0.33, 0.28]); k.add(bronze, tube([[s * 0.45, 1.05, 0.03], [s * 0.45, 1.03, 0.12], [s * 0.45, 1.1, 0.14]], 0.009, 8, 6)); } k.add(lacquer, box(1.3, 0.03, 0.26, 0.01, 2), [0, 0.93, 0.05], [1.2, 0, 0]);
    k.add(black, box(1.3, 0.02, 0.2, 0.005, 1), [0, 0.705, 0.2]); const n = 44, w = 1.29 / n; for (let i = 0; i < n; i++) { if (i === 25 || (i * 13) % 17 === 3) continue; k.add(ivory, new THREE.BoxGeometry(w * 0.92, 0.028, 0.16), [(i - n / 2 + 0.5) * w, 0.727 - ((i * 29) % 11 === 4 ? 0.012 : 0), 0.235]); } for (let i = 0; i < n - 1; i++) if (![2, 6].includes(i % 7)) k.add(black, new THREE.BoxGeometry(w * 0.55, 0.026, 0.1), [(i - n / 2 + 1) * w, 0.75, 0.205]);
    for (const x of [-0.08, 0.08]) k.add(bronze, box(0.045, 0.02, 0.14, 0.008, 2), [x, 0.27, 0.1]); drift(k, -0.3, 0.1, 1.15, 0.34); drift(k, 0.7, -0.1, 0.7, 0.42);
  }); key.position.set((25 - 22 + 0.5) * (1.29 / 44), 0.727, 0.155); { const k = new Kit(); k.add(ivory, new THREE.BoxGeometry(0.027, 0.028, 0.16), [0, 0, 0.08]); key.add(k.build()); } piano.add(key);

  // The aircraft: whole, nose down, held.
  const nose = V(0, 0, 0);
  { const [x, z] = THINGS.plane, ry = inward(x, z) + 0.12; const o = new THREE.Group(), k = new Kit(); o.position.set(x, Y + 0.75, z); o.rotation.set(-0.1, ry, 0.2, 'YXZ');
    k.add(alu, lathe([[0, -5.2], [0.35, -5.1], [0.62, -4.6], [0.8, -3.6], [0.92, -2.2], [0.94, 0], [0.8, 2.4], [0.5, 4.8], [0.2, 6.2], [0, 6.35]], 34, 40), [0, 0.7, 0], [PI / 2, 0, 0], [0.94, 1, 1.12]);
    const wing = (sx, span, c0, c1, th, p, dih) => { const sh = new THREE.Shape(); sh.moveTo(0, -c0 * 0.4); sh.lineTo(span, -c1 * 0.3); sh.quadraticCurveTo(span + 0.45, c1 * 0.2, span, c1 * 0.7); sh.lineTo(0, c0 * 0.6); const q = new THREE.ExtrudeGeometry(sh, { depth: th, bevelEnabled: true, bevelSize: 0.05, bevelThickness: th * 0.5, bevelSegments: 2, curveSegments: 6 }); k.add(alu, q, p, [PI / 2, 0, dih], [sx, 1, 1]); };
    for (const s of [-1, 1]) { wing(s, 7.2, 2.4, 1.0, 0.13, [s * 0.5, 0.25, 0.3], s * 0.07); wing(s, 2.3, 1.1, 0.6, 0.06, [s * 0.15, 0.95, 5.4], 0); k.at([s * 2.5, 0.42, -0.9], null, () => { k.add(alu, lathe([[0.3, 0], [0.46, 0.12], [0.5, 0.6], [0.4, 1.5], [0.1, 2.3], [0, 2.3]], 26, 16), null, [PI / 2, 0, 0]); k.add(black, cyl(0.28, 0.28, 0.1, 20), [0, 0, 0.08], [PI / 2, 0, 0]); k.add(iron, lathe([[0, 0.2], [0.1, 0.12], [0.12, 0]], 16, 8), [0, 0, 0], [-PI / 2, 0, 0]); for (let i = 0; i < 3; i++) { const a = i * 2.094 + s * 0.4; k.add(iron, box(0.15, 1.15, 0.03, 0.012, 1), [Math.sin(a) * 0.62, Math.cos(a) * 0.62, -0.08], [0, 0.35, -a]); } }); wing(s, 1.35, 1.0, 0.7, 0.05, [s * 2.15, 0.95, 5.45], s * 1.45); }
    // Cockpit glass, cabin windows, door left open.
    for (const s of [-1, 1]) { k.at([s * 0.33, 1.36, -3.86], [-0.72, s * 0.5, 0], () => k.add(black, box(0.56, 0.4, 0.05, 0.03, 2))); k.at([s * 0.68, 1.2, -3.2], [0, s * 1.3, s * 0.0], () => k.add(black, box(0.5, 0.36, 0.05, 0.04, 2))); for (let i = 0; i < 5; i++) k.add(black, cyl(0.15, 0.15, 0.04, 18), [s * 0.865, 1.02, -1.7 + i * 0.85], [0, 0, PI / 2]); } k.add(black, box(0.03, 1.05, 0.62, 0.05, 2), [-0.83, 0.72, 2.75], [0, -0.09, 0]);
    // Arms round the nose like fingers round a phone.
    for (let i = 0; i < 9; i++) { const s = i % 2 ? 1 : -1, q = -4.55 + i * 0.36, R = 1.0 + (i % 3) * 0.02, pts = [[s * (2.4 + (i % 3) * 0.5), -1.5, q + 0.7], [s * 1.75, -0.1, q + 0.35]]; const end = lerp(2.0, 3.0, (i * 5 % 9) / 8); for (let u = 0; u <= 6; u++) { const a = -0.25 + (u / 6) * end; pts.push([s * Math.cos(a) * R * (0.9 + (q < -4 ? -0.12 : 0.04)), 0.74 + Math.sin(a) * R * (1.08 + (q < -4 ? -0.12 : 0)), q - u * 0.05]); } k.add(still, tube(pts, (t) => 0.085 * (1 - 0.82 * t) + 0.012 * Math.exp(-((t - 0.55) ** 2) * 300), 34, 8)); }
    o.add(k.build('floor_plane')); g.add(o); o.updateMatrixWorld(true); nose.set(0, 1.35, -3.7).applyMatrix4(o.matrixWorld); for (let i = -4; i <= 5; i += 1.5) { const p = V(0, 0, i).applyMatrix4(o.matrixWorld); solids.push({ x: p.x, z: p.z, r: 1.0, y0: Y - 9, y1: Y + 1.9 }); } for (const s of [-1, 1]) { const p = V(s * 2.5, 0, -0.4).applyMatrix4(o.matrixWorld); solids.push({ x: p.x, z: p.z, r: 0.6, y0: Y - 9, y1: Y + 1.3 }); }
  }
  // Farther off: a fog horn, a mast of loudspeakers, a gramophone, a bell buoy, an alarm siren, a tuba.
  spot([9.5, -521, 1.0], 0.3, 0.4, (k) => { k.add(iron, lathe([[0.2, 0], [0.22, 1.2], [0.34, 2.0], [0.75, 2.9], [1.35, 3.3], [1.38, 3.36], [1.3, 3.34], [0.7, 2.95], [0.28, 2.0], [0.15, 1.2]], 40, 32), [0, 0.6, 1.2], [-1.15, 0, 0]); k.add(iron, box(1.5, 1.2, 1.3, 0.05, 2), [0, 0.5, 1.4]); drift(k, 0, 1, 1.9, 0.5); });
  spot([-10, -532, 0.35], 0.34, 0.5, (k) => { k.add(iron, cyl(0.07, 0.11, 7, 12), [0, 3, 0]); for (let i = 0; i < 6; i++) { const a = i * 1.047; k.at([0, 5.4 + (i % 2) * 0.75, 0], [0, a, 0], () => { k.add(iron, lathe([[0.06, 0], [0.09, 0.3], [0.2, 0.6], [0.42, 0.8], [0.4, 0.8], [0.18, 0.62], [0.05, 0.3]], 24, 16), [0, 0, 0.1], [PI / 2, 0, 0]); }); } k.add(black, tube([[0.1, 6, 0], [0.5, 3, 0.3], [0.9, 0.3, 0.2], [2.6, 0.45, 1.2]], 0.025, 30, 5)); });
  spot([-4.6, -541, 0.5], 0.2, 0.08, (k) => { drift(k, 0, 0, 0.9, 0.25); k.add(wood, box(0.62, 0.34, 0.62, 0.02, 2), [0, 0.32, 0]); k.add(black, cyl(0.25, 0.25, 0.012, 36), [0, 0.51, 0]); k.add(bronze, lathe([[0.02, 0], [0.03, 0.25], [0.09, 0.5], [0.22, 0.72], [0.46, 0.86], [0.45, 0.88], [0.2, 0.74], [0.07, 0.5]], 32, 20), [0, 0.95, -0.12], [0.95, 0, 0]); k.add(bronze, tube([[0.16, 0.54, 0.05], [0.2, 0.62, -0.16], [0.06, 0.72, -0.28], [0, 0.95, -0.12]], 0.014, 18, 7)); }, 1.25);
  spot([6.8, -556, 1.2], 0.42, 0.7, (k) => { k.add(iron, cyl(1.1, 1.1, 1.1, 32), [0, 0.6, 0]); k.add(iron, tor(1.1, 0.06, 36, 7), [0, 1.1, 0], [PI / 2, 0, 0]); for (let i = 0; i < 4; i++) { const a = i * 1.571 + 0.4; k.add(iron, tube([[Math.cos(a) * 0.95, 1.1, Math.sin(a) * 0.95], [Math.cos(a) * 0.3, 3.1, Math.sin(a) * 0.3]], 0.04, 4, 7)); } k.add(iron, tor(0.55, 0.03, 26, 6), [0, 2.3, 0], [PI / 2, 0, 0]); k.add(bronze, lathe([[0, 0], [0.2, -0.04], [0.26, -0.3], [0.38, -0.5], [0.34, -0.5], [0, -0.2]], 28, 14), [0, 2.75, 0]); });
  spot([4.8, -566, 0.7], 0.28, 0.25, (k) => { k.add(bronze, tube([[0, 0.3, 0.4], [0.34, 0.6, 0.3], [0.3, 1.1, 0.2], [-0.1, 1.2, 0.15], [-0.3, 0.7, 0.2], [0, 0.25, 0.1], [0.2, 0.6, 0], [0.1, 1.2, -0.1]], (t) => 0.03 + 0.06 * t, 50, 10)); k.add(bronze, lathe([[0.09, 0], [0.12, 0.25], [0.26, 0.42], [0.44, 0.5], [0.42, 0.51], [0.2, 0.4], [0.07, 0.2]], 32, 18), [0.1, 1.2, -0.1]); drift(k, 0, 0.2, 0.8, 0.3); }, 1.1);
  spot([-5.4, -567, 0.5], 0.3, 0.3, (k) => { k.add(iron, cyl(0.05, 0.07, 2.4, 10), [0, 1, 0]); for (const s of [-1, 1]) k.add(iron, lathe([[0.13, 0], [0.15, 0.2], [0.36, 0.55], [0.34, 0.56], [0.1, 0.2]], 26, 12), [0, 2.2, s * 0.12], [s * PI / 2, 0, 0]); k.add(iron, cyl(0.2, 0.2, 0.26, 20), [0, 2.2, 0], [PI / 2, 0, 0]); });

  // Small amber lights: a trail, then a ring.
  const lights = []; for (let z = -499, i = 0; z > -569; z -= 5.2, i++) lights.push(V(Math.sin(z * 0.17) * 1.1 + (i % 2 ? 1.25 : -1.25), Y, z)); const trail = lights.length; lights.push(V(nose.x + 1.9, Y, nose.z + 0.9), V(nose.x + 1.5, Y, nose.z - 1.2)); for (let i = 0; i < 13; i++) { const a = (i / 13) * PI * 2 + 0.24; lights.push(V(C.x + Math.cos(a) * 1.75, Y, C.z + Math.sin(a) * 1.75)); }
  { const k = new Kit(); k.add(black, tube([[0, -0.1, 0], [0.01, 0.15, 0], [0, 0.34, -0.03]], 0.007, 5, 5)); k.add(black, cyl(0.02, 0.014, 0.05, 10), [0, 0.35, -0.03]); k.add(amber, sph(0.021, 12, 8), [0, 0.385, -0.03]); g.add(instance(k, lights.map((p, i) => place(p.x, p.y, p.z, i, i < trail ? 1 : 0.8)), 'floor_lights', false)); lights.forEach((p) => { p.y += 0.385; }); }

  // The arms. One shader bends them all.
  const U = { uLean: { value: 0 }, uLeanAt: { value: V(0, 0, 0) }, uRise: { value: 0 }, uClose: { value: 0 }, uYou: { value: V(0, 0, 0) } };
  const skin = armSkin(tex, { uniforms: U, vertPars: 'uniform float uLean, uRise, uClose; uniform vec3 uLeanAt, uYou;', vertex: `{ vec3 base = instanceMatrix[3].xyz; float ph = base.x * 1.7 + base.z * .93, h = clamp( position.y * .5, 0., 1.05 ), k = h * h, sc = dot( instanceMatrix[1].xyz, instanceMatrix[1].xyz ), own = fract( ph * 3.7 );
    vec3 w = vec3( 0. ); w.xz += k * .16 * vec2( sin( uTime * .55 + ph ), cos( uTime * .43 + ph * 1.3 ) ); w.xz += k * .28 * normalize( vec2( ${C.x.toFixed(1)}, ${C.z.toFixed(1)} ) - base.xz );
    vec2 to = uLeanAt.xz - base.xz; float d = length( to ); w.xz += to / max( d, .1 ) * k * uLean * 1.25 * smoothstep( 34., 3., d ) * ( .7 + .5 * own ); w.y -= k * uLean * .42 * smoothstep( 34., 3., d );
    float up = uRise * smoothstep( own * .5, own * .5 + .5, uRise ); w.y += max( position.y, 0. ) * up * ( 1.1 + 1.3 * own ); transformed.xz *= 1. + up * 1.1; w.xz += up * k * .35 * vec2( sin( uTime * .8 + ph * 2. ), cos( uTime * .7 + ph ) );
    vec2 ty = uYou.xz - base.xz; float dy = length( ty ), re = min( max( dy - 1.35 - own * .7, 0. ), 3.4 ) * uClose; w.xz += ty / max( dy, .1 ) * re * pow( h, 1.6 ); w.y -= re * k * ( .35 + .3 * own );
    transformed += transpose( mat3( instanceMatrix ) ) * w / sc; }` });
  const clear = [...Object.values(THINGS).map(([x, z, q]) => [x, z, (q || 2.2) + 0.5]), [9.5, -521, 2], [6.8, -556, 1.6], [0, -571.5, 3.1], [0, -576.5, 2.6]], mats = []; let guard = 0;
  while (mats.length < 1250 && guard++ < 30000) { const u = Math.pow(r(), 1.5), a = r() * PI * 2, t = r(), cz = lerp(-508, -578, t), R = 2.4 + u * 22, x = Math.cos(a) * R, z = cz + Math.sin(a) * R * 0.8; if (z > -503 || (Math.abs(x) < 2.3 + noise3(z * 0.2, 1, 2) * 0.6 && z > -580)) continue; if (noise3(x * 0.16, 4, z * 0.16) < -0.12 + u * 0.1) continue; if (clear.some(([X, Z, q]) => Math.hypot(x - X, z - Z) < q)) continue; mats.push(place(x, groundAt(x, z), z, r() * 6.28, lerp(0.42, 0.98, Math.pow(r(), 1.4)))); }
  for (const q of byZ(mats, 14)) { const a = instance(armKit(skin), q, 'arms', false, true); a.children.forEach((c) => { c.boundingSphere.radius += 4; }); g.add(a); }

  const at = (x, y, z) => V(x, Y + y, z), st = { solids, lights, arms: mats.length, leanTo: 0, leanFor: 0, riseTo: 0, closeTo: 0, swing: 0, press: 0, pressTo: 0, at: { floor_bell: at(2.9, 1.15, -508), floor_helmet: at(-2.5, 0.9, -523), floor_piano: at(2.8, 0.75, -538.8), floor_plane: nose, floor_danny: at(0, 0.75, -576.5) } };
  Object.assign(st, {
    reset() { Object.assign(st, { leanTo: 0, leanFor: 0, riseTo: 0, closeTo: 0, swing: 0, press: 0, pressTo: 0 }); U.uLean.value = U.uRise.value = U.uClose.value = 0; },
    /** Something here was touched. It makes no sound, and everything hears it. */
    stir(id) { const p = st.at[id] || st.at.floor_danny; U.uLeanAt.value.copy(p); st.leanTo = 1; st.leanFor = id === 'floor_piano' ? 1e9 : 9; st.wait = id === 'floor_piano' ? 0.5 : 1; if (id === 'floor_bell') st.swing = 1; if (id === 'floor_piano') st.pressTo = 1; },
    update(dt, t, you) {
      U.uYou.value.copy(you); if (st.wait > 0) st.wait -= dt; else { U.uLean.value = damp(U.uLean.value, st.leanTo, st.leanTo ? 1.9 : 0.5, dt); if (st.leanTo && (st.leanFor -= dt) <= 0) st.leanTo = 0; }
      U.uRise.value = damp(U.uRise.value, st.riseTo, 0.55, dt); U.uClose.value = damp(U.uClose.value, st.closeTo, 0.45, dt); st.swing = Math.max(0, st.swing - dt * 0.09); swing.rotation.x = Math.sin(t * 2.3) * 0.34 * st.swing * st.swing; st.press = damp(st.press, st.pressTo, 9, dt); key.rotation.x = st.press * 0.13;
    } });
  g.userData = st; return g;
}
