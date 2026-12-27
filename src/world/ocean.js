import * as THREE from 'three';
import { U, seeded, smooth, quality } from '../core/globals.js';
import { GLSL_ALL, GLSL_UNI, WAVES } from '../core/glsl.js';
import { Pass, rt } from '../core/gpu.js';
import { shoreAt, expoAt, reefAt } from './height.js';
// ---- waves the game can also compute on the CPU (swimming, floating, camera) ----
const swell = [];
{ const r = seeded(11); const base = Math.atan2(-0.92, 0.39); const L = [61, 43, 31, 21.5, 14.2, 9.1], A = [0.44, 0.30, 0.19, 0.115, 0.066, 0.038];
  for (let i = 0; i < WAVES; i++) { const a = base + (r() - 0.5) * (0.5 + i * 0.28); swell.push(new THREE.Vector4(Math.cos(a), Math.sin(a), Math.PI * 2 / L[i], A[i])); } U.uSwell.value = swell; }
const fr = x => x - Math.floor(x);
const hash12 = (x, y) => { let a = fr(x * .1031), b = fr(y * .1031), c = a; const d = a * (b + 33.33) + b * (c + 33.33) + c * (a + 33.33); a += d; b += d; c += d; return fr((a + b) * c); };
let noisePix = null, NP = 0, softPix = null; const SOFT = 32;   // copy of the noise picture so breakers match on both sides
export function readNoise(renderer, tex) { const read = (s, lod) => { const t = rt(s, s, { type: THREE.UnsignedByteType }); const p = new Pass(`uniform sampler2D t; void main(){ gl_FragColor=textureLod(t,vUv,${lod}); }`, { t: { value: tex } }); p.render(renderer, t); const px = new Uint8Array(s * s * 4); renderer.readRenderTargetPixels(t, 0, 0, s, s, px); renderer.setRenderTarget(null); t.dispose(); return px; }; NP = 256; noisePix = read(NP, '2.'); softPix = read(SOFT, '5.'); }
function noiseR(u, v, P = noisePix, N = NP) { if (!P) return 0.5; u = fr(u) * N - .5; v = fr(v) * N - .5; const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, g = (x, y) => P[(((y + N) % N) * N + ((x + N) % N)) * 4] / 255; return (g(i, j) * (1 - a) + g(i + 1, j) * a) * (1 - b) + (g(i, j + 1) * (1 - a) + g(i + 1, j + 1) * a) * b; }
function breaker(d, x, z, t, lam, spd, brk, zone, tail, amp) {
  const env = smooth(zone, zone * .35, d) * smooth(-tail, -tail * .15, d); if (env <= .001) return 0;
  const ph = (d + spd * t) / lam + (noiseR(x * .0052, z * .0052) - .5) * 1.5, id = Math.floor(ph), f = ph - id, h1 = hash12(id, 7);
  const A = amp * env * (.35 + .65 * h1) * smooth(.34, .58, noiseR(x * .0031 + id * .37, z * .0031 + h1, softPix, SOFT)); const broke = smooth(brk, brk * .25, d), q = f - .42, w = q < 0 ? .085 - .05 * broke : .17 + .07 * broke;
  return A * Math.exp(-q * q / (w * w)) * (1 - broke * .35 * smooth(0, .11, q));
}
export function waterHeight(x, z, t = U.uTime.value) {
  let qx = x, qz = z, y = 0; const g = Math.sqrt(9.81);
  for (let it = 0; it < 2; it++) { const ex = expoAt(qx, qz); let dx = 0, dz = 0; y = 0; for (let i = 0; i < WAVES; i++) { const w = swell[i], ph = (w.x * qx + w.y * qz) * w.z - g * Math.sqrt(w.z) * t + i * 1.7, A = w.w * ex, c = Math.cos(ph); dx -= w.x * A * .78 * c; dz -= w.y * A * .78 * c; y += A * Math.sin(ph); } if (it === 0) { qx = x - dx; qz = z - dz; } }
  return y + breaker(shoreAt(qx, qz), qx, qz, t, 15, 2.7, 11, 46, 5, .62) + (expoAt(qx, qz) > .02 ? breaker(reefAt(qx, qz), qx, qz, t, 44, 6.2, 13, 88, 34, 1.9) : 0);
}
// ---- small ripples: many waves summed into tiling pictures every frame, so nothing visibly repeats ----
function spectrum(n, tile, lmin, lmax, rms, seed, spread) {
  const r = seeded(seed), w = []; let e = 0;
  for (let i = 0; i < n; i++) { const f = (i + r()) / n, L = lmax * Math.pow(lmin / lmax, f); const a = -1.17 + (r() + r() + r() - 1.5) * spread; let kx = Math.round(Math.cos(a) * tile / L), ky = Math.round(Math.sin(a) * tile / L); if (!kx && !ky) kx = 1; const k = Math.hypot(kx, ky) * Math.PI * 2 / tile, A = Math.pow(k, -1.32); e += A * A * .5; w.push([kx, ky, Math.sqrt(9.81 * k + 0.00008 * k * k * k), A, r() * 6.283]); }
  const s = rms / Math.sqrt(e); return w.map(v => { v[3] *= s; return v; });
}
// how far each wave has travelled is reckoned here and wrapped to one turn: after hours of play the graphics chip would lose the small digits
const phases = w => { const a = Array.from({ length: Math.ceil(w.length / 4) }, () => new THREE.Vector4()); return { a, at: t => { for (let i = 0; i < w.length; i++) a[i >> 2].setComponent(i & 3, (w[i][4] - t * w[i][5]) % (Math.PI * 2)); } }; }, PH = i => `uP[${i >> 2}].${'xyzw'[i & 3]}`;
const ripple = (waves, tile) => { waves.forEach(w => { w[5] = w[2]; }); const P = phases(waves), pass = new Pass(`uniform vec4 uP[${P.a.length}]; void main(){ vec2 p=vUv*6.2831853; float h=0.,ex=0.; vec2 s=vec2(0.); float ph,c;
${waves.map((w, i) => `ph=dot(p,vec2(${w[0].toFixed(1)},${w[1].toFixed(1)}))+${PH(i)}; c=cos(ph); h+=${w[3].toExponential(4)}*sin(ph); s+=vec2(${(w[0] * Math.PI * 2 / tile * w[3]).toExponential(4)},${(w[1] * Math.PI * 2 / tile * w[3]).toExponential(4)})*c;`).join('\n')}
 gl_FragColor=vec4(h,s,dot(s,s)); }`, { uP: { value: P.a } }); pass.at = P.at; return pass; };
export class Ocean {
  constructor(renderer, scene) {
    this.r = renderer; const o = { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 8 };
    this.A = rt(256, 256, o); this.B = rt(256, 256, o); U.uWaveA.value = this.A.texture; U.uWaveB.value = this.B.texture;
    this.pA = ripple(spectrum(44, 43, 1.6, 15, .052, 3, 1.25), 43); this.pB = ripple(spectrum(40, 7.7, .16, 2.0, .0085, 5, 2.1), 7.7);
    this.initCaustics(o); this.initSurface(scene);
  }
  initCaustics(o) { // real light-bending: a sheet of water bends a grid of rays, bright where they bunch up
    const cs = quality.lite ? 256 : 512; this.C = rt(cs, cs, { ...o, type: THREE.HalfFloatType, format: THREE.RGBAFormat }); U.uCaustic.value = this.C.texture;
    const T = 11.3, w = spectrum(20, T, .8, 5.2, .062, 21, 3.2), n = quality.lite ? 128 : 210, g = new THREE.PlaneGeometry(1.5, 1.5, n, n); w.forEach(v => { v[5] = v[2] * .8; }); this.cP = phases(w);
    this.cMat = new THREE.ShaderMaterial({ uniforms: { uP: { value: this.cP.a } }, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, side: THREE.DoubleSide,
      vertexShader: `uniform vec4 uP[${this.cP.a.length}]; varying vec2 a,b; void main(){ vec2 u=position.xy+.5; vec2 p=u*6.2831853,s=vec2(0.); float ph;
${w.map((v, i) => `ph=dot(p,vec2(${v[0].toFixed(1)},${v[1].toFixed(1)}))+${PH(i)}; s+=vec2(${(v[0] * Math.PI * 2 / T * v[3]).toExponential(4)},${(v[1] * Math.PI * 2 / T * v[3]).toExponential(4)})*cos(ph);`).join('\n')}
 a=u; b=u-s*${(1.15 / T).toFixed(5)}; gl_Position=vec4(b*2.-1.,0.,1.); }`,
      fragmentShader: `varying vec2 a,b; void main(){ float o=length(cross(vec3(dFdx(a),0.),vec3(dFdy(a),0.))),n=length(cross(vec3(dFdx(b),0.),vec3(dFdy(b),0.))); float i=min(o/max(n,1e-9),14.); gl_FragColor=vec4(vec3(i*.62),1.); }` });
    this.cScene = new THREE.Scene(); const m = new THREE.Mesh(g, this.cMat); m.frustumCulled = false; this.cScene.add(m); this.cCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  }
  initSurface(scene) {
    const disc = (A, R) => { const pos = new Float32Array((A * R + 1) * 3), idx = []; const rad = j => { const i = j * 250 / R; return .35 * Math.pow(1.0415, i) + i * .055; };
    for (let i = 0; i < R; i++) { const rr = i > R - 3 ? 9000 : rad(i); for (let a = 0; a < A; a++) { const t = (a + (i & 1) * .5) / A * Math.PI * 2, k = (1 + i * A + a) * 3; pos[k] = Math.cos(t) * rr; pos[k + 2] = Math.sin(t) * rr; } }
    for (let a = 0; a < A; a++) idx.push(0, 1 + (a + 1) % A, 1 + a);
    for (let i = 0; i < R - 1; i++) for (let a = 0; a < A; a++) { const p = 1 + i * A + a, q = 1 + i * A + (a + 1) % A, r = p + A, s = q + A; if (i & 1) idx.push(p, q, s, p, s, r); else idx.push(p, q, r, q, s, r); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx); return g; }; this.plain = disc(220, 150); this.fine = quality.lite ? this.plain : disc(400, 250); const g = this.fine;
    this.mat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide, uniforms: { ...U, tScene: { value: null }, tDepth: { value: null }, uVP: { value: new THREE.Matrix4() }, uView: { value: new THREE.Matrix4() }, uWakeOn: { value: 0 }, uNF: { value: new THREE.Vector2(.12, 9000) }, uWake: { value: [0, 1, 2, 3, 4, 5, 6, 7].map(() => new THREE.Vector4(0, 0, -99, 0)) } },
      vertexShader: `${GLSL_UNI}
#define RINGS ${quality.lite ? '.085' : '.055'}
float hash12(vec2 p){vec3 p3=fract(vec3(p.xyx)*.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);} mat2 rot2(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);} float sat(float x){return clamp(x,0.,1.);}
${GLSL_ALL.slice(GLSL_ALL.indexOf('vec4 terr('), GLSL_ALL.indexOf('const vec3 ABS_DOWN'))}
varying vec2 vP; varying vec3 vW; varying float vThrow;
void main(){ vec2 p=position.xz+uCamPos.xz; float dist=length(position.xz); vP=p; vec4 t=terr(p); if(max(abs(p.x),abs(p.y))>505.) t=vec4(-52.,400.,1.,300.);
 vec2 sl; vec3 d=swellAt(p,t.b,sl)*smoothstep(5000.,900.,dist); vec3 s=surf(p,t,max(dist-18.,0.)*RINGS); s.y*=smoothstep(170.,60.,dist); vThrow=s.y;
 vec2 e=vec2(1.5,0.); vec2 gs=vec2(terr(p+e.xy).g-terr(p-e.xy).g,terr(p+e.yx).g-terr(p-e.yx).g), gr=vec2(terr(p+e.xy).a-terr(p-e.xy).a,terr(p+e.yx).a-terr(p-e.yx).a);
 vec2 dir=-normalize(mix(gs,gr,step(t.a,60.)*step(20.,t.g))+1e-4); float rip=mix(.45,1.,t.b);
 d.xz+=dir*s.y; d.y+=s.x; d.y+=rippleA(p).x*rip*smoothstep(90.,30.,dist)+rippleB(p).x*rip*smoothstep(16.,5.,dist);
 vec3 w=vec3(p.x,0.,p.y)+d; vW=w; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
      fragmentShader: `${GLSL_ALL}
uniform sampler2D tScene; uniform sampler2D tDepth; uniform mat4 uVP; uniform mat4 uView; uniform vec2 uNF; uniform vec4 uWake[8]; uniform float uWakeOn;
#ifdef LITE
#define SN 9
#define SK 3
#define SGROW 1.3
#define SDIV 20.
#define SFAR 220.
#define SUNDER 26.
#else
#define SN 13
#define SK 4
#define SGROW 1.13
#define SDIV 18.
#define SFAR 420.
#define SUNDER 50.
#endif
varying vec2 vP; varying vec3 vW; varying float vThrow;
float lin(float z){ return uNF.x*uNF.y/(uNF.y-z*(uNF.y-uNF.x)); }
// follow a reflected ray through the picture we already have
// (a straight line stays straight on the screen, so each step is one addition and one read)
vec4 ssr(vec3 o,vec3 d,float len){ vec4 c0=uVP*vec4(o,1.),cd=uVP*vec4(d,0.); float st=len/SDIV,t=.25+st*ign(gl_FragCoord.xy),prev=0.,end=len*1.6;
  for(int i=0;i<SN;i++){ vec4 c=c0+cd*t; if(c.w<.1||t>end) break; vec2 uv=c.xy/c.w*.5+.5; if(uv.x<0.||uv.x>1.||uv.y<0.||uv.y>1.) break;
    float z=lin(textureLod(tDepth,uv,0.).x); if(z<c.w-.05&&c.w-z<st*2.2+t*.06){ float a=prev,b=t; for(int k=0;k<SK;k++){ float m=(a+b)*.5; vec4 cc=c0+cd*m; uv=cc.xy/cc.w*.5+.5; if(lin(textureLod(tDepth,uv,0.).x)<cc.w) b=m; else a=m; } vec2 e=smoothstep(vec2(0.),vec2(.12),uv)*smoothstep(vec2(1.),vec2(.88),uv); return vec4(textureLod(tScene,uv,0.).rgb,e.x*e.y*smoothstep(1.,.55,t/end)); }
    prev=t; t+=st; st*=SGROW; } return vec4(0.); }
void main(){
  vec3 toCam=uCamPos-vW; float dist=length(toCam); vec3 V=toCam/dist; vec4 t=terr(vP); if(max(abs(vP.x),abs(vP.y))>505.) t=vec4(-52.,400.,1.,300.);
  vec2 sl; swellAt(vP,t.b,sl); float rip=mix(.45,1.,t.b);
  float gust=smoothstep(.30,.72,texture2D(uNoise,vP*.0043+uTime*.0011).r); float farK=smoothstep(30.,700.,dist);
  vec4 ra=rippleA(vP),rb=rippleB(vP); sl+=ra.yz*rip*mix(.75,1.15,gust)*mix(1.,.55,farK); sl+=(rot2(-.61)*rb.yz)*rip*mix(.35,1.15,gust)*smoothstep(160.,12.,dist);
  vec3 s0=vec3(0.); if(t.g<47.||(t.a<89.&&t.b>.02)){ s0=surf(vP,t); if(s0.x>.002){ float e=.35+dist*.003; vec4 tx=terr(vP+vec2(e,0.)),tz=terr(vP+vec2(0.,e)); vec3 sx=surf(vP+vec2(e,0.),tx),sz=surf(vP+vec2(0.,e),tz); sl+=clamp(vec2(sx.x-s0.x,sz.x-s0.x)/e,-1.6,1.6); } }
  float wk=0.; if(uWakeOn>.5) for(int i=0;i<8;i++){ vec4 w=uWake[i]; float age=uTime-w.z; if(age<0.||age>5.) continue; vec2 dv=vP-w.xy; float r=length(dv),R=age*1.5+.15; float a=w.w*exp(-age*1.1)*exp(-pow((r-R)/(.22+age*.16),2.)); sl+=dv/max(r,.01)*a*cos((r-R)*9.)*1.1; wk+=a*.5+w.w*exp(-r*r*2.2)*exp(-age*1.5)*.7; }
  if(uWx.x>.05&&dist<34.){ // rain pocks the surface
   for(int i=0;i<2;i++){ vec2 g=vP*(i==0?2.3:3.7)+float(i)*7.3; vec2 id=floor(g),f=fract(g)-.5; float h=hash12(id),t0=fract(uTime*(1.1+h*.5)+h*9.); vec2 c=f-(vec2(hash12(id+3.7),hash12(id+9.1))-.5)*.5; float r=length(c),R=t0*.42; sl+=c/max(r,.02)*cos((r-R)*46.)*exp(-pow((r-R)*17.,2.))*(1.-t0)*step(h,uWx.x)*.55*smoothstep(34.,10.,dist); } }
  vec3 N=normalize(vec3(-sl.x,1.,-sl.y)); vec2 scr=gl_FragCoord.xy/uRes; float sun=dot(uSunColor,vec3(.33));
  if(!gl_FrontFacing){ // ---- looking up at the surface from below ----
    vec3 n=-N; vec3 rd=-V; float ci=sat(dot(-rd,n)); vec3 rf=refract(rd,n,1.333); float camD=max(-uCamPos.y,0.);
    vec3 rl=reflect(rd,n); vec3 rn=normalize(vec3(rl.x,-abs(rl.y),rl.z)); vec3 mirror=underInscatter(rn,camD)*1.25; float F=1.; if(dot(rf,rf)>.01){ float c2=rf.y; float r0=(1.333*ci-c2)/(1.333*ci+c2); float r1=(ci-1.333*c2)/(ci+1.333*c2); F=sat((r0*r0+r1*r1)*.5); }
    if(F>.03){ float hb=t.r,tt=0.; vec2 q=vP; for(int k=0;k<2;k++){ tt=min((vW.y-hb)/max(-rn.y,.07),46.); q=vP+rn.xz*tt; hb=mix(hb,terr(q).r,.8); } vec4 sp=textureLod(uSplatTex,(q+512.5)/1024.,0.); float bn=textureLod(uNoise,q*.07,1.).r; vec3 bc=mix(vec3(.62,.54,.40),mix(vec3(.20,.17,.20),vec3(.42,.30,.16),bn),sp.a*.85); bc=mix(bc,vec3(.13,.26,.08),smoothstep(.55,.70,textureLod(uNoise,q*.031,1.).r)*(1.-sp.a)*.6); float bd=max(-hb,0.); bc*=exp(-ABS_DOWN*bd)*sun*(.55+causticAt(vec3(q.x,hb,q.y),0.)*1.1); mirror=mix(mirror,underFog(bc,rn,tt,camD),smoothstep(45.,24.,tt)); if(F>.10&&dist<SUNDER){ vec4 hit=ssr(vW-vec3(0.,.05,0.),rn,14.); mirror=mix(mirror,underFog(hit.rgb,rl,5.,camD),hit.a*.8*smoothstep(SUNDER,SUNDER*.6,dist)*smoothstep(.10,.25,F)); } }
    vec3 col=mirror; float ew=0.;
    if(F<1.){ vec3 sky=skyColor(normalize(rf),.55)*vec3(.82,1.02,1.04)*1.15; col=mix(sky,mirror,F); ew=(1.-F); }
    float edge=smoothstep(.0,.10,abs(ci-.66)); col+=uWaterShallow*sun*(1.-edge)*.25; col+=uSunColor*pow(sat(dot(normalize(rf+1e-4),uTrueSun)),60.)*ew*1.6;
    vec4 lu=texture2D(uLace,vP*.021+vec2(0.,uTime*.002)); float fm=smoothstep(0.,.22,s0.z)*(.18+.40*sat(s0.z)+(lu.g-.5)*.9)+wk*.7; fm=max(fm,0.); float lc=texture2D(uLace,vP*.19).r; col=mix(col,vec3(.62,.86,.90)*sun*1.1,smoothstep(1.-fm,1.25-fm*.6,lc+.15)*.75);
      if(uWx.y>.01) col+=vec3(.03,.62,1.1)*uWx.y*(wk*1.6+smoothstep(1.-fm,1.25-fm*.6,lc+.15)*.8);
    gl_FragColor=vec4(col,0.); return; } // alpha 0 // alpha 0 marks a sea pixel for the ink pass
  if(dot(N,V)<.02) N=normalize(N+V*(.04-dot(N,V)));
  float nv=sat(dot(N,V));
  // what is under the surface
  float zs=lin(gl_FragCoord.z), z0=lin(texture2D(tDepth,scr).x); float thick=max(z0-zs,0.)*dist/max(zs,.01);
  vec2 off=(uView*vec4(N.x,0.,N.z,0.)).xy*vec2(.055,.075)*sat(thick*.6)/(1.+dist*.035); vec2 ruv=clamp(scr+off,.001,.999); float z1=lin(texture2D(tDepth,ruv).x); if(z1<zs){ ruv=scr; z1=z0; }
  float path=max(z1-zs,0.)*dist/max(zs,.01); vec3 bed=texture2D(tScene,ruv).rgb; float vert=max(-t.r,0.)+vW.y; path=min(path,80.);
  vec3 T=exp(-ABS_VIEW*path*vec3(1.35,1.1,1.05));
  float streak=texture2D(uNoise,vP*vec2(.021,.06)*rot2(-.4)).g; float big=texture2D(uNoise,vP*.0061+3.).r;
  vec3 deep=uWaterDeep*mix(.75,1.35,big), shal=uWaterShallow; vec3 body=mix(shal*.92,deep,smoothstep(1.5,15.,vert+t.b*4.));
  float crest=sat((vW.y-.15)*.75); float back=pow(sat(dot(-V,uSunDir)*.5+.5),3.); body+=shal*(crest*(.42+1.35*back)+pow(1.-sat(N.y),1.)*1.5*back);       // light through the wave
  body=mix(body,vec3(.30,.27,.52)*.6,smoothstep(.52,.85,streak)*sat(length(sl)*1.7)*.30*(1.-farK)); body*=sun*.80+.02;
  vec3 refr=bed*T+body*(1.-T*vec3(.6,.9,.95));
  // what it mirrors
  float F=.02+.98*pow(1.-nv,5.); F=mix(F,F*.62+.012,sat(farK+length(sl)*.35)); vec3 R=reflect(-V,N); R.y=abs(R.y)+.012; R=normalize(R);
  vec3 refl=skyColor(R,0.); float rl=mix(18.,60.,sat(dist/60.)); float sw=smoothstep(.03,.075,F)*smoothstep(SFAR,SFAR*.7,dist); if(sw>.01){ vec4 hit=ssr(vW+N*.06,R,rl); refl=mix(refl,hit.rgb,hit.a*sw); } // only where a mirror image would show
  vec3 col=mix(refr,refl,sat(F));
  // sun glitter: crisp dabs rather than a smooth smear
  float rough=mix(.0035,.022,farK)+dot(sl,sl)*.004; vec3 Hh=normalize(V+uSunDir); float nh=sat(dot(N,Hh)); float a2=rough; float dd=nh*nh*(a2-1.)+1.; float D=a2/(3.14159*dd*dd); float sp=D*.02*sat(dot(N,uSunDir)+.2);
  sp=mix(sp,smoothstep(.25,1.6,sp)*3.2,.55); col+=uSunColor*min(sp,9.)*mix(1.,.65,uNight)*(1.-.6*F);
  // foam
  float edge=smoothstep(.55,.0,thick)*smoothstep(0.,.05,thick)*smoothstep(200.,40.,dist); float wash=smoothstep(5.,.0,t.g)*(.45+.25*sin(uTime*.62+big*14.));
  float cap=smoothstep(.66,1.15,vW.y/(.55+t.b*.7))*t.b*smoothstep(.52,.80,gust)*.55*(1.-.7*farK); 
  // a broken wave: thick and churning at its front, then torn into thinner and thinner lace as it ages
  float fresh=smoothstep(.80,1.,s0.z), seen=smoothstep(0.,.22,s0.z); float torn=texture2D(uLace,vP*.021+vec2(0.,uTime*.002)).g-.5;
  float surfF=seen*(.20+.42*sat(s0.z)+torn*1.1*(1.-.35*fresh))+fresh*.21; float foam=max(surfF,0.)+edge*.62+max(wash,0.)*.55*step(0.,vert)+cap+wk;
  vec2 fuv=vW.xz+N.xz*.6; float lc=texture2D(uLace,fuv*.115+vec2(uTime*.006,0.)).r*.62+texture2D(uLace,rot2(.7)*fuv*.31-vec2(0.,uTime*.01)).r*.5; float fs=sat(foam); float m=smoothstep(1.-fs,1.-fs*.55+.10,lc+fs*.32); float soft=smoothstep(.15,1.,fs)*mix(.35,.16,seen);
  vec2 lq=fuv*.21+vec2(uTime*.006,-uTime*.004), ld=normalize(uSunDir.xz+vec2(1e-4))*.021; vec4 l0=texture2D(uLace,lq),l1=texture2D(uLace,lq+ld); float relief=sat(.5+((l0.g-l1.g)*1.6+(l0.a-l1.a))*3.); // lumps, lit from the side of the sun
  vec3 fc=mix(uHorizon*.55+uZenith*.18,uSunColor*.72+uHorizon*.32,smoothstep(.0,.8,dot(N,uSunDir)*.8+lc*.35)); fc*=mix(mix(vec3(.60,.80,.86),vec3(.46,.72,.80),fresh),vec3(1.05),relief); fc=mix(mix(col,fc,.55),fc,smoothstep(.1,.75,m)); col=mix(col,fc,sat(m*.92+soft));
  if(uWx.y>.01){ // living light: breaking water and anything that stirs it shines blue
   float st=max(m*sat(seen*1.2+wk*1.5+edge*.5+max(wash,0.)*.35),wk*.8)+smoothstep(.62,.95,lc)*smoothstep(.55,.8,big)*.10; col+=vec3(.02,.46,1.)*uWx.y*st*1.5+vec3(.1,.75,.85)*uWx.y*st*st*1.3; }
  col=mix(col,bed,smoothstep(.09,.0,thick)*smoothstep(60.,10.,dist));
  gl_FragColor=vec4(airFog(col,vW),0.);
}` });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.layers.set(1); this.mesh.renderOrder = 1; scene.add(this.mesh); this.wi = 0;
  }
  ripple(x, z, a = 1) { const w = this.mat.uniforms.uWake.value[this.wi++ % 8]; w.set(x, z, U.uTime.value, a); }
  // ease: 0 paints every ripple picture now, 1 takes them in turns, 2 is for when no sea bed is near
  update(ease = 0) { const r = this.r, n = this.n = (this.n || 0) + 1, big = !ease || n & 1, small = !ease || !(n & 1), light = ease > 1 ? n % 8 === 0 : big, now = U.uTime.value, u = this.mat.uniforms; this.mesh.geometry = quality.level > 0 ? this.fine : this.plain; let on = 0; for (const w of u.uWake.value) if (now - w.z < 5) on = 1; u.uWakeOn.value = on; if (big) { this.pA.at(now); this.pA.render(r, this.A); } if (small) { this.pB.at(now); this.pB.render(r, this.B); } if (!light) return r.setRenderTarget(null); this.cP.at(now); const c = r.getClearColor(this.cc ||= new THREE.Color()), a = r.getClearAlpha(); r.setRenderTarget(this.C); r.setClearColor(0, 0); r.clear(); r.render(this.cScene, this.cCam); r.setRenderTarget(null); r.setClearColor(c, a); }
}
