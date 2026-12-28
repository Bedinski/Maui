// Thumb controls. Left thumb: a stick that appears where it lands. Right thumb: drag to look.
// The buttons on the right change with what you are doing, so only useful ones are on screen.
import { ICON } from '../game/items.js';
const S = d => `<svg viewBox="0 0 32 32" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">${d}</g></svg>`;
export const GLYPH = {
  jump: S('<path d="M7 17l9-9 9 9"/><path d="M9 25h14"/>'), up: S('<path d="M16 25V8M8 15l8-8 8 8"/>'), down: S('<path d="M16 7v17M8 17l8 8 8-8"/>'),
  use: S('<path d="M11 17V8.500a2 2 0 0 1 4 0V15M15 14V6.500a2 2 0 0 1 4 0V15M19 15V8.500a2 2 0 0 1 4 0V19c0 5-3 8-7.500 8-4 0-6-2-8-5.500l-2.300-4a2 2 0 0 1 3.400-2L11 18.500"/>'),
  glide: S('<path d="M16 7 3 18l13-3 13 3z"/><path d="M12 25l4-10 4 10"/>'), drop: S('<path d="M16 6v13M10 14l6 6 6-6"/><path d="M8 26h16"/>'),
  place: S('<path d="M6 17l7 7L26 9"/>'), cancel: S('<path d="M8 8l16 16M24 8L8 24"/>'), turn: S('<path d="M25 16a9 9 0 1 1-3-6.700"/><path d="M23 4v6h-6"/>'),
  reel: S('<circle cx="16" cy="16" r="9"/><circle cx="16" cy="16" r="2.500"/><path d="M16 7v6.500M23.800 20.500 18.200 17.200M8.200 20.500l5.600-3.300"/>'), spear: ICON.spear,
  pack: S('<path d="M8 13a8 8 0 0 1 16 0v13H8z"/><path d="M12 6.500a4 4 0 0 1 8 0"/><path d="M12 26v-6h8v6M12 14h8"/>'), pause: S('<path d="M12 8v16M20 8v16"/>'),
};
const R = 50; // how far the stick travels, in css pixels
export class Touch {
  constructor(root, ui, force) {
    this.root = root; this.ui = ui; this.on = false; this.force = force; this.held = new Map(); this.hit = new Set(); this.gone = new Set(); this.st = { id: null, x0: 0, y0: 0, x: 0, y: 0 }; this.look = null; this.lx = this.ly = 0; this.last = {};
    const el = h => { const t = document.createElement('template'); t.innerHTML = h.trim(); return t.content.firstChild; };
    this.surf = el('<div class="surf"></div>'); root.prepend(this.surf); const hud = ui.e.hud;
    const btn = (b, g, n, c = '') => `<button class="act ${c}" data-b="${b}" aria-label="${n}">${GLYPH[g]}</button>`;
    this.stickE = el('<div class="stick"><i></i></div>'); this.knob = this.stickE.firstChild;
    this.acts = el(`<div class="acts">${btn('main', 'spear', 'Spear', 'big off')}${btn('vert', 'jump', 'Jump')}<button class="act gold off" data-b="use" aria-label="Use">${GLYPH.use}<svg class="pr" viewBox="0 0 48 48"><circle cx="24" cy="24" r="22" fill="none" stroke="#fff" stroke-width="3.500" stroke-linecap="round" stroke-dasharray="138.200" stroke-dashoffset="138.200"/></svg></button>${btn('turn', 'turn', 'Turn', 'off')}${btn('cancel', 'cancel', 'Cancel', 'off')}</div>`);
    this.top = el(`<div class="top"><button class="act" data-b="pack" aria-label="Pack and crafting">${GLYPH.pack}<em class="off"></em></button><button class="act" data-b="pause" aria-label="Pause">${GLYPH.pause}</button></div>`);
    hud.append(this.stickE, this.acts, this.top); const q = b => hud.querySelector(`[data-b=${b}]`); this.b = Object.fromEntries(['main', 'vert', 'use', 'turn', 'cancel', 'pack'].map(k => [k, q(k)])); this.ring = this.b.use.querySelector('circle:last-child'); this.dot = this.b.pack.querySelector('em');
    ui.e.pr.dataset.b = 'use'; // the label on the thing itself can be tapped too
    root.addEventListener('pointerdown', e => this.down(e)); addEventListener('pointermove', e => this.move(e), { passive: true }); addEventListener('pointerup', e => this.up(e)); addEventListener('pointercancel', e => this.up(e, true));
    addEventListener('pointerdown', e => { if (e.pointerType === 'touch') this.set(true); else if (e.pointerType === 'mouse' && !force) this.set(false); }, true);
    for (const k of ['gesturestart', 'dblclick']) document.addEventListener(k, e => { if (this.on) e.preventDefault(); }); addEventListener('blur', () => this.clear());
    this.home();
  }
  set(v) { if (this.on === v) return; this.on = v; this.ui.touch = v; document.documentElement.classList.toggle('t', v); this.clear(); this.onset?.(v); }
  clear() { this.held.clear(); this.look = null; this.st.id = null; this.st.x = this.st.y = 0; this.lx = this.ly = 0; for (const b of this.root.querySelectorAll('.act.dn')) b.classList.remove('dn'); this.home(); }
  home() { this.stickE.style.cssText = ''; this.stickE.classList.remove('live', 'run'); this.knob.style.transform = ''; }
  down(e) {
    if (!this.on) return; const b = e.target.closest?.('[data-b]'); if (b) { e.preventDefault(); const k = b.dataset.b; if (this.held.has(k)) return; this.held.set(k, { id: e.pointerId, m: this.last.vert }); this.hit.add(k); if (b.classList.contains('act')) b.classList.add('dn'); if (k === 'main' && !this.look) this.look = { id: e.pointerId, x: e.clientX, y: e.clientY }; return; }
    if (e.target !== this.surf) return; e.preventDefault(); const W = innerWidth, H = innerHeight, tall = H > W;
    if (this.st.id === null && e.clientX < W * (tall ? .5 : .42) && e.clientY > H * (tall ? .45 : .26)) { const s = this.st; s.id = e.pointerId; s.x0 = Math.max(e.clientX, R + 16); s.y0 = Math.min(Math.max(e.clientY, R + 12), H - R - 12); this.stickE.style.cssText = `left:${s.x0}px;top:${s.y0}px;bottom:auto`; this.stickE.classList.add('live'); this.steer(e); }
    else if (!this.look) this.look = { id: e.pointerId, x: e.clientX, y: e.clientY };
  }
  steer(e) { const s = this.st; let dx = e.clientX - s.x0, dy = e.clientY - s.y0; const l = Math.hypot(dx, dy) || 1; this.run = l > R * 1.22; if (l > R * 1.7) { const k = 1 - R * 1.7 / l; s.x0 += dx * k; s.y0 += dy * k; this.stickE.style.left = s.x0 + 'px'; this.stickE.style.top = s.y0 + 'px'; } const m = Math.min(l, R), dead = R * .14; const p = l < dead ? 0 : Math.min(1, (m - dead) / (R * .72)); s.x = dx / l * p; s.y = -dy / l * p; this.knob.style.transform = `translate(${dx / l * m}px,${dy / l * m}px)`; this.stickE.classList.toggle('run', this.run); }
  move(e) { if (!this.on) return; if (e.pointerId === this.st.id) this.steer(e); if (this.look?.id === e.pointerId) { const l = this.look; this.lx += e.clientX - l.x; this.ly += e.clientY - l.y; l.x = e.clientX; l.y = e.clientY; } }
  up(e, lost) {
    if (e.pointerId === this.st.id) { this.st.id = null; this.st.x = this.st.y = 0; this.run = false; this.home(); } if (this.look?.id === e.pointerId) this.look = null;
    for (const [k, h] of [...this.held]) if (h.id === e.pointerId) { this.held.delete(k); if (!lost) this.gone.add(k); this.b[k]?.classList.remove('dn'); for (const b of this.root.querySelectorAll('.act.dn')) if (!this.held.has(b.dataset.b)) b.classList.remove('dn'); }
  }
  // adds the thumbs to this frame's input
  read(o, dt, sens) {
    if (!this.on) return; o.touch = true; const h = k => this.held.get(k), p = k => this.hit.has(k), M = this.last.main; if (this.st.id !== null) { o.x = this.st.x; o.y = this.st.y; o.run ||= this.run; }
    o.lx += this.lx * .0050 * sens; o.ly += this.ly * .0044 * sens; const v = h('vert')?.m; if (v === 'up') o.up = true; else if (v === 'down') o.down = true; if (p('vert') && /jump|glide|drop/.test(this.last.vert)) o.jump = true;
    if (M === 'place') { if (p('main')) o.use = true; } else { if (h('main')) o.fire = true; if (p('main')) o.fireDown = true; if (this.gone.has('main')) o.fireUp = true; }
    if (p('use')) o.use = true; if (h('use')) o.useHeld = true; if (p('cancel')) o.back = true; if (h('turn')) o.wheel += dt * 6.5; if (p('turn')) o.wheel += .4; if (p('eat')) o.eat = true; if (p('make')) o.make = true; if (p('pack')) o.menu = true; if (p('pause')) o.back = o.esc = true;
    this.lx = this.ly = 0; this.hit.clear(); this.gone.clear();
  }
  // which buttons to show: s = { main, vert, use, prog, build, dot }. build: 1 only the way out, 2 turning as well
  sync(s) {
    if (!this.on) return; const L = this.last, face = (k, v, names) => { if (L[k] === v) return; L[k] = v; const b = this.b[k]; b.classList.toggle('off', !v); if (v) { b.innerHTML = GLYPH[v]; b.setAttribute('aria-label', names[v]); } };
    face('main', s.main, { spear: 'Spear: hold, aim, let go', reel: 'Reel in', place: 'Place' }); if (!this.held.has('vert')) face('vert', s.vert, { jump: 'Jump', up: 'Swim up', down: 'Dive', glide: 'Open the glider', drop: 'Let go' }); if (L.warn !== s.warn) { L.warn = s.warn; this.b.main.classList.toggle('warn', !!s.warn); }
    if (L.solo !== !s.main) { L.solo = !s.main; this.acts.classList.toggle('solo', L.solo); } if (L.use !== s.use) { L.use = s.use; this.b.use.classList.toggle('off', !s.use); if (!s.use) { this.held.delete('use'); this.b.use.classList.remove('dn'); } } if (L.build !== s.build) { L.build = s.build; this.b.turn.classList.toggle('off', s.build !== 2); this.b.cancel.classList.toggle('off', !s.build); }
    const g = Math.round(s.prog * 100); if (L.prog !== g) { L.prog = g; this.ring.style.strokeDashoffset = 138.2 * (1 - s.prog); } if (L.dot !== s.dot) { L.dot = s.dot; this.dot.classList.toggle('off', !s.dot); }
  }
}
