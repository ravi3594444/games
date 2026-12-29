/* Placing and removing small pieces, and finishing the big projects. */
import * as THREE from 'three';
import { G } from '../core/G.js';
import { scene } from '../core/renderer.js';
import { H } from '../world/land.js';
import { addCollider } from '../world/forest.js';
import { BUILDS, SITES, structure, siteMarks } from '../world/structures.js';
import { addEmitter, removeEmitter } from '../render/lights.js';
import { player, save } from './state.js';
import { groundAt } from './physics.js';
import { canPay, pay, toast } from './ui.js';
import { sfx } from './audio.js';

const placedObjects = []; // { p, group, colliders, emitter }
const ghostMat = new THREE.MeshBasicMaterial({ color: 0x8fe6a0, transparent: true, opacity: 0.4, depthWrite: false });

export function cancelPlacing() {
  if (G.ghost) {
    scene.remove(G.ghost);
    G.ghost.traverse((o) => o.geometry?.dispose());
  }
  G.ghost = null;
  G.placing = null;
}

export function startPlacing(id) {
  cancelPlacing();
  G.placing = id;
  G.ghost = BUILDS[id].make();
  G.ghost.traverse((o) => {
    if (o.isMesh) {
      o.material = ghostMat;
      o.castShadow = false;
    }
  });
  scene.add(G.ghost);
  G.ghostRot = player.yaw;
}

export function updateGhost() {
  const x = player.x - Math.sin(player.yaw) * 3,
    z = player.z - Math.cos(player.yaw) * 3;
  G.ghost.position.set(x, groundAt(x, z), z);
  G.ghost.rotation.y = G.ghostRot;
  ghostMat.color.set(H(x, z) < 0.2 ? 0xe66a5a : 0x8fe6a0);
}

export function placeObject(p) {
  const d = BUILDS[p.id],
    group = d.make();
  group.position.set(p.x, groundAt(p.x, p.z), p.z);
  group.rotation.y = p.ry;
  scene.add(group);
  const cos = Math.cos(p.ry),
    sin = Math.sin(p.ry);
  const solid = [];
  if (p.id === 'fence') for (let o = -1.2; o <= 1.21; o += 0.4) solid.push(addCollider(p.x + cos * o, p.z - sin * o, 0.14));
  else if (d.r) solid.push(addCollider(p.x, p.z, d.r));
  let emitter = null;
  const l = group.userData.light;
  if (l)
    emitter = addEmitter(
      p.x + l.x * cos + l.z * sin,
      group.position.y + l.y,
      p.z - l.x * sin + l.z * cos,
      l.color,
      l.power,
      l.range,
      l.flicker,
    );
  placedObjects.push({ p, group, colliders: solid, emitter });
}

export function confirmPlace() {
  const d = BUILDS[G.placing],
    { x, z } = G.ghost.position;
  if (H(x, z) < 0.2) return toast('Too wet here.');
  if (!canPay(d.cost)) {
    toast('Not enough materials.');
    return cancelPlacing();
  }
  pay(d.cost);
  const p = { id: G.placing, x, z, ry: G.ghostRot };
  G.S.placed.push(p);
  placeObject(p);
  sfx('build');
  cancelPlacing();
  save();
}

/* the placed piece within reach that is closest to the player */
export function nearestPlaced() {
  let best = null,
    bd = 1.9;
  for (const o of placedObjects) {
    const d = Math.hypot(player.x - o.p.x, player.z - o.p.z);
    if (d < bd) {
      best = o;
      bd = d;
    }
  }
  return best;
}

export function takeDown() {
  const o = nearestPlaced();
  if (!o) return;
  scene.remove(o.group);
  o.group.traverse((m) => m.geometry?.dispose());
  for (const c of o.colliders) c.r = 0;
  if (o.emitter) removeEmitter(o.emitter);
  placedObjects.splice(placedObjects.indexOf(o), 1);
  G.S.placed.splice(G.S.placed.indexOf(o.p), 1);
  const d = BUILDS[o.p.id];
  for (const [k, v] of Object.entries(d.cost)) G.S.inv[k] += v;
  toast(d.name + ' taken down. Materials back in your pack.', 2);
  sfx('knock');
  save();
}

export function finishSite(id) {
  G.S.built[id] = true;
  scene.add(structure(id));
  if (siteMarks[id]) siteMarks[id].visible = false;
  if (id === 'shed') {
    const s = SITES.find((q) => q.id === 'shed');
    // two posts' worth of firewood stack, along the shed's length
    for (const o of [-1, 0, 1]) addCollider(s.x + Math.cos(0.55) * o * 1.1, s.z - Math.sin(0.55) * o * 1.1, 0.85);
  }
  if (id === 'tower') for (const x of [-1.35, 1.35]) for (const z of [-1.35, 1.35]) addCollider(-40 + x, 24 + z, 0.25);
  if (id === 'sawmill') {
    const c = Math.cos(0.38),
      s = Math.sin(0.38);
    for (const x of [-2.4, 2.4]) for (const z of [-1.8, 1.8]) addCollider(43 + x * c + z * s, -7 - x * s + z * c, 0.22);
    for (const x of [-1.2, 0, 1.2]) addCollider(43 + x * c, -7 - x * s, 0.6); // saw bench
    addCollider(45.6, -8.05, 0.2); // axle post
    for (const k of [-1, 0, 1]) addCollider(48.9 + Math.cos(0.38) * k, -9.35 - Math.sin(0.38) * k, 0.55); // wheel
  }
}
