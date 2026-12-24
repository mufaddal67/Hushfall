// The living space behind the pilot's seat: room to stand, turn, crouch and
// touch things. Same origin as the cockpit: the seated eye, window on -Z.
import * as THREE from 'three';
import { Kit, box, cyl, sph, tor, cap, lathe, tube, V, glow } from './kit.js';
import { surf } from './surface.js';
import { clamp, damp, smooth } from './noise.js';

const PI = Math.PI, R = 1.66, CY = 0.35;
export const CABIN = { floor: -1.0, stand: 0.60, crouch: -0.20, seated: 0, z0: 0.12, z1: 3.3 };
/** Half width of the hull at height y. */
const hw = (y) => Math.sqrt(Math.max(0, R * R - (y - CY) * (y - CY)));

/** Things you can bump into, as boxes on the floor plan: [x0, x1, z0, z1]. `low` ones hide in a crouch only. */
const BLOCKS = [[-1.7, -0.70, 1.22, 3.3], [-1.7, -0.84, 0.0, 1.22], [0.74, 1.7, 0.0, 2.12], [0.92, 1.7, 2.12, 3.3], [-1.7, -0.36, -2, 0.16], [0.36, 1.7, -2, 0.16]];
/** Keep the diver's head inside the cabin. p is relative to the seat; changes and returns it. y is set by the caller. */
export function collideCabin(p, r = 0.16) {
  p.z = clamp(p.z, -0.06, CABIN.z1 - 0.42); p.x = clamp(p.x, -1.1, 1.1);
  for (let k = 0; k < 2; k++) for (const [x0, x1, z0, z1] of BLOCKS) {
    const nx = clamp(p.x, x0, x1), nz = clamp(p.z, z0, z1), dx = p.x - nx, dz = p.z - nz, d = Math.hypot(dx, dz); if (d >= r) continue;
    if (d > 1e-5) { p.x = nx + (dx / d) * r; p.z = nz + (dz / d) * r; }
    else { const out = [[x1 + r - p.x, 0], [x0 - r - p.x, 0], [0, z1 + r - p.z], [0, z0 - r - p.z]].filter(([a, b]) => Math.abs(p.x + a) < 0.9 && p.z + b > -0.1 && p.z + b < 2.95).sort((a, b) => Math.hypot(...a) - Math.hypot(...b))[0]; if (out) { p.x += out[0]; p.z += out[1]; } }
  }
  p.z = clamp(p.z, -0.06, CABIN.z1 - 0.42); return p;
}

/** Eye height for a place on the deck. Stepping up to the front settles you into the pilot's seat. */
export const eyeAt = (z, crouch = 0) => CABIN.seated + (CABIN.stand + (CABIN.crouch - CABIN.stand) * crouch - CABIN.seated) * smooth(0.12, 0.55, z);

export function paper(w, h, draw, { bend = 0.02, width = 256, back = '#cfc4a4', side = THREE.DoubleSide } = {}) {
  const W = width, H = Math.round((width * h) / w), c = new OffscreenCanvas(W, H), x = c.getContext('2d'); x.fillStyle = back; x.fillRect(0, 0, W, H); draw(x, W, H);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const g = new THREE.PlaneGeometry(w, h, 6, 6), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const u = p.getX(i) / w, v = p.getY(i) / h; p.setZ(i, bend * (u * u * 1.6 + Math.max(0, -v - 0.2) * 1.2)); } g.computeVertexNormals();
  return new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: t, roughness: 0.95, side }));
}

export function buildCabin(tex, m, g) {
  const k = new Kit(), wall = surf(tex.metal, { color: 0x8b8574, rough: 0.55, scale: 1.0, bump: 0.35, wear: 0.5, grime: 0.5, side: THREE.DoubleSide }), wood = surf(tex.weave, { color: 0x4a3524, rough: 0.7, scale: 1.2, bump: 0.25, grime: 0.3 }), blanket = surf(tex.weave, { color: 0x5b2f22, rough: 0.95, scale: 3, bump: 0.8, grime: 0.15 }), linen = surf(tex.weave, { color: 0x9a9280, rough: 0.95, scale: 3.4, bump: 0.6, grime: 0.2 }), mat = surf(tex.rubber, { color: 0x1c1f21, rough: 0.85, scale: 5, bump: 0.8, grime: 0.35 });
  const lampM = glow(0xffb676, 3.2), amber = glow(0xff9230, 3.2), F = CABIN.floor, Z1 = CABIN.z1, L = Z1 - 0.1;
  // Hull, frames, front bulkhead with a round opening to the cockpit, rear bulkhead.
  k.add(wall, new THREE.CylinderGeometry(R, R, L, 40, 4, true), [0, CY, 0.1 + L / 2], [PI / 2, 0, 0]);
  for (const z of [0.6, 1.38, 2.3]) k.add(m.dark, tor(R - 0.03, 0.035, 56, 6), [0, CY, z]);
  const ring = new THREE.Shape(); ring.absarc(0, CY, R, 0, PI * 2); const hole = new THREE.Path(); hole.absarc(0, 0.02, 1.0, 0, PI * 2, true); ring.holes.push(hole); const front = new THREE.ShapeGeometry(ring, 24); k.add(wall, front, [0, 0, 0.12]); k.add(m.steel, tor(1.0, 0.03, 56, 8), [0, 0.02, 0.13]);
  k.add(wall, new THREE.CircleGeometry(R, 40), [0, CY, Z1], [0, PI, 0]); k.add(m.dark, tor(R - 0.04, 0.05, 56, 6), [0, CY, Z1 - 0.02]); for (const s of [-1, 1]) k.add(m.dark, box(0.06, 1.9, 0.05, 0.012, 1), [s * 0.74, 0.5, Z1 - 0.03]);
  // Deck: plates with a worn rubber mat.
  const dw = hw(F) + 0.02; for (let i = 0; i < 4; i++) k.add(m.dark, box(dw * 2, 0.04, L / 4 - 0.012, 0.008, 1), [0, F - 0.02, 0.1 + (i + 0.5) * (L / 4)]); k.add(m.dark, box(0.9, 0.04, 0.9, 0.01, 1), [0, F - 0.02, -0.25]); k.add(mat, box(1.05, 0.014, 2.5, 0.006, 1), [0.05, F + 0.006, 1.75]); for (let i = 0; i < 16; i++) k.add(mat, box(1.0, 0.008, 0.03, 0.003, 1), [0.05, F + 0.016, 0.62 + i * 0.15]);
  // Pilot's seat: pedestal, cushion and a low back, easy to step past.
  k.add(m.steel, cyl(0.05, 0.07, 0.3, 14), [0, F + 0.14, 0.03]); k.add(m.fabric, box(0.44, 0.1, 0.42, 0.045, 4), [0, F + 0.33, 0.02]); k.add(m.fabric, box(0.4, 0.3, 0.07, 0.035, 4), [0, F + 0.56, 0.27], [0.18, 0, 0]); for (const s of [-1, 1]) k.add(m.steel, tube([[s * 0.17, F + 0.3, 0.2], [s * 0.18, F + 0.45, 0.28], [s * 0.17, F + 0.66, 0.31]], 0.012, 8, 6));
  // Bunk on the left, with something under it.
  k.at([-1.13, 0, 2.24], null, () => {
    k.add(m.dark, box(0.84, 0.05, 1.86, 0.015, 2), [0.0, -0.55, 0]); k.add(linen, box(0.78, 0.13, 1.8, 0.05, 4), [-0.01, -0.46, 0]); k.add(blanket, box(0.82, 0.09, 1.12, 0.04, 4), [0.01, -0.405, -0.3]); k.add(blanket, box(0.05, 0.26, 1.06, 0.02, 3), [0.42, -0.5, -0.3], [0, 0, 0.06]); k.add(blanket, box(0.8, 0.05, 0.16, 0.024, 3), [0, -0.35, 0.3], [0.1, 0, 0]); k.add(linen, box(0.5, 0.12, 0.32, 0.055, 4), [-0.02, -0.35, 0.68], [0.12, 0.1, 0]);
    k.add(m.steel, tube([[0.42, -0.55, -0.88], [0.42, -0.24, -0.86], [0.42, -0.24, -0.5], [0.42, -0.5, -0.48]], 0.012, 18, 7)); for (const z of [-0.88, 0.88]) k.add(m.dark, box(0.05, 0.42, 0.05, 0.01, 1), [0.38, -0.78, z]);
    k.add(m.white, box(0.34, 0.24, 0.42, 0.02, 2), [-0.02, -0.87, -0.62]); k.add(m.steel, box(0.1, 0.02, 0.02, 0.005), [0.16, -0.82, -0.62], [0, PI / 2, 0]); k.add(m.rubber, box(0.3, 0.16, 0.24, 0.05, 3), [0.05, -0.91, 0.66]); // crate and boots under the bed, with a gap between
    k.add(m.steel, tube([[-0.42, 0.42, -0.9], [-0.40, 0.40, 0], [-0.42, 0.42, 0.9]], 0.012, 14, 6)); for (let i = 0; i < 5; i++) k.add([wood, blanket, linen, m.dark, wood][i], box(0.13, 0.2 - (i % 3) * 0.02, 0.035, 0.004, 1), [-0.36, 0.08, 0.1 + i * 0.042], [0, 0, (i === 4 ? 0.02 : 0)]); k.add(wood, box(0.17, 0.025, 0.5, 0.006, 1), [-0.36, -0.035, 0.2]);
    k.add(m.steel, cyl(0.01, 0.01, 0.1, 8), [-0.36, 0.34, 0.72], [0, 0, 0.7]); k.add(m.dark, lathe([[0.02, 0.05], [0.05, 0.0], [0.055, -0.03]], 18), [-0.3, 0.3, 0.72], [0, 0, 0.4]); k.add(lampM, sph(0.024, 12, 8), [-0.285, 0.275, 0.72]);
  });
  // Galley and workbench on the right.
  k.at([1.12, 0, 1.06], null, () => {
    k.add(m.white, box(0.72, 0.7, 2.0, 0.02, 2), [0.06, -0.63, 0]); k.add(m.steel, box(0.78, 0.035, 2.04, 0.012, 2), [0.03, -0.265, 0]); for (let i = 0; i < 4; i++) { k.add(m.dark, box(0.012, 0.5, 0.44, 0.005, 1), [-0.305, -0.62, -0.74 + i * 0.49]); k.add(m.steel, tube([[-0.31, -0.42, -0.82 + i * 0.49], [-0.335, -0.42, -0.74 + i * 0.49], [-0.31, -0.42, -0.66 + i * 0.49]], 0.007, 8, 6)); }
    k.add(m.steel, lathe([[0.15, 0], [0.14, -0.06], [0.0, -0.08]], 24), [0.06, -0.243, 0.62]); k.add(m.steel, tor(0.15, 0.01, 28, 6), [0.06, -0.245, 0.62], [PI / 2, 0, 0]); k.add(m.steel, tube([[0.26, -0.25, 0.62], [0.26, -0.03, 0.62], [0.16, 0.0, 0.62], [0.1, -0.06, 0.62]], 0.011, 18, 8));
    k.add(m.dark, cyl(0.11, 0.115, 0.02, 24), [0.06, -0.237, 0.2]); k.add(amber, tor(0.075, 0.004, 28, 5), [0.06, -0.224, 0.2], [PI / 2, 0, 0]); k.add(m.steel, lathe([[0, 0], [0.085, 0.0], [0.092, 0.03], [0.075, 0.1], [0.04, 0.125], [0, 0.13]], 26, 18), [0.06, -0.22, 0.2]); k.add(m.dark, sph(0.013, 10, 8), [0.06, -0.082, 0.2]); k.add(m.steel, tube([[0.0, -0.17, 0.2], [-0.05, -0.14, 0.2], [-0.075, -0.115, 0.2]], (t) => 0.016 - t * 0.006, 8, 7)); k.add(m.dark, tube([[0.12, -0.13, 0.2], [0.15, -0.05, 0.2], [0.06, -0.02, 0.2], [-0.02, -0.06, 0.2]], 0.009, 16, 7)); // kettle
    k.add(m.foam, lathe([[0, 0.004], [0.036, 0.004], [0.04, 0.09], [0.036, 0.09], [0.033, 0.012], [0, 0.01]], 22), [-0.12, -0.246, 0.36]); k.add(m.foam, tor(0.024, 0.006, 16, 6), [-0.12, -0.2, 0.402], [0, PI / 2, 0]);
    k.add(m.dark, box(0.3, 0.2, 0.46, 0.02, 2), [0.2, -0.145, -0.58]); for (const s of [-1, 1]) { k.add(m.steel, cyl(0.075, 0.075, 0.012, 26), [0.044, -0.11, -0.58 + s * 0.11], [0, 0, PI / 2]); for (let i = 0; i < 3; i++) k.add(m.dark, box(0.006, 0.016, 0.05, 0.002, 1), [0.037, -0.11 + Math.sin(i * 2.094) * 0.035, -0.58 + s * 0.11 + Math.cos(i * 2.094) * 0.035], [i * 2.094, 0, 0]); } for (let i = 0; i < 5; i++) k.add(i === 2 ? amber : m.rubber, box(0.016, 0.018, 0.035, 0.003, 1), [0.045, -0.215, -0.7 + i * 0.05]); // tape deck
    k.add(wood, box(0.24, 0.02, 1.7, 0.006, 1), [0.26, 0.86, 0]); for (let i = 0; i < 7; i++) k.add([m.white, m.foam, m.steel, m.dark][i % 4], i % 3 ? cyl(0.045, 0.045, 0.13, 16) : box(0.1, 0.15, 0.12, 0.01, 1), [0.24, 0.94, -0.7 + i * 0.21]); k.add(m.steel, tube([[0.15, 0.92, -0.85], [0.15, 0.93, 0], [0.15, 0.92, 0.85]], 0.006, 8, 5));
  });
  // Rear corner: air bottles and a rack with the spare helmet.
  for (let i = 0; i < 3; i++) { k.add([m.hull, m.white, m.hull][i], cap(0.1, 0.72, 20), [1.18 - i * 0.02, -0.48, 2.36 + i * 0.25]); k.add(m.steel, cyl(0.025, 0.03, 0.08, 12), [1.18 - i * 0.02, 0.0, 2.36 + i * 0.25]); k.add(m.rubber, tube([[1.18, 0.03, 2.36 + i * 0.25], [1.24, 0.22, 2.4 + i * 0.2], [1.4, 0.36, 2.55 + i * 0.1]], 0.011, 14, 6)); } for (const y of [-0.72, -0.25]) k.add(m.dark, box(0.03, 0.05, 0.86, 0.008, 1), [1.07, y, 2.61]);
  k.add(m.steel, box(0.3, 0.025, 0.5, 0.008, 1), [1.32, 0.52, 2.6]); k.add(m.white, sph(0.17, 28, 20, 0, PI * 2, 0, PI * 0.8), [1.26, 0.71, 2.6], [0, 0, 0.3]); k.add(m.steel, tor(0.12, 0.014, 28, 8), [1.115, 0.72, 2.6], [0, PI / 2, 0]); k.add(m.dark, sph(0.118, 24, 16), [1.125, 0.72, 2.6], null, [0.35, 1, 1]);
  // Ceiling: lamps, cable tray, pipes, hatch with a ladder.
  for (const z of [0.7, 2.75]) { k.add(m.dark, box(0.16, 0.05, 0.5, 0.015, 2), [0, CY + R - 0.1, z]); k.add(lampM, box(0.09, 0.02, 0.42, 0.008, 1), [0, CY + R - 0.13, z]); }
  for (let i = 0; i < 4; i++) k.add([m.rubber, m.hull, m.steel, m.rubber][i], tube([[-0.5 - i * 0.07, CY + 1.5 - i * 0.045, 0.14], [-0.5 - i * 0.07, CY + 1.49 - i * 0.045, 1.2], [-0.52 - i * 0.07, CY + 1.5 - i * 0.05, 2.2], [-0.5 - i * 0.07, CY + 1.49 - i * 0.045, 3.2]], 0.016 + (i % 2) * 0.008, 16, 7)); for (const s of [-1, 1]) k.add(m.steel, tube([[s * 1.3, CY + 0.95, 0.14], [s * 1.31, CY + 0.94, 1.6], [s * 1.3, CY + 0.95, 3.1]], 0.02, 10, 7));
  k.add(m.dark, tor(0.4, 0.05, 40, 8), [0.05, CY + R - 0.09, 1.72], [PI / 2, 0, 0]); k.add(m.hull, lathe([[0, 0.0], [0.3, 0.02], [0.37, 0.06]], 32), [0.05, CY + R - 0.12, 1.72]); for (const s of [-1, 1]) k.add(m.steel, tube([[0.05 + s * 0.17, 1.85, 2.13], [0.05 + s * 0.17, 1.1, 2.15]], 0.014, 4, 7)); for (let i = 0; i < 3; i++) k.add(m.steel, cyl(0.012, 0.012, 0.34, 8), [0.05, 1.2 + i * 0.25, 2.145], [0, 0, PI / 2]);
  // Rear bulkhead: sealed engine door, warning plate.
  k.add(m.dark, tor(0.52, 0.05, 40, 8), [0, -0.1, 3.27]); k.add(m.hull, lathe([[0, 0.05], [0.4, 0.03], [0.5, 0]], 36), [0, -0.1, 3.27], [-PI / 2, 0, 0]); for (let i = 0; i < 10; i++) { const a = (i / 10) * PI * 2; k.add(m.steel, cyl(0.02, 0.02, 0.04, 6), [Math.cos(a) * 0.52, -0.1 + Math.sin(a) * 0.52, 3.22], [PI / 2, 0, 0]); }
  // Tall locker frame, left of the way in.
  k.at([-1.16, -0.06, 0.68], null, () => { k.add(m.dark, box(0.03, 1.72, 0.94, 0.008, 1), [-0.3, 0, 0]); for (const s of [-1, 1]) k.add(m.white, box(0.56, 1.72, 0.03, 0.008, 1), [0, 0, s * 0.47]); for (const y of [-0.86, 0.3, 0.86]) k.add(m.white, box(0.58, 0.03, 0.94, 0.008, 1), [0, y, 0]); k.add(m.steel, cyl(0.012, 0.012, 0.9, 8), [-0.02, 0.2, 0], [PI / 2, 0, 0]); k.add(blanket, box(0.36, 0.72, 0.12, 0.05, 3), [-0.02, -0.18, -0.24]); k.add(m.fabric, box(0.38, 0.8, 0.13, 0.05, 3), [-0.02, -0.22, -0.06]); k.add(m.rubber, box(0.3, 0.12, 0.32, 0.04, 2), [0.02, -0.78, 0.18]); });
  g.add(k.build('cabin'));

  // Moving parts.
  const door = new THREE.Group(); door.position.set(-0.87, -0.06, 0.21); { const d = new Kit(); d.add(m.white, box(0.025, 1.7, 0.93, 0.01, 2), [0, 0, 0.47]); for (let i = 0; i < 5; i++) d.add(m.dark, box(0.012, 0.012, 0.5, 0.003, 1), [0.014, 0.62 - i * 0.04, 0.47]); d.add(m.steel, box(0.03, 0.11, 0.025, 0.008, 1), [0.022, 0, 0.86]); door.add(d.build()); } g.add(door);
  const wheel = new THREE.Group(); wheel.position.set(0, -0.1, 3.16); { const w = new Kit(); w.add(m.foam, tor(0.2, 0.016, 32, 8)); for (let i = 0; i < 3; i++) w.add(m.foam, cyl(0.01, 0.01, 0.4, 8), null, [0, 0, (i * PI) / 3]); w.add(m.steel, cyl(0.03, 0.03, 0.1, 12), [0, 0, 0.03], [PI / 2, 0, 0]); wheel.add(w.build()); } g.add(wheel);
  const lever = new THREE.Group(); lever.position.set(0.90, 0.24, 0.17); { const w = new Kit(); w.add(m.steel, cyl(0.011, 0.013, 0.16, 10), [0, 0.07, 0.02]); w.add(m.foam, sph(0.026, 14, 10), [0, 0.16, 0.02]); lever.add(w.build()); const b = new Kit(); b.add(m.dark, box(0.12, 0.2, 0.05, 0.012, 2), [0.90, 0.26, 0.15]); b.add(m.white, box(0.1, 0.03, 0.006, 0.002, 1), [0.90, 0.38, 0.178]); g.add(b.build()); } g.add(lever);
  const reels = [0.369, 0.589].map((z) => { const o = new THREE.Group(); o.position.set(1.155, -0.11, z); const w = new Kit(); for (let i = 0; i < 3; i++) w.add(m.white, box(0.004, 0.012, 0.06, 0.002, 1), [0, Math.sin(i * 2.094) * 0.03, Math.cos(i * 2.094) * 0.03], [-i * 2.094, 0, 0]); o.add(w.build()); g.add(o); return o; });
  // Side windows: thick glass onto the same water as the front one.
  const water = new THREE.ShaderMaterial({ uniforms: { c: { value: new THREE.Color() }, l: { value: 1 }, t: { value: 0 } }, vertexShader: 'varying vec2 u; varying vec3 e; void main(){ u=uv*2.-1.; vec4 p=modelViewMatrix*vec4(position,1.); e=(modelMatrix*vec4(position,1.)).xyz-cameraPosition; gl_Position=projectionMatrix*p; }',
    fragmentShader: `varying vec2 u; varying vec3 e; uniform vec3 c; uniform float l,t; float h(vec2 p){ return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5); }
      void main(){ vec3 d=normalize(e); float r=length(u); vec3 k=c+vec3(.020,.034,.036)*l*exp(-abs(d.y+.25)*4.)*(.4+.6*smoothstep(.6,-.9,d.z)); for(int i=0;i<3;i++){ float s=7.+float(i)*6.; vec2 q=vec2(d.z,d.y)/abs(d.x)*s+vec2(t*.05,t*(.9-.2*float(i))); vec2 f=fract(q)-.5; vec2 o=vec2(h(floor(q)),h(floor(q)+7.))-.5; k+=vec3(.10,.14,.14)*l*smoothstep(.07,.0,length(f-o*.7))*step(.72,h(floor(q)+3.)); } gl_FragColor=vec4(k*smoothstep(1.,.86,r)+vec3(1.,.5,.2)*.006*smoothstep(.8,1.,r),1.); }` });
  { const w = new Kit(); for (const [s, y, z] of [[1, 0.42, 1.0], [-1, 0.5, 1.75]]) { const x = s * (hw(y) - 0.03), a = Math.atan2(y - CY, 1.62) * s; w.add(m.steel, tor(0.2, 0.03, 36, 8), [x, y, z], [0, s * PI / 2, a]); for (let i = 0; i < 8; i++) w.add(m.steel, cyl(0.013, 0.013, 0.03, 6), [x - s * 0.02, y + Math.sin(i * 0.785) * 0.2, z + Math.cos(i * 0.785) * 0.2], [0, 0, PI / 2]); const gl = new THREE.Mesh(new THREE.CircleGeometry(0.19, 28), water); gl.position.set(x - s * 0.004, y, z); gl.rotation.set(0, -s * PI / 2, 0); g.add(gl); } g.add(w.build()); }

  // Personal things. Nell's brother painted the kitchen door yellow when he was six, and the cat as well.
  const kid = paper(0.21, 0.16, (x, W, H) => { x.lineWidth = 7; x.lineCap = 'round'; x.fillStyle = '#d9a51e'; x.fillRect(W * 0.16, H * 0.16, W * 0.26, H * 0.66); x.strokeStyle = '#6b4a12'; x.strokeRect(W * 0.16, H * 0.16, W * 0.26, H * 0.66); x.beginPath(); x.arc(W * 0.36, H * 0.5, 5, 0, 7); x.stroke(); x.fillStyle = '#e2b12c'; x.beginPath(); x.ellipse(W * 0.68, H * 0.7, 34, 20, 0, 0, 7); x.fill(); x.stroke(); x.beginPath(); x.arc(W * 0.83, H * 0.57, 16, 0, 7); x.fill(); x.stroke(); x.beginPath(); x.moveTo(W * 0.55, H * 0.68); x.quadraticCurveTo(W * 0.46, H * 0.4, W * 0.54, H * 0.36); x.stroke(); x.fillStyle = '#3c3a56'; x.font = '600 24px sans-serif'; x.fillText('DANNY 6', W * 0.52, H * 0.22); }, { back: '#ddd6c0' });
  kid.position.set(-1.44, 0.13, 2.05); kid.rotation.set(0, PI / 2 - 0.05, 0.04, 'YXZ'); g.add(kid);
  const photo = paper(0.13, 0.1, (x, W, H) => { x.fillStyle = '#6f6248'; x.fillRect(12, 12, W - 24, H - 24); x.fillStyle = '#c9b48a'; x.fillRect(12, 12, W - 24, H * 0.42); x.fillStyle = '#3a3226'; for (const [a, s] of [[0.38, 1], [0.64, 0.66]]) { x.beginPath(); x.arc(W * a, H * (1.08 - 0.72 * s), 17 * s, 0, 7); x.fill(); x.beginPath(); x.ellipse(W * a, H * (1.16 - 0.4 * s), 30 * s, 50 * s, 0, 0, 7); x.fill(); } x.strokeStyle = '#e9e0c9'; x.lineWidth = 12; x.strokeRect(6, 6, W - 12, H - 12); }, { bend: 0.008 });
  photo.position.set(-1.43, 0.32, 2.5); photo.rotation.set(0, PI / 2, -0.06, 'YXZ'); g.add(photo);

  // The trench chart: soundings drawn carefully, then nothing where the bottom should be.
  const chart = paper(0.84, 0.6, (x, W, H) => {
    const r = (a) => { const q = Math.sin(a * 127.1) * 43758.5; return q - Math.floor(q); }; x.strokeStyle = 'rgba(70,86,92,.35)'; x.lineWidth = 1; for (let i = 1; i < 12; i++) { x.beginPath(); x.moveTo((i * W) / 12, 0); x.lineTo((i * W) / 12, H); x.stroke(); if (i < 9) { x.beginPath(); x.moveTo(0, (i * H) / 9); x.lineTo(W, (i * H) / 9); x.stroke(); } }
    x.strokeStyle = '#33464e'; for (let j = 0; j < 15; j++) { x.lineWidth = j % 5 ? 1.6 : 3; x.beginPath(); for (let i = 0; i <= 60; i++) { const u = i / 60, w = (j - 7) * 0.052 * (1.2 - 0.55 * Math.sin(u * 5 + 1)), y = 0.2 + u * 0.62 + w + 0.018 * Math.sin(u * 21 + j) + 0.03 * Math.sin(u * 7 + j * 0.4), X = 1 - u; if (X < 0.44 && y > 0.45) break; x.lineTo(X * W, y * H); } x.stroke(); }
    x.fillStyle = '#c9bd9c'; x.fillRect(W * 0.03, H * 0.56, W * 0.38, H * 0.39); x.setLineDash([9, 7]); x.strokeStyle = '#8c3a22'; x.lineWidth = 3; x.strokeRect(W * 0.03, H * 0.56, W * 0.38, H * 0.39); x.setLineDash([]); x.fillStyle = '#8c3a22'; x.font = '600 26px sans-serif'; x.fillText('NO SOUNDINGS', W * 0.085, H * 0.77);
    x.fillStyle = '#26343a'; x.font = '600 30px sans-serif'; x.fillText('HOLLIN TRENCH', W * 0.05, H * 0.1); x.font = '18px sans-serif'; x.fillText('DEPTHS IN METRES', W * 0.05, H * 0.15); x.font = '17px sans-serif'; for (let i = 0; i < 26; i++) { const X = 0.46 + r(i) * 0.5, Y = 0.18 + r(i + 40) * 0.72; x.fillText(String(7400 + Math.round(((1 - X) * 4200 + Y * 900) / 10) * 10), X * W, Y * H); }
    x.strokeStyle = '#8c3a22'; x.lineWidth = 4; x.beginPath(); x.moveTo(W * 0.93, H * 0.24); x.quadraticCurveTo(W * 0.7, H * 0.36, W * 0.44, H * 0.6); x.stroke();
  }, { width: 1024, bend: 0.0 }); chart.position.set(0, 1.0, Z1 - 0.05); chart.rotation.set(0, PI, 0.012); g.add(chart);
  // Low valve at the foot of the rear bulkhead. You have to crouch for it.
  const valve = new THREE.Group(); valve.position.set(0.63, -0.7, 3.12); { const w = new Kit(); w.add(m.foam, tor(0.075, 0.011, 28, 8)); for (let i = 0; i < 2; i++) w.add(m.foam, cyl(0.007, 0.007, 0.15, 8), null, [0, 0, (i * PI) / 2 + 0.4]); w.add(m.steel, cyl(0.014, 0.014, 0.16, 10), [0, 0, 0.08], [PI / 2, 0, 0]); valve.add(w.build()); const b = new Kit(); b.add(m.steel, tube([[0.63, F, 3.22], [0.63, -0.85, 3.22], [0.63, -0.45, 3.22], [0.9, -0.3, 3.22], [0.95, 0.2, 3.24]], 0.026, 26, 8)); b.add(m.dark, cyl(0.05, 0.05, 0.12, 14), [0.63, -0.7, 3.22]); g.add(b.build()); } g.add(valve);
  const st = { door: 0, doorTo: 0, turn: 0, turnTo: 0, valve: 0, valveTo: 0, radio: 1, lights: 1, lightsTo: 1, kettle: 0, tape: 0, tapeTo: 0, water, lampBase: lampM.color.clone() };
  const at = { sub_lights: V(0.90, 0.32, 0.2), sub_locker: V(-0.84, 0, 1.05), sub_wheel: V(0, -0.1, 3.14), sub_kettle: V(1.18, -0.12, 1.26), sub_tape: V(1.15, -0.11, 0.48), sub_porthole: V(1.6, 0.42, 1.0), sub_porthole_left: V(-1.58, 0.5, 1.75), sub_photo: V(-1.42, 0.32, 2.5), sub_drawing: V(-1.43, 0.13, 2.05), sub_under: V(-1.2, -0.78, 2.35), sub_bunk: V(-1.1, -0.38, 2.2), hatch: V(0.05, 1.7, 1.72), sub_chart: V(0, 1.0, 3.24), sub_valve: V(0.63, -0.7, 3.1), sub_radio: V(0.74, 0.1, -0.5) };
  Object.assign(st, { at,
    reset() { Object.assign(st, { door: 0, doorTo: 0, turn: 0, turnTo: 0, valve: 0, valveTo: 0, radio: 1, lights: 1, lightsTo: 1, kettle: 0, tape: 0, tapeTo: 0 }); },
    /** One touch of a control. */
    use(id) { if (id === 'sub_locker') st.doorTo = st.doorTo ? 0 : 1; if (id === 'sub_lights') st.lightsTo = st.lightsTo ? 0 : 1; if (id === 'sub_wheel') st.turnTo += PI * 0.12 * (st.turnTo > 0.1 ? -1 : 1); if (id === 'sub_valve') st.valveTo += PI * 1.5; if (id === 'sub_radio') st.radio = st.radio ? 0 : 1; if (id === 'sub_tape') st.tapeTo = st.tapeTo ? 0 : 1; },
    update(dt, t, power) {
      st.door = damp(st.door, st.doorTo, 3, dt); st.turn = damp(st.turn, st.turnTo, 2.4, dt); st.lights = damp(st.lights, st.lightsTo, 14, dt); st.tape = damp(st.tape, st.tapeTo, 4, dt); st.spin = (st.spin || 0) + dt * st.tape * 2.2;
      door.rotation.y = smooth(0, 1, st.door) * 1.9; wheel.rotation.z = -st.turn; st.valve = damp(st.valve, st.valveTo, 2.6, dt); valve.rotation.z = -st.valve; lever.rotation.x = 0.9 - st.lights * 1.5; reels.forEach((r) => { r.rotation.x = -st.spin; }); lampM.color.copy(st.lampBase).multiplyScalar(0.02 + 0.98 * st.lights * power); water.uniforms.t.value = t;
    } });
  return st;
}
