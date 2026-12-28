import * as THREE from 'three';
import { U } from './globals.js';
// Sun, sky, weather and lamp settings sit in one small block on the graphics chip that every solid material reads. It is sent once a picture:
// handing the same twenty values to each of fifty materials in turn was a third of the work of drawing.
const ROWS = [['uCamPos', 'xyz'], ['uTime', 'w', 0], ['uSunDir', 'xyz'], ['uNight', 'w', 1], ['uSunColor', 'xyz'], ['uUnder', 'w', 2], ['uTrueSun', 'xyz'], ['uFogAmt', 'w', 3], ['uZenith', 'xyz'], ['uHorizon', 'xyz'], ['uGlow', 'xyz'], ['uCloudLit', 'xyz'], ['uCloudShade', 'xyz'], ['uWaterDeep', 'xyz'], ['uWaterShallow', 'xyz'], ['uPlayer', 'xyz'], ['uWind', 'xyzw'], ['uWx', 'xyzw'], ['uRes', 'xy']];
let rows = 0; const slots = ROWS.map(([name, part, row]) => ({ name, part, row: row ?? rows++ })), SUN = rows, HEMI = SUN + 2, LAMP = HEMI + 3, LAMPS = 2, ALL = LAMP + LAMPS * 2, WAVES = 6;
const data = new Float32Array((ALL + WAVES + 4) * 4), HEAD = `layout(std140) uniform Shared { highp vec4 shRow[${ALL}]; highp vec4 shSwell[${WAVES}]; highp mat4 shShade; };
${slots.map(s => `#define ${s.name} (shRow[${s.row}].${s.part})`).join('\n')}
#define uSwell shSwell
`;
const own = new RegExp(`uniform\\s+(float|vec[234])\\s+(${slots.map(s => s.name).join('|')}|uSwell\\[\\d+\\])\\s*;`, 'g');
const swap = (src, a, b) => { if (!src.includes(a)) console.warn('shared settings: not found: ' + a); return src.replace(a, b); }, C = THREE.ShaderChunk;
// lights: the same maths as three.js, reading its lamps from the block
const PARS = swap(swap(swap(C.lights_pars_begin, 'uniform DirectionalLight directionalLights[ NUM_DIR_LIGHTS ];', ''), 'uniform PointLight pointLights[ NUM_POINT_LIGHTS ];', ''), 'uniform HemisphereLight hemisphereLights[ NUM_HEMI_LIGHTS ];', `#define HEMI HemisphereLight( shRow[${HEMI}].xyz, shRow[${HEMI + 1}].xyz, shRow[${HEMI + 2}].xyz )`).replace(/hemisphereLights\[ i \]/g, 'HEMI');
const SPOT = swap(C.shadowmap_pars_vertex, 'uniform mat4 directionalShadowMatrix[ NUM_DIR_LIGHT_SHADOWS ];', ''), WHERE = swap(C.shadowmap_vertex, 'directionalShadowMatrix[ i ]', 'shShade');
export const lightsFromBlock = s => swap(swap(swap(s, 'directionalLights[ i ]', `DirectionalLight( shRow[${SUN}].xyz, shRow[${SUN + 1}].xyz )`), 'pointLights[ i ]', `PointLight( shRow[${LAMP} + UNROLLED_LOOP_INDEX * 2].xyz, shRow[${LAMP + 1} + UNROLLED_LOOP_INDEX * 2].xyz, shRow[${LAMP} + UNROLLED_LOOP_INDEX * 2].w, shRow[${LAMP + 1} + UNROLLED_LOOP_INDEX * 2].w )`), 'hemisphereLights[ i ]', 'HEMI');
export const useBlock = src => HEAD + src.replace('#include <lights_pars_begin>', PARS).replace('#include <shadowmap_pars_vertex>', SPOT).replace('#include <shadowmap_vertex>', WHERE).replace(own, '');
const _v = new THREE.Vector3(), _w = new THREE.Vector3(); let buf = null, lights = null;
const put = (row, x, y, z, w = 0) => { const o = row * 4; data[o] = x; data[o + 1] = y; data[o + 2] = z; data[o + 3] = w; }, tint = (row, c, k, w) => put(row, c.r * k, c.g * k, c.b * k, w);
// call once a picture, when the camera and the lights stand where they will be drawn
export function sendShared(r, scene, cam, sun) {
  for (const { name, part, row } of slots) { const v = U[name].value, o = row * 4; if (part === 'w') data[o + 3] = v; else if (v.isColor) { data[o] = v.r; data[o + 1] = v.g; data[o + 2] = v.b; } else { data[o] = v.x; data[o + 1] = v.y; if (part !== 'xy') data[o + 2] = v.z; if (part === 'xyzw') data[o + 3] = v.w; } }
  for (let i = 0; i < WAVES; i++) { const s = U.uSwell.value[i]; put(ALL + i, s.x, s.y, s.z, s.w); }
  lights ||= (() => { const l = { lamps: [] }; scene.traverse(o => { if (o.isHemisphereLight) l.hemi = o; if (o.isPointLight) l.lamps.push(o); }); return l; })();
  const V = cam.matrixWorldInverse, { hemi, lamps } = lights; _v.setFromMatrixPosition(sun.matrixWorld).sub(_w.setFromMatrixPosition(sun.target.matrixWorld)).transformDirection(V); put(SUN, _v.x, _v.y, _v.z); tint(SUN + 1, sun.color, sun.intensity);
  _v.setFromMatrixPosition(hemi.matrixWorld).transformDirection(V); put(HEMI, _v.x, _v.y, _v.z); tint(HEMI + 1, hemi.color, hemi.intensity); tint(HEMI + 2, hemi.groundColor, hemi.intensity);
  for (let i = 0; i < LAMPS; i++) { const l = lamps[i]; l.updateWorldMatrix(true, false); _v.setFromMatrixPosition(l.matrixWorld).applyMatrix4(V); put(LAMP + i * 2, _v.x, _v.y, _v.z, l.distance); tint(LAMP + 1 + i * 2, l.color, l.intensity, l.decay); }
  if (r.shadowMap.autoUpdate) sun.shadow.updateMatrices(sun); data.set(sun.shadow.matrix.elements, (ALL + WAVES) * 4);
  const gl = r.getContext(); if (!buf) { sun.shadow.camera.updateProjectionMatrix(); buf = gl.createBuffer(); gl.bindBuffer(gl.UNIFORM_BUFFER, buf); gl.bufferData(gl.UNIFORM_BUFFER, data.byteLength, gl.DYNAMIC_DRAW); gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, buf); } else gl.bindBuffer(gl.UNIFORM_BUFFER, buf); // a block nobody assigns a seat to reads from seat 0
  gl.bufferSubData(gl.UNIFORM_BUFFER, 0, data);
}
