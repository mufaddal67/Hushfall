// Living light in the dark: small shoals that carry their own, and something that stands far off and looks.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { V } from './kit.js';
import { rng, lerp, smooth, damp, clamp } from './noise.js';
import { at, groundAt } from './layout.js';
import { field } from './terrain.js';

const PI = Math.PI, BLUE = V(0.22, 0.78, 1), PALE = V(0.72, 1, 0.86);
/** z, metres to the side of the route, height over the ground. None below the Fall: nothing lives there. */
const SHOALS = [[-26, 2.6, 2.2], [-64, -2.4, 2.0], [-92, 3.0, 2.6], [-114, -2.6, 2.3], [-139, 3.2, 2.0], [-172, -3.0, 2.4], [-214, 0.3, 2.6], [-268, 3.0, 2.2], [-309, -3.2, 2.5], [-334, 2.8, 2.0]];
const EACH = 8, MOST = 3;

/** Lanternfish. One draw call, however many shoals are near. */
export function lanterns() {
  const body = new THREE.SphereGeometry(1, 8, 6), p = body.attributes.position; for (let i = 0; i < p.count; i++) { const z = p.getZ(i), k = 1 - 0.35 * smooth(0, 1, z); p.setXYZ(i, p.getX(i) * 0.016 * k, p.getY(i) * 0.034 * k, z * 0.082); }
  const fin = new THREE.BufferGeometry(); fin.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.07, 0, 0.036, 0.13, 0, 0.004, 0.105, 0, 0, 0.07, 0, -0.004, 0.105, 0, -0.036, 0.13], 3)); body.deleteAttribute('uv'); body.deleteAttribute('normal');
  const U = { uTime: { value: 0 }, uFog: { value: 0.04 }, uLit: { value: 0 } };
  const mat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: U, vertexShader: `attribute float glow; varying vec3 p; varying float d, k; uniform float uTime;
      void main(){ p = position; k = glow; vec3 q = position; float ph = float( gl_InstanceID ) * 1.7; q.x += sin( uTime * 9. + ph - q.z * 30. ) * .012 * smoothstep( -.02, .13, q.z ); vec4 v = viewMatrix * modelMatrix * instanceMatrix * vec4( q, 1. ); d = length( v.xyz ); gl_Position = projectionMatrix * v; }`,
    fragmentShader: `varying vec3 p; varying float d, k; uniform float uFog, uLit;
      void main(){ float row = smoothstep( -.004, -.014, p.y ), dots = smoothstep( .34, .12, abs( fract( p.z * 62. ) - .5 ) ) * row * step( p.z, .07 ), head = smoothstep( .022, .008, length( p.yz - vec2( .006, -.058 ) ) );
        vec3 c = vec3( .010, .016, .020 ) * ( 1. + 5. * uLit ) + vec3( .10, .55, 1. ) * ( dots * 2.6 + row * .22 + head * 1.1 ) * k; gl_FragColor = vec4( c * exp( -vec3( 2.15, .98, .80 ) * uFog * d ), 1. ); }` });
  const geo = mergeGeometries([body.toNonIndexed(), fin]); const glow = new THREE.InstancedBufferAttribute(new Float32Array(EACH * MOST), 1); geo.setAttribute('glow', glow);
  const mesh = new THREE.InstancedMesh(geo, mat, EACH * MOST); mesh.frustumCulled = false; mesh.count = 0; mesh.name = 'lanternfish';
  const r = rng(404), S = SHOALS.map(([z, off, h], n) => { let x = at('x', z) + off; const y = groundAt(x, z) + h; for (let i = 0; i < 40 && field(x, y, z) < 1.1; i++) x += (at('x', z) - x) * 0.1; return { c: V(x, y, z), a: n * 2.1, near: 0, on: 1, d: 0, f: Array.from({ length: EACH }, () => ({ a: r() * 6.28, q: 0.35 + r() * 0.55, h: (r() - 0.5) * 0.8, v: 0.8 + r() * 0.5 })) }; });
  const m = new THREE.Matrix4(), e = new THREE.Euler(0, 0, 0, 'YXZ'), qt = new THREE.Quaternion(), pos = V(0, 0, 0), one = V(1.15, 1.15, 1.15), st = { lights: [] };
  st.reset = () => { for (const s of S) { s.near = 0; s.on = 1; } };
  /** `still` is the Garden holding its breath: then they all go dark at once. */
  st.update = (dt, t, cam, still, lampK, fog, far) => {
    U.uTime.value = t; U.uFog.value = fog; U.uLit.value = lampK; st.lights.length = 0; let n = 0; for (const s of S) s.d = s.c.distanceTo(cam);
    for (const s of S.filter((s) => s.d < far).sort((a, b) => a.d - b.d).slice(0, MOST)) {
      const hush = s.c.z > -127 ? smooth(0.1, 0.5, still) : 0; s.near = damp(s.near, s.d < 2.4 ? 1 : 0, 2.2, dt); s.on = damp(s.on, (1 - hush) * (1 - 0.8 * s.near), hush > 0.5 ? 9 : 1.6, dt); s.a += dt * 0.35 * (1 - hush); const wide = 1 + 1.3 * s.near;
      for (const f of s.f) { f.a += dt * 0.55 * f.v * (1 + 2.5 * s.near) * (1 - hush); const R = f.q * wide; pos.set(s.c.x + Math.cos(s.a) * 0.6 + Math.cos(f.a) * R, s.c.y + f.h * wide + Math.sin(t * 0.7 + f.a) * 0.07, s.c.z + Math.sin(s.a) * 0.6 + Math.sin(f.a) * R); e.set(0, hush > 0.5 ? 0 : -f.a + PI, 0); m.compose(pos, qt.setFromEuler(e), one); mesh.setMatrixAt(n, m); glow.array[n] = s.on * (0.75 + 0.25 * Math.sin(t * 1.9 + f.a * 3)); n++; }
      if (s.on > 0.03) st.lights.push({ p: s.c, k: s.on });
    }
    mesh.count = n; mesh.visible = n > 0; mesh.instanceMatrix.needsUpdate = true; glow.needsUpdate = true;
  };
  mesh.userData = st; return mesh;
}

// Where it stands. Each is used once in a dive.
const POSTS = [[-113, -5.2], [-184, -3.6], [-329, 5.0], [-364, 5.5], [-398, -4.5]];
/** Someone a long way off, too tall, turned toward you. It is not a person: it is arms, standing the way one would. */
export function starer() {
  const g = new THREE.Group(); g.name = 'starer'; g.visible = false; const parts = [], rope = (pts, r0, r1, n = 14) => { const c = new THREE.CatmullRomCurve3(pts.map((p) => V(...p))), t = new THREE.TubeGeometry(c, n, 1, 6), P = t.attributes.position, q = V(0, 0, 0); for (let i = 0; i <= n; i++) { c.getPointAt(i / n, q); const R = lerp(r0, r1, i / n); for (let j = 0; j <= 6; j++) { const k = i * 7 + j; P.setXYZ(k, q.x + (P.getX(k) - q.x) * R, q.y + (P.getY(k) - q.y) * R, q.z + (P.getZ(k) - q.z) * R); } } t.computeVertexNormals(); parts.push(t); };
  for (const s of [-1, 1]) { rope([[s * 0.2, -0.4, 0.1], [s * 0.13, 0.7, 0], [s * 0.09, 1.4, 0.02], [-s * 0.07, 1.9, 0.03], [s * 0.05, 2.35, 0], [s * 0.05, 2.62, 0.02]], 0.05, 0.045, 22); rope([[s * 0.04, 2.3, 0.04], [s * 0.2, 2.26, 0.02], [s * 0.27, 1.75, 0.05], [s * 0.24, 1.15, -0.02], [s * 0.27, 0.62, -0.08]], 0.05, 0.022, 18); for (let f = -1; f < 3; f++) rope([[s * 0.27, 0.64, -0.08], [s * 0.27 + f * 0.022, 0.44, -0.1], [s * 0.26 + f * 0.03, 0.2 + f * 0.02, -0.07]], 0.012, 0.004, 5); }
  rope([[0, 1.5, 0.05], [0.08, 1.85, -0.03], [-0.06, 2.2, 0.03], [0, 2.5, 0]], 0.08, 0.05); rope([[0, 2.45, 0.02], [-0.11, 2.62, -0.02], [-0.06, 2.84, -0.03], [0.07, 2.84, -0.03], [0.11, 2.64, -0.03], [0.02, 2.56, -0.05]], 0.055, 0.045, 18);
  const body = new THREE.Mesh(mergeGeometries(parts), new THREE.MeshLambertMaterial({ color: 0x787269 })); body.receiveShadow = true; g.add(body);
  const em = new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false }), eyes = new THREE.Mesh(mergeGeometries([-1, 1].map((s) => new THREE.SphereGeometry(0.026, 8, 6).translate(s * 0.075, 2.69 + s * 0.012, -0.085))), em); g.add(eyes);
  const S = POSTS.map(([z, off]) => { let x = at('x', z) + off, y = groundAt(x, z); for (let i = 0; i < 60 && (field(x, y + 1, z) < 0.55 || field(x, y + 2.6, z) < 0.45); i++) { x += (at('x', z) - x) * 0.06; y = groundAt(x, z); } return { p: V(x, y, z), done: false }; });
  /** Clear water between the diver and its eyes. */
  const sees = (a, b) => { const n = Math.ceil(a.distanceTo(b) / 0.8); for (let i = 1; i < n; i++) if (field(lerp(a.x, b.x, i / n), lerp(a.y, b.y, i / n), lerp(a.z, b.z, i / n)) < 0.05) return false; return true; };
  const head = V(0, 0, 0), st = { posts: S, now: null, k: 0, head, blink: 5, seen: 0, event: null, checkT: 0 };
  st.reset = () => { for (const s of S) s.done = false; st.now = null; st.k = 0; g.visible = false; };
  const gone = (why) => { if (st.now) st.now.done = true; const p = st.now?.p; st.now = null; st.k = 0; g.visible = false; if (why && p) st.event?.(why, p); };
  /** far: how far off it can first be made out. `dir` is where the diver looks. */
  st.update = (dt, t, cam, dir, fog, busy, far = 21) => {
    if (!st.now) { if ((st.checkT -= dt) > 0 || busy) return; st.checkT = 0.4; for (const s of S) { if (s.done) continue; const d = s.p.distanceTo(cam); if (cam.z < s.p.z - 2) { s.done = true; continue; } if (d > far || d < 12) continue; if (sees(cam, head.copy(s.p).setY(s.p.y + 2.7))) { st.now = s; st.k = 0; st.seen = 0; st.blink = 4; } } if (!st.now) return; g.position.copy(st.now.p); g.visible = true; st.event?.('there', st.now.p); }
    const d = Math.hypot(cam.x - g.position.x, cam.z - g.position.z); head.copy(g.position).setY(g.position.y + 2.69); st.k = Math.min(1, st.k + dt * 0.5); const look = (head.x - cam.x) * dir.x + (head.y - cam.y) * dir.y + (head.z - cam.z) * dir.z; if (look > 0.9 * head.distanceTo(cam)) st.seen += dt;
    // Closer, or gone by: not there any more. No flash, no sound of its own, only somewhat less of the dark.
    if (d < 9.5) return gone(st.seen > 0.25 ? 'gone' : null); if (d > far + 9 || cam.z < g.position.z - 2) return gone(null);
    g.rotation.set(0.05, Math.atan2(-(cam.x - g.position.x), -(cam.z - g.position.z)), 0.035 * Math.sin(t * 0.31), 'YXZ'); st.blink -= dt; if (st.blink < -0.14) st.blink = 5 + 4 * Math.abs(Math.sin(t)); const open = st.blink < 0 ? 0 : 1, f = Math.exp(-0.9 * fog * head.distanceTo(cam)); em.color.setRGB(0.62, 1, 0.8).multiplyScalar(3.2 * st.k * f * open); eyes.visible = open > 0; st.glow = 0.009 * st.k * open; };
  g.userData = st; return g;
}
export { BLUE, PALE };
