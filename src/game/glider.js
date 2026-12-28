import * as THREE from 'three';
import { clamp, damp, lerp, smooth } from '../core/globals.js';
import { heightAt, marks, POOL } from '../world/height.js';
import { rockDist, rockNormal } from '../world/rocks.js';
import { waterHeight } from '../world/ocean.js';
import { gliderMesh } from '../world/finds.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), _e = new THREE.Euler(), _n = V(), _o = V(), EDGE = 340;
// Imani's glider. Jump off something high and jump again: it carries you, sinking slowly. Warm air over a few places lifts you back up.
export class Glider {
  constructor(g) {
    this.g = g; this.glide = true; this.q = new THREE.Quaternion(); this.gq = new THREE.Quaternion(); this.turn = 0; this.v = 0; this.vy = 0; this.open = 0; this.far = 0; this.o = gliderMesh(); this.o.visible = false; g.scene.add(this.o);
    this.warm = [[POOL.x + 4, POOL.z + 16], [marks.lookout.x + 10, marks.lookout.z + 34], [marks.camp.x + 34, marks.camp.z - 16], [-118, 44], [126, 66]].map(([x, z]) => ({ x, z, y: Math.max(0, heightAt(x, z)) }));
  }
  get on() { return this.g.player.ride === this; }
  room() { const p = this.g.player.p; return p.y - Math.max(heightAt(p.x, p.z), waterHeight(p.x, p.z)); }
  get can() { const g = this.g, P = g.player; return !!g.gear.glider && !P.ride && !P.swim && !P.grounded && P.canMove && !g.bld && !g.arr.on && !g.dinner.on && !(this.shut > 0) && this.room() > 1.5; }
  start() { const g = this.g, P = g.player; P.stow(); P.ride = this; const hs = Math.hypot(P.v.x, P.v.z); this.yaw = hs > 1 ? Math.atan2(P.v.x, P.v.z) : P.yaw; this.v = Math.max(5.5, hs); this.vy = Math.max(P.v.y * .5, -3); this.bank = this.dive = 0; this.open = 0; this.dist = 0; this.time = 0; this.from = P.p.clone(); g.audio.play('sail'); g.input.rumble(.25, 90); g.did('glide'); }
  stop(how) {
    const g = this.g, P = g.player; P.ride = null; this.shut = .4; P.v.set(Math.sin(this.yaw) * this.v, this.vy, Math.cos(this.yaw) * this.v); if (how !== 'drop') P.v.multiplyScalar(how === 'bump' ? .15 : .45); P.yaw = this.yaw; P.face.setFromAxisAngle(V(0, 1, 0), this.yaw); P.grounded = how === 'land'; if (how === 'land') { P.emit('land', 4.2); P.shake = .12; } if (how === 'water') P.v.y = -3.4; if (how === 'bump') { P.shake = .5; g.audio.play('clink'); g.input.rumble(.6, 140); }
    const d = Math.round(Math.hypot(P.p.x - this.from.x, P.p.z - this.from.z)); if (d > 40) { const best = d > (g.fly || 0); if (best) g.fly = d; g.ui.toast(best && g.fly > 60 ? `${d} metres, your longest flight yet` : `You flew ${d} metres`); }
  }
  lift(p) { let up = 0; const sun = clamp(smooth(6, 9, this.g.hour) * (1 - smooth(17.5, 19.5, this.g.hour)) + .25); for (const w of this.warm) { const d = Math.hypot(p.x - w.x, p.z - w.z); if (d < 17) up = Math.max(up, 4.4 * sun * (1 - smooth(7, 17, d)) * (1 - smooth(46, 62, p.y - w.y))); } return up; }
  step(dt, i) { // called by the player instead of walking or swimming
    const g = this.g, P = g.player, p = P.p; if (!P.canMove) return this.stop('drop'); this.time += dt; if ((i.jump || i.use || i.down && !i.touch || i.back) && this.time > .25) { this.stop('drop'); g.audio.play('jump'); return; }
    const mx = i.x, my = i.y; P.camYaw -= mx * 1.25 * dt; const want = P.camYaw + Math.PI, d = Math.atan2(Math.sin(want - this.yaw), Math.cos(want - this.yaw)), t = clamp(d * 2.2, -1.25, 1.25); this.yaw += t * dt; this.bank = damp(this.bank, clamp(-t * .55 - mx * .12, -.7, .7), 4, dt); this.dive = damp(this.dive, my, 3.2, dt); const k = this.dive;
    const sp = k > 0 ? lerp(9.6, 15.5, k) : lerp(9.6, 6.6, -k), sink = (k > 0 ? lerp(1.05, 5, k) : lerp(1.05, .95, -k)) + Math.abs(this.bank) * .5, v0 = this.v; this.v = damp(this.v, sp, k > 0 ? .9 : .7, dt); const swap = clamp(-(this.v * this.v - v0 * v0) / 19.6 / Math.max(dt, .001) * .8, -4, 7), up = this.lift(p); this.vy = damp(this.vy, -sink + swap + up, 2.6, dt); if (p.y > 88) this.vy = Math.min(this.vy, 0);
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw), ox = p.x, oz = p.z; p.x += s * this.v * dt; p.z += c * this.v * dt; p.y += this.vy * dt; this.dist += this.v * dt; if (Math.abs(p.x) > EDGE || Math.abs(p.z) > EDGE) { p.x = clamp(p.x, -EDGE, EDGE); p.z = clamp(p.z, -EDGE, EDGE); P.emit('edge'); } P.v.set((p.x - ox) / Math.max(dt, 1e-4), this.vy, (p.z - oz) / Math.max(dt, 1e-4)); if (P.v.lengthSq() > 500) P.v.setLength(12);
    const rd = rockDist(p.x, p.y + 1.1, p.z); if (rd < .55) { rockNormal(p.x, p.y + 1.1, p.z, _n); p.addScaledVector(_n, .6 - rd); return this.stop('bump'); } for (const q of P.near.of(P.solids, p.x, p.z)) { const dx = p.x - q.x, dz = p.z - q.z; if (dx > 1.2 || dx < -1.2 || dz > 1.2 || dz < -1.2 || q.off || q.man) continue; const tree = q.y === 0 && !q.b; if ((tree ? lerp(heightAt(q.x, q.z), q.h, .68) : q.y + q.h) < p.y + .2 /* the leaves of a tree only brush past */ || q.y > p.y + 1.8) continue; const l = Math.hypot(dx, dz) || .01; if (l < q.r + .34) { p.x = q.x + dx / l * (q.r + .4); p.z = q.z + dz / l * (q.r + .4); return this.stop('bump'); } }
    const gr = P.floor(p.x, p.y, p.z), w = waterHeight(p.x, p.z); this.pose(dt); P.yaw = this.yaw; P.grounded = false; P.breath = P.breathMax; if (p.y <= gr + .04) { p.y = gr; return this.stop('land'); } if (p.y + .55 < w) return this.stop('water');
    if (up > 1 && (this.fl = (this.fl || 0) - dt) < 0) { this.fl = .09; const a = Math.random() * 6.28, r = 2 + Math.random() * 6; g.fx.add(4, p.x + Math.sin(a) * r, p.y - 2, p.z + Math.cos(a) * r, 0, 4.5, 0, .025, 1.6, [2.6, 2.3, 1.4], .8, { grow: .4 }); }
  }
  pose(dt) { const f = this.open = Math.min(1, this.open + dt * 3.4), e = 1 - Math.pow(1 - f, 3), wob = Math.sin(this.g.t * 1.7) * .03; this.turn = this.bank; const pt = clamp(-this.vy * .045 + this.dive * .22, -.22, .55); this.gq.setFromEuler(_e.set(pt + wob * .5, this.yaw, this.bank + wob, 'YXZ')); this.q.setFromEuler(_e.set(.62 + pt * .8, this.yaw, this.bank * .8 + wob, 'YXZ')); const P = this.g.player, o = this.o; o.quaternion.copy(this.gq); _o.set(0, .98 + 1.36, .20).sub(_n.set(0, .98, 0)).applyQuaternion(this.gq); o.position.set(P.p.x + _o.x, P.p.y + .98 + _o.y, P.p.z + _o.z); o.scale.set(lerp(.12, 1, e), 1, lerp(.7, 1, e)); }
  update(dt) {
    const g = this.g, on = this.on; this.shut = Math.max(0, (this.shut || 0) - dt); this.o.visible = on; if (on || !g.gear.glider || g.player.under) return; const c = g.cam.position; // a shimmer of rising specks marks warm air, once you have wings to use it
    if ((this.sh = (this.sh || 0) - dt) < 0) { this.sh = .16; for (const w of this.warm) { const d = Math.hypot(w.x - c.x, w.z - c.z); if (d > 90) continue; const a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * 8; g.fx.add(4, w.x + Math.sin(a) * r, w.y + 2 + Math.random() * 26, w.z + Math.cos(a) * r, 0, 2.6, 0, .02 + d * .0006, 2.4, [2.2, 1.9, 1.1], .5, { grow: .3 }); } }
  }
  marks() { return this.g.gear.glider ? this.warm.map(w => ({ x: w.x, z: w.z, c: 'rgba(255,240,190,.55)', r: 9 })) : []; }
  clear() { this.o.visible = false; } load() { }
}
