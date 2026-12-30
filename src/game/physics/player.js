/* First-person movement: walking, running, sneaking, jumping and the stride that drives footsteps. */
import { G } from '../core/G.js';
import { clamp } from '../core/helpers.js';
import { H } from '../world/land.js';
import { cabinLocal } from '../world/cabin.js';
import { player } from '../game/state.js';
import { sfx } from '../game/audio.js';
import { groundAt, collide, blocked, onDock, onBridge } from './collision.js';
import { footfall } from './ground.js';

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

export const motion = { bob: 0, amount: 0, dip: 0, running: false, sneaking: false, crouch: 0 };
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
  const run = !motion.sneaking && (keys.ShiftLeft || keys.ShiftRight) && G.S.energy > 2 && len > 0.1;
  const ground = groundAt(player.x, player.z);
  const wade = H(player.x, player.z) < 0 && ground < 0;
  const speed = (run ? 7 : motion.sneaking ? 1.9 : 3.8) * (wade ? 0.5 : 1) * (G.S.food <= 0 ? 0.6 : 1);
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
      footfall(player.x - Math.sin(player.yaw) * 0.6, player.z - Math.cos(player.yaw) * 0.6, 1.5);
    }
  } else player.y += (g - player.y) * (1 - Math.exp(-dt * 14));
  const pace = Math.hypot(player.vx, player.vz);
  motion.running = run && pace > 4;
  motion.crouch += ((motion.sneaking ? 0.55 : 0) - motion.crouch) * (1 - Math.exp(-dt * 9));
  motion.amount += ((player.air ? 0 : clamp(pace / 4, 0, 1.4)) - motion.amount) * (1 - Math.exp(-dt * 8));
  motion.dip *= Math.exp(-dt * 8);
  if (pace > 0.4 && !player.air) {
    const before = Math.floor(stride / Math.PI);
    stride += (pace * dt * Math.PI) / 1.6;
    if (Math.floor(stride / Math.PI) !== before) {
      const [lx, lz] = cabinLocal(player.x, player.z);
      const boards = (Math.abs(lx) < 3.4 && lz > -2.6 && lz < 4.4) || onDock(player.x, player.z) || onBridge(player.x, player.z) !== null;
      if (!motion.sneaking) {
        sfx(boards ? 'woodStep' : wade ? 'splash' : 'step');
        // a little ahead of the feet, where it can be seen
        footfall(player.x + (player.vx / pace) * 0.7, player.z + (player.vz / pace) * 0.7, run ? 1.4 : 0.8);
      }
    }
  }
  motion.bob = Math.abs(Math.sin(stride)) * 0.05 * motion.amount;
  const [lx, lz] = cabinLocal(player.x, player.z);
  player.indoor = Math.abs(lx) < 3.1 && Math.abs(lz) < 2.4;
}
