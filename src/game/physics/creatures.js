/* The physical side of creatures: being knocked back, and not standing inside each other. */
import { G } from '../core/G.js';
import { collideCircle, walkable } from './collision.js';

/* knockback eases out */
export function stepKnockback(e, h) {
  if (Math.abs(e.kx) + Math.abs(e.kz) <= 0.05) return;
  const p = { x: e.x + e.kx * h, z: e.z + e.kz * h };
  if (walkable(p.x, p.z, e.x, e.z)) {
    collideCircle(p, e.def.rad, !G.doorOpen);
    e.x = p.x;
    e.z = p.z;
  }
  const k = Math.exp(-h * 8);
  e.kx *= k;
  e.kz *= k;
}

/* personal space: the crowd spreads instead of stacking into one body, and never enters the player */
export function separate(e, enemies, player) {
  for (const o of enemies) {
    if (o === e || o.state === 'dead') continue;
    const dx = e.x - o.x,
      dz = e.z - o.z,
      d = Math.hypot(dx, dz),
      m = e.def.rad + o.def.rad;
    if (d < m && d > 1e-4) {
      e.x += (dx / d) * (m - d) * 0.5;
      e.z += (dz / d) * (m - d) * 0.5;
    }
  }
  const dist = Math.hypot(player.x - e.x, player.z - e.z);
  if (dist < e.def.rad + 0.3 && dist > 1e-4) {
    e.x = player.x + ((e.x - player.x) / dist) * (e.def.rad + 0.3);
    e.z = player.z + ((e.z - player.z) / dist) * (e.def.rad + 0.3);
  }
}

/*
 * Stagger: a hit tips the body away from the blow and a damped spring brings it upright again, with a
 * small overshoot. `tip` is forwards/backwards and `roll` sideways, in the creature's own frame.
 */
export function hitStagger(e, amount, fx, fz, head) {
  const sin = Math.sin(e.yaw),
    cos = Math.cos(e.yaw),
    forward = fx * sin + fz * cos,
    side = fx * cos - fz * sin,
    force = Math.min(2.2, Math.max(0.6, amount / 18)) * (e.type === 'brute' ? 0.45 : 1) * (head ? 1.4 : 1);
  e.tipV = (e.tipV || 0) + forward * force * 5;
  e.rollV = (e.rollV || 0) - side * force * 5;
  // struck from behind, it falls on its face
  if (fx || fz) e.fallDir = forward > 0.35 ? 1 : -1;
}

export function stepStagger(e, h) {
  if (!e.tipV && !e.rollV && !e.tip && !e.roll) return;
  e.tipV = (e.tipV || 0) + (-90 * (e.tip || 0) - 10 * (e.tipV || 0)) * h;
  e.tip = (e.tip || 0) + e.tipV * h;
  e.rollV = (e.rollV || 0) + (-90 * (e.roll || 0) - 10 * (e.rollV || 0)) * h;
  e.roll = (e.roll || 0) + e.rollV * h;
  if (Math.abs(e.tip) + Math.abs(e.roll) + Math.abs(e.tipV) + Math.abs(e.rollV) < 0.01) e.tip = e.roll = e.tipV = e.rollV = 0;
}
