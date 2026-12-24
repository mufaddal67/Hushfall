// The Plover: a one-seat deep submersible. `buildPlover` is the hull parked on
// the Sill, `buildCockpit` is the seated interior used for the ride down.
import * as THREE from 'three';
import { Kit, box, cyl, sph, tor, cap, lathe, tube, V, glow } from './kit.js';
import { surf } from './surface.js';
import { buildCabin } from './cabin.js';

const PI = Math.PI;
function mats(tex) {
  return {
    hull: surf(tex.metal, { color: 0xc98a1e, rough: 0.42, scale: 0.8, bump: 0.35, wear: 0.95, wearColor: 0x77716a, grime: 0.62, clearcoat: 0.35, clearcoatRoughness: 0.35 }),
    white: surf(tex.metal, { color: 0x98958a, rough: 0.4, scale: 0.9, bump: 0.3, wear: 0.8, grime: 0.6 }),
    dark: surf(tex.metal, { color: 0x20242a, rough: 0.5, metal: 0.5, scale: 1.3, bump: 0.35, wear: 0.7, grime: 0.4 }),
    steel: surf(tex.metal, { color: 0x8d9095, rough: 0.32, metal: 0.95, scale: 1.7, bump: 0.3, wear: 0.2, grime: 0.35 }),
    rubber: surf(tex.rubber, { color: 0x15171a, rough: 0.78, scale: 4, bump: 0.6, grime: 0.4 }),
    foam: surf(tex.rubber, { color: 0xb96f18, rough: 0.8, scale: 2, bump: 0.7, grime: 0.6 }),
    fabric: surf(tex.weave, { color: 0x3a3128, rough: 0.9, scale: 2.4, bump: 0.7, grime: 0.15, wear: 0.15, wearMetal: 0, wearColor: 0x6b5a45, tint: 0xd8c4a8 }),
  };
}
/** Hull size, so the outside can hold the cabin inside. */
export const HULL = 1.5;
/** Nose at -Z, sits on skids at y = 0, about 7 m long. */
export function buildPlover(tex) {
  const m = mats(tex), k = new Kit(), lampM = glow(0xfff1d6, 9), amberM = glow(0xff9a2e, 5);
  const glass = new THREE.MeshPhysicalMaterial({ color: 0x0a1210, roughness: 0.03, metalness: 0, clearcoat: 1, transparent: true, opacity: 0.42, depthWrite: false });
  k.at([0, 1.45, 0], null, () => {
    // Pressure sphere and faired hull.
    k.add(m.white, sph(0.98, 48, 32), [0, 0, -0.85]);
    k.add(m.hull, lathe([[0.93, -1.05], [1.09, -0.7], [1.13, 0], [1.06, 0.9], [0.8, 1.75], [0.42, 2.35], [0.16, 2.6], [0, 2.62]], 48, 40), [0, 0.02, -0.05], [PI / 2, 0, 0]);
    k.add(m.hull, tor(0.98, 0.07, 48, 12), [0, 0.02, -1.08]);
    // Bow window: thick ring, bolts and a dome.
    k.add(m.steel, tor(0.6, 0.09, 48, 14), [0, 0.02, -1.62]); k.add(m.dark, tor(0.5, 0.05, 48, 10), [0, 0.02, -1.66]);
    for (let i = 0; i < 18; i++) { const a = (i / 18) * PI * 2; k.add(m.steel, cyl(0.026, 0.026, 0.05, 6), [Math.cos(a) * 0.6, 0.02 + Math.sin(a) * 0.6, -1.71], [PI / 2, 0, 0]); }
    k.add(glass, sph(0.5, 32, 16, 0, PI * 2, 0, PI * 0.42), [0, 0.02, -1.5], [-PI / 2, 0, 0]);
    // Hatch tower, rails, foam packs.
    k.add(m.hull, lathe([[0.52, 0], [0.5, 0.2], [0.44, 0.42], [0.4, 0.5]], 32), [0, 0.86, 0.05]); k.add(m.steel, lathe([[0, 0.12], [0.2, 0.11], [0.38, 0.04], [0.43, 0]], 32), [0, 1.36, 0.05]);
    k.add(m.steel, tor(0.17, 0.018, 24, 8), [0, 1.52, 0.05], [PI / 2, 0, 0]); for (let i = 0; i < 3; i++) k.add(m.steel, cyl(0.012, 0.012, 0.34, 6), [0, 1.52, 0.05], [PI / 2, 0, (i * PI) / 3]);
    for (const s of [-1, 1]) {
      k.add(m.foam, box(0.42, 0.46, 2.1, 0.16, 5), [s * 0.98, 0.52, 0.3], [0, 0, s * -0.35]);
      k.add(m.steel, tube([[s * 0.5, 0.95, -1.0], [s * 0.62, 1.22, -0.7], [s * 0.6, 1.24, 0.9], [s * 0.42, 0.9, 1.4]], 0.024, 30, 8));
      // Ducted thrusters.
      k.at([s * 1.2, -0.12, 1.25], null, () => { k.add(m.dark, lathe([[0.3, -0.2], [0.35, -0.12], [0.34, 0.14], [0.29, 0.2], [0.28, 0], [0.3, -0.2]], 32, 30), null, [PI / 2, 0, 0]); k.add(m.steel, lathe([[0, -0.2], [0.07, -0.12], [0.08, 0.1], [0, 0.18]], 16, 14), null, [PI / 2, 0, 0]); for (let i = 0; i < 5; i++) k.add(m.steel, box(0.07, 0.25, 0.012, 0.005), [Math.sin(i * 1.2566) * 0.15, Math.cos(i * 1.2566) * 0.15, 0], [0, 0.6, -i * 1.2566]); k.add(m.dark, box(0.5, 0.05, 0.1), [-s * 0.3, 0, 0]); });
      // Skids and legs.
      k.add(m.dark, tube([[s * 0.75, -1.18, -1.75], [s * 0.75, -1.38, -1.4], [s * 0.75, -1.4, 0], [s * 0.75, -1.4, 1.5]], 0.06, 30, 10)); for (const z of [-0.9, 0.9]) k.add(m.dark, cyl(0.035, 0.045, 0.75, 10), [s * 0.72, -1.06, z], [0, 0, s * 0.14]);
      // Lamp bar.
      k.at([s * 0.72, 0.88, -1.25], [0.12, 0, 0], () => { k.add(m.dark, lathe([[0, 0.16], [0.1, 0.13], [0.13, 0], [0.13, -0.08]], 24), null, [PI / 2, 0, 0]); k.add(lampM, new THREE.CircleGeometry(0.105, 24), [0, 0, -0.07], [0, PI, 0]); k.add(m.steel, tor(0.12, 0.016, 24, 8), [0, 0, -0.08]); });
      // Manipulator arm, folded.
      k.add(m.steel, tube([[s * 0.55, -0.72, -1.2], [s * 0.72, -0.86, -1.7], [s * 0.6, -0.72, -2.05]], 0.05, 20, 10)); k.add(m.dark, sph(0.08, 14, 10), [s * 0.72, -0.85, -1.68]); for (const q of [-1, 1]) k.add(m.steel, tube([[s * 0.6, -0.72, -2.05], [s * 0.6 + q * 0.07, -0.7, -2.16], [s * 0.6 + q * 0.02, -0.68, -2.3]], (t) => 0.022 - t * 0.012, 10, 6));
    }
    k.add(m.dark, tube([[-0.86, 0.95, -1.12], [0, 1.12, -1.3], [0.86, 0.95, -1.12]], 0.035, 20, 8));
    // Ballast rack, tail fins, cabling, nav light.
    for (let i = 0; i < 4; i++) k.add(m.steel, cyl(0.1, 0.1, 1.5, 16), [-0.36 + i * 0.24, -1.05, 0.1], [PI / 2, 0, 0]);
    for (const [r, l] of [[0, 0.8], [PI / 2, 0.62], [-PI / 2, 0.62], [PI, 0.5]]) k.at([0, 0, 2.15], [0, 0, r], () => k.add(m.hull, box(0.045, l, 0.5, 0.02), [0, 0.3 + l / 2, 0.05], [0.25, 0, 0]));
    k.add(m.rubber, tube([[0.3, 0.98, 0.3], [0.5, 1.02, 0.9], [0.35, 0.82, 1.6], [0.1, 0.42, 2.2]], 0.022, 30, 6)); k.add(m.rubber, tube([[-0.3, 0.98, 0.3], [-0.42, 1.04, 0.8], [-0.4, 0.84, 1.5], [-0.1, 0.42, 2.2]], 0.017, 30, 6));
    k.add(amberM, sph(0.05, 14, 10), [0, 1.62, 0.42]); k.add(m.steel, cyl(0.02, 0.02, 0.3, 8), [0, 1.46, 0.42]);
  });
  const g = k.build('plover'); g.scale.setScalar(HULL); g.userData = { lamp: lampM, amber: amberM, mats: m, lampPos: [V(-0.72, 2.33, -1.35), V(0.72, 2.33, -1.35)].map((p) => p.multiplyScalar(HULL)), amberPos: V(0, 3.07, 0.42).multiplyScalar(HULL) };
  // Warm light left on inside.
  const inner = new THREE.Mesh(new THREE.CircleGeometry(0.47, 32), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { k: { value: 1 } }, vertexShader: 'varying vec2 u; void main(){u=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 u; uniform float k; void main(){ float r=length(u); float seat=smoothstep(.32,.26,abs(u.x))*smoothstep(.45,.35,u.y)*step(-1.,u.y); vec3 c=vec3(1.,.48,.14)*(.55-.35*r)*(1.-seat*.75); gl_FragColor=vec4(c*k*smoothstep(1.,.9,r),1.);} ' }));
  inner.position.set(0, 1.47, -1.52); inner.rotation.y = PI; g.add(inner); g.userData.inner = inner.material.uniforms.k;
  return g;
}

function dialTexture(label, max, unit, n = 10) {
  const s = 256, c = new OffscreenCanvas(s, s), x = c.getContext('2d'); x.fillStyle = '#0b0805'; x.fillRect(0, 0, s, s); x.translate(s / 2, s / 2); x.strokeStyle = x.fillStyle = '#ffb45a'; x.textAlign = 'center'; x.textBaseline = 'middle';
  for (let i = 0; i <= n * 5; i++) { const a = -2.35 + (4.7 * i) / (n * 5) - PI / 2, big = i % 5 === 0; x.lineWidth = big ? 4 : 1.6; x.beginPath(); x.moveTo(Math.cos(a) * 112, Math.sin(a) * 112); x.lineTo(Math.cos(a) * (big ? 92 : 101), Math.sin(a) * (big ? 92 : 101)); x.stroke(); if (big && i % 10 === 0) { x.font = '600 21px sans-serif'; x.fillText(String(Math.round((max * i) / (n * 5))), Math.cos(a) * 72, Math.sin(a) * 72); } }
  x.font = '600 19px sans-serif'; x.fillText(label, 0, 46); x.font = '15px sans-serif'; x.globalAlpha = 0.7; x.fillText(unit, 0, 68);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
/** Seated interior. Eye at the origin, window ahead on -Z. */
export function buildCockpit(tex) {
  const m = mats(tex), k = new Kit(), g = new THREE.Group(); g.name = 'cockpit';
  const inside = surf(tex.metal, { color: 0x8b8574, rough: 0.55, scale: 1.1, bump: 0.35, wear: 0.55, grime: 0.5, side: THREE.DoubleSide });
  const needle = glow(0xffa040, 2.2), amber = glow(0xff9230, 3.4), dim = glow(0x7a3c0c, 1), white = glow(0xffe0b0, 1.6), screenM = null;
  // Pressure shell with a round opening, ribs, and a deep window tunnel.
  k.add(inside, sph(1.05, 56, 26, 0, PI * 2, 0.47, PI / 2 - 0.36), [0, 0.02, 0], [-PI / 2, 0, 0]);
  k.add(m.steel, lathe([[0.5, 0], [0.475, 0.06], [0.42, 0.2], [0.41, 0.32], [0.455, 0.33], [0.53, 0.04], [0.5, 0]], 56), [0, 0.02, -0.92], [-PI / 2, 0, 0]);
  k.add(m.rubber, tor(0.43, 0.022, 56, 10), [0, 0.02, -1.06]); k.add(m.steel, tor(0.52, 0.035, 56, 12), [0, 0.02, -0.915]);
  for (let i = 0; i < 20; i++) { const a = ((i + 0.5) / 20) * PI * 2; k.add(m.steel, cyl(0.017, 0.017, 0.03, 6), [Math.cos(a) * 0.52, 0.02 + Math.sin(a) * 0.52, -0.875], [PI / 2, 0, 0]); }
  for (const a of [0.55, -0.55]) k.add(m.dark, tor(1.02, 0.028, 56, 8), [0, -0.12, 0], [0, PI / 2 + a, 0]);
  // Dash, with a hooded row of gauges, below the window.
  k.at([0, -0.53, -0.76], [-0.5, 0, 0], () => {
    k.add(m.dark, box(1.06, 0.3, 0.1, 0.035, 4)); k.add(m.dark, box(1.08, 0.04, 0.16, 0.018, 3), [0, 0.16, 0.05]);
    for (let i = 0; i < 3; i++) for (const s of [-1, 1]) { k.add(m.steel, cyl(0.009, 0.009, 0.045, 8), [s * (0.4 + i * 0.045), -0.095, 0.07], [PI / 2 - 0.5 + i * 0.4, 0, 0]); k.add(m.steel, cyl(0.016, 0.016, 0.012, 6), [s * (0.4 + i * 0.045), -0.095, 0.054], [PI / 2, 0, 0]); }
    for (let i = 0; i < 6; i++) k.add(i === 4 ? amber : dim, cyl(0.011, 0.011, 0.012, 14), [-0.075 + i * 0.03, -0.118, 0.055], [PI / 2, 0, 0]);
  });
  // Side consoles, throttle, grips, overhead panel, seat edges, pipework.
  for (const s of [-1, 1]) {
    k.at([s * 0.63, -0.66, -0.15], [0, 0, s * 0.35], () => { k.add(m.dark, box(0.26, 0.09, 0.74, 0.03, 3)); for (let i = 0; i < 5; i++) for (let j = 0; j < 2; j++) { k.add(m.steel, cyl(0.013, 0.015, 0.02, 12), [-0.05 + j * 0.09, 0.052, -0.28 + i * 0.075]); k.add((i + j) % 3 === 0 ? dim : m.rubber, box(0.02, 0.012, 0.03, 0.004), [-0.005 + j * 0.09, 0.05, -0.245 + i * 0.075]); } });
    k.at([s * 0.345, -0.40, -0.555], [0.25, 0, s * -0.12], () => { k.add(m.steel, cyl(0.014, 0.017, 0.17, 12), [0, -0.09, 0]); k.add(m.rubber, cap(0.026, 0.1, 14), [0, 0.03, 0]); for (let i = 0; i < 4; i++) k.add(m.rubber, tor(0.027, 0.005, 16, 6), [0, -0.01 + i * 0.024, 0], [PI / 2, 0, 0]); k.add(amber, cyl(0.009, 0.009, 0.01, 12), [0, 0.108, 0]); });
    k.add(m.rubber, tube([[s * 0.5, 0.45, -0.72], [s * 0.72, 0.28, -0.5], [s * 0.86, 0.05, -0.2], [s * 0.88, -0.3, 0.1]], 0.017, 30, 8)); k.add(m.steel, tube([[s * 0.44, 0.5, -0.74], [s * 0.66, 0.38, -0.52], [s * 0.8, 0.2, -0.2], [s * 0.84, 0, 0.2]], 0.012, 30, 8)); k.add(m.dark, tube([[s * 0.4, 0.55, -0.72], [s * 0.6, 0.47, -0.5], [s * 0.72, 0.34, -0.2], [s * 0.76, 0.2, 0.2]], 0.02, 30, 8));
    k.add(m.fabric, box(0.1, 0.09, 0.5, 0.04, 4), [s * 0.4, -0.72, 0.1]);
  }
  k.at([0, 0.62, -0.42], [0.75, 0, 0], () => { k.add(m.dark, box(0.46, 0.2, 0.06, 0.02, 3)); for (let i = 0; i < 8; i++) for (let j = 0; j < 2; j++) { k.add(m.steel, cyl(0.007, 0.007, 0.032, 8), [-0.175 + i * 0.05, 0.045 - j * 0.09, 0.045], [PI / 2 + (((i * 7 + j * 3) % 2) - 0.5), 0, 0]); k.add((i * 3 + j) % 4 === 0 ? amber : dim, cyl(0.005, 0.005, 0.006, 10), [-0.175 + i * 0.05, 0.075 - j * 0.09, 0.032], [PI / 2, 0, 0]); } });
  // Left: breaker panel. Right: radio with a hanging handset. Both sides: lockers, conduit and rivets.
  k.at([-0.74, 0.1, -0.56], [0, 0.95, 0], () => { k.add(m.dark, box(0.34, 0.5, 0.05, 0.015, 3)); k.add(m.steel, box(0.31, 0.012, 0.012, 0.004), [0, 0.215, 0.03]); for (let j = 0; j < 6; j++) for (let i = 0; i < 4; i++) { k.add(m.rubber, box(0.05, 0.034, 0.012, 0.004), [-0.112 + i * 0.075, 0.16 - j * 0.066, 0.028]); k.add(m.steel, box(0.012, 0.022, 0.018, 0.004), [-0.112 + i * 0.075, 0.16 - j * 0.066 + ((i * 5 + j * 3) % 7 ? 0.006 : -0.006), 0.038], [(i * 5 + j * 3) % 7 ? -0.4 : 0.4, 0, 0]); if ((i + j * 2) % 5 === 0) k.add(amber, cyl(0.004, 0.004, 0.004, 10), [-0.084 + i * 0.075, 0.18 - j * 0.066, 0.036], [PI / 2, 0, 0]); } });
  k.at([0.74, 0.12, -0.56], [0, -0.95, 0], () => { k.add(m.dark, box(0.34, 0.42, 0.08, 0.02, 3)); for (let j = 0; j < 9; j++) k.add(m.rubber, box(0.13, 0.006, 0.01, 0.002), [-0.07, 0.16 - j * 0.014, 0.042]); k.add(m.steel, cyl(0.022, 0.024, 0.026, 24), [0.08, 0.13, 0.05], [PI / 2, 0, 0]); k.add(m.steel, cyl(0.014, 0.015, 0.024, 20), [0.08, 0.06, 0.05], [PI / 2, 0, 0]); k.add(amber, box(0.11, 0.022, 0.004, 0.001), [-0.07, 0.01, 0.041]); for (let i = 0; i < 5; i++) k.add(i === 1 ? amber : m.rubber, box(0.02, 0.014, 0.012, 0.003), [-0.12 + i * 0.03, -0.03, 0.044]);
    k.add(m.rubber, box(0.042, 0.17, 0.035, 0.014, 4), [0.1, -0.1, 0.07], [0.1, 0, 0]); k.add(m.rubber, box(0.05, 0.045, 0.05, 0.016, 4), [0.1, -0.03, 0.085]); k.add(m.rubber, box(0.05, 0.045, 0.05, 0.016, 4), [0.1, -0.17, 0.09]); const coil = []; for (let i = 0; i <= 150; i++) { const u = i / 150, a = u * PI * 2 * 17; coil.push([0.1 - u * 0.2 + Math.cos(a) * 0.009, -0.2 - Math.sin(u * PI) * 0.12 + Math.sin(a) * 0.009, 0.08 - u * 0.03]); } k.add(m.rubber, tube(coil, 0.0028, 420, 5)); });
  for (const s of [-1, 1]) { k.at([s * 0.8, 0.5, -0.32], [0.5, s * -1.05, 0], () => { k.add(m.white, box(0.36, 0.17, 0.1, 0.022, 3)); k.add(m.steel, box(0.07, 0.014, 0.02, 0.005), [0, -0.05, 0.056]); }); for (let i = 0; i < 12; i++) { const a = 0.35 + i * 0.1; k.add(m.steel, sph(0.0075, 8, 6), [s * (0.44 + 0.0 * a), Math.cos(a * 1.9) * 0.86, -0.42 - Math.sin(a * 1.9) * 0.34]); } for (let j = 0; j < 3; j++) k.add(j === 1 ? m.hull : m.rubber, tube([[s * (0.3 + j * 0.035), 0.74, -0.56], [s * (0.55 + j * 0.035), 0.5 - j * 0.02, -0.66], [s * (0.6 + j * 0.03), 0.1, -0.7], [s * (0.58 + j * 0.03), -0.3, -0.7], [s * (0.5 + j * 0.02), -0.55, -0.68]], 0.009 + (j === 1 ? 0.003 : 0), 40, 7)); }
  // Left wall, in view from the title screen: spare gas bottle, stowage pocket with a torch, grab rail.
  k.at([-0.8, -0.26, -0.44], [0, 0.98, 0.04], () => { k.add(m.hull, cap(0.052, 0.26, 20), null, [0, 0, PI / 2]); k.add(m.steel, cyl(0.02, 0.024, 0.05, 14), [0.2, 0, 0], [0, 0, PI / 2]); k.add(m.dark, tor(0.026, 0.006, 20, 8), [0.235, 0, 0], [0, PI / 2, 0]); for (const x of [-0.09, 0.09]) { k.add(m.dark, tor(0.055, 0.006, 28, 6), [x, 0, 0], [0, PI / 2, 0], [2.6, 1, 1]); k.add(m.steel, box(0.03, 0.022, 0.012, 0.003), [x, 0.01, 0.057]); } k.add(m.rubber, tube([[0.21, 0.02, 0.01], [0.24, 0.12, 0.02], [0.14, 0.16, 0.0], [0.05, 0.13, -0.02]], 0.008, 24, 7)); });
  k.at([-0.93, -0.28, -0.08], [0.0, 1.42, 0], () => { k.add(m.fabric, box(0.27, 0.22, 0.07, 0.03, 4)); k.add(m.dark, box(0.28, 0.022, 0.08, 0.008, 3), [0, 0.075, 0]); k.add(m.rubber, cyl(0.02, 0.02, 0.18, 16), [-0.07, 0.13, 0.0], [0, 0, 0.14]); k.add(m.steel, cyl(0.027, 0.021, 0.05, 18), [-0.085, 0.235, 0], [0, 0, 0.14]); k.add(m.white, box(0.09, 0.14, 0.012, 0.004), [0.05, 0.12, 0.005], [0, 0, -0.1]); });
  k.add(m.steel, tube([[-0.86, 0.47, -0.3], [-0.84, 0.44, -0.27], [-0.88, 0.42, -0.02], [-0.91, 0.45, 0.02]], 0.011, 22, 8));
  g.add(k.build()); const cabinSt = buildCabin(tex, m, g);
  // A pencilled chart of the slope, taped up.
  const mc = new OffscreenCanvas(384, 300), q = mc.getContext('2d'); q.fillStyle = '#b9b294'; q.fillRect(0, 0, 384, 300); q.strokeStyle = 'rgba(52,62,70,.55)'; q.fillStyle = '#39424a'; q.font = '13px sans-serif'; for (let i = 0; i < 11; i++) { q.lineWidth = i % 5 ? 1 : 2.2; q.beginPath(); for (let x = 0; x <= 384; x += 8) q.lineTo(x, 26 + i * 25 + Math.sin(x * 0.017 + i * 0.55) * (15 - i) + Math.sin(x * 0.045 + i) * 4); q.stroke(); if (i % 5 === 0) q.fillText(`${(7900 + i * 330).toLocaleString('en-US')} m`, 310, 20 + i * 25); }
  q.strokeStyle = '#8c2f1c'; q.lineWidth = 2.6; q.setLineDash([9, 7]); q.beginPath(); for (let i = 0; i <= 20; i++) q.lineTo(74 + i * 9 + Math.sin(i * 0.7) * 20, 44 + i * 11); q.stroke(); q.setLineDash([]); q.beginPath(); q.moveTo(66, 36); q.lineTo(82, 52); q.moveTo(82, 36); q.lineTo(66, 52); q.stroke(); q.fillStyle = '#8c2f1c'; q.font = 'italic 20px serif'; q.fillText('sill', 92, 42);
  const mt = new THREE.CanvasTexture(mc); mt.colorSpace = THREE.SRGBColorSpace; mt.anisotropy = 4; const chart = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.265, 8, 6), new THREE.MeshStandardMaterial({ map: mt, roughness: 0.95, side: THREE.DoubleSide })); { const p = chart.geometry.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.pow(p.getX(i) * 4, 2) * 0.05 + Math.max(0, -p.getY(i) - 0.07) * 0.25); chart.geometry.computeVertexNormals(); } chart.position.set(-0.9, 0.17, -0.13); chart.rotation.set(0, 1.4, 0.035, 'YXZ'); g.add(chart);
  // Gauges with moving needles.
  const dash = new THREE.Group(); dash.position.set(0, -0.53, -0.76); dash.rotation.x = -0.5; g.add(dash);
  const dial = (x, y, r, tx) => { const d = new THREE.Group(); d.position.set(x, y, 0.056); const face = new THREE.Mesh(new THREE.CircleGeometry(r, 40), new THREE.MeshBasicMaterial({ map: tx, color: 0xcccccc })); d.add(face); const kk = new Kit(); kk.add(m.steel, tor(r, r * 0.09, 40, 10), [0, 0, 0.004]); d.add(kk.build()); const n = new THREE.Mesh(new THREE.PlaneGeometry(r * 0.05, r * 0.82), needle); n.geometry.translate(0, r * 0.32, 0); const piv = new THREE.Group(); piv.position.z = 0.008; piv.add(n); d.add(piv); dash.add(d); return (v) => { piv.rotation.z = 2.35 - 4.7 * THREE.MathUtils.clamp(v, 0, 1.03); }; };
  const depth = dial(0, 0.018, 0.092, dialTexture('DEPTH', 12, '× 1000 m', 12)), press = dial(-0.19, 0.03, 0.062, dialTexture('PRESS', 1200, 'bar', 10)), amb = dial(0.19, 0.03, 0.062, dialTexture('AMBIENT', 80, 'dB', 8)), batt = dial(-0.33, 0.035, 0.05, dialTexture('CELL', 100, '%', 10)), temp = dial(0.33, 0.035, 0.05, dialTexture('HULL', 20, '°C', 10));
  // Something personal: a paper note taped to the frame, a bobbing charm on a cord.
  const nc = new OffscreenCanvas(256, 180), nx = nc.getContext('2d'); nx.fillStyle = '#d9c9a0'; nx.fillRect(0, 0, 256, 180); nx.fillStyle = '#2b2a35'; nx.font = 'italic 27px serif'; ['motors OFF at the sill', 'line first, then light', 'count your breaths'].forEach((s, i) => nx.fillText(s, 14, 48 + i * 44)); const nt = new THREE.CanvasTexture(nc); nt.colorSpace = THREE.SRGBColorSpace;
  const note = new THREE.Mesh(new THREE.PlaneGeometry(0.15, 0.105, 6, 4), new THREE.MeshStandardMaterial({ map: nt, roughness: 0.95, side: THREE.DoubleSide })); const np = note.geometry.attributes.position; for (let i = 0; i < np.count; i++) np.setZ(i, Math.pow(np.getX(i) * 7, 2) * 0.012); note.geometry.computeVertexNormals(); note.position.set(-0.5, 0.17, -0.71); note.rotation.set(-0.05, 0.62, 0.09); g.add(note);
  const charm = new THREE.Group(); charm.position.set(0.3, 0.4, -0.72); { const ck = new Kit(); ck.add(m.rubber, cyl(0.0022, 0.0022, 0.13, 5), [0, -0.065, 0]); ck.add(m.hull, sph(0.016, 14, 10), [0, -0.145, 0], null, [1, 0.8, 1.35]); ck.add(m.hull, sph(0.011, 12, 8), [0, -0.133, -0.019]); ck.add(m.dark, new THREE.ConeGeometry(0.003, 0.014, 8), [0, -0.134, -0.035], [-PI / 2, 0, 0]); charm.add(ck.build()); } g.add(charm); // a little plover
  // The window: glass with faint scratches that catch the lamps.
  const glass = new THREE.Mesh(new THREE.CircleGeometry(0.43, 48), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: { value: tex.metal }, uCabin: { value: 1 }, uBeam: { value: 0 } }, vertexShader: 'varying vec2 u; void main(){u=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 u; uniform sampler2D t; uniform float uCabin, uBeam; void main(){ float r=length(u); float s=texture2D(t,u*.45+.2).a; vec3 c=vec3(1.,.5,.18)*(.012*pow(r,5.)+.010*s*s+.02*smoothstep(.25,.0,length((u-vec2(-.35,-.62))*vec2(1.,3.))))*uCabin; float bw=mix(.26,.75,.5-.5*u.y); c+=uBeam*vec3(.085,.115,.115)*exp(-u.x*u.x/(bw*bw))*smoothstep(-1.5,1.,u.y)*smoothstep(1.,.88,r); gl_FragColor=vec4(c,1.);} ' })); glass.position.set(0, 0.02, -1.05); g.add(glass);
  const cabin = new THREE.PointLight(0xff9a48, 0.5, 4, 2), dashL = new THREE.PointLight(0xffa050, 0.16, 2, 2); cabin.position.set(0, 0.52, -0.1); dashL.position.set(0, -0.42, -0.42); g.add(cabin, dashL);
  // Real depth readings are over 7,900 m, so pressure follows depth.
  g.userData = { cabin: cabinSt, beam: glass.material.uniforms.uBeam, lights: [cabin, dashL], amber, needle, white, screenM,
    update(t, s, stress) {
      const d = s.depth || 0, shake = Math.sin(t * 31) * 0.0015 + Math.sin(t * 19.3) * 0.002;
      depth(d / 12000 + shake * 0.3); press(d * 0.103 / 1200 + shake); amb(Math.max(0, s.ambient ?? 62) / 80 + Math.sin(t * 5.1) * 0.012 + Math.sin(t * 13.7) * 0.008); batt(0.94 - d / 110000); temp((19 - 14 * Math.min(1, d / 2500)) / 20);
      charm.rotation.z = Math.sin(t * 1.15) * 0.07 + Math.sin(t * 0.47) * 0.05; charm.rotation.x = Math.sin(t * 0.93 + 1) * 0.05;
      const f = 1 - 0.05 * Math.sin(t * 11) * Math.sin(t * 2.3) - stress * 0.2; cabin.intensity = 0.5 * f * (g.userData.power ?? 1); dashL.intensity = 0.16 * f * (g.userData.power ?? 1); glass.material.uniforms.uCabin.value = g.userData.power ?? 1;
    } };
  return g;
}
