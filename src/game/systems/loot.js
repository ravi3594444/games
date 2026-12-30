/* Abandoned camps, supply drops and the pack you leave behind when you fall. */
import * as THREE from 'three';
import { G } from '../core/G.js';
import { scene } from '../core/renderer.js';
import { H } from '../world/land.js';
import { addCollider } from '../world/forest.js';
import { player, save } from '../game/state.js';
import { walkable } from '../physics/collision.js';
import { sfx } from '../game/audio.js';
import { toast } from '../game/ui.js';
import { roll, listLoot } from '../content/items.js';
import { assets } from './assets.js';
import { give } from './inventory.js';
import { award } from './progression.js';
import { spawn } from './enemies.js';

const WANTED = [
  [34, 36],
  [-52, 6],
  [62, -34],
  [-34, 48],
];
const DROPS = [
  [20, 52],
  [-58, 30],
  [46, 22],
  [-10, 58],
  [70, -18],
];

export const camps = [];
let drop = null,
  pack = null;

/* nearest dry, walkable ground to a wished-for point */
function settle(x, z) {
  for (let r = 0; r < 30; r += 2)
    for (let a = 0; a < 6.28; a += 0.5) {
      const px = x + Math.cos(a) * r,
        pz = z + Math.sin(a) * r;
      if (walkable(px, pz) && H(px, pz) > 0.7 && H(px + 1.5, pz) > 0.5 && H(px - 1.5, pz) > 0.5) return [px, pz];
    }
  return [x, z];
}

export function buildLoot() {
  WANTED.forEach(([wx, wz], i) => {
    const [x, z] = settle(wx, wz);
    const g = assets.camp.clone(true);
    g.position.set(x, H(x, z) - 0.03, z);
    g.rotation.y = i * 1.7;
    scene.add(g);
    addCollider(x, z, 0.7);
    camps.push({ i, x, z, g, guarded: -1 });
  });
}

export function lootMarks() {
  const S = G.S;
  return {
    camps: camps.map((c) => ({ x: c.x, z: c.z, full: (S.caches[c.i] ?? -9) + 3 <= S.day })),
    drop: drop && { x: drop.x, z: drop.z },
    pack: S.pack && { x: S.pack.x, z: S.pack.z },
  };
}

function guards(x, z, n, brute) {
  for (let k = 0; k < n; k++) {
    const a = (k / n) * 6.28 + 0.6;
    const px = x + Math.cos(a) * 4,
      pz = z + Math.sin(a) * 4;
    if (walkable(px, pz)) spawn(brute && k === 0 ? 'brute' : 'walker', px, pz, { guard: true });
  }
}

/* `at` restores a crate that was already on the ground when the game was saved */
function callDrop(at) {
  const S = G.S,
    [wx, wz] = DROPS[(S.day * 7) % DROPS.length],
    [x, z] = at ? [at.x, at.z] : settle(wx, wz);
  S.drop = { x, z };
  const g = new THREE.Group();
  const crate = assets.supply_crate.clone(true);
  g.add(crate);
  const chute = new THREE.Mesh(
    new THREE.SphereGeometry(1.5, 14, 8, 0, 6.283, 0, 1.2),
    new THREE.MeshStandardMaterial({ color: 0xb8452a, side: THREE.DoubleSide, roughness: 1 }),
  );
  chute.position.y = 2.2;
  g.add(chute);
  // a tall beacon of orange smoke, visible across the valley
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.25, 0.9, 40, 8, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xff7a20, transparent: true, opacity: 0.17, depthWrite: false, side: THREE.DoubleSide, fog: false }),
  );
  beam.position.y = 20;
  beam.layers.set(1);
  g.add(beam);
  g.position.set(x, H(x, z) + (at ? 0 : 45), z);
  scene.add(g);
  drop = { x, z, g, chute, beam, landed: false, guarded: false };
  if (at) return;
  sfx('horn');
  toast('A supply drop is coming down. Follow the orange smoke.', 5);
}

function removeDrop() {
  if (!drop) return;
  scene.remove(drop.g);
  // the crate's geometry is shared with the loaded model; only the chute and beacon are ours
  for (const m of [drop.chute, drop.beam]) {
    m.geometry.dispose();
    m.material.dispose();
  }
  if (drop.col) drop.col.r = 0;
  drop = null;
}

export function dropPack() {
  const S = G.S,
    lost = {};
  for (const [k, v] of Object.entries(S.inv)) {
    const n = Math.floor(v / 2);
    if (n > 0) {
      lost[k] = n;
      S.inv[k] -= n;
    }
  }
  if (!Object.keys(lost).length) return false;
  if (S.pack) for (const [k, v] of Object.entries(S.pack.items)) lost[k] = (lost[k] || 0) + v;
  S.pack = { x: player.x, z: player.z, items: lost };
  return true;
}

export function updateLoot(dt, t) {
  const S = G.S;
  if (S.pack && !pack) {
    pack = assets.backpack.clone(true);
    pack.position.set(S.pack.x, H(S.pack.x, S.pack.z), S.pack.z);
    scene.add(pack);
  } else if (!S.pack && pack) {
    scene.remove(pack);
    pack = null;
  }
  if (S.drop && !drop) callDrop(S.drop);
  if (S.day >= S.dropDay && S.hour >= 9 && S.hour < 19) {
    S.dropDay = S.day + 3;
    removeDrop();
    callDrop();
  }
  if (drop) {
    if (!drop.landed) {
      const ground = H(drop.x, drop.z);
      drop.g.position.y = Math.max(ground, drop.g.position.y - dt * 4.5);
      drop.g.rotation.y = t * 0.4;
      drop.beam.position.y = 20;
      if (drop.g.position.y <= ground) {
        drop.landed = true;
        drop.chute.visible = false;
        drop.col = addCollider(drop.x, drop.z, 0.65);
      }
    }
    drop.beam.material.opacity = 0.14 + Math.sin(t * 2.2) * 0.04;
    if (!drop.guarded && Math.hypot(player.x - drop.x, player.z - drop.z) < 30) {
      drop.guarded = true;
      guards(drop.x, drop.z, S.day > 4 ? 4 : 3, S.day > 4);
    }
  }
  for (const c of camps) {
    const full = (S.caches[c.i] ?? -9) + 3 <= S.day;
    if (full && c.guarded !== S.day && S.day > 1 && Math.hypot(player.x - c.x, player.z - c.z) < 26) {
      c.guarded = S.day;
      guards(c.x, c.z, c.i > 1 && S.day > 3 ? 3 : 2, false);
    }
  }
}

function take(loot, title) {
  give(loot);
  sfx('page');
  toast(`${title}: ${listLoot(loot) || 'nothing left'}`, 3.5);
  save();
}

export function lootInteractions(add) {
  const S = G.S;
  for (const c of camps)
    if ((S.caches[c.i] ?? -9) + 3 <= S.day)
      add(c.x, c.z, 2.6, 'Search the abandoned camp', () => {
        S.caches[c.i] = S.day;
        take(roll('camp'), 'Camp');
        award('loot');
      });
  if (drop?.landed)
    add(drop.x, drop.z, 2.3, 'Open the supply crate', () => {
      removeDrop();
      S.drop = null;
      take(roll('drop'), 'Supply drop');
      award('loot');
    });
  if (S.pack)
    add(S.pack.x, S.pack.z, 2.2, 'Recover your pack', () => {
      const items = S.pack.items;
      S.pack = null;
      take(items, 'Recovered');
    });
}
