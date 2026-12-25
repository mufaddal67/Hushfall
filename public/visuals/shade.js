// Something that is only ever a shadow: darker than the water round it, and looking this way.
// One soft picture on one flat card, so it costs next to nothing.
import * as THREE from 'three';
import { rng, lerp } from './noise.js';

const TAU = Math.PI * 2, CELL = 256;
/** Each shape: where its two eyes are and how wide they are (card runs -1..1), and where its lowest limbs end. */
export const SHAPES = {
  crouch: { cell: [0, 0], eyes: [-0.085, -0.045, 0.075, -0.02], eye: 0.013, foot: -0.8 },
  hang: { cell: [1, 0], eyes: [-0.07, 0.20, 0.10, 0.225], eye: 0.013, foot: -0.9 },
  stalk: { cell: [0, 1], eyes: [-0.03, 0.50, 0.055, 0.515], eye: 0.010, foot: -0.95 },
  long: { cell: [1, 1], eyes: [-0.70, 0.12, -0.62, 0.135], eye: 0.012, foot: -0.6 },
};
let atlas = null;
function paint() {
  if (atlas) return atlas; const c = new OffscreenCanvas(CELL * 2, CELL * 2), x = c.getContext('2d'), r = rng(404); x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.height); x.fillStyle = '#fff';
  const into = ([i, j], fn) => { x.save(); x.beginPath(); x.rect(i * CELL + 2, j * CELL + 2, CELL - 4, CELL - 4); x.clip(); x.translate((i + 0.5) * CELL, (j + 0.5) * CELL); x.scale(CELL / 2, -CELL / 2); fn(); x.restore(); };
  const dot = (a, b, q) => { x.beginPath(); x.arc(a, b, q, 0, TAU); x.fill(); };
  const limb = (p, w0, w1) => { const q = new THREE.CatmullRomCurve3(p.map(([a, b]) => new THREE.Vector3(a, b, 0))).getPoints(420); q.forEach((v, i) => { const u = i / 420; dot(v.x, v.y, lerp(w0, w1, u) * (1 + 0.45 * Math.exp(-((u - 0.48) ** 2) * 160))); }); };
  const lump = (cx, cy, rx, ry, n) => { for (let i = 0; i < n; i++) { const a = r() * TAU, d = Math.sqrt(r()); dot(cx + Math.cos(a) * d * rx, cy + Math.sin(a) * d * ry, Math.min(rx, ry) * (0.25 + 0.3 * r())); } };
  // Low and wide, no neck, knees far above its back.
  into(SHAPES.crouch.cell, () => { lump(0, -0.04, 0.3, 0.13, 70); lump(0.12, 0.08, 0.17, 0.07, 26); for (const s of [-1, 1]) for (let i = 0; i < 6; i++) { const u = i / 5, k = 0.28 + u * 0.36 + r() * 0.07, h = 0.56 - u * 0.3 + (r() - 0.5) * 0.2, f = 0.34 + u * 0.58; limb([[s * 0.16, 0], [s * k * 0.75, h * 0.72], [s * k, h], [s * lerp(k, f, 0.45), h * 0.3 - 0.1], [s * f, -0.76 + u * 0.14], [s * (f + 0.05), -0.8 + u * 0.14]], 0.034, 0.007); } for (let i = 0; i < 9; i++) { const a = -0.24 + i * 0.06; limb([[a, -0.12], [a + (r() - 0.5) * 0.06, -0.3], [a + (r() - 0.5) * 0.1, -0.42 - r() * 0.2]], 0.012, 0.003); } });
  // Holding on above, too much of it hanging down.
  into(SHAPES.hang.cell, () => { lump(0.02, 0.33, 0.22, 0.17, 70); lump(0.02, 0.2, 0.13, 0.1, 24); for (let i = 0; i < 9; i++) { const a = -1.3 + i * 0.325, c = Math.sin(a), h = Math.cos(a), b = 0.1 * (r() - 0.5); limb([[c * 0.1, 0.38], [c * 0.42, 0.3 - 0.16 * Math.abs(c) + b], [c * 0.7, 0.55 + h * 0.1], [c * 0.86, 0.95]], 0.03, 0.01); } for (let i = 0; i < 8; i++) { const a = -0.21 + i * 0.062, L = 0.5 + 0.7 * r(); limb([[a, 0.2], [a * 1.6 + (r() - 0.5) * 0.14, 0.1 - L * 0.4], [a * 1.4 + (r() - 0.5) * 0.24, 0.1 - L * 0.75], [a * 2 + (r() - 0.5) * 0.3, 0.12 - L]], 0.02, 0.004); } });
  // Thin and upright among the masts, until it is looking at you.
  into(SHAPES.stalk.cell, () => { lump(0.01, 0.53, 0.09, 0.09, 40); for (let i = 0; i < 5; i++) { const s = i - 2; limb([[s * 0.02, 0.46], [s * 0.04 + 0.02, 0], [s * 0.03 - 0.02, -0.5], [s * 0.075, -0.95]], 0.017, 0.011); } for (const s of [-1, 1]) for (let i = 0; i < 3; i++) limb([[s * 0.05, 0.55], [s * (0.2 + i * 0.07), 0.78 - i * 0.13], [s * (0.24 + i * 0.05), 0.3 - i * 0.1], [s * (0.13 + i * 0.05), -0.05 - i * 0.16]], 0.015, 0.004); });
  // Going past, side on, trailing.
  into(SHAPES.long.cell, () => { limb([[-0.74, 0.12], [-0.45, 0.16], [0, 0.08], [0.45, 0.16], [0.95, 0.1]], 0.1, 0.012); lump(-0.62, 0.12, 0.13, 0.08, 30); for (let i = 0; i < 17; i++) { const a = -0.62 + i * 0.075; limb([[a, 0.1], [a + 0.09, -0.08 - r() * 0.05], [a + 0.24 + r() * 0.1, -0.2 - r() * 0.12], [a + 0.34 + r() * 0.12, -0.26 - r() * 0.3]].map(([p, q]) => [Math.min(p, 0.97), q]), 0.016, 0.004); } });
  atlas = new THREE.CanvasTexture(c); atlas.generateMipmaps = true; atlas.minFilter = THREE.LinearMipmapLinearFilter; atlas.flipY = false; return atlas;
}

export function shade() {
  const U = { tMask: { value: paint() }, uCell: { value: new THREE.Vector2() }, uEyes: { value: new THREE.Vector4() }, uEye: { value: 0.013 }, uK: { value: 0 }, uOpen: { value: 1 }, uStare: { value: 1 }, uTime: { value: 0 }, uMurk: { value: new THREE.Color() } };
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, premultipliedAlpha: true,
    vertexShader: 'varying vec2 p; void main(){ p = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1. ); }',
    fragmentShader: `varying vec2 p; uniform sampler2D tMask; uniform vec2 uCell; uniform vec4 uEyes; uniform vec3 uMurk; uniform float uEye, uK, uOpen, uStare, uTime;
      float lid( vec2 c, float s ) { vec2 d = ( p - c ) / s; float px = fwidth( p.x ) / s, e = length( d * vec2( 1., 1. / max( uOpen, .04 ) ) ); return ( 1. - smoothstep( 1. - px, 1. + px, e ) ) * ( 1. - .85 * smoothstep( .5, .3, length( d * vec2( 2.3, .8 ) ) ) * step( px, .6 ) ); }
      void main() {
        vec2 q = p; float far = smoothstep( .2, 1., length( p - uEyes.xy ) ); q += far * .018 * vec2( sin( uTime * .7 + p.y * 5. ), cos( uTime * .53 + p.x * 4. ) );
        vec2 uv = ( vec2( q.x, -q.y ) * .5 + .5 + uCell ) * .5; float body = smoothstep( .12, .62, texture2D( tMask, uv ).r ) * step( max( abs( q.x ), abs( q.y ) ), .985 );
        float r = length( p * vec2( .9, 1.05 ) ), murk = pow( max( 0., 1. - r ), 1.5 );
        vec3 c = uMurk * murk * ( 1. - body );
        c += vec3( .62, .80, .70 ) * uStare * ( lid( uEyes.xy, uEye ) + .8 * lid( uEyes.zw, uEye * .82 ) );
        gl_FragColor = vec4( c, body * .96 ) * uK; }` }));
  const wp = new THREE.Vector3(); m.name = 'shade'; m.renderOrder = 2; m.frustumCulled = false; m.visible = false;
  /** Stand it at p (the middle of the card), `size` metres across, facing `cam` (a place in the world). k: how much is there, open: its eyes. */
  m.userData.put = (id, p, size, cam, k, open = 1, stare = 0.5, warm = false) => { if (warm) U.uMurk.value.setRGB(0.017, 0.0125, 0.008).multiplyScalar(+warm); else U.uMurk.value.setRGB(0.017, 0.031, 0.037); const s = SHAPES[id]; m.visible = k > 0.002; m.position.copy(p); m.scale.setScalar(size / 2); m.lookAt(cam); U.uCell.value.set(...s.cell); U.uEyes.value.set(...s.eyes); U.uEye.value = Math.max(s.eye, 0.0014 * wp.setFromMatrixPosition(m.matrixWorld).distanceTo(cam) / (size / 2)); U.uK.value = k; U.uOpen.value = open; U.uStare.value = stare; };
  m.userData.tick = (dt) => { U.uTime.value += dt; };
  /** Height of the middle of the card above the ground it stands on. */ m.userData.rise = (id, size) => -SHAPES[id].foot * size / 2 - 0.1;
  return m;
}
