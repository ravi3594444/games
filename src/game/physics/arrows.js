/* Arrow flight: gravity, small sub-steps so nothing is skipped through, and what it can stick in. */
import * as THREE from 'three';
import { G } from '../core/G.js';
import { scene } from '../core/renderer.js';
import { H, onCliff } from '../world/land.js';
import { colliders } from '../world/forest.js';
import { deer } from '../world/wildlife.js';
import { player } from '../game/state.js';
import { sfx } from '../game/audio.js';
import { groundAt } from './collision.js';
import { splash } from './particles.js';

const arrows = [],
  UP = new THREE.Vector3(0, 1, 0),
  dir = new THREE.Vector3();
let world = null;

/* the creature system says who can be hit and what being hit means */
export function setArrowTargets(targets) {
  world = targets;
}

export function addArrow(mesh, v, dmg) {
  arrows.push({ mesh, pos: mesh.position.clone(), prev: mesh.position.clone(), v, dmg, t: 0, stuck: false });
}

function stopArrow(a, i, keep) {
  if (keep) {
    a.stuck = true;
    a.t = 0;
    a.prev.copy(a.pos);
  } else {
    scene.remove(a.mesh);
    arrows.splice(i, 1);
  }
}

export function stepArrows(dt) {
  for (let i = arrows.length - 1; i >= 0; i--) {
    const a = arrows[i],
      p = a.pos;
    a.prev.copy(p);
    a.t += dt;
    if (a.stuck) {
      if (Math.hypot(p.x - player.x, p.z - player.z) < 1.4 && a.t > 0.4) {
        G.S.inv.arrow++;
        sfx('pluck');
        stopArrow(a, i, false);
      } else if (a.t > 25) stopArrow(a, i, false);
      continue;
    }
    if (a.t > 4) {
      stopArrow(a, i, false);
      continue;
    }
    a.v.y -= 9.8 * dt;
    const n = Math.ceil((a.v.length() * dt) / 0.25);
    let done = false;
    for (let s = 0; s < n && !done; s++) {
      const above = p.y;
      p.addScaledVector(a.v, dt / n);
      if (above >= 0 && p.y < 0 && H(p.x, p.z) < 0) splash(p.x, p.z, 0.8);
      for (const e of world.enemies) {
        if (e.state === 'dead') continue;
        const gy = e.root.position.y;
        if (Math.hypot(p.x - e.x, p.z - e.z) < e.def.rad && p.y > gy && p.y < gy + e.def.height) {
          const head = p.y > gy + e.def.height * 0.8,
            l = Math.hypot(a.v.x, a.v.z) || 1;
          world.damage(e, a.dmg * (head ? 2 : 1), a.v.x / l, a.v.z / l, head);
          stopArrow(a, i, false);
          done = true;
          break;
        }
      }
      if (done) break;
      for (const d of deer) {
        if (d.dead) continue;
        const gy = H(d.x, d.z);
        if (Math.hypot(p.x - d.x, p.z - d.z) < 0.65 && p.y > gy && p.y < gy + 1.7) {
          world.hurtDeer(d, a.dmg);
          stopArrow(a, i, false);
          done = true;
          break;
        }
      }
      if (done) break;
      const list = colliders.get(Math.floor(p.x / 6) + ',' + Math.floor(p.z / 6));
      const wood = list?.some((c) => c.r && Math.hypot(p.x - c.x, p.z - c.z) < c.r * 0.75 && p.y < H(c.x, c.z) + 5);
      if (wood || p.y < groundAt(p.x, p.z) + 0.02 || onCliff(p.x, p.z)) {
        sfx('thud');
        stopArrow(a, i, true);
        done = true;
      }
    }
    if (!done && !a.stuck) a.mesh.quaternion.setFromUnitVectors(UP, dir.copy(a.v).normalize());
  }
}

export function syncArrows(alpha) {
  for (const a of arrows) a.mesh.position.lerpVectors(a.prev, a.pos, alpha);
}
