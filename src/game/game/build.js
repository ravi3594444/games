/* Placing and removing small pieces, and finishing the big projects. */
import * as THREE from 'three';
import { G } from '../core/G.js';
import { scene } from '../core/renderer.js';
import { H } from '../world/land.js';
import { addCollider } from '../world/forest.js';
import { BUILDS, SITES, structure, siteMarks } from '../world/structures.js';
import { addEmitter, removeEmitter } from '../render/lights.js';
import { player, save } from './state.js';
import { groundAt } from '../physics/collision.js';
import { canPay, pay, toast } from './ui.js';
import { sfx } from './audio.js';
import { award } from '../systems/progression.js';

export const placedObjects = []; // { p, group, colliders, emitter }
const ghostMat = new THREE.MeshBasicMaterial({ color: 0x8fe6a0, transparent: true, opacity: 0.4, depthWrite: false });

export function cancelPlacing() {
  if (G.ghost) {
    scene.remove(G.ghost);
    G.ghost.traverse((o) => !o.userData.shared && o.geometry?.dispose());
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

const CELL = 2.4;
export function updateGhost() {
  let x = player.x - Math.sin(player.yaw) * 3,
    z = player.z - Math.cos(player.yaw) * 3,
    ry = G.ghostRot;
  // walls snap to a square grid, sitting on cell edges, so they join into a tidy base
  if (BUILDS[G.placing].wall) {
    ry = Math.round(G.ghostRot / (Math.PI / 2)) * (Math.PI / 2);
    const across = Math.abs(Math.sin(ry)) > 0.5;
    x = across ? Math.round(x / CELL) * CELL : (Math.floor(x / CELL) + 0.5) * CELL;
    z = across ? (Math.floor(z / CELL) + 0.5) * CELL : Math.round(z / CELL) * CELL;
  }
  G.ghost.position.set(x, groundAt(x, z), z);
  G.ghost.rotation.y = ry;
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
  p.hp ??= d.hp ?? 60;
  if (p.id === 'fence' || d.wall)
    for (let o = -1.2; o <= 1.21; o += 0.4) {
      const c = addCollider(p.x + cos * o, p.z - sin * o, d.wall ? 0.24 : 0.14);
      // the middle of a gate is what opens; its two posts stay solid
      c.leaf = p.id === 'gate' && Math.abs(o) < 0.9;
      c.full = c.r;
      solid.push(c);
    }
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
  const o = { p, group, colliders: solid, emitter };
  placedObjects.push(o);
  if (p.id === 'gate') setGate(o, !!p.open, true);
}

export function confirmPlace() {
  const d = BUILDS[G.placing],
    { x, z } = G.ghost.position;
  if (H(x, z) < 0.2) return toast('Too wet here.');
  if (d.wall) {
    if (G.S.placed.some((q) => BUILDS[q.id].wall && Math.hypot(q.x - x, q.z - z) < 0.5)) return toast('There is already a wall there.', 1.5);
    const along = Math.abs(Math.sin(G.ghost.rotation.y)) > 0.5;
    const dx = Math.abs(player.x - x),
      dz = Math.abs(player.z - z);
    if (along ? dx < 0.6 && dz < 1.5 : dz < 0.6 && dx < 1.5) return toast('Step back from the line of the wall.', 1.5);
  }
  if (!canPay(d.cost)) {
    toast('Not enough materials.');
    return cancelPlacing();
  }
  pay(d.cost);
  const p = { id: G.placing, x, z, ry: G.ghost.rotation.y };
  G.S.placed.push(p);
  placeObject(p);
  sfx('build');
  cancelPlacing();
  award('place');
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

function destroy(o) {
  scene.remove(o.group);
  o.group.traverse((m) => m.geometry && !m.userData.shared && m.geometry.dispose());
  for (const c of o.colliders) c.r = 0;
  if (o.emitter) removeEmitter(o.emitter);
  const i = placedObjects.indexOf(o);
  if (i >= 0) placedObjects.splice(i, 1);
  const j = G.S.placed.indexOf(o.p);
  if (j >= 0) G.S.placed.splice(j, 1);
}

export function damagePlaced(o, amount) {
  if (!placedObjects.includes(o)) return;
  o.p.hp -= amount;
  sfx('knock');
  if (o.p.hp > 0) return;
  toast('Your ' + BUILDS[o.p.id].name.toLowerCase() + ' was destroyed!', 2.5);
  sfx('crack');
  destroy(o);
  save();
}

export function takeDown() {
  const o = nearestPlaced();
  if (!o) return;
  const d = BUILDS[o.p.id],
    whole = o.p.hp >= (d.hp ?? 60) * 0.6;
  destroy(o);
  for (const [k, v] of Object.entries(d.cost)) G.S.inv[k] += whole ? v : Math.floor(v / 2);
  toast(d.name + ' taken down. ' + (whole ? 'Materials back in your pack.' : 'It was damaged; half recovered.'), 2);
  sfx('knock');
  save();
}

export function finishSite(id) {
  if (!G.S.built[id] && G.mode === 'play') award('build');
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

export function setGate(o, open, instant = false) {
  o.p.open = open;
  for (const c of o.colliders) if (c.leaf) c.r = open ? 0 : c.full;
  const leaf = o.group.getObjectByName('leaf');
  if (leaf) leaf.rotation.y = open ? 1.7 : 0;
  if (!instant) sfx('knock');
}

export const maxHp = (o) => BUILDS[o.p.id].hp ?? 60;
export const repairCost = (o) =>
  Object.fromEntries(Object.entries(BUILDS[o.p.id].cost).map(([k, v]) => [k, Math.max(1, Math.ceil((v * (1 - o.p.hp / maxHp(o))) / 2))]));

export function repair(o) {
  const cost = repairCost(o);
  if (!canPay(cost)) return toast('Not enough materials to repair.', 2);
  pay(cost);
  o.p.hp = maxHp(o);
  sfx('build');
  toast(BUILDS[o.p.id].name + ' repaired.', 1.5);
  save();
}
