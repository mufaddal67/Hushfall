// Suit recorders left lying about, each with its owner's name in thick marker and a red light that blinks.
import * as THREE from 'three';
import { Kit, box, cyl, tor, sph, tube, V } from './kit.js';
import { surf } from './surface.js';
import { damp } from './noise.js';
import { at, groundAt, PLAIN_Y } from './layout.js';
import { field } from './terrain.js';
import { Hand, decal } from './drawings.js';

const PI = Math.PI;
export function recorders(tex) {
  const g = new THREE.Group(); g.name = 'recorders'; const case_ = surf(tex.rubber, { color: 0xc06a16, rough: 0.5, scale: 5, bump: 0.35, grime: 0.35 }), dark = surf(tex.rubber, { color: 0x17181a, rough: 0.4, scale: 6, bump: 0.2, grime: 0.2 }), steel = surf(tex.metal, { color: 0x8b9092, rough: 0.35, metal: 0.8, scale: 5, wear: 0.4, grime: 0.3 });
  const k = new Kit(); k.add(case_, box(0.36, 0.09, 0.25, 0.022, 3)); for (const a of [-1, 1]) for (const b of [-1, 1]) k.add(dark, box(0.06, 0.1, 0.06, 0.018, 2), [a * 0.156, 0, b * 0.101]); k.add(dark, box(0.26, 0.012, 0.085, 0.006), [0, 0.046, -0.067]);
  for (const s of [-1, 1]) { k.add(steel, tor(0.029, 0.005, 20, 6), [s * 0.06, 0.054, -0.067], [PI / 2, 0, 0]); k.add(steel, cyl(0.009, 0.009, 0.014, 8), [s * 0.06, 0.054, -0.067]); } k.add(dark, tube([[-0.15, 0.02, -0.125], [-0.14, 0.03, -0.18], [0.14, 0.03, -0.18], [0.15, 0.02, -0.125]], 0.011, 14, 6)); for (let i = 0; i < 4; i++) k.add(dark, box(0.03, 0.014, 0.016, 0.004), [-0.07 + i * 0.042, 0, 0.13]); k.add(steel, cyl(0.004, 0.003, 0.2, 5), [0.17, 0.11, -0.1], [0.2, 0, -0.35]);
  const label = (name) => { const h = new Hand(512, 176, name.length * 7, { col: '#0d0c0a', w: 13, passes: 1, wob: 1.4, alpha: 1 }); h.x.fillStyle = '#e4dfca'; h.x.fillRect(0, 0, 512, 176); const px = 0.66, w = name.length * 0.82 * px - 0.14, x = (512 / 176 - w) / 2; for (let i = 0; i < 6; i++) h.text(name, x + (i % 3 - 1) * 0.012, 0.83 + (i % 2) * 0.012, px); return h.texture(); };
  const pry = label('PRYCE'), dan = label('DANNY'), list = [], bk = k.build('case');
  const add = (id, x, z, ry, y, tex_, lean = 0.42) => { const o = new THREE.Group(); o.name = 'recorder_' + id; o.position.set(x, y ?? groundAt(x, z) + 0.13, z); o.rotation.set(lean, ry, 0.06, 'YXZ'); for (const c of bk.children) { const m = new THREE.Mesh(c.geometry, c.material); m.castShadow = m.receiveShadow = true; o.add(m); }
    const l = decal(tex_, 0.3, 0.103, 1, 1, 0.05); l.position.set(0, 0.0465, 0.045); l.rotation.x = -PI / 2; o.add(l); const led = new THREE.Mesh(sph(0.012, 10, 8), new THREE.MeshBasicMaterial({ toneMapped: false })); led.position.set(0.15, 0.056, -0.066); o.add(led); g.add(o);
    list.push({ id, o, led, home: o.position.clone(), rot: o.quaternion.clone(), held: 0, to: 0, gone: false, k: 0, t: 0, p: o.position.clone().add(V(0, 0.16, 0)) }); };
  // Beside each light, on the open side, clear of the rock.
  const beside = (id, bx, bz, dx, dz) => { let x = bx + dx; const z = bz + dz; for (let i = 0; i < 30 && field(x, groundAt(x, z) + 0.4, z) < 0.35; i++) x += (at('x', z) - x) * 0.12; add(id, x, z, -Math.sign(dx) * 0.25, undefined, pry); };
  beside('narrows', -7.4, -244, 0.62, 0.75); beside('fall', 2, -312, -0.8, 0.9); add('station', 4.72, -380.55, -0.35, undefined, pry); add('danny', 0.02, -576.5 + 0.34, 0, PLAIN_Y + 0.76, dan, 0.12);
  const q = new THREE.Quaternion(), e = new THREE.Euler(), v = V(0, 0, 0), find = (id) => list.find((r) => 'recorder_' + r.id === id || r.id === id);
  const st = { list, take(id) { const r = find(id); if (r) { r.to = 1; r.t = 0; r.gone = false; } }, done(id) { for (const r of list) if (r.to && (!id || r === find(id))) { r.to = 0; r.t = 0; r.gone = r.id !== 'danny'; } }, skip(id) { const r = find(id); if (r) { r.gone = true; r.held = r.to = 0; } },
    reset() { for (const r of list) { r.held = r.to = r.t = 0; r.gone = false; r.o.position.copy(r.home); r.o.quaternion.copy(r.rot); } },
    update(dt, t, cam, far) { for (const r of list) {
      r.t += dt; if (r.to && r.t > 75) st.done(r.id); r.held = damp(r.held, r.to, r.to ? 5 : 4, dt); const h = r.held; r.o.visible = r.to || (r.gone ? h > 0.03 : r.home.distanceTo(cam.position) < far); if (!r.o.visible) { r.k = 0; continue; }
      if (h > 0.001) { v.set(-0.29, -0.205 - (r.gone ? 0.5 * (1 - h) : 0), -0.66).applyMatrix4(cam.matrixWorld); r.o.position.copy(r.home).lerp(v, r.gone ? 1 : h); q.setFromEuler(e.set(1.02, 0.18, 0.05 + 0.02 * Math.sin(t * 1.3), 'YXZ')).premultiply(cam.quaternion); r.o.quaternion.copy(r.rot).slerp(q, r.gone ? 1 : h); } else { r.o.position.copy(r.home); r.o.quaternion.copy(r.rot); }
      r.k = r.to ? 0.3 : Math.pow(Math.max(0, Math.sin(t * 3.1 + r.home.z)), 6); r.led.material.color.setRGB(0.12 + 9 * r.k, 0.01 + 0.35 * r.k, 0.01 + 0.2 * r.k); r.p.copy(r.o.position).y += 0.12; } } };
  g.userData = st; return g;
}
