// Everything standing in the trench. Rule of the place: it all points down-slope (-Z).
import * as THREE from 'three';
import { Kit, box, cyl, sph, tor, cap, lathe, tube, displace, V, glow, seg, atLeast } from './kit.js';
import { surf, shared } from './surface.js';
import { rng, noise3, clamp, lerp, smooth } from './noise.js';
import { field } from './terrain.js';
import { at, groundAt, STAIR, ZONES } from './layout.js';
import { suitMats } from './suit.js';
import { Hand, theThing } from './drawings.js';

const PI = Math.PI, UP = V(0, 1, 0);
const zone = (id) => ZONES.find((z) => z.id === id);
export const ground = (x, z) => groundAt(x, z) + 0.06;
/** Instance a Kit: one InstancedMesh per material. */
export function instance(kit, mats, name, shadow = true, thin = false) {
  const g = new THREE.Group(); g.name = name; const src = kit.build();
  for (const c of src.children) { const im = new THREE.InstancedMesh(c.geometry, c.material, mats.length); mats.forEach((m, i) => im.setMatrixAt(i, m)); im.castShadow = shadow && c.castShadow; im.receiveShadow = true; im.computeBoundingSphere(); g.add(im); }
  g.userData.kit = true; g.userData.thin = thin; return g;
}
export const place = (x, y, z, ry = 0, s = 1, rx = 0, rz = 0) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), Array.isArray(s) ? V(...s) : V(s, s, s));
/** Split instances along the route so whole groups can be culled. */
export function byZ(mats, size = 24) { const m = new Map(); for (const q of mats) { const k = Math.floor(q.elements[14] / size); if (!m.has(k)) m.set(k, []); m.get(k).push(q); } return [...m.values()]; }

// ---- Amber beacons: the lure ---------------------------------------------
export function beacons(tex) {
  const out = {}, steel = surf(tex.metal, { color: 0x34373a, rough: 0.45, metal: 0.8, scale: 3, wear: 0.4, grime: 0.35 }), cage = surf(tex.metal, { color: 0x7b7468, rough: 0.35, metal: 0.95, scale: 4, wear: 0.2, grime: 0.2 });
  const paper = surf(tex.metal, { color: 0x4d5a50, rough: 0.6, scale: 5, wear: 0.4, grime: 0.6 });
  for (const id of ['sill', 'garden', 'array', 'narrows', 'fall', 'station', 'stair']) {
    const z = zone(id), g = new THREE.Group(), k = new Kit(), x = z.at[0], zz = z.at[2]; g.name = 'beacon_' + id; g.position.set(x, ground(x, zz), zz);
    k.add(steel, lathe([[0.0, -0.35], [0.018, -0.1], [0.022, 0.6], [0.05, 0.7], [0.062, 0.74], [0.062, 0.77], [0, 0.77]], 20)); k.add(steel, cyl(0.075, 0.09, 0.02, 24), [0, 0.03, 0]);
    k.add(cage, lathe([[0.07, 0.95], [0.074, 0.965], [0.05, 0.995], [0.015, 1.01], [0, 1.012]], 28)); for (let i = 0; i < 6; i++) { const a = (i / 6) * PI * 2; k.add(cage, tube([[Math.cos(a) * 0.055, 0.765, Math.sin(a) * 0.055], [Math.cos(a) * 0.079, 0.86, Math.sin(a) * 0.079], [Math.cos(a) * 0.068, 0.96, Math.sin(a) * 0.068]], 0.0035, 10, 6)); }
    k.add(cage, tor(0.078, 0.003, 36, 6), [0, 0.86, 0], [PI / 2, 0, 0]);
    if (id === 'narrows' || id === 'fall' || id === 'stair') { k.add(paper, box(0.085, 0.13, 0.034, 0.008, 3), [0.045, 0.52, 0.03], [0, 0.35, 0.07]); k.add(cage, tor(0.028, 0.0035, 22, 6), [0.0, 0.56, 0], [PI / 2, 0, 0]); k.add(cage, tor(0.028, 0.0035, 22, 6), [0.0, 0.48, 0], [PI / 2, 0, 0]); for (let i = 0; i < 3; i++) k.add(steel, box(0.05, 0.004, 0.003, 0.001), [0.05, 0.5 + i * 0.012, 0.05], [0, 0.35, 0.07]); }
    g.add(k.build());
    const mat = new THREE.MeshBasicMaterial({ toneMapped: false }); const bulb = new THREE.Mesh(sph(0.046, 24, 18), mat); bulb.scale.y = 1.55; bulb.position.y = 0.86; g.add(bulb);
    const st = { level: 0.42, target: 0.42, pulse: 0, mat, pos: V(x, g.position.y + 0.86, zz), color: V(1, 0.47, 0.12), seed: x * 3.1 };
    st.update = (dt, t) => { st.level += (st.target - st.level) * (1 - Math.exp(-dt * (st.target < st.level ? 14 : 1.6))); st.pulse *= Math.exp(-dt * 1.3); const b = st.level * (0.82 + 0.18 * Math.sin(t * 1.25 + st.seed)) + st.pulse; st.now = b; mat.color.setRGB(0.05 + 7 * b, 0.025 + 3.1 * b, 0.01 + 0.75 * b); };
    g.userData = st; out[id] = g;
  }
  return out;
}
// ---- The honest guide line: rope bolted to rock, Sill to Choir only --------
export function guideLine(tex) {
  const g = new THREE.Group(); g.name = 'guide_line'; const rope = surf(tex.weave, { color: 0xf2ecd6, rough: 0.8, scale: 8, bump: 0.7, grime: 0.15, vertex: 'transformed += normal * clamp( distance( position, cameraPosition ) * .0017 - .006, 0., .04 );', emit: 'totalEmissiveRadiance += vec3( .010, .012, .011 );' }), steel = surf(tex.metal, { color: 0x7d7f80, rough: 0.4, metal: 0.9, scale: 4, grime: 0.6 });
  const tag = new THREE.MeshStandardMaterial({ color: 0xd8dde0, roughness: 0.25, metalness: 0.1 }); const pins = []; const r = rng(12);
  for (let z = 5; z > -147; z -= 5.2 + r()) { let x = at('x', z) - lerp(1.1, 1.6, r()); const h = 0.52 + r() * 0.15; while (x < at('x', z) - 0.3 && field(x, ground(x, z) + h, z) < 0.35) x += 0.1; pins.push(V(x, ground(x, z) + h, z)); }
  /** Up out of any rock it would run through. */ const clear = (w) => { for (let i = 0; i < 40 && field(w.x, w.y, w.z) < 0.06; i++) w.y += 0.04; return w; };
  for (let c = 0; c < pins.length - 1; c += 5) {
    const seg = pins.slice(c, c + 6), k = new Kit(), pts = []; seg.forEach((p, i) => { pts.push(p); if (i < seg.length - 1) { const q = seg[i + 1]; for (const u of [0.17, 0.33, 0.5, 0.67, 0.83]) { const w = p.clone().lerp(q, u); w.y = Math.max(w.y - Math.sin(u * PI) * 0.2, ground(w.x, w.z) + 0.06); pts.push(clear(w)); } } });
    k.add(rope, tube(pts, 0.014, pts.length * 4, 6));
    seg.slice(0, 5).forEach((p, i) => { k.add(steel, cyl(0.012, 0.016, 0.95, 8), [p.x, p.y - 0.42, p.z], [0.05, 0, 0.04]); k.add(steel, tor(0.024, 0.006, 18, 6), [p.x, p.y, p.z]); if ((c + i) % 2 === 0) k.add(tag, box(0.045, 0.028, 0.003, 0.001), [p.x, p.y - 0.045, p.z + 0.014], [0, 0.3, 0]); });
    g.add(k.build());
  }
  return g;
}
// ---- The Garden ------------------------------------------------------------
export function garden(tex) {
  const g = new THREE.Group(); g.name = 'garden'; const r = rng(77), Z = zone('garden'), cz = -90;
  const lattice = `float th = atan( vTriN.z, vTriN.x ) / 6.28318; vec2 lq = vec2( th * 22.0, vTriP.y * 26.0 ); vec2 l1 = abs( fract( vec2( lq.x + lq.y, lq.x - lq.y ) * .5 ) - .5 ); float lat = max( smoothstep( .30, .38, max( l1.x, l1.y ) ), smoothstep( .42, .47, abs( fract( lq.y * .25 ) - .5 ) ) ); lat = max( lat, step( .985, abs( vTriN.y ) ) ); if ( lat < .35 ) discard;`;
  const fres = (c, k) => `{ float fr = pow( 1. - abs( dot( normalize( vViewPosition ), normal ) ), 2.5 ); totalEmissiveRadiance += ${c} * fr * ${k}; }`;
  const glassM = surf(tex.rubber, { color: 0xdfe9ea, rough: 0.22, scale: 3, bump: 0.25, grime: 0.12, side: THREE.DoubleSide, physical: true, albedo: lattice, liteAlbedo: true, emit: fres('vec3(.010,.020,.024)', '1.0'), vertex: 'transformed.x += sin( uTime * .5 + instanceMatrix[3].x ) * .012 * position.y * position.y; ' });
  const fanM = surf(tex.flesh, { color: 0xd9c0b4, rough: 0.7, scale: 4, bump: 0.5, grime: 0.1, tint: 0xffd6c8, vertex: 'transformed.z -= .18 * position.y * position.y * ( 1. + .12 * sin( uTime * .6 + instanceMatrix[3].z ) ); transformed.x += sin( uTime * .45 + instanceMatrix[3].x + position.y ) * .02 * position.y;' });
  const stalkM = surf(tex.flesh, { color: 0xe8dcc6, rough: 0.6, scale: 5, bump: 0.4, grime: 0.15, vertex: 'float b2 = position.y * position.y; transformed.z -= .13 * b2; transformed.x += sin( uTime * .4 + instanceMatrix[3].x ) * .02 * b2;' });
  const spot = (n, min, max, sMin, sMax, tight = 1) => { const m = []; let guard = 0; while (m.length < n && guard++ < n * 30) { const a = r(), z = cz + (r() - 0.5) * 48 * tight, w = at('w', z), side = r() < 0.5 ? -1 : 1, off = lerp(min, Math.min(max, w * 0.96), Math.pow(a, 0.8)); const x = at('x', z) + side * off; if (Math.hypot(x - Z.at[0], z - Z.at[2]) < 1.4) continue; m.push(place(x, ground(x, z) - 0.06, z, r() * 0.5 - 0.25, lerp(sMin, sMax, Math.pow(r(), 1.8)), (r() - 0.5) * 0.16, (r() - 0.5) * 0.2)); } return m; };
  // Venus-basket tubes in clusters, broad vases, and tall chandeliers.
  const vaseA = new Kit(); for (let i = 0; i < 5; i++) { const a = i * 1.26 + 0.4, d = i ? 0.17 : 0, h = [1.15, 0.8, 0.95, 0.62, 0.74][i]; vaseA.add(glassM, lathe([[0.03, 0], [0.05, 0.12 * h], [0.085, 0.5 * h], [0.115, 0.85 * h], [0.122, 0.97 * h], [0.1, h], [0.0, h * 1.02]], 14, 9), [Math.cos(a) * d, 0, Math.sin(a) * d], [Math.sin(a) * 0.16 * (i ? 1 : 0), 0, -Math.cos(a) * 0.16 * (i ? 1 : 0)]); }
  const vaseB = new Kit(); vaseB.add(glassM, lathe([[0.04, 0], [0.05, 0.25], [0.16, 0.42], [0.34, 0.66], [0.42, 0.95], [0.38, 0.98], [0.28, 0.7], [0.1, 0.5]], 22, 15)); vaseB.add(glassM, lathe([[0.03, 0], [0.04, 0.2], [0.12, 0.32], [0.22, 0.5], [0.24, 0.66], [0.2, 0.67], [0.1, 0.42]], 18, 12), [0.36, 0, 0.12], [0, 0, -0.22]);
  const chand = new Kit(); chand.add(stalkM, tube([[0, 0, 0], [0.02, 0.8, 0], [-0.02, 1.7, 0.02], [0, 2.3, 0]], (t) => 0.024 - t * 0.008, 24, 8)); for (let j = 0; j < 4; j++) for (let i = 0; i < 6; i++) { const a = (i / 6) * PI * 2 + j * 0.5, y = 1.05 + j * 0.36, L = 0.42 - j * 0.07, c = Math.cos(a), s = Math.sin(a); chand.add(stalkM, tube([[0, y, 0], [c * L * 0.6, y + 0.1, s * L * 0.6], [c * L, y + 0.03, s * L]], (t) => 0.009 - t * 0.004, 6, 4)); chand.add(glassM, sph(0.062 - j * 0.006, 8, 6), [c * L, y - 0.02, s * L], null, [1, 1.35, 1]); }
  for (const m of byZ(spot(46, 2.6, 13, 0.7, 1.9), 16)) g.add(instance(vaseA, m, 'sponges', true, true)); for (const m of byZ(spot(34, 2.8, 13, 0.7, 2.0), 16)) g.add(instance(vaseB, m, 'vases', true, true)); for (const m of byZ(spot(22, 3.0, 12, 0.8, 1.7), 24)) g.add(instance(chand, m, 'chandeliers', true, true));
  // Branching fans.
  for (let v = 0; v < 2; v++) { const fan = new Kit(), rr = rng(5 + v); const grow = (x, y, a, L, w, d) => { const x2 = x + Math.sin(a) * L, y2 = y + Math.cos(a) * L, b = (rr() - 0.5) * 0.05; fan.add(fanM, tube([[x, y, 0], [(x + x2) / 2 + b, (y + y2) / 2, b * 0.4], [x2, y2, 0]], (t) => w * (1 - 0.3 * t), 3, 5)); if (d <= 0) return; const n = d > 3 ? 3 : 2; for (let i = 0; i < n; i++) grow(x2, y2, a * 0.86 + (i - (n - 1) / 2) * (0.62 + rr() * 0.25), L * (0.72 + rr() * 0.12), w * 0.66, d - 1); }; grow(0, -0.05, 0, 0.38, 0.026, 4); for (const m of byZ(spot(26, 2.6, 13.5, 0.7, 1.8), 24)) g.add(instance(fan, m, 'fans', true, true)); }
  // Sea lilies: a stalk with a nodding crown.
  const lily = new Kit(); lily.add(stalkM, tube([[0, 0, 0], [0.03, 0.45, 0], [0, 0.95, 0]], 0.009, 16, 6)); for (let i = 0; i < 12; i++) { const a = (i / 12) * PI * 2, c = Math.cos(a), s = Math.sin(a); lily.add(stalkM, tube([[0, 0.94, 0], [c * 0.07, 1.0, s * 0.07], [c * 0.15, 1.12, s * 0.15], [c * 0.13, 1.25, s * 0.13]], (t) => 0.0065 - t * 0.0052, 8, 4)); }
  for (const m of byZ(spot(80, 3.4, 12, 0.6, 1.35), 24)) g.add(instance(lily, m, 'lilies', false, true));
  // Fish: small, pale, half transparent, with working gills and live eyes.
  const N = 84, fishU = { uAlive: { value: 1 } }, fv = 'float tl = clamp( ( position.z + .02 ) / .16, 0., 1. ); transformed.x += sin( position.z * 26. - uTime * 7. * ( .8 + .4 * fract( instanceMatrix[3].x ) ) ) * .017 * tl * uAlive; transformed.x *= 1. + .10 * sin( uTime * 2.2 + instanceMatrix[3].x * 5. ) * smoothstep( -.035, -.06, position.z ) * smoothstep( -.10, -.08, position.z );';
  const fishM = surf(tex.flesh, { color: 0xb08f88, rough: 0.38, scale: 5, bump: 0.25, grime: 0, tint: 0xffb8b0, physical: true, uniforms: fishU, vertPars: 'uniform float uAlive;', vertex: fv, emit: fres('vec3(.030,.022,.022)', '1.0'), side: THREE.DoubleSide }), eyeM = surf(tex.rubber, { color: 0x050506, rough: 0.05, bump: 0, grime: 0, physical: true, clearcoat: 1, clearcoatRoughness: 0.03, uniforms: fishU, vertPars: 'uniform float uAlive;', vertex: fv });
  const fk = new Kit(), body = tube([[0, 0, -0.105], [0, 0.004, -0.06], [0, 0.002, 0.02], [0, 0, 0.15]], (t) => 0.004 + 0.03 * Math.pow(Math.sin(Math.pow(t, 0.55) * PI), 0.8) * (1 - t * 0.45), 18, 9, 1); fk.add(fishM, body, null, null, [0.72, 1, 1]);
  const finStrip = (pts) => { const p = [], ix = []; pts.forEach(([z, a, b], i) => { p.push(0, a, z, 0, b, z); if (i) { const q = i * 2; ix.push(q - 2, q - 1, q, q, q - 1, q + 1); } }); const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); q.setIndex(ix); q.computeVertexNormals(); return q; };
  fk.add(fishM, finStrip([[-0.04, 0.026, 0.03], [0, 0.026, 0.044], [0.06, 0.016, 0.034], [0.12, 0.005, 0.018], [0.165, 0, 0.004]])); fk.add(fishM, finStrip([[0, -0.024, -0.03], [0.05, -0.018, -0.034], [0.12, -0.005, -0.018], [0.165, 0, -0.004]])); for (const s of [-1, 1]) { fk.add(fishM, finStrip([[-0.05, 0, 0.004], [-0.02, 0.006, -0.02], [0.012, 0, -0.03]]), [s * 0.017, -0.006, 0.0], [0, s * 0.5, s * 0.9]); fk.add(eyeM, sph(0.0062, 12, 10), [s * 0.0145, 0.009, -0.082]); }
  const fg = instance(fk, Array.from({ length: N }, () => new THREE.Matrix4()), 'fish', false); fg.children.forEach((c) => { c.frustumCulled = false; }); g.add(fg);
  const fish = Array.from({ length: N }, (_, i) => { const z = -92 + (r() - 0.5) * 34, x = at('x', z) + (r() - 0.5) * 13, near = i < 26; const X = near ? Z.at[0] + (r() - 0.5) * 7 : x, ZZ = near ? Z.at[2] - 1 + (r() - 0.6) * 9 : z; return { x: X, z: ZZ, y: ground(X, ZZ) + 0.5 + r() * 2.3, a: r() * 6.28, rad: 0.5 + r() * 1.5, sp: (0.3 + r() * 0.35) * (r() < 0.5 ? -1 : 1), s: 0.9 + r() * 1.1, yaw: r() * 6.28, turn: 0, px: X, pz: ZZ, py: 0, bob: r() * 6.28 }; });
  const st = { still: 0, target: 0, leaver: 0 }, mt = new THREE.Matrix4(), qt = new THREE.Quaternion(), eu = new THREE.Euler(0, 0, 0, 'YXZ'), P = V(0, 0, 0), S = V(1, 1, 1);
  st.update = (dt, t) => {
    st.still += (st.target - st.still) * (1 - Math.exp(-dt * 0.9)); const mv = 1 - smooth(0, 0.9, st.still); fishU.uAlive.value = mv * 0.95 + 0.012;
    fish.forEach((f, i) => { f.a += dt * f.sp * mv; const tx = f.x + Math.cos(f.a) * f.rad, tz = f.z + Math.sin(f.a) * f.rad, k = 1 - Math.exp(-dt * 1.2); f.px += (tx - f.px) * k * mv; f.pz += (tz - f.pz) * k * mv; f.py = f.y + Math.sin(t * 0.4 + f.bob) * 0.12 * mv + Math.sin(t * 0.8 + f.bob) * 0.004;
      let want = Math.atan2(-Math.cos(f.a + (f.sp > 0 ? 1.571 : -1.571)), -Math.sin(f.a + (f.sp > 0 ? 1.571 : -1.571))); if (st.still > 0.12 + (i % 9) * 0.07) want = 0; let d = Math.atan2(Math.sin(want - f.yaw), Math.cos(want - f.yaw)); f.yaw += d * (1 - Math.exp(-dt * (want === 0 ? 1.6 : 2.5)));
      if (i === 3 && st.leaver > 0) { st.leaver += dt; const u = st.leaver; f.yaw += (2.6 - f.yaw) * smooth(0.3, 2, u) * 0.06; if (u > 1.8) { f.px += -Math.sin(f.yaw) * dt * 0.8; f.pz += -Math.cos(f.yaw) * dt * 0.8; } }
      eu.set(-0.16 * st.still, f.yaw, 0); mt.compose(P.set(f.px, f.py, f.pz), qt.setFromEuler(eu), S.setScalar(f.s * 1.25)); for (const c of fg.children) c.setMatrixAt(i, mt); });
    for (const c of fg.children) c.instanceMatrix.needsUpdate = true;
  };
  g.userData = st; st.focus = V(Z.at[0] - 0.4, ground(Z.at[0], Z.at[2]) + 1.5, Z.at[2] - 2.2); return g;
}
// ---- The Choir -------------------------------------------------------------
export function choir(tex) {
  const g = new THREE.Group(); g.name = 'choir'; const steel = surf(tex.metal, { color: 0x6d7274, rough: 0.42, metal: 0.85, scale: 1.4, wear: 0.5, grime: 0.55 }), dark = surf(tex.rubber, { color: 0x1a1d1f, rough: 0.6, scale: 4, grime: 0.4 }), yel = surf(tex.metal, { color: 0xb8892c, rough: 0.5, scale: 2, wear: 0.8, grime: 0.55 });
  const amber = glow(0xff8a24, 5), [cx, , cz] = [-5, 0, -161], k = new Kit(), H = 8.6;
  const tri = [0, 1, 2].map((i) => [Math.cos((i * PI * 2) / 3) * 0.17, Math.sin((i * PI * 2) / 3) * 0.17]);
  for (const [x, z] of tri) k.add(steel, cyl(0.02, 0.024, H, 8), [x, H / 2, z]); for (let j = 0; j < 17; j++) for (let i = 0; i < 3; i++) { const a = tri[i], b = tri[(i + 1) % 3], y = 0.3 + j * 0.5; k.add(steel, tube([[a[0], y, a[1]], [b[0], y + (j % 2 ? 0.46 : 0), b[1]]], 0.0085, 2, 5)); }
  k.add(dark, cyl(0.55, 0.7, 0.22, 24), [0, 0.06, 0]); for (let i = 0; i < 3; i++) { const a = (i * PI * 2) / 3 + PI / 3; k.add(steel, tube([[Math.cos(a) * 0.12, 1.7, Math.sin(a) * 0.12], [Math.cos(a) * 1.25, 0, Math.sin(a) * 1.25]], 0.022, 3, 7)); }
  // Hydrophones: long black capsules in cages, every one tipped to face the slope and the ground.
  [2.5, 4.2, 5.9, 7.5].forEach((y, i) => k.at([0, y, -0.18], [-0.72 - i * 0.05, 0, 0], () => { k.add(steel, cyl(0.03, 0.03, 0.3, 10), [0, 0, -0.1], [PI / 2, 0, 0]); k.add(yel, cyl(0.085, 0.085, 0.13, 22), [0, 0, -0.27], [PI / 2, 0, 0]); k.add(dark, cap(0.07, 0.46, 20), [0, 0, -0.6], [PI / 2, 0, 0]); for (let q = 0; q < 6; q++) { const a = (q / 6) * PI * 2, c = Math.cos(a) * 0.12, s = Math.sin(a) * 0.12; k.add(steel, tube([[c * 0.8, s * 0.8, -0.33], [c, s, -0.6], [c * 0.75, s * 0.75, -0.88], [0, 0, -0.97]], 0.006, 12, 5)); } k.add(steel, tor(0.12, 0.006, 26, 6), [0, 0, -0.6]); }));
  k.add(dark, tube([[0.1, 0.2, 0.1], [0.13, 3, 0.09], [0.1, 6, 0.1], [0.02, 8.4, 0.02]], 0.02, 40, 6)); k.add(steel, lathe([[0, 8.95], [0.05, 8.9], [0.1, 8.7], [0.17, 8.6]], 16)); k.add(amber, sph(0.038, 14, 10), [0, 1.42, 0.2]); k.add(steel, tor(0.05, 0.01, 18, 6), [0, 1.42, 0.19]);
  const masts = [], lamps = []; for (let i = 0; i < 11; i++) { const a = (i / 11) * PI * 2 + 0.29, x = cx + Math.cos(a) * 12.5, z = cz + Math.sin(a) * 10.5; masts.push(place(x, ground(x, z) - 0.05, z, 0, lerp(0.86, 1.14, ((i * 7) % 11) / 10), 0, 0)); lamps.push(V(x, ground(x, z) + 1.4, z + 0.2)); }
  g.add(instance(k, masts, 'masts'));
  // Trunk cables to the junction and its console.
  const jx = cx + 2.6, jz = cz + 0.8, jy = ground(jx, jz), c = new Kit(); for (let i = 0; i < 11; i++) { const a = (i / 11) * PI * 2 + 0.29, pts = []; for (let u = 0; u <= 1.001; u += 0.1) { const w = Math.sin(u * 9 + i) * 0.45 * Math.sin(u * PI), x = lerp(cx + Math.cos(a) * 12.5, jx, u) - Math.sin(a) * w, z = lerp(cz + Math.sin(a) * 10.5, jz, u) + Math.cos(a) * w; pts.push(V(x, ground(x, z) + 0.0 + 0.03 * Math.sin(u * 14 + i), z)); } c.add(dark, tube(pts, 0.032, 40, 6)); }
  c.at([jx, jy, jz], [0, 0.35, 0], () => { c.add(steel, cyl(0.6, 0.7, 0.35, 32), [0, 0.13, 0]); c.add(yel, box(0.86, 0.66, 0.5, 0.05, 4), [0, 0.62, 0]); c.add(dark, box(0.9, 0.07, 0.56, 0.025, 3), [0, 0.98, 0]); c.at([0, 1.13, 0.03], [-0.62, 0, 0], () => { c.add(dark, box(0.72, 0.42, 0.09, 0.03, 4)); for (let i = 0; i < 5; i++) c.add(steel, cyl(0.014, 0.016, 0.03, 12), [0.3, 0.14 - i * 0.06, 0.055], [PI / 2, 0, 0]); }); for (const s of [-1, 1]) c.add(steel, tube([[s * 0.47, 0.35, 0.2], [s * 0.53, 0.7, 0.28], [s * 0.47, 1.05, 0.22]], 0.016, 14, 8)); for (let i = 0; i < 4; i++) c.add(steel, cyl(0.045, 0.045, 0.07, 16), [-0.27 + i * 0.18, 0.48, 0.27], [PI / 2, 0, 0]); });
  g.add(c.build());
  const cv = new OffscreenCanvas(512, 256), x2 = cv.getContext('2d'), ct = new THREE.CanvasTexture(cv); ct.colorSpace = THREE.SRGBColorSpace; const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.3), new THREE.MeshBasicMaterial({ map: ct, color: new THREE.Color(1.5, 1.5, 1.5) })); const piv = new THREE.Group(); piv.position.set(jx, jy, jz); piv.rotation.y = 0.35; const p2 = new THREE.Group(); p2.position.set(0, 1.13, 0.03); p2.rotation.x = -0.62; scr.position.set(-0.05, 0, 0.0465); p2.add(scr); piv.add(p2); g.add(piv);
  let acc = 1; const st = { amber, lamps, console: V(jx, jy + 1.15, jz), level: 1, flat: 1 };
  st.update = (dt, t) => { acc += dt; if (acc < 0.1) return; acc = 0; x2.fillStyle = '#070402'; x2.fillRect(0, 0, 512, 256); x2.strokeStyle = 'rgba(255,150,60,.16)'; x2.lineWidth = 1; for (let i = 0; i < 9; i++) { x2.beginPath(); x2.moveTo(0, 30 + i * 25); x2.lineTo(512, 30 + i * 25); x2.stroke(); } x2.fillStyle = '#ffa64a'; x2.font = '600 22px sans-serif'; x2.fillText('CHOIR  200 / 200  LIVE', 16, 28); x2.fillText('−∞ dB', 424, 28); x2.strokeStyle = '#ffb560'; x2.lineWidth = 3; x2.beginPath(); x2.moveTo(0, 138); x2.lineTo((t * 90) % 512, 138); x2.stroke(); x2.globalAlpha = 0.35; x2.beginPath(); x2.moveTo((t * 90) % 512 + 14, 138); x2.lineTo(512, 138); x2.stroke(); x2.globalAlpha = 1; ct.needsUpdate = true; }; g.userData = st; return g;
}
// ---- Whale Fall ------------------------------------------------------------
function whaleKit(m, hi) {
  const k = new Kit(), S = hi ? atLeast(16, 9) : 9, R = hi ? atLeast(8, 5) : 5, r = rng(9), L = 17; // head toward -Z; spine crest at y ~ 1 (unit = rib height)
  const spine = (z) => V(Math.sin(Math.max(0, z) * 0.11) * 0.25 - smooth(1.2, -2.2, z) * 0.62, z < -1 ? 0.98 - smooth(-1, -5, z) * 0.35 : 0.98 - Math.pow(Math.max(0, z - 7) / 9, 1.4) * 0.9, z), n = hi ? 40 : 24;
  for (let i = 0; i < n; i++) { const u = i / (n - 1), z = lerp(-1.6, 14.5, u), p = spine(z), s = 0.055 * Math.sin(lerp(0.75, 2.95, u)) + 0.012; k.add(m, lathe([[0, -0.115], [s * 1.12, -0.11], [s * 0.86, 0], [s * 1.12, 0.11], [0, 0.115]], hi ? 14 : 8, hi ? 10 : 0), [p.x, p.y, p.z], [PI / 2, 0, 0]); k.add(m, box(0.02, s * 4.4, 0.13, 0.008, 1), [p.x, p.y + s * 2.6, p.z + 0.05], [0.28, 0, 0]); if (u < 0.75) for (const q of [-1, 1]) k.add(m, tube([[p.x + q * s * 0.6, p.y, p.z], [p.x + q * s * 2.4, p.y - 0.012, p.z + 0.02], [p.x + q * s * 4.2, p.y - 0.05, p.z + 0.09]], (t) => 0.036 * (1 - 0.6 * t * t), hi ? 7 : 3, hi ? 8 : 5, 0.22)); }
  for (let i = 0; i < 13; i++) for (const q of [-1, 1]) { const u = i / 12, z = lerp(-0.7, 6.6, u), p = spine(z), w = 0.86 * Math.sin(lerp(0.9, 2.5, u)), broken = r() < 0.09, y1 = broken ? 0.45 : lerp(-0.08, 0.12, u * u); k.add(m, tube([[p.x + q * 0.09, p.y, z], [p.x + q * w * 0.62, p.y + 0.09, z + 0.12], [p.x + q * w * 1.04, 0.6, z + 0.3], [p.x + q * w * 0.98, lerp(0.6, y1, 0.6), z + 0.42], [p.x + q * w * 0.8, y1, z + 0.44]], (t) => (0.036 - 0.014 * t) * (0.85 + 0.3 * Math.sin(t * PI)), S, R, 0.62)); }
  // Skull: broad cranium running to a long arched beak, with two bowed jaw bones. Nose to the ground.
  k.at([-0.72, 0.60, -2.35], [-0.2, 0, 0], () => {
    k.add(m, skullLoft(hi));
    for (const q of [-1, 1]) { k.add(m, sph(0.075, 14, 10), [q * 0.09, -0.05, 0.42], null, [1, 1.15, 0.8]); k.add(m, tube([[q * 0.62, -0.10, 0.1], [q * 0.98, -0.2, -0.7], [q * 0.92, -0.27, -1.9], [q * 0.5, -0.3, -3.1], [q * 0.1, -0.31, -3.8]], (t) => 0.105 * (1 - t * 0.5), S + 6, R, 1.35)); }
  }, [0.6, 0.95, 1]);
  for (const q of [-1, 1]) { k.add(m, displace(sph(0.34, 14, 10), () => 0), [q * 0.86, 0.36, -0.5], [0.2, 0, q * 0.4], [0.16, 1, 0.9]); k.add(m, tube([[q * 1.0, 0.16, -0.4], [q * 1.25, 0.02, 0.1], [q * 1.45, -0.02, 0.9]], (t) => 0.06 - 0.03 * t, 8, 6)); }
  return k;
}
/** Baleen whale skull as one lofted surface: flared back, eye arches, long narrow beak. */
function skullLoft(hi) {
  const Z = seg(hi ? 60 : 24, 14), A = seg(hi ? 36 : 14, 9), key = [[0, 0.02, 0.02, 0], [0.02, 0.26, 0.2, 0], [0.07, 0.5, 0.33, 0.02], [0.13, 0.66, 0.34, 0.03], [0.19, 0.56, 0.29, 0.05], [0.25, 0.62, 0.22, 0.05], [0.30, 0.42, 0.18, 0.07], [0.38, 0.33, 0.14, 0.1], [0.6, 0.24, 0.1, 0.1], [0.82, 0.14, 0.07, 0], [0.97, 0.05, 0.04, -0.13], [1, 0.005, 0.005, -0.15]];
  const v = (t, c) => { let i = 0; while (i < key.length - 2 && t > key[i + 1][0]) i++; const u = clamp((t - key[i][0]) / (key[i + 1][0] - key[i][0])); return lerp(key[i][c], key[i + 1][c], u * u * (3 - 2 * u)); }, pos = [], ix = [];
  for (let i = 0; i <= Z; i++) { const t = Math.pow(i / Z, 1.5), z = 0.42 - t * 4.1, w = v(t, 1), h = v(t, 2), y = v(t, 3); for (let j = 0; j < A; j++) { const a = (j / A) * PI * 2, c = Math.cos(a), s = Math.sin(a); let X = Math.sign(c) * Math.pow(Math.abs(c), 0.8) * w, Y = s * h * (s > 0 ? 1 - 0.25 * Math.abs(c) : 0.65); const eye = Math.exp(-((t - 0.185) ** 2) * 900) * Math.exp(-((s - 0.05) ** 2) * 7); X *= 1 - 0.42 * eye; const blow = Math.exp(-((t - 0.33) ** 2) * 500) * Math.max(0, s) * Math.exp(-(c * c) * 14); Y -= 0.13 * blow; Y += 0.05 * Math.exp(-(c * c) * 30) * Math.max(0, s) * smooth(0.28, 0.1, t); const n = noise3(X * 6, Y * 8, z * 5) * 0.03; pos.push(X * (1 + n), y + Y * (1 + n * 3), z); } }
  for (let i = 0; i < Z; i++) for (let j = 0; j < A; j++) { const a = i * A + j, b = i * A + ((j + 1) % A); ix.push(a, a + A, b, b, a + A, b + A); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
}
export function whaleFall(tex) {
  const g = new THREE.Group(); g.name = 'whale_fall'; const bone = surf(tex.flesh, { color: 0x9d957f, rough: 0.78, scale: 0.8, bump: 0.75, grime: 0.55, grimeColor: 0x4c4537, tint: 0xd8cdb0 });
  // The nave: one giant skeleton astride the route. The diver swims its length under the spine.
  const z0 = -283, H = 6.2, big = whaleKit(bone, true).build('nave'); big.scale.set(5.6, H, 2.35); const gx = at('x', -290); big.position.set(gx, ground(gx, -290) - 0.5, z0); big.rotation.set(-0.19, 0, 0); g.add(big);
  const b2 = big.clone(), x2 = at('x', -318); b2.scale.set(-5.3, 5.7, 2.3); b2.position.set(x2 + 0.2, ground(x2, -318) - 0.45, -312.5); g.add(b2); // a second arch over the light
  const r = rng(31), m = []; const put = (x, z, s, ry, rz) => m.push(place(x, ground(x, z) - 0.25 * s, z, ry, [s * 0.92, s, s * 0.52], -0.17, rz));
  for (let row = 0; row < 7; row++) for (const q of [-1, 1]) { const z = -263 - row * 10.5, w = at('w', z); put(at('x', z) + q * lerp(8.8, Math.max(9, w * 0.8), r()), z, 1.7 + r() * 1.5, (r() - 0.5) * 0.24, (r() - 0.5) * 0.3); if (w > 15) put(at('x', z) + q * (w * 0.98), z + 4, 1.4 + r() * 1.0, (r() - 0.5) * 0.3, q * 0.35); }
  put(at('x', -334) - 6.4, -336, 1.9, -0.06, -0.08);
  const small = whaleKit(bone, false); for (const q of byZ(m, 26)) g.add(instance(small, q, 'skeletons')); g.userData = { count: m.length + 1 }; return g;
}
// ---- The Parking Lot -------------------------------------------------------
export function rovers(tex) {
  const g = new THREE.Group(); g.name = 'rovers'; const [cx, , cz] = [-4.4, 0, -386]; const steel = surf(tex.metal, { color: 0x4a4f53, rough: 0.42, metal: 0.8, scale: 2, wear: 0.5, grime: 0.35 }), dark = surf(tex.rubber, { color: 0x17191b, rough: 0.6, scale: 4, grime: 0.35 });
  const lamps = [], cols = [0xc8871c, 0xb9bcb8, 0x9c3b22];
  cols.forEach((col, i) => {
    const foam = surf(tex.metal, { color: col, rough: 0.45, scale: 1.2, bump: 0.25, wear: 0.55, grime: 0.55 }), k = new Kit(), lm = glow(0xf0f6ff, 11), x = cx + (i - 1) * 3.1 - 0.4, z = cz;
    k.add(foam, box(1.42, 0.5, 1.9, 0.12, 5), [0, 1.33, 0]); k.add(foam, box(1.0, 0.1, 1.2, 0.04, 3), [0, 1.6, 0.15]); k.add(steel, tor(0.12, 0.022, 22, 8), [0, 1.72, 0.1]);
    for (const s of [-1, 1]) { k.add(steel, tube([[s * 0.66, 0.06, -0.98], [s * 0.66, 0.04, 0], [s * 0.66, 0.06, 0.98]], 0.04, 12, 8)); for (const q of [-0.8, 0, 0.8]) k.add(steel, box(0.05, 1.05, 0.05, 0.01, 2), [s * 0.66, 0.57, q]); k.add(steel, box(0.045, 0.05, 1.8, 0.01, 2), [s * 0.66, 0.6, 0]); k.at([s * 0.46, 0.75, 0.88], [0, s * 0.5, 0], () => { k.add(dark, lathe([[0.17, -0.12], [0.2, -0.05], [0.19, 0.1], [0.16, 0.12], [0.155, 0], [0.17, -0.12]], 26, 20), null, [PI / 2, 0, 0]); k.add(steel, cyl(0.045, 0.03, 0.2, 14), null, [PI / 2, 0, 0]); for (let b = 0; b < 4; b++) k.add(steel, box(0.05, 0.14, 0.01, 0.003), [Math.sin((b * PI) / 2) * 0.09, Math.cos((b * PI) / 2) * 0.09, 0], [0, 0.6, (-b * PI) / 2]); }); k.at([s * 0.42, 0.98, -0.98], [-0.42, 0, 0], () => { k.add(steel, lathe([[0, 0.12], [0.07, 0.1], [0.095, 0], [0.095, -0.05]], 22), null, [PI / 2, 0, 0]); k.add(lm, new THREE.CircleGeometry(0.078, 22), [0, 0, -0.046], [0, PI, 0]); }); k.add(steel, tube([[s * 0.4, 0.35, -0.9], [s * 0.52, 0.5, -1.25], [s * 0.42, 0.18, -1.5]], 0.034, 14, 8)); for (const q of [-1, 1]) k.add(steel, tube([[s * 0.42, 0.18, -1.5], [s * 0.42 + q * 0.05, 0.12, -1.58], [s * 0.42 + q * 0.015, 0.06, -1.68]], 0.013, 6, 5)); }
    k.add(steel, cyl(0.17, 0.17, 1.1, 24), [0.18, 0.5, 0.05], [PI / 2, 0, 0]); k.add(dark, cyl(0.13, 0.13, 0.9, 24), [-0.24, 0.42, 0], [PI / 2, 0, 0]); k.add(steel, lathe([[0, 0.09], [0.08, 0.085], [0.1, 0.02], [0.1, -0.08]], 24), [0, 0.8, -0.95], [-PI / 2 - 0.45, 0, 0]); k.add(dark, sph(0.07, 20, 14), [0, 0.775, -1.03]);
    for (const s of [-1, 1]) { k.add(steel, cyl(0.06, 0.06, 0.08, 18), [s * 0.5, 1.02, 0.97], [PI / 2, 0, 0]); k.add(lm, new THREE.CircleGeometry(0.045, 18), [s * 0.5, 1.02, 1.012]); }
    k.add(dark, tube([[0, 1.7, 0.1], [0.1, 1.95, 0.5], [0.45, 1.3, 1.3], [0.9, 0.1, 1.9], [0.5, 0.05, 2.7]], 0.017, 40, 6)); for (let q = 0; q < 6; q++) k.add(dark, tube([[-0.5 + q * 0.2, 1.08, -0.6 + q * 0.1], [-0.4 + q * 0.16, 0.85, -0.2], [-0.2 + q * 0.1, 0.6, 0.2]], 0.012, 12, 5));
    const o = k.build('rover_' + (i + 1)); o.position.set(x, ground(x, z), z); g.add(o); lamps.push({ mat: lm, base: lm.color.clone(), level: 1, target: 1, pos: V(x, o.position.y + 0.95, z - 1.1), dir: V(0, -0.42, -1).normalize() });
  });
  g.userData = { lamps, update(dt) { for (const l of lamps) { l.level += (l.target - l.level) * (1 - Math.exp(-dt * 16)); l.mat.color.copy(l.base).multiplyScalar(Math.max(0.002, l.level)); } } }; return g;
}
// ---- The Stair -------------------------------------------------------------
export function stair(tex) {
  const g = new THREE.Group(); g.name = 'stair_columns'; const basalt = surf(tex.rock, { color: 0x5c6064, rough: 0.72, scale: 0.42, bump: 1.0, grime: 0.55, grimeColor: 0x6d6556, wear: 0 }), R = 0.62, m = [], w = R * Math.sqrt(3), top = new Map();
  for (let row = 0; row < 52; row++) for (let c = -11; c <= 11; c++) { const x = (c + (row % 2) * 0.5) * w, z = STAIR.z0 + 1 - row * R * 1.5; if (z < STAIR.z1 - 8 && Math.abs(x) < 2.4) continue; const X = Math.abs(x), j = noise3(x * 1.7, 0, z * 1.7), side = Math.max(0, X - 2.5), treadZ = Math.round((z - STAIR.z0) / (R * 3)) * R * 3 + STAIR.z0; const y = at('y', X < 2.6 ? treadZ : z) + Math.pow(side, 1.35) * 0.8 * (0.75 + 0.8 * noise3(x * 0.4, 3, z * 0.18)) + j * (0.17 + Math.min(1.1, side * 0.4)); m.push(place(x, y, z, (j * 0.06), 1, j * 0.012, noise3(x, 8, z) * 0.02)); }
  const prism = lathe([[R * 0.985, -13], [R * 0.985, -0.045], [R * 0.93, 0], [0, 0.012]], 6), k = new Kit(); const gg = prism.toNonIndexed(); gg.computeVertexNormals(); k.add(basalt, gg, null, [0, PI / 6, 0]); for (const q of byZ(m, 12)) g.add(instance(k, q, 'columns')); return g;
}
// ---- The Room --------------------------------------------------------------
export function room(tex) {
  const g = new THREE.Group(); g.name = 'room'; const cx = 0, cz = -475.4, y0 = ground(cx, cz) - 0.03; g.position.set(cx, y0, cz); const uF = { uFall: { value: 0 } };
  // Slump: everything made of silt pours down and spreads out.
  const vp = 'uniform float uFall;', vx = 'float hf = max( transformed.y, 0. ); float ff = smoothstep( hf * .28, hf * .28 + .62, uFall * 1.25 ); float nn = sin( transformed.x * 23. + transformed.z * 17. ) * .5 + .5; transformed.y = mix( transformed.y, .03 + .07 * nn * exp( -dot( transformed.xz, transformed.xz ) * .5 ), ff ); transformed.xz *= 1. + ff * ( .25 + .4 * nn ) * hf;';
  const shell = 'float sh = smoothstep( .74, .80, texture2D( uGrime, vTriP.xz * 1.7 + vTriP.y ).b ); diffuseColor.rgb = mix( diffuseColor.rgb, vec3( .62, .58, .52 ), sh * .7 );';
  const silt = surf(tex.silt, { color: 0x7d7463, rough: 0.93, scale: 1.3, bump: 1.0, grime: 0.25, tint: 0xd9d2c4, uniforms: uF, vertPars: vp, vertex: vx, albedo: shell }), pale = surf(tex.silt, { color: 0x91887a, rough: 0.8, scale: 3.5, bump: 0.6, grime: 0.1, uniforms: uF, vertPars: vp, vertex: vx, albedo: shell }), k = new Kit(); const B = (m, x, y, z, w, h, d, r = 0.02, rot) => k.add(m, box(w, h, d, r, 2), [x, y, z], rot);
  // Operator's desk facing -Z, screens at the back. Proportions drift: too many drawers, legs of different lengths.
  B(silt, 0, 0.74, -0.55, 2.1, 0.07, 0.82, 0.028); for (const s of [-1, 1]) { B(silt, s * 0.82, 0.37, -0.55, 0.42, 0.72, 0.74, 0.02); for (let i = 0; i < (s > 0 ? 6 : 4); i++) { const n = s > 0 ? 6 : 4, h = 0.64 / n; B(pale, s * 0.82, 0.06 + h * (i + 0.5), -0.172, 0.36, h * 0.8, 0.025, 0.008); k.add(silt, tube([[s * 0.82 - 0.05, 0.06 + h * (i + 0.55), -0.155], [s * 0.82, 0.055 + h * (i + 0.5), -0.13], [s * 0.82 + 0.05, 0.06 + h * (i + 0.55), -0.155]], 0.007, 8, 6)); } }
  const scr = [[-0.62, 1.09, -0.74, 0.42, 0.33], [0, 1.13, -0.8, 0.0, 0.4], [0.62, 1.07, -0.72, -0.42, 0.31]]; scr.forEach(([x, y, z, ry, h]) => { k.at([x, y, z], [0.0, ry, 0], () => { k.add(silt, box(h * 1.42, h * 1.16, 0.3, 0.04, 3), [0, 0, -0.1]); k.add(pale, box(h * 1.3, h * 1.02, 0.03, 0.03, 3), [0, 0.01, 0.055]); k.add(silt, box(0.2, 0.14, 0.16, 0.03), [0, -h * 0.65, -0.06]); k.add(silt, box(0.34, 0.03, 0.26, 0.012), [0, -h * 0.65 - 0.075, -0.05]); }); });
  k.at([0, 0.79, -0.36], [0.06, 0, 0], () => { B(silt, 0, 0, 0, 0.56, 0.028, 0.2, 0.01); for (let r = 0; r < 4; r++) for (let c = 0; c < 13; c++) B(pale, -0.246 + c * 0.041, 0.021, -0.066 + r * 0.044, 0.033, 0.016, 0.033, 0.005); }); // keyboard
  // Desk lamp, phone, folders, chair, wall clock with no hands, a window that looks into rock.
  k.add(silt, cyl(0.09, 0.1, 0.03, 26), [-0.88, 0.79, -0.42]); k.add(silt, tube([[-0.88, 0.8, -0.42], [-0.96, 1.02, -0.5], [-0.8, 1.24, -0.46], [-0.7, 1.21, -0.42]], 0.012, 24, 8)); k.add(silt, lathe([[0.022, 0.09], [0.05, 0.06], [0.092, -0.03], [0.086, -0.03], [0.045, 0.045]], 28), [-0.68, 1.19, -0.41], [0.1, 0, 0.35]);
  k.add(silt, box(0.2, 0.05, 0.17, 0.02, 3), [0.88, 0.8, -0.42], [0.12, -0.3, 0]); k.add(silt, tube([[0.79, 0.85, -0.4], [0.8, 0.88, -0.41], [0.96, 0.88, -0.46], [0.97, 0.85, -0.46]], 0.019, 16, 8)); for (let i = 0; i < 5; i++) B(i % 2 ? pale : silt, 0.4 + (i % 3) * 0.008, 0.785 + i * 0.012, -0.3, 0.21, 0.01, 0.28, 0.002, [0, 0.1 * (i - 2), 0]);
  k.at([-0.28, 0, 0.62], [0, 2.75, 0], () => { B(silt, 0, 0.47, 0, 0.46, 0.08, 0.44, 0.035); B(silt, 0, 0.85, 0.22, 0.42, 0.5, 0.06, 0.03, [0.13, 0, 0]); k.add(silt, cyl(0.03, 0.03, 0.4, 14), [0, 0.25, 0]); for (let i = 0; i < 5; i++) { const a = i * 1.2566; k.add(silt, tube([[0, 0.09, 0], [Math.cos(a) * 0.28, 0.03, Math.sin(a) * 0.28]], 0.02, 5, 6)); } });
  k.add(silt, tor(0.17, 0.018, 36, 8), [1.42, 1.95, -1.1]); k.add(pale, cyl(0.16, 0.16, 0.02, 36), [1.42, 1.95, -1.12], [PI / 2, 0, 0]); for (let i = 0; i < 13; i++) { const a = (i / 13) * PI * 2; k.add(silt, box(0.012, 0.03, 0.01, 0.003), [1.42 + Math.sin(a) * 0.13, 1.95 + Math.cos(a) * 0.13, -1.105], [0, 0, -a]); }
  k.at([-1.55, 1.65, -1.05], [0, 0.35, 0], () => { for (const s of [-1, 0, 1]) { B(silt, s * 0.4, 0, 0, 0.05, 1.1, 0.07); if (s) B(silt, 0, s * 0.53, 0, 0.88, 0.06, 0.08); } B(silt, 0, 0.02, 0, 0.8, 0.035, 0.05); B(silt, 0, -0.58, 0.05, 0.98, 0.045, 0.2); });
  B(silt, 1.55, 0.95, -0.2, 0.34, 1.9, 1.1, 0.03); for (let j = 0; j < 4; j++) for (let i = 0; i < 9; i++) if ((i * 7 + j * 5) % 6) B((i + j) % 3 ? silt : pale, 1.37, 0.3 + j * 0.44, -0.64 + i * 0.105, 0.06, 0.3 + ((i * 3) % 4) * 0.015, 0.075, 0.008, [((i % 4) - 1.5) * 0.02, 0, 0]);
  // Mug with two handles; a child's drawing pressed into a sheet of shell.
  k.add(pale, lathe([[0, 0.004], [0.038, 0.004], [0.042, 0.02], [0.042, 0.098], [0.0375, 0.098], [0.036, 0.02], [0, 0.016]], 32), [-0.42, 0.777, -0.27]); for (const s of [-1, 1]) k.add(pale, tor(0.026, 0.0065, 20, 8, PI), [-0.42 + s * 0.041, 0.828, -0.27], [0, 0, -s * PI / 2]);
  k.traverse; const main = k.build('room_silt'); main.traverse((o) => { o.frustumCulled = false; }); g.add(main);
  // Nell's own doodle: the same spiral with the same long lines.
  const dh = new Hand(512, 640, 77, { col: '#3d352a', w: 3.4, passes: 2, wob: 1.6 }); dh.x.fillStyle = '#b8ad97'; dh.x.fillRect(0, 0, 512, 640); theThing(dh, 0.4, 0.5, 0.17, 1, 34, 0.24, 4); const dt_ = dh.texture();
  const draw = new THREE.Mesh(new THREE.PlaneGeometry(0.21, 0.262, 8, 8), new THREE.MeshStandardMaterial({ map: dt_, roughness: 0.95 })); const pp = draw.geometry.attributes.position; for (let i = 0; i < pp.count; i++) pp.setZ(i, Math.pow(Math.max(0, pp.getY(i) - 0.05) * 7, 2) * 0.02); draw.geometry.computeVertexNormals(); draw.position.set(-0.3, 1.16, -0.605); draw.position.set(0.29, 1.4, -0.72); draw.rotation.set(-0.08, -0.12, 0.05); g.add(draw);
  // Screens glow faintly, text mirrored.
  const sc = new OffscreenCanvas(256, 192), s = sc.getContext('2d'); s.fillStyle = '#0a0705'; s.fillRect(0, 0, 256, 192); s.save(); s.translate(256, 0); s.scale(-1, 1); s.fillStyle = '#caa06a'; s.font = '15px monospace'; ['LINE 4   D. SORLEY', 'STATUS   OPEN', '', 'ELAPSED  00:41:00', '', 'OPERATOR', '> N. SORLEY', '> _'].forEach((q, i) => s.fillText(q, 14, 28 + i * 20)); s.restore(); const st_ = new THREE.CanvasTexture(sc); st_.colorSpace = THREE.SRGBColorSpace; const scrM = new THREE.MeshBasicMaterial({ map: st_, color: new THREE.Color(0.5, 0.5, 0.5), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }); const screens = scr.map(([x, y, z, ry, h]) => { const p = new THREE.Mesh(new THREE.PlaneGeometry(h * 1.15, h * 0.88), scrM); p.position.set(x + Math.sin(ry) * 0.073, y + 0.01, z + Math.cos(ry) * 0.073); p.rotation.y = ry; g.add(p); return p; });
  // The one real thing.
  const sm = suitMats(tex), hk = new Kit(), pl = surf(tex.rubber, { color: 0x121314, rough: 0.35, scale: 10, bump: 0.3, grime: 0 }), foam = surf(tex.rubber, { color: 0x2b2624, rough: 0.95, scale: 14, bump: 1, grime: 0 }); hk.add(pl, tor(0.088, 0.0075, 40, 10, PI), [0, 0.085, 0], null, [1, 1.05, 2.2]); hk.add(foam, tor(0.084, 0.007, 30, 8, PI * 0.5), [0, 0.085, 0], [0, 0, PI * 0.25], [1, 1.05, 2.6]); for (const q of [-1, 1]) { hk.add(sm.steel, box(0.006, 0.05, 0.012, 0.002), [q * 0.088, 0.07, 0]); hk.add(pl, cyl(0.036, 0.04, 0.022, 32), [q * 0.09, 0.042, 0], [0, 0, PI / 2]); hk.add(foam, tor(0.027, 0.0115, 30, 10), [q * 0.074, 0.042, 0], [0, PI / 2, 0]); } hk.add(pl, tube([[-0.1, 0.03, 0], [-0.11, 0.0, -0.05], [-0.075, -0.012, -0.1], [-0.03, -0.01, -0.118]], 0.0035, 20, 6)); hk.add(foam, sph(0.011, 14, 10), [-0.026, -0.01, -0.119]); hk.add(pl, tube([[0.1, 0.02, 0], [0.13, -0.02, 0.03], [0.17, -0.012, 0.12], [0.08, -0.016, 0.2], [0.2, -0.014, 0.24], [0.3, -0.018, 0.1]], 0.0035, 50, 6));
  const headset = hk.build('headset'); headset.position.set(0.05, 0.818, -0.2); headset.rotation.set(-0.22, -0.5, 0.0); const led = glow(0xff8a24, 5); const ln = new THREE.Mesh(sph(0.0035, 10, 8), led); ln.position.set(0.103, 0.045, 0.012); headset.add(ln); g.add(headset);
  let fall = 0, going = 0; const W = (x, y, z) => V(cx + x, y0 + y, cz + z);
  g.userData = { headset, screens, mug: W(-0.42, 0.83, -0.27), drawing: W(0.29, 1.4, -0.72), headsetPos: W(0.05, 0.86, -0.2), lampPos: W(-0.67, 1.13, -0.4), get power() { return 1 - fall; }, collapse(now) { going = 1; if (now) fall = 0.999; }, reset() { main.children.forEach((c) => { c.castShadow = true; }); draw.position.y = 1.4; draw.rotation.x = -0.08; headset.visible = true; going = fall = 0; uF.uFall.value = 0; draw.visible = true; }, update(dt, t) { if (going) { fall = Math.min(1, fall + dt / 5.5); uF.uFall.value = fall; if (fall > 0.12) main.children.forEach((c) => { c.castShadow = false; }); draw.position.y = 1.4 - smooth(0.2, 0.6, fall) * 1.36; draw.rotation.x = -0.08 - smooth(0.2, 0.6, fall) * 1.45; } scrM.color.setScalar((0.24 + 0.06 * Math.sin(t * 9) * Math.sin(t * 1.7)) * Math.max(0, 1 - fall * 4)); } }; return g;
}

// ---- Along the way ---------------------------------------------------------
/** Leaning spires, fallen bone and lone sponges, so the lamp always has something to find. */
export function wayside(tex) {
  const g = new THREE.Group(); g.name = 'wayside'; const r = rng(404), solids = []; const rock = surf(tex.rock, { color: 0x6a6d70, rough: 0.8, scale: 0.5, bump: 1.1, grime: 0.7, grimeColor: 0x7a705e }), bone = surf(tex.flesh, { color: 0x9d957f, rough: 0.78, scale: 0.8, bump: 0.75, grime: 0.6, grimeColor: 0x4c4537 });
  const free = (z) => z < -26 && z > -398 && !(z < -72 && z > -112) && !(z < -140 && z > -182) && !(z < -192 && z > -252) && !(z < -262 && z > -318) && !(z < -368 && z > -396);
  const kits = [0, 1, 2].map((v) => { const k = new Kit(); const one = (x, z, h, w) => k.add(rock, displace(tube([[x, -0.8, z], [x + 0.06, h * 0.4, z - h * 0.10], [x - 0.05, h * 0.75, z - h * 0.27], [x, h, z - h * 0.44]], (t) => w * Math.pow(1 - t, 0.62) + 0.03, 16, 9, 0.8), (p) => noise3(p.x * 2.1 + v * 9, p.y * 1.3, p.z * 2.1) * w * 0.55)); one(0, 0, 3.4, 0.55); one(0.75, 0.4, [2.0, 1.4, 2.5][v], 0.36); if (v) one(-0.6, 0.5, 1.2, 0.3); return k; }), mats = [[], [], []];
  let i = 0; for (let z = -28; z > -398; z -= 2.7 + r() * 1.6) { if (!free(z)) continue; const w = at('w', z); if (w < 5.5) continue; const side = i++ % 2 ? 1 : -1; if (side > 0 && z > -50) continue; const off = Math.min(w * 0.85, lerp(3.9, 7.5, r())), s = lerp(0.6, 1.5, r() * r()), x = at('x', z) + side * off; mats[i % 3].push(place(x, ground(x, z), z, (r() - 0.5) * 0.5, s)); solids.push({ x, z: z - 0.3 * s, r: 0.5 * s, y0: -99, y1: ground(x, z) + 2.2 * s }); }
  kits.forEach((k, v) => { if (mats[v].length) for (const q of byZ(mats[v], 32)) g.add(instance(k, q, 'spires')); });
  // Bones scattered on the way out of the Whale Fall, all lying the same way.
  const b = new Kit(); b.add(bone, tube([[0, -0.15, 1.2], [0.1, 0.5, 0.4], [0.05, 0.85, -0.6], [0, 0.7, -1.7]], (t) => 0.085 - 0.04 * t, 14, 7, 0.65)); b.add(bone, lathe([[0, -0.2], [0.17, -0.19], [0.13, 0], [0.17, 0.19], [0, 0.2]], 12, 10), [0.8, 0.08, 0.2], [PI / 2, 0, 0.1]); b.add(bone, box(0.05, 0.42, 0.16, 0.02, 1), [0.8, 0.33, 0.24], [0.3, 0, 0]); const bm = []; for (let z = -319; z > -364; z -= 1.9) { const side = r() < 0.5 ? -1 : 1, x = at('x', z) + side * lerp(2.2, 6, r()); bm.push(place(x, ground(x, z), z, (r() - 0.5) * 0.5, lerp(0.7, 1.7, r()))); } for (const q of byZ(bm, 24)) g.add(instance(b, q, 'bones'));
  g.userData = { solids }; return g;
}
