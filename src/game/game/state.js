import { G } from '../core/G.js';
import { BRIDGE, EYE_START } from '../world/land.js';
import { ITEMS } from '../content/items.js';
import { queueCloudSave } from '../systems/cloud.js';
export { ITEMS };

export const player = { x: EYE_START.x, z: EYE_START.z, y: 2, yaw: 0.02, pitch: 0, vy: 0, air: 0, vx: 0, vz: 0, indoor: false };

const emptyStore = () => Object.fromEntries(Object.keys(ITEMS).map((k) => [k, 0]));

export const fresh = () => ({
  inv: { ...emptyStore(), berry: 3, meal: 1, bandage: 2 },
  gear: { axe: { id: 'axe_stone', dur: 90 }, pick: { id: 'pick_stone', dur: 80 }, melee: null, bow: null, armor: null },
  level: 1,
  xp: 0,
  kills: 0,
  tasks: null,
  taskDay: 0,
  tasksDone: 0,
  hordeNo: 0,
  hordeDay: 3,
  dropDay: 2,
  caches: {},
  pack: null,
  drop: null,
  sort: 'type',
  rifleFound: false,
  savedAt: 0,
  store: emptyStore(), // shared by every supply crate
  money: 20,
  debt: 900,
  day: 1,
  hour: 17.6,
  health: 100,
  energy: 100,
  food: 80,
  warmth: 100,
  sharp: false,
  built: {},
  placed: [],
  felled: {},
  mined: {},
  pages: [],
  week: 0,
  flags: {},
  pos: null,
});

export const SAVE = 'tarnhollow.v1';

export function save() {
  G.S.pos = [player.x, player.z, player.yaw];
  G.S.savedAt = Date.now();
  try {
    localStorage.setItem(SAVE, JSON.stringify(G.S));
  } catch {
    /* private browsing or full storage: keep playing without saving */
  }
  queueCloudSave();
}

/* older saves are filled in with defaults; the "sharp axe" upgrade becomes the iron axe */
function adopt(d) {
  const f = fresh();
  const S = Object.assign(f, d, {
    inv: Object.assign(f.inv, d.inv),
    store: Object.assign(f.store, d.store),
    gear: Object.assign(f.gear, d.gear),
  });
  if (d.sharp && !d.gear) S.gear.axe = { id: 'axe_iron', dur: 260 };
  if (!d.gear) {
    S.hordeDay = S.day + 3;
    S.dropDay = S.day + 1;
  }
  return S;
}

/*
 * A save can come from someone else's save code, and some of its strings end up in the interface
 * as HTML (task text, counts). Strip anything that could open a tag.
 */
const clean = (_, v) => (typeof v === 'string' ? v.replace(/[<>]/g, '') : v);

/* the newer of the browser save and the cloud copy wins */
export function loadSave(cloud) {
  G.S = fresh();
  try {
    let d = JSON.parse(localStorage.getItem(SAVE) || 'null', clean);
    if (cloud && typeof cloud === 'object' && cloud.inv && (!d || (cloud.savedAt || 0) > (d.savedAt || 0)))
      d = JSON.parse(JSON.stringify(cloud), clean);
    if (!d) return false;
    G.S = adopt(d);
    if (G.S.pos) [player.x, player.z, player.yaw] = G.S.pos;
    return true;
  } catch (e) {
    console.warn('save not loaded', e);
    return false;
  }
}

export const PAGES = [
  'Father\'s journal, page 1 — "The company man came again. He says the valley was never ours. I have the old deed somewhere safe. Nine hundred, and they cannot touch a tree."',
  'Page 2 — "Rosa\'s mother drove the timber truck then. She lent me iron for the wheel and never asked for it back. The river does the work of four men."',
  'Page 3 — "If you are reading this, you crossed the water. Good. I did not fell the old trees on this side. Some things you keep."',
  'Page 4 — "From the top you can see why. Lake, meadow, the fall. Pay them, build what I could not finish, and stay — only if you want to. It is yours either way, my child."',
];
export const PAGE_HINTS = [
  'left somewhere you eat and write.',
  'near the foot of the cliff, east of the fall.',
  'across the river.',
  'somewhere high.',
];
export const PAGE_AT = [
  { i: 0, pos: null, r: 1.8 }, // on the cabin table, filled in by the interaction code
  { i: 1, pos: [39, -62], r: 2.6 },
  { i: 2, pos: [BRIDGE.x + BRIDGE.dx * 11, BRIDGE.z + BRIDGE.dz * 11], r: 2.5, need: 'bridge' },
  { i: 3, pos: [-40, 24], r: 3.5, need: 'tower' },
];

export function order(week) {
  const n = Math.min(week, 6);
  return { log: 8 + n * 5, plank: n > 1 ? n * 4 : 0, stone: n > 2 ? n * 2 : 0 };
}

export const LETTERS = [
  'Rosa leans on the door. "So you came back to your father\'s place. Listen — the Vell Timber Company says the land owes 900. I buy wood every week. Keep loading, pay it off, and they can\'t have the valley."',
  '"Surveyors were at the depot asking about your lake. They think a dam would pay better than trees. Your father kept notes. Have you found them?"',
  '"My mother always said your father\'s sawmill was the finest thing on this river. Build it again and you\'ll cut planks faster than they can file papers."',
  '"Word in town: the company gives up at first snow if the debt is clear. Don\'t stop now."',
];
