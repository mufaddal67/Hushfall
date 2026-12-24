// Tileable surface textures, drawn once on the GPU at start-up. Each texture
// packs: RG = surface slope, B = height, A = a second mask (wear, veins, pits).
import * as THREE from 'three';

const NOISE = `
uint hsh(uvec2 v){ v = v*1664525u + 1013904223u; v.x += v.y*1664525u; v.y += v.x*1664525u; v ^= v>>16u; v.x += v.y*1664525u; v.y += v.x*1664525u; v ^= v>>16u; return v.x; }
float h1(ivec2 p){ return float(hsh(uvec2(p + 4096)))/4294967295.0; }
vec2 h2(ivec2 p){ return vec2(h1(p), h1(p + ivec2(313, 177))); }
ivec2 wr(ivec2 p, int n){ return ivec2(((p.x%n)+n)%n, ((p.y%n)+n)%n); }
float gn(vec2 p, int n, int s){ ivec2 i = ivec2(floor(p)); vec2 f = fract(p), u = f*f*f*(f*(f*6.-15.)+10.);
  #define G(o) dot(normalize(h2(wr(i+o,n)+s*37)*2.-1.+1e-4), f-vec2(o))
  return mix(mix(G(ivec2(0,0)),G(ivec2(1,0)),u.x),mix(G(ivec2(0,1)),G(ivec2(1,1)),u.x),u.y); }
float fbm(vec2 uv, int f, int o, int s){ float a=.5,r=0.; for(int k=0;k<o+FINER;k++){ r+=a*gn(uv*float(f),f,s+k); f*=2; a*=.5; } return r; }
float rdg(vec2 uv, int f, int o, int s){ float a=.5,r=0.,w=1.; for(int k=0;k<o+FINER;k++){ float n=1.-abs(gn(uv*float(f),f,s+k))*2.; n*=n; r+=a*n*w; w=clamp(n*1.4,0.,1.); f*=2; a*=.5; } return r; }
vec3 vor(vec2 uv, int n, int s){ vec2 p=uv*float(n); ivec2 i=ivec2(floor(p)); vec2 f=fract(p); float a=9.,b=9.,id=0.; for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ ivec2 o=ivec2(x,y); vec2 h=h2(wr(i+o,n)+s*91); float d=length(vec2(o)+h-f); if(d<a){b=a;a=d;id=h.x;}else if(d<b)b=d; } return vec3(a,b,id); }
`;
const DEFS = {
  // Fractured basalt.
  rock: { size: 1024, k: 5.0, src: `vec2 q=uv+.035*vec2(fbm(uv,5,3,1),fbm(uv,5,3,7)); vec3 v=vor(q,6,2), w=vor(q+.02*fbm(uv,12,3,4),17,5);
    float crack=smoothstep(.0,.07,v.y-v.x), c2=smoothstep(.0,.12,w.y-w.x);
    float h=.42+.30*rdg(uv,4,6,3)+.16*fbm(uv,9,6,9)+.12*v.z-.16*(1.-crack)-.07*(1.-c2)+.05*w.z; return vec2(h, clamp(.5+fbm(uv,3,6,21)*1.2,0.,1.)); ` },
  // Fine sediment with ripples, burrows and small mounds.
  silt: { size: 1024, k: 2.4, src: `float w=fbm(uv,3,3,2); float rip=.5+.5*sin(6.2831*(uv.y*14.+w*2.4+fbm(uv,7,3,5)*.8)); float m=smoothstep(-.1,.25,fbm(uv,2,2,8));
    vec3 v=vor(uv,13,3); float pit=v.z>.72?smoothstep(.05,.17,v.x):1.; float mound=v.z<.2?smoothstep(.34,.0,v.x):0.;
    float h=.5+.10*rip*m+.24*fbm(uv,6,7,4)+.08*fbm(uv,64,3,11)-.14*(1.-pit)+.16*mound; return vec2(h, clamp(.5+fbm(uv,4,5,31),0.,1.)); ` },
  // Painted steel: dents, scratches; mask = chipped paint.
  metal: { size: 1024, k: 1.1, src: `float d=fbm(uv,3,3,2)*.25; float s=0.; for(int i=0;i<3;i++){ float a=float(i)*1.3+.4; vec2 t=vec2(uv.x*(i==1?1.:3.)+uv.y*float(i),uv.y*(i==2?1.:2.)-uv.x*float(i)); s=max(s,smoothstep(.965,1.,1.-abs(gn(t*vec2(4.,40.),40,i+3))*1.6)*smoothstep(.1,.35,gn(uv*5.,5,i+40))); }
    float c=fbm(uv,6,7,12)+.35*fbm(uv,2,3,6); float chip=smoothstep(.27,.31,c); return vec2(.5+d-.12*s-.16*chip+.03*fbm(uv,90,2,3), max(chip,s*.6)); ` },
  // Woven pressure-suit fabric; mask = scuffing.
  weave: { size: 512, k: 2.2, src: `vec2 p=uv*48.; float a=abs(sin(3.14159*p.x)), b=abs(sin(3.14159*p.y)); bool o=mod(floor(p.x)+floor(p.y),2.)<1.; float h=o?a*(.6+.4*b):b*(.6+.4*a);
    return vec2(.25+.5*h+.2*fbm(uv,5,5,3), clamp(.5+fbm(uv,5,6,9)*1.3,0.,1.)); ` },
  // Rubber and cast parts: pebbled grain.
  rubber: { size: 512, k: 1.2, src: `vec3 v=vor(uv,42,4); return vec2(.5+.25*smoothstep(0.,.5,v.x)+.2*fbm(uv,6,5,3), clamp(.5+fbm(uv,4,6,5)*1.3,0.,1.)); ` },
  // Skin, flesh and bone: soft pores with branching veins.
  flesh: { size: 1024, k: 2.6, src: `vec2 q=uv+.06*vec2(fbm(uv,4,4,1),fbm(uv,4,4,2)); float v=pow(clamp(1.-abs(gn(q*5.,5,6))*4.5,0.,1.),4.)+.6*pow(clamp(1.-abs(gn(q*11.,11,7))*4.5,0.,1.),4.);
    vec3 p=vor(uv,60,3); return vec2(.45+.28*fbm(uv,4,6,5)+.16*v-.10*(1.-smoothstep(.0,.35,p.x)), clamp(v,0.,1.)); ` },
};

/** Draws the set into `into` (or new targets). `up` = 2 doubles the resolution and adds an octave of fine grain. */
export function makeTextures(renderer, anisotropy = 8, up = 1, into = {}) {
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const tri = new THREE.BufferGeometry();
  tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const mesh = new THREE.Mesh(tri); mesh.frustumCulled = false;
  const prev = renderer.getRenderTarget(), out = {};
  for (const [name, d] of Object.entries(DEFS)) {
    const size = d.size * up;
    // Resizing keeps the same texture object, so every material that uses it follows.
    const rt = into[name] ??= new THREE.WebGLRenderTarget(size, size, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy });
    if (rt.width !== size) { rt.texture.anisotropy = anisotropy; rt.setSize(size, size); }
    mesh.material = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false, toneMapped: false, defines: { FINER: up > 1 ? 1 : 0 },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = position.xy*.5+.5; gl_Position = vec4(position.xy,0.,1.); }',
      fragmentShader: `precision highp float; precision highp int; varying vec2 vUv; ${NOISE}
        vec2 S(vec2 uv){ uv=fract(uv); ${d.src} }
        void main(){ float e=1./${size}.; vec2 c=S(vUv); float x=S(vUv+vec2(e,0.)).x-c.x, y=S(vUv+vec2(0.,e)).x-c.x;
          vec2 g=-vec2(x,y)*${(d.k * size / 22).toFixed(2)}; g/=sqrt(1.+dot(g,g)); gl_FragColor=vec4(g*.5+.5, c); }`,
    });
    renderer.setRenderTarget(rt); renderer.render(mesh, cam); mesh.material.dispose();
    out[name] = rt.texture;
  }
  renderer.setRenderTarget(prev); tri.dispose();
  return out;
}
