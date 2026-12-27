import * as THREE from 'three';
import { U, lerp, smooth, clamp, seeded, quality } from '../core/globals.js';
import { GLSL_ALL } from '../core/glsl.js';
import { Pass, rt } from '../core/gpu.js';
// colours for each sun height: zenith, horizon, glow, sun light, sky fill, ground fill, fill strength, sun strength
const K = [
  [-0.30, [.012, .030, .092], [.040, .085, .165], [.03, .05, .09], [.42, .60, 1.0], [.16, .27, .52], [.06, .09, .14], 1.35, 1.75],
  [-0.08, [.030, .070, .190], [.300, .220, .280], [.55, .22, .10], [.50, .46, .72], [.28, .33, .58], [.13, .11, .14], 1.1, .8],
  [0.03, [.070, .160, .370], [.900, .480, .270], [1.25, .52, .16], [1.0, .50, .24], [.42, .42, .62], [.24, .17, .14], 1., 1.7],
  [0.20, [.075, .235, .560], [.820, .690, .560], [.95, .60, .28], [1.0, .74, .46], [.46, .58, .82], [.30, .24, .17], 1.05, 2.7],
  [0.45, [.060, .245, .640], [.560, .760, .890], [.62, .50, .34], [1.0, .90, .72], [.50, .68, .95], [.34, .29, .20], 1.05, 3.25],
  [0.95, [.050, .235, .650], [.500, .755, .920], [.45, .42, .34], [1.0, .95, .84], [.52, .72, 1.0], [.36, .32, .23], 1.05, 3.4],
];
function noise3D() { // puffy cells for cloud edges, tiling
  const S = 48, d = new Uint8Array(S * S * S), r = seeded(77), oct = [4, 8, 16].map(c => { const a = new Float32Array(c * c * c * 3); for (let i = 0; i < a.length; i++) a[i] = r(); return [c, a]; }); let k = 0;
  for (let z = 0; z < S; z++) for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { let v = 0, w = .6; for (const [c, a] of oct) { const px = x / S * c, py = y / S * c, pz = z / S * c, ix = px | 0, iy = py | 0, iz = pz | 0; let m = 9; for (let dz = -1; dz < 2; dz++) for (let dy = -1; dy < 2; dy++) for (let dx = -1; dx < 2; dx++) { const q = (((iz + dz + c) % c) * c + ((iy + dy + c) % c)) * c + ((ix + dx + c) % c); const ex = ix + dx + a[q * 3] - px, ey = iy + dy + a[q * 3 + 1] - py, ez = iz + dz + a[q * 3 + 2] - pz, l = ex * ex + ey * ey + ez * ez; if (l < m) m = l; } v += (1 - Math.min(Math.sqrt(m), 1)) * w; w *= .5; } d[k++] = clamp(v / 1.05) * 255; }
  const t = new THREE.Data3DTexture(d, S, S, S); t.format = THREE.RedFormat; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.unpackAlignment = 1; t.needsUpdate = true; return t;
}
const NC = 30, NP = 9, _g = new THREE.Color();
export class Sky {
  constructor(renderer, scene) {
    this.r = renderer; this.scene = scene; this.hour = 9.4; this.W = quality.lite ? 1024 : 1536; this.H = quality.lite ? 448 : 640; this.drifts = quality.lite ? 3 : 7;
    const o = { wrapS: THREE.RepeatWrapping }; this.front = rt(this.W, this.H, o); this.back = rt(this.W, this.H, o); this.shown = rt(this.W, this.H, o); U.uCloudPano.value = this.shown.texture;
    this.heap(); this.cloud = new Pass(`precision highp sampler3D; uniform sampler3D tN; uniform vec3 uS; uniform vec4 uC[${NC}]; uniform sampler2D uP; uniform float uF[${NC}];
float smn(float a,float b,float k){ float h=max(k-abs(a-b),0.)/k; return min(a,b)-h*h*k*.25; }
float puff(vec3 q){ return texture(tN,q*.42).r*.62+texture(tN,q*1.15+.3).r*.27+texture(tN,q*3.1+.7).r*.11; }
float sdf(vec3 p,int c,out float w){ // a heap of round billows on a flat base, broken up by smaller ones
 float R=uC[c].w,d=1e9; for(int k=0;k<${NP};k++){ vec4 u=texelFetch(uP,ivec2(k,c),0); d=smn(d,length((p-u.xyz)*vec3(1.,1.08,1.))-u.w,R*.16); }
 w=puff((p-uC[c].xyz)/R+float(c)*.37); d-=(w-.46)*R*.52; float base=uC[c].y-p.y+(w-.5)*R*.07; return -smn(-d,-base,R*.14); }
vec3 nrm(vec3 p,int c,float e){ vec2 k=vec2(1.,-1.); float w; return normalize(k.xyy*sdf(p+k.xyy*e,c,w)+k.yyx*sdf(p+k.yyx*e,c,w)+k.yxy*sdf(p+k.yxy*e,c,w)+k.xxx*sdf(p+k.xxx*e,c,w)); }
void main(){ float a=(vUv.x-.5)*6.2831853; float sy=vUv.y*vUv.y; float ch=sqrt(max(1.-sy*sy,0.)); vec3 d=vec3(cos(a)*ch,sy,sin(a)*ch); vec4 acc=vec4(0.); float T=1.;
 for(int c=0;c<${NC};c++){ if(uF[c]<.01) continue; float R=uC[c].w; vec3 o=uC[c].xyz+vec3(0.,R*.6,0.); float br=R*2.1; float b=dot(o,d); float dd=dot(o,o)-b*b; if(b<0.||dd>br*br) continue; float h=sqrt(br*br-dd),t=max(b-h,0.),t1=b+h,mn=1e9,tm=t,w=0.,wm=0.; bool hit=false; float eps=R*.004;
  for(int i=0;i<64;i++){ float s=sdf(d*t,c,w); if(s<mn){ mn=s; tm=t; wm=w; } if(s<eps){ hit=true; break; } t+=max(s*.62,R*.008); if(t>t1) break; }
  float soft=R*.045; if(!hit&&mn>soft) continue; vec3 p=d*tm; vec3 n=nrm(p,c,R*.022),n2=nrm(p,c,R*.11); float ndv=clamp(-dot(n2,d),0.,1.);
  float sh=1.,l=R*.10; for(int k=0;k<7;k++){ float w2; float s=sdf(p+n2*R*.05+uS*l,c,w2); sh=min(sh,clamp(.5+s/(l*.42),0.,1.)); l*=1.55; if(l>R*2.2) break; }
  float nl=dot(n,uS)*.45+dot(n2,uS)*.55; float L=smoothstep(-.12,.62,nl)*mix(.18,1.,sh); float valley=smoothstep(.30,.62,wm); L*=mix(.70,1.,valley);
  float hgt=clamp((p.y-uC[c].y)/(R*1.35),0.,1.); float G=clamp((hgt*.55+(n.y*.5+.5)*.45)*mix(.72,1.08,valley),0.,1.);
  float al=hit?mix(.45,1.,smoothstep(.02,.34,ndv)):smoothstep(soft,0.,mn)*.45; al*=uF[c]*smoothstep(.004,.03,d.y); float hz=smoothstep(4500.,34000.,tm)*.62; hz=mix(hz,1.,(1.-smoothstep(.0,.35,hgt))*.22);
  acc.rgb+=T*al*vec3(L,G,hz); T*=1.-al; if(T<.02) break; }
 float al=1.-T; gl_FragColor=vec4(acc.rgb/max(al,1e-4),al); }`, { tN: { value: noise3D() }, uS: { value: new THREE.Vector3() }, uC: { value: this.C }, uP: { value: this.P }, uF: { value: this.F } });
    this.fade = new Pass('uniform sampler2D a,b; uniform float k; void main(){ gl_FragColor=mix(texture2D(a,vUv),texture2D(b,vUv),k); }', { a: { value: null }, b: { value: null }, k: { value: 0 } });
    this.row = 0; this.k = 1; this.rest = 0; this.turn = 0;
    const dome = new THREE.Mesh(new THREE.SphereGeometry(8000, 48, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: U, vertexShader: 'varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.); gl_Position=p.xyww*vec4(1.,1.,.999999,1.); }', fragmentShader: GLSL_ALL + 'varying vec3 vD; void main(){ vec3 d=normalize(vD); vec3 c=d.y>-.004?skyColor(normalize(vec3(d.x,max(d.y,0.),d.z)),1.):hazeColor(d); gl_FragColor=vec4(c,1.); }' }));
    dome.frustumCulled = false; dome.renderOrder = 9; scene.add(dome); this.dome = dome;
    this.sun = new THREE.DirectionalLight(0xffffff, 3); const s = this.sun.shadow; this.sun.castShadow = true; s.mapSize.setScalar(this.fine()); const c = s.camera; c.left = -62; c.right = 62; c.top = 62; c.bottom = -62; c.near = 1; c.far = 420; s.bias = -0.0006; s.normalBias = 0.05; s.radius = 1.6; scene.add(this.sun, this.sun.target);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 1); scene.add(this.hemi); this.setTime(this.hour);
  }
  heap() { // where the clouds stand: towers far out, middling heaps, a few small ones overhead
    const r = seeded(4211), L = this.list = []; const add = (a, d, R, y) => { const el = r() * 3.14, st = 1.1 + r() * .7, ps = []; for (let k = 0; k < NP; k++) { const q = k < 2 ? r() * .25 : .25 + r() * .75, b = r() * 6.28, lx = Math.cos(b) * q * st, lz = Math.sin(b) * q * .8, rr = (.60 - q * .30) * (.75 + r() * .5); ps.push([lx * Math.cos(el) - lz * Math.sin(el), rr * .35 + (1 - q) * r() * .85 * (k % 2 ? 1 : .55), lx * Math.sin(el) + lz * Math.cos(el), rr]); } L.push({ x: Math.cos(a) * d, z: Math.sin(a) * d, y, R, ps }); };
    for (let i = 0; i < 11; i++) add((i + r() * .7) / 11 * 6.283, 11500 + r() * 6500, 1500 + r() * r() * 1700, 760 + r() * 250); for (let i = 0; i < 8; i++) add((i + r()) / 8 * 6.283, 21000 + r() * 5000, 1300 + r() * 1100, 760); for (let i = 0; i < 7; i++) add((i + r()) / 7 * 6.283, 5200 + r() * 2800, 420 + r() * 480, 900 + r() * 350); for (let i = 0; i < 4; i++) add((i + r()) / 4 * 6.283, 2300 + r() * 1200, 170 + r() * 160, 950 + r() * 300);
    this.C = L.map(() => new THREE.Vector4()); this.P = new THREE.DataTexture(new Float32Array(NC * NP * 4), NP, NC, THREE.RGBAFormat, THREE.FloatType); /* a small picture, because phones allow few constants */ this.F = new Array(NC).fill(1); this.drift(0);
  }
  drift(t) { const W = 27000, a = this.list.map(c => { const x = ((c.x + t * this.drifts + W) % (2 * W) + 2 * W) % (2 * W) - W; return { c, x, d: Math.hypot(x, c.z) }; }).sort((p, q) => p.d - q.d); a.forEach(({ c, x }, i) => { this.C[i].set(x, c.y, c.z, c.R); this.F[i] = clamp((W - Math.abs(x)) / 2500); c.ps.forEach((p, k) => this.P.image.data.set([x + p[0] * c.R, c.y + p[1] * c.R, c.z + p[2] * c.R, p[3] * c.R], (i * NP + k) * 4)); }); this.P.needsUpdate = true; }
  setTime(h) {
    this.hour = (h + 24) % 24; const a = (this.hour - 6) / 12 * Math.PI, el = Math.sin(a) * 0.96, az = Math.cos(a);
    const T = U.uTrueSun.value.set(az * 0.82, el, 0.52 * Math.abs(Math.sin(a)) + 0.26).normalize(); const y = T.y;
    let i = 0; while (i < K.length - 2 && y > K[i + 1][0]) i++; const A = K[i], B = K[i + 1], t = clamp((y - A[0]) / (B[0] - A[0])); const c = (u, n) => u.value.setRGB(lerp(A[n][0], B[n][0], t), lerp(A[n][1], B[n][1], t), lerp(A[n][2], B[n][2], t));
    c(U.uZenith, 1); c(U.uHorizon, 2); c(U.uGlow, 3); const sc = [0, 1, 2].map(k => lerp(A[4][k], B[4][k], t)), si = lerp(A[8], B[8], t);
    U.uNight.value = smooth(0.02, -0.16, y); const n = U.uNight.value; const dir = U.uSunDir.value; if (y > -0.06) dir.copy(T).setY(Math.max(T.y, 0.09)).normalize(); else dir.set(-T.x * 0.8, Math.max(-T.y, 0.35), 0.55).normalize();
    const dim = y > -0.06 ? smooth(-0.06, 0.03, y) : smooth(-0.06, -0.14, y) * 0.55; this.sun.color.setRGB(...sc); this.sun.intensity = si * dim; U.uSunColor.value.setRGB(sc[0] * si * dim * .42, sc[1] * si * dim * .42, sc[2] * si * dim * .42);
    this.hemi.color.setRGB(lerp(A[5][0], B[5][0], t), lerp(A[5][1], B[5][1], t), lerp(A[5][2], B[5][2], t)); this.hemi.groundColor.setRGB(lerp(A[6][0], B[6][0], t), lerp(A[6][1], B[6][1], t), lerp(A[6][2], B[6][2], t)); this.hemi.intensity = lerp(A[7], B[7], t) * 1.25;
    U.uCloudLit.value.setRGB(sc[0], sc[1], sc[2]).multiplyScalar(lerp(1.0, .10, n) * clamp(si / 3.2, .2, 1) * 1.12); U.uCloudShade.value.copy(U.uZenith.value).multiplyScalar(.55).add(new THREE.Color(U.uHorizon.value.r * .42, U.uHorizon.value.g * .40, U.uHorizon.value.b * .42)); this.day = 1 - n;
    const w = U.uWx.value.x, fl = U.uWx.value.z; if (w > 0) { // a storm drains the colour and hides the sun
      const g = (u, a, b, d) => { const v = u.value, l = (v.r * .3 + v.g * .5 + v.b * .2) * d; v.setRGB(lerp(v.r, l * a, w), lerp(v.g, l * b, w), lerp(v.b, l * 1.16, w)); }; g(U.uHorizon, .80, .96, .62); g(U.uZenith, .82, .96, .80); U.uGlow.value.multiplyScalar(1 - w * .92); this.sun.intensity *= 1 - w * .94; U.uSunColor.value.multiplyScalar(1 - w * .66); U.uCloudLit.value.multiplyScalar(1 - w * .7); this.hemi.color.lerp(_g.setRGB(.60, .70, .80), w * .6 * (1 - n)); this.hemi.intensity *= 1 + w * .12 * (1 - n); if (fl > 0) { this.hemi.intensity += fl * 1.6; } }
    U.uFogAmt.value = 1 + w * 2.6;
  }
  fine() { return quality.lite ? 1024 : quality.level > 1 ? 3072 : 2048; }
  bakeAll() { this.cloud.u.uS.value.copy(U.uSunDir.value); this.drift(U.uTime.value); this.cloud.render(this.r, this.front); this.fade.u.a.value = this.fade.u.b.value = this.front.texture; this.fade.render(this.r, this.shown); this.r.setRenderTarget(null); this.k = 1; this.row = 0; this.rest = 5; }
  update(dt, focus, ahead) { // repaint the clouds a strip at a time, dissolve to the new picture, then leave them be for a while: they are the dearest thing to paint
    const r = this.r, lt = quality.lite, rows = lt ? clamp(Math.round(dt * 70), 1, 4) : clamp(Math.round(dt * 300), 1, 5); if (this.rest > 0) this.rest -= dt; else if (lt && U.uUnder.value > .5); /* nobody looks at them from down there */ else if (this.k >= 1) { if (this.row === 0) { this.cloud.u.uS.value.copy(U.uSunDir.value); this.drift(U.uTime.value); }
      this.back.scissorTest = true; this.back.scissor.set(0, this.row, this.W, rows); this.cloud.render(r, this.back); this.row += rows; if (this.row >= this.H) { this.row = 0; this.k = 0; this.back.scissorTest = false; } }
    else { this.k = Math.min(1, this.k + dt * .5); if (!lt || this.k >= 1 || this.turn++ % 3 === 0) { this.fade.u.a.value = this.front.texture; this.fade.u.b.value = this.back.texture; this.fade.u.k.value = this.k; this.fade.render(r, this.shown); } if (this.k >= 1) { [this.front, this.back] = [this.back, this.front]; this.rest = lt ? 24 : 5; } }
    r.setRenderTarget(null);
    const s = this.sun, d = U.uSunDir.value, n = this.fine(), tx = 124 / n; if (s.shadow.mapSize.x !== n) { s.shadow.mapSize.setScalar(n); s.shadow.map?.dispose(); s.shadow.map = null; }
    // the lit square moves in whole shadow dots, measured across the light from where it last stood, so edges don't crawl
    const o = s.target.position, X = this.sx ||= new THREE.Vector3(), Y = this.sy ||= new THREE.Vector3(), D = this.sd ||= new THREE.Vector3(); X.set(0, 1, 0).cross(d).normalize(); Y.crossVectors(d, X); D.copy(focus).sub(o); if (ahead) { const l = Math.hypot(ahead.x, ahead.z) || 1; D.x += ahead.x / l * 26; D.z += ahead.z / l * 26; }
    const a = Math.round(D.dot(X) / tx) * tx, b = Math.round(D.dot(Y) / tx) * tx, c = D.dot(d); o.addScaledVector(X, a).addScaledVector(Y, b).addScaledVector(d, c); s.position.copy(s.target.position).addScaledVector(d, 200); s.target.updateMatrixWorld(); s.updateMatrixWorld();
  }
}
