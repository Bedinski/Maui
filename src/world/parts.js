import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeMat } from '../core/material.js';
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
// Small kit for things built from simple shapes: collect parts with a colour, bake into one mesh.
export class Kit {
  constructor() { this.g = []; }
  add(geo, color, { p = [0, 0, 0], r = [0, 0, 0], s = 1, jitter = 0, q = null } = {}) {
    let g = geo.index ? geo.toNonIndexed() : geo.clone(); const m = new THREE.Matrix4().compose(V(...p), q || new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), Array.isArray(s) ? V(...s) : V(s, s, s)); g.applyMatrix4(m); const c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const k = 1 + (jitter ? (Math.sin(g.attributes.position.getX(i) * 7 + g.attributes.position.getY(i) * 11 + g.attributes.position.getZ(i) * 5) * jitter) : 0); a[i * 3] = c.r * k; a[i * 3 + 1] = c.g * k; a[i * 3 + 2] = c.b * k; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(k)) g.deleteAttribute(k); this.g.push(g); return this;
  }
  box(w, h, d, color, o, bevel = .02) { return this.add(rbox(w, h, d, bevel), color, o); }
  pole(a, b, r0, r1, color, seg = 7, jitter = .06) { const A = V(...a), B = V(...b), d = B.clone().sub(A), L = d.length(); const g = new THREE.CylinderGeometry(r1, r0, L, seg, 3); const pos = g.attributes.position; for (let i = 0; i < pos.count; i++) { const y = pos.getY(i); pos.setX(i, pos.getX(i) + Math.sin(y * 3.1 + a[0] * 9) * r0 * .35); pos.setZ(i, pos.getZ(i) + Math.cos(y * 2.7 + a[2] * 7) * r0 * .35); } g.computeVertexNormals(); return this.add(g, color, { p: A.add(B).multiplyScalar(.5).toArray(), q: new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()), jitter }); }
  lash(p, r = .05, color = '#cdb27c', q = null) { for (let i = -1; i < 2; i++) this.add(new THREE.TorusGeometry(r, .009, 4, 10), color, { p: [p[0], p[1] + i * .018, p[2]], r: [Math.PI / 2 + i * .18, 0, i * .12], q }); return this; }
  geo() { return mergeGeometries(this.g, false); }
  mesh(mat = kitMat()) { const m = new THREE.Mesh(this.geo(), mat); m.castShadow = m.receiveShadow = true; return m; }
}
// several small meshes that share a material become one, so they cost one draw call
export function fuse(group, keep = []) {
  const by = new Map(); group.updateMatrixWorld(true); const inv = new THREE.Matrix4().copy(group.matrixWorld).invert(), all = []; group.traverse(m => { if (m.isMesh && !keep.includes(m)) all.push(m); });
  for (const m of all) { let g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone(); for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k); g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld)); by.has(m.material) ? by.get(m.material).push(g) : by.set(m.material, [g]); m.removeFromParent(); }
  for (const [mat, L] of by) { const m = new THREE.Mesh(mergeGeometries(L, false), mat); m.castShadow = true; m.frustumCulled = false; group.add(m); } return group;
}
// one material for single objects and one for repeated ones: sharing it would make the renderer recheck the shader on every draw
const _km = []; export const kitMat = (many = 0) => _km[many] || (_km[many] = makeMat({ key: 'kit', vertexColors: true, roughness: .75, rim: .22, paint: .22, side: THREE.DoubleSide }));
export function rbox(w, h, d, b = .02) { b = Math.min(b, w * .45, h * .45, d * .45); const s = new THREE.Shape(), x = w / 2 - b, y = h / 2 - b; s.moveTo(-x, -y - b); s.lineTo(x, -y - b); s.quadraticCurveTo(x + b, -y - b, x + b, -y); s.lineTo(x + b, y); s.quadraticCurveTo(x + b, y + b, x, y + b); s.lineTo(-x, y + b); s.quadraticCurveTo(-x - b, y + b, -x - b, y); s.lineTo(-x - b, -y); s.quadraticCurveTo(-x - b, -y - b, -x, -y - b); const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(d - b * 2, .001), bevelEnabled: true, bevelSize: b * .5, bevelThickness: b, bevelSegments: 1, curveSegments: 2 }); g.translate(0, 0, -(d - b * 2) / 2); return g; }
export const tube = (pts, r, seg = 20, rs = 6) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => V(...p))), seg, r, rs);
