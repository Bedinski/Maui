import * as THREE from 'three';
import { U } from '../core/globals.js';
import { makeMat, bindDepth } from '../core/material.js';
import { heightAt } from './height.js';
// painted ground, rock and reef colours; shared by the island and the carved rocks
export const GROUND_GLSL = /* glsl */`
vec3 S(float r,float g,float b){ return pow(vec3(r,g,b),vec3(2.2)); }
vec3 bump(vec3 n,float h,float k){ vec3 dx=dFdx(vWP),dy=dFdy(vWP); vec3 r1=cross(dy,n),r2=cross(n,dx); float det=dot(dx,r1); vec3 g=sign(det)*(dFdx(h)*r1+dFdy(h)*r2); return normalize(abs(det)*n-k*g+n*1e-6); }
vec4 tri(sampler2D t,vec3 p,vec3 w,float s){ return texture2D(t,p.zy*s)*w.x+texture2D(t,p.xz*s)*w.y+texture2D(t,p.xy*s)*w.z; }
vec3 rockPaint(vec3 p,inout vec3 n,float moss){
  vec3 w=pow(abs(n),vec3(4.)); w/=w.x+w.y+w.z; float dist=length(p-uCamPos); float nearK=smoothstep(90.,18.,dist);
  vec4 a=tri(uNoise,p,w,.021),b=tri(uNoise,p,w,.093),c=tri(uNoise,p,w,.37); float cr=tri(uLace,p,w,.105).r;
  float strat=sin(p.y*1.15+a.r*11.+b.r*2.)*.5+.5; float v=b.r*.55+a.g*.30+strat*.22;
  vec3 col=mix(S(.30,.27,.31),S(.60,.53,.47),smoothstep(.30,.80,v)); col=mix(col,S(.42,.34,.42),smoothstep(.55,.8,a.r)*.5); col*=1.-.42*smoothstep(.45,.85,cr)*nearK; col*=.86+.3*c.g;
  float h=b.r*.55+c.r*.10*nearK-cr*.12*nearK+strat*.08; n=bump(n,h,.95);
  float mv=smoothstep(.45,.80,n.y+(b.r-.5)*.7)*moss; col=mix(col,mix(S(.24,.36,.13),S(.46,.56,.20),c.g),mv);
  return col; }
vec3 reefPaint(vec3 p,inout vec3 n,float k){
  vec3 w=pow(abs(n),vec3(4.)); w/=w.x+w.y+w.z; vec4 a=tri(uNoise,p,w,.071),b=tri(uNoise,p,w,.31),c=tri(uNoise,p,w,1.1); float lc=tri(uLace,p,w,.23).r;
  vec3 col=mix(S(.40,.35,.36),S(.66,.58,.48),b.r); float pt=a.r+b.g*.35;
  col=mix(col,S(.74,.38,.52),smoothstep(.66,.92,pt)*.85*k); col=mix(col,S(.80,.56,.24),smoothstep(.54,.82,a.g+b.b*.18)*.65*k); col=mix(col,S(.42,.34,.66),smoothstep(.62,.50,pt)*smoothstep(.45,.62,b.g)*.7*k); col=mix(col,S(.38,.52,.30),smoothstep(.55,.9,a.b)*.5*k);
  col*=.86+.28*c.g; col*=1.-.20*smoothstep(.45,.9,lc); float h=a.r*.35+b.r*.34+c.r*.03-lc*.03; n=bump(n,h,.62); return col; }
`;
const chunkGeo = (seg) => { const n = seg + 3, p = [], ix = []; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const sk = i === 0 || j === 0 || i === n - 1 || j === n - 1; p.push(Math.min(Math.max(i - 1, 0), seg) / seg * 32, sk ? -1 : 0, Math.min(Math.max(j - 1, 0), seg) / seg * 32); } for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) { const a = j * n + i; if ((i + j) & 1) ix.push(a, a + n, a + 1, a + 1, a + n, a + n + 1); else ix.push(a, a + n, a + n + 1, a, a + n + 1, a + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(p.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); g.setIndex(ix); return g; };
export class Ground {
  constructor(scene) {
    this.mat = makeMat({
      key: 'ground', roughness: .95, rim: .07, paint: .10,
      vert: `{ vec2 gp=wp4.xz; wp4.y=texture2D(uHeightTex,(gp+512.5)/1024.).r+(position.y<0.?-3.:0.); }`,
      fragPars: GROUND_GLSL,
      normal: `vec2 uvS=(vWP.xz+512.5)/1024.; vec4 sf=texture2D(uSurfTex,uvS); vec4 sp=texture2D(uSplatTex,uvS); gN=normalize(vec3(sf.x,sqrt(max(1.-sf.x*sf.x-sf.y*sf.y,.02)),sf.y));`,
      albedo: `{
 vec2 p=vWP.xz; float dist=length(vWP-uCamPos); float nr=smoothstep(60.,8.,dist); vec4 n0=texture2D(uNoise,p*.0125),n1=texture2D(uNoise,p*.071),n2=texture2D(uNoise,p*.41); float hgt=vWP.y; vec3 bn=gN;
 // sand
 vec3 sand=mix(S(.88,.77,.60),S(.97,.90,.76),n1.r); sand=mix(sand,S(.95,.80,.68),smoothstep(.45,.8,n0.r)*.5); sand*=.93+.14*n2.a; sand*=1.-.10*smoothstep(.55,.8,texture2D(uNoise,p*.17).b);
 float rp=0.; if(hgt<.4){ float wv=n1.r*7.+n0.r*13.; float a=dot(p,vec2(.35,.94)); rp=sin(a*7.2+wv*2.2); rp=rp*.5+.5; rp*=rp; float rk=smoothstep(.1,-.8,hgt)*nr; gN=bump(gN,rp*.055*rk+n2.r*.02,1.); sand*=mix(1.,.86+.2*rp,rk); sand=mix(sand,S(.90,.86,.74),smoothstep(0.,-3.,hgt)*.5); }
 else gN=bump(gN,(n1.r*.16+n2.r*.035)*nr,1.);
 vec3 col=sand; float gr=sp.r*(1.-sp.b);
 // grass and jungle floor
 float edge=smoothstep(.35,.62,gr+(n1.g-.5)*.55+(n2.r-.5)*.25);
 vec3 grass=mix(S(.30,.44,.14),S(.60,.68,.25),smoothstep(.25,.8,n0.r*.6+n1.g*.5)); grass=mix(grass,S(.72,.68,.32),smoothstep(.62,.85,n1.r)*.45); grass*=.80+.42*n2.g;
 vec3 floorC=mix(S(.24,.24,.12),S(.40,.34,.18),n1.r); grass=mix(grass,floorC,sf.b*.55*smoothstep(220.,60.,dist)); grass=mix(grass,S(.27,.43,.15)*(.7+.6*n1.g),smoothstep(60.,260.,dist)*.75);
 col=mix(col,grass,edge); col=mix(col,mix(S(.62,.50,.35),S(.76,.64,.46),n1.r)*(.9+.2*n2.g),sp.b*.8*step(.3,sp.r)*(1.-step(hgt,1.3)));
 // cliffs: rock in the gullies, green on the ribs
 float rk=smoothstep(.30,.62,sp.g+(n1.r-.5)*.5); if(rk>.01&&hgt>.5){ vec3 rn=bn; vec3 rc=rockPaint(vWP,rn,1.); float gn=smoothstep(.34,.62,bn.y+(n1.g-.5)*.45+(n0.r-.5)*.35); vec3 vg=mix(S(.17,.29,.10),S(.44,.56,.19),n1.g*.7+n2.g*.35); rc=mix(rc,vg,gn*.92); col=mix(col,rc,rk); gN=normalize(mix(gN,rn,rk)); }
 // reef
 if(hgt<.2){ float re=smoothstep(.32,.60,sp.a+(n1.g-.5)*.5); if(re>.01){ vec3 rn=bn; vec3 rc=reefPaint(vWP,rn,1.); col=mix(col,rc,re*smoothstep(.2,-.5,hgt)); gN=normalize(mix(gN,rn,re)); } }
 col*=mix(1.,.55,sf.b*smoothstep(40.,120.,dist)*.6);
 // wet sand and the last lace of foam
 float sw=.16+.12*sin(uTime*.62+n0.r*14.)+n1.r*.12; float wet=smoothstep(sw+.55,sw,hgt)*step(-.6,hgt)*(1.-edge); col*=mix(1.,.62,wet); roughnessFactor=mix(roughnessFactor,.22,wet*.8); gN=normalize(mix(gN,bn,wet*.7));
 diffuseColor.rgb=col; }`,
    });
    this.levels = [[32, 118], [16, 260], [8, 1e9]].map(([s, d]) => { const m = new THREE.InstancedMesh(chunkGeo(s), this.mat, 1024); m.frustumCulled = false; m.castShadow = s > 8; m.receiveShadow = true; bindDepth(m); m.count = 0; scene.add(m); return { m, d }; });
    this.chunks = []; for (let j = 0; j < 32; j++) for (let i = 0; i < 32; i++) { const x = i * 32 - 512, z = j * 32 - 512; let a = 1e9, b = -1e9; for (let v = 0; v <= 32; v += 4) for (let u = 0; u <= 32; u += 4) { const h = heightAt(x + u, z + v); a = Math.min(a, h); b = Math.max(b, h); } this.chunks.push({ x, z, s: new THREE.Sphere(new THREE.Vector3(x + 16, (a + b) / 2, z + 16), Math.hypot(23, (b - a) / 2) + 2) }); }
    this.fr = new THREE.Frustum(); this.mx = new THREE.Matrix4();
  }
  update(cam) {
    this.fr.setFromProjectionMatrix(this.mx.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); for (const l of this.levels) l.m.count = 0; const c = cam.position;
    for (const k of this.chunks) { const d = Math.hypot(k.s.center.x - c.x, k.s.center.z - c.z); if (d > 90 && !this.fr.intersectsSphere(k.s)) continue; const l = this.levels.find(l => d < l.d); const m = l.m, a = m.instanceMatrix.array, o = m.count++ * 16; a.fill(0, o, o + 16); a[o] = a[o + 5] = a[o + 10] = a[o + 15] = 1; a[o + 12] = k.x; a[o + 14] = k.z; }
    for (const l of this.levels) l.m.instanceMatrix.needsUpdate = true;
  }
}
