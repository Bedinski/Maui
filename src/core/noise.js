// Small, fast value/gradient noise for building the world on the CPU.
const P = new Uint8Array(512);
{ let s = 1337; const a = [...Array(256).keys()]; for (let i = 255; i > 0; i--) { s = (s * 16807) % 2147483647; const j = s % (i + 1); [a[i], a[j]] = [a[j], a[i]]; } for (let i = 0; i < 512; i++) P[i] = a[i & 255]; }
const G2 = new Float32Array(512); for (let i = 0; i < 256; i++) { const a = i / 256 * Math.PI * 2; G2[i * 2] = Math.cos(a); G2[i * 2 + 1] = Math.sin(a); }
const f = t => t * t * t * (t * (t * 6 - 15) + 10);
export function n2(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, X = xi & 255, Y = yi & 255;
  const a = P[P[X] + Y] << 1, b = P[P[X + 1] + Y] << 1, c = P[P[X] + ((Y + 1) & 255)] << 1, d = P[P[X + 1] + ((Y + 1) & 255)] << 1;
  const u = f(xf), v = f(yf);
  const n00 = G2[a] * xf + G2[a + 1] * yf, n10 = G2[b] * (xf - 1) + G2[b + 1] * yf, n01 = G2[c] * xf + G2[c + 1] * (yf - 1), n11 = G2[d] * (xf - 1) + G2[d + 1] * (yf - 1);
  return (n00 + (n10 - n00) * u + (n01 + (n11 - n01) * u - n00 - (n10 - n00) * u) * v) * 1.5;
}
export function fbm(x, y, o = 4, l = 2.03, g = 0.5) { let s = 0, a = 1, t = 0; for (let i = 0; i < o; i++) { s += a * n2(x, y); t += a; a *= g; const nx = x * l * 0.8 - y * l * 0.6 + 17.3; y = x * l * 0.6 + y * l * 0.8 - 9.1; x = nx; } return s / t; }
export function ridged(x, y, o = 4, l = 2.05, g = 0.5) { let s = 0, a = 1, t = 0, w = 1; for (let i = 0; i < o; i++) { let n = 1 - Math.abs(n2(x, y)) * 1.35; n = n < 0 ? 0 : n * n; s += a * n * w; t += a; w = n < 0.2 ? 0.2 : n; a *= g; x = x * l + 13.7; y = y * l - 5.3; } return s / t; }
const h3 = (x, y, z) => P[P[P[x & 255] + (y & 255)] + (z & 255)] / 127.5 - 1;
export function n3(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), u = f(x - xi), v = f(y - yi), w = f(z - zi);
  const L = (a, b, t) => a + (b - a) * t;
  return L(L(L(h3(xi, yi, zi), h3(xi + 1, yi, zi), u), L(h3(xi, yi + 1, zi), h3(xi + 1, yi + 1, zi), u), v), L(L(h3(xi, yi, zi + 1), h3(xi + 1, yi, zi + 1), u), L(h3(xi, yi + 1, zi + 1), h3(xi + 1, yi + 1, zi + 1), u), v), w);
}
export function fbm3(x, y, z, o = 3) { let s = 0, a = 1, t = 0; for (let i = 0; i < o; i++) { s += a * n3(x, y, z); t += a; a *= 0.5; x = x * 2.03 + 3.1; y = y * 2.03 - 7.7; z = z * 2.03 + 1.9; } return s / t; }
