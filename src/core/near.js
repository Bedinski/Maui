// Of a long list of things standing about, the few close by. The whole list is only walked again after a couple of steps or a few frames, not every time somebody asks.
export class Near {
  constructor(reach = 7) { this.reach = reach; this.L = []; this.x = 1e9; this.z = 0; this.k = 0; this.n = -1; this.src = null; }
  of(list, x, z) {
    const dx = x - this.x, dz = z - this.z; if (list === this.src && list.length === this.n && --this.k > 0 && dx * dx + dz * dz < 4) return this.L;
    this.src = list; this.n = list.length; this.k = 12; this.x = x; this.z = z; const L = this.L; L.length = 0; for (const s of list) { const p = s.p || s, a = p.x - x, b = p.z - z, r = this.reach + s.r; if (a < r && a > -r && b < r && b > -r) L.push(s); } return L;
  }
}
