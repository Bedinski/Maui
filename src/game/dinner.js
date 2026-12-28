import * as THREE from 'three';
import { clamp } from '../core/globals.js';
import { heightAt } from '../world/height.js';
import { kitMat } from '../world/parts.js';
import { bindDepth } from '../core/material.js';
import { plateGeo, SEATS, SEAT_Z, SEAT_Y, GRILL, TAP, STAND } from '../world/kitchen.js';
import { DISHES } from './recipes.js';
import { CAST, hearts } from './cast.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), NAME = { cup: 'a fresh coconut', meal: 'grilled fish' }, OPEN = 17, SHUT = 23;
const nameOf = d => NAME[d] || DISHES.find(q => q.k === d).n.toLowerCase();
// Dusk at the camp kitchen: people sit down, ask for what they wished for, and you cook, carry and serve.
export class Dinner {
  constructor(g, folk) {
    this.g = g; this.F = folk; this.on = false; this.G = []; this.bill = null; this.geo = {}; const mk = () => { const m = bindDepth(new THREE.Mesh(this.shape('meal'), kitMat())); m.castShadow = m.receiveShadow = true; m.visible = false; g.scene.add(m); return m; }; this.plates = SEATS.map(mk); this.tray = mk(); const T = g.things;
    // the grill, the drinks barrel, and a place on the counter for each guest
    this.grillP = V(0, -99, 0); this.tapP = V(0, -99, 0); this.seatP = SEATS.map(() => V(0, -99, 0)); const D = this;
    T.push({ p: this.grillP, r: 2.3, serve: true, get label() { const o = D.next(false); return o ? D.dish(o) ? `Cook ${nameOf(D.dish(o))}` : 'Nothing left to cook' : ''; }, get sub() { const o = D.next(false); return !o ? '' : D.dish(o) === o.dish ? `for ${CAST[o.k].n}` : D.dish(o) ? `no ingredients for ${nameOf(o.dish)}` : 'Catch more tomorrow'; }, ok: () => this.on && !this.carry && !!this.next(false), gauge: () => { const o = this.next(false); return this.dish(o) ? this.gauge(false) : null; }, act: () => { const o = this.next(false); if (this.dish(o)) return; o.st = 'skip'; g.audio.play('deny'); this.sorry(o); }, done: q => this.cooked(this.next(false), q) });
    T.push({ p: this.tapP, r: 2.1, serve: true, get label() { return 'Pour a fresh coconut'; }, get sub() { const o = D.next(true); return o ? `for ${CAST[o.k].n}` : ''; }, ok: () => this.on && !this.carry && !!this.next(true), gauge: () => this.gauge(true), act: () => { }, done: q => this.cooked(this.next(true), q) });
    this.seatP.forEach((p, i) => T.push({ p, r: 2.0, serve: true, get label() { return `Serve ${CAST[D.G[i]?.k]?.n || ''}`; }, ok: () => this.on && this.carry?.seat === i, act: () => this.hand(i) }));
  }
  shape(d) { return this.geo[d] ||= plateGeo(d); }
  get kitchen() { return this.F.has('kitchen'); }
  hours() { const h = this.g.hour; return h >= OPEN && h < SHUT; }
  // who would sit down if you rang the bell now
  table() { const g = this.g, L = this.F.guests().filter(k => g.folk.fed[k] !== g.day); return (L.length > 2 && !g.folk.home ? L.filter(k => k !== 'mags') : L).slice(0, 4); }
  ready() { const g = this.g; if (!this.kitchen) return 'Build a kitchen first'; if (g.folk.last === g.day) return 'Everyone has eaten today'; if (g.hour < OPEN) return 'Dinner is at dusk, from 17:00'; if (g.hour >= SHUT) return 'It’s too late for dinner now'; if (!this.table().length) return this.F.guests().some(k => g.folk.fed[k] === g.day) ? 'Everyone has eaten today' : g.folk.home && g.day <= g.folk.home ? 'Ada brings the first guests tomorrow' : 'Nobody is here to eat'; if (!this.table().some(k => this.F.can(g.folk.wish.by[k]) || this.F.can('meal'))) return 'You have no fish to cook'; return ''; }
  at(lx, y, lz) { const b = this.kitchen, q = this.F.local(b, lx, lz); return V(q.x, b.y + y, q.z); }
  async start() {
    const g = this.g, b = this.kitchen, P = g.player; if (this.on || this.busy || this.ready()) return; this.busy = true; g.setPanel(null); P.canMove = false; await g.fadeOut(.45); if (!this.busy || g.mode !== 'play') { this.busy = false; return; } /* fainted or left for the title in that half second */ const L = this.table(); this.on = true; this.t = 0; this.carry = null; this.rows = {}; this.quiet = 0; this.G = SEATS.map(() => null); const order = L.length === 1 ? [2] : L.length === 2 ? [1, 2] : L.length === 3 ? [0, 1, 2] : [0, 1, 2, 3];
    L.forEach((k, n) => { const i = order[n], s = this.F.local(b, SEATS[i], SEAT_Z - .02), wish = g.folk.wish.by[k]; this.G[i] = { k, i, eat: 0, L: [{ k, seat: i, dish: wish, st: 'soon', t: 1.2 + n * 6.5, age: 0 }, { k, seat: i, dish: 'cup', st: 'later', t: 2.5, age: 0 }] }; const q = this.F.P[k]; q.seat = { x: s.x, z: s.z, y: b.y, yaw: b.yaw + Math.PI, pose: 'sit', seat: SEAT_Y, snap: 1, do: {} }; q.busy = true; q.b.m.sit = 1; });
    this.grillP.copy(this.at(GRILL[0], .95, GRILL[1])); this.tapP.copy(this.at(TAP[0], .95, TAP[1])); this.seatP.forEach((p, i) => p.copy(this.at(SEATS[i], 1.12, .12))); this.plates.forEach((m, i) => { m.position.copy(this.at(SEATS[i], 1.03, .16)); m.rotation.y = b.yaw; m.visible = false; }); const s = this.at(-.3, 0, STAND - .25); P.stow(); P.warp(s.x, s.z, b.yaw); P.camYaw = b.yaw + Math.PI; P.camPitch = -.16; this.F.P.mags.was = null; g.audio.play('bell'); await g.fadeIn(.6); P.canMove = true; this.busy = false; if (!g.folk.nights) this.F.say('mags', ['Right. Someone asks, you go to the grill.', 'Hold until it’s golden, let go, then bring it over.'], .2); g.hold = 0;
  }
  // ---- orders ----
  orders() { return this.G.flatMap(q => q ? q.L : []); }
  next(cup) { return this.orders().filter(o => o.st === 'open' && (o.dish === 'cup') === cup).sort((a, b) => b.age - a.age)[0]; }
  dish(o) { return this.F.can(o.dish) ? o.dish : this.F.can('meal') ? 'meal' : null; }
  gauge(cup) { const oven = !cup && !!this.F.has('oven'), w = .11 + this.g.up.flame * .045 + (oven ? .05 : 0) + (cup ? .04 : 0), mid = cup ? .80 : .74; return { secs: cup ? 1.7 : oven ? 2.5 : 3.3, lo: mid - w * .5, hi: mid + w * .5, sfx: cup ? 'pour' : 'sizzle', txt: cup ? 'Let go when it’s full' : 'Let go when it’s golden' }; }
  cooked(o, v) {
    const g = this.g; if (!o) return; const cup = o.dish === 'cup', G = this.gauge(cup); if (v < .42) { if (v > .12) g.ui.toast(cup ? 'Barely a sip. Keep holding' : 'Still raw. Keep holding'); return; } const q = v >= G.lo && v <= G.hi ? 2 : v >= .999 ? 0 : 1, d = cup ? 'cup' : this.dish(o); if (!cup) { if (!d) return; this.F.spend(d); } o.st = 'made'; this.carry = { o, seat: o.seat, dish: d, q }; this.tray.geometry = this.shape(d); g.ui.toast(q === 2 ? '<b>Perfect!</b>' : q ? 'Good' : cup ? 'Spilled a little' : 'A bit burnt', d); g.audio.play(q === 2 ? 'new' : q ? 'pick' : 'deny'); g.input.rumble(q === 2 ? .5 : .2, 90); if (q === 2) for (let i = 0; i < 10; i++) g.spark(cup ? this.tapP : this.grillP, .6);
  }
  hand(i) { const g = this.g, c = this.carry, q = this.G[i]; if (!c || !q) return; this.carry = null; this.eat(q, c.o, c.dish, c.q); g.audio.play('plate'); }
  eat(q, o, dish, how) { const m = this.plates[q.i]; m.geometry = this.shape(dish); m.visible = true; o.st = 'eat'; o.t = dish === 'cup' ? 2.6 : 4.6; o.got = dish; o.q = how; }
  pay(q, o) { const g = this.g, r = this.F.serve(q.k, o.got, { q: o.q, late: o.age > this.wait(o) }), W = this.rows[q.k] ||= { k: q.k, goods: {}, best: 0, up: false, dish: null }; for (const k in r.goods) W.goods[k] = (W.goods[k] || 0) + r.goods[k]; if (o.got !== 'cup') { W.dish = o.got; W.want = r.want; W.best = o.q; } W.up ||= r.up; q.love = 1.6; q.glad = r.want || o.got === 'cup' ? 1 : .5; g.audio.play('talk', [CAST[q.k].pitch * 1.1, 9]); g.audio.play('pick'); this.plates[q.i].visible = false; const p = this.seatP[q.i]; if (q.glad === 1) for (let i = 0; i < 6; i++) g.fx.add(4, p.x + (Math.random() - .5) * .5, p.y + .35 + Math.random() * .4, p.z + (Math.random() - .5) * .3, 0, .5, 0, .03, 1, [3.4, .9, .8], 1, { grow: .3 }); }
  wait(o) { return o.dish === 'cup' ? 26 : 44; }
  sorry(o) { const g = this.g; g.ui.toast(`${CAST[o.k].n} will eat something from the tree tonight`); o.st = 'done'; }
  // ---- while it runs ----
  update(dt, i) {
    if (!this.on) return; const g = this.g, P = g.player, b = this.kitchen; if (!b) return this.stop(); this.t += dt; const far = Math.hypot(P.p.x - b.x, P.p.z - b.z) > 15; for (const q of this.G) { if (!q) continue; const s = this.F.P[q.k].seat, eating = q.L.some(o => o.st === 'eat'), o = q.L.find(o => ['soon', 'open', 'made', 'eat'].includes(o.st)); if (s) s.do = eating ? { eat: 1 } : o?.st === 'open' && o.age < 3 ? { talk: 1 } : {}; if (q.love > 0) q.love -= dt; if (o) { if (o.st === 'soon' && (o.t -= dt) < 0) { o.st = 'open'; g.audio.play('talk', [CAST[q.k].pitch, 12]); } else if (o.st === 'open' || o.st === 'made') { o.age += dt; if (o.dish === 'cup' && o.st === 'open' && o.age > 4.5 && this.table && q.k !== 'mags' && hearts(g.folk.love.mags) >= 2 && !this.G.some(z => z?.k === 'mags')) { this.eat(q, o, 'cup', 1); g.audio.play('plate'); } } else if (o.st === 'eat' && (o.t -= dt) < 0) { o.st = 'done'; this.pay(q, o); } } else { const n = q.L.find(o => o.st === 'later'); if (n) n.st = 'soon'; } }
    if (!this.orders().some(o => o.st !== 'done' && o.st !== 'skip') && !this.G.some(q => q?.love > 0)) { if ((this.quiet += dt) > .7) return this.finish(); } if (far) return this.finish();
    const c = this.carry; this.tray.visible = !!c; P.carry = !!c; if (c) { this.tray.position.set(P.p.x + Math.sin(P.yaw) * .46, P.p.y + 1.10, P.p.z + Math.cos(P.yaw) * .46); this.tray.rotation.y = P.yaw; }
  }
  // what to do next, in a few words
  tip() { const c = this.carry; return this.g.pan ? '' : c ? `Bring it to ${CAST[this.G[c.seat].k].n}` : this.next(false) ? 'Hold at the grill, let go when it’s golden' : this.next(true) ? 'Hold at the barrel, let go when it’s full' : ''; }
  // speech bubbles over the counter
  bubbles() { const out = []; if (!this.on) return out; for (const q of this.G) { if (!q) continue; const o = q.L.find(o => o.st === 'open' || o.st === 'made'), p = V(this.seatP[q.i].x, 0, this.seatP[q.i].z), h = this.F.P[q.k].b; h.headAt(p); p.y += .10; if (q.love > 0) out.push({ id: q.i, p, icon: 'heart', t: 0, love: q.love }); else if (o) { const t = clamp(o.age / this.wait(o)); out.push({ id: q.i, p, icon: o.dish, t, late: t >= 1, mine: this.carry?.seat === q.i }); } } return out; }
  finish() { const g = this.g, L = Object.values(this.rows); this.stop(); if (!L.length) { g.ui.toast('The kitchen is closed for tonight'); return; } g.folk.last = g.day; g.folk.nights++; this.bill = { rows: L, day: g.day }; g.audio.play('goal'); g.save(); g.wait(.7).then(() => { if (g.mode === 'play' && !g.panel) g.setPanel('bill'); }); }
  stop() { this.on = false; this.busy = false; this.carry = null; this.g.player.carry = false; this.tray.visible = false; for (const m of this.plates) m.visible = false; for (const q of this.G) if (q) { const f = this.F.P[q.k], b = this.kitchen, x = SEATS[q.i] + .45; f.seat = null; f.busy = false; f.rise = b && [this.F.local(b, x, SEAT_Z - .04), this.F.local(b, Math.min(x, 1.62), SEAT_Z + .64)]; } /* and nobody gets up into the counter */ this.G = []; for (const p of [this.grillP, this.tapP, ...this.seatP]) p.y = -99; this.g.ui.bubs?.([], this.g.cam); }
}
