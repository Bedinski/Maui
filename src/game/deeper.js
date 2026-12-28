import * as THREE from 'three';
import { U, clamp, damp, lerp, smooth } from '../core/globals.js';
import { heightAt, marks, POOL, GROTTO, LEDGE } from '../world/height.js';
import { kitMat } from '../world/parts.js';
import { bindDepth } from '../core/material.js';
import * as W from '../world/wreck.js';
import { bottleGeo, floatGeo } from '../world/places.js';
import { ITEMS, RECIPES } from './items.js';
import { DISHES, FOODS, PERKS, PERK_TIME, PERK_MAX, UPGRADES, COMFORT, GROUP, groupOf, mods } from './recipes.js';
import { happening, tideline, stormy } from './weather.js';
import { PAGES, count, found } from './book.js';
import { LINES, WHO, call } from './story.js';
import { freshFolk } from './folk.js';
import { CAST } from './cast.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), RAW = Object.keys(GROUP), NEWS = { storm: 'A storm is blowing in', ball: 'Gulls are gathering over the reef', glow: 'The sea is shining tonight', whale: 'A whale is passing outside the reef' };
export const fresh = () => ({ up: { lungs: 0, belt: 0, lamp: 0, barb: 0, bands: 0, knife: 0, flame: 0 }, folk: freshFolk(), perks: [], rest: 0, book: {}, pages: {}, heard: {}, wash: { day: 0, got: [] }, told: {}, calm: 0, maps: {}, heal: {}, pet: {}, dug: { day: 0, got: [] }, fly: 0, bottles: 0 });
export const raw = I => RAW.reduce((n, k) => n + (I[k] || 0), 0), grillable = I => raw(I) - (I.lobster || 0);
// Everything past the first camp: cooking, pearls, the reef book, the radio, and what each day brings.
export class Deeper {
  constructor(g, places, visitors, weather) { Object.assign(this, { g, places, visitors, weather }); this.say = []; this.sayT = 0; this.w = {}; this.see = {}; this.ball = V(); this.build(); visitors.onink = () => g.audio.play('ink'); visitors.onblow = d => { if (d < 380) g.audio.play('blow', clamp(1 - d / 420, .15, 1)); }; const L = g.life.legends, d = k => g.done['leg_' + k]; L.grumble.when = () => g.done.chest && !d('grumble') && g.hour > 8 && g.hour < 17.5; L.queen.when = () => !!this.on.ball && !d('queen'); L.shadow.when = () => g.done.tail && !d('shadow') && (g.hour > 16.5 && g.hour < 20.5 || g.hour > 5 && g.hour < 8); this.on = {}; this.pk = g.life.schools; }
  // ---- places the story leads to ----
  build() {
    const g = this.g, T = g.things, P = this.places; for (const t of P.tapes) T.push({ id: t.id, p: t.p, r: 2.6, label: 'Play the tape', hold: .8, ok: () => !g.done[t.id], act: () => { g.once(t.id); this.tell(t.id); g.audio.play('new'); } });
    T.push({ id: 'log', p: P.log, r: 3, label: 'Take the ship’s log', hold: 1.2, ok: () => !g.done.log, act: () => { g.once('log'); g.audio.play('new'); g.ui.card('The ship’s log', 'It holds the code for the west cliff', 'Found'); g.give('pearl', 2); this.tell('log', 2); } });
    const lamp = on => { P.lamp.col.value.setRGB(...on ? [1, .92, .72] : [1, .05, .025]); }; T.push({ id: 'box', p: P.box, r: 2.8, label: 'Enter the code', hold: 1.6, ok: () => !g.done.box && g.done.log, act: () => { g.once('box'); lamp(true); g.audio.play('static'); g.audio.play('goal'); this.tell('box', .6); }, restore: () => lamp(true), fresh: () => lamp(false) }, { p: P.box, r: 2.8, label: 'Locked', sub: 'It needs a code', ok: () => !g.done.box && !g.done.log, act: () => g.audio.play('deny') });
    T.push({ id: 'moon', p: P.moon, r: 3.2, label: 'Take the moon pearl', hold: 1.6, ok: () => !g.done.moon, act: () => { g.once('moon'); P.pearl.visible = false; g.audio.play('new'); g.ui.card('The moon pearl', 'It lights your way, and the cold can’t touch you', 'Found'); for (let i = 0; i < 40; i++) g.spark(P.moon, 1.4); this.tell('moon', 5); }, restore: () => { P.pearl.visible = false; }, fresh: () => { P.pearl.visible = true; } });
    // what the tide can bring in: a fixed set of things, moved into place each morning
    const km = kitMat(), mk = geo => { const m = bindDepth(new THREE.Mesh(geo, km)); m.castShadow = m.receiveShadow = true; m.visible = false; g.scene.add(m); return m; }, fl = floatGeo(), c0 = W.crate(false), c1 = W.crate(true), pe = W.pearlGeo(), bo = bottleGeo(), many = (n, f) => Array.from({ length: n }, f);
    this.pool = { float: many(3, () => [mk(fl)]), crate: many(3, () => [mk(c0), mk(c1)]), oyster: many(3, () => [mk(pe)]), bottle: many(1, () => [mk(bo)]) }; this.washed = many(9, (_, i) => { const t = { wash: true, p: V(0, -99, 0), r: 2.2, k: '', get label() { return { float: 'Glass float', crate: 'Search the crate', oyster: 'Pearl', bottle: 'Read the letter' }[this.k]; }, get hold() { return this.k === 'crate' ? .7 : 0; }, ok: () => t.on && !g.wash.got.includes(i), act: () => this.loot(t, i) }; T.push(t); return t; });
  }
  morning(quiet) {
    const g = this.g; if (g.wash.day !== g.day) g.wash = { day: g.day, got: [] }; for (const k in this.pool) for (const s of this.pool[k]) for (const m of s) m.visible = false; const n = {}, L = tideline(g.day); this.washed.forEach((t, i) => { const q = L[i]; t.on = !!q; if (!q) return; t.k = q.k; t.q = q.q; const set = this.pool[q.k][n[q.k] = (n[q.k] ?? -1) + 1]; if (!set) { t.on = false; return; } t.m = set; t.p.set(q.x, q.y + .3, q.z); for (const m of set) { m.position.set(q.x, q.y - (q.k === 'crate' ? .08 : .01), q.z); m.rotation.set(.06, q.a, .05); m.scale.setScalar(q.k === 'oyster' ? 1.6 : 1); m.updateMatrix(); } this.lay(t, i); }); if (!quiet && L.length) g.ui.toast(stormy(g.day - 1) ? 'The storm has washed things ashore' : 'The tide left something on the beach'); this.lastDay = g.day;
  }
  lay(t, i) { const got = this.g.wash.got.includes(i), [a, b] = t.m; a.visible = !got; if (b) b.visible = got; }
  loot(t, i) { const g = this.g; g.wash.got.push(i); this.lay(t, i); g.nod(.4); if (t.k === 'float') { g.give('float', 1); g.audio.play('pick'); } else if (t.k === 'oyster') { g.give('pearl', 1); g.audio.play('new'); } else if (t.k === 'bottle') { g.audio.play('open'); const T = ['Old Grumble rules the grotto by day. He hates company.', 'When the gulls gather, the Silver Queen is hunting below them.', 'The Long Shadow prowls the outer reef at dawn and dusk.', 'Three comforts near your bed and you wake up strong.', 'Lobsters walk the sand after dark. Go slowly.', 'The best dives start with a good meal.']; this.speak('A letter in a bottle', [T[(g.bottles = (g.bottles || 0) + 1, g.bottles - 1) % T.length]]); g.give('pearl', 1); } else { g.audio.play('open'); const s = [{ scrap: 3, rubber: 1 }, { cloth: 2, lime: 3 }, { scrap: 2, coconut: 2 }, { rubber: 2, fiber: 3 }][t.q * 4 | 0]; for (const k in s) g.give(k, s[k]); } }
  // ---- voices ----
  speak(who, lines, wait = 0) { lines.forEach((t, i) => this.say.push({ who, t, wait: i ? 0 : wait })); }
  tell(id, wait = 0) { this.g.heard[id] = 1; this.speak(WHO[id] || 'Ada', LINES[id], wait); }
  voices(dt) { const s = this.say[0], ui = this.g.ui; if (this.sayT > 0) { this.sayT -= dt; if (this.sayT <= 0) { this.say.shift(); if (!this.say.length) ui.voice(null); } return; } if (!s) return; if (s.wait > 0) { s.wait -= dt; return; } ui.voice(s.who, s.t); if (s.who === 'Ada') this.g.audio.play('voice', s.t.length); else { const c = Object.values(CAST).find(c => c.n === s.who); if (c) this.g.audio.play('talk', [c.pitch, s.t.length]); } this.sayT = 1.5 + s.t.length * .058; }
  hush() { this.say = []; this.sayT = 0; this.g.ui.voice(null); }
  radio() { const g = this.g, [id, txt] = call(g), first = !g.heard[id]; g.heard.radio = 1; g.audio.play('static'); if (first) { g.heard[id] = 1; this.g.audio.play('goal'); } return { txt: first || id === 'call' ? LINES[id] : [txt], first }; }
  // ---- food ----
  takeRaw(n = 1, any = false) { const I = this.g.inv, out = []; for (const k of ['small', 'firm', 'fast', 'crab', ...(any ? ['lobster'] : [])]) while (n > 0 && I[k] > 0) { I[k]--; n--; out.push(k); } return out; }
  cook(k) {
    const g = this.g, I = g.inv; if (k === 'grill') { const n = grillable(I); if (!n) return g.audio.play('deny'); this.takeRaw(n); g.give('meal', n); } else { const D = DISHES.find(d => d.k === k); if (!D || !g.has(D.c)) return g.audio.play('deny'); for (const i in D.c) I[i] -= D.c[i]; g.give(k, 1); } g.cooked = true; g.audio.play('sizzle'); g.audio.play('pick'); g.did('cook'); if (g.panel === 'cook') g.openCook();
  }
  perk(k) { const g = this.g, L = g.perks.filter(p => p[0] !== k); L.push([k, PERK_TIME]); while (L.length > PERK_MAX) L.shift(); g.perks = L; g.audio.play('new'); g.ui.card(PERKS[k].n, PERKS[k].d, 'Good meal'); }
  buy(k) { const g = this.g, u = UPGRADES.find(q => q.k === k), l = g.up[k], c = u?.p[l]; if (c === undefined || (g.inv.pearl || 0) < c) return g.audio.play('deny'); g.inv.pearl -= c; g.up[k]++; g.audio.play('new'); g.input.rumble(.3, 100); g.save(); g.openPack(); }
  comfort() { const g = this.g, s = g.built.filter(b => b.k === 'shelter'); return new Set(g.built.filter(b => COMFORT.includes(b.k) && s.some(q => Math.hypot(q.x - b.x, q.z - b.z) < 28)).map(b => b.k)).size; }
  caught(f) { // -> portions and what to say about them
    const g = this.g, n = clamp(Math.round(f.kg * .8 + .6), 1, 7) + (f.clean ? 1 : 0) + (g.up.knife || 0); g.inv[groupOf(f.k)] = (g.inv[groupOf(f.k)] || 0) + n; if (f.legend) { g.once('leg_' + f.legend); this.note(f.legend, true); } if (f.legend || f.prize) g.crew.landed(f); f.clean = false; return n;
  }
  // ---- the reef book ----
  note(k, quiet) { const g = this.g; if (g.book[k]) return; g.book[k] = 1; const p = PAGES.find(p => p.list.some(e => e[0] === k)), e = p?.list.find(e => e[0] === k); if (e && !quiet) { g.ui.card(e[1], `${p.n}, ${count(g, p)} of ${p.list.length}`, 'New in your reef book'); g.audio.play('new'); } }
  pages() { const g = this.g; for (const p of PAGES) if (!g.pages[p.k] && count(g, p) === p.list.length) { g.pages[p.k] = 1; if (/pearls/.test(p.win)) g.give('pearl', 3); this.say.length || g.wait(3.6).then(() => { g.ui.card('Page complete', p.win, p.n); g.audio.play('goal'); }); } }
  watch(dt) { // look at something for a moment and it goes in the book
    if ((this.wt = (this.wt || 0) - dt) > 0) return; const step = .2; this.wt = step; const g = this.g, c = g.cam.position, d = g.cam.getWorldDirection(V()), P = g.player, v = V(), under = U.uUnder.value > .5, B = g.book; const look = (k, p, R) => { if (B[k]) return; v.copy(p).sub(c); const l = v.length(); if (l > R || v.dot(d) / l < .86) return; const s = this.see[k] = (this.see[k] || 0) + step; if (s > 1.1) this.note(k); };
    if (under) { for (const t of g.life.turtles) if (t.o.parent) look('turtle', t.o.position, 11); for (const m of g.life.mantas) look('manta', m.o.position, 17); if (!B.shark || !B.lantern) for (const f of g.life.all) if (f.state === 'swim' && (f.k === 'shark' || f.k === 'lantern')) look(f.k, f.p, f.k === 'shark' ? 17 : 8); if (!B.jelly) for (const j of g.life.jelly) if (j.on) look('jelly', j, 7); for (const o of this.visitors.octo) if (o.m.visible) look('octopus', o.p, 4.5); if (!B.lobster) for (const l of this.visitors.lobsters) if (l.out > .5 && !(l.gone > 0)) look('lobster', v.set(l.x, l.y, l.z).clone(), 6); } if (this.visitors.whale.visible) look('whale', this.visitors.whale.position, under ? 60 : 150);
    const at = (k, x, z, r, ok = true) => { if (!B[k] && ok && Math.hypot(P.p.x - x, P.p.z - z) < r) this.note(k); }; at('falls', POOL.x, POOL.z, POOL.r + 7); at('lookout', marks.lookout.x, marks.lookout.z, 12); at('arch', marks.arch.x, marks.arch.z, 16, under); at('grotto', GROTTO.x, GROTTO.z, 12, under); at('cutter', marks.cutter.x, marks.cutter.z, 13, under); at('garden', LEDGE.x, LEDGE.z, 14, under); this.pages();
  }
  // ---- what today brings ----
  day(dt) {
    const g = this.g, E = happening(g.day, g.hour), on = {}; for (const e of E) { on[e.k] = e; if (!g.told[e.id] && e.t > .15) { g.told = { [e.id]: 1, ...Object.fromEntries(Object.entries(g.told).slice(0, 5)) }; g.ui.toast(NEWS[e.k]); } } this.on = on; this.visitors.whaleOn = !!on.whale;
    const S = this.pk, hunt = S[4], bait = [S[0], S[1]], q = this.g.life.legends.queen; if (on.ball) { const T = marks.towers[[5, 6][g.day % 2]], a = Math.atan2(T.z, T.x); this.ball.set(T.x + Math.cos(a) * (T.r + 13), 0, T.z + Math.sin(a) * (T.r + 13)); const h = heightAt(this.ball.x, this.ball.z); this.ball.y = Math.max(-4.2, h * .5); for (const s of bait) { s.hold = this.ball; s.wide = .52; s.spin = .9; } hunt.hold = this.ball; hunt.wide = 1.2; hunt.spin = 1.15; q.home.copy(this.ball); if (g.cam.position.y > 0) { this.dr = (this.dr || 0) - dt; if (this.dr < 0) { this.dr = .09; const a = Math.random() * 6.28, r = Math.random() * 4; g.fx.add(2, this.ball.x + Math.cos(a) * r, .1, this.ball.z + Math.sin(a) * r, 0, 2 + Math.random() * 2, 0, .05 + Math.random() * .05, .7, [1, 1, 1], .8, { g: 9 }); } } } else bait[0].hold = bait[1].hold = hunt.hold = null; g.extras.ball = on.ball ? this.ball : null;
  }
  update(raw, dt) { // while playing, every frame
    const g = this.g, P = g.player, on = k => g.perks.some(p => p[0] === k); for (const p of g.perks) p[1] -= dt; if (g.perks.some(p => p[1] <= 0)) { const e = g.perks.find(p => p[1] <= 0); g.ui.toast(`${PERKS[e[0]].n} has worn off`); g.perks = g.perks.filter(p => p[1] > 0); }
    Object.assign(P.mod, mods(g.up, on, g.rest === g.day)); if (g.done.moon) { P.mod.deep = 99; P.mod.light = Math.max(P.mod.light, 1.25); } if (P.cold > .5 && !g.seen.cold && !g.calm) { g.did('cold'); g.ui.toast('It’s cold this deep. Your air runs out faster'); }
    if (this.lastDay !== g.day) this.morning(this.lastDay === undefined); this.day(dt); this.watch(dt); this.voices(dt); if ((this.ht = (this.ht || 0) - raw) < 0) { this.ht = .5; g.ui.perks([...g.perks.map(([k, t]) => [k, t / PERK_TIME]), ...(g.rest === g.day ? [['rest', 1]] : [])]); }
    if (this.visitors.whale.visible && P.under) { this.song = (this.song || 4) - dt; if (this.song < 0) { this.song = 11 + Math.random() * 9; g.audio.play('whale', clamp(1.3 - this.visitors.whale.position.distanceTo(P.p) / 260, .2, 1)); } }
  }
  marks() { const L = this.washed.filter(t => t.ok()).map(t => ({ x: t.p.x, z: t.p.z, c: '#fff1c2', r: 5 })); if (this.on.ball) L.push({ x: this.ball.x, z: this.ball.z, c: '#7fe9ff', r: 8, edge: true }); if (this.on.whale && this.visitors.whale.position.lengthSq() > 9) L.push({ x: this.visitors.whale.position.x, z: this.visitors.whale.position.z, c: '#b9c9ff', r: 8, edge: true }); return L; }
  slept(full) { const g = this.g; this.weather.jump(); if (!full) return 'Saved'; g.perks = []; const n = this.comfort(); if (n >= 3) { g.rest = g.day; return 'Well rested. You hold your breath longer today'; } return n ? `Saved. Camp comfort ${n} of 3` : 'Saved'; }
  grab(c, P) { for (const l of this.visitors.lobsters) { if (l.gone > 0 || l.out < .5) continue; if (Math.hypot(l.x - c.x, l.z - c.z) < 2 && Math.abs(l.y - c.y) < 2) return { p: V(l.x, l.y + .25, l.z), label: 'Grab the lobster', ok: () => true, act: () => { l.gone = 420; l.out = 0; this.g.give('lobster', 1); this.note('lobster'); this.g.audio.play('pick'); this.g.nod(.3); } }; } return null; }
  clear() { this.hush(); this.lastDay = undefined; this.see = {}; for (const l of this.visitors.lobsters) l.gone = 0; for (const k in this.pool) for (const s of this.pool[k]) for (const m of s) m.visible = false; for (const t of this.washed) t.on = false; this.weather.reset(); this.g.bottles = 0; }
  old() { const I = this.g.inv; if (I.fish) { I.small = (I.small || 0) + I.fish; delete I.fish; } this.g.pages ||= {}; this.g.up = { ...fresh().up, ...this.g.up }; } // saves from before the fish were told apart
}
export const isFood = k => k in FOODS || RAW.includes(k), foodOf = k => FOODS[RAW.includes(k) ? 'fish' : k];
