import * as THREE from 'three';
import { U, clamp, lerp, smooth, quality } from '../core/globals.js';
import { n2, fbm, ridged } from '../core/noise.js';
export const N = 1024, H = 512;
export const heights = new Float32Array(N * N), shore = new Float32Array(N * N), expo = new Float32Array(N * N), reefD = new Float32Array(N * N);
export const splat = new Uint8Array(N * N * 4);       // grass, rock, clearing, reef
export const canopy = new Float32Array(N * N);
const bil = (a, x, z) => { x += H; z += H; if (x < 0) x = 0; if (z < 0) z = 0; if (x > N - 1.001) x = N - 1.001; if (z > N - 1.001) z = N - 1.001; const i = x | 0, j = z | 0, u = x - i, v = z - j, k = j * N + i; return (a[k] * (1 - u) + a[k + 1] * u) * (1 - v) + (a[k + N] * (1 - u) + a[k + N + 1] * u) * v; };
export const heightAt = (x, z) => bil(heights, x, z);
export const shoreAt = (x, z) => bil(shore, x, z);
export const expoAt = (x, z) => bil(expo, x, z);
export const reefAt = (x, z) => bil(reefD, x, z);
export const splatAt = (x, z, c) => splat[(clamp(Math.round(z + H), 0, N - 1) * N + clamp(Math.round(x + H), 0, N - 1)) * 4 + c] / 255;
export function normalAt(x, z, out = new THREE.Vector3()) { const e = 0.7; return out.set(heightAt(x - e, z) - heightAt(x + e, z), 2 * e, heightAt(x, z - e) - heightAt(x, z + e)).normalize(); }
export const slopeAt = (x, z) => 1 - normalAt(x, z, _n).y; const _n = new THREE.Vector3();

export const POOL = { x: -34, z: -2, y: 8.2, r: 9.5, lip: 46 };
export const GROTTO = { x: -214, z: 74 };
export const LEDGE = { x: -250, z: 254, y: -28 };   // a shelf cut into the outer slope, far down
export const marks = {};     // named places, filled once the ground exists
const spine = [[-128, -88, 62], [-84, -112, 108], [-30, -104, 150], [22, -112, 132], [70, -88, 104], [116, -62, 58]];
function mountain(x, z) {
  let bd = 1e9, bh = 0, bu = 0, len = 0;
  for (let i = 0; i < spine.length - 1; i++) {
    const [ax, az, ah] = spine[i], [bx, bz, bhh] = spine[i + 1]; const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz);
    const t = clamp(((x - ax) * dx + (z - az) * dz) / (L * L)); const px = ax + dx * t, pz = az + dz * t; const d = Math.hypot(x - px, z - pz);
    if (d < bd) { bd = d; bh = lerp(ah, bhh, t); bu = len + t * L; } len += L;
  }
  const W = 104, q = clamp(bd / W); if (q >= 1) return 0;
  const peak = 0.80 + 0.30 * ridged(bu * 0.021, 3.3, 2);
  // knife-edged buttresses running down from the crest
  const u = bu + n2(x * 0.02, z * 0.02) * 16, side = z < -95 ? 40 : 0;
  const fl = Math.abs(((u * 0.052 + side + n2(u * 0.03, bd * 0.02) * 0.5) % 1 + 1) % 1 - 0.5) * 2;
  const fl2 = Math.abs(((u * 0.143 + n2(u * 0.05, bd * 0.04 + 9) * 0.9) % 1 + 1) % 1 - 0.5) * 2;
  const mid = smooth(0.02, 0.35, q) * smooth(1, 0.62, q);
  let h = bh * peak * Math.pow(1 - q, 1.55);
  h *= 1 - mid * (0.46 * (1 - Math.pow(fl, 0.8)) + 0.17 * (1 - fl2));
  return h + fbm(x * 0.05, z * 0.05, 3) * 4 * mid;
}
export function buildHeights() {
  const south = Math.PI / 2;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = i - H, z = j - H, k = j * N + i; const r = Math.hypot(x, z), a = Math.atan2(z, x), ca = Math.cos(a), sa = Math.sin(a);
    if (r > 430) { heights[k] = -52 + n2(x * 0.02, z * 0.02) * 3; reefD[k] = r - 285; expo[k] = 1; continue; }
    const da = Math.atan2(Math.sin(a - south), Math.cos(a - south));
    let R = 158 + 20 * fbm(ca * 1.25 + 4, sa * 1.25, 3) + 5 * n2(x * 0.035, z * 0.035) - 14 * Math.exp(-(da * da) / 0.16) + 13 * Math.exp(-((da - 0.75) ** 2) / 0.03) + 10 * Math.exp(-((da + 0.8) ** 2) / 0.04);
    const s = r - R;                                                    // metres offshore (negative on land)
    const Lw = 62 + 66 * Math.exp(-(da * da) / 0.9) + 9 * n2(ca * 3.1, sa * 3.1) - 26 * smooth(-0.4, -0.95, sa);
    const rd = s - Lw + 6 * n2(x * 0.045 + 3, z * 0.045); reefD[k] = rd;
    let h;
    if (s <= 0) {
      const d = -s; h = d < 22 ? d * 0.068 : 1.5 + (d - 22) * 0.055; h += smooth(10, 40, d) * (1.6 + 1.6 * fbm(x * 0.021, z * 0.021, 3)) + smooth(6, 20, d) * 0.25 * n2(x * 0.11, z * 0.11);
      const m = mountain(x, z); const kk = 7 * smooth(0.5, 22, m) + 0.01; const t = clamp(0.5 + 0.5 * (m - h) / kk); h = lerp(h, m, t) + kk * t * (1 - t);
      const px = x - POOL.x, pz = z - POOL.z, pd = Math.hypot(px, pz) + n2(x * 0.11, z * 0.11) * 2.2;      // waterfall bowl
      const north = smooth(6, -5, pz - Math.abs(px) * 0.16); const mask = smooth(62, 34, pd);
      const wall = POOL.y + 0.5 + (POOL.lip - POOL.y) * smooth(12.5, 19.5, pd) * north + ridged(x * 0.09, z * 0.09, 2) * 3 * smooth(13, 18, pd) * north;
      h = lerp(h, pd > 22 ? Math.max(h, north > 0.3 ? wall : 0) : lerp(h, wall, smooth(24, 14, pd)), mask);
      if (pd < POOL.r + 2) h = lerp(h, POOL.y - 0.62, smooth(POOL.r + 2, POOL.r - 2, pd));
    } else {
      const patch = fbm(x * 0.028 + 7, z * 0.028, 3), hole = smooth(0.04, 0.42, fbm(x * 0.017 - 5, z * 0.017 + 3, 2));
      let lag = -(s < 9 ? s * 0.085 : 0.765 + (s - 9) * 0.085); lag = Math.max(lag, -3.9 - 1.5 * patch - 5.6 * hole * smooth(18, 45, s));
      const crest = Math.exp(-((rd + 3) ** 2) / 170); h = lerp(lag, -1.05 + 0.35 * n2(x * 0.09, z * 0.09), smooth(8, 30, s) * crest);
      if (rd > 0) {
        const gro = Math.sin(a * 46 + n2(x * 0.02, z * 0.02) * 3); const sp = gro * 1.9 * smooth(3, 14, rd) * smooth(48, 22, rd);
        let o = -1.05 - smooth(0, 30, rd) * 7 - smooth(24, 42, rd) * 7.5 - smooth(42, 96, rd) * 4 - smooth(92, 128, rd) * 24 - smooth(120, 230, rd) * 10;
        o += sp + fbm(x * 0.05, z * 0.05, 3) * 1.8 * smooth(6, 30, rd); h = Math.min(h, o);
      }
      const pa = Math.atan2(Math.sin(a - 1.02), Math.cos(a - 1.02)) * r + 8 * n2(r * 0.03, 2);                // the pass through the reef
      const ch = smooth(17, 7, Math.abs(pa)) * smooth(22, 50, s); h = lerp(h, Math.min(h, -8.2 - smooth(0, 60, rd) * 9), ch);
      const gd = Math.hypot(x - GROTTO.x, z - GROTTO.z); h = lerp(h, Math.min(h, -12.5 + n2(x * 0.07, z * 0.07)), smooth(44, 26, gd));
      h += 0.22 * n2(x * 0.16, z * 0.16) * smooth(2, 12, s) + 0.07 * n2(x * 0.4, z * 0.4) * smooth(4, 12, s);
    }
    { const l = Math.hypot(x - LEDGE.x, z - LEDGE.z) + n2(x * 0.09, z * 0.09) * 3; if (l < 22) h = lerp(h, LEDGE.y + 0.4 * n2(x * 0.16, z * 0.16), smooth(21, 12, l)); }
    h = lerp(h, -52, smooth(380, 428, r)); heights[k] = h;
    expo[k] = lerp(0.13, 1, smooth(-26, 26, rd)) * smooth(0.0, 2.2, -h) * (s > 0 ? 1 : 0);
  }
  distance(); surface();
}
function distance() { // exact distance to the shoreline on both sides
  const INF = 1e12, run = (inside) => {
    const g = new Float64Array(N * N), f = new Float64Array(N), v = new Int32Array(N), z = new Float64Array(N + 1), d = new Float64Array(N);
    for (let i = 0; i < N * N; i++) g[i] = (heights[i] > 0) === inside ? INF : 0;
    const one = () => { let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF; for (let q = 1; q < N; q++) { let s; do { const p = v[k]; s = ((f[q] + q * q) - (f[p] + p * p)) / (2 * q - 2 * p); } while (s <= z[k] && --k > -1); k++; v[k] = q; z[k] = s; z[k + 1] = INF; } k = 0; for (let q = 0; q < N; q++) { while (z[k + 1] < q) k++; d[q] = (q - v[k]) ** 2 + f[v[k]]; } };
    for (let x = 0; x < N; x++) { for (let y = 0; y < N; y++) f[y] = g[y * N + x]; one(); for (let y = 0; y < N; y++) g[y * N + x] = d[y]; }
    for (let y = 0; y < N; y++) { for (let x = 0; x < N; x++) f[x] = g[y * N + x]; one(); for (let x = 0; x < N; x++) g[y * N + x] = d[x]; }
    return g;
  };
  const w = run(false), l = run(true);
  for (let i = 0; i < N * N; i++) shore[i] = heights[i] > 0 ? -Math.sqrt(l[i]) : Math.sqrt(w[i]);
  const t = new Float32Array(N * N);
  for (let p = 0; p < 3; p++) { for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) { const k = y * N + x; t[k] = (shore[k] * 4 + (shore[k - 1] + shore[k + 1] + shore[k - N] + shore[k + N]) * 2 + shore[k - N - 1] + shore[k - N + 1] + shore[k + N - 1] + shore[k + N + 1]) / 16; } for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) shore[y * N + x] = t[y * N + x]; }
}
function surface() {
  // hollows and ridges, from the height against its surroundings at two sizes; only the island needs it
  const cav = new Float32Array(N * N).fill(.5); { const A = 300, B = 724, w = B - A, box = (R) => { const a = new Float32Array(w * w), b = new Float32Array(w * w), q = 1 / (2 * R + 1), cl = v => v < 0 ? 0 : v > w - 1 ? w - 1 : v; for (let j = 0; j < w; j++) { let s = 0; const o = (j + A) * N + A; for (let i = -R; i <= R; i++) s += heights[o + cl(i)]; for (let i = 0; i < w; i++) { a[j * w + i] = s * q; s += heights[o + cl(i + R + 1)] - heights[o + cl(i - R)]; } } for (let i = 0; i < w; i++) { let s = 0; for (let j = -R; j <= R; j++) s += a[cl(j) * w + i]; for (let j = 0; j < w; j++) { b[j * w + i] = s * q; s += a[cl(j + R + 1) * w + i] - a[cl(j - R) * w + i]; } } return b; }; const s = box(3), l = box(11); for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) { const k = (j + A) * N + i + A, h = heights[k], q = j * w + i; cav[k] = clamp(.5 + (h - s[q]) * .20 + (h - l[q]) * .055); } }
  const surf = new Float32Array(N * N * 4), ht = new Float32Array(N * N * 4);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const k = j * N + i, x = i - H, z = j - H, h = heights[k]; const l = heights[k - (i > 0 ? 1 : 0)], r = heights[k + (i < N - 1 ? 1 : 0)], u = heights[k - (j > 0 ? N : 0)], d = heights[k + (j < N - 1 ? N : 0)];
    let nx = l - r, nz = u - d; const L = Math.hypot(nx, 2, nz); nx /= L; nz /= L; const ny = 2 / L; const s = -shore[k];
    let grass = 0, rock = 0, reef = 0, can = 0;
    if (h > 0) {
      grass = smooth(1.55, 2.6, h + 0.8 * n2(x * 0.08, z * 0.08)); rock = smooth(0.70, 0.50, ny + 0.10 * n2(x * 0.06, z * 0.06)) * smooth(2, 6, h);
      const pd = Math.hypot(x - POOL.x, z - POOL.z); can = grass * (1 - rock * 0.85) * smooth(-0.32, 0.12, fbm(x * 0.03, z * 0.03, 2) + smooth(16, 50, s) * 0.45) * smooth(13, 24, pd) * smooth(118, 80, h);
      if (pd < POOL.r + 5 && h < POOL.y + 3) { rock = Math.max(rock, 0.5); grass *= 0.4; }
    } else {
      const rd = reefD[k]; reef = clamp(smooth(20, 2, Math.abs(rd + 2)) + smooth(0.0, 0.42, fbm(x * 0.045 + 11, z * 0.045, 3)) * smooth(6, 26, -s) * 0.95 + smooth(0, 10, rd) * smooth(96, 60, rd) * smooth(-0.35, 0.15, fbm(x * 0.04, z * 0.04 + 8, 2)));
      const sand = Math.sin(Math.atan2(z, x) * 46 + n2(x * 0.02, z * 0.02) * 3); if (rd > 4 && rd < 60) reef *= smooth(-0.75, -0.2, sand);
      const pa = Math.abs(Math.atan2(Math.sin(Math.atan2(z, x) - 1.02), Math.cos(Math.atan2(z, x) - 1.02)) * Math.hypot(x, z)); reef *= smooth(5, 13, pa); rock = 0;
    }
    canopy[k] = can; const o = k * 4; splat[o] = grass * 255; splat[o + 1] = rock * 255; splat[o + 2] = 0; splat[o + 3] = reef * 255;
    surf[o] = nx; surf[o + 1] = nz; surf[o + 2] = can; surf[o + 3] = cav[k]; ht[o] = h; ht[o + 1] = shore[k]; ht[o + 2] = expo[k]; ht[o + 3] = reefD[k];
  }
  // soften the canopy map so the ground darkens gently under trees
  const mk = (data, type, fmt = THREE.RGBAFormat) => { if (quality.half && type === THREE.FloatType) { const f = THREE.DataUtils.toHalfFloat, h = new Uint16Array(data.length); for (let i = 0; i < h.length; i++) h[i] = f(data[i]); data = h; type = THREE.HalfFloatType; } const t = new THREE.DataTexture(data, N, N, fmt, type); t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.needsUpdate = true; return t; };
  U.uHeightTex.value = mk(ht, THREE.FloatType); U.uSurfTex.value = mk(surf, THREE.FloatType); U.uSplatTex.value = mk(splat, THREE.UnsignedByteType);
}
export function clearing(x, z, r, sand = 1) { for (let j = Math.floor(z - r - 2); j <= z + r + 2; j++) for (let i = Math.floor(x - r - 2); i <= x + r + 2; i++) { const k = (j + H) * N + i + H, d = Math.hypot(i - x, j - z), m = smooth(r + 1, r * 0.55, d); if (m > 0) { splat[k * 4 + 2] = Math.max(splat[k * 4 + 2], m * 255 * sand); canopy[k] *= 1 - m; } } U.uSplatTex.value.needsUpdate = true; }
// walk outwards along a bearing until the test passes
export function scan(ang, test, from = 60, to = 420, step = 0.5) { for (let r = from; r < to; r += step) { const x = Math.cos(ang) * r, z = Math.sin(ang) * r; if (test(x, z, heightAt(x, z))) return { x, z, y: heightAt(x, z), r }; } return null; }

export function placeMarks() {
  const c = scan(1.70, (x, z, h) => h < 0.35); marks.crash = { x: c.x, y: c.y, z: c.z };
  const s = scan(1.42, (x, z, h) => h < 1.5, 90); marks.camp = { x: s.x, y: s.y, z: s.z }; clearing(s.x, s.z, 7);
  const w = scan(1.62, (x, z, h) => h < 0.75, 90); marks.wake = { x: w.x, y: w.y, z: w.z };
  const t = scan(1.88, (x, z, h) => reefAt(x, z) > 50 && h < -13, 180); marks.tail = { x: t.x, y: t.y, z: t.z };
  const k = scan(.9, (x, z, h) => reefAt(x, z) > 66 && h < -21, 180); marks.cutter = { x: k.x, y: k.y, z: k.z }; marks.ledge = { x: LEDGE.x, y: heightAt(LEDGE.x, LEDGE.z), z: LEDGE.z }; marks.beacon = { x: -154, y: heightAt(-154, -41), z: -41 }; clearing(-150, -39, 13, .25);
  let best = [0, 0, -1]; for (let x = -40; x < 60; x += 2) for (let z = -120; z < -60; z += 2) { const h = heightAt(x, z); if (h > best[2]) best = [x, z, h]; }
  let look = null; for (let r = 20; r < 90 && !look; r += 1) for (let a = 0.7; a < 2.4; a += .05) { const x = 60 + Math.cos(a) * r, z = -50 + Math.sin(a) * r; if (heightAt(x, z) > 11 && heightAt(x, z) < 24 && slopeAt(x, z) < .05) { look = { x, y: heightAt(x, z), z }; break; } } marks.lookout = look || { x: 50, y: heightAt(50, 10), z: 10 }; clearing(marks.lookout.x, marks.lookout.z, 27, .12); clearing(marks.lookout.x + 5, marks.lookout.z + 20, 20, 0);
}
