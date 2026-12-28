import * as THREE from 'three';
import { U, quality } from '../core/globals.js';
import { makeMat, bindDepth } from '../core/material.js';
import { heightAt } from './height.js';
import { view } from './assets.js';
// painted ground, rock and reef colours; shared by the island and the carved rocks
export const GROUND_GLSL = /* glsl */`
vec3 S(float r,float g,float b){ return pow(vec3(r,g,b),vec3(2.2)); }
uniform sampler2D uGrad;
vec3 bend(vec3 n,vec3 g){ return normalize(n-(g-n*dot(g,n))); } // tilt a normal by a slope given in metres per metre
// picture reads that may sit inside a branch: the size of the pixel on the ground is worked out once, up front
vec3 gDx,gDy; float gLod;
void footprint(){ gDx=dFdx(vWP); gDy=dFdy(vWP); float a=dot(gDx,gDx),b=dot(gDy,gDy); gLod=10.+.25*log2(max(a,1e-12)*max(b,1e-12))+.25*abs(log2(max(a,1e-12)/max(b,1e-12)))*.5; }
#ifdef LITE
#define FINE smoothstep(52.,26.,dist)
vec4 smp(sampler2D t,vec2 q,vec2 a,vec2 b,vec2 s){ return textureLod(t,q*s,gLod+log2(max(s.x,s.y))); }
#else
#define FINE smoothstep(110.,60.,dist)
vec4 smp(sampler2D t,vec2 q,vec2 a,vec2 b,vec2 s){ return textureGrad(t,q*s,a*s,b*s); }
#endif
vec3 sides(vec3 n){ vec3 w=n*n; w*=w; w/=w.x+w.y+w.z; w=max(w-.16,0.); return w/(w.x+w.y+w.z); }
vec4 tri(sampler2D t,vec3 p,vec3 w,vec3 s){ vec4 c=vec4(0.); if(w.x>0.) c+=smp(t,p.zy,gDx.zy,gDy.zy,s.zy)*w.x; if(w.y>0.) c+=smp(t,p.xz,gDx.xz,gDy.xz,s.xz)*w.y; if(w.z>0.) c+=smp(t,p.xy,gDx.xy,gDy.xy,s.xy)*w.z; return c; }
vec4 tri(sampler2D t,vec3 p,vec3 w,float s){ return tri(t,p,w,vec3(s)); }
// slope of the same picture: kr metres of its soft noise, kb metres of its cells
vec2 slope(vec4 t,float kr,float kb,vec2 s){ return (t.xy*kr+t.zw*kb)*s; }
vec3 triG(vec3 p,vec3 w,vec3 s,float kr,float kb){ vec3 g=vec3(0.); vec2 d; if(w.x>0.){ d=slope(smp(uGrad,p.zy,gDx.zy,gDy.zy,s.zy),kr,kb,s.zy); g+=vec3(0.,d.y,d.x)*w.x; } if(w.y>0.){ d=slope(smp(uGrad,p.xz,gDx.xz,gDy.xz,s.xz),kr,kb,s.xz); g+=vec3(d.x,0.,d.y)*w.y; } if(w.z>0.){ d=slope(smp(uGrad,p.xy,gDx.xy,gDy.xy,s.xy),kr,kb,s.xy); g+=vec3(d.x,d.y,0.)*w.z; } return g; }
// all return the colour, and in g which way the surface leans; the caller bends the normal once at the end
const vec3 BED=vec3(.012,.112,.012);
vec3 stone(vec3 p,vec3 n,vec3 w,float dist,vec4 a,vec4 b,out vec3 g){
  float nearK=smoothstep(70.,16.,dist),fk=FINE; vec3 q=p; q.y+=(a.r-.5)*6.5; vec4 bd=tri(uNoise,q,w,BED); float v=bd.r*.68+b.r*.32;
  vec3 col=mix(S(.27,.24,.27),S(.47,.41,.41),smoothstep(.38,.47,v)); col=mix(col,S(.69,.60,.50),smoothstep(.53,.61,v)); col=mix(col,col*vec3(1.16,.93,.78),smoothstep(.50,.70,a.g)*.8);
  float ck=tri(uLace,p,w,vec3(.036,.026,.036)).r; col*=1.-.40*smoothstep(.50,.82,ck); if(nearK>0.) col*=1.-.34*smoothstep(.45,.85,tri(uLace,p,w,.115).r)*nearK; if(fk>0.) col*=mix(1.,.82+.36*tri(uNoise,p,w,.37).g,fk);
  g=triG(q,w,BED,1.25,0.); return col; }
vec3 rockPaint(vec3 p,vec3 n,float moss,out vec3 g){
  vec3 w=sides(n); float dist=length(p-uCamPos); vec4 a=tri(uNoise,p,w,.021),b=tri(uNoise,p,w,.093); vec3 col=stone(p,n,w,dist,a,b,g); g+=triG(p,w,vec3(.093),.55,0.);
  float mv=smoothstep(.45,.80,n.y+(b.r-.5)*.7)*moss; return mix(col,mix(S(.24,.36,.13),S(.46,.56,.20),b.g),mv); }
vec3 cliffPaint(vec3 p,vec3 n,float hollow,out vec3 g){
  vec3 w=sides(n),gb; float dist=length(p-uCamPos),far=smoothstep(30.,110.,dist); vec4 a=tri(uNoise,p,w,.021),b=tri(uNoise,p,w,.093); vec3 col=stone(p,n,w,dist,a,b,gb);
  float up=mix(n.y,bend(n,gb*1.5).y,.65),gn=smoothstep(.40,.54,up+(a.r-.5)*.55+(b.r-.5)*.30+(.5-hollow)*.35);
  float crown=1.-a.b,shrub=1.-b.b; vec3 vg=mix(S(.09,.19,.08),S(.33,.47,.15),smoothstep(.30,.80,mix(b.g,mix(shrub,crown,.6),far)+(b.g-.5)*.3)); vg=mix(vg,S(.56,.62,.22),smoothstep(.72,.92,mix(shrub,crown,.6))*.6*far); vg=mix(vg,vg*vec3(.72,.95,1.05),smoothstep(.45,.65,a.g)*.6);
  col=mix(col,vg,gn); col*=.52+.96*hollow; g=gb*(1.-gn); if(gn*far>.02) g+=triG(p,w,vec3(.021),0.,-1.9*gn*far); g+=triG(p,w,vec3(.093),.55*(1.-gn)+.25*gn*(1.-far),-.30*gn*far); return col; }
vec3 reefPaint(vec3 p,vec3 n,float k,out vec3 g){
  vec3 w=sides(n); float dist=length(p-uCamPos)*2.,fk=FINE; vec4 a=tri(uNoise,p,w,.071),b=tri(uNoise,p,w,.31),c=vec4(.5); float lc=.4; if(fk>0.){ c=mix(c,tri(uNoise,p,w,1.1),fk); lc=mix(lc,tri(uLace,p,w,.23).r,fk); }
  vec3 col=mix(S(.40,.35,.36),S(.66,.58,.48),b.r); float pt=a.r+b.g*.35;
  col=mix(col,S(.74,.38,.52),smoothstep(.66,.92,pt)*.85*k); col=mix(col,S(.80,.56,.24),smoothstep(.54,.82,a.g+b.b*.18)*.65*k); col=mix(col,S(.42,.34,.66),smoothstep(.62,.50,pt)*smoothstep(.45,.62,b.g)*.7*k); col=mix(col,S(.38,.52,.30),smoothstep(.55,.9,a.b)*.5*k);
  col*=.86+.28*c.g; col*=1.-.20*smoothstep(.45,.9,lc); g=triG(p,w,vec3(.071),.22,0.)+triG(p,w,vec3(.31),.21,-.03); return col; }
`;
const chunkGeo = (seg) => { const n = seg + 3, p = [], ix = []; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const sk = i === 0 || j === 0 || i === n - 1 || j === n - 1; p.push(Math.min(Math.max(i - 1, 0), seg) / seg * 32, sk ? -1 : 0, Math.min(Math.max(j - 1, 0), seg) / seg * 32); } for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) { const a = j * n + i; if ((i + j) & 1) ix.push(a, a + n, a + 1, a + 1, a + n, a + n + 1); else ix.push(a, a + n, a + n + 1, a, a + n + 1, a + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(p.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); g.setIndex(ix); return g; };
const byD = (a, b) => a.d - b.d;
export class Ground {
  constructor(scene) {
    this.mat = makeMat({
      key: 'ground', roughness: .95, rim: .07, paint: 0,
      vert: `{ vec2 gp=wp4.xz; wp4.y=texture2D(uHeightTex,(gp+512.5)/1024.).r+(position.y<0.?-3.:0.); }`,
      fragPars: GROUND_GLSL,
      normal: `vec2 uvS=(vWP.xz+512.5)/1024.; vec4 sf=textureLod(uSurfTex,uvS,0.); vec4 sp=textureLod(uSplatTex,uvS,0.); footprint(); gN=normalize(vec3(sf.x,sqrt(max(1.-sf.x*sf.x-sf.y*sf.y,.02)),sf.y));`,
      albedo: `{
 vec2 p=vWP.xz; float dist=length(vWP-uCamPos); float nr=smoothstep(60.,8.,dist); vec4 n0=texture2D(uNoise,p*.0125),n1=texture2D(uNoise,p*.071),n2=texture2D(uNoise,p*.41); float hgt=vWP.y; vec3 bn=gN,gH=vec3(0.); vec2 dX=gDx.xz,dY=gDy.xz; vec2 G1=slope(smp(uGrad,p,dX,dY,vec2(.071)),1.,0.,vec2(.071)),G2=slope(smp(uGrad,p,dX,dY,vec2(.41)),1.,0.,vec2(.41));
 // sand
 vec3 sand=mix(S(.88,.77,.60),S(.97,.90,.76),n1.r); sand=mix(sand,S(.95,.80,.68),smoothstep(.45,.8,n0.r)*.5); sand*=.93+.14*n2.a; sand*=1.-.10*smoothstep(.55,.8,texture2D(uNoise,p*.17).b);
 float rp=0.; if(hgt<.4){ float wv=n1.r*7.+n0.r*13.; float ph=dot(p,vec2(.35,.94))*7.2+wv*2.2; float up=sin(ph)*.5+.5; rp=up*up; float rk=smoothstep(.1,-.8,hgt)*nr; vec2 dp=vec2(.35,.94)*7.2+2.2*(7.*G1+13.*slope(smp(uGrad,p,dX,dY,vec2(.0125)),1.,0.,vec2(.0125))); vec2 s2=dp*(up*cos(ph)*.055*rk)+G2*.02; gH=vec3(s2.x,0.,s2.y); sand*=mix(1.,.86+.2*rp,rk); sand=mix(sand,S(.90,.86,.74),smoothstep(0.,-3.,hgt)*.5); }
 else { vec2 s2=G1*.16+G2*.035; gH=vec3(s2.x,0.,s2.y); }
 vec3 col=sand; float gr=sp.r*(1.-sp.b);
 // grass and jungle floor
 float edge=smoothstep(.35,.62,gr+(n1.g-.5)*.55+(n2.r-.5)*.25);
 vec3 grass=mix(S(.28,.46,.17),S(.50,.67,.27),smoothstep(.25,.8,n0.r*.6+n1.g*.5)); grass=mix(grass,S(.62,.71,.33),smoothstep(.62,.85,n1.r)*.40); grass*=.80+.42*n2.g;
 vec3 floorC=mix(S(.24,.29,.15),S(.40,.38,.20),n1.r); grass=mix(grass,floorC,sf.b*.55*smoothstep(220.,60.,dist)); grass=mix(grass,S(.27,.43,.15)*(.7+.6*n1.g),smoothstep(60.,260.,dist)*.75);
 // close up: tufts in the open, fallen leaves under the trees
 float nf=smoothstep(24.,9.,dist)*step(.6,hgt); if(nf>0.&&edge>0.){ const mat2 M=mat2(.8,.6,-.6,.8); vec4 f1=smp(uNoise,M*p,M*dX,M*dY,vec2(.83)),f2=vec4(1.); if(sf.b>.35) f2=smp(uNoise,p.yx,dX.yx,dY.yx,vec2(.57)); vec4 g1=smp(uGrad,M*p,M*dX,M*dY,vec2(.83)); grass*=mix(1.,.62+.76*smoothstep(.30,.72,f1.g*.6+f1.r*.4),nf*.8); float lf=smoothstep(.21,.15,f2.b+(f1.a-.5)*.10)*smoothstep(.56,.70,n1.r*.7+f2.r*.3)*smoothstep(.35,.8,sf.b)*nf; grass=mix(grass,mix(S(.30,.23,.13),S(.47,.37,.18),f1.a),lf*.6); vec2 s3=vec2(M[0].x*g1.x+M[0].y*g1.y,M[1].x*g1.x+M[1].y*g1.y)*.83*.035*nf; gH+=vec3(s3.x,0.,s3.y)*edge; }
 // far slopes read as a roof of tree tops
 float hi=smoothstep(45.,120.,dist)*smoothstep(16.,38.,hgt); if(hi>0.){ vec4 t1=smp(uNoise,p,dX,dY,vec2(.024)); float cr=1.-t1.b; grass=mix(grass,mix(S(.11,.22,.08),S(.38,.52,.17),smoothstep(.35,.85,cr+(n1.g-.5)*.3))*(.52+.96*sf.a),hi*.9); vec2 s4=slope(smp(uGrad,p,dX,dY,vec2(.024)),0.,-1.7,vec2(.024))*hi*edge; gH+=vec3(s4.x,0.,s4.y); }
 col=mix(col,grass,edge); col=mix(col,mix(S(.62,.50,.35),S(.76,.64,.46),n1.r)*(.9+.2*n2.g),sp.b*.8*step(.3,sp.r)*(1.-step(hgt,1.3)));
 // cliffs: rock in the gullies, green on the ribs
 float rk=smoothstep(.30,.62,sp.g+(n1.r-.5)*.5); if(rk>.01&&hgt>.5){ vec3 rh; vec3 rc=cliffPaint(vWP,bn,sf.a,rh); col=mix(col,rc,rk); gH=mix(gH,rh,rk); }
 // reef
 if(hgt<.2){ float re=smoothstep(.32,.60,sp.a+(n1.g-.5)*.5); if(re>.01){ vec3 rh; vec3 rc=reefPaint(vWP,bn,1.,rh); col=mix(col,rc,re*smoothstep(.2,-.5,hgt)); gH=mix(gH,rh,re); } }
 gN=bend(bn,gH*mix(1.,.12+.88*smoothstep(.12,.62,uSunDir.y),smoothstep(-.4,.4,hgt)*(1.-rk))); // with the sun low, ripples in the sand would each throw a dark streak: ease them out
 col*=mix(1.,.55,sf.b*smoothstep(40.,120.,dist)*.6);
 // wet sand and the last lace of foam
 float sw=.16+.12*sin(uTime*.62+n0.r*14.)+n1.r*.12; float wet=smoothstep(sw+.55,sw,hgt)*step(-.6,hgt)*(1.-edge); col*=mix(1.,.62,wet); roughnessFactor=mix(roughnessFactor,.22,wet*.8); gN=normalize(mix(gN,bn,wet*.7));
 diffuseColor.rgb=col; }`,
    });
    this.levels = (quality.lite ? [[32, 62], [16, 170], [8, 1e9]] : [[32, 125, 1], [32, 270, 0], [16, 460, 0], [8, 1e9, 0]]).map(([s, d, cast = s > 8]) => { const m = new THREE.InstancedMesh(chunkGeo(s), this.mat, 1024); m.frustumCulled = false; m.castShadow = !!cast; m.receiveShadow = true; bindDepth(m); m.count = 0; m.renderOrder = 5; scene.add(m); return { m, d }; }); this.seen = -1; this.list = [];
    this.chunks = []; for (let j = 0; j < 32; j++) for (let i = 0; i < 32; i++) { const x = i * 32 - 512, z = j * 32 - 512; let a = 1e9, b = -1e9; for (let v = 0; v <= 32; v += 4) for (let u = 0; u <= 32; u += 4) { const h = heightAt(x + u, z + v); a = Math.min(a, h); b = Math.max(b, h); } this.chunks.push({ x, z, s: new THREE.Sphere(new THREE.Vector3(x + 16, (a + b) / 2, z + 16), Math.hypot(23, (b - a) / 2) + 2) }); }
    this.fr = new THREE.Frustum(); this.mx = new THREE.Matrix4();
  }
  update(cam) {
    if (this.seen === view.n) return; this.seen = view.n;
    this.fr.setFromProjectionMatrix(this.mx.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); for (const l of this.levels) l.m.count = 0; const c = cam.position;
    const L = this.list; L.length = 0; for (const k of this.chunks) { const x = k.s.center.x - c.x, z = k.s.center.z - c.z, d = k.d = Math.sqrt(x * x + z * z); if (d > 90) { const r = k.s.radius; k.s.radius += .8 + d * .08; const on = this.fr.intersectsSphere(k.s); k.s.radius = r; if (!on) continue; } L.push(k); } L.sort(byD); // nearest first, so hidden ground is skipped
    for (const k of L) { let n = 0; while (k.d >= this.levels[n].d) n++; const m = this.levels[n].m, a = m.instanceMatrix.array, o = m.count++ * 16; a.fill(0, o, o + 16); a[o] = a[o + 5] = a[o + 10] = a[o + 15] = 1; a[o + 12] = k.x; a[o + 14] = k.z; }
    for (const l of this.levels) { const a = l.m.instanceMatrix; l.m.visible = l.m.count > 0; a.clearUpdateRanges(); a.addUpdateRange(0, l.m.count * 16); a.needsUpdate = true; }
  }
}
