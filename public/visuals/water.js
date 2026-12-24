// Water optics. Every built-in Three.js material is patched so that light is
// absorbed by the water it crosses, both from lamp to surface and from surface
// to eye. Red dies first, so distance reads as blue-green, then as nothing.
import * as THREE from 'three';

// Per-channel absorption relative to fog density (r, g, b).
export const ABSORB = new THREE.Vector3(2.15, 0.98, 0.80);
const K = `vec3(${ABSORB.x.toFixed(3)}, ${ABSORB.y.toFixed(3)}, ${ABSORB.z.toFixed(3)})`;

let patched = false;
export function patchWater() {
  if (patched) return;
  patched = true;
  const C = THREE.ShaderChunk;
  C.fog_vertex = `
#ifdef USE_FOG
  vFogDepth = length( mvPosition.xyz );
#endif`;
  C.fog_fragment = `
#ifdef USE_FOG
  {
    vec3 waterT = exp( - ${K} * fogDensity * max( vFogDepth, 0.0 ) ); // multisampled edges can extrapolate below zero
    gl_FragColor.rgb = gl_FragColor.rgb * waterT + fogColor * ( 1.0 - waterT );
  }
#endif`;
  const swap = (from, to) => {
    if (!C.lights_pars_begin.includes(from)) throw new Error('water.js: this Three.js version has a different light shader');
    C.lights_pars_begin = C.lights_pars_begin.replace(from, to);
  };
  const absorb = `
    #if defined( USE_FOG ) && defined( FOG_EXP2 )
      light.color *= exp( - ${K} * fogDensity * lightDistance );
    #endif`;
  swap('light.color *= getDistanceAttenuation( lightDistance, pointLight.distance, pointLight.decay );',
    'light.color *= getDistanceAttenuation( lightDistance, pointLight.distance, pointLight.decay );' + absorb);
  // The lamp has a hot centre, a soft ring and a dim spill, like a real reflector.
  swap('light.color = spotLight.color * spotAttenuation;', `
      float lampC = clamp( ( angleCos - spotLight.coneCos ) / ( 1.0 - spotLight.coneCos ), 0.0, 1.0 );
      float lampP = 0.10 + 0.5 * lampC * lampC + 0.8 * pow( lampC, 7.0 ) + 0.16 * exp( - pow( ( lampC - 0.52 ) * 13.0, 2.0 ) );
      light.color = spotLight.color * spotAttenuation * lampP;`);
  swap('light.color *= getDistanceAttenuation( lightDistance, spotLight.distance, spotLight.decay );',
    'light.color *= getDistanceAttenuation( lightDistance, spotLight.distance, spotLight.decay ) * ( lightDistance * lightDistance / ( lightDistance * lightDistance + 24.0 ) );' + absorb);
}

export const LAMP_GLSL = `
float lampProfile( float c, float coneCos ) {
  float lampC = clamp( ( c - coneCos ) / ( 1.0 - coneCos ), 0.0, 1.0 );
  return smoothstep( 0.0, 0.14, lampC ) * ( 0.10 + 0.5 * lampC * lampC + 0.8 * pow( lampC, 7.0 ) + 0.16 * exp( - pow( ( lampC - 0.52 ) * 13.0, 2.0 ) ) );
}`;
export const ABSORB_GLSL = K;
