import * as THREE from 'three';
import { U, quality, clamp } from './core/globals.js';
import { bakeTextures } from './core/gpu.js';
import { Pipeline } from './core/pipeline.js';
import { buildHeights, placeMarks, marks, heightAt } from './world/height.js';
import { Ocean, readNoise, waterHeight } from './world/ocean.js';
import { Sky } from './world/sky.js';
import { Ground } from './world/ground.js';
import { buildRocks } from './world/rocks.js';
import { Plants } from './world/plants.js';
import { buildReef } from './world/reef.js';
import { SeaLife } from './world/fish.js';
import { buildWreck } from './world/wreck.js';
import { buildExtras } from './world/extras.js';
import { campKit } from './world/camp.js';
import { FX } from './world/fx.js';
import { Player } from './player/player.js';
import { Input } from './player/input.js';
import { UI } from './ui/ui.js';
import { Audio } from './audio.js';
import { Game } from './game/game.js';
import { RECIPES } from './game/items.js';

const canvas = document.getElementById('view'), ui = new UI(document.getElementById('ui')), DEV = import.meta.env.DEV;
const breathe = () => new Promise(r => setTimeout(r, 0)), tm = {}; let t0 = performance.now(); const lap = n => { tm[n] = Math.round(performance.now() - t0); t0 = performance.now(); };
async function boot() {
  await breathe(); let r; try { r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); } catch { ui.e.load.textContent = 'This game needs WebGL 2. Try a recent Chrome, Edge or Firefox with graphics acceleration on.'; return; }
  r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.toneMapping = THREE.NoToneMapping; r.info.autoReset = false; r.setPixelRatio(1);
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, .12, 9000);
  buildHeights(); placeMarks(); lap('heights'); await breathe(); const T = bakeTextures(r); U.uNoise.value = T.noise; U.uLace.value = T.lace; readNoise(r, T.noise);
  const ocean = new Ocean(r, scene), sky = new Sky(r, scene), ground = new Ground(scene), pipe = new Pipeline(r, scene, cam); lap('core'); await breathe(); buildRocks(scene); lap('rocks'); await breathe(); const plants = new Plants(scene); lap('plants'); await breathe(); const life = new SeaLife(scene), fx = new FX(scene), input = new Input(canvas), player = new Player(scene, cam, fx, ocean), audio = new Audio(); player.life = life; ui.buildMap(); lap('life');
  const [reef, wreck, extras, kit] = await Promise.all([buildReef(scene), buildWreck(scene), buildExtras(scene, fx), campKit(), player.load()]); lap('models');
  player.solids = [...plants.trunks.map(t => ({ ...t, y: 0 })), ...reef.solids, ...wreck.solids, ...extras.solids]; const game = new Game({ scene, cam, player, life, fx, ocean, sky, ui, audio, input, pipe, plants, reef, extras, wreck, kit }); await game.build(); lap('game');
  // ---- picture size and quality ----
  const Q = [[2, 1.25], [0, .7], [1, 1], [2, 1.5]]; let auto = 1; const size = () => { const [lv, cap] = Q[game.S.q] || Q[0]; quality.level = lv; pipe.scale = game.S.q === 0 ? auto : 1; const d = Math.min(devicePixelRatio || 1, cap), k = game.S.q === 1 ? .7 : d; r.setSize(Math.round(innerWidth * k), Math.round(innerHeight * k), false); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); pipe.resize(innerWidth, innerHeight, k); }; addEventListener('resize', size); size(); game.onset = k => { if (k === 'q') { auto = 1; size(); } };
  let ms = 12, slowT = 0, fastT = 0; const tune = raw => { if (game.S.q !== 0 || document.hidden) return; ms += (raw * 1000 - ms) * .04; if (ms > 21) { slowT += raw; fastT = 0; } else if (ms < 14) { fastT += raw; slowT = 0; } else slowT = fastT = 0; if (slowT > 1.6 && auto > .5) { auto = Math.max(.5, auto - .12); slowT = 0; ms = 16; size(); } else if (fastT > 14 && auto < 1) { auto = Math.min(1, auto + .1); fastT = 0; size(); } };
  const fr = new THREE.Frustum(), mx = new THREE.Matrix4(), pl = { p: new THREE.Vector3(), noise: 3, under: true }, none = { x: 0, y: 0, lx: 0, ly: 0, wheel: 0 }; const G = { hold: false, script: null, freecam: false };
  const think = (raw, i) => { // everything that moves, without drawing
    if (game.S.inv) i.ly = -i.ly; const dt = raw * game.timeScale(raw); U.uTime.value += dt; ocean.update(); if (game.mode === 'title') player.p.copy(marks.wake); if (dt > 0 || game.panel) { if (game.mode !== 'title') player.update(Math.max(dt, 1e-5), game.panel ? none : i, raw); } game.update(raw, dt, i); fx.update(dt); if (!G.freecam) game.camera(raw, dt); U.uCamPos.value.copy(cam.position); cam.updateMatrixWorld(); if (game.mode === 'title') { pl.p.set(0, -99, 0); pl.noise = 0; } else player.center(pl.p); pl.noise = player.noise; pl.under = player.swim; if (dt > 0) life.update(dt, pl); return dt; };
  const draw = (raw, dt) => { { const q = marks.grotto, c = cam.position, d = Math.hypot(c.x - q.x, (c.y - q.y) * 1.4, c.z - q.z), u = pipe.shaft.u.uCave; u.value += (Math.max(0, Math.min(1, (24 - d) / 9)) - u.value) * Math.min(1, raw * 3); pipe.tone.u.uExp.value = .66 * (1 + .42 * u.value); } sky.update(raw, cam.position); ground.update(cam); fr.setFromProjectionMatrix(mx.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); plants.update(cam, fr); reef.update(cam, fr); extras.update(dt, cam, fr, { x: player.p.x, z: player.p.z, swim: player.swim }); for (const s of game.sets) s.update(cam, fr); r.info.reset(); pipe.render(ocean, sky.sun, waterHeight(cam.position.x, cam.position.z)); };
  const frame = raw => draw(raw, think(raw, G.script || input.read(raw)));
  input.want = () => { if ((game.mode === 'play' || game.mode === 'intro') && !game.panel) input.lock(); }; input.onlock = on => { if (!on && game.mode === 'play' && !game.panel && !G.script && !game.leaving) game.setPanel('pause'); }; document.addEventListener('visibilitychange', () => { if (document.hidden && game.mode === 'play') { game.save(); if (!game.panel) game.setPanel('pause'); } audio.c?.[document.hidden ? 'suspend' : 'resume'](); }); addEventListener('beforeunload', () => { if (game.mode === 'play') game.save(); });
  sky.bakeAll(); game.fade = 0; game.toTitle(); for (let l = 0; l < 3; l++) { cam.layers.set(l); await r.compileAsync(scene, cam).catch(() => { }); } cam.layers.set(0); lap('compile'); ui.ready(); if (DEV || location.hash === '#debug') { Object.assign(G, { RECIPES, THREE, U, r, scene, cam, ocean, sky, ground, pipe, plants, life, reef, extras, wreck, kit, fx, player, input, ui, audio, game, marks, tm, heightAt, waterHeight, frame, think, draw, none, size, get ms() { return ms; }, get auto() { return auto; } }); const D = await import('./debug.js'); D.install(G, canvas); G.quick = () => D.quick(G); G.until = (f, m, s) => D.until(G, f, m, s); window.G = G; }
  let last = performance.now(); const loop = t => { requestAnimationFrame(loop); const raw = clamp((t - last) / 1000, 0, .05); if (t - last < 200) tune((t - last) / 1000); last = t; if (!G.hold) frame(raw); }; requestAnimationFrame(loop);
}
boot().catch(e => { console.error(e); ui.e.load.textContent = 'Something went wrong while loading. Reload the page to try again.'; });
