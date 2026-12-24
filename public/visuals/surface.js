// One surface shader for every model: a physically based material with textures
// projected in the object's own space, so no model needs UVs.
import * as THREE from 'three';

export const shared = { uTime: { value: 0 }, uStress: { value: 0 }, uGrime: { value: null }, uHeave: { value: 0 }, uPing: { value: new THREE.Vector4(0, 0, 0, 0) }, uPingK: { value: 0 } };

const VERT_PARS = `
varying vec3 vTriP; varying vec3 vTriN; varying mat3 vTriM;
uniform float uTime;
`;
const VERT = `
  vTriP = position; vTriN = normal;
  #ifdef USE_INSTANCING
    vTriM = normalMatrix * mat3( instanceMatrix ); vTriP += instanceMatrix[3].xyz * 0.37;
  #else
    vTriM = normalMatrix;
  #endif
  #ifdef USE_SKINNING
    vTriM = normalMatrix * mat3( skinMatrix );
  #endif
`;
const FRAG_PARS = `
varying vec3 vTriP; varying vec3 vTriN; varying mat3 vTriM;
uniform sampler2D tSurf; uniform sampler2D uGrime; uniform float uScale, uBump, uWear, uGrimeAmt, uTime; uniform vec3 uTint, uWearCol, uGrimeCol; uniform vec2 uRough;
vec4 triS; vec3 triG; float triWear; float triGrime;
void triplanar() {
  vec3 w = pow( abs( normalize( vTriN ) ), vec3( 5.0 ) ); w /= w.x + w.y + w.z;
  vec3 p = vTriP * uScale;
  vec4 a = texture2D( tSurf, p.zy ), b = texture2D( tSurf, p.xz ), c = texture2D( tSurf, p.xy );
  triS = a * w.x + b * w.y + c * w.z;
  vec2 A = a.xy * 2.0 - 1.0, B = b.xy * 2.0 - 1.0, C = c.xy * 2.0 - 1.0;
  triG = vec3( 0.0, A.y, A.x ) * w.x + vec3( B.x, 0.0, B.y ) * w.y + vec3( C.x, C.y, 0.0 ) * w.z;
  vec3 g = vTriP * 0.31;
  #ifdef SURF_LOW
  float gr = texture2D( uGrime, g.xz + g.y * 0.6 ).a;
  #else
  float gr = texture2D( uGrime, g.zy + 0.37 ).a * w.x + texture2D( uGrime, g.xz ).a * w.y + texture2D( uGrime, g.xy + 0.71 ).a * w.z;
  #endif
  #ifdef SURF_RICH
  // Close up, the same grain again at a finer scale, so nothing goes smooth at arm's length.
  float nearK = 1.0 - smoothstep( 2.5, 9.0, length( vViewPosition ) ); vec3 q = p.yzx * 4.7 + 0.31;
  vec4 d = texture2D( tSurf, q.zy ) * w.y + texture2D( tSurf, q.xz ) * w.z + texture2D( tSurf, q.xy ) * w.x; vec2 dg = d.xy * 2.0 - 1.0;
  triG += nearK * 0.42 * ( vec3( 0.0, dg.y, dg.x ) * w.x + vec3( dg.x, 0.0, dg.y ) * w.y + vec3( dg.x, dg.y, 0.0 ) * w.z ); triS.z = mix( triS.z, triS.z * 0.7 + d.z * 0.3, nearK );
  #endif
  triGrime = smoothstep( 0.40, 0.95, gr + ( vTriN.y * 0.22 ) ) * uGrimeAmt;
  triWear = triS.w * uWear * ( 1.0 - triGrime * 0.6 );
}
`;
/** surf(tex, {color, rough, metal, scale, bump, wear, grime, physical, vertex}) */
export function surf(tex, o = {}) {
  const phys = o.clearcoat || o.sheen || o.transmission || o.physical;
  const m = new (phys ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial)({ color: o.color ?? 0x888888, roughness: 1, metalness: o.metal ?? 0, side: o.side ?? THREE.FrontSide, emissive: o.emissive ?? 0, emissiveIntensity: o.emissiveIntensity ?? 1, transparent: !!o.transparent, opacity: o.opacity ?? 1, vertexColors: !!o.vertexColors });
  if (o.clearcoat) { m.clearcoat = o.clearcoat; m.clearcoatRoughness = o.clearcoatRoughness ?? 0.2; }
  if (o.sheen) { m.sheen = o.sheen; m.sheenRoughness = 0.6; m.sheenColor = new THREE.Color(o.sheenColor ?? 0xffffff); }
  m.userData.o = o; const r = o.rough ?? 0.6;
  m.userData.u = {
    tSurf: { value: tex }, uGrime: shared.uGrime, uTime: shared.uTime, uScale: { value: o.scale ?? 1 }, uBump: { value: o.bump ?? 1 }, uWear: { value: o.wear ?? 0 },
    uGrimeAmt: { value: o.grime ?? 0.5 }, uTint: { value: new THREE.Color(o.tint ?? 0xffffff) }, uWearCol: { value: new THREE.Color(o.wearColor ?? 0x8a8780) },
    uGrimeCol: { value: new THREE.Color(o.grimeColor ?? 0x4a453a) }, uRough: { value: new THREE.Vector2(Math.max(0.04, r - (o.roughVar ?? 0.12)), Math.min(1, r + (o.roughVar ?? 0.12))) }, ...(o.uniforms || {}),
  };
  const wm = (o.wearMetal ?? 0.9).toFixed(2);
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, m.userData.u);
    s.vertexShader = VERT_PARS + (o.vertPars || '') + '\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + VERT + (o.vertex || ''));
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\n' + FRAG_PARS + (o.fragPars || ''))
      .replace('#include <map_fragment>', `triplanar();
        diffuseColor.rgb *= mix( vec3( 1.0 ), uTint, triS.w ) * ( 0.62 + 0.76 * triS.z );
        diffuseColor.rgb = mix( diffuseColor.rgb, uWearCol, triWear ); diffuseColor.rgb = mix( diffuseColor.rgb, uGrimeCol * ( 0.6 + 0.8 * triS.z ), triGrime );` + (o.albedo || ''))
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix( mix( uRough.x, uRough.y, triS.z ), 0.95, triGrime );' + (o.roughness || ''))
      .replace('#include <metalnessmap_fragment>', `float metalnessFactor = mix( mix( metalness, ${wm}, triWear ), 0.0, triGrime );`)
      .replace('#include <normal_fragment_maps>', `normal = normalize( normal + vTriM * triG * uBump * ( 1.0 - triGrime * 0.5 ) * ( gl_FrontFacing ? 1.0 : -1.0 ) );`)
      .replace('#include <emissivemap_fragment>', o.emit || '');
  };
  m.customProgramCacheKey = () => 'surf' + wm + (o.vertPars || '') + (o.vertex || '') + (o.albedo || '') + (o.emit || '') + (o.fragPars || '') + (o.roughness || '');
  return m;
}
