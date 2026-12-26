import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { fromStandard, bindDepth } from '../core/material.js';
import { quality } from '../core/globals.js';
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
// Draws many copies, picking the detailed version near the camera and the light one far away.
export class Scatter {
  constructor(scene, near, far, mat, items, { d0 = 40, d1 = 220, shadow = true, farShadow = false, color = null } = {}) {
    this.items = items; this.d0 = d0 < 900 ? d0 * quality.near : d0; this.d1 = d1 < 900 ? d1 * quality.far : d1; const mk = (geo, n, sh) => { const m = new THREE.InstancedMesh(geo, mat, Math.max(1, n)); m.frustumCulled = false; m.castShadow = sh; m.receiveShadow = true; bindDepth(m); if (items.length && items[0].c) m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, n) * 3), 3); m.count = 0; scene.add(m); return m; };
    this.a = mk(near, items.length, shadow); this.b = far ? mk(far, items.length, farShadow) : null; this.pos = new THREE.Vector3(1e9, 0, 0); this.sph = new THREE.Sphere();
  }
  update(cam, fr) {
    let na = 0, nb = 0; const A = this.a.instanceMatrix.array, B = this.b?.instanceMatrix.array, ca = this.a.instanceColor?.array, cb = this.b?.instanceColor?.array, c = cam.position, d0 = this.d0 * this.d0, lean = quality.lean, d1 = this.d1 * this.d1 * (lean && this.d1 < 900 ? .5 : 1); let ix = 0; const thin = this.jungle && quality.lite ? (lean ? 2500 : 9000) : 1e12;
    for (const it of this.items) { ix++; if (it.hide) continue; const e = it.m.elements, dx = e[12] - c.x, dy = e[13] - c.y, dz = e[14] - c.z, d = dx * dx + dy * dy + dz * dz; if (d > d1) continue; if (d > thin && (ix & 1)) continue; if (d > 900) { this.sph.center.set(e[12], e[13] + (it.r || 1) * .6, e[14]); this.sph.radius = (it.r || 1) * 1.8 + (d < 3600 ? 6 : 0); if (!fr.intersectsSphere(this.sph)) continue; }
      if (d < d0 || !B) { A.set(e, na * 16); if (ca) { ca[na * 3] = it.c.r; ca[na * 3 + 1] = it.c.g; ca[na * 3 + 2] = it.c.b; } na++; } else { B.set(e, nb * 16); if (cb) { cb[nb * 3] = it.c.r; cb[nb * 3 + 1] = it.c.g; cb[nb * 3 + 2] = it.c.b; } nb++; } }
    const up = (m, n) => { m.count = n; m.visible = n > 0; m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, n * 16); m.instanceMatrix.needsUpdate = true; if (m.instanceColor) { m.instanceColor.clearUpdateRanges(); m.instanceColor.addUpdateRange(0, n * 3); m.instanceColor.needsUpdate = true; } }; up(this.a, na); if (this.b) up(this.b, nb);
  }
}
const _e = new THREE.Euler(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
export function place(x, y, z, yaw, s, n = null, tilt = 1, sy = 1) { _q.setFromAxisAngle(UP, yaw); if (n) { _q2.setFromUnitVectors(UP, _p.copy(UP).lerp(n, tilt).normalize()); _q.premultiply(_q2); } return new THREE.Matrix4().compose(_p.set(x, y, z), _q, _s.set(s, s * sy, s)); }
