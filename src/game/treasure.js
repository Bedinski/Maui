import * as THREE from 'three';
import { seeded, clamp } from '../core/globals.js';
import { heightAt, marks } from '../world/height.js';
import { bottleGeo } from '../world/places.js';
import { things, shovelMesh } from '../world/finds.js';
import { MAPS } from './sites.js';
import { openSpot, clearLeaves } from './ground.js';
const _q = new THREE.Quaternion(), V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), FROM = { m3: 'dive0', m4: 'dive2', m5: 'log', m6: 'chest', m7: 'leg_grumble', m8: 'm_tavita' };
// Old maps, the spots they lead to, and what is under the sand. g.maps[k]: 1 the map is yours, 2 dug up, 3 opened.
export class Treasure {
  constructor(g) {
    this.g = g; const T = this.T = things(), mk = geo => { const m = T.bind(new THREE.Mesh(geo, T.mat)); m.castShadow = m.receiveShadow = true; return m; }; this.at = {}; this.up = {}; this.t = 0;
    for (const m of MAPS) {
      const p = openSpot(g, m.x, m.z, { wet: m.wet, room: m.wet ? 1.6 : 1.1 }), o = new THREE.Group(), cross = mk(T.cross), hole = mk(T.hole), shut = mk(T.shut), open = mk(T.open); o.add(cross, hole, shut, open); o.position.set(p.x, p.y, p.z); o.rotation.y = m.x * .7; const e = .9, n = V(heightAt(p.x - e, p.z) - heightAt(p.x + e, p.z), 2 * e, heightAt(p.x, p.z - e) - heightAt(p.x, p.z + e)).normalize(); o.quaternion.premultiply(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), n)); o.visible = false; g.scene.add(o); this.at[m.k] = { ...p, m, o, cross, hole, shut, open }; const P = V(p.x, p.y + .35, p.z), st = () => g.maps[m.k];
      g.things.push({ p: P, r: 2.4, glow: 1, dig: m.k, sfx: 'dig', hold: 3, label: 'Dig', kneel: 1, ok: () => st() === 1 && !!g.gear.shovel, act: () => this.dig(m.k) }, { p: P, r: 2.4, glow: 1, label: 'Something is buried here', sub: 'You need a shovel', ok: () => st() === 1 && !g.gear.shovel, act: () => g.audio.play('deny') }, { p: P, r: 2.6, glow: 1, label: 'Open the chest', hold: .9, ok: () => st() === 2, act: () => this.open(m.k) });
    }
    clearLeaves(g, Object.values(this.at), 2.2); this.sho = shovelMesh(); this.sho.scale.setScalar(.95); T.bind(this.sho); this.sho.castShadow = true; this.sho.visible = false; g.scene.add(this.sho);
    this.bot = mk(bottleGeo()); this.bot.visible = false; g.scene.add(this.bot); this.bp = V(0, -99, 0); this.note = null; g.things.push({ p: this.bp, r: 2.2, glow: 1, label: 'Read the message', ok: () => !!this.note && !g.maps[this.note], act: () => { const k = this.note; this.note = null; this.bot.visible = false; g.audio.play('open'); this.grant(k, .5); } });
  }
  get any() { return MAPS.some(m => this.g.maps[m.k]); }
  get left() { return MAPS.filter(m => this.g.maps[m.k] && this.g.maps[m.k] < 3); }
  grant(k, wait = 0, quiet) { const g = this.g; if (g.maps[k]) return; const m = MAPS.find(m => m.k === k), first = !g.done.map; g.maps[k] = 1; g.once('map'); if (!quiet) g.wait(wait).then(() => { if (g.maps[k]) { g.ui.card(m.n, first ? 'Open your pack to read it. You’ll want a shovel' : 'It’s in your pack', 'Treasure map'); g.audio.play('new'); } }); g.save(); }
  dig(k) { const g = this.g, s = this.at[k]; g.maps[k] = 2; this.up[k] = 0; this.show(s); g.audio.play('build'); g.input.rumble(.4, 160); for (let i = 0; i < 5; i++) this.throw(s, 7); g.save(); }
  throw(s, n) { const f = this.g.fx, R = Math.random; for (let i = 0; i < n; i++) f.add(0, s.x + (R() - .5) * .8, s.y + .15, s.z + (R() - .5) * .8, (R() - .5) * 1.8, s.m.wet ? .7 + R() * .5 : 1.6 + R() * 1.4, (R() - .5) * 1.8, .06 + R() * .08, s.m.wet ? 1.8 : .8, [.86, .74, .53], .8, { g: s.m.wet ? .6 : 6, grow: s.m.wet ? 3 : 1.2 }); }
  open(k) {
    const g = this.g, s = this.at[k], m = s.m; g.maps[k] = 3; if (g.maps.mark === k) delete g.maps.mark; this.show(s); for (const i in m.give) g.give(i, m.give[i]); if (m.flag) g.once(m.flag); g.audio.play('open'); g.audio.play('new'); g.input.rumble(.5, 200); for (let i = 0; i < 46; i++) g.spark(V(s.x, s.y + .5, s.z), 1.3); const w = { flag: 'You can put it up at camp', wheel: 'You can put it up at camp', gram: 'You can set it up at camp. One record, still good', curry: 'A new recipe for your kitchen', paella: 'A new recipe for your kitchen', pearl: `${m.give.pearl} pearls, wrapped in oilcloth`, float: 'Glass, and not a scratch. Good for lights and trade' }[m.icon]; g.ui.card(m.got, w, 'Buried treasure'); g.pet && g.beast?.cheer(); g.deep.pages(); g.save();
  }
  show(s) { const st = this.g.maps[s.m.k] || 0; s.cross.visible = st === 1; s.hole.visible = st > 1; s.shut.visible = st === 2; s.open.visible = st === 3; }
  // a message for you on the south beach: the first on day 2, another some days later, waiting until you find it
  morning() {
    const g = this.g, k = g.day >= 2 && !g.maps.m1 ? 'm1' : g.day >= 5 && !g.maps.m2 ? 'm2' : null; this.note = k; this.bot.visible = !!k; if (!k) return; const r = seeded(g.day * 53 + 11), c = marks.camp, busy = (x, z) => Object.values(g.picks).some(L => L.some(q => Math.abs(q.x - x) < 2.7 && Math.abs(q.z - z) < 2.7)) || g.deep.washed.some(t => t.on && Math.abs(t.p.x - x) < 2.7 && Math.abs(t.p.z - z) < 2.7); let x = c.x + (k === 'm1' ? 9 + r() * 6 : -28 - r() * 14), z; for (let n = 0; n < 12; n++, x += k === 'm1' ? 1.3 : -1.3) { z = c.z - 6; while (z < c.z + 60 && heightAt(x, z) > .62) z += .4; if (!busy(x, z)) break; } const y = heightAt(x, z); this.bp.set(x, y + .25, z); this.bot.position.set(x, y + .03, z); this.bot.rotation.set(.1, 1.1 + r() * 2, .08); this.bot.scale.setScalar(1.25); this.bot.updateMatrix();
  }
  update(dt) {
    const g = this.g, c = g.cam.position; if (this.day !== g.day) { this.day = g.day; this.morning(); } const t = g.tgt, P = g.player; this.sho.visible = !!t?.dig && g.hold > .02 && g.mode === 'play' && !g.panel && P.body.ready; if (this.sho.visible) { const s = this.at[t.dig], a = Math.atan2(s.x - P.p.x, s.z - P.p.z), k = Math.sin(g.t * 7), h = P.body.handPos(V(), 'rh'), sn = Math.sin(a), cs = Math.cos(a), q = V(h.x + sn * .52 - cs * .10, 0, h.z + cs * .52 + sn * .10); h.x += sn * .03 - cs * .05; h.z += cs * .03 + sn * .05; h.y -= .06; /* the shaft runs from the right hand down to the ground in front, clear of the knee */ q.y = heightAt(q.x, q.z) + .06 + Math.max(0, k) * .10; const u = h.clone().sub(q), l = u.length(); u.divideScalar(l || 1); this.sho.quaternion.setFromUnitVectors(V(0, 1, 0), u).multiply(_q.setFromAxisAngle(V(0, 1, 0), a)); this.sho.position.copy(q).addScaledVector(u, Math.max(.16, l - .52)); this.sho.updateMatrix(); } if (t?.dig && g.hold > .1) { this.sn = (this.sn || 0) - dt; if (this.sn < 0) { this.sn = .3; this.throw(this.at[t.dig], 5); } }
    for (const k in this.up) { const s = this.at[k], q = this.up[k] = Math.min(1, this.up[k] + dt * 1.5); s.shut.position.y = -.62 + .54 * (1 - Math.pow(1 - q, 3)); s.shut.rotation.z = Math.sin(q * 14) * .05 * (1 - q); if (q === 1) delete this.up[k]; } if ((this.t -= dt) > 0) return; this.t = .35;
    for (const k in FROM) if (g.done[FROM[k]] && !g.maps[k]) this.grant(k, 3.9, k === 'm8'); for (const k in this.at) { const s = this.at[k]; s.o.visible = !!g.maps[k] && Math.hypot(s.x - c.x, s.z - c.z) < 75; if (s.o.visible) this.show(s); }
  }
  marks() { const k = this.g.maps.mark, s = k && this.at[k]; return s ? [{ x: s.x, z: s.z, c: '#ff6a4d', r: 10, edge: true, x2: 1 }] : []; }
  mark(k) { const M = this.g.maps; if (M.mark === k) delete M.mark; else M.mark = k; this.g.audio.play('click'); }
  clear() { this.day = undefined; this.note = null; this.up = {}; this.bot.visible = this.sho.visible = false; for (const k in this.at) { const s = this.at[k]; s.o.visible = false; s.shut.position.y = -.08; s.open.position.y = -.08; } }
  load() { const g = this.g; let n = 0; for (const k in FROM) if (g.done[FROM[k]] && !g.maps[k]) { this.grant(k, 0, true); n++; } if (n) g.wait(3).then(() => g.ui.toast(`${n > 1 ? `${n} old maps are` : 'An old map is'} waiting in your pack`)); }
}
