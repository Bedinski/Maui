import * as THREE from 'three';
import { U, quality, device, clamp } from './core/globals.js';
import { store } from './core/store.js';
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
import { look, view } from './world/assets.js';
import { Player } from './player/player.js';
import { Input } from './player/input.js';
import { UI } from './ui/ui.js';
import { Touch } from './ui/touch.js';
import { Audio } from './audio.js';
import { Game } from './game/game.js';
import { RECIPES } from './game/items.js';
import { Weather } from './game/weather.js';
import { Deeper } from './game/deeper.js';
import { buildPlaces } from './world/places.js';
import { buildVisitors } from './world/visitors.js';

const canvas = document.getElementById('view'), ui = new UI(document.getElementById('ui')), touch = new Touch(document.getElementById('ui'), ui, device.forced), DEV = import.meta.env.DEV;
const breathe = () => new Promise(r => setTimeout(r, 0)), tm = {}; let t0 = performance.now(); const lap = n => { tm[n] = Math.round(performance.now() - t0); t0 = performance.now(); };
touch.set(device.touch);
async function boot() {
  await breathe(); let r; try { r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); } catch { ui.e.load.textContent = 'This game needs WebGL 2. Try a recent Chrome, Edge or Firefox with graphics acceleration on.'; return; }
  r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.toneMapping = THREE.NoToneMapping; r.info.autoReset = false; r.setPixelRatio(1); if (!r.extensions.has('OES_texture_float_linear')) quality.half = true;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, .12, 9000);
  buildHeights(); placeMarks(); lap('heights'); await breathe(); const T = bakeTextures(r); U.uNoise.value = T.noise; U.uLace.value = T.lace; U.uGrad.value = T.grad; readNoise(r, T.noise);
  const ocean = new Ocean(r, scene), sky = new Sky(r, scene), ground = new Ground(scene), pipe = new Pipeline(r, scene, cam); lap('core'); await breathe(); buildRocks(scene); lap('rocks'); await breathe(); const plants = new Plants(scene); lap('plants'); await breathe(); const life = new SeaLife(scene), fx = new FX(scene), input = new Input(canvas, touch), player = new Player(scene, cam, fx, ocean), audio = new Audio(); player.life = life; ui.buildMap(); lap('life');
  const [reef, wreck, extras, kit] = await Promise.all([buildReef(scene), buildWreck(scene), buildExtras(scene, fx), campKit(), player.load(), life.ready]); lap('models');
  player.solids = [...plants.trunks.map(t => ({ ...t, y: 0 })), ...reef.solids, ...wreck.solids, ...extras.solids]; const game = new Game({ scene, cam, player, life, fx, ocean, sky, ui, audio, input, pipe, plants, reef, extras, wreck, kit }); await game.build(); const weather = new Weather(game), places = await buildPlaces(scene, player.solids), visitors = buildVisitors(scene, fx, reef.clear); game.deep = new Deeper(game, places, visitors, weather); lap('game');
  // ---- picture size and quality ----
  const lite = quality.lite, GFX = lite ? 'castaway-reef-1-gfx' : 'castaway-reef-1-gfx-pc', Q = lite ? [[1, 1.25], [0, .8], [1, 1.1], [1, 1.6]] : [[2, 1, 8.3], [0, .5, 1.4], [1, 1, 3.7], [2, 1, 8.3]], STEP = lite ? [[1, 1.6], [1, 1.3], [1, 1.05], [0, 1.05], [0, .85], [0, .7]] : [[2, 1, 8.3], [2, .8, 4.6], [1, .8, 3.7], [1, .62, 2.6], [0, .55, 1.9], [0, .42, 1.2]]; // phones: detail, sharpness. PC: detail, share of the screen's pixels, and the most it may draw (millions), so a 4K screen is no heavier than the chip can take
  const pc = ([, share, most]) => { const d = devicePixelRatio || 1; return d * Math.sqrt(Math.min(share, most * 1e6 / (innerWidth * innerHeight * d * d))); }, first = lite ? 2 : Math.max(0, STEP.findIndex(s => (pc(s) ** 2) * innerWidth * innerHeight < 3.8e6)); let step = clamp(+(store.get(GFX) ?? first) || 0, 0, STEP.length - 1);
  const size = () => { const W = innerWidth, H = innerHeight, dpr = devicePixelRatio || 1; const set = game.S.q ? Q[game.S.q] || Q[0] : STEP[step], [lv, cap] = set; quality.level = lv; quality.lean = lv === 0; const k = lite ? Math.min(dpr, cap * Math.min(1, Math.sqrt(420000 / (W * H)))) : pc(set); r.setSize(Math.round(W * k), Math.round(H * k), false); cam.aspect = W / H; cam.updateProjectionMatrix(); pipe.resize(W, H, k); }; let due = 0; const resized = () => { if (!due) due = requestAnimationFrame(() => { due = 0; size(); }); }; addEventListener('resize', resized); addEventListener('orientationchange', () => setTimeout(size, 350)); size();
  if (!lite) { const watch = () => matchMedia(`(resolution:${devicePixelRatio}dppx)`).addEventListener('change', () => { size(); watch(); }, { once: true }); watch(); } // dragged to a screen with another scaling
  game.onset = k => { if (k === 'q') size(); };
  let ms = 12, slowT = 0, fastT = 0, lim = 21, prev = 0, stuck = 0, bad = -1; // bad: the plainest setting that has already proved too slow
  // walk down or up a short list of picture settings until the game runs smoothly, and remember it
  const go = n => { step = clamp(n, 0, STEP.length - 1); store.set(GFX, step); slowT = fastT = 0; ms = 16; size(); };
  // a fast screen (120 Hz and up) deserves more than 50 pictures a second, so there it asks for about 70
  let quick = 0, high = false; const tune = raw => { if (!lite) { quick += ((raw < .0096 ? 1 : 0) - quick) * .02; if (quick > .6) high = true; } if (game.S.q !== 0 || document.hidden || game.panel) return; ms += (Math.min(raw * 1000, ms * 1.7 + 3) - ms) * .04; /* one long frame says little about the chip */ const calm = game.mode === 'title'; if (ms > (high ? 15 : lim)) { slowT += raw; fastT = 0; } else if (ms < (high ? 9.2 : 17.8)) { fastT += raw; slowT = 0; } else slowT = fastT = 0;
    if (slowT > (calm ? 1.6 : 4) && step < STEP.length - 1) { stuck = prev && ms > 28 && ms < 35.5 && ms > prev * .93 ? stuck + 1 : 0; if (stuck > 1) { lim = 40; bad = -1; prev = stuck = 0; go(step - 2); } else { prev = ms; bad = step; go(step + (ms > (lite ? 40 : 34) ? 2 : 1)); } } // a phone held at 30 frames (battery saver) gains nothing from a plainer picture
    else if (step > 0 && fastT > (step - 1 <= bad ? 600 : calm ? 3 : 90)) go(step - 1); /* every change rebuilds the picture buffers, which is a visible hitch */ };
  const fr = new THREE.Frustum(), mx = new THREE.Matrix4(), pl = { p: new THREE.Vector3(), noise: 3, under: true }, none = { x: 0, y: 0, lx: 0, ly: 0, wheel: 0 }; const vp = { x: 0, y: 0, z: 0, swim: false, speed: 0 }, G = { hold: false, script: null, freecam: false };
  const think = (raw, i) => { // everything that moves, without drawing
    if (game.S.inv) i.ly = -i.ly; const dt = raw * game.timeScale(raw); U.uTime.value += dt; ocean.update(); if (game.mode === 'title') player.p.copy(marks.wake); if (dt > 0 || game.panel) { if (game.mode === 'play' && !game.panel) game.assist(i, raw); if (game.mode !== 'title') player.update(Math.max(dt, 1e-5), game.panel ? none : i, raw); } game.update(raw, dt, i); fx.update(dt); if (!G.freecam) game.camera(raw, dt); U.uCamPos.value.copy(cam.position); cam.updateMatrixWorld(); if (game.mode === 'title') { pl.p.set(0, -99, 0); pl.noise = 0; } else player.center(pl.p); pl.noise = player.noise; pl.under = player.swim; vp.x = pl.p.x; vp.y = pl.p.y - 1; vp.z = pl.p.z; vp.swim = player.swim; vp.speed = player.v.length(); if (dt > 0) { life.update(dt, pl, cam); visitors.update(dt, cam, vp); } places.update(cam); return dt; };
  const draw = (raw, dt) => { { const q = marks.grotto, c = cam.position, d = Math.hypot(c.x - q.x, (c.y - q.y) * 1.4, c.z - q.z), u = pipe.shaft.u.uCave; u.value += (Math.max(0, Math.min(1, (24 - d) / 9)) - u.value) * Math.min(1, raw * 3); pipe.tone.u.uExp.value = .66 * (1 + .42 * u.value); } sky.update(raw, cam.position, view.d); look(cam); ground.update(cam); fr.setFromProjectionMatrix(mx.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); plants.update(cam, fr); reef.update(cam, fr); extras.update(dt, cam, fr, { x: player.p.x, z: player.p.z, swim: player.swim }); for (const s of game.sets) s.update(cam, fr); r.info.reset(); pipe.render(ocean, sky.sun, waterHeight(cam.position.x, cam.position.z)); };
  const frame = raw => draw(raw, think(raw, G.script || input.read(raw)));
  input.need = () => (game.mode === 'play' || game.mode === 'intro') && !game.panel; input.want = () => { if ((game.mode === 'play' || game.mode === 'intro') && !game.panel) input.lock(); }; input.onlock = on => { if (!on && !touch.on && game.mode === 'play' && !game.panel && !G.script && !game.leaving) game.setPanel('pause'); }; document.addEventListener('visibilitychange', () => { if (document.hidden && game.mode === 'play') { game.save(); if (!game.panel) game.setPanel('pause'); } audio.c?.[document.hidden ? 'suspend' : 'resume'](); }); addEventListener('beforeunload', () => { if (game.mode === 'play') game.save(); });
  // phones: fill the screen where the browser allows it, and pause when the player backs out
  const full = () => document.fullscreenElement || document.webkitFullscreenElement; game.onbegin = () => { if (touch.on && device.android && !full()) document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).then(() => screen.orientation?.lock?.('landscape')).catch(() => { }); };
  document.addEventListener('fullscreenchange', () => { if (!full() && touch.on && game.mode === 'play' && !game.panel) game.setPanel('pause'); }); addEventListener('pointerup', () => { const c = audio.c; if (c && c.state !== 'running' && !document.hidden) c.resume?.(); }); touch.onset = on => { if (on) input.release(); };
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); G.hold = true; if (game.mode === 'play') game.save(); if (lite) store.set(GFX, Math.min(step + 1, STEP.length - 1)); ui.lost(() => location.reload()); });
  sky.bakeAll(); game.fade = 0; game.toTitle();
  // water and see-through things get their own scenes; everything that never moves stops being recalculated
  for (const o of [...scene.children]) if (o.layers.mask > 1) { (o.layers.mask === 2 ? pipe.sea : pipe.late).add(o); o.layers.set(0); }
  const moves = new Set([player.body.root, player.body.spear, player.line, game.boat, visitors.whale, ...visitors.octo.map(o => o.m), ...life.mantas.map(m => m.o), ...life.turtles.map(t => t.o)]); for (const o of scene.children) if ((o.isMesh || o.isGroup) && !moves.has(o)) o.traverse(c => { c.updateMatrix(); c.matrixAutoUpdate = false; });
  // one shadow material per kind of object, so none of them has to switch shaders halfway through a frame
  const dm = {}, shadeWith = o => { if (o.isMesh && o.castShadow && !o.customDepthMaterial && !o.material.alphaTest) o.customDepthMaterial = dm[(o.isInstancedMesh ? 'i' : o.isSkinnedMesh ? 's' : 'm') + o.material.side] ||= new THREE.MeshDepthMaterial(); }; for (const t of life.turtles) scene.add(t.o); scene.traverse(shadeWith);
  await warm(); lap('compile'); ui.ready(); if (DEV || location.hash === '#debug') { Object.assign(G, { RECIPES, places, visitors, weather, deep: game.deep, THREE, U, r, scene, cam, ocean, sky, ground, pipe, plants, life, reef, extras, wreck, kit, fx, player, input, ui, audio, game, marks, tm, heightAt, waterHeight, frame, think, draw, none, size, tune, touch, quality, step: () => step, get ms() { return ms; } }); const D = await import('./debug.js'); D.install(G, canvas); G.quick = () => D.quick(G); G.until = (f, m, s) => D.until(G, f, m, s); window.G = G; }
  // Prepare every material, shape and picture now, including things that only show up later (building outlines,
  // the spear and its line, gear, camp pieces, shadows of all of them), so no action has to wait for them.
  async function warm() {
    const extra = new THREE.Group(); for (const k in kit) { const a = kit[k](), b = kit[k](); b.traverse(m => { if (m.isMesh) { m.material = game.ghost; m.castShadow = false; m.customDepthMaterial = undefined; } }); extra.add(a, b); } scene.add(extra); think(1 / 60, none); game.toTitle(); look(cam); for (const t of life.turtles) scene.add(t.o);
    const undo = []; for (const s of [scene, pipe.sea, pipe.late]) s.traverse(o => { undo.push([o, o.visible, o.frustumCulled, o.layers.mask, o.isInstancedMesh ? o.count : 0]); o.visible = true; o.frustumCulled = false; o.layers.set(0); if (o.isInstancedMesh) o.count = Math.max(1, o.count); });
    r.setRenderTarget(pipe.a); for (const s of [scene, pipe.sea, pipe.late]) await r.compileAsync(s, cam).catch(() => { });
    pipe.frame = 0; pipe.render(ocean, sky.sun, waterHeight(cam.position.x, cam.position.z)); pipe.frame = 0; for (const [o, v, f, l, n] of undo) { o.visible = v; o.frustumCulled = f; o.layers.mask = l; if (o.isInstancedMesh) o.count = n; } extra.removeFromParent();
  }
  let last = performance.now(); const loop = t => { requestAnimationFrame(loop); if (game.panel && t - last < 60 && !G.hold) return; /* the world stands still behind a menu, so it needs few pictures */ const raw = clamp((t - last) / 1000, 0, .05); if (t - last < 200) tune((t - last) / 1000); last = t; if (!G.hold) frame(raw); }; requestAnimationFrame(loop);
}
boot().catch(e => { console.error(e); ui.e.load.textContent = 'Something went wrong while loading. Reload the page to try again.'; });
