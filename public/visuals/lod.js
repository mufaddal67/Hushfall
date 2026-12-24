// Graphics levels. The scene is modelled once per level of detail and the
// geometry swapped underneath the same objects, so lights, animation and story
// state carry over when the level changes in the middle of a dive.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { shared } from './surface.js';
import { noise3, lerp, smooth } from './noise.js';

/** detail: mesh detail. cell: terrain cell in metres. cut: draw distance. fog: extra water density that hides it. crowd: share of garden plants kept. rich: the extras for strong graphics cards (rich.js, relief on rock, contact shading, shadows from the second lamp). */
export const LEVELS = {
  minimum: { mesh: 'min', detail: 0.32, arms: 0.45, cell: 1.5, cut: 34, fog: 1.3, lite: true, shadow: 0, snow: 2000, points: 2, crowd: 0.55, plain: [44, 64] },
  low: { mesh: 'low', detail: 0.5, arms: 0.6, cell: 1.15, cut: 46, fog: 1.08, lite: false, shadow: 512, snow: 3000, points: 2, crowd: 0.8, plain: [70, 96] },
  medium: { mesh: 'full', detail: 1, arms: 1, cell: 0.7, cut: 62, fog: 1, lite: false, shadow: 1024, snow: 8000, points: 3, crowd: 1, plain: [110, 144] },
  high: { mesh: 'full', detail: 1, arms: 1, cell: 0.7, cut: 62, fog: 1, lite: false, shadow: 2048, snow: 14000, points: 3, crowd: 1, plain: [110, 144] },
  ultra: { mesh: 'rich', detail: 1.5, arms: 1.6, cell: 0.42, cut: 84, fog: 0.8, lite: false, shadow: 4096, snow: 42000, box: 20, points: 8, crowd: 1, plain: [180, 240], rich: true },
};

/** Swap a surface shader between its plain, normal and close-up versions. */
export function tuneSurface(m, L) {
  const d = m.defines, want = L.mesh === 'low' ? 'SURF_LOW' : L.rich ? 'SURF_RICH' : '';
  for (const k of ['SURF_LOW', 'SURF_RICH']) if (!!d[k] !== (k === want)) { if (k === want) d[k] = 1; else delete d[k]; m.needsUpdate = true; }
}
const solidSurface = (m) => m.isMeshStandardMaterial && !m.transparent && !m.map;
const liteMats = new Map();
/** One plain, matt, vertex-coloured material per kind of movement. */
function liteMaterial(src, tex) {
  const o = src.userData.o || {}, albedo = o.liteAlbedo ? o.albedo : '', key = (o.vertPars || '') + (o.vertex || '') + albedo + src.side;
  if (liteMats.has(key)) return liteMats.get(key);
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: src.side });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uTime: shared.uTime, tGrain: { value: tex.rock }, ...(o.uniforms || {}) });
    s.vertexShader = `varying vec3 vTriP, vTriN; uniform float uTime; ${o.vertPars || ''}\n` + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\nvTriP = position; vTriN = normal;\n${o.vertex || ''}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vTriP, vTriN; uniform sampler2D tGrain;')
      .replace('#include <map_fragment>', `vec3 an = abs( vTriN ); vec2 gp = an.y > max( an.x, an.z ) ? vTriP.xz : an.x > an.z ? vTriP.zy : vTriP.xy; diffuseColor.rgb *= .55 + .9 * texture2D( tGrain, gp * .9 ).b;\n${albedo}`);
  };
  m.customProgramCacheKey = () => 'lite' + key; m.userData.key = key; liteMats.set(key, m); return m;
}
/** Average look of a textured surface, written into vertex colours. */
function bake(geo, m) {
  const o = m.userData.o || {}, u = m.userData.u, p = geo.attributes.position, n = geo.attributes.normal, c = new Float32Array(p.count * 3), base = m.color.clone(), G = u?.uGrimeCol.value;
  if (u) { const t = u.uTint.value; base.r *= lerp(1, t.r, 0.5); base.g *= lerp(1, t.g, 0.5); base.b *= lerp(1, t.b, 0.5); base.lerp(u.uWearCol.value, (o.wear ?? 0) * 0.12); }
  base.multiplyScalar(1 - 0.4 * (m.metalness || 0));
  for (let i = 0; i < p.count; i++) { const g = u ? smooth(0.4, 0.95, 0.5 + n.getY(i) * 0.22 + noise3(p.getX(i) * 1.7, p.getY(i) * 1.7, p.getZ(i) * 1.7) * 0.5) * (o.grime ?? 0.5) : 0; c[i * 3] = lerp(base.r, G?.r ?? 0, g); c[i * 3 + 1] = lerp(base.g, G?.g ?? 0, g); c[i * 3 + 2] = lerp(base.b, G?.b ?? 0, g); }
  geo.setAttribute('color', new THREE.BufferAttribute(c, 3)); return geo;
}
const cache = new Map();
/** Give a kit group a merged, plain twin used at the minimum level. */
function addLite(group, tex) {
  const by = new Map(), hide = [];
  for (const c of group.children) if (c.isMesh && !c.isSkinnedMesh && solidSurface(c.material)) { const m = liteMaterial(c.material, tex); if (!by.has(m)) by.set(m, []); by.get(m).push(c); hide.push(c); }
  const made = []; for (const [m, src] of by) {
    const key = m.userData.key + src.map((c) => c.geometry.uuid + c.material.uuid).join(); let g = cache.get(key);
    if (!g) { g = mergeVertices(mergeGeometries(src.map((c) => bake(c.geometry.clone(), c.material)))); cache.set(key, g); }
    const a = src[0]; let o; if (a.isInstancedMesh) { o = new THREE.InstancedMesh(g, m, 0); o.instanceMatrix = a.instanceMatrix; o.count = a.count; o.boundingSphere = a.boundingSphere; o.userData.source = a; } else o = new THREE.Mesh(g, m);
    o.frustumCulled = a.frustumCulled; o.matrixAutoUpdate = false; o.name = 'lite'; o.userData.lite = true; made.push(o);
  }
  return { group, hide, made };
}

const meshesOf = (roots) => { const out = []; for (const r of roots) r.traverse((o) => { if (o.isMesh && !o.userData.lite && !o.userData.rig) out.push(o); }); return out; };

/** Keeps every version of the modelled scene. `roots` are the live objects; `make(level)` models a throwaway copy at another detail. */
export class Models {
  constructor(roots, mesh, make, tex) {
    Object.assign(this, { roots, make, tex, live: meshesOf(roots), sets: {}, lite: null }); this.sets[mesh] = this.live.map((m) => m.geometry);
    for (const m of this.live) if (m.isInstancedMesh) { m.userData.full = m.count; m.userData.casts = m.castShadow; }
  }
  use(L) {
    if (!this.sets[L.mesh]) { const alt = meshesOf(this.make(L)); if (alt.length !== this.live.length) throw new Error(`lod: ${alt.length} parts, expected ${this.live.length}`); this.sets[L.mesh] = alt.map((m) => m.geometry); }
    const set = this.sets[L.mesh]; this.live.forEach((m, i) => { m.geometry = set[i]; });
    if (L.lite && !this.lite) { this.lite = []; for (const r of this.roots) r.traverse((o) => { if (o.userData.kit) this.lite.push(addLite(o, this.tex)); }); for (const l of this.lite) if (l.made.length) l.group.add(...l.made); }
    if (this.lite) for (const l of this.lite) { for (const o of l.made) o.visible = L.lite; for (const o of l.hide) o.visible = !L.lite; }
    for (const m of this.live) if (m.isInstancedMesh) { const thin = m.parent.userData.thin; const share = typeof thin === 'number' ? (L.detail < 1 ? thin : 1) : thin ? L.crowd : 1; m.count = Math.ceil(m.userData.full * share); m.castShadow = m.userData.casts && !(L.mesh === 'low' && /skeletons|columns|fans|chandeliers|pillows|crystals|ledges/.test(m.parent.name)); }
    if (this.lite) for (const l of this.lite) for (const o of l.made) if (o.userData.source) o.count = o.userData.source.count;
    for (const m of this.live) if (m.material.userData.u) tuneSurface(m.material, L);
  }
}

/** Matrices taken relative to the rig, so parts stay steady far from the world origin. A hidden part collapses to nothing. */
class RigSkeleton extends THREE.Skeleton {
  constructor(bones, root) { super(bones, bones.map(() => new THREE.Matrix4())); this.root = root; this.inv = new THREE.Matrix4(); this.m = new THREE.Matrix4(); }
  update() {
    if (!this.root) return; this.inv.copy(this.root.matrixWorld).invert();
    this.bones.forEach((b, i) => { let on = true; for (let o = b; o && o !== this.root; o = o.parent) if (!o.visible) on = false; if (on) this.m.multiplyMatrices(this.inv, b.matrixWorld); else this.m.makeScale(0, 0, 0); this.m.toArray(this.boneMatrices, i * 16); });
    if (this.boneTexture) this.boneTexture.needsUpdate = true;
  }
}
/** Draws many small jointed parts (fingers, cuffs, straps) as one skinned mesh per material. */
export class Rig {
  constructor(root, mesh, make, tex) {
    const parts = Rig.collect(root); Object.assign(this, { root, make, tex, sets: { [mesh]: parts.map((p) => p.geometry) }, mats: parts.map((p) => p.material), built: {}, meshes: [] });
    const bones = [...new Set(parts.map((p) => p.parent))]; this.index = parts.map((p) => bones.indexOf(p.parent)); parts.forEach((p) => p.removeFromParent()); this.skeleton = new RigSkeleton(bones, root);
  }
  static collect(root) { const out = []; root.traverse((o) => { if (o.isMesh && !o.userData.keep) out.push(o); }); return out; }
  use(L) {
    if (!this.built[L.mesh]) {
      if (!this.sets[L.mesh]) this.sets[L.mesh] = Rig.collect(this.make(L)).map((p) => p.geometry); const set = this.sets[L.mesh], by = new Map(); if (set.length !== this.index.length) throw new Error('lod: rig parts differ');
      set.forEach((src, i) => { const lite = L.lite && solidSurface(this.mats[i]), g = src.clone(), n = g.attributes.position.count, m = lite ? liteMaterial(this.mats[i], this.tex) : this.mats[i]; if (lite) bake(g, this.mats[i]); const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4); for (let k = 0; k < n; k++) { si[k * 4] = this.index[i]; sw[k * 4] = 1; } g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); if (!by.has(m)) by.set(m, []); by.get(m).push(g); });
      this.built[L.mesh] = [...by].map(([m, gs]) => { const o = new THREE.SkinnedMesh(L.lite ? mergeVertices(mergeGeometries(gs)) : mergeGeometries(gs), m); o.bindMode = 'detached'; o.bind(this.skeleton, new THREE.Matrix4()); o.frustumCulled = o.castShadow = o.receiveShadow = false; o.userData.rig = true; return o; });
    }
    this.root.remove(...this.meshes); this.meshes = this.built[L.mesh]; this.root.add(...this.meshes);
    for (const m of new Set(this.mats)) if (m.userData.u) tuneSurface(m, L);
  }
}
