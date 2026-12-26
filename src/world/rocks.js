import * as THREE from 'three';
import { clamp, smooth, lerp } from '../core/globals.js';
import { fbm3, n3 } from '../core/noise.js';
import { heightAt, scan, GROTTO, marks, reefAt } from './height.js';
import { makeMat } from '../core/material.js';
import { GROUND_GLSL } from './ground.js';
// Caves, arches and coral towers are real solid shapes: a distance field is carved, meshed smoothly,
// and the same field is used for collision, so you touch exactly what you see.
const smin = (a, b, k) => { const h = clamp(0.5 + 0.5 * (b - a) / k); return lerp(b, a, h) - k * h * (1 - h); };
const smax = (a, b, k) => -smin(-a, -b, k);
const ell = (x, y, z, rx, ry, rz) => { const k0 = Math.hypot(x / rx, y / ry, z / rz), k1 = Math.hypot(x / (rx * rx), y / (ry * ry), z / (rz * rz)); return k1 > 1e-6 ? k0 * (k0 - 1) / k1 : -Math.min(rx, ry, rz); };
const cap = (px, py, pz, a, b, r, r2 = r) => { const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], x = px - a[0], y = py - a[1], z = pz - a[2]; const h = clamp((x * bx + y * by + z * bz) / (bx * bx + by * by + bz * bz)); return Math.hypot(x - bx * h, y - by * h, z - bz * h) - lerp(r, r2, h); };
export const volumes = [];
class Volume {
  constructor(cx, cy, cz, sx, sy, sz, cell, field) {
    Object.assign(this, { cell, nx: Math.ceil(sx / cell) + 1, ny: Math.ceil(sy / cell) + 1, nz: Math.ceil(sz / cell) + 1 }); this.ox = cx - sx / 2; this.oy = cy - sy / 2; this.oz = cz - sz / 2; this.ex = this.ox + (this.nx - 1) * cell; this.ey = this.oy + (this.ny - 1) * cell; this.ez = this.oz + (this.nz - 1) * cell;
    const { nx, ny, nz } = this, d = this.d = new Float32Array(nx * ny * nz); let k = 0;
    for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) d[k++] = field(this.ox + x * cell - cx, this.oy + y * cell, this.oz + z * cell - cz, this.ox + x * cell, this.oz + z * cell);
  }
  at(x, y, z) { const c = this.cell; x = (x - this.ox) / c; y = (y - this.oy) / c; z = (z - this.oz) / c; if (x < 0 || y < 0 || z < 0 || x >= this.nx - 1 || y >= this.ny - 1 || z >= this.nz - 1) return 1e3; const i = x | 0, j = y | 0, k = z | 0, u = x - i, v = y - j, w = z - k, X = 1, Y = this.nx, Z = this.nx * this.ny, o = i + j * Y + k * Z, d = this.d;
    return lerp(lerp(lerp(d[o], d[o + X], u), lerp(d[o + Y], d[o + X + Y], u), v), lerp(lerp(d[o + Z], d[o + X + Z], u), lerp(d[o + Y + Z], d[o + X + Y + Z], u), v), w); }
  mesh() { // surface nets
    const { nx, ny, nz, d, cell } = this, id = new Int32Array(nx * ny * nz).fill(-1), P = [], I = [], Y = nx, Z = nx * ny; const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
    for (let z = 0; z < nz - 1; z++) for (let y = 0; y < ny - 1; y++) for (let x = 0; x < nx - 1; x++) { const o = x + y * Y + z * Z, v = [d[o], d[o + 1], d[o + Y], d[o + Y + 1], d[o + Z], d[o + Z + 1], d[o + Y + Z], d[o + Y + Z + 1]]; let m = 0; for (let i = 0; i < 8; i++) if (v[i] < 0) m |= 1 << i; if (m === 0 || m === 255) continue; let sx = 0, sy = 0, sz = 0, n = 0;
      for (const [a, b] of E) { if ((v[a] < 0) === (v[b] < 0)) continue; const t = v[a] / (v[a] - v[b]); sx += (a & 1) + t * ((b & 1) - (a & 1)); sy += (a >> 1 & 1) + t * ((b >> 1 & 1) - (a >> 1 & 1)); sz += (a >> 2) + t * ((b >> 2) - (a >> 2)); n++; } id[o] = P.length / 3; P.push(this.ox + (x + sx / n) * cell, this.oy + (y + sy / n) * cell, this.oz + (z + sz / n) * cell); }
    const q = (a, b, c, e, f) => { if (a < 0 || b < 0 || c < 0 || e < 0) return; f ? I.push(a, b, c, b, e, c) : I.push(a, c, b, b, c, e); };
    for (let z = 1; z < nz - 1; z++) for (let y = 1; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) { const o = x + y * Y + z * Z, s = d[o] < 0; if (s !== d[o + 1] < 0) q(id[o - Y - Z], id[o - Z], id[o - Y], id[o], s); if (s !== d[o + Y] < 0) q(id[o - 1 - Z], id[o - Z], id[o - 1], id[o], !s); if (s !== d[o + Z] < 0) q(id[o - 1 - Y], id[o - Y], id[o - 1], id[o], s); }
    const N = new Float32Array(P.length), e = cell * 0.8; for (let i = 0; i < P.length; i += 3) { const x = P[i], y = P[i + 1], z = P[i + 2]; let a = this.at(x + e, y, z) - this.at(x - e, y, z), b = this.at(x, y + e, z) - this.at(x, y - e, z), c = this.at(x, y, z + e) - this.at(x, y, z - e); const l = Math.hypot(a, b, c) || 1; N[i] = a / l; N[i + 1] = b / l; N[i + 2] = c / l; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setIndex(I); return g;
  }
}
export function rockDist(x, y, z) { let m = 1e3; for (const v of volumes) { if (x < v.ox || x > v.ex || z < v.oz || z > v.ez || y < v.oy || y > v.ey) continue; const d = v.at(x, y, z); if (d < m) m = d; } return m; }
export function rockNormal(x, y, z, out) { const e = 0.35; return out.set(rockDist(x + e, y, z) - rockDist(x - e, y, z), rockDist(x, y + e, z) - rockDist(x, y - e, z), rockDist(x, y, z + e) - rockDist(x, y, z - e)).normalize(); }
export function buildRocks(scene) {
  const rough = (x, y, z, a = 1) => fbm3(x * 0.13, y * 0.11, z * 0.13, 3) * 2.6 * a + (1 - Math.abs(n3(x * 0.36, y * 0.30, z * 0.36))) * 0.75 * a + n3(x * 0.9, y * 0.8, z * 0.9) * 0.16 * a;
  const mat = makeMat({ key: 'rock', roughness: .92, rim: .10, paint: 0, fragPars: GROUND_GLSL, albedo: `{ footprint(); float k=smoothstep(.7,-1.4,vWP.y+(texture2D(uNoise,vWP.xz*.2).r-.5)*1.2),dist=length(vWP-uCamPos); vec3 ha=vec3(0.),hb=vec3(0.),r=vec3(0.),f=vec3(0.); if(k<1.) r=rockPaint(vWP,gN,smoothstep(1.2,4.5,vWP.y),ha); if(k>0.) f=reefPaint(vWP,gN,1.,hb); float shade=smoothstep(-.9,.1,gN.y); f=mix(f,mix(S(.46,.20,.34),S(.86,.48,.26),texture2D(uNoise,(vWP.xy+vWP.zy)*.12).g),(1.-shade)*.65);
 float tide=smoothstep(1.3,.5,vWP.y)*(1.-k); r=mix(r,S(.20,.20,.17),tide*.7); diffuseColor.rgb=mix(r,f,k); gN=bend(gN,mix(ha,hb,k)); }` });
  this_mat = mat; const add = (v) => { volumes.push(v); const m = new THREE.Mesh(v.mesh(), mat); m.castShadow = m.receiveShadow = true; m.renderOrder = 4; scene.add(m); v.obj = m; return v; };
  // --- the grotto: an islet with a sunlit cave inside, entered from the reef side ---
  { const { x: gx, z: gz } = GROTTO; const sun = [0.52, 0.80, 0.30];
    add(new Volume(gx, -1, gz, 62, 38, 58, 0.62, (x, y, z, wx, wz) => {
      const r = rough(wx, y, wz); let s = ell(x, y + 4, z, 23, 14.5, 20) - r * .9; s = smin(s, ell(x + 9, y - 5, z + 6, 11, 11, 10) - r, 4); s = smin(s, ell(x - 12, y + 9, z - 10, 13, 9, 10) - r, 4); s = smin(s, ell(x - 6, y - 1, z + 11, 9, 9, 7) - r, 3);
      const rr = r * .42; let c = ell(x - 1, y + 7.6, z, 13.2, 6.6, 11.4) + rr; c = smin(c, cap(x, y, z, [6, -8.4, 6], [27, -8.6, 21], 3.4, 4.4) + rr, 2.5);            // main hall and the way in
      c = smin(c, cap(x, y, z, [-4, -9.2, -7], [-22, -8, -22], 2.5, 3.2) + rr, 2); c = smin(c, cap(x, y, z, [1, -5, 0], [1 + sun[0] * 24, -5 + sun[1] * 24, sun[2] * 24], 3.1, 4.3) + rr * .8, 2.2); // back door, and the hole in the roof
      const hole2 = cap(x, y, z, [-7, -4, 3], [-7 + sun[0] * 26, -4 + sun[1] * 26, 3 + sun[2] * 26], .8, 1.5) + rr * .3; c = Math.min(c, hole2);
      return smax(s, -c, 1.3); }));
    marks.grotto = { x: gx, y: -8, z: gz }; marks.grottoDoor = { x: gx + 29, y: -8.6, z: gz + 22 }; }
  // --- sea arch by the reef edge ---
  { const p = scan(1.26, (x, z, h) => reefAt(x, z) > 26, 180) || { x: 80, z: 250 }; marks.arch = { x: p.x, y: -5, z: p.z };
    add(new Volume(p.x, -4.5, p.z, 44, 37, 30, 0.64, (x, y, z, wx, wz) => { const r = rough(wx, y, wz); let s = cap(x, y, z, [-13, -20, 0], [-10.5, 4, 0], 6.4, 4.6) - r; s = smin(s, cap(x, y, z, [14, -20, 1], [11, 2, 0], 5.6, 4.2) - r, 3); s = smin(s, cap(x, y, z, [-11, 4.6, 0], [11, 3.2, 0], 4.6, 3.9) - r * .8, 3.4); return smax(s, -(ell(x - .5, y + 6, z, 6.6, 8.8, 20) + r * .3), 1.2); })); }
  // --- coral towers with overhangs, places for fish to live ---
  const T = [[1.62, -52, 7, 6.6], [1.42, -34, 5, 5.2], [1.83, -70, 6.5, 6], [1.30, -78, 5.6, 5.4], [2.05, -44, 6, 5.6], [1.55, 30, 8.5, 10.5], [1.80, 24, 7, 8.5], [1.12, -46, 5, 5], [2.32, 22, 8, 9], [0.74, 24, 7.5, 9]];
  marks.towers = []; for (const [a, rd, rad, h] of T) { const p = scan(a, (x, z) => reefAt(x, z) > rd, 150); if (!p) continue; const b = p.y - 1.5, top = Math.min(b + h + 1.5, -1.1), H = top - b; marks.towers.push({ x: p.x, y: p.y, z: p.z, r: rad, top });
    add(new Volume(p.x, b + H / 2, p.z, rad * 2 + 7, H + 5, rad * 2 + 7, 0.5, (x, y, z, wx, wz) => { const t = (y - b) / H, r = rough(wx, y, wz, .62); const w = rad * (0.50 + 0.36 * smooth(.35, .85, t) + .2 * smooth(.25, 0, t)); let s = Math.max(Math.hypot(x, z * 1.12) - w, (y - top) * .9, b - 2 - y) - r; const c = ell(x - 1, y - b - H * .30, z, w * 1.5, H * .15, w * .42) + r * .3; return smax(s, -c, .7); })); }
  return mat;
}
let this_mat; export const rockMat = () => this_mat;
