import { heightAt, slopeAt } from '../world/height.js';
import { rockDist } from '../world/rocks.js';
// The nearest open spot to a rough position: level enough, clear of rock, trees and corals.
export function openSpot(g, x, z, { wet = false, room = 1.1, reach = 26, low = .9, high = 99, deep = -9.5, slope = .22 } = {}) {
  const T = g.player.solids; for (const s of [slope, slope * 1.8]) for (let r = 0; r < reach; r += .9) { const n = r ? Math.ceil(r * 5) : 1; for (let i = 0; i < n; i++) { const a = i / n * 6.283 + r, X = x + Math.sin(a) * r, Z = z + Math.cos(a) * r, h = heightAt(X, Z); if (wet ? h > -2.6 || h < deep : h < low || h > high) continue; if (slopeAt(X, Z) > s || rockDist(X, h + .5, Z) < room) continue; if (wet ? !g.reef.clear(X, Z, room) : T.some(t => !t.man && Math.abs(t.x - X) < room + t.r + .15 && Math.abs(t.z - Z) < room + t.r + .15)) continue; return { x: X, y: h, z: Z }; } }
  return { x, y: heightAt(x, z), z };
}
// moves leafy things out of the way of something you should be able to see. Trees and boulders stay: they are solid
export function clearLeaves(g, spots, r) {
  for (const s of [...g.plants.sets, ...g.reef.sets]) { if (!s.items?.length) continue; const n = s.items.filter(i => { const e = i.m.elements; return !spots.some(q => Math.abs(e[12] - q.x) < r && Math.abs(e[14] - q.z) < r && Math.abs(e[13] - q.y) < 4) || g.player.solids.some(q => Math.abs(q.x - e[12]) < .3 && Math.abs(q.z - e[14]) < .3); }); if (n.length < s.items.length) { s.items = n; s.seen = -1; } }
}
