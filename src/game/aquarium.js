import * as THREE from 'three';
import { U, clamp } from '../core/globals.js';
import { makeMat } from '../core/material.js';
import { SPECIES } from '../world/fish.js';
import { TANK } from '../world/finds.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = V(), _s = V(), _z = V(), _x = V(), _y = V(), UP = V(0, 1, 0), MOST = 6;
// The aquarium: choose from the kinds you have caught, and small ones of each swim round behind the glass.
export class Aquarium {
  constructor(g) { this.g = g; this.set = []; this.box = new THREE.Group(); this.box.visible = false; g.scene.add(this.box); this.mats = {}; this.key = ''; this.t = 0; }
  get b() { return this.g.built.find(b => b.k === 'tank'); }
  kinds() { return Object.keys(this.g.log).filter(k => SPECIES[k] && this.g.life.shoals[k]); }
  get n() { return this.b?.st.f?.length || 0; }
  toggle(k) { const g = this.g, b = this.b, L = b.st.f ||= []; if (L.includes(k)) b.st.f = L.filter(q => q !== k); else if (L.length < MOST) L.push(k); else return g.audio.play('deny'); g.audio.play('splash', .15); g.save(); }
  mat(k) { return this.mats[k] ||= makeMat({ key: 'tankfish', map: this.g.life.shoals[k].mat.map, side: THREE.DoubleSide, roughness: .4, rim: .5, paint: .06, vertPars: this.g.life.swim.pars, local: this.g.life.swim.local, albedo: 'diffuseColor.rgb=min(diffuseColor.rgb*1.2,vec3(1.)); gEmit=diffuseColor.rgb*(.22+uNight*.5);' }); }
  stock(b) { // small groups: three of the little ones, one of the big ones
    for (const s of this.set) { s.m.removeFromParent(); s.m.dispose(); s.m.geometry.dispose(); } this.set = []; const L = b?.st.f || []; L.forEach((k, j) => { const src = this.g.life.shoals[k].mesh.geometry, sp = SPECIES[k], n = sp.len < .24 ? 4 : sp.len < .42 ? 3 : sp.len < .8 ? 2 : 1, geo = new THREE.BufferGeometry(); geo.setIndex(src.index); for (const a in src.attributes) if (a !== 'aS') geo.setAttribute(a, src.attributes[a]); const aS = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); geo.setAttribute('aS', aS); const m = new THREE.InstancedMesh(geo, this.mat(k), n); m.frustumCulled = false; m.receiveShadow = false; m.castShadow = false; this.box.add(m); this.set.push({ m, aS, n, j, len: clamp(sp.len * .62, .13, .40), f: Array.from({ length: n }, (_, i) => ({ a: j * 1.7 + i * .5 + j * j, o: i, ph: i * 2 + j })) }); });
  }
  update(dt) {
    const g = this.g, b = this.b; if ((this.t -= dt) < 0) { this.t = .5; if (!g.seen.kinds && this.kinds().length >= 5) g.did('kinds'); const key = b ? b.x + ',' + b.z + ',' + b.yaw + ',' + (b.st.f || []).join() : ''; if (key !== this.key) { this.key = key; this.stock(b); } const c = g.cam.position; this.box.visible = !!b && b.o.visible && this.set.length > 0 && Math.hypot(b.x - c.x, b.z - c.z) < 22 * (g.lite ? .8 : 1); } if (!this.box.visible || !b) return; this.box.visible = b.o.visible; const { w, h, d, y } = TANK, T = g.t; this.box.position.set(b.x, b.y, b.z); this.box.rotation.y = b.yaw; this.box.updateMatrixWorld(true);
    for (const s of this.set) { const S = s.aS.array, W = w - s.len * .62 - .05, D = d - s.len * .42 - .05, sp = .22 + (s.j % 3) * .05; s.f.forEach((f, i) => { const a = T * sp * (s.j % 2 ? 1 : -1) + f.a, at = (t, o) => o.set(Math.cos(t) * W * (.98 - f.o * .06), y + .20 + (h - .34) * (.12 + .76 * ((s.j * .37 + f.o * .13) % 1)) + Math.sin(t * 1.7 + f.ph) * .05, Math.sin(t) * D * (.95 - f.o * .10) + Math.sin(t * 2 + f.ph) * .04); at(a, _p); at(a + .04 * (s.j % 2 ? 1 : -1), _z).sub(_p).normalize(); _x.crossVectors(UP, _z).normalize(); _y.crossVectors(_z, _x); _m.makeBasis(_x, _y, _z); _q.setFromRotationMatrix(_m); _m.compose(_p, _q, _s.setScalar(s.len)); s.m.setMatrixAt(i, _m); f.ph += 0; S[i * 3] = T * (3.4 + s.j * .3) + f.ph; S[i * 3 + 1] = .55; S[i * 3 + 2] = Math.cos(a) * .10; }); s.m.instanceMatrix.needsUpdate = true; s.aS.needsUpdate = true; }
  }
  marks() { return []; }
  clear() { this.key = ''; this.stock(null); this.box.visible = false; }
  load() { }
}
