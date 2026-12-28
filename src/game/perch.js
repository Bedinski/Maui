import * as THREE from 'three';
import { damp, dampAngle, smooth } from '../core/globals.js';
import { heightAt } from '../world/height.js';
import { rockDist } from '../world/rocks.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), UP = V(0, 1, 0), STOOL = .475, TOP = .61, HIP = .31, OUT = 1.12;
// The log seats: you take the stool nearest to you and look outwards, for as long as you like.
export class Perch {
  constructor(g) { this.g = g; this.still = true; this.q = Q(); this.qa = Q(); this.qb = Q(); this.seat = V(); this.from = V(); this.off = V(); this.yaw = 0; this.t = 0; this.up = false; this.out = { p: V(), r: 9, label: 'Stand up', ok: () => true, act: () => this.leave() }; }
  get on() { return this.g.player.ride === this; }
  get quiet() { return this.up || this.long > 4; } // after a moment nothing stands between you and the view
  sit(b) {
    const g = this.g, P = g.player; b.o.updateWorldMatrix(true, false); let m = 1e9; for (const x of [-STOOL, STOOL]) for (const z of [-STOOL, STOOL]) { const p = b.o.localToWorld(V(x, TOP, z)), d = Math.hypot(p.x - P.p.x, p.z - P.p.z); if (d < m) { m = d; this.seat.copy(p); } }
    this.b = b; this.yaw = Math.atan2(this.seat.x - b.x, this.seat.z - b.z); this.seat.y -= HIP; const x = b.x + Math.sin(this.yaw) * OUT, z = b.z + Math.cos(this.yaw) * OUT, h = heightAt(x, z), free = Math.abs(h - P.p.y) < .8 && rockDist(x, h + .8, z) > .4 && !P.solids.some(s => !s.off && !s.flat && s.b !== b && Math.hypot(s.x - x, s.z - z) < s.r + .3); if (free) this.off.set(x, h, z); else this.off.copy(P.p); // you get up in front of the stool, or back where you came from
    P.stow(); P.ride = this; P.v.set(0, 0, 0); this.move(P, false); this.swing = 1.6; this.long = 0; this.free = false; g.audio.play('step', ['sand', 2]);
  }
  move(P, up) { this.up = up; this.t = 0; this.from.copy(P.p); this.qa.copy(P.face); this.qb.setFromAxisAngle(UP, this.yaw); }
  leave(now) { const P = this.g.player; if (!this.on) return; if (now) { P.p.copy(this.off); return this.done(); } if (this.up) return; this.g.did('perch'); this.move(P, true); }
  done() { const P = this.g.player; P.ride = null; P.v.set(0, 0, 0); P.grounded = true; P.yaw = this.yaw; this.b = null; }
  step(dt, i) { // called by the player instead of walking
    const g = this.g, P = g.player; if (!g.built.includes(this.b)) return this.leave(true); this.t = Math.min(1, this.t + dt / .55); this.long += dt; const k = smooth(0, 1, this.t); P.p.lerpVectors(this.from, this.up ? this.off : this.seat, k); this.q.slerpQuaternions(this.qa, this.qb, k); P.yaw = this.yaw; P.v.set(0, 0, 0); P.grounded = true; P.breath = P.breathMax; this.out.p.set(P.p.x, P.p.y + 1.15, P.p.z);
    if (this.swing > 0) { this.swing -= dt; if (Math.abs(i.lx) + Math.abs(i.ly) > .004) this.swing = 0; P.camYaw = dampAngle(P.camYaw, this.yaw + Math.PI, 3.4, dt); P.camPitch = damp(P.camPitch, -.10, 3, dt); } // the camera comes round to see what you see, unless you are looking yourself
    if (this.up) { if (this.t >= 1) this.done(); return; } const push = P.canMove ? Math.hypot(i.x, i.y) : 0; if (push < .2) this.free = true; if (this.t >= 1 && P.canMove && (i.jump || this.free && push > .4)) this.leave();
  }
  reset() { if (this.on) this.g.player.ride = null; this.b = null; }
}
