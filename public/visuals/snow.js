// Marine snow: flakes that wrap around the diver and only exist where light finds them.
import * as THREE from 'three';
import { LAMP_GLSL, ABSORB_GLSL } from './water.js';
import { rng } from './noise.js';

export function makeSnow(count, vu, box = 15) {
  const r = rng(3), p = new Float32Array(count * 3), s = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) { p[i * 3] = r(); p[i * 3 + 1] = r(); p[i * 3 + 2] = r(); s[i * 4] = Math.pow(r(), 5); s[i * 4 + 1] = r(); s[i * 4 + 2] = r(); s[i * 4 + 3] = r(); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('seed', new THREE.BufferAttribute(s, 4));
  const u = { uOff: { value: new THREE.Vector3() }, uCam: { value: new THREE.Vector3() }, uBox: { value: box }, uPx: { value: 800 }, uTime: { value: 0 }, uAmt: { value: 1 }, uStir: { value: 1 }, uAmb: { value: new THREE.Vector3() }, uSpotP: vu.uSpotP, uSpotD: vu.uSpotD, uSpotC: vu.uSpotC, uSpotA: vu.uSpotA, uGlowP: vu.uGlowP, uGlowC: vu.uGlowC, uDensity: vu.uDensity };
  const m = new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    vertexShader: `attribute vec4 seed; uniform vec3 uOff, uCam, uAmb; uniform float uBox, uPx, uTime, uAmt, uStir, uDensity; uniform vec3 uSpotP[3], uSpotD[3], uSpotC[3], uGlowP[8], uGlowC[8]; uniform float uSpotA[3];
      varying vec3 vC; varying vec3 vS; ${LAMP_GLSL}
      void main() {
        vec3 w = position * uBox + uOff * ( .6 + .8 * seed.y ) + uStir * .22 * vec3( sin( uTime * .31 + seed.y * 40. ), sin( uTime * .23 + seed.z * 50. ), cos( uTime * .27 + seed.w * 60. ) );
        vec3 rel = mod( w - uCam, uBox ) - uBox * .5; vec4 mv = viewMatrix * vec4( rel + uCam, 1. ); float d = length( mv.xyz );
        vec3 K = ${ABSORB_GLSL} * uDensity, L = uAmb;
        for ( int k = 0; k < 3; k ++ ) { vec3 l = mv.xyz - uSpotP[k]; float q = length( l ); L += uSpotC[k] * lampProfile( dot( l / q, uSpotD[k] ), uSpotA[k] ) * exp( -K * q ) / ( q * q + .4 ); }
        for ( int k = 0; k < 8; k ++ ) { vec3 l = mv.xyz - uGlowP[k]; L += uGlowC[k] * .6 / ( dot( l, l ) + .15 ); }
        float size = ( .0062 + .030 * seed.x ); float px = size * uPx / max( -mv.z, .05 );
        float edge = smoothstep( uBox * .5, uBox * .36, d ) * smoothstep( .22, .7, d );
        // Very near flakes go out of focus.
        float blur = 1. + 6. * smoothstep( 1.7, .35, d ); px *= blur; float vis = min( 1., px * px / 2.2 );
        vC = L * exp( -K * d ) * edge * vis * ( .35 + .9 * seed.z ) * 4.2 * step( seed.w, uAmt ) / ( blur * sqrt( blur ) ); vC = vC / ( 1. + max( vC.g, vC.b ) * 1.1 ); vS = vec3( seed.y * 6.283, blur, seed.x );
        gl_PointSize = clamp( px, 1.6, 90. ); gl_Position = projectionMatrix * mv; if ( mv.z > -.1 ) gl_Position.z = 2. * gl_Position.w;
      }`,
    fragmentShader: `varying vec3 vC, vS; void main() { vec2 q = gl_PointCoord * 2. - 1.; float a = atan( q.y, q.x ) + vS.x; float soft = smoothstep( 1.2, 2.6, vS.y ), rough = 1. - soft; float r = length( q ) * ( 1. + rough * ( .20 * sin( a * 3. + vS.x ) + .13 * sin( a * 5. - vS.x * 2. ) ) );
      float s = mix( smoothstep( 1., .1, r ), smoothstep( 1., .45, r ) * ( .55 + .45 * r ) * .6, soft ); gl_FragColor = vec4( vC * s, 1. ); }`,
  });
  const pts = new THREE.Points(g, m); pts.frustumCulled = false; pts.renderOrder = 20; pts.userData.u = u; pts.userData.box = box; return pts;
}

/** Soft halos round the nearest lights, for the level that has no haze pass. One draw call. */
export function makeHalos(vu, n) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('id', new THREE.BufferAttribute(Float32Array.from({ length: n }, (_, i) => i), 1));
  const m = new THREE.ShaderMaterial({ uniforms: { uGlowP: vu.uGlowP, uGlowC: vu.uGlowC, uDensity: vu.uDensity, uPx: { value: 800 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    vertexShader: `attribute float id; uniform vec3 uGlowP[${n}], uGlowC[${n}]; uniform float uDensity, uPx; varying vec3 vC; void main() { vec3 p = uGlowP[int( id )], c = uGlowC[int( id )]; float d = length( p ); vC = c * uDensity * 3. * exp( -${ABSORB_GLSL} * uDensity * d ); p *= max( d - .3, .1 ) / max( d, .1 );
      gl_PointSize = clamp( 3.6 * uPx / max( -p.z, .3 ), 1., 420. ); gl_Position = projectionMatrix * vec4( p, 1. ); if ( c.x + c.y + c.z <= 0. || p.z > -.1 ) gl_Position = vec4( 2., 2., 2., 1. ); }`,
    fragmentShader: 'varying vec3 vC; void main() { float r = length( gl_PointCoord * 2. - 1. ); gl_FragColor = vec4( vC * max( 0., 1. / ( r * 1.8 + .1 ) - 1. / 1.9 ), 1. ); }' });
  const p = new THREE.Points(g, m); p.frustumCulled = false; p.renderOrder = 19; return p;
}
