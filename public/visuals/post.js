// Everything after the scene is drawn: volumetric lamp, glows, bloom, visor, grade.
import * as THREE from 'three';
import { LAMP_GLSL, ABSORB_GLSL } from './water.js';

const VERT = 'varying vec2 vUv; void main(){ vUv = position.xy*.5+.5; gl_Position = vec4(position.xy,0.,1.); }';
const NOISE = 'float ign( vec2 p ){ return fract( 52.9829189 * fract( dot( p, vec2( .06711056, .00583715 ) ) ) ); }';
export const GLOWS = 8;

export class Post {
  constructor(renderer, q) {
    this.r = renderer; this.q = q;
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.quad = new THREE.Mesh(g); this.quad.frustumCulled = false;
    const mk = (frag, uniforms, defines = {}) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: 'varying vec2 vUv;\n' + frag, uniforms, defines, depthTest: false, depthWrite: false, toneMapped: false });
    // Small tiling 3D noise for drifting murk.
    const n = 32, d = new Uint8Array(n * n * n); let s = 5; for (let i = 0; i < d.length; i++) { s = (s * 16807) % 2147483647; d[i] = s & 255; }
    const vol = this.vol = new THREE.Data3DTexture(d, n, n, n); vol.format = THREE.RedFormat; vol.minFilter = vol.magFilter = THREE.LinearFilter; vol.wrapS = vol.wrapT = vol.wrapR = THREE.RepeatWrapping; vol.unpackAlignment = 1; vol.needsUpdate = true;
    const arr = (n, f) => Array.from({ length: n }, f);
    this.vu = {
      tDepth: { value: null }, tVol: { value: vol }, tShadow: { value: null }, tShadow2: { value: null }, uShadowM2: { value: new THREE.Matrix4() }, uHasShadow2: { value: 0 }, uInvP: { value: new THREE.Matrix4() }, uCamW: { value: new THREE.Matrix4() }, uShadowM: { value: new THREE.Matrix4() },
      uSpotP: { value: arr(3, () => new THREE.Vector3()) }, uSpotD: { value: arr(3, () => new THREE.Vector3(0, 0, -1)) }, uSpotC: { value: arr(3, () => new THREE.Vector3()) }, uSpotA: { value: arr(3, () => 0.9) },
      uGlowP: { value: arr(GLOWS, () => new THREE.Vector3()) }, uGlowC: { value: arr(GLOWS, () => new THREE.Vector3()) },
      uDensity: { value: 0.03 }, uScatter: { value: 1 }, uTime: { value: 0 }, uHasShadow: { value: 0 }, uNF: { value: new THREE.Vector2() }, uDrift: { value: new THREE.Vector3() },
    };
    this.volMat = mk(`
      uniform highp sampler2D tDepth; uniform highp sampler3D tVol; uniform highp sampler2DShadow tShadow; uniform mat4 uInvP, uCamW, uShadowM;
      uniform vec3 uSpotP[3], uSpotD[3], uSpotC[3]; uniform float uSpotA[3]; uniform vec3 uGlowP[${GLOWS}], uGlowC[${GLOWS}]; uniform float uDensity, uScatter, uTime, uHasShadow; uniform vec3 uDrift;
      #ifdef RICH
      uniform highp sampler2DShadow tShadow2; uniform mat4 uShadowM2; uniform float uHasShadow2;
      #endif
      ${NOISE} ${LAMP_GLSL}
      void main() {
        float z = texture2D( tDepth, vUv ).x; vec4 v = uInvP * vec4( vUv * 2. - 1., z * 2. - 1., 1. ); vec3 pos = v.xyz / v.w;
        float dist = length( pos ); vec3 rd = pos / dist; float far = min( dist, 20. ); vec3 K = ${ABSORB_GLSL} * uDensity;
        vec3 sum = vec3( 0. ); float j = ign( gl_FragCoord.xy );
        for ( int i = 0; i < STEPS; i ++ ) {
          float a = ( float( i ) + j ) / float( STEPS ), t = far * a * a, dt = far * ( 2. * a ) / float( STEPS );
          vec3 p = rd * t, wp = ( uCamW * vec4( p, 1. ) ).xyz + uDrift;
          float murk = texture( tVol, wp * .021 ).r * .6 + texture( tVol, wp * .067 + .3 ).r * .4; 
          #ifdef RICH
          murk += ( texture( tVol, wp * .17 + .6 ).r - .5 ) * .55 + ( texture( tVol, wp * .43 + .2 ).r - .5 ) * .35 * smoothstep( 10., 3., t );
          #endif
          #ifdef RICH
          murk = .22 + 1.75 * smoothstep( .33, .70, murk );
          #else
          murk = .45 + 1.3 * smoothstep( .34, .72, murk );
          #endif
          vec3 L = vec3( 0. );
          for ( int k = 0; k < 3; k ++ ) {
            if ( uSpotC[k].x + uSpotC[k].z <= 0. ) continue;
            vec3 l = p - uSpotP[k]; float d2 = dot( l, l ), d = sqrt( d2 ), c = dot( l / d, uSpotD[k] );
            float lc = clamp( ( c - uSpotA[k] ) / ( 1. - uSpotA[k] ), 0., 1. ); if ( lc <= 0. ) continue; float s = 1.9 * pow( lc, 8. ) + .5 * lc * lc * lc + .05 * smoothstep( 0., .2, lc );
            if ( k == 0 && uHasShadow > .5 ) { vec4 sc = uShadowM * vec4( p, 1. ); sc.xyz /= sc.w; if ( sc.z < 1. && sc.w > 0. ) s *= texture( tShadow, vec3( sc.xy, sc.z - .0004 ) ); }
            #ifdef RICH
            if ( k == 1 && uHasShadow2 > .5 ) { vec4 sc = uShadowM2 * vec4( p, 1. ); sc.xyz /= sc.w; if ( sc.z < 1. && sc.w > 0. ) s *= texture( tShadow2, vec3( sc.xy, sc.z - .0006 ) ); }
            #endif
            float ph = .35 + .65 * pow( .5 + .5 * dot( rd, uSpotD[k] ), 2. );
            L += uSpotC[k] * s * ph * exp( -K * d - .26 * d ) * 1.7 / ( .14 + d );
          }
          sum += L * murk * exp( -K * t ) * dt;
        }
        sum *= uDensity * uScatter;
        // Point glows: the in-scatter integral has a closed form.
        for ( int k = 0; k < ${GLOWS}; k ++ ) {
          if ( uGlowC[k].x + uGlowC[k].y + uGlowC[k].z <= 0. ) continue;
          float b = dot( rd, uGlowP[k] ), h = sqrt( max( dot( uGlowP[k], uGlowP[k] ) - b * b, 0. ) + .02 );
          float I = ( atan( ( dist - b ) / h ) - atan( -b / h ) ) / h;
          sum += uGlowC[k] * I * uDensity * exp( -K * max( b, 0. ) * 1.15 );
        }
        gl_FragColor = vec4( min( sum, vec3( 6. ) ), far );
      }`, this.vu, { STEPS: 14 });
    this.blurMat = mk(`uniform sampler2D t; uniform vec2 px; void main(){ vec4 c = texture2D( t, vUv ); vec3 s = c.rgb; float w = 1.;
      for ( int y=-1;y<=2;y++ ) for ( int x=-1;x<=2;x++ ) { vec4 a = texture2D( t, vUv + ( vec2( x, y ) - .5 ) * px ); float k = exp( -abs( a.a - c.a ) / ( .12 * c.a + .1 ) ); s += a.rgb * k; w += k; } gl_FragColor = vec4( s / w, c.a ); }`, { t: { value: null }, px: { value: new THREE.Vector2() } });
    // Contact shading: corners and the undersides of things sit darker. Highest level only.
    this.aoMat = mk(`uniform highp sampler2D tDepth; uniform mat4 uInvP; uniform vec2 uPx, uProj; ${NOISE}
      vec3 at( vec2 uv ) { vec4 v = uInvP * vec4( uv * 2. - 1., texture2D( tDepth, uv ).x * 2. - 1., 1. ); return v.xyz / v.w; }
      void main() {
        vec3 p = at( vUv ), l = at( vUv - vec2( uPx.x, 0. ) ), r = at( vUv + vec2( uPx.x, 0. ) ), d = at( vUv - vec2( 0., uPx.y ) ), u = at( vUv + vec2( 0., uPx.y ) ); float z = -p.z, far = min( length( p ), 20. );
        vec3 dx = abs( r.z - p.z ) < abs( p.z - l.z ) ? r - p : p - l, dy = abs( u.z - p.z ) < abs( p.z - d.z ) ? u - p : p - d, n = normalize( cross( dx, dy ) );
        float R = min( .7, .22 * z ), o = 0., j = ign( gl_FragCoord.xy ); vec2 pr = min( R * uProj * .5 / z, vec2( .2 ) );
        for ( int i = 0; i < 18; i ++ ) { float a = ( float( i ) + j ) / 18., g = float( i ) * 2.39996 + j * 6.2832; vec2 q = vUv + vec2( cos( g ), sin( g ) ) * pr * a; vec3 v = at( clamp( q, 0., 1. ) ) - p; float d2 = dot( v, v ); o += max( 0., dot( v, n ) - .012 * z ) / ( d2 + .02 * R * R ) * max( 0., 1. - d2 / ( R * R ) ); }
        gl_FragColor = vec4( vec3( mix( clamp( 1. - o * R * .17, 0., 1. ), 1., smoothstep( 14., 26., z ) ) ), far );
      }`, { tDepth: this.vu.tDepth, uInvP: this.vu.uInvP, uPx: { value: new THREE.Vector2() }, uProj: { value: new THREE.Vector2() } });
    // Depth-aware upsample, so the half-resolution haze keeps crisp silhouettes.
    this.addMat = mk(`uniform sampler2D tScene, tVolume; uniform highp sampler2D tDepth; uniform mat4 uInvP; uniform vec2 uLow;
      #ifdef RICH
      uniform sampler2D tAO;
      #endif
      void main(){
      vec4 v = uInvP * vec4( vUv * 2. - 1., texture2D( tDepth, vUv ).x * 2. - 1., 1. ); float d = min( length( v.xyz / v.w ), 20. ); // the lamp haze ends at 20 m
      vec2 q = vUv * uLow - .5, f = fract( q ), b = ( floor( q ) + .5 ) / uLow; vec3 s = vec3( 0. ); float w = 1e-5, ao = 0.;
      for ( int y = 0; y < 2; y ++ ) for ( int x = 0; x < 2; x ++ ) { vec2 o = vec2( x, y ); vec4 a = texture2D( tVolume, b + o / uLow ); vec2 k = mix( 1. - f, f, o ); float g = ( k.x * k.y + .002 ) / ( .02 + abs( a.a - d ) / d ); s += a.rgb * g; w += g;
        #ifdef RICH
        ao += texture2D( tAO, b + o / uLow ).r * g;
        #endif
      }
      vec3 c = texture2D( tScene, vUv ).rgb;
      #ifdef RICH
      c *= mix( clamp( ao / w, 0., 1. ), 1., smoothstep( .8, 2.5, max( c.r, max( c.g, c.b ) ) ) ); // lamps and lenses keep their light
      #endif
      c += s / w; if ( ! ( dot( c, c ) < 1e6 ) ) c = vec3( 0. ); gl_FragColor = vec4( clamp( c, 0., 40. ), 1. ); }`, { tScene: { value: null }, tVolume: { value: null }, tAO: { value: null }, tDepth: this.vu.tDepth, uInvP: this.vu.uInvP, uLow: { value: new THREE.Vector2() } });
    this.downMat = mk(`uniform sampler2D t; uniform vec2 px; uniform float first; void main(){ vec3 s = texture2D( t, vUv ).rgb * 4.;
      s += texture2D( t, vUv + px * vec2(-1,-1) ).rgb + texture2D( t, vUv + px * vec2(1,-1) ).rgb + texture2D( t, vUv + px * vec2(-1,1) ).rgb + texture2D( t, vUv + px * vec2(1,1) ).rgb; s /= 8.;
      if ( first > .5 ) { s = min( s, vec3( 24. ) ); float l = max( s.r, max( s.g, s.b ) ); s *= smoothstep( .25, 1.6, l ) * .85 + .15; } gl_FragColor = vec4( max( s, 0. ), 1. ); }`, { t: { value: null }, px: { value: new THREE.Vector2() }, first: { value: 0 } });
    this.upMat = mk(`uniform sampler2D t, tB; uniform vec2 px; uniform float k; void main(){ vec3 s = vec3( 0. );
      s += texture2D( t, vUv + px * vec2(-2,0) ).rgb + texture2D( t, vUv + px * vec2(2,0) ).rgb + texture2D( t, vUv + px * vec2(0,-2) ).rgb + texture2D( t, vUv + px * vec2(0,2) ).rgb;
      s += 2. * ( texture2D( t, vUv + px * vec2(-1,1) ).rgb + texture2D( t, vUv + px * vec2(1,1) ).rgb + texture2D( t, vUv + px * vec2(1,-1) ).rgb + texture2D( t, vUv + px * vec2(-1,-1) ).rgb );
      gl_FragColor = vec4( texture2D( tB, vUv ).rgb + s / 12. * k, 1. ); }`, { t: { value: null }, tB: { value: null }, px: { value: new THREE.Vector2() }, k: { value: 0.9 } });
    this.fu = { t: { value: null }, tB: { value: null }, uTime: { value: 0 }, uStress: { value: 0 }, uAspect: { value: 1 }, uExposure: { value: 1 }, uFade: { value: 1 }, uFluid: { value: 0 }, uGrain: { value: 1 }, uVisor: { value: 1 }, uFlash: { value: 0 }, uTwo: { value: 0 }, uSat: { value: 1 }, uPulse: { value: 0 }, uBeamA: { value: new THREE.Vector2() }, uBeamB: { value: new THREE.Vector2() }, uBeamC: { value: new THREE.Vector3() }, uBright: { value: 1 }, uBreath: { value: 0 } };
    const finalSrc = `
      uniform sampler2D t, tB; uniform float uTime, uStress, uAspect, uExposure, uFade, uFluid, uGrain, uVisor, uFlash, uTwo, uSat, uPulse, uBright, uBreath; uniform vec2 uBeamA, uBeamB; uniform vec3 uBeamC;
      float h( vec2 p ){ vec3 q = fract( vec3( p.xyx ) * .1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
      float vn( vec2 p ){ vec2 i = floor( p ), f = fract( p ); f = f*f*(3.-2.*f); return mix( mix( h(i), h(i+vec2(1,0)), f.x ), mix( h(i+vec2(0,1)), h(i+vec2(1,1)), f.x ), f.y ); }
      vec3 aces( vec3 x ){ return clamp( ( x * ( 2.51 * x + .03 ) ) / ( x * ( 2.43 * x + .59 ) + .14 ), 0., 1. ); }
      void main() {
        vec2 c = vUv - .5, a = c * vec2( uAspect, 1. ); float r2 = dot( a, a );
        // The visor bends the edge of the view; fear tightens it.
        vec2 uv = .5 + c * ( 1. - uVisor * .035 + ( uVisor * .06 + uStress * .05 ) * r2 );
        // Rising fluid line inside the helmet.
        float line = uFluid * 1.25 - .12 + sin( c.x * 9. + uTime * 2.1 ) * .008 + sin( c.x * 23. - uTime * 3.3 ) * .004, under = uFluid <= 0. ? 0. : uFluid >= 1. ? 0. : smoothstep( .004, -.004, vUv.y - line ), edge = ( uFluid > 0. && uFluid < 1. ) ? exp( -abs( vUv.y - line ) * 90. ) : 0.;
        uv += under * vec2( sin( vUv.y * 34. + uTime * 3. ), cos( vUv.x * 28. + uTime * 2.4 ) ) * .0035; uv.y -= edge * .035;
        #ifdef LITE
        vec3 col = texture2D( t, uv ).rgb, bl = vec3( 0. );
        // The lamp's haze, drawn as a soft cone from the hand instead of marched through the water.
        vec2 q = ( uv - .5 ) * vec2( uAspect, 1. ) - uBeamA, ab = uBeamB - uBeamA; float s = clamp( dot( q, ab ) / dot( ab, ab ), 0., 1. ), w = length( q - ab * s ) / mix( .012, .15, s ); col += uBeamC * exp( -w * w ) * smoothstep( 0., .12, s ) * ( 1. - .55 * s );
        #else
        float ca = ( .0009 + .0045 * uStress ) * ( .3 + r2 * 3. );
        vec3 col; col.r = texture2D( t, uv + c * ca ).r; col.g = texture2D( t, uv ).g; col.b = texture2D( t, uv - c * ca ).b;
        vec3 bl = texture2D( tB, uv ).rgb; col += bl * .115;
        // Faint smears on the glass, visible only when light catches them.
        float smear = smoothstep( .45, .95, vn( a * 5. + 3. ) * .6 + vn( a * vec2( 38., 9. ) ) * .4 ) * smoothstep( .02, .5, r2 );
        col += bl * smear * .22 * uVisor;
        #endif
        // Mineral haze creeping in from the rim with each breath.
        #ifdef LITE
        float murk = .5;
        #else
        float murk = vn( a * 7. );
        #endif
        float haze = smoothstep( .28 - .05 * uBreath, .78, r2 + ( murk - .5 ) * .16 ) * ( .25 + .75 * uBreath ) * uVisor;
        col += haze * ( bl * .20 + vec3( .0011, .0016, .0019 ) );
        col = mix( col, col * vec3( .80, .96, 1.0 ) + vec3( .001, .003, .004 ), under * .8 ); col += edge * ( .02 + bl * .5 );
        col *= uExposure * uBright;
        col *= mix( 1., smoothstep( 1.05 - uStress * .28, .12, r2 ), .85 ); col *= 1. - uPulse * smoothstep( .05, .7, r2 ) * .6;
        float l = dot( col, vec3( .2126, .7152, .0722 ) ); col = mix( vec3( l ), col, uSat * ( 1. - uStress * .25 ) );
        col = aces( col );
        col = pow( col, vec3( 1. / 2.2 ) ); // display encode
        // Lift the blacks a breath toward blue so darkness has depth, then grain.
        float L = dot( col, vec3( .333 ) ); col += vec3( .000, .0035, .0085 ) * ( 1. - L );
        float g = h( gl_FragCoord.xy + fract( uTime * 7.13 ) * 311. ) + h( gl_FragCoord.yx * 1.13 + fract( uTime * 3.7 ) * 173. ) - 1.;
        col += g * uGrain * mix( .020, .034, uStress ) * ( .35 + .65 * smoothstep( 0., .3, L ) );
        col += uFlash; col *= uFade;
        if ( uTwo > 0. ) { // Two small lights and nothing else. Lamps, or eyes: the same spacing and slight tilt as both.
          vec2 p = ( vUv - .5 ) * vec2( uAspect, 1. ); float px = fwidth( p.y ), a = length( p - vec2( -.0125, .0010 ) ), b = length( p - vec2( .0125, -.0008 ) ), r = max( .0025, px * 1.1 );
          float k = 1. - smoothstep( r - px, r + px, a ) + .92 * ( 1. - smoothstep( r - px, r + px, b ) ); float halo = exp( -a * a * 26000. ) + .92 * exp( -b * b * 26000. );
          col += uTwo * ( vec3( 1., .62, .24 ) * k + vec3( .30, .13, .03 ) * halo ); }
        gl_FragColor = vec4( col, 1. );
      }`; this.finalMat = mk(finalSrc, this.fu); this.liteMat = mk(finalSrc, this.fu, { LITE: 1 });
    this.setQuality(q);
  }
  setQuality(q) {
    this.q = q; this.lite = q === 'minimum'; this.rich = q === 'ultra'; const s = this.rich ? 40 : q === 'high' ? 22 : q === 'medium' ? 14 : 8;
    if (this.volMat.defines.STEPS !== s) { this.volMat.defines.STEPS = s; this.volMat.needsUpdate = true; }
    for (const m of [this.volMat, this.addMat]) if (!!m.defines.RICH !== this.rich) { if (this.rich) m.defines.RICH = 1; else delete m.defines.RICH; m.needsUpdate = true; }
    if (this.w) this.setSize(this.w, this.h);
  }
  setSize(w, h) {
    this.w = w; this.h = h; this.dispose(); w = Math.max(16, Math.round(w * (this.scale ?? 1))); h = Math.max(16, Math.round(h * (this.scale ?? 1)));
    const opt = { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
    const dt = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    this.main = new THREE.WebGLRenderTarget(w, h, { ...opt, depthBuffer: true, depthTexture: dt, samples: this.rich || this.q === 'high' ? 4 : this.q === 'medium' ? 2 : 0 });
    const f = this.q === 'low' ? 3 : 2, vw = Math.ceil(w / f), vh = Math.ceil(h / f);
    if (!this.lite) { this.volA = new THREE.WebGLRenderTarget(vw, vh, opt); this.volB = new THREE.WebGLRenderTarget(vw, vh, opt); this.sum = new THREE.WebGLRenderTarget(w, h, opt); } else this.volA = this.volB = this.sum = null;
    this.aoA = this.rich ? new THREE.WebGLRenderTarget(vw, vh, opt) : null; this.aoB = this.rich ? new THREE.WebGLRenderTarget(vw, vh, opt) : null;
    this.mips = []; let a = w, b = h; if (!this.lite) for (let i = 0, n = this.q === 'low' ? 4 : this.rich ? 7 : 6; i < n; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); this.mips.push([new THREE.WebGLRenderTarget(a, b, opt), new THREE.WebGLRenderTarget(a, b, opt)]); }
    this.fu.uAspect.value = w / h;
  }
  dispose() { for (const t of [this.main, this.volA, this.volB, this.aoA, this.aoB, this.sum, ...(this.mips || []).flat()]) t?.dispose(); }
  pass(mat, target) { this.quad.material = mat; this.r.setRenderTarget(target); this.r.render(this.quad, this.cam); }
  render(scene, camera) {
    const r = this.r, tm = r.toneMapping, auto = r.autoClear, sh = r.shadowMap.autoUpdate; r.toneMapping = THREE.NoToneMapping; r.autoClear = true;
    r.setRenderTarget(this.main); r.render(scene, camera); r.shadowMap.autoUpdate = false;
    if (this.lite) { this.fu.t.value = this.main.texture; this.fu.tB.value = null; this.pass(this.liteMat, null); r.toneMapping = tm; r.autoClear = auto; r.shadowMap.autoUpdate = sh; return; }
    this.vu.tDepth.value = this.main.depthTexture; this.vu.uInvP.value.copy(camera.projectionMatrixInverse); this.vu.uCamW.value.copy(camera.matrixWorld);
    this.onVolume?.(camera);
    this.pass(this.volMat, this.volA); this.blurMat.uniforms.t.value = this.volA.texture; this.blurMat.uniforms.px.value.set(1 / this.volA.width, 1 / this.volA.height); this.pass(this.blurMat, this.volB);
    if (this.rich) {
      const u = this.aoMat.uniforms, e = camera.projectionMatrix.elements; u.uPx.value.set(1 / this.aoA.width, 1 / this.aoA.height); u.uProj.value.set(e[0], e[5]); this.pass(this.aoMat, this.aoA);
      this.blurMat.uniforms.t.value = this.aoA.texture; this.pass(this.blurMat, this.aoB); this.addMat.uniforms.tAO.value = this.aoB.texture;
    }
    this.addMat.uniforms.tScene.value = this.main.texture; this.addMat.uniforms.tVolume.value = this.volB.texture; this.addMat.uniforms.uLow.value.set(this.volB.width, this.volB.height); this.pass(this.addMat, this.sum);
    let src = this.sum; const D = this.downMat.uniforms, U = this.upMat.uniforms;
    this.mips.forEach((m, i) => { D.t.value = src.texture; D.px.value.set(1 / src.width, 1 / src.height); D.first.value = i === 0 ? 1 : 0; this.pass(this.downMat, m[0]); src = m[0]; });
    for (let i = this.mips.length - 2; i >= 0; i--) { U.t.value = src.texture; U.px.value.set(1 / src.width, 1 / src.height); U.tB.value = this.mips[i][0].texture; this.pass(this.upMat, this.mips[i][1]); src = this.mips[i][1]; }
    this.fu.t.value = this.sum.texture; this.fu.tB.value = src.texture; this.pass(this.finalMat, null);
    r.toneMapping = tm; r.autoClear = auto; r.shadowMap.autoUpdate = sh;
  }
}
