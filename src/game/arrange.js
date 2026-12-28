import * as THREE from 'three';
import { clamp } from '../core/globals.js';
import { RECIPES } from './items.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), of = k => RECIPES.find(r => r.k === k);
// Rearranging the camp: look at a piece, then move it, or take it down and get back everything it was made of.
export class Arrange {
  constructor(g) { this.g = g; this.on = false; this.b = null; }
  can(b) { return b.k !== 'skiff' && !(b.k === 'signal' && this.g.lit); } // the boat goes where you steer it, and a lit signal stays lit
  get any() { return this.g.built.some(b => this.can(b)); }
  start() { const g = this.g; g.perch.leave(true); if (!this.any || g.dinner.on || g.player.ride) return g.audio.play('deny'); g.setPanel(null); this.on = true; this.b = null; g.audio.play('click'); }
  stop() { this.on = false; this.b = null; }
  step(i) {
    const g = this.g, P = g.player, c = g.cam.position, d = g.cam.getWorldDirection(V()); let best = null, m = 1e9, at = null; for (const b of g.built) { if (!this.can(b)) continue; const r = of(b.k)?.r || .8, q = V(b.x, b.tp ? b.tp.y : b.y + .8, b.z); if (Math.hypot(b.x - P.p.x, b.z - P.p.z) - r > 8.5) continue; const v = q.clone().sub(c), l = v.length(), wide = Math.min(.6, r / l), a = Math.acos(clamp(v.dot(d) / l, -1, 1)); if (a > .42 + wide) continue; const s = a - wide * .5 + l * .02; if (s < m) { m = s; best = b; at = q; } }
    this.b = best; g.ui.prompt(best && { p: at, label: `Move the ${of(best.k).n.toLowerCase()}` }, g.cam, 0, i.pad); if (best && (i.use || i.fireDown)) { g.audio.play('click'); g.startBuild(best.k, best); } else if (best && i.eat) this.down(best); else if (i.back || i.aim || !this.any) { this.stop(); g.audio.play('click'); }
  }
  down(b) {
    const g = this.g, c = of(b.k).c; if (b.k === 'pond') for (const k of ['small', 'firm']) if (b.st[k]) g.give(k, b.st[k]); if (b.k === 'pot' && (b.st.crab || b.st.lobster)) g.crew.emptyPot(b); g.removeBuilt(b); for (const k in c) g.give(k, c[k]); g.audio.play('build'); for (let n = 0; n < 4; n++) g.fx.sand(b.x + (Math.random() - .5), b.y + .05, b.z + (Math.random() - .5), 5); g.nod(.5); g.save();
  }
  tips(i, k) { const end = [i.pad ? 'B' : 'X', 'Done']; return this.b ? [k('E', 'Move'), k('Q', 'Take down'), end] : [['', 'Look at something you built'], end]; }
}
