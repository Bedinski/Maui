import * as THREE from 'three';
import { quality } from './globals.js';
const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
export class Pass {
  constructor(frag, uniforms = {}, opt = {}) {
    this.mat = new THREE.ShaderMaterial({ uniforms, depthTest: false, depthWrite: false, ...opt, vertexShader: 'varying vec2 vUv; void main(){ vUv=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: 'varying vec2 vUv;\n' + frag });
    this.u = this.mat.uniforms; this.scene = new THREE.Scene(); const m = new THREE.Mesh(tri, this.mat); m.frustumCulled = false; this.scene.add(m);
  }
  render(r, target) { r.setRenderTarget(target); r.render(this.scene, cam); }
}
export function rt(w, h, o = {}) { const t = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, ...o }); return t; }
const PER = /* glsl */`
vec2 ph2(vec2 p){ return fract(sin(vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3))))*43758.5453); }
float pn(vec2 p,float per){ vec2 i=floor(p),f=fract(p); vec2 u=f*f*f*(f*(f*6.-15.)+10.);
 #define G(o) dot(normalize(ph2(mod(i+o,per))-.5),f-o)
 return mix(mix(G(vec2(0.)),G(vec2(1.,0.)),u.x),mix(G(vec2(0.,1.)),G(vec2(1.)),u.x),u.y)*1.42; }
float pfbm(vec2 p,float per,int o){ float s=0.,a=.5; for(int i=0;i<o;i++){ s+=a*pn(p,per); p*=2.; per*=2.; a*=.5; } return s; }
vec3 pw(vec2 p,float per){ vec2 i=floor(p),f=fract(p); float a=9.,b=9.,id=0.; for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 o=vec2(x,y); vec2 h=ph2(mod(i+o,per)); vec2 d=o+.15+.7*h-f; float l=dot(d,d); if(l<a){b=a;a=l;id=h.x;} else if(l<b)b=l; } return vec3(sqrt(a),sqrt(b),id); }
`;
// tiling helper pictures made on the graphics card at start-up
export function bakeTextures(r) {
  const mk = (size, frag) => { const t = rt(size, size, { type: THREE.UnsignedByteType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 8 }); new Pass(PER + frag).render(r, t); r.setRenderTarget(null); return t.texture; };
  const noise = mk(1024, `void main(){ vec2 p=vUv; vec2 w=vec2(pfbm(p*5.,5.,3),pfbm(p*5.+31.,5.,3));
    float a=pfbm(p*4.,4.,7)*.95+.5;
    // brush strokes: long smears that follow a slowly turning direction
    vec2 q=p+w*.05; float st=0.; for(int i=0;i<3;i++){ float f=float(i); vec2 s=vec2(q.x*(6.+f*4.)+pn(q*4.+f,4.)*.6,q.y*(34.+f*22.)+pn(q*3.+f*7.,3.)*2.); st+=pn(s,2048.)*(.6-.15*f); }
    vec2 e=smoothstep(vec2(0.),vec2(.06),p)*smoothstep(vec2(1.),vec2(.94),p); float s2=pfbm(p*vec2(9.)+w*2.2,9.,5); st=mix(s2,st*.8+s2*.35,e.x*e.y);
    vec3 c=pw(p*16.+w*.8,16.); float g=ph2(floor(p*1024.)).x*.45+pfbm(p*90.,90.,3)*.7+.28;
    gl_FragColor=vec4(sat(a),sat(st+.5),sat(c.x),sat(g)); } `.replace(/sat\(/g, 'st1(').replace('void main', 'float st1(float x){return clamp(x,0.,1.);}\nvoid main'));
  const lace = mk(1024, `void main(){ vec2 p=vUv; vec2 w=vec2(pfbm(p*6.,6.,4),pfbm(p*6.+17.,6.,4));
    vec3 a=pw(p*9.+w*1.5,9.), b=pw(p*21.+w*2.4+3.,21.), c=pw(p*47.+w*3.+9.,47.);
    float e1=1.-smoothstep(.0,.30,a.y-a.x), e2=1.-smoothstep(.0,.34,b.y-b.x), e3=1.-smoothstep(0.,.4,c.y-c.x);
    float n=pfbm(p*8.,8.,5)+.5; float l=max(e1*.95,e2*.72)*.75+e3*.28; l*=.55+.75*n;
    float bub=1.-smoothstep(.12,.34,c.x); gl_FragColor=vec4(clamp(l,0.,1.),clamp(n,0.,1.),bub*step(.5,c.z),clamp(pfbm(p*24.,24.,4)+.5,0.,1.)); }`);
  // how steeply the noise picture climbs, worked out from the formula itself. Shaders bend light with this instead of comparing neighbouring screen pixels, which left square blocks on rock and grass
  const gs = quality.lite ? 512 : 1024, grad = rt(gs, gs, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 2 });
  new Pass(PER + `vec2 F(vec2 p){ vec2 w=vec2(pfbm(p*5.,5.,3),pfbm(p*5.+31.,5.,3)); return clamp(vec2(pfbm(p*4.,4.,7)*.95+.5,pw(p*16.+w*.8,16.).x),0.,1.); }
    void main(){ const float e=1./1024.; vec2 x=F(vUv+vec2(e,0.))-F(vUv-vec2(e,0.)),y=F(vUv+vec2(0.,e))-F(vUv-vec2(0.,e)); gl_FragColor=vec4(x.x,y.x,x.y,y.y)*512.; }`).render(r, grad); r.setRenderTarget(null);
  return { noise, lace, grad: grad.texture };
}
