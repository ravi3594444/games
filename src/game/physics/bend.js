/*
 * What is pushing through the plants right now: the player first, then the creatures and deer nearest
 * to the player. The foliage shader bends grass, flowers and bushes away from each of these circles.
 */
const MAX = 8;
// per slot: x, z, radius, strength
export const uBend = { value: new Float32Array(MAX * 4) };
const near = [];
const byDistance = (a, b) => a.d - b.d;
const pool = Array.from({ length: 40 }, () => ({ x: 0, z: 0, r: 0, d: 0 }));

export function updateBend(player, enemies, deer, active) {
  const u = uBend.value;
  u.fill(0);
  if (!active) return;
  u.set([player.x, player.z, 1.15, 1], 0);
  near.length = 0;
  let n = 0;
  const add = (x, z, r) => {
    const d = Math.hypot(x - player.x, z - player.z);
    if (d > 30 || n >= pool.length) return;
    const p = pool[n++];
    p.x = x;
    p.z = z;
    p.r = r;
    p.d = d;
    near.push(p);
  };
  for (const e of enemies) add(e.x, e.z, e.def.rad + 0.65);
  for (const a of deer) add(a.x, a.z, 1.1);
  near.sort(byDistance);
  for (let i = 0; i < Math.min(near.length, MAX - 1); i++) u.set([near[i].x, near[i].z, near[i].r, 1], (i + 1) * 4);
}
