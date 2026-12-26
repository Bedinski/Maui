import * as THREE from 'three';
import { U, seeded, smooth, clamp, damp, lerp, quality } from '../core/globals.js';
import { GLSL_UNI } from '../core/glsl.js';
import { heightAt, shoreAt, marks } from '../world/height.js';
import { waterHeight } from '../world/ocean.js';
// What each day brings. It is worked out from the day's number alone, so a saved game always gets the same sea,
// and the radio can tell the truth about tomorrow. Hours past 24 belong to the small hours of the next morning.
export function plan(day) {
  const r = seeded(day * 7919 + 13), m = (day - 1) % 3, j = (a, b) => a + r() * (b - a), L = [];
  if (m === 0) { L.push({ k: 'ball', from: j(12.6, 13.4), len: 4.5 }); L.push({ k: 'glow', from: 19.3, len: 9.4 }); }
  if (m === 1) L.push({ k: 'storm', from: j(15.2, 16.4), len: j(4.6, 5.6) });
  if (m === 2) { L.push({ k: 'whale', from: 7.5, len: 8 }); L.push({ k: 'ball', from: j(15, 15.6), len: 3 }); }
  return L;
}
export const stormy = day => day >= 1 && plan(day).some(e => e.k === 'storm');
// what is going on at this moment, and how far in
export function happening(day, hour) { const out = []; for (const e of plan(day)) if (hour >= e.from && hour < e.from + e.len) out.push({ ...e, t: hour - e.from, id: day + e.k }); if (day > 1) for (const e of plan(day - 1)) if (hour + 24 < e.from + e.len) out.push({ ...e, t: hour + 24 - e.from, id: day - 1 + e.k }); return out; }
const SAY = { storm: 'A storm is coming this afternoon. It leaves things on the beach.', ball: 'Fish are bunching up off the reef. Follow the gulls.', glow: 'The sea will shine tonight. Go for a swim after dark.', whale: 'A whale is passing outside the reef. Watch for its breath.' };
export function forecast(day, hour) { const L = plan(day).filter(e => hour < e.from + e.len).map(e => ({ when: e.k === 'glow' ? 'Tonight' : 'Today', txt: SAY[e.k], k: e.k })), n = plan(day + 1)[0]; if (n) L.push({ when: 'Tomorrow', txt: SAY[n.k].replace(' this afternoon', ' in the afternoon').replace(' tonight', ' at night'), k: n.k }); return L.slice(0, 3); }
export class Weather {
  constructor(g) { this.g = g; this.storm = 0; this.tide = 0; this.flash = 0; this.bolt = 6; this.drops = 0; this.base = U.uSwell.value.map(v => v.w); this.rain(); }
  rain() { // streaks that fill a box round the camera and wrap about as it moves
    const n = this.n = quality.lite ? 900 : 3600, q = new THREE.InstancedBufferGeometry(), s = new Float32Array(n * 4), r = seeded(41); q.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); q.setIndex([0, 1, 2, 0, 2, 3]); for (let i = 0; i < n * 4; i++) s[i] = r(); q.setAttribute('aS', new THREE.InstancedBufferAttribute(s, 4)); q.instanceCount = n;
    const m = this.mesh = new THREE.Mesh(q, new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      vertexShader: `${GLSL_UNI} attribute vec4 aS; varying float vA; varying vec2 vQ; varying vec3 vW; void main(){ vec3 R=vec3(24.,17.,24.); float sp=15.+aS.w*5.; vec3 vel=normalize(vec3(uWind.x*3.4,-sp,uWind.y*3.4)); vec3 p=vec3(aS.x*R.x,aS.y*R.y,aS.z*R.z)+vel/abs(vel.y)*uTime*sp; p=uCamPos+mod(p-uCamPos,R)-R*.5; float d=length(p-uCamPos); vec3 side=normalize(cross(vel,uCamPos-p)); vec3 w=p-vel*position.y*(.34+.3*aS.w)+side*position.x*(.0030+d*.00075); vW=w; vQ=vec2(position.x,position.y); vA=smoothstep(.7,2.2,d)*smoothstep(12.5,6.,d)*step(aS.w*.96,uWx.x)*step(0.,p.y); gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
      fragmentShader: `${GLSL_UNI} uniform sampler2D uDepthTex; uniform vec2 uNF2; float lin(float z){ return uNF2.x*uNF2.y/(uNF2.y-z*(uNF2.y-uNF2.x)); } varying float vA; varying vec2 vQ; varying vec3 vW; void main(){ if(uUnder>.5||lin(texture2D(uDepthTex,gl_FragCoord.xy/uRes).x)<lin(gl_FragCoord.z)) discard; float a=vA*(1.-abs(vQ.x))*smoothstep(0.,.25,vQ.y)*smoothstep(1.,.5,vQ.y)*.62; vec3 c=uHorizon*1.15+vec3(.07,.09,.10)+uWx.z*.6; gl_FragColor=vec4(c*a,a*.6); }` }));
    m.frustumCulled = false; m.layers.set(2); m.renderOrder = 7; m.visible = false; this.g.scene.add(m);
  }
  reset() { this.storm = this.tide = this.flash = 0; this.apply(); }
  jump() { this.want(); this.storm = this.sw; this.tide = this.tw; this.apply(); } // after sleeping or loading: no fading in
  want() { this.sw = this.tw = 0; const g = this.g; if (g.mode === 'title' || g.mode === 'intro') return; for (const e of happening(g.day, g.hour)) { const k = smooth(0, 1.1, e.t) * smooth(e.len, e.len - 1.1, e.t); if (e.k === 'storm') this.sw = k; if (e.k === 'glow') this.tw = k; } }
  apply() { const x = U.uWx.value; x.x = this.storm; x.y = this.tide * U.uNight.value; x.z = this.flash; U.uWind.value.z = 1 + this.storm * .65; this.base.forEach((a, i) => { U.uSwell.value[i].w = a * (1 + this.storm * (i < 2 ? .75 : 1.25)); }); this.mesh.visible = this.storm > .02 && U.uUnder.value < .5; }
  update(raw, dt) {
    this.want(); this.storm = damp(this.storm, this.sw, .8, raw); this.tide = damp(this.tide, this.tw, .8, raw); if (this.storm < .003) this.storm = 0; const g = this.g, s = this.storm, R = Math.random;
    this.flash = Math.max(0, this.flash - raw * 2.6); if (s > .55 && g.mode === 'play' && !g.panel && (this.bolt -= raw) < 0) { this.bolt = 9 + R() * 15; const far = R(); this.flash = lerp(.85, .35, far); g.wait(.35 + far * 2.4).then(() => g.audio.play('thunder', 1 - far * .7)); }
    if (s > .1 && U.uUnder.value < .5 && !g.panel) { this.drops += dt * s * (quality.lite ? 26 : 70); const c = g.cam.position, d = g.cam.getWorldDirection(new THREE.Vector3()); while (this.drops > 1) { this.drops--; const a = R() * 6.28, q = 1.5 + R() * 9, x = c.x + d.x * 5 + Math.cos(a) * q, z = c.z + d.z * 5 + Math.sin(a) * q, h = heightAt(x, z), y = h > .1 ? h : waterHeight(x, z); if (Math.abs(y - c.y) > 9) continue; g.fx.add(2, x, y + .03, z, (R() - .5) * .7, .7 + R() * .9, (R() - .5) * .7, .009 + R() * .009, .28, [1, 1, 1], .6, { g: 9 }); } }
    if (s > .4) for (const b of g.built) if (b.k === 'rain') b.water = Math.min(3, b.water + dt * .12);
    this.apply();
  }
}
// ---- things the sea leaves on the beach overnight ----
export function tideline(day) { // where, and what: more after a storm
  const r = seeded(day * 331 + 5), after = stormy(day - 1), n = day < 2 ? 0 : after ? 9 : 3, L = []; for (let t = 0; t < 4000 && L.length < n; t++) { const w = after ? 95 : 60, x = marks.camp.x + (r() - .5) * 2 * w, z = marks.camp.z + (r() - .3) * 60, h = heightAt(x, z); if (h < .42 || h > 1.05 || Math.abs(shoreAt(x, z)) > 25 || Math.hypot(x - marks.crash.x, z - marks.crash.z) < 11 || L.some(q => Math.hypot(q.x - x, q.z - z) < 7)) continue; L.push({ x, z, y: h, a: r() * 6.28, k: after ? ['float', 'crate', 'oyster', 'bottle', 'crate', 'float', 'oyster', 'crate', 'float'][L.length] : ['float', 'crate', 'oyster'][L.length], q: r() }); } return L;
}
