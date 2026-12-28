import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { fromStandard, bindDepth } from '../core/material.js';
import { U, quality } from '../core/globals.js';
import { normalAt } from './height.js';
const L = new GLTFLoader(), cache = new Map();
export const loadGLB = (n) => { if (!cache.has(n)) cache.set(n, L.loadAsync(`./models/${quality.lite && !n.endsWith('_far') ? 'lite/' : ''}${n}.glb`)); return cache.get(n); };
const merge = (g) => { let out = null; g.scene.updateMatrixWorld(true); g.scene.traverse(o => { if (o.isMesh && !out) { const geo = o.geometry.clone(); for (const k of Object.keys(geo.attributes)) { const a = geo.attributes[k]; if (!(a.array instanceof Float32Array) || a.isInterleavedBufferAttribute) { const n = a.itemSize, f = new Float32Array(a.count * n); for (let i = 0; i < a.count; i++) for (let j = 0; j < n; j++) f[i * n + j] = a.getComponent(i, j); geo.setAttribute(k, new THREE.BufferAttribute(f, n)); } } geo.applyMatrix4(o.matrixWorld); out = { geo, mat: o.material }; } }); return out; };
// one model, near and far versions, resting on its base
export async function model(name, { opts = {}, center = true, far = true } = {}) {
  const [a, b] = await Promise.all([loadGLB(name), far ? loadGLB(name + '_far') : null]); const n = merge(a), f = b ? merge(b) : null; n.geo.computeBoundingBox(); const bb = n.geo.boundingBox, off = [-(bb.min.x + bb.max.x) / 2, -bb.min.y, -(bb.min.z + bb.max.z) / 2]; if (center) { n.geo.translate(...off); f?.geo.translate(...off); }
  n.geo.computeBoundingBox(); n.geo.computeBoundingSphere(); const mat = fromStandard(n.mat, { side: THREE.DoubleSide, key: 'glb' + name + JSON.stringify(opts).length, ...opts }); if (mat.normalMap) mat.normalScale.set(.9, .9);
  return { name, geo: n.geo, far: f?.geo || n.geo, mat, size: n.geo.boundingBox.getSize(new THREE.Vector3()) };
}
export function solo(m, scale = 1) { const o = new THREE.Mesh(m.geo, m.mat); o.scale.setScalar(scale); o.castShadow = o.receiveShadow = true; return bindDepth(o); }
// What the camera sees, checked once per frame. Lists of plants, rocks and ground are only rebuilt when it has
// moved or turned enough to matter; every test leaves that much room at the edges.
let order = 0;
export const view = { n: 0, now: true, reach: 8, ax: 0, az: 0, sx: new THREE.Vector3(1, 0, 0), sy: new THREE.Vector3(0, 0, 1), l: new THREE.Vector3(), p: new THREE.Vector3(1e9, 0, 0), d: new THREE.Vector3(), fov: 0, key: '', deep: false, wet: 1e9 };
const _d = new THREE.Vector3(), minor = [];
export function look(cam) {
  const c = cam.position, key = quality.level + '|' + quality.lean + '|' + cam.aspect + '|' + (c.y < -1.2); cam.getWorldDirection(_d); view.now = view.l.dot(_d) < .9998; view.l.copy(_d); // turning quickly: no time to take turns
  if (key === view.key && view.p.distanceToSquared(c) < 2 && view.d.dot(_d) > .9945 && Math.abs(cam.fov - view.fov) < 1.5) return;
  if (key !== view.key || view.p.distanceToSquared(c) > 60) view.now = true; view.n++; { const s = U.uSunDir.value; view.reach = Math.min(3, Math.hypot(s.x, s.z) / Math.max(s.y, .1)); view.sx.set(0, 1, 0).cross(s).normalize(); view.sy.crossVectors(s, view.sx); const l = Math.hypot(_d.x, _d.z) || 1; view.ax = _d.x / l * 26; view.az = _d.z / l * 26; } view.key = key; view.p.copy(c); view.d.copy(_d); view.fov = cam.fov; view.deep = c.y < -1.2; view.wet = c.y > .15 ? Math.max(42, 26 + c.y * 11) : 1e9; // from above, the sea bed only shows close by
  for (const o of minor) { const d = o.p.distanceTo(c), on = d < o.r && !(view.deep && o.p.y > .3); if (on !== o.on) { o.on = on; for (const m of o.m) m.layers.mask = on ? 1 : 0; } }
}
// single objects that are not worth drawing from far away
export function small(o, r) { o.updateMatrixWorld(true); const m = []; o.traverse(k => { if (k.isMesh) m.push(k); }); minor.push({ m, p: o.getWorldPosition(new THREE.Vector3()), r: r * (quality.lite ? .62 : 1), on: true }); return o; }
// Draws many copies, picking the detailed version near the camera and the light one far away.
export class Scatter {
  constructor(scene, near, far, mat, items, { d0 = 40, d1 = 220, shadow = true, farShadow = !quality.lite, cast = null, last = null, d2 = 95, color = null } = {}) {
    mat.userData.depth ||= mat.userData.mkDepth?.(); this.turn = order++ & 3; this.late = 0;
    this.items = items; this.d0 = d0 < 900 ? d0 * quality.near : d0; this.d1 = d1 < 900 ? d1 * quality.far : d1; const mk = (geo, n, sh) => { const m = new THREE.InstancedMesh(geo, mat, Math.max(1, n)); m.frustumCulled = false; m.castShadow = sh; m.receiveShadow = true; bindDepth(m); if (items.length && items[0].c) m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, n) * 3), 3); m.count = 0; scene.add(m); return m; };
    this.a = mk(near, items.length, shadow); this.b = far ? mk(far, items.length, farShadow) : null; this.d2 = d2; this.c = last && far ? mk(last, items.length, false) : null; if (cast) { /* a simpler shape throws the shadow */ this.a.castShadow = false; if (this.b) this.b.castShadow = false; const s = this.s = mk(cast, items.length, true); s.receiveShadow = false; s.onBeforeShadow = () => { s.count = this.ns; }; s.onBeforeRender = () => { s.count = 0; }; this.ns = 0; } this.sph = new THREE.Sphere(); this.seen = -1; this.gone = 0; let lo = 1e9, hi = -1e9; for (const i of items) { const y = i.m.elements[13]; lo = Math.min(lo, y); hi = Math.max(hi, y); } this.dry = lo > .15; this.wet = hi < -.6;
  }
  hide() { this.a.visible = false; if (this.c) this.c.visible = false; if (this.s) this.s.visible = false; if (this.b) this.b.visible = false; this.seen = -1; }
  update(cam, fr) {
    let gone = 0; if (this.picked) for (const it of this.items) if (it.hide) gone++; if (gone === this.gone && (this.seen === view.n || (!view.now && this.seen >= 0 && this.late++ < this.turn))) return; /* the lists take turns, one frame each */ this.late = 0; this.seen = view.n; this.gone = gone; if (this.dry && view.deep) { this.a.visible = false; if (this.b) this.b.visible = false; if (this.s) this.s.visible = false; if (this.c) this.c.visible = false; return; }
    let na = 0, nb = 0, nc = 0, ns = 0, ix = 0; const Z = this.c?.instanceMatrix.array, D2 = this.d2 * (quality.level < 1 ? .7 : 1), d2a = (D2 * .88 - 3) ** 2, d2b = (D2 * 1.12 + 3) ** 2, mid = (D2 * .7) ** 2; const S = this.s?.instanceMatrix.array, X = view.sx, Y = view.sy; const thin = this.jungle && quality.lite ? (quality.lean ? 2500 : 9000) : 1e12; const A = this.a.instanceMatrix.array, B = this.b?.instanceMatrix.array, ca = this.a.instanceColor?.array, cb = this.b?.instanceColor?.array, c = cam.position, dk = quality.lite ? 1 : [.6, .8, 1][quality.level], lean = quality.lean, far = this.wet ? Math.min(this.d1, view.wet) : this.d1, d1 = far * far * (lean && this.d1 < 900 ? .5 : 1), D0 = B ? this.d0 * dk : 0, D1 = far < 900 ? Math.sqrt(d1) : 0, nearTo = B ? (D0 * 1.12 + 2) ** 2 : 1e12, farFrom = Math.max(0, D0 * .88 - 2) ** 2, thinD = Math.sqrt(thin); 
    for (const it of this.items) { ix++; if (it.hide) continue; const e = it.m.elements, dx = e[12] - c.x, dy = e[13] - c.y, dz = e[14] - c.z, d = dx * dx + dy * dy + dz * dz; if (d > d1) continue; if (d > thin && (ix & 1)) continue; if (d > 900) { this.sph.center.set(e[12], e[13] + (it.r || 1) * .6, e[14]); this.sph.radius = (it.r || 1) * (1.8 + (d < 9000 ? view.reach : 0)) + 2.5 + Math.sqrt(d) * .17; /* room for a turn, and for the shadow it throws into view */ if (!fr.intersectsSphere(this.sph)) continue; }
      if (S && d < 4e4) { const ox = dx - view.ax, oz = dz - view.az, m = 62 + (it.r || 1) + 4; if (Math.abs(ox * X.x + dy * X.y + oz * X.z) < m && Math.abs(ox * Y.x + dy * Y.y + oz * Y.z) < m) S.set(e, ns++ * 16); }
      const end = thin < 1e12 && (ix & 1) ? thinD : D1; if (d < nearTo) { A.set(e, na * 16); A[na * 16 + 3] = D0; A[na * 16 + 7] = end; if (ca) { ca[na * 3] = it.c.r; ca[na * 3 + 1] = it.c.g; ca[na * 3 + 2] = it.c.b; } na++; } if (Z && d > d2a) { Z.set(e, nc * 16); Z[nc * 16 + 3] = -D2; Z[nc * 16 + 7] = end; nc++; } if (B && d > farFrom && !(Z && d > d2b)) { B.set(e, nb * 16); B[nb * 16 + 3] = Z && d > mid ? D2 : -D0; /* past its first hand-over it starts on the second */ B[nb * 16 + 7] = end; if (cb) { cb[nb * 3] = it.c.r; cb[nb * 3 + 1] = it.c.g; cb[nb * 3 + 2] = it.c.b; } nb++; } }
    const up = (m, n) => { m.count = n; m.visible = n > 0; m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, n * 16); m.instanceMatrix.needsUpdate = true; if (m.instanceColor) { m.instanceColor.clearUpdateRanges(); m.instanceColor.addUpdateRange(0, n * 3); m.instanceColor.needsUpdate = true; } }; up(this.a, na); if (this.b) up(this.b, nb); if (Z) up(this.c, nc); if (S) { up(this.s, ns); this.ns = ns; }
  }
}
const _e = new THREE.Euler(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
export function place(x, y, z, yaw, s, n = null, tilt = 1, sy = 1) { _q.setFromAxisAngle(UP, yaw); if (n) { _q2.setFromUnitVectors(UP, _p.copy(UP).lerp(n, tilt).normalize()); _q.premultiply(_q2); } return new THREE.Matrix4().compose(_p.set(x, y, z), _q, _s.set(s, s * sy, s)); }
// puts a camp piece on its feet: upright, or lying along the ground if it is a mat or a path
export function stand(o, x, z, yaw, flat) { _q.setFromAxisAngle(UP, yaw); if (flat) _q.premultiply(_q2.setFromUnitVectors(UP, normalAt(x, z, _p))); o.quaternion.copy(_q); }
