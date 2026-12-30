/* Hand-placed things to gather. The forest keeps clear of them so each can be seen and reached. */
import { BRIDGE } from './land.js';

export const BUSH_SPOTS = [
  [-30, -37],
  [-33, -27],
  [-32, 2],
  [-36, 6],
  [-19, 11],
  [-23, 14],
  [22, 26],
  [26, 22],
  [31, 33],
  [36, 17],
  [44, -36],
  [42, -33],
  [-44, -12],
  [-48, 18],
  [19, 41],
  [-17, 38],
  [63, -10],
  [45, -60],
  [-30, -52],
  [-12, 34],
];
export const MUSHROOM_SPOTS = [
  [-31, -30],
  [-39, -34],
  [-44, -6],
  [-52, 2],
  [41, -56],
  [41, -45],
  [68, 8],
  [-27, -47],
  [-27, -57],
  [47, 19],
  [-47, 30],
  [33, 40],
];
export const BOULDER_SPOTS = [
  [-29, -27],
  [-36, -16],
  [-26, 8],
  [-33, 14],
  [-21, 17],
  [24, 30],
  [33, 21],
  [40, 9],
  [46, -39],
  [45, -48],
  [-34, -40],
  [-41, -55],
  [41, -66],
  [61, -18],
  [66, 3],
  [-52, 10],
  [16, 44],
  [-12, 47],
  [-58, -20],
  [50, 30],
];
const PAGE_SPOTS = [
  [39, -62],
  [BRIDGE.x + BRIDGE.dx * 11, BRIDGE.z + BRIDGE.dz * 11],
  [-40, 24],
];

const within = (list, x, z, r) => list.some(([a, b]) => Math.abs(a - x) < r && Math.abs(b - z) < r && Math.hypot(a - x, b - z) < r);

/* is a tree at (x,z) going to hide or block something? */
export const crowds = (x, z) =>
  within(PAGE_SPOTS, x, z, 6) || within(BUSH_SPOTS, x, z, 3.2) || within(MUSHROOM_SPOTS, x, z, 2.6) || within(BOULDER_SPOTS, x, z, 2.6);
