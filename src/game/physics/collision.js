/* Ground height and collisions, shared by the player and creatures. */
import { G } from '../core/G.js';
import { lerp } from '../core/helpers.js';
import { CABIN, DOCK, BRIDGE, H, cliffTop } from '../world/land.js';
import { faceZ } from '../world/terrain.js';
import { colliders } from '../world/forest.js';
import { walls, cabinWorld, cabinLocal } from '../world/cabin.js';
import { truck } from '../world/truck.js';
import { player } from '../game/state.js';

const RADIUS = 0.32;

export const near = (x, z, r) => Math.hypot(player.x - x, player.z - z) < r;

export function nearFire() {
  const stove = cabinWorld(-2.4, 0.55);
  return near(stove[0], stove[1], 2.4) || G.S.placed.some((p) => p.id === 'campfire' && near(p.x, p.z, 3.5));
}

export function onBridge(x, z) {
  if (!G.S.built.bridge) return null;
  const dx = x - BRIDGE.x,
    dz = z - BRIDGE.z,
    along = dx * BRIDGE.dx + dz * BRIDGE.dz,
    across = -dx * BRIDGE.dz + dz * BRIDGE.dx;
  if (Math.abs(along) > BRIDGE.len / 2 + 0.9 || Math.abs(across) > 1.05) return null;
  return BRIDGE.y - Math.max(0, Math.abs(along) - BRIDGE.len / 2) * 0.4;
}

export const onDock = (x, z) => x > DOCK.x0 - 0.2 && x < DOCK.x1 && Math.abs(z - DOCK.z) < DOCK.w / 2 + 0.05;

export function groundAt(x, z) {
  let h = H(x, z);
  const [lx, lz] = cabinLocal(x, z);
  if (lx > -3.4 && lx < 3.4 && lz > -2.6 && lz < 4.35) h = Math.max(h, CABIN.floor);
  else if (Math.abs(lx) < 1 && lz >= 4.35 && lz < 5.4) h = Math.max(h, lerp(CABIN.floor - 0.18, h, (lz - 4.35) / 1.05));
  if (onDock(x, z)) h = Math.max(h, DOCK.y);
  const deck = onBridge(x, z);
  if (deck !== null) h = Math.max(h, deck);
  return h;
}

const onCliffBlock = (x, z) => x > -24 && x < 50 && z < faceZ(x, 1) + 0.8 && cliffTop(x) > 2;

/* push a circle out of trees, rocks, placed pieces and the cabin walls; used by player and creatures */
export function collideCircle(p, radius, doorShut) {
  const gx = Math.floor(p.x / 6),
    gz = Math.floor(p.z / 6);
  for (let j = -1; j <= 1; j++)
    for (let i = -1; i <= 1; i++) {
      const list = colliders.get(gx + i + ',' + (gz + j));
      if (!list) continue;
      for (const c of list) {
        if (!c.r) continue;
        const dx = p.x - c.x,
          dz = p.z - c.z,
          d = Math.hypot(dx, dz),
          m = c.r + radius;
        if (d < m && d > 1e-4) {
          p.x = c.x + (dx / d) * m;
          p.z = c.z + (dz / d) * m;
        }
      }
    }
  let [lx, lz] = cabinLocal(p.x, p.z);
  if (Math.abs(lx) < 5 && lz > -4 && lz < 6) {
    let hit = false;
    const boxes = doorShut ? walls.concat([[-0.65, 0.65, 2.35, 2.65]]) : walls;
    for (const [x0, x1, z0, z1] of boxes) {
      if (lx > x0 - radius && lx < x1 + radius && lz > z0 - radius && lz < z1 + radius) {
        const o = [lx - (x0 - radius), x1 + radius - lx, lz - (z0 - radius), z1 + radius - lz],
          m = Math.min(...o);
        if (m === o[0]) lx = x0 - radius;
        else if (m === o[1]) lx = x1 + radius;
        else if (m === o[2]) lz = z0 - radius;
        else lz = z1 + radius;
        hit = true;
      }
    }
    if (hit) [p.x, p.z] = cabinWorld(lx, lz);
  }
}

export function collide() {
  collideCircle(player, RADIUS, !G.doorOpen);
  if (truck.visible) collideTruck();
}

/* can a creature stand here (and step here from the previous point)? */
export function walkable(x, z, fromX = x, fromZ = z) {
  const g = groundAt(x, z);
  return g > -0.55 && g - groundAt(fromX, fromZ) < 0.7 && !onCliffBlock(x, z) && Math.abs(x) < 125 && z < 105 && z > -92;
}

/* the truck is long and narrow, so it gets a box rather than a circle */
function collideTruck() {
  const c = Math.cos(truck.rotation.y),
    s = Math.sin(truck.rotation.y),
    dx = player.x - truck.position.x,
    dz = player.z - truck.position.z;
  let lx = dx * c - dz * s,
    lz = dx * s + dz * c;
  const hx = 3.55 + RADIUS,
    hz = 1.3 + RADIUS;
  if (Math.abs(lx) >= hx || Math.abs(lz) >= hz) return;
  if (hx - Math.abs(lx) < hz - Math.abs(lz)) lx = Math.sign(lx || 1) * hx;
  else lz = Math.sign(lz || 1) * hz;
  player.x = truck.position.x + lx * c + lz * s;
  player.z = truck.position.z - lx * s + lz * c;
}

export function blocked(x, z, fromY) {
  const g = groundAt(x, z);
  return g < -0.75 || g - fromY > 0.68 || onCliffBlock(x, z) || Math.abs(x) > 130 || z > 110 || z < -96;
}
