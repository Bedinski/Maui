import * as THREE from 'three';
import { clamp, lerp, smooth } from '../core/globals.js';
import { heightAt } from '../world/height.js';
import { Kit } from '../world/parts.js';
import { netGeo, sheetGeo, things } from '../world/finds.js';
import { PATCHES } from './sites.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), GROW = 1.5, HERD = { tang: 6, butterfly: 5, sergeant: 8, angel: 4, parrot: 2, anthias: 16 };
// Five hurt gardens on the reef. Clear away what drifted onto them, plant the living pieces you save, and give them two days.
// g.heal[k] = { c: [cleared], p: { spot: day planted }, done }
export class Healing {
  constructor(g) {
    this.g = g; this.L = []; this.t = 0; this.lift = []; const T = things(), mk = geo => { const m = T.bind(new THREE.Mesh(geo, T.mat)); m.castShadow = m.receiveShadow = true; return m; }, geo = [netGeo(1), sheetGeo(2), netGeo(3)], bleach = this.white = new THREE.Color(1.05, 1.08, 1.02);
    for (const p of PATCHES) {
      const q = g.reef.patches[p.k], o = new THREE.Group(), kit = new Kit(), s = { ...q, p, o, k: p.k, w: [], bits: [] }; for (const b of q.beds) { kit.add(new THREE.CylinderGeometry(.42, .56, .22, 11, 1), '#a99f8c', { p: [b.x - q.x, b.y - q.y + .05, b.z - q.z], jitter: .16 }); for (let i = 0; i < 7; i++) { const a = i * .9 + b.x; kit.add(new THREE.IcosahedronGeometry(.12, 1), i % 2 ? '#8f8a80' : '#bdb4a2', { p: [b.x - q.x + Math.sin(a) * .5, b.y - q.y + .06, b.z - q.z + Math.cos(a) * .5], s: [1.2, .7, 1], r: [a, a, 0], jitter: .15 }); } } o.add(mk(kit.geo())); o.position.set(q.x, q.y, q.z); o.visible = false; g.scene.add(o);
      q.wreck.forEach((w, i) => {
        const m = mk(geo[i]); m.position.set(w.x - q.x, w.y - q.y + .05, w.z - q.z); m.rotation.y = w.a; o.add(m); s.w.push(m); const metal = i === 1;
        g.things.push({ p: V(w.x, w.y + .5, w.z), r: 2.7, glow: 1, heal: p.k, label: metal ? 'Haul the metal away' : 'Cut the net loose', hold: 2, sfx: metal ? 'clink' : 'cut', ok: () => o.visible && !this.st(p.k).c.includes(i), act: () => this.clearBit(s, i) });
      });
      q.beds.forEach((b, i) => g.things.push({ p: V(b.x, b.y + .4, b.z), r: 2.4, glow: 1, label: 'Plant the coral', hold: 1.4, sfx: 'plant', ok: () => o.visible && this.st(p.k).c.length === 3 && this.st(p.k).p[i] === undefined && g.inv.coral > 0, act: () => this.plant(s, i) }));
      for (const k of p.fish) for (let i = 0; i < HERD[k]; i++) { const a = i * 2.4, R = 1 + (i % 5) * .8, x = q.x + Math.sin(a) * R, z = q.z + Math.cos(a) * R, f = g.life.add(k, V(x, Math.min(heightAt(x, z) + .7 + (i % 4) * .35, -.8), z), { range: k === 'parrot' ? 6 : 3.4, cruise: .55, shy: .6 }); f.patch = p.k; f.when = () => this.health(p.k) > (k === 'anthias' || k === 'sergeant' ? .45 : .75); f.state = 'gone'; f.t = 1e9; }
      this.L.push(s);
    }
    this.paint();
  }
  st(k) { return this.g.heal[k] ||= { c: [], p: {} }; }
  now() { return this.g.day + this.g.hour / 24; }
  grown(k, i) { const t = this.g.heal[k]?.p[i]; return t === undefined ? 0 : this.g.heal[k].done ? 1 : clamp((this.now() - t) / GROW); }
  health(k) { const s = this.g.heal[k]; if (!s) return 0; if (s.done) return 1; return s.c.length / 3 * .22 + (this.grown(k, 0) + this.grown(k, 1) + this.grown(k, 2)) / 3 * .78; }
  get done() { return PATCHES.filter(p => this.g.heal[p.k]?.done).length; }
  get begun() { return PATCHES.some(p => this.g.heal[p.k]?.c.length); }
  clearBit(s, i) {
    const g = this.g, st = this.st(s.k), metal = i === 1, m = s.w[i]; st.c.push(i); g.give('coral', 1); if (metal) g.give('scrap', 3); else { g.give('fiber', 2); g.give(i ? 'float' : 'rubber', 1); } g.audio.play(metal ? 'clink' : 'pick'); g.audio.play('bubbles', 9); g.fx.bubbles(V(s.wreck[i].x, s.wreck[i].y + .4, s.wreck[i].z), 26, 1.1); this.lift.push({ m, t: 0, y: m.position.y }); if (!g.seen.coral) g.did('coral');
    if (st.c.length === 3) g.wait(1.2).then(() => { if (!st.done) g.ui.toast('Clear. Now plant the living pieces on the bare stones'); }); this.paint(); g.save();
  }
  plant(s, i) { const g = this.g, st = this.st(s.k), b = s.beds[i]; g.inv.coral--; st.p[i] = this.now(); g.audio.play('plant'); g.audio.play('pick'); for (let n = 0; n < 16; n++) g.spark(V(b.x, b.y + .5, b.z), 1); g.fx.bubbles(V(b.x, b.y + .3, b.z), 12, .6); this.paint(); if (Object.keys(st.p).length === 3) g.wait(1).then(() => { g.ui.card(s.p.n, 'Planted. Give it two days', 'The reef'); g.audio.play('goal'); }); g.save(); }
  // how every coral in the gardens looks right now: bleached or bright, small or grown
  paint() {
    const g = this.g; for (const s of this.L) { const h = this.health(s.k), k = smooth(.05, .95, h); if (s.last !== undefined && Math.abs(s.last - h) < .004 && s.n === (g.heal[s.k]?.c.length || 0) * 4 + Object.keys(g.heal[s.k]?.p || {}).length) continue; s.last = h; s.n = (g.heal[s.k]?.c.length || 0) * 4 + Object.keys(g.heal[s.k]?.p || {}).length; for (const it of s.old) it.c.copy(this.white).lerp(it.c0, clamp(k * 1.25 - it.w * .25)); s.beds.forEach((b, i) => { const planted = g.heal[s.k]?.p[i] !== undefined, q = this.grown(s.k, i); for (const it of b.items) { it.hide = !planted; const e = it.m.elements, f = it.m0.elements, z = lerp(.26, 1, smooth(0, 1, q)); for (let j = 0; j < 11; j++) if (j % 4 !== 3) e[j] = f[j] * z; it.c.copy(it.c0); } }); this.dirty = true; } if (this.dirty) { this.dirty = false; for (const s of g.reef.sets) s.seen = -1; }
  }
  // a healthier reef feeds bigger fish
  vigor() { const n = this.done; for (const f of this.g.life.all) { if (f.legend || f.size0 !== undefined) continue; f.b0 ||= [f.size, f.kg]; f.size = f.b0[0] * (1 + n * .035); f.kg = f.b0[1] * (1 + n * .11); } this.vn = n; }
  update(dt) {
    const g = this.g, c = g.cam.position; for (const l of this.lift) { l.t += dt; l.m.position.y = l.y + l.t * l.t * 1.6; l.m.rotation.z = l.t * .5; l.m.scale.setScalar(Math.max(.01, 1 - l.t * .7)); if (l.t > 1.35) { l.m.visible = false; l.end = true; } } this.lift = this.lift.filter(l => !l.end); if (this.day !== g.day) { this.day = g.day; this.vigor(); } if ((this.t -= dt) > 0) return; this.t = .4;
    this.paint(); for (const s of this.L) { const d = Math.hypot(s.x - c.x, s.z - c.z), st = g.heal[s.k]; s.o.visible = d < 60 && (c.y < 3 || d < 34); if (s.o.visible) s.w.forEach((m, i) => { if (!this.lift.some(l => l.m === m)) m.visible = !st?.c.includes(i); }); if (d < 13 && g.mode === 'play' && !g.told.reef && g.player.swim) { g.told.reef = 1; g.ui.toast('This part of the reef is choking under old nets. You could clear them'); } if (st && !st.done && Object.keys(st.p).length === 3 && [0, 1, 2].every(i => this.grown(s.k, i) >= 1)) this.finish(s, st); }
  }
  finish(s, st) { const g = this.g, n = this.done + 1; st.done = 1; g.give('pearl', 2); g.ui.card(`${s.p.n} is alive again`, n === 5 ? 'The whole reef is well. Look at it' : n === 1 ? 'The fish are coming back, and they grow bigger here' : `${n} of 5 gardens healed. The fish grow bigger`, 'The reef'); g.audio.play('goal'); this.vigor(); this.paint(); g.deep.pages(); g.save(); }
  next() { const P = this.g.player.p; let b = null, d = 1e9; for (const s of this.L) { const st = this.g.heal[s.k]; if (st?.done || st && Object.keys(st.p).length === 3) continue; const q = Math.hypot(s.x - P.x, s.z - P.z); if (q < d) { d = q; b = s; } } return b && V(b.x, b.y + 1, b.z); }
  marks() { if (!this.begun) return []; return this.L.filter(s => !this.g.heal[s.k]?.done).map(s => ({ x: s.x, z: s.z, c: Object.keys(this.g.heal[s.k]?.p || {}).length === 3 ? '#ffc4d6' : '#ff7fa8', r: 6 })); }
  clear() { this.day = undefined; this.lift = []; for (const s of this.L) { s.last = undefined; s.o.visible = false; s.w.forEach((m, i) => { m.visible = true; m.scale.setScalar(1); m.position.y = s.wreck[i].y - s.y + .05; m.rotation.z = 0; }); } }
  load() { this.vigor(); this.paint(); }
}
