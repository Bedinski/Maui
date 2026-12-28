import * as THREE from 'three';
import { U, quality } from './globals.js';
import { GLSL_ALL } from './glsl.js';
import { Pass, rt } from './gpu.js';
import { sendShared } from './shared.js';
// solid things -> water and see-through things -> light shafts -> under-water look -> bloom -> paint filter
export class Pipeline {
  constructor(renderer, scene, camera) {
    this.r = renderer; this.sea = new THREE.Scene(); this.late = new THREE.Scene(); /* water, and things drawn over it, live apart so the lit world is only walked once a frame */ const N1 = quality.lite ? 13 : 22, N2 = quality.lite ? 7 : 12; this.scene = scene; this.cam = camera; this.scale = 1; this.fx = { hurt: 0, wet: 0, focus: 0, fade: 1, breath: 0, flash: 0 };
    const cu = { uInvP: { value: new THREE.Matrix4() }, uCamW: { value: new THREE.Matrix4() }, uNF: { value: new THREE.Vector2(camera.near, camera.far) }, tDepth: { value: null } }; this.cu = cu;
    const RAY = `uniform mat4 uInvP; uniform mat4 uCamW; uniform vec2 uNF; uniform sampler2D tDepth; float lin(float z){ return uNF.x*uNF.y/(uNF.y-z*(uNF.y-uNF.x)); }
vec3 ray(vec2 uv,out float cosT){ vec4 v=uInvP*vec4(uv*2.-1.,1.,1.); vec3 d=normalize(v.xyz/v.w); cosT=-d.z; return normalize((uCamW*vec4(d,0.)).xyz); }\n`;
    this.copy = new Pass('uniform sampler2D tC; uniform sampler2D tDepth; void main(){ gl_FragColor=texture2D(tC,vUv); gl_FragDepth=texture2D(tDepth,vUv).x; }', { tC: { value: null }, tDepth: cu.tDepth }, { depthTest: true, depthWrite: true, depthFunc: THREE.AlwaysDepth });
    this.shaft = new Pass(GLSL_ALL + RAY + `precision highp sampler2DShadow; uniform sampler2DShadow tShadow; uniform mat4 uSM; uniform float uFrame; uniform float uCave;
float lit(vec3 p){ vec4 c=uSM*vec4(p,1.); c.xyz/=c.w; if(any(lessThan(c.xyz,vec3(0.)))||any(greaterThan(c.xyz,vec3(1.)))) return 1.; return texture(tShadow,vec3(c.xy,c.z-.0008)); }
void main(){ float ct; vec3 rd=ray(vUv,ct); float z=lin(texture2D(tDepth,vUv).x); float dist=z/ct; float j=fract(ign(gl_FragCoord.xy)+uFrame*.618);
 if(uUnder>.5){ float mx=min(dist,46.); float st=mx/${N1}.; float s=0.,w=1.; float t=st*j; for(int i=0;i<${N1};i++){ vec3 p=uCamPos+rd*t; if(p.y<.3){ float dep=max(-p.y,0.); float ca=causticAt(p,1.7); ca=smoothstep(.25,1.45,ca); s+=lit(p)*(ca*1.5+.10+uCave*.55)*exp(-dep*.050)*exp(-t*.046)*st; } t+=st; }
  float mu=sat(dot(rd,uSunDir)); float ph=.30+1.9*pow(mu,5.)+.5*mu; ph=mix(ph,ph*.8+7.5,uCave); gl_FragColor=vec4(s*ph*.055,0.,0.,z); }
 else { float mx=min(dist,60.); float st=mx/${N2}.; float s=0.,t=st*j; for(int i=0;i<${N2};i++){ vec3 p=uCamPos+rd*t; s+=lit(p)*st; t+=st; } float mu=sat(dot(rd,uSunDir)); gl_FragColor=vec4(s/60.*(.12+.88*pow(mu,6.)),0.,0.,z); } }`, { ...U, ...cu, tShadow: { value: null }, uSM: { value: new THREE.Matrix4() }, uFrame: { value: 0 }, uCave: { value: 0 } });
    this.blur = new Pass(`uniform sampler2D t; uniform vec2 d; void main(){ vec4 c=texture2D(t,vUv); float s=c.r,w=1.; for(int i=1;i<=4;i++){ for(int k=-1;k<=1;k+=2){ vec4 q=texture2D(t,vUv+d*float(i*k)); float g=exp(-float(i*i)*.09)*exp(-abs(q.a-c.a)/(c.a*.08+.05)); s+=q.r*g; w+=g; } } gl_FragColor=vec4(s/w,0.,0.,c.a); }`, { t: { value: null }, d: { value: new THREE.Vector2() } });
    this.comp = new Pass(GLSL_ALL + RAY + `uniform sampler2D tC; uniform sampler2D tS; uniform float uNearSurf; uniform float uBeam;
void main(){ float ct; vec3 rd=ray(vUv,ct); float zd=texture2D(tDepth,vUv).x; float dist=lin(zd)/ct; vec3 pn=uCamPos+rd*(uNF.x/ct); float un=uUnder; float edge=9.; vec2 uv=vUv;
 if(uNearSurf>.5){ float h=waterY(pn.xz); edge=pn.y-h; un=step(edge,0.); uv+=vec2(0.,.03)*exp(-abs(edge)*190.)*sign(edge); }
 vec4 pic=texture2D(tC,uv); vec3 c=pic.rgb; float sea=texture2D(tC,vUv).a<.9?-1.:1.; /* sea and leaves go without ink */ float s=texture2D(tS,vUv).r; float camD=max(-uCamPos.y,0.);
 if(un>.5){ c=underFog(c,rd,dist,camD); c+=(uWaterShallow*1.5+vec3(.10,.16,.12))*uSunColor*s; }
 else if(uUnder<.5) c+=uGlow*s*.55*(1.-uNight)*uBeam;
 if(uNearSurf>.5){ float ln=exp(-pow(edge*150.,2.)); c=mix(c,c*.35+uHorizon*.35,ln*.8); c+=vec3(.6,.8,.8)*exp(-pow((edge-.006)*260.,2.))*.35*dot(uSunColor,vec3(.33)); }
 gl_FragColor=vec4(max(c,vec3(0.)),lin(zd)*sea); }`, { ...U, ...cu, tC: { value: null }, tS: { value: null }, uNearSurf: { value: 0 }, uBeam: { value: 1 } }); this.dark = new THREE.DataTexture(new Uint8Array(4), 1, 1); this.dark.needsUpdate = true; this.calm = false; this.half = false;
    this.down = new Pass(`uniform sampler2D t; uniform vec2 px; uniform float th; void main(){ vec3 c=vec3(0.); c+=texture2D(t,vUv).rgb*.25; for(int i=0;i<4;i++){ vec2 o=vec2(i<2?-1.:1.,(i&1)==0?-1.:1.); c+=texture2D(t,vUv+o*px).rgb*.125; c+=texture2D(t,vUv+vec2(o.x*(i<2?2.:2.),o.y*0.)*px*((i&1)==0?1.:0.)).rgb*.0; c+=texture2D(t,vUv+o*px*2.).rgb*.0625; } if(th>0.){ c=min(c,vec3(12.)); float l=max(c.r,max(c.g,c.b)); c*=smoothstep(th,th+1.1,l); } gl_FragColor=vec4(c,1.); }`, { t: { value: null }, px: { value: new THREE.Vector2() }, th: { value: 0 } });
    this.up = new Pass(`uniform sampler2D t; uniform vec2 px; void main(){ vec3 c=texture2D(t,vUv).rgb*.25; for(int i=0;i<4;i++){ vec2 o=vec2(i<2?-1.:1.,(i&1)==0?-1.:1.); c+=texture2D(t,vUv+o*px).rgb*.125; } c+=(texture2D(t,vUv+vec2(px.x*1.4,0.)).rgb+texture2D(t,vUv-vec2(px.x*1.4,0.)).rgb+texture2D(t,vUv+vec2(0.,px.y*1.4)).rgb+texture2D(t,vUv-vec2(0.,px.y*1.4)).rgb)*.0625; gl_FragColor=vec4(c,1.); }`, { t: { value: null }, px: { value: new THREE.Vector2() } }, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor });
    this.tone = new Pass(GLSL_ALL + `uniform sampler2D tC; uniform sampler2D tB; uniform float uBloom; uniform vec4 uFx; uniform float uExp; uniform float uWet;
vec3 film(vec3 x){ // gentle shoulder that keeps colours clean
 x*=uExp; vec3 a=x*(x*2.51+.03)/(x*(x*2.43+.59)+.14); return clamp(a,0.,1.); }
void main(){ vec2 uv=vUv; vec2 q=uv-.5; float vg=dot(q,q);
 if(uWet>.01){ vec2 g=vUv*vec2(9.,5.); for(int i=0;i<2;i++){ vec2 id=floor(g),f=fract(g)-.5; float h=hash12(id+float(i)*17.); float life=sat(uWet*1.6-h); vec2 c=vec2(hash12(id+3.1)-.5,hash12(id+8.7)-.5-(1.-uWet)*.6)*.6; vec2 d=f-c; float r=.05+.13*h; float m=smoothstep(r,r*.55,length(d*vec2(1.,.85)))*step(.62,h)*life; uv+=d*m*-.55; g=g*1.9+5.; } }
 if(uUnder>.5) uv+=vec2(sin(uv.y*17.+uTime*1.3),cos(uv.x*15.+uTime*1.1))*.0009;
 vec4 src=texture2D(tC,uv); vec3 c=src.rgb; vec3 b=texture2D(tB,uv).rgb; c+=b*uBloom;
 c=mix(c,vec3(dot(c,vec3(.25,.6,.15)))*vec3(.9,1.,1.1),uFx.z*.55); c=film(c);
 float l=dot(c,vec3(.3,.59,.11)); c=mix(vec3(l),c,1.24); c=mix(c,c*c*(3.-2.*c),.16); c+=vec3(.012,.006,.022)*(1.-l)*(1.-uUnder);   // violet in the shade
 c*=1.-vg*mix(.42,.62,uUnder); c=mix(c,vec3(.55,.03,.02)*l,uFx.x*smoothstep(.08,.5,vg)); c*=uFx.w; c=mix(c,vec3(1.),uFx.y);
 c=pow(max(c,0.),vec3(1./2.2)); gl_FragColor=vec4(c,src.a); }`, { ...U, tC: { value: null }, tB: { value: null }, uBloom: { value: .5 }, uFx: { value: new THREE.Vector4(0, 0, 0, 1) }, uExp: { value: .66 }, uWet: { value: 0 } });
    // paint filter: smooths small noise into brush-like patches but keeps edges, then lays in soft ink where shapes meet
    this.paint = new Pass(`uniform sampler2D t; uniform vec2 px; uniform float uAmt; uniform float uInk; uniform float uTime; uniform sampler2D tD; uniform float uWide;
float h2(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
void main(){ vec4 c0=texture2D(tD,vUv); vec3 o=texture2D(t,vUv).rgb; vec3 res=o;
#ifdef PAINT
 vec3 m[4]; vec3 s[4]; for(int i=0;i<4;i++){ m[i]=vec3(0.); s[i]=vec3(0.); } float gw=0.;
 for(int y=-R;y<=R;y++) for(int x=-R;x<=R;x++){
#ifdef THIN
 if(((x+y)&1)!=0) continue; // phones: every other dot of the brush, for half the work
#endif
 float g=exp(-float(x*x+y*y)*.17*uWide*uWide); vec3 c=texture2D(t,vUv+vec2(x,y)*px*uWide).rgb; vec3 c2=c*c*g; c*=g; gw+=g*step(0.,float(x))*step(0.,float(y)); if(x<=0&&y<=0){m[0]+=c;s[0]+=c2;} if(x>=0&&y<=0){m[1]+=c;s[1]+=c2;} if(x<=0&&y>=0){m[2]+=c;s[2]+=c2;} if(x>=0&&y>=0){m[3]+=c;s[3]+=c2;} }
 float n=gw; vec3 acc=vec3(0.); float tw=0.; for(int i=0;i<4;i++){ vec3 a=m[i]/n; vec3 v=abs(s[i]/n-a*a); float w=1./(1.+pow((v.r+v.g+v.b)*420.,2.)); w+=1e-4; acc+=a*w; tw+=w; } res=mix(o,acc/tw,uAmt); 
#endif
 float z=c0.a; if(z>0.){ vec4 q=abs(vec4(texture2D(tD,vUv+vec2(px.x,0.)).a,texture2D(tD,vUv-vec2(px.x,0.)).a,texture2D(tD,vUv+vec2(0.,px.y)).a,texture2D(tD,vUv-vec2(0.,px.y)).a))/z-1.; vec2 hi=max(q.xz,q.yw),lo=min(q.xz,q.yw); vec2 e=hi*(1.-smoothstep(.02,.07,lo)); float k=smoothstep(.045,.16,max(e.x,e.y))*(1.-smoothstep(.02,.07,max(lo.x,lo.y)))*uInk*smoothstep(70.,14.,z);
 res=mix(res,res*res*vec3(.42,.40,.52),k); } res+=(h2(vUv+fract(uTime))-.5)*.012; gl_FragColor=vec4(res,1.); }`, { t: { value: null }, tD: { value: null }, px: { value: new THREE.Vector2() }, uAmt: { value: .72 }, uInk: { value: .55 }, uWide: { value: 1 }, uTime: U.uTime }, { defines: { PAINT: 1, R: 2 } });
    this.frame = 0;
  }
  resize(w, h, dpr) {
    const W = this.W = Math.max(2, Math.floor(w * dpr * this.scale)), H = this.H = Math.max(2, Math.floor(h * dpr * this.scale)); for (const k of ['a', 'b', 'c', 'l', 's0', 's1']) this[k]?.dispose(); this.m?.forEach(t => t.dispose());
    const depth = () => { const d = new THREE.DepthTexture(W, H, THREE.FloatType); d.minFilter = d.magFilter = THREE.NearestFilter; return d; };
    this.a = rt(W, H, { depthBuffer: true, samples: quality.lite ? 0 : Math.min([0, 2, 4][quality.level], W * H > 4.4e6 ? 2 : 4), depthTexture: depth() }); this.b = rt(W, H, { depthBuffer: true, depthTexture: depth() }); this.c = rt(W, H); this.l = rt(W, H, { type: THREE.UnsignedByteType });
    const hw = W >> 1, hh = H >> 1; const q = quality.lite ? 2 : 1; this.s0 = rt(W >> q, H >> q); this.s1 = rt(W >> q, H >> q); this.m = []; for (let i = 0, x = hw, y = hh; i < (quality.lite ? 4 : 6); i++, x = Math.max(x >> 1, 2), y = Math.max(y >> 1, 2)) this.m.push(rt(x, y)); U.uRes.value.set(W, H);
    if (this.pl !== quality.level) { this.pl = quality.level; this.paint.mat.defines = quality.level > 0 ? { PAINT: 1, R: 2, ...(quality.lite ? { THIN: 1 } : {}) } : {}; this.paint.mat.needsUpdate = true; }
  }
  render(ocean, sun, surfY) {
    const r = this.r, cam = this.cam, sc = this.scene; const cu = this.cu; cu.uInvP.value.copy(cam.projectionMatrixInverse); cu.uCamW.value.copy(cam.matrixWorld); this.frame++;
    const y = cam.position.y - surfY; U.uUnder.value = y < 0 ? 1 : 0;
    { const n = quality.lite ? (this.half ? 1 : 2) * (this.calm ? 3 : 1) : quality.lean ? 2 : 1; r.shadowMap.autoUpdate = this.frame % n === 0 || this.frame < 2; } /* swaying leaves need few new shadows, a running player needs many */ sendShared(r, sc, cam, sun); r.setRenderTarget(this.a); r.clear(); r.render(sc, cam);
    cu.tDepth.value = this.a.depthTexture; this.copy.u.tC.value = this.a.texture; this.copy.render(r, this.b);
    const o = ocean.mat.uniforms; o.tScene.value = this.a.texture; o.tDepth.value = this.a.depthTexture; o.uVP.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); o.uView.value.copy(cam.matrixWorldInverse); o.uNF.value.set(cam.near, cam.far);
    r.autoClear = false; r.setRenderTarget(this.b); r.render(this.sea, cam); r.autoClear = true;
    cu.tDepth.value = this.b.depthTexture;
    let beam = 1; if (quality.lite && y > .9) { const v = cam.matrixWorld.elements, d = U.uSunDir.value, k = (e, a, b) => { const t = Math.min(1, Math.max(0, (a - e) / (a - b))); return t * t * (3 - 2 * t); }; beam = k(d.y, .62, .40) * (1 - k(-(v[8] * d.x + v[9] * d.y + v[10] * d.z), .15, -.25)) * (1 - U.uNight.value); } /* phones only reckon light shafts on land when the sun is low and in front */ this.comp.u.uBeam.value = beam;
    if (sun.shadow.map && beam > .01) { this.shaft.u.tShadow.value = sun.shadow.map.depthTexture; this.shaft.u.uSM.value.copy(sun.shadow.matrix); this.shaft.u.uFrame.value = this.frame % 8; this.shaft.render(r, this.s0); this.blur.u.t.value = this.s0.texture; this.blur.u.d.value.set(1.5 / this.s0.width, 0); this.blur.render(r, this.s1); this.blur.u.t.value = this.s1.texture; this.blur.u.d.value.set(0, 1.5 / this.s0.height); this.blur.render(r, this.s0); }
    this.comp.u.tC.value = this.b.texture; this.comp.u.tS.value = sun.shadow.map && beam > .01 ? this.s0.texture : this.dark; this.comp.u.uNearSurf.value = Math.abs(y) < .9 ? 1 : 0; this.comp.render(r, this.c);
    U.uDepthTex.value = this.b.depthTexture; U.uNF2.value.set(cam.near, cam.far); r.autoClear = false; r.setRenderTarget(this.c); r.render(this.late, cam); r.autoClear = true;
    const nb = this.m.length; let src = this.c; for (let i = 0; i < nb; i++) { this.down.u.t.value = src.texture; this.down.u.px.value.set(1 / src.width, 1 / src.height); this.down.u.th.value = i ? 0 : .85; this.down.render(r, this.m[i]); src = this.m[i]; }
    r.autoClear = false; for (let i = nb - 1; i > 0; i--) { this.up.u.t.value = this.m[i].texture; this.up.u.px.value.set(1 / this.m[i].width, 1 / this.m[i].height); this.up.render(r, this.m[i - 1]); } r.autoClear = true;
    const f = this.fx, t = this.tone.u; t.tC.value = this.c.texture; t.tB.value = this.m[0].texture; t.uBloom.value = (U.uUnder.value ? .07 : .05) * (quality.lite ? 1.2 : 1); t.uFx.value.set(f.hurt, f.flash, f.breath, f.fade); t.uWet.value = f.wet; this.tone.render(r, this.l);
    const p = this.paint.u; p.t.value = this.l.texture; p.uWide.value = quality.level > 1 ? 1.4 : 1; p.tD.value = this.c.texture; { const s = Math.min(Math.max(1, this.H / 1300), 1.8); p.px.value.set(s / this.W, s / this.H); } /* brush marks and ink keep their size on a 4K screen */ this.paint.render(r, null);
  }
}
