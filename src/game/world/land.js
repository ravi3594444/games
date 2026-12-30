import { clamp, lerp, smooth, fbm, ridged } from '../core/helpers.js';

/* ===================== 1. layout and land shape ===================== */
const CABIN = { x: -15.5, z: -21, ry: 0.55, floor: 1.95 };
const DOCK = { x0: -9.6, x1: -1.6, z: -17, w: 2.1, y: 0.55 };
const FALL = { x: 13 };
const RIVER = [
  [34, -28],
  [50, -16],
  [58, 4],
  [70, 26],
  [96, 48],
  [140, 62],
];
const ROAD = [
  [-150, 26],
  [-100, 14],
  [-70, 4],
  [-46, -3],
  [-32, -8],
  [-29, -8.8],
];
const BRIDGE = { x: 54, z: -6, dx: 0.928, dz: -0.372, len: 14, y: 1.25 };
const EYE_START = { x: 0, z: 31 };
function segDist(px, pz, pts) {
  let best = 1e9;
  for (let i = 0; i < pts.length - 1; i++) {
    const ax = pts[i][0],
      az = pts[i][1],
      bx = pts[i + 1][0] - ax,
      bz = pts[i + 1][1] - az;
    const t = clamp(((px - ax) * bx + (pz - az) * bz) / (bx * bx + bz * bz), 0, 1);
    best = Math.min(best, Math.hypot(px - ax - bx * t, pz - az - bz * t));
  }
  return best;
}
function shoreDist(x, z) {
  let d = (Math.hypot((x - 6) / 34, (z + 32) / 50) - 1) * 36;
  d = Math.min(d, (Math.hypot((x - 13) / 17, (z + 68) / 14.5) - 1) * 15);
  d += (fbm(x * 0.09, z * 0.09, 3) - 0.5) * 5;
  d = Math.max(d, 11.5 - Math.hypot(x + 19, z + 21) + (fbm(x * 0.2, z * 0.2, 2) - 0.5) * 2);
  d = Math.min(d, segDist(x, z, RIVER) - 4.4 + (fbm(x * 0.15, z * 0.15, 2) - 0.5) * 2);
  return d;
}
/* steep craggy shoulders around a broad top, rather than one smooth mound */
const cliffWin = (x) => {
  const n = (fbm(x * 0.13, 7.7, 3) - 0.5) * 9;
  return (
    (smooth(-24, -15, x + n) * 0.45 + smooth(-12, -1, x + n * 0.6) * 0.55) *
    (1 - smooth(27, 37, x - n * 0.6) * 0.5 - smooth(39, 49, x + n) * 0.5)
  );
};
function cliffTop(x) {
  const crag = (fbm(x * 0.29, 11.3, 3) - 0.5) * 7;
  return cliffWin(x) * (23 + fbm(x * 0.11, 3.1, 3) * 8 + crag - 3.2 * Math.exp(-Math.pow((x - FALL.x) / 3.2, 2)));
}
function landHeight(x, z) {
  const d = shoreDist(x, z);
  if (d < 0) return Math.max(-3.6, d * 0.32) - 0.06;
  let h = Math.min(d * 0.2, 1.35) + fbm(x * 0.17, z * 0.17, 3) * 0.35 * smooth(0, 5, d);
  h +=
    smooth(9, 55, d) *
    Math.pow(fbm(x * 0.022 + 3, z * 0.022 + 9, 4), 1.6) *
    15 *
    (1 - smooth(5, 45, z) * (1 - smooth(40, 90, Math.abs(x))));
  const mz = smooth(-112, -235, z),
    mx = smooth(80, 200, Math.abs(x)) * 0.8,
    mb = smooth(110, 230, z) * 0.5;
  const m = Math.max(mz, mx, mb);
  if (m > 0) {
    const wx = x + (fbm(x * 0.012, z * 0.012, 3) - 0.5) * 60,
      wz = z + (fbm(x * 0.012 + 40, z * 0.012 + 7, 3) - 0.5) * 60;
    const r = ridged(wx * 0.0095, wz * 0.0095, 6);
    const pk = (px, pz, a, s) => a * Math.exp(-((x - px) * (x - px) + (z - pz) * (z - pz)) / (s * s));
    const peaks = pk(-95, -300, 78, 62) + pk(38, -325, 96, 58) + pk(150, -285, 66, 60) + pk(-230, -240, 60, 70) + pk(250, -190, 55, 70);
    h += m * (Math.pow(r, 1.5) * 78 + peaks * (0.55 + 0.75 * r)) + m * ridged(wx * 0.045, wz * 0.045, 4) * 7;
  }
  /* plateau behind the cliff */
  const cw = cliffWin(x);
  if (cw > 0 && z < -81) {
    const p = (cliffTop(x) - 0.5 + fbm(x * 0.2, z * 0.2, 3) * 1.2) * smooth(-83, -87.8, z);
    h = Math.max(h, lerp(h, p, 1 - smooth(-105, -150, z) * 0.7));
  }
  /* flat places */
  const cd = Math.hypot(x - CABIN.x, z - CABIN.z);
  if (cd < 10) h = lerp(h, 1.35, (1 - smooth(6, 10, cd)) * smooth(0, 1.5, d));
  const rd = segDist(x, z, ROAD);
  if (rd < 7) h = lerp(h, 1.3, (1 - smooth(2.5, 7, rd)) * smooth(0, 1.5, d));
  const sm = Math.hypot(x - 43, z + 7);
  if (sm < 8) h = lerp(h, 1.2, (1 - smooth(4, 8, sm)) * smooth(0, 1, d));
  return h;
}

/* mesh grid: dense near the camera */
const GN = 560,
  XS = new Float32Array(GN),
  ZS = new Float32Array(GN),
  HG = new Float32Array(GN * GN);
for (let i = 0; i < GN; i++) {
  const u = (i / (GN - 1)) * 2 - 1;
  XS[i] = (0.2 * u + 0.8 * u * u * u) * 430;
  ZS[i] = 8 + (u < 0 ? (0.2 * u + 0.8 * u * u * u) * 430 : (0.3 * u + 0.7 * u * u * u) * 260);
}
function findIdx(a, v) {
  let lo = 0,
    hi = a.length - 1;
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (a[m] > v) hi = m;
    else lo = m;
  }
  return lo;
}
function H(x, z) {
  const i = findIdx(XS, x),
    j = findIdx(ZS, z);
  const u = clamp((x - XS[i]) / (XS[i + 1] - XS[i]), 0, 1),
    v = clamp((z - ZS[j]) / (ZS[j + 1] - ZS[j]), 0, 1);
  const a = HG[j * GN + i],
    b = HG[j * GN + i + 1],
    c = HG[(j + 1) * GN + i],
    d = HG[(j + 1) * GN + i + 1];
  return u + v <= 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v);
}
const slopeAt = (x, z) => Math.hypot(H(x + 0.6, z) - H(x - 0.6, z), H(x, z + 0.6) - H(x, z - 0.6)) / 1.2;
const onCliff = (x, z) => x > -28 && x < 53 && z < -71 && z > -91;

export { CABIN, DOCK, FALL, RIVER, ROAD, BRIDGE, EYE_START, segDist, shoreDist, cliffTop, landHeight, GN, XS, ZS, HG, H, slopeAt, onCliff };
