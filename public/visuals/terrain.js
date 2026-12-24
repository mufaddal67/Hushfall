// The trench. One signed distance field drives both the mesh and collision, so
// the diver can never clip through something they can see.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { noise3, ridge3, smin, smax, smooth, clamp, lerp } from './noise.js';
import { at, groundAt, plainAt, voidAt, STAIR, Z_MAX, Z_MIN, PLAIN_Y } from './layout.js';
import { shared } from './surface.js';

const boulders = [];
/** Positive in open water, negative in rock. Roughly in metres near the surface. */
export function field(x, y, z) { return fieldC(x, y, z, column(x, z, scratch)); }
const scratch = {}, column = (x, z, c) => { c.cx = at('x', z); c.w = at('w', z); c.h = at('h', z); c.r = at('r', z); c.k = at('k', z); c.g = groundAt(x, z); c.y = at('y', z); c.s = at('s', z); c.v = x > c.cx ? voidAt(z) * smooth(0, 6, x - c.cx) * 60 : 0; return c; };
function fieldC(x, y, z, c) {
  const { cx, w, h, r, k } = c, up = y - c.y, g = z < STAIR.z0 + 2 && z > STAIR.z1 - 3 ? c.g - 1.4 * smooth(STAIR.z0 + 2, STAIR.z0 - 1, z) * smooth(STAIR.z1 - 3, STAIR.z1, z) : c.g;
  // Far inside water or rock the detail cannot matter.
  const rough = Math.min((w + Math.max(0, up) * (w > 5 ? 0.16 : 0.05) - Math.abs(x - cx) + c.v) * k, h - up, y - g);
  if (rough > 9 && !boulders.length) return rough - 6; if (rough < -9) return rough + 6;
  // Walls lean outward as they rise and are cut by horizontal strata and vertical fluting.
  const big = noise3(x * 0.055 + 9, y * 0.04, z * 0.055), mid = noise3(x * 0.16, y * 0.12, z * 0.16 + 40);
  const ledge = ridge3(x * 0.05, y * 0.34, z * 0.05 + 7) * 0.7, fine = noise3(x * 0.55, y * 0.42, z * 0.55);
  const bite = (big * 3.2 + mid * 1.6 + ledge * 0.9 + fine * 0.55) * r * 0.62;
  let wall = (w + Math.max(0, up) * (w > 5 ? 0.16 : 0.05) - Math.abs(x - cx) + c.v) * k + bite - r * 0.35;
  if (z > 20) wall = smin(wall, 46 - z + bite * 1.5, 6);
  const roof = h - up + (big * 2.4 + mid * 1.2 + fine * 0.4) * r * 0.6;
  let d = smin(wall, roof, 2.2);
  // Sediment banks up where the floor meets the wall.
  d = smin(d, y - g, 1.4 + c.s * 1.2 * clamp(w / 6));
  for (let i = 0; i < boulders.length; i++) {
    const b = boulders[i], dz = z - b.z; if (dz > b.r * 2 || dz < -b.r * 2) continue;
    const dx = x - b.x, dy = (y - b.y) * 1.25, q = Math.sqrt(dx * dx + dy * dy + dz * dz); if (q > b.r * 2) continue;
    d = smin(d, q - b.r + noise3(x * 0.8 / b.r + i, y * 0.8 / b.r, z * 0.8 / b.r) * b.r * 0.55, 0.5);
  }
  return d;
}
{ // Fallen rock along the sides, never on the centre line.
  let s = 7; const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let z = 8; z > -400; z -= 2.1) {
    const w = at('w', z); if (w < 5) continue;
    const side = R() < 0.5 ? -1 : 1, off = lerp(4.6, w * 0.95, Math.pow(R(), 0.6)), rad = 0.5 + Math.pow(R(), 3) * 2.6;
    if (off - rad < 3.4 || (z < -140 && z > -182 && off < 19) || (z < -362 && z > -392 && off < 12) || Math.hypot(off, z - 9) < 9) continue;
    const x = at('x', z) + side * off; if (side > 0 && z < 28 && z > -44) continue;
    boulders.push({ x, y: groundAt(x, z) + rad * 0.1, z, r: rad });
  }
}

const V = new THREE.Vector3();
export function fieldNormal(x, y, z, out = new THREE.Vector3(), e = 0.25) {
  return out.set(field(x + e, y, z) - field(x - e, y, z), field(x, y + e, z) - field(x, y - e, z), field(x, y, z + e) - field(x, y, z - e)).normalize();
}
/** Push a sphere out of the rock. Changes and returns p. */
export function collide(p, radius = 0.45) {
  if (p.z < Z_MIN + 2) { p.y = Math.max(p.y, groundAt(p.x, p.z) + radius); return p; }
  for (let i = 0; i < 8; i++) {
    const d = field(p.x, p.y, p.z); if (d >= radius) break;
    fieldNormal(p.x, p.y, p.z, V); p.addScaledVector(V, (radius - d) * 0.8);
  }
  // Pinched under an overhang: slide gently toward the middle, so there is always a way out.
  if (field(p.x, p.y, p.z) < radius * 0.7) p.x += clamp(at('x', p.z) - p.x, -0.06, 0.06);
  // Wedged in a corner: ease back toward the middle of the route.
  for (let i = 0; i < 12 && field(p.x, p.y, p.z) < 0.12; i++) { p.x += (at('x', p.z) - p.x) * 0.25; p.y += (groundAt(p.x, p.z) + 1.5 - p.y) * 0.25; }
  return p;
}

// Surface nets over sparse blocks: only blocks that can contain the surface are sampled finely.
const BN = 16;
/** Small broken faces on bare rock, too shallow for the diver to touch. Silt stays smooth. */
const chip = (x, y, z) => noise3(x * 1.3, y * 1.7, z * 1.3 + 11) * 0.10 + ridge3(x * 0.8 + 5, y * 1.1, z * 0.8) * 0.07 - 0.05;
function roughen(pos, nor, i, x, y, z, n) {
  const k = 1 - smooth(0.45, 0.8, n.y); if (k <= 0) return;
  const c = chip(x, y, z), e = 0.12, gx = (chip(x + e, y, z) - c) / e, gy = (chip(x, y + e, z) - c) / e, gz = (chip(x, y, z + e) - c) / e, gn = gx * n.x + gy * n.y + gz * n.z;
  pos[i * 3] += n.x * c * k; pos[i * 3 + 1] += n.y * c * k; pos[i * 3 + 2] += n.z * c * k;
  const a = n.x - k * (gx - n.x * gn), b = n.y - k * (gy - n.y * gn), d = n.z - k * (gz - n.z * gn), l = Math.hypot(a, b, d); nor[i * 3] = a / l; nor[i * 3 + 1] = b / l; nor[i * 3 + 2] = d / l;
}
/** `reach` > 0 pulls the last row that far along +z, to close the seam to a coarser block. */
function meshBlock(ox, oy, oz, CELL, fine = false, reach = 0) {
  const n = BN + 2, n2 = n * n, F = new Float32Array(n2 * n);
  let neg = 0;
  for (let k = 0; k < n; k++) for (let i = 0; i < n; i++) {
    const x = ox + i * CELL, z = oz + k * CELL, c = column(x, z, scratch);
    for (let j = 0; j < n; j++) { const v = fieldC(x, oy + j * CELL, z, c); F[i + j * n + k * n2] = v; if (v < 0) neg++; }
  }
  if (!neg || neg === n2 * n) return null;
  const idx = new Int32Array(n2 * n).fill(-1), pos = [], ind = [];
  for (let k = 0; k < n - 1; k++) for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) {
    const b = i + j * n + k * n2; let c = 0, sx = 0, sy = 0, sz = 0, mask = 0;
    for (let q = 0; q < 8; q++) if (F[b + (q & 1) + ((q >> 1) & 1) * n + ((q >> 2) & 1) * n2] < 0) mask |= 1 << q;
    if (mask === 0 || mask === 255) continue;
    for (let e = 0; e < 12; e++) {
      const ax = e >> 2, u = e & 1, v = (e >> 1) & 1; // edge along axis ax at corner (u, v)
      const o = ax === 0 ? [0, u, v] : ax === 1 ? [u, 0, v] : [u, v, 0], q = ax === 0 ? 1 : ax === 1 ? n : n2;
      const a = b + o[0] + o[1] * n + o[2] * n2, fa = F[a], fb = F[a + q]; if ((fa < 0) === (fb < 0)) continue;
      const t = fa / (fa - fb); sx += o[0] + (ax === 0 ? t : 0); sy += o[1] + (ax === 1 ? t : 0); sz += o[2] + (ax === 2 ? t : 0); c++;
    }
    idx[b] = pos.length / 3; pos.push(ox + (i + sx / c) * CELL, oy + (j + sy / c) * CELL, oz + (k + sz / c) * CELL);
  }
  const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; flip ? ind.push(a, b, c, b, d, c) : ind.push(a, c, b, b, c, d); };
  for (let k = 0; k < n - 1; k++) for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) {
    const b = i + j * n + k * n2, s = F[b] < 0;
    if (j && k && i < BN && j <= BN && k <= BN && s !== F[b + 1] < 0) quad(idx[b - n - n2], idx[b - n2], idx[b - n], idx[b], s);
    if (i && k && j < BN && i <= BN && k <= BN && s !== F[b + n] < 0) quad(idx[b - 1 - n2], idx[b - n2], idx[b - 1], idx[b], !s);
    if (i && j && k < BN && i <= BN && j <= BN && s !== F[b + n2] < 0) quad(idx[b - 1 - n], idx[b - n], idx[b - 1], idx[b], s);
  }
  if (!ind.length) return null;
  if (reach) for (let i = 0; i < pos.length; i += 3) if (pos[i + 2] > oz + BN * CELL) {
    pos[i + 2] += reach;
    for (let q = 0; q < 2; q++) { const d = field(pos[i], pos[i + 1], pos[i + 2]); fieldNormal(pos[i], pos[i + 1], pos[i + 2], V, 0.3); pos[i] -= V.x * d; pos[i + 1] -= V.y * d; }
  }
  const vn = pos.length / 3, nor = new Float32Array(vn * 3), col = new Float32Array(vn * 3), nv = new THREE.Vector3();
  for (let i = 0; i < vn; i++) {
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
    fieldNormal(x, y, z, nv, 0.3); nor[i * 3] = nv.x; nor[i * 3 + 1] = nv.y; nor[i * 3 + 2] = nv.z;
    const ao = clamp(field(x + nv.x * 0.9, y + nv.y * 0.9, z + nv.z * 0.9) / 0.9, 0.15, 1) * 0.55 + clamp(field(x + nv.x * 2.6, y + nv.y * 2.6, z + nv.z * 2.6) / 2.6, 0.1, 1) * 0.45;
    if (fine) roughen(pos, nor, i, x, y, z, nv);
    col[i * 3] = ao; col[i * 3 + 1] = at('s', z); col[i * 3 + 2] = clamp(1 - (y - groundAt(x, z)) / 1.2);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); geo.setAttribute('terra', new THREE.BufferAttribute(col, 3));
  geo.setIndex(ind); geo.computeBoundingSphere(); geo.computeBoundingBox();
  return geo;
}

// Sound, drawn in silt: a hexagonal standing wave crossed with rings around a source.
export const RIPPLE_GLSL = `
uniform vec4 uRingA; uniform vec4 uRingB; uniform float uTime, uVoice, uRipple;
// returns xy = slope, z = height
vec3 hexWave( vec2 p, float k ) {
  vec3 r = vec3( 0.0 );
  vec2 d0 = vec2( 1.0, 0.0 ), d1 = vec2( -0.5, 0.8660254 ), d2 = vec2( -0.5, -0.8660254 );
  float a = dot( p, d0 ) * k, b = dot( p, d1 ) * k, c = dot( p, d2 ) * k;
  r.z = ( cos( a ) + cos( b ) + cos( c ) ) / 3.0;
  r.xy = -( sin( a ) * d0 + sin( b ) * d1 + sin( c ) * d2 ) / 3.0;
  return r;
}
vec3 ringWave( vec2 p, vec4 ring, float k, float move ) {
  vec2 q = p - ring.xy; float d = length( q ) + 1e-3;
  float env = exp( -d / max( ring.z, 0.01 ) ) * ring.w; float ph = d * k - uTime * move;
  return vec3( -sin( ph ) * q / d, cos( ph ) ) * env;
}
vec3 silt( vec2 p, float amt ) {
  vec3 h = hexWave( p, 7.4 ); float s = sign( h.z ); vec3 e = vec3( h.xy, h.z );
  vec3 f = hexWave( p.yx, 2.47 );
  vec3 a = ( e * 0.62 + f * 0.5 ) * amt;
  a += ringWave( p, uRingA, 9.0, 0.0 ) * 0.9 + ringWave( p, uRingB, 7.0, 5.0 ) * uVoice * 1.3;
  return a;
}
`;
export const rippleUniforms = { uRingA: { value: new THREE.Vector4(-5, -161, 14, 0.8) }, uRingB: { value: new THREE.Vector4(0, -575, 22, 1) }, uVoice: { value: 0 }, uRipple: { value: 0 } };

// What the ground is made of changes on the way down: black volcanic sand, rusty iron
// crust, pale ooze, white mats round the bones, ochre mud. Needs mud, rock and r1.
const MINERALS = `
  { float zz = vWp.z, pa = texture2D( tSilt, vWp.xz * .019 + .31 ).w, pb = texture2D( tRock, vWp.xz * .043 + .1 ).z, pt = smoothstep( .47, .60, pa * .55 + pb * .45 );
    float sill = smoothstep( -64., -46., zz ), gard = ( 1. - sill ) * smoothstep( -136., -120., zz ), fall = smoothstep( -250., -262., zz ) * smoothstep( -350., -338., zz ), stat = smoothstep( -340., -356., zz ) * smoothstep( -470., -452., zz );
    mud *= mix( vec3( 1. ), vec3( .50, .53, .58 ), sill * ( .35 + .65 * pt ) );
    mud = mix( mud, vec3( .33, .155, .06 ) * ( .6 + .8 * s1.z ), gard * pt * .75 );
    mud = mix( mud, vec3( .52, .54, .50 ), fall * smoothstep( .50, .60, pb ) * smoothstep( .44, .56, pa ) * .8 ); mud *= mix( 1., .72, fall * ( 1. - pt ) );
    mud = mix( mud, vec3( .36, .27, .09 ) * ( .55 + .9 * s1.z ), stat * pt * .7 );
    float vein = 1. - smoothstep( .0, .035, abs( texture2D( tRock, vec2( vWp.x + vWp.z, vWp.y * 1.6 ) * .06 ).w - .52 ) ); vec3 ore = sill * vec3( .16, .22, .20 ) + gard * vec3( .42, .19, .07 ) + fall * vec3( .46, .47, .42 ) + stat * vec3( .45, .33, .10 );
    rock = mix( rock, ore + ( 1. - min( 1., sill + gard + fall + stat ) ) * vec3( .30, .38, .37 ), vein * .7 ); }`;
// Minimum level: two texture reads, no normal maps. The ripples stay, because the story needs them seen.
const LITE_GROUND = `
  vec3 wn = normalize( vWn ), an = abs( wn ); vec2 rq = an.y > max( an.x, an.z ) ? vWp.xz : an.x > an.z ? vWp.zy : vWp.xy;
  vec4 r1 = texture2D( tRock, rq * vec2( .15, .19 ) ); float rh = r1.z; vec2 rs = r1.xy * 2. - 1.; vec3 rg = an.y > max( an.x, an.z ) ? vec3( rs.x, 0., rs.y ) : an.x > an.z ? vec3( 0., rs.y, rs.x ) : vec3( rs, 0. ); vec4 s1 = texture2D( tSilt, vWp.xz * .21 ); vec2 ss = s1.xy * 2. - 1.;
  float zAmt = smoothstep( -120., -160., vWp.z ) * .30 + smoothstep( -340., -372., vWp.z ) * .30 + smoothstep( -486., -510., vWp.z ) * .55; zAmt *= 1.0 - .8 * smoothstep( -186., -200., vWp.z ) * smoothstep( -330., -300., vWp.z );
  float cover = smoothstep( .30, .62, wn.y + ( .5 - rh ) * .6 + ( vTerra.y - .72 ) * .55 + vTerra.z * .35 );
  vec3 rp = vec3( 0. ); float away = length( vViewPosition ); if ( cover > .1 && away < 30. ) rp = exp( - max( 0., away - 12. ) * .08 ) * silt( vWp.xz + ( s1.w - .5 ) * .4, zAmt + uRipple );
  vec3 rock = mix( vec3( .055, .061, .068 ), vec3( .20, .194, .182 ), smoothstep( .15, .8, rh ) ); rock = mix( rock, vec3( .17, .105, .062 ), smoothstep( .62, .85, r1.w ) * .5 );
  vec3 mud = mix( vec3( .200, .183, .158 ), vec3( .40, .375, .33 ), s1.z ) * ( 1. + rp.z * .4 );${MINERALS}
  diffuseColor.rgb = mix( rock, mud, cover ) * ( .45 + .55 * vTerra.x );`;
// Highest level: the eye's ray is walked into the texture's own height, so cracks and
// ledges shift against each other as you pass, and a finer grain fades in close up.
const RICH_RELIEF = `
        { float dist = distance( cameraPosition, vWp ), pk = ( 1. - smoothstep( 5., 18., dist ) ) * mix( .20, .05, smoothstep( .5, .85, wn.y ) );
          vec3 Vd = ( cameraPosition - vWp ) / dist, Vt = ( Vd - wn * dot( Vd, wn ) ) / max( dot( Vd, wn ), .4 ), gx;
          if ( pk > 0. ) for ( int i = 0; i < 5; i ++ ) { float hh = tri( tRock, P * vec3( .15, .19, .15 ), tw, gx ).z * .7 + tri( tRock, P.yzx * .83 + .3, tw.yzx, gx ).z * .3; P = mix( P, vWp + Vt * ( hh - .55 ) * pk, .7 ); } }`;
const RICH_GRIT = `
        float nearK = 1. - smoothstep( 3., 13., distance( cameraPosition, vWp ) ); vec4 r3 = tri( tRock, P.zxy * 3.3 + .17, tw.zxy, g3 ), s3 = texture2D( tSilt, P.xz * 4.3 + .2 ); g1 += g3.yzx * .5 * nearK;`;
export function terrainMaterial(tex, plain = false, mode = '') {
  const lite = mode === 'lite', rich = mode === 'rich', m = lite ? new THREE.MeshLambertMaterial({ color: 0xffffff }) : new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { tRock: { value: tex.rock }, tSilt: { value: tex.silt }, uTime: shared.uTime, uHeave: shared.uHeave, uPing: shared.uPing, uPingK: shared.uPingK, ...rippleUniforms });
    s.vertexShader = `attribute vec3 terra; varying vec3 vTerra, vWp, vWn; uniform float uTime, uHeave;\n` + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      ${plain ? `float dd = length( position.xz - cameraPosition.xz ); transformed.y += uHeave * ( sin( dd * 0.16 - uTime * 0.9 ) * 0.55 + 0.35 * sin( position.x * 0.09 + uTime * 0.5 ) ) * smoothstep( 3.0, 22.0, dd );` : ''}
      vTerra = terra; vWp = transformed; vWn = normal;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      uniform sampler2D tRock, tSilt; varying vec3 vTerra, vWp, vWn; uniform mat3 normalMatrix; uniform vec4 uPing; uniform float uPingK; ${RIPPLE_GLSL}
      vec4 tri( sampler2D t, vec3 p, vec3 w, out vec3 g ) {
        vec4 a = texture2D( t, p.zy ), b = texture2D( t, p.xz ), c = texture2D( t, p.xy ); vec2 A = a.xy*2.-1., B = b.xy*2.-1., C = c.xy*2.-1.;
        g = vec3( 0., A.y, A.x ) * w.x + vec3( B.x, 0., B.y ) * w.y + vec3( C.x, C.y, 0. ) * w.z; return a * w.x + b * w.y + c * w.z; }`)
      .replace('#include <map_fragment>', lite ? LITE_GROUND : `
        vec3 wn = normalize( vWn ), tw = pow( abs( wn ), vec3( 4.0 ) ); tw /= tw.x + tw.y + tw.z;
        vec3 g1, g2${rich ? ', g3' : ''}, P = vWp;${rich ? RICH_RELIEF : ''} vec4 r1 = tri( tRock, P * vec3( .15, .19, .15 ), tw, g1 ); ${mode === 'low' ? 'vec4 r2 = r1; g2 = g1;' : 'vec4 r2 = tri( tRock, P.yzx * .83 + .3, tw.yzx, g2 ); g2 = g2.zxy;'}
        float rh = r1.z * .62 + r2.z * .38;
        float zAmt = smoothstep( -120., -160., vWp.z ) * .30 + smoothstep( -340., -372., vWp.z ) * .30 + smoothstep( -486., -510., vWp.z ) * .55;
        zAmt *= 1.0 - .8 * smoothstep( -186., -200., vWp.z ) * smoothstep( -330., -300., vWp.z );
        float clump = texture2D( tSilt, vWp.xz * .035 ).w;
        vec3 rp = exp( - max( 0., length( vViewPosition ) - 14. ) * .05 ) * silt( vWp.xz + ( clump - .5 ) * .5, ( zAmt + uRipple ) * smoothstep( .25, .6, clump + zAmt * .7 ) );
        vec4 s1 = texture2D( tSilt, P.xz * .21 ), s2 = texture2D( tSilt, P.zx * .93 + .4 );${rich ? RICH_GRIT : ''}
        float cover = smoothstep( .30, .62, wn.y + ( .5 - rh ) * .75 + ( vTerra.y - .72 ) * .55 + vTerra.z * .35 );
        float dust = smoothstep( .1, .55, wn.y + ( .5 - rh ) * .5 ) * .35 * vTerra.y;
        float strata = texture2D( tRock, vec2( vWp.y * .11 + r1.w * .15, .5 ) ).w;
        vec3 rock = mix( vec3( .060, .066, .072 ), vec3( .155, .150, .142 ), rh * .75 + strata * .35 - .15 ); rock *= .55 + .85 * smoothstep( .15, .6, rh );
        rock = mix( rock, vec3( .17, .105, .062 ), smoothstep( .62, .85, r1.w ) * .5 );
        vec3 mud = mix( vec3( .235, .215, .185 ), vec3( .40, .375, .33 ), s1.z * .55 + s2.z * .3 + s1.w * .15 ); mud *= 1.0 + rp.z * .34;
        mud *= .80 + .3 * clump;${MINERALS}
        diffuseColor.rgb = mix( mix( rock, mud * .7, dust ), mud, cover ) * ( .45 + .55 * vTerra.x );
        vec3 sg = vec3( s1.x*2.-1., 0., s1.y*2.-1. ) * .55 + vec3( s2.y*2.-1., 0., s2.x*2.-1. ) * .45 + vec3( rp.x, 0., rp.y ) * .85;${rich ? ' sg += vec3( s3.x*2.-1., 0., s3.y*2.-1. ) * .5 * nearK; mud *= 1.; diffuseColor.rgb *= mix( 1., .72 + .56 * mix( r3.z, s3.z, cover ), nearK );' : ''}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix( .62 + .3 * rh, .93, cover );')
      .replace('#include <normal_fragment_maps>', lite ? 'normal = normalize( normalMatrix * ( wn + mix( rg * 1.2, vec3( ss.x * .55 + rp.x * .8, 0., ss.y * .55 + rp.y * .8 ), cover ) ) );' : 'normal = normalize( normalMatrix * normalize( wn + mix( g1 * 1.15 + g2 * .6, sg, cover ) ) );')
      .replace('#include <emissivemap_fragment>', `if ( uPingK > 0. ) { float pd = distance( vWp, uPing.xyz ), beh = uPing.w - pd;
        float trail = beh > 0. ? exp( -beh * .22 ) : 0., front = exp( -abs( beh ) * 2.6 ); float hy = vWp.y + ( vWp.x + vWp.z ) * .13, fw = fwidth( hy * 2.2 ) + 1e-4, ln = 1. - smoothstep( 0., fw * 1.6, abs( fract( hy * 2.2 ) - .5 ) ); ln *= 1. - smoothstep( .3, 1., fw );
        totalEmissiveRadiance += vec3( .25, .75, .85 ) * ( ln * trail * .55 + front * .28 ) * uPingK * exp( -pd * .018 ); }`)
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n reflectedLight.indirectDiffuse *= vTerra.x * vTerra.x;' + (lite ? '' : ' reflectedLight.directSpecular = min( reflectedLight.directSpecular, vec3( .6 ) ); reflectedLight.indirectSpecular = min( reflectedLight.indirectSpecular, vec3( .6 ) );'));
  };
  m.customProgramCacheKey = () => 'terra' + plain + mode;
  return m;
}

/** level: {cell, lite, plain:[rings, segs]}; `whole` joins each slice of trench into one mesh. */
export async function buildTerrain(tex, onProgress, { cell = 0.7, mode = '', plain: [rings, segs] = [110, 144], stop, budget = 9 } = {}) {
  const BS = cell * BN, whole = cell > 0.7, fine = mode === 'rich';
  const group = new THREE.Group(); group.name = 'terrain';
  const mat = terrainMaterial(tex, false, mode);
  let last = performance.now(), tris = 0;
  const put = (geo) => { const m = new THREE.Mesh(geo, mat); m.receiveShadow = true; m.castShadow = !whole; m.matrixAutoUpdate = false; group.add(m); tris += geo.index.count / 3; };
  const z1 = Math.ceil(Z_MAX / BS), z0 = Math.floor(Z_MIN / BS);
  for (let k = z1; k >= z0; k--) {
    const oz = k * BS, wm = Math.min(46, Math.max(at('w', oz), at('w', oz + BS))), cx = at('x', oz + BS / 2), fy = Math.min(at('y', oz), at('y', oz + BS));
    const quads = new Map(), slice = [], narrow = (z) => Math.min(at('w', z), at('w', z + BS / 2), at('w', z + BS)) < 5, tight = narrow(oz), reach = tight && !narrow(oz + BS) ? cell * 0.55 : 0, pit = oz < 30 && oz > -50, top = Math.min(30, Math.max(at('h', oz), at('h', oz + BS))) + 4;
    const x0 = Math.floor((cx - wm - 11) / BS), x1 = Math.floor((cx + wm + (oz < 34 && oz > -50 ? 26 : 11)) / BS), y0 = Math.floor((fy - (pit ? 30 : 4)) / BS), y1 = Math.floor((fy + top) / BS);
    for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) {
      const d = field((i + 0.5) * BS, (j + 0.5) * BS, oz + BS / 2);
      if (Math.abs(d) > BS * (oz < 44 && oz > -62 && (i + 1) * BS > cx ? 7 : 1.2)) continue; // the pulled-back wall is steeper than a true distance
      if (fine) { const g = meshBlock(i * BS, j * BS, oz, cell, true), q = (i >> 1) + '_' + (j >> 1); if (g) { if (!quads.has(q)) quads.set(q, []); quads.get(q).push(g); } }
      else if (!whole) { const g = meshBlock(i * BS, j * BS, oz, cell); if (g) put(g); }
      // Tight passages keep a finer mesh, so walls stay where the diver bumps into them.
      else if (!tight) { const g = meshBlock(i * BS, j * BS, oz, cell); if (g) slice.push(g); }
      else for (let q = 0; q < 8; q++) { const g = meshBlock((i + (q & 1) / 2) * BS, (j + ((q >> 1) & 1) / 2) * BS, oz + (q >> 2) * BS / 2, cell / 2, false, q >> 2 ? reach : 0); if (g) slice.push(g); }
      if (performance.now() - last > budget) { onProgress?.((z1 - k) / (z1 - z0)); await new Promise((r) => setTimeout(r, 0)); if (stop?.()) { for (const m of group.children) m.geometry.dispose(); return null; } last = performance.now(); }
    }
    for (const s of quads.values()) { const g = mergeGeometries(s); g.computeBoundingSphere(); g.computeBoundingBox(); put(g); for (const q of s) q.dispose(); }
    if (slice.length) { const g = mergeGeometries(slice); g.computeBoundingSphere(); g.computeBoundingBox(); put(g); for (const s of slice) s.dispose(); }
  }
  // The Floor: a plain with no far side.
  const pos = [], ter = [], ind = [];
  for (let r = 0; r <= rings; r++) for (let s = 0; s <= segs; s++) { const R = Math.pow(r / rings, 2.0) * 190, a = s / segs * Math.PI * 2; const X = Math.cos(a) * R, Z = -590 + Math.sin(a) * R; pos.push(X, plainAt(X, Z) - 0.02, Z); ter.push(1, 1, 1); }
  for (let r = 0; r < rings; r++) for (let s = 0; s < segs; s++) { const a = r * (segs + 1) + s, b = a + segs + 1; ind.push(a, a + 1, b, b, a + 1, b + 1); }
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); pg.setAttribute('terra', new THREE.Float32BufferAttribute(ter, 3)); pg.setIndex(ind);
  pg.computeVertexNormals(); const keep = [], P = pg.attributes.position; // cut the part that lies behind the trench mouth
  for (let i = 0; i < ind.length; i += 3) if (Math.min(P.getZ(ind[i]), P.getZ(ind[i + 1]), P.getZ(ind[i + 2])) < -508) keep.push(ind[i], ind[i + 1], ind[i + 2]);
  pg.setIndex(keep);
  const plain = new THREE.Mesh(pg, terrainMaterial(tex, true, mode)); plain.receiveShadow = true; plain.frustumCulled = false; plain.name = 'plain'; group.add(plain);
  group.userData = { tris, boulders };
  return group;
}
