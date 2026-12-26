import * as THREE from 'three';
// One set of uniform objects shared by every material, so a value changed here changes everywhere.
export const WORLD = 1024;            // metres across, one height sample per metre
export const SEA = 0;
export const U = {
  uTime: { value: 0 },
  uCamPos: { value: new THREE.Vector3() },
  uSunDir: { value: new THREE.Vector3(0.4, 0.7, 0.4).normalize() },   // direction towards the sun (or moon at night)
  uSunColor: { value: new THREE.Color(1, 1, 1) },
  uTrueSun: { value: new THREE.Vector3(0, 1, 0) },
  uZenith: { value: new THREE.Color() },
  uHorizon: { value: new THREE.Color() },
  uGlow: { value: new THREE.Color() },
  uCloudLit: { value: new THREE.Color() },
  uCloudShade: { value: new THREE.Color() },
  uNight: { value: 0 },
  uHeightTex: { value: null },         // R height, G distance to shore, B wave exposure, A distance to reef crest
  uSurfTex: { value: null },           // RG normal.xz, B canopy shade, A hollow (0) to ridge (1)
  uSplatTex: { value: null },          // R grass, G rock, B camp/path, A wet pools
  uNoise: { value: null },             // tiling noise: R fbm, G brush streaks, B cells, A fine grain
  uGrad: { value: null },              // slopes of the noise picture: RG of its fbm, BA of its cells
  uLace: { value: null },              // tiling foam lace
  uWaveA: { value: null }, uWaveB: { value: null },
  uCaustic: { value: null },
  uCloudPano: { value: null },
  uSwell: { value: [] },
  uWx: { value: new THREE.Vector4(0, 0, 0, 0) },   // storm, shining sea, lightning, dive lamp
  uUnder: { value: 0 },                // 1 when the camera is under water
  uWaterDeep: { value: new THREE.Color(0.012, 0.115, 0.215) },
  uWaterShallow: { value: new THREE.Color(0.05, 0.46, 0.50) },
  uFogAmt: { value: 1 },
  uWind: { value: new THREE.Vector4(0.8, 0.6, 1, 0) },   // dir.xz, strength
  uPlayer: { value: new THREE.Vector3() },
  uDepthTex: { value: null }, uNF2: { value: new THREE.Vector2(.12, 9000) },
  uRes: { value: new THREE.Vector2(1, 1) },
};
const asked = new URLSearchParams(location.search).has('touch'), coarse = asked || matchMedia('(pointer: coarse)').matches;
export const device = { touch: coarse, forced: asked, lite: coarse, android: /Android/i.test(navigator.userAgent), phoneApple: /iPhone|iPod/i.test(navigator.userAgent) }; // ?touch tries the phone version on a computer
export const quality = { level: coarse ? 1 : 2, lite: coarse, near: coarse ? .55 : 1, far: coarse ? .66 : 1, half: coarse, lean: false };   // level: 0 low, 1 medium, 2 high. lite: lighter world for phones, lean: lighter still, switched while playing
export function seeded(seed) { let a = seed >>> 0; return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const dampAngle = (a, b, k, dt) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return a + d * (1 - Math.exp(-k * dt)); };
