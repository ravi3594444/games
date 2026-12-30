/*
 * All physics advances here, in fixed steps. To draw, positions are blended between the last two
 * steps: `view` is where the camera should be this frame.
 */
import { G } from '../core/G.js';
import { player } from '../game/state.js';
import { fixedSteps } from './clock.js';
import { movePlayer } from './player.js';
import { stepKnockback, stepStagger } from './creatures.js';
import { stepParticles, syncParticles } from './particles.js';
import { dayU } from '../world/waterfall.js';
import { stepArrows, syncArrows } from './arrows.js';
import { stepFalls, syncFalls } from './trees.js';
import { stepDebris, syncDebris } from './debris.js';
import { enemies } from '../systems/enemies.js';

export const view = { x: 0, y: 0, z: 0 };
const prev = { x: 0, y: 0, z: 0 };
let playing = false,
  keys = null,
  stick = null;

function step(h) {
  if (playing) {
    prev.x = player.x;
    prev.y = player.y;
    prev.z = player.z;
    movePlayer(h, keys, stick);
    // creatures and arrows stop while a menu is open, as the rest of the world does
    if (!G.modalOpen) {
      for (const e of enemies)
        if (e.state !== 'dead') {
          stepKnockback(e, h);
          stepStagger(e, h);
        }
      stepArrows(h);
    }
  }
  stepFalls(h);
  stepDebris(h);
  stepParticles(h, dayU.value);
}

export function stepPhysics(dt, isPlaying, k, s) {
  playing = isPlaying;
  keys = k;
  stick = s;
  const alpha = fixedSteps(dt, step);
  // a jump of metres is a respawn or a load, not movement: do not blend across it
  const snap = Math.hypot(player.x - prev.x, player.z - prev.z) > 2,
    a = snap ? 1 : alpha;
  view.x = prev.x + (player.x - prev.x) * a;
  view.y = prev.y + (player.y - prev.y) * a;
  view.z = prev.z + (player.z - prev.z) * a;
  syncArrows(alpha);
  syncFalls(alpha);
  syncDebris(alpha);
  syncParticles();
}
