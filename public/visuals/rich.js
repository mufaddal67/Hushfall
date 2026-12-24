// Extras for the highest graphics level: loose stone, small life and thicker
// growth. None of it is solid, clickable or part of the story, so a dive plays
// the same with or without it. Built the first time that level is used.
import * as THREE from 'three';
import { Kit, setDetail, tube, displace, V } from './kit.js';
import { surf } from './surface.js';
import { tuneSurface } from './lod.js';
import { rng, noise3, ridge3, lerp } from './noise.js';
import { at, dropAt, groundAt } from './layout.js';
import { ground, place, byZ } from './props.js';
import { THINGS, armKit } from './floor.js';

const PI = Math.PI;

export function buildRich(tex, { garden, deep }, L) {
  const g = new THREE.Group(); g.name = 'rich'; const r = rng(5151);
  /** One mesh per stretch of route. `far` = how close before it is drawn. */
  const put = (geo, mat, mats, far, shadow, size = 16, grow = 0) => { for (const q of byZ(mats, size)) {
    const m = new THREE.InstancedMesh(geo, mat, q.length); q.forEach((x, i) => m.setMatrixAt(i, x)); m.computeBoundingSphere(); m.boundingSphere.radius += grow; m.castShadow = shadow; m.receiveShadow = true;
    const z0 = m.boundingSphere.center.z; m.userData = { far, show: z0 < -490 ? (z) => z < -486 : (z) => z > -486 }; g.add(m);
  } };
  const one = (mat, build) => { const k = new Kit(); build(k, mat); return k.geometry(); };
  setDetail(L.detail);
  /** Try n random places on the floor between z0 and z1, `min`..`max` metres off the middle. */
  const scatter = (n, z0, z1, min, max, make, edge = 1) => { const out = []; for (let i = 0; i < n; i++) {
    const z = lerp(z0, z1, r()), w = at('w', z) * 0.98, lim = Math.min(max, w); if (lim <= min) continue;
    const x = at('x', z) + (r() < 0.5 ? -1 : 1) * lerp(min, lim, Math.pow(r(), edge)); if (dropAt(x, z) > 0.1) continue; const m = make(x, z); if (m) out.push(m);
  } return out; };

  // Loose stone, thickest where the walls shed it. Bigger pieces stay clear of the path.
  const stoneM = surf(tex.rock, { color: 0x5f5e5a, rough: 0.92, scale: 1.3, bump: 1.5, grime: 0.95, grimeColor: 0x7d735f });
  // Fallen slabs along the foot of the walls.
  for (let v = 0; v < 2; v++) {
    const geo = one(stoneM, (k, m) => { const slab = (x, y, z, s, q) => k.add(m, displace(new THREE.BoxGeometry(1, 0.55, 0.8, 9, 6, 8), (p) => noise3(p.x * 1.7 + v * 5 + x, p.y * 1.7, p.z * 1.7 + z) * 0.28 + ridge3(p.x * 3.1, p.y * 3.1 + v, p.z * 3.1) * 0.05), [x, y, z], q, s); slab(0, 0.12, 0, 1, [0.2, 0.3, 0.12]); slab(0.75, 0.02, 0.35, 0.55, [-0.2, 1.1, 0.3]); slab(-0.5, 0.0, 0.62, 0.38, [0.5, 2, 0]); });
    put(geo, stoneM, scatter(420, 28, -400, 4.2, 20, (x, z) => { const e = Math.abs(x - at('x', z)) / at('w', z); if (e < 0.5 || Math.hypot(x, z - 9) < 8 || (z < -140 && z > -182) || (z < -362 && z > -392 && e < 0.8)) return null; return place(x, ground(x, z) - 0.1, z, r() * 6.28, lerp(0.35, 1.5, Math.pow(r(), 2)), (r() - 0.5) * 0.4, (r() - 0.5) * 0.4); }, 0.5), 60, true, 16);
  }
  for (let v = 0; v < 3; v++) {
    const geo = one(stoneM, (k, m) => k.add(m, displace(new THREE.SphereGeometry(1, 10, 7), (p) => ridge3(p.x * 0.8 + v * 7, p.y * 0.9, p.z * 0.8) * 0.5 + noise3(p.x * 2.4, p.y * 2.4 + v, p.z * 2.4) * 0.22 - 0.3), null, null, [1, [0.62, 0.8, 0.5][v], [0.8, 1.1, 1.3][v]]));
    const lay = (x, z) => { const clump = noise3(x * 0.4, v * 3, z * 0.4), off = Math.abs(x - at('x', z)); if (clump < -0.15 + (r() - 0.5) * 0.4) return null; const s = lerp(0.018, off > 2.2 ? 0.26 : 0.075, Math.pow(r(), 3)); return place(x, ground(x, z) - 0.05 + s * 0.12, z, r() * 6.28, s, (r() - 0.5) * 0.7, (r() - 0.5) * 0.7); };
    const mats = [...scatter(7000, 30, -400, 0, 16, lay, 0.7), ...scatter(420, -188, -250, 0.2, 2, lay)];
    put(geo, stoneM, mats, 20, false);
  }
  // Xenophyophores: single cells the size of a fist, built of folded silt plates.
  const frillM = surf(tex.silt, { color: 0xa79b86, rough: 0.95, scale: 5, bump: 0.8, grime: 0.25, side: THREE.DoubleSide });
  const frill = one(frillM, (k, m) => { for (let i = 0; i < 5; i++) { const a = (i / 5) * PI + 0.2; k.add(m, displace(new THREE.SphereGeometry(1, 20, 5, 0, PI * 2, 0, PI * 0.6), (p) => Math.sin(Math.atan2(p.z, p.x) * 9 + i * 2) * 0.10 + noise3(p.x * 3, p.y * 3 + i, p.z * 3) * 0.2), [Math.sin(i * 2.4) * 0.12, 0, Math.cos(i * 2.4) * 0.12], [0.35 * Math.sin(i * 1.9), a, 0], [1, 0.95, 0.14]); } });
  put(frill, frillM, scatter(1500, 24, -396, 0.9, 13, (x, z) => (noise3(x * 0.22 + 4, 1, z * 0.22) < 0.05 || (z < -186 && z > -254) ? null : place(x, ground(x, z) - 0.07, z, r() * 6.28, lerp(0.035, 0.15, Math.pow(r(), 2))))), 20, false);

  // Sea whips: one bare stem each, all bent down the slope.
  const src = (root, name) => { const n = root.children.find((c) => c.name === name); return n.children.filter((c) => c.isInstancedMesh && !c.userData.lite); };
  const stem = src(garden, 'lilies')[0].material;
  const whip = one(stem, (k, m) => { k.add(m, tube([[0, -0.1, 0], [0.02, 0.5, 0], [-0.03, 1.1, -0.06], [0.02, 1.6, -0.3]], (t) => 0.011 - 0.007 * t, 9, 4)); for (let i = 0; i < 26; i++) { const y = 0.45 + i * 0.042, s = i % 2 ? 1 : -1; k.add(m, new THREE.OctahedronGeometry(0.012, 0), [s * 0.013, y, -0.3 * Math.pow(Math.max(0, (y - 0.9) / 0.7), 2)]); } });
  const stand = (lo, hi, lean = 0.2) => (x, z) => place(x, ground(x, z) - 0.05, z, (r() - 0.5) * 0.5, lerp(lo, hi, Math.pow(r(), 1.6)), (r() - 0.5) * lean, (r() - 0.5) * lean);
  put(whip, stem, [...scatter(230, 14, -136, 2.0, 13, stand(0.4, 1.3)), ...scatter(120, -254, -345, 2.4, 14, stand(0.4, 1.1))], 40, true, 16, 0.5);

  // The Garden, grown in between the big plants.
  for (const [name, n, lo, hi, min] of [['sponges', 120, 0.3, 0.95, 2.1], ['vases', 80, 0.25, 0.8, 2.2], ['lilies', 110, 0.35, 1.05, 1.9], ['fans', 34, 0.35, 0.95, 2.4], ['chandeliers', 8, 0.6, 1.3, 3.6]]) {
    const mats = scatter(n, -66, -115, min, 13.4, (x, z) => (Math.hypot(x - 9, z + 92) < 1.7 ? null : stand(lo, hi)(x, z))); for (const c of src(garden, name)) put(c.geometry, c.material, mats, 45, name === 'sponges' || name === 'vases', 16, 0.6);
  }
  // More arms on the Floor, filling the distance.
  const keep = [...Object.values(THINGS).map(([x, z, q]) => [x, z, (q || 2.2) + 0.5]), [9.5, -521, 2], [6.8, -556, 1.6], [0, -574, 5.2]], arms = [];
  for (let i = 0; i < 9000 && arms.length < 1500; i++) { const a = r() * PI * 2, R = 5 + Math.pow(r(), 0.8) * 33, x = Math.cos(a) * R, z = lerp(-512, -580, r()) + Math.sin(a) * R * 0.7; if (z > -504 || Math.abs(x) < 3.2 || noise3(x * 0.13 + 3, 7, z * 0.13) < -0.05 || keep.some(([X, Z, q]) => Math.hypot(x - X, z - Z) < q)) continue; arms.push(place(x, groundAt(x, z), z, r() * 6.28, lerp(0.4, 1.05, Math.pow(r(), 1.3)))); }
  setDetail(0.7); const armM = src(deep, 'arms')[0].material; put(armKit(armM).geometry(), armM, arms, 60, true, 14, 4);
  // Living sparks over the Sill and the Garden. They go out when the animals fall silent.
  const N = 900, p = new Float32Array(N * 3), s = new Float32Array(N * 2); for (let i = 0; i < N; i++) { const z = lerp(6, -124, r()), x = at('x', z) + (r() - 0.5) * 2 * Math.min(at('w', z), 14); p.set([x, ground(x, z) + 0.15 + Math.pow(r(), 1.6) * 6, z], i * 3); s.set([r(), r()], i * 2); }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(p, 3)); sg.setAttribute('seed', new THREE.BufferAttribute(s, 2)); const U = { uTime: { value: 0 }, uLive: { value: 1 }, uPx: { value: 800 } };
  const sparks = new THREE.Points(sg, new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    vertexShader: `attribute vec2 seed; uniform float uTime, uLive, uPx; varying vec3 vC; void main() { float ph = seed.x * 6.283, beat = pow( max( 0., sin( uTime * ( .25 + .5 * seed.y ) + ph * 3. ) ), 10. );
      vec3 q = position + vec3( sin( uTime * .13 + ph ), .6 * sin( uTime * .17 + ph * 2. ), cos( uTime * .11 + ph ) ) * .5; vec4 mv = viewMatrix * vec4( q, 1. ); float d = length( mv.xyz ), px = ( .016 + .022 * seed.y ) * uPx / max( -mv.z, .1 );
      vC = mix( vec3( .10, .55, 1. ), vec3( .15, 1., .75 ), seed.y ) * beat * uLive * exp( -d * .075 ) * 2.6 * smoothstep( .8, 2., d ) * min( 1., px * px / 4. ); gl_PointSize = clamp( px, 2., 26. ); gl_Position = projectionMatrix * mv; if ( mv.z > -.1 ) gl_Position.z = 2. * gl_Position.w; }`,
    fragmentShader: 'varying vec3 vC; void main() { float r = length( gl_PointCoord * 2. - 1. ); gl_FragColor = vec4( vC * ( pow( max( 0., 1. - r ), 2.5 ) + smoothstep( .35, .1, r ) ), 1. ); }' }));
  sparks.renderOrder = 21; sg.computeBoundingSphere(); sparks.userData = { far: 60, show: (z) => z > -150 }; g.add(sparks);
  g.userData.update = (t, still, camera, px) => { U.uTime.value = t; U.uLive.value = 1 - still; U.uPx.value = px; };
  setDetail(1); for (const c of g.children) if (c.material.userData.u) tuneSurface(c.material, L); return g;
}
