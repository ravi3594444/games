/* ===================== 0. helpers ===================== */
const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v),
  lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const R = rng(1234);
const PERM = new Uint8Array(512);
{
  const p = [...Array(256).keys()],
    r = rng(77);
  for (let i = 255; i > 0; i--) {
    const j = (r() * (i + 1)) | 0;
    [p[i], p[j]] = [p[j], p[i]];
  }
  for (let i = 0; i < 512; i++) PERM[i] = p[i & 255];
}
function vnoise(x, y, per = 256) {
  const xi = Math.floor(x),
    yi = Math.floor(y),
    xf = x - xi,
    yf = y - yi;
  const x0 = ((xi % per) + per) % per,
    y0 = ((yi % per) + per) % per,
    x1 = (x0 + 1) % per,
    y1 = (y0 + 1) % per;
  const a = PERM[PERM[x0] + y0],
    b = PERM[PERM[x1] + y0],
    c = PERM[PERM[x0] + y1],
    d = PERM[PERM[x1] + y1];
  const u = xf * xf * (3 - 2 * xf),
    v = yf * yf * (3 - 2 * yf);
  return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) / 255;
}
function fbm(x, y, o = 4) {
  let s = 0,
    a = 0.5,
    n = 0;
  for (let i = 0; i < o; i++) {
    s += a * vnoise(x, y);
    n += a;
    x = x * 2.03 + 17.1;
    y = y * 2.03 + 5.3;
    a *= 0.5;
  }
  return s / n;
}
function ridged(x, y, o = 5) {
  let s = 0,
    a = 0.5,
    w = 1,
    n = 0;
  for (let i = 0; i < o; i++) {
    let r = 1 - Math.abs(vnoise(x, y) * 2 - 1);
    r *= r;
    s += a * r * w;
    n += a;
    w = clamp(r * 1.8, 0, 1);
    x = x * 2.07 + 31.7;
    y = y * 2.07 + 11.9;
    a *= 0.52;
  }
  return s / n;
}

export { $, clamp, lerp, smooth, rng, R, vnoise, fbm, ridged };
