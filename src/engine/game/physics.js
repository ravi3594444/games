/* Ground height, collisions and first-person movement. */
import { G } from '../core/G.js';
import { clamp, lerp } from '../core/helpers.js';
import { CABIN, DOCK, BRIDGE, H, cliffTop } from '../world/land.js';
import { faceZ } from '../world/terrain.js';
import { colliders } from '../world/forest.js';
import { walls, cabinWorld, cabinLocal } from '../world/cabin.js';
import { truck } from '../world/truck.js';
import { player } from './state.js';
import { sfx } from './audio.js';

const RADIUS = 0.32;

export const near = (x, z, r) => Math.hypot(player.x - x, player.z - z) < r;

export function nearFire() {
  const stove = cabinWorld(-2.4, 0.55);
  return near(stove[0], stove[1], 2.4) || G.S.placed.some((p) => p.id === 'campfire' && near(p.x, p.z, 3.5));
}

function onBridge(x, z) {
  if (!G.S.built.bridge) return null;
  const dx = x - BRIDGE.x,
    dz = z - BRIDGE.z,
    along = dx * BRIDGE.dx + dz * BRIDGE.dz,
    across = -dx * BRIDGE.dz + dz * BRIDGE.dx;
  if (Math.abs(along) > BRIDGE.len / 2 + 0.9 || Math.abs(across) > 1.05) return null;
  return BRIDGE.y - Math.max(0, Math.abs(along) - BRIDGE.len / 2) * 0.4;
}

const onDock = (x, z) => x > DOCK.x0 - 0.2 && x < DOCK.x1 && Math.abs(z - DOCK.z) < DOCK.w / 2 + 0.05;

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

function collide() {
  const gx = Math.floor(player.x / 6),
    gz = Math.floor(player.z / 6);
  for (let j = -1; j <= 1; j++)
    for (let i = -1; i <= 1; i++) {
      const list = colliders.get(gx + i + ',' + (gz + j));
      if (!list) continue;
      for (const c of list) {
        if (!c.r) continue;
        const dx = player.x - c.x,
          dz = player.z - c.z,
          d = Math.hypot(dx, dz),
          m = c.r + RADIUS;
        if (d < m && d > 1e-4) {
          player.x = c.x + (dx / d) * m;
          player.z = c.z + (dz / d) * m;
        }
      }
    }
  let [lx, lz] = cabinLocal(player.x, player.z);
  if (Math.abs(lx) < 5 && lz > -4 && lz < 6) {
    let hit = false;
    const boxes = G.doorOpen ? walls : walls.concat([[-0.65, 0.65, 2.35, 2.65]]);
    for (const [x0, x1, z0, z1] of boxes) {
      if (lx > x0 - RADIUS && lx < x1 + RADIUS && lz > z0 - RADIUS && lz < z1 + RADIUS) {
        const o = [lx - (x0 - RADIUS), x1 + RADIUS - lx, lz - (z0 - RADIUS), z1 + RADIUS - lz],
          m = Math.min(...o);
        if (m === o[0]) lx = x0 - RADIUS;
        else if (m === o[1]) lx = x1 + RADIUS;
        else if (m === o[2]) lz = z0 - RADIUS;
        else lz = z1 + RADIUS;
        hit = true;
      }
    }
    if (hit) [player.x, player.z] = cabinWorld(lx, lz);
  }
  if (truck.visible) collideTruck();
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

function blocked(x, z, fromY) {
  const g = groundAt(x, z);
  return g < -0.75 || g - fromY > 0.68 || onCliffBlock(x, z) || Math.abs(x) > 130 || z > 110 || z < -96;
}

/* move one small step, sliding along whatever cannot be entered */
function step(mx, mz) {
  const ox = player.x,
    oz = player.z,
    oy = groundAt(ox, oz);
  for (const [dx, dz] of [
    [mx, mz],
    [mx, 0],
    [0, mz],
  ]) {
    player.x = ox + dx;
    player.z = oz + dz;
    collide();
    if (!blocked(player.x, player.z, oy)) return;
  }
  player.x = ox;
  player.z = oz;
}

export const motion = { bob: 0, amount: 0, dip: 0, running: false };
let stride = 0;

export function movePlayer(dt, keys, stick) {
  let f = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0) + stick.y,
    s = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0) + stick.x;
  const len = Math.hypot(f, s);
  if (len > 1) {
    f /= len;
    s /= len;
  }
  if (G.modalOpen) f = s = 0;
  const run = (keys.ShiftLeft || keys.ShiftRight) && G.S.energy > 2 && len > 0.1;
  const ground = groundAt(player.x, player.z);
  const wade = H(player.x, player.z) < 0 && ground < 0;
  const speed = (run ? 7 : 3.8) * (wade ? 0.5 : 1) * (G.S.food <= 0 ? 0.6 : 1);
  const sin = Math.sin(player.yaw),
    cos = Math.cos(player.yaw);
  // ease towards the wanted velocity: quick to start and stop, little control in the air
  const ease = 1 - Math.exp(-dt * (player.air ? 2.5 : 12));
  player.vx += ((-sin * f + cos * s) * speed - player.vx) * ease;
  player.vz += ((-cos * f - sin * s) * speed - player.vz) * ease;
  const travel = Math.hypot(player.vx, player.vz) * dt;
  if (travel > 1e-4) {
    const n = Math.ceil(travel / 0.15),
      ox = player.x,
      oz = player.z;
    for (let k = 0; k < n; k++) step((player.vx * dt) / n, (player.vz * dt) / n);
    // lose the speed that a wall absorbed
    player.vx = (player.x - ox) / dt;
    player.vz = (player.z - oz) / dt;
    const limit = Math.hypot(player.vx, player.vz);
    if (limit > 8) {
      player.vx *= 8 / limit;
      player.vz *= 8 / limit;
    }
  }
  if (run) G.S.energy = Math.max(0, G.S.energy - dt * 2.5);
  const g = groundAt(player.x, player.z);
  if (keys.Space && !player.air && !G.modalOpen) {
    player.vy = 4.2;
    player.air = 1;
  }
  if (player.air) {
    player.vy -= 12 * dt;
    player.y += player.vy * dt;
    if (player.y <= g) {
      motion.dip = clamp(-player.vy * 0.022, 0, 0.14);
      player.y = g;
      player.air = 0;
    }
  } else player.y += (g - player.y) * (1 - Math.exp(-dt * 14));
  const pace = Math.hypot(player.vx, player.vz);
  motion.running = run && pace > 4;
  motion.amount += ((player.air ? 0 : clamp(pace / 4, 0, 1.4)) - motion.amount) * (1 - Math.exp(-dt * 8));
  motion.dip *= Math.exp(-dt * 8);
  if (pace > 0.4 && !player.air) {
    const before = Math.floor(stride / Math.PI);
    stride += (pace * dt * Math.PI) / 1.6;
    if (Math.floor(stride / Math.PI) !== before) {
      const [lx, lz] = cabinLocal(player.x, player.z);
      const boards = (Math.abs(lx) < 3.4 && lz > -2.6 && lz < 4.4) || onDock(player.x, player.z) || onBridge(player.x, player.z) !== null;
      sfx(boards ? 'woodStep' : wade ? 'splash' : 'step');
    }
  }
  motion.bob = Math.abs(Math.sin(stride)) * 0.05 * motion.amount;
  const [lx, lz] = cabinLocal(player.x, player.z);
  player.indoor = Math.abs(lx) < 3.1 && Math.abs(lz) < 2.4;
}
