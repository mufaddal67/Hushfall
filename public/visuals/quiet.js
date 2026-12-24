// What is seen and then is not there: six glimpses and two real frights.
import * as THREE from 'three';
import { Kit, box, cyl, sph, tor, cap, tube, V } from './kit.js';
import { surf } from './surface.js';
import { clamp, lerp, smooth, damp } from './noise.js';
import { at as route, STAIR } from './layout.js';
import { armSkin } from './floor.js';
import { buildDiver } from './suit.js';

const PI = Math.PI, UP = V(0, 1, 0);
/** Curl a shape that stands along +Y round toward +Z. `len` is its length. The name keeps each one's shader apart. */
const bender = (name, len) => { const U = { uBend: { value: 0 } }; return { U, len, o: { uniforms: U, vertPars: 'uniform float uBend;', vertex: `/* ${name} */ { float b = uBend / ${len.toFixed(2)}; if ( abs( b ) > .002 && position.y > 0. ) { float th = position.y * b; transformed = vec3( position.x, sin( th ) / b - position.z * sin( th ), ( 1. - cos( th ) ) / b + position.z * cos( th ) ); } transformed.x += sin( uTime * 1.3 + position.y * 1.7 ) * .02 * max( position.y, 0. ); }` } }; };
/** Only an edge, a little less dark than the dark, and softer the further off it is. No fog and no lamp in it, so it can stand far off. `b` bends it (see bender). */
export const outline = (b) => new THREE.ShaderMaterial({ transparent: true, uniforms: { k: { value: 0 }, uTime: { value: 0 }, ...b?.U }, vertexShader: `varying vec3 e, n; uniform float uTime; ${b?.o.vertPars || ''} void main(){ vec3 transformed = position, q = normal; ${b ? `{ ${b.o.vertex} } { float a = max( position.y, 0. ) * uBend / ${b.len.toFixed(2)}; q.yz = vec2( normal.y * cos( a ) - normal.z * sin( a ), normal.y * sin( a ) + normal.z * cos( a ) ); }` : ''} n = normalMatrix * q; vec4 v = modelViewMatrix * vec4( transformed, 1. ); e = v.xyz; gl_Position = projectionMatrix * v; }`, fragmentShader: 'varying vec3 e, n; uniform float k; void main(){ float f = pow( 1. - abs( dot( normalize( e ), normalize( n ) ) ), mix( 1.6, .8, smoothstep( 6., 18., -e.z ) ) ); gl_FragColor = vec4( vec3( .50, .72, .80 ) * f * k, f ); }' });
/** Palm and five fingers that are far too long, continuing an arm of length L. */
function longHand(k, m, L, s = 1, spread = 1) {
  k.add(m, sph(0.062 * s, 16, 12), [0, L, 0], null, [1.05, 1.5, 0.5]);
  for (let i = 0; i < 5; i++) { const a = (i - 2) * 0.27 * spread, n = (0.42 + [0, 0.12, 0.18, 0.1, -0.08][i]) * s, c = Math.sin(a), d = Math.cos(a), x = (i - 2) * 0.022 * s; k.add(m, tube([[x, L + 0.05 * s, 0], [x + c * n * 0.36, L + 0.06 * s + d * n * 0.36, -0.03 * s], [x + c * n * 0.72, L + 0.06 * s + d * n * 0.72, 0.01 * s], [x + c * n * 0.92, L + 0.05 * s + d * n, 0.12 * s]], (t) => (0.0145 - 0.0095 * t + 0.0035 * Math.exp(-((t - 0.36) ** 2) * 160) + 0.003 * Math.exp(-((t - 0.7) ** 2) * 200)) * s, 16, 7)); }
}

export function quiet(tex) {
  const g = new THREE.Group(); g.name = 'quiet'; const add = (name, o) => { o.name = 'quiet_' + name; o.visible = false; o.rotation.order = 'YXZ'; o.traverse((c) => { c.castShadow = false; }); g.add(o); return o; };
  const armB = bender('arm', 3.2), armM = armSkin(tex, { color: 0xd3c6b8, ...armB.o }), ak = new Kit(); ak.add(armM, tube([[0, -0.6, 0], [0.04, 0.6, 0.02], [-0.03, 1.35, 0], [0.02, 2.1, 0.02], [0, 2.62, 0]], (t) => 0.095 - 0.055 * t + 0.014 * Math.exp(-((t - 0.52) ** 2) * 220), 34, 12)); longHand(ak, armM, 2.66); const arm = add('arm', ak.build());
  // The mast that is not a mast.
  const mastB = bender('mast', 7), mm = armSkin(tex, { color: 0x8b9292, rough: 0.5, tint: 0xc8d0d0, ...mastB.o }), mk = new Kit(); for (let i = 0; i < 3; i++) { const a = i * 2.094, c = Math.cos(a) * 0.13, s = Math.sin(a) * 0.13; mk.add(mm, tube([[c * 1.6, -0.5, s * 1.6], [c * 1.1, 1.8, s * 1.1], [c * 0.8, 4.2, s * 0.8], [0, 6.6, 0]], (t) => 0.045 - 0.028 * t + 0.008 * Math.sin(t * 40), 40, 7)); } for (let i = 0; i < 9; i++) mk.add(mm, tube([[0.15 - i * 0.011, 0.5 + i * 0.62, 0], [-0.08, 0.8 + i * 0.62, 0.12 - i * 0.008], [-0.08, 1.1 + i * 0.62, -0.12 + i * 0.008]], 0.012, 6, 5)); for (const y of [2.4, 3.9, 5.3]) mk.add(mm, cap(0.07, 0.5, 14), [0, y, -0.42], [PI / 2 - 0.5, 0, 0]); longHand(mk, mm, 6.5, 1.7, 0.7); const mast = add('mast', mk.build());
  // A hand along a rib.
  const ribB = bender('rib', 0.9), rm = armSkin(tex, { color: 0xd3c6b8, ...ribB.o }), bone = surf(tex.flesh, { color: 0x9d957f, rough: 0.78, scale: 0.8, bump: 0.75, grime: 0.55, grimeColor: 0x4c4537 }), rk = new Kit(); for (let i = 0; i < 8; i++) { const x = (i - 3.5) * 0.115, L = 0.86 + 0.2 * Math.sin((i + 1) * 0.36) + (i % 2) * 0.05; rk.add(rm, tube([[x * 1.35, -0.75, 0.12], [x * 1.1, -0.1, 0.03], [x, 0.35, 0], [x * 0.96, L, 0]], (t) => 0.034 - 0.024 * t + 0.007 * Math.exp(-((t - 0.45) ** 2) * 200) + 0.006 * Math.exp(-((t - 0.72) ** 2) * 260), 26, 9)); } const fingers = rk.build(), ribs = new THREE.Group(); ribs.add(fingers); ribs.add(new Kit().add(bone, tube([[-2.6, 0.75, 0.55], [-1.1, 0.26, 0.2], [0, 0.16, 0.18], [1.1, 0.2, 0.2], [2.8, 0.6, 0.6]], 0.13, 30, 12, 0.8)).build()); add('ribs', ribs);
  const stander = add('diver', buildDiver(tex, { stand: true })), nell = add('double', buildDiver(tex, { stand: true, clean: true }));
  // Bolt: something long and pale with its mouth open.
  const eelU = { uGo: { value: 0 } }, em = surf(tex.flesh, { color: 0xc4b6ac, rough: 0.3, scale: 3, bump: 0.4, grime: 0, physical: true, tint: 0xffe6da, side: THREE.DoubleSide, uniforms: eelU, vertPars: 'uniform float uGo;', vertex: 'transformed.x += sin( position.z * 5.5 - uTime * 26. ) * .13 * clamp( position.z + .1, 0., 1.3 );' }), dark = surf(tex.flesh, { color: 0x2a0d0c, rough: 0.35, scale: 5, grime: 0 }), tooth = surf(tex.rubber, { color: 0xe9e2cf, rough: 0.2, bump: 0, grime: 0 }), eye = surf(tex.rubber, { color: 0xdfe6dc, rough: 0.05, bump: 0, grime: 0 }), ek = new Kit();
  ek.add(em, tube([[0, 0, -0.12], [0, 0.01, 0.05], [0, 0, 0.6], [0, 0, 1.3], [0, 0, 1.95]], (t) => 0.03 + 0.085 * Math.pow(Math.sin(Math.pow(lerp(0.1, 1, t), 0.42) * PI), 0.7) * (1 - 0.3 * t), 44, 14)); ek.add(dark, sph(0.082, 18, 12), [0, -0.012, -0.1], null, [1.12, 1.15, 0.5]); ek.add(em, tor(0.092, 0.026, 28, 9), [0, -0.005, -0.09]);
  for (const s of [1, -1]) { ek.at([0, s * 0.055 - 0.01, -0.055], [s * 0.5, 0, 0], () => { ek.add(em, sph(0.085, 20, 12, 0, PI * 2, 0, PI / 2), [0, 0, -0.09], [0, 0, s > 0 ? 0 : PI], [1.04, 0.62, 1.65]); for (let i = 0; i < 13; i++) { const a = lerp(-1.25, 1.25, i / 12); ek.add(tooth, new THREE.ConeGeometry(0.0065, 0.045 + (i % 3) * 0.014, 5), [Math.sin(a) * 0.08, -s * 0.02, -0.09 - Math.cos(a) * 0.125], [0, 0, s > 0 ? PI : 0]); } }); ek.add(eye, sph(0.021, 14, 10), [s * 0.068, 0.058, -0.06]); ek.add(dark, sph(0.009, 10, 8), [s * 0.085, 0.06, -0.068]); } const eel = add('eel', ek.build());

  // Glimpses are far away and only outlines. The arm keeps its skin as well, for the fright that comes close.
  const lines = [], drawn = (o, b) => { const m = outline(b); lines.push(m); o.traverse((c) => { c.userData.kit = false; /* the lowest level must not merge these: it would keep one material */ if (c.isMesh) { c.userData.skin = c.material; c.userData.line = m; c.material = m; c.renderOrder = 2; } }); }, wear = (o, what) => o.traverse((c) => { if (c.isMesh) c.material = c.userData[what]; });
  drawn(arm, armB); drawn(mast, mastB); drawn(fingers, ribB); drawn(stander); drawn(nell); ribs.children[1].visible = false; stander.scale.setScalar(1.3); ribs.scale.setScalar(3.2);
  const st = { id: null, gain: 1, k: 0, pos: V(0, 0, 0), scare: null, dark: 1, glow: 0 }, t1 = V(0, 0, 0), t2 = V(0, 0, 0), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), all = [arm, mast, ribs, stander, nell, eel];
  const off = () => { for (const o of all) o.visible = false; };
  const face = (o, cam, extra = 0) => { o.rotation.set(0, Math.atan2(-(cam.x - o.position.x), -(cam.z - o.position.z)) + extra, 0); };
  Object.assign(st, {
    ids: ['window', 'watcher', 'mast', 'face', 'ribs', 'double'], scares: ['bolt', 'lurch'],
    spot: null, hide() { st.id = st.spot = null; st.blink = 0; st.glow = 0; if (!st.scare) off(); }, reset() { st.id = st.scare = st.spot = null; st.blink = 0; st.dark = 1; st.glow = 0; off(); },
    /** Hang there (k = 0), then be seen (k to 1). `cam` is the diver's eye. */
    show(id, p, k, cam) {
      if (!st.ids.includes(id)) return; if (st.id !== id) { off(); st.id = id; } st.k = k; st.pos.copy(p); st.glow = 0; const e = smooth(0, 1, k);
      for (const m of lines) m.uniforms.k.value = 0.24 * st.gain * (1 - 0.6 * smooth(0.5, 1, k)); // already fading as it is seen
      if (id === 'window') { wear(arm, 'line'); arm.visible = true; arm.scale.setScalar(4); arm.position.set(p.x + 2.5 * e, p.y + 11 + 2 * e, p.z); arm.rotation.set(PI - 0.16, 0.25, 0.12); armB.U.uBend.value = 0.55 + 0.5 * e; }
      if (id === 'watcher') { stander.visible = true; stander.position.copy(p); face(stander, cam); stander.rotateZ(PI + 0.1); stander.translateY(-1.72 * 1.3); }
      if (id === 'mast') { mast.visible = true; mast.position.copy(p); mast.position.y -= 2.2; face(mast, cam, PI * 0.62); mastB.U.uBend.value = 0.05 + 1.5 * e * e; }
      if (id === 'face') { stander.visible = true; stander.position.copy(p); face(stander, cam); stander.rotateZ(PI - 0.12); stander.rotateX(0.55); stander.translateY(-1.76 * 1.3); }
      if (id === 'ribs') { ribs.visible = true; ribs.position.copy(p); face(ribs, cam, PI - 0.75); ribs.rotateX(0.2); ribB.U.uBend.value = lerp(2.1, 0.25, e); fingers.position.set(0, -0.12 * e, 0); }
      if (id === 'double') { nell.visible = true; nell.position.copy(p); if (p.z < STAIR.z0 && p.z > STAIR.z1) nell.position.y = route('y', Math.round((p.z - STAIR.z0) / 1.86) * 1.86 + STAIR.z0) - 0.03; face(nell, cam); nell.rotateZ(0.07); }
    },
    fright(id, cam, prop) { st.scare = { id, t: 0, m: cam.matrixWorld.clone(), prop: id === 'lurch' && prop ? { o: prop, p: prop.position.clone(), r: prop.rotation.clone() } : null }; off(); wear(arm, 'skin'); arm.scale.setScalar(1); },
    /** Returns how much of the hand lamp is left (a fright can knock it out for a moment). */
    update(dt, cam) {
      const s = st.scare; for (const m of lines) m.uniforms.uTime.value += dt; st.dark = 1; if (st.blink > 0) st.blink -= dt; if (!s) return (st.dark = st.blink > 0 ? 0.02 : 1); // the lamp drops out, and then somebody is there
      s.t += dt; const T = s.t, W = (v, m = s.m) => v.applyMatrix4(m);
      if (s.id === 'bolt') { const at = (u, o) => { const a = 1 - u; return o.set(2.9 * a * a + 0.5 * a * u - 3.1 * u * u, 0.55 * a * a - 0.18 * a * u - 0.45 * u * u, -4.6 * a * a + 0.6 * a * u + 0.7 * u * u); }; const u = T / 0.62; eel.visible = u < 1.25; at(u, t1); at(u + 0.05, t2); W(t1); W(t2); eel.position.copy(t1); m4.lookAt(t1, t2, UP); eel.quaternion.setFromRotationMatrix(m4); st.dark = T > 0.36 && T < 0.66 ? 0.25 + 0.5 * Math.abs(Math.sin(T * 60)) : 1; if (u >= 1.25) st.scare = null; }
      else if (s.prop) { // Joan's suit comes up out of its seat, then is sitting where it always sat.
        const { o, p, r } = s.prop, e = smooth(0, 0.13, T); if (T < 0.52) { t1.set(0.03 * Math.sin(T * 70), -0.06, -0.62).applyMatrix4(cam.matrixWorld); t2.set(0, 0, 0).applyMatrix4(cam.matrixWorld); const yaw = Math.atan2(-(t2.x - t1.x), -(t2.z - t1.z)); t1.y -= 1.31; o.position.lerpVectors(p, t1, e); o.rotation.set(-0.12 * e, lerp(r.y, r.y + Math.atan2(Math.sin(yaw - r.y), Math.cos(yaw - r.y)), e), 0.16 * e * Math.sin(T * 38), 'YXZ'); st.pos.set(-0.12, 0.16, -0.1).applyMatrix4(cam.matrixWorld); st.glow = 0.15; } else { o.position.copy(p); o.rotation.copy(r); }
        if (T >= 0.44) st.glow = 0; st.dark = T > 0.44 && T < 0.95 ? 0 : 1; if (T > 1.0) st.scare = null; }
      else { const u = clamp(T / 0.46), v = smooth(0, 1, u); arm.visible = u < 1; t1.set(lerp(0.85, -1.15, v), lerp(0.42, -0.34, v), -0.62 - 0.35 * Math.pow(Math.abs(v - 0.5) * 2, 2)); t2.set(lerp(0.75, 0.2, v), 0.95, 0.35).normalize(); q.setFromUnitVectors(UP, t2.clone().negate()); arm.quaternion.setFromRotationMatrix(cam.matrixWorld).multiply(q); { const B = 0.25 + 0.5 * v, b = B / 3.2, th = 3.05 * b; armB.U.uBend.value = B; arm.position.copy(t1).sub(t2.set(0, Math.sin(th) / b, (1 - Math.cos(th)) / b).applyQuaternion(q)).applyMatrix4(cam.matrixWorld); } st.pos.set(0.1, 0.12, -0.12).applyMatrix4(cam.matrixWorld); st.glow = 0.12; st.dark = T > 0.18 && T < 0.6 ? 0.3 : 1; if (T > 0.65) st.scare = null; }
      if (!st.scare) { off(); st.dark = 1; st.glow = 0; } return st.dark;
    },
    settle() { const p = st.scare?.prop; if (p) { p.o.position.copy(p.p); p.o.rotation.copy(p.r); } },
  });
  g.userData = st; return g;
}
