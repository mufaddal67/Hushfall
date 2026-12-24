// Small modelling kit: shapes are gathered per material and merged into one mesh each.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = new THREE.Vector3(1, 1, 1), P = new THREE.Vector3();
/** Mesh detail for everything modelled from here on: 1 = full, lower = fewer segments, higher = rounder. */
let D = 1;
export const setDetail = (d) => { D = d; };
/** Segment count to ask for when a shape must keep at least `least` at every level. */
export const atLeast = (n, least) => (D >= 1 ? n : Math.max(n, Math.ceil(least / D)));
export const seg = (n, min = 3) => (D === 1 ? n : D > 1 ? (n > 6 ? Math.round(n * D) : n) : Math.max(Math.min(n, min), Math.round(n * D)));
export const V = (x, y, z) => new THREE.Vector3(x, y, z);
function clean(g) {
  if (g.index) g = g.toNonIndexed();
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
  if (!g.attributes.normal) g.computeVertexNormals();
  g.morphAttributes = {}; return g;
}
export class Kit {
  constructor() { this.parts = new Map(); this.stack = [new THREE.Matrix4()]; }
  /** Everything added inside fn is placed relative to this transform. */
  at(p, r, fn, s) { const m = this.stack[this.stack.length - 1].clone().multiply(mat(p, r, s)); this.stack.push(m); fn(); this.stack.pop(); return this; }
  add(mat_, geo, p, r, s) {
    const g = clean(geo); g.applyMatrix4(M.multiplyMatrices(this.stack[this.stack.length - 1], mat(p, r, s)));
    if (!this.parts.has(mat_)) this.parts.set(mat_, []); this.parts.get(mat_).push(g); return this;
  }
  build(name = '') {
    const grp = new THREE.Group(); grp.name = name;
    for (const [m, gs] of this.parts) { const mesh = new THREE.Mesh(mergeGeometries(gs), m); mesh.castShadow = !m.transparent && !m.isMeshBasicMaterial; mesh.receiveShadow = true; grp.add(mesh); for (const g of gs) g.dispose(); }
    grp.userData.kit = true; return grp;
  }
  /** Merge everything regardless of material (for instancing). */
  geometry() { return mergeGeometries([...this.parts.values()].flat()); }
}
function mat(p, r, s) {
  const m = new THREE.Matrix4(); P.set(...(p || [0, 0, 0])); if (r?.isQuaternion) Q.copy(r); else Q.setFromEuler(E.set(...(r || [0, 0, 0])));
  S.set(...(s ? (Array.isArray(s) ? s : [s, s, s]) : [1, 1, 1])); return m.compose(P, Q, S);
}
export const box = (x, y, z, r = 0.02, n = 2) => (D < 0.5 && r < 0.045 ? new THREE.BoxGeometry(x, y, z) : new RoundedBoxGeometry(x, y, z, D < 1 ? 1 : D > 1 ? n + 1 : n, Math.min(r, x / 2.01, y / 2.01, z / 2.01)));
export const cyl = (a, b, h, n = 20, open = false) => new THREE.CylinderGeometry(a, b, h, seg(n, 5), 1, open);
export const sph = (r, n = 20, m = 14, ...a) => new THREE.SphereGeometry(r, seg(n, 6), seg(m, 4), ...a);
export const tor = (R, r, n = 32, m = 10, arc = Math.PI * 2) => new THREE.TorusGeometry(R, r, seg(m, 3), seg(n, 8), arc);
export const cap = (r, l, n = 12) => new THREE.CapsuleGeometry(r, l, seg(5, 2), seg(n, 6));
/** Lathe from [radius, y] pairs, smoothed when smooth > 0. */
export function lathe(pts, n = 32, smooth = 0, a0 = 0, a1 = Math.PI * 2) {
  let v = pts.map(([x, y]) => new THREE.Vector2(x, y));
  if (!smooth && D < 1 && v.length > 12) { const m = seg(v.length, 6); v = Array.from({ length: m }, (_, i) => v[Math.round((i * (v.length - 1)) / (m - 1))]); }
  if (smooth) v = new THREE.SplineCurve(v).getPoints(seg(smooth, 5)).map((q) => (q.x = Math.max(0, q.x), q));
  return new THREE.LatheGeometry(v, seg(n, 6), a0, a1);
}
/** Tube along points with radius as a function of 0..1, optionally elliptical. */
export function tube(points, rad, len = 24, n = 8, squash = 1, closedEnds = true) {
  const nCap = n; len = D > 1 ? Math.ceil(len * D * (len < 30 ? 1.6 : 1)) : seg(len, 2); n = D > 1 ? Math.ceil(n * D) : seg(n, 3); if (D < 0.5 && nCap < 7) closedEnds = false;
  const curve = points.getPointAt ? points : new THREE.CatmullRomCurve3(points.map((p) => (p.isVector3 ? p : V(...p))));
  const f = curve.computeFrenetFrames(len, false), pos = [], ind = [], R = typeof rad === 'function' ? rad : () => rad, c = new THREE.Vector3();
  for (let i = 0; i <= len; i++) {
    const t = i / len, r = R(t); curve.getPointAt(t, c);
    for (let j = 0; j < n; j++) { const a = (j / n) * Math.PI * 2, x = Math.cos(a) * r, y = Math.sin(a) * r * squash, N = f.normals[i], B = f.binormals[i]; pos.push(c.x + N.x * x + B.x * y, c.y + N.y * x + B.y * y, c.z + N.z * x + B.z * y); }
  }
  for (let i = 0; i < len; i++) for (let j = 0; j < n; j++) { const a = i * n + j, b = i * n + ((j + 1) % n); ind.push(a, b, a + n, b, b + n, a + n); }
  if (closedEnds) { const s = pos.length / 3; curve.getPointAt(0, c); pos.push(c.x, c.y, c.z); curve.getPointAt(1, c); pos.push(c.x, c.y, c.z); for (let j = 0; j < n; j++) { ind.push(s, (j + 1) % n, j); ind.push(s + 1, len * n + j, len * n + ((j + 1) % n)); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ind); g.computeVertexNormals(); return g;
}
/** Smooth normals on merged organic geometry, displaced by fn(p, n) => metres. */
export function displace(g, fn) {
  const p = g.attributes.position, n = g.attributes.normal, a = V(0, 0, 0), b = V(0, 0, 0);
  for (let i = 0; i < p.count; i++) { a.fromBufferAttribute(p, i); b.fromBufferAttribute(n, i); a.addScaledVector(b, fn(a, b)); p.setXYZ(i, a.x, a.y, a.z); }
  g.computeVertexNormals(); return g;
}
export const glow = (color, k = 1) => { const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), toneMapped: false }); return m; };

/** Bake a posed, unmoving group down to one mesh per material. */
export function flatten(group) {
  group.updateMatrixWorld(true); const inv = group.matrixWorld.clone().invert(), by = new Map(), out = new THREE.Group(); out.name = group.name;
  group.traverse((o) => { if (!o.isMesh) return; const g = clean(o.geometry.clone()); g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld)); if (!by.has(o.material)) by.set(o.material, []); by.get(o.material).push(g); o.geometry.dispose(); });
  for (const [m, gs] of by) { const mesh = new THREE.Mesh(mergeGeometries(gs), m); mesh.castShadow = mesh.receiveShadow = true; out.add(mesh); }
  out.userData.kit = true; return out;
}
