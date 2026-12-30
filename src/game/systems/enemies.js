/*
 * The Hollowed and the wolves: spawning, AI, the horde, player attacks, arrows and corpses.
 * Data first (TYPES), one small state machine per creature, no geometry built per frame.
 */
import * as THREE from 'three';
import { G } from '../core/G.js';
import { clamp, $ } from '../core/helpers.js';
import { scene, camera } from '../core/renderer.js';
import { H, CABIN, onCliff } from '../world/land.js';
import { cabinWorld, cabinLocal } from '../world/cabin.js';
import { colliders } from '../world/forest.js';
import { deer } from '../world/wildlife.js';
import { player, save } from '../game/state.js';
import { groundAt, collideCircle, walkable, motion } from '../game/physics.js';
import { sfx } from '../game/audio.js';
import { toast } from '../game/ui.js';
import { placedObjects, damagePlaced } from '../game/build.js';
import { burst } from '../game/harvest.js';
import { M } from '../render/builder.js';
import { roll, listLoot } from '../content/items.js';
import { assets, MAT, CREATURE, creatureMaterial } from './assets.js';
import { hurtPlayer, give } from './inventory.js';
import { award } from './progression.js';
import { addTrauma, hitStop, damageNumber, blobShadow } from './fx.js';

export const TYPES = {
  walker: { name: 'Hollowed', model: 'zombie', hp: 70, walk: 0.9, run: 2.5, dmg: 9, reach: 1.45, rate: 1.5, rad: 0.38, height: 1.8, scale: 1 },
  runner: { name: 'Hollowed runner', model: 'zombie', hp: 48, walk: 1.4, run: 4.9, dmg: 7, reach: 1.35, rate: 1.1, rad: 0.34, height: 1.7, scale: 0.94, tint: 0xf0b8a0 },
  brute: { name: 'Hollowed brute', model: 'zombie', hp: 260, walk: 0.8, run: 2.1, dmg: 24, reach: 1.9, rate: 2.2, rad: 0.6, height: 2.45, scale: 1.38, tint: 0xa8b4e0 },
  wolf: { name: 'Wolf', model: 'wolf', hp: 55, walk: 1.6, run: 6.2, dmg: 8, reach: 1.45, rate: 1.3, rad: 0.42, height: 1.05, scale: 1.05 },
};

const MAX_ALIVE = 18;
export const enemies = [];
const tinted = new Map();
/* one shared material per shirt colour, so variety costs nothing extra to compile */
const SHIRTS = [0x8a3a2e, 0x3d566e, 0x5b6236, 0x9a7a3a, 0x6c6a68, 0x4a3656].map((c) => creatureMaterial(c));
export const siege = { active: false, queue: [], next: 0, doorHp: 100 };
export let focus = null; // the creature last hit, shown in the target bar
let focusT = 0,
  ambientT = 8,
  groanT = 4;

function makeModel(def) {
  const g = assets[def.model].clone(true);
  let skin = CREATURE;
  if (def.tint) {
    if (!tinted.has(def.tint)) tinted.set(def.tint, creatureMaterial(def.tint));
    skin = tinted.get(def.tint);
  }
  const shirt = SHIRTS[(Math.random() * SHIRTS.length) | 0];
  g.traverse((o) => o.isMesh && o.material === MAT.matte && (o.material = o.userData.cloth ? shirt : skin));
  // they move every frame; a blob shadow stays steady where the shadow map would flicker
  g.traverse((o) => {
    o.castShadow = false;
    o.layers.set(1); // left out of the lake reflection: a horde would double its draw calls
  });
  const limbs = {};
  g.children.forEach((c) => c.name && (limbs[c.name] = c));
  return { g, limbs };
}

export function spawn(type, x, z, opts = {}) {
  if (enemies.filter((e) => e.state !== 'dead').length >= MAX_ALIVE) return null;
  const def = TYPES[type],
    { g, limbs } = makeModel(def);
  const root = new THREE.Group();
  g.scale.setScalar(def.scale);
  root.add(g);
  const blob = blobShadow(def.rad * 1.5);
  blob.position.y = 0.04;
  root.add(blob);
  root.position.set(x, groundAt(x, z), z);
  scene.add(root);
  const e = {
    type,
    def,
    x,
    z,
    hp: def.hp,
    root,
    g,
    limbs,
    blob,
    yaw: Math.random() * 6.28,
    state: 'wander',
    t: 0,
    cd: 0,
    wind: 0,
    step: Math.random() * 6,
    stagger: 0,
    stuck: 0,
    speed: 0,
    tx: x,
    tz: z,
    kx: 0,
    kz: 0,
    loot: null,
    ...opts,
  };
  enemies.push(e);
  return e;
}

function remove(e) {
  scene.remove(e.root);
  const i = enemies.indexOf(e);
  if (i >= 0) enemies.splice(i, 1);
  if (focus === e) focus = null;
}

export function clearEnemies() {
  for (const e of [...enemies]) remove(e);
  siege.active = false;
  siege.queue.length = 0;
}

const nearCabin = (x, z, r) => Math.hypot(x - CABIN.x, z - CABIN.z) < r;

/* a valid patch of ground on a ring around (cx, cz) */
export function findSpot(cx, cz, min, max) {
  for (let k = 0; k < 40; k++) {
    const a = Math.random() * 6.283,
      d = min + Math.random() * (max - min),
      x = cx + Math.cos(a) * d,
      z = cz + Math.sin(a) * d;
    if (walkable(x, z) && H(x, z) > 0.45 && !nearCabin(x, z, 10)) return [x, z];
  }
  return null;
}

export function nearestThreat() {
  let best = 1e9;
  for (const e of enemies)
    if (e.state !== 'dead' && e.state !== 'wander') best = Math.min(best, Math.hypot(e.x - player.x, e.z - player.z));
  return best;
}

export const isHordeDay = () => G.S.day >= G.S.hordeDay;

/* ---------- spawning ---------- */
function director(dt) {
  const S = G.S,
    night = S.hour >= 20.5 || S.hour < 5.5;

  if (!siege.active && isHordeDay() && (S.hour >= 21 || S.hour < 3)) {
    const n = S.hordeNo,
      size = Math.min(26, 6 + n * 3);
    siege.queue = [];
    for (let i = 0; i < size; i++) siege.queue.push(n > 0 && i % 5 === 4 ? 'runner' : 'walker');
    for (let i = 0; i < Math.min(3, n); i++) siege.queue.push('brute');
    siege.active = true;
    siege.next = 0;
    S.hordeNo++;
    S.hordeDay = S.day + 3;
    sfx('warhorn');
    toast('<b>The horde is here.</b><br>Hold the homestead. Walls, spikes and a shut door buy time.', 6);
    save();
  }

  if (siege.active) {
    siege.next -= dt;
    if (siege.queue.length && siege.next <= 0) {
      const p = findSpot(player.x, player.z, 24, 36);
      if (p && spawn(siege.queue[0], p[0], p[1], { horde: true, state: 'chase' })) siege.queue.shift();
      siege.next = 1.6;
    }
    const left = siege.queue.length + enemies.filter((e) => e.horde && e.state !== 'dead').length;
    if (!left || (S.hour >= 5.5 && S.hour < 18)) {
      for (const e of enemies) e.horde = false;
      siege.active = false;
      siege.queue.length = 0;
      if (!left) {
        const reward = 30 + S.hordeNo * 15;
        S.money += reward;
        sfx('level');
        toast(`<b>You held.</b> The horde is broken · +${reward} coins`, 5);
      } else toast('Dawn. The last of them slink back into the trees.', 4);
      save();
    }
    return;
  }

  if (S.hour >= 19.5 && S.hour < 21 && !S.flags.nightHint) {
    S.flags.nightHint = true;
    toast('Dusk. The Hollowed walk at night.<br>Craft a spear (C), shut the door, or sneak (Z).', 7);
  }
  if (isHordeDay() && S.hour >= 7 && S.hour < 18 && S.hordeWarned !== S.day) {
    S.hordeWarned = S.day;
    toast('<b>The horde comes tonight.</b><br>Walls, spikes, arrows, bandages. You have until 21:00.', 6);
  }

  ambientT -= dt;
  if (ambientT > 0) return;
  ambientT = night ? 7 : 22;
  const wild = enemies.filter((e) => !e.guard && e.state !== 'dead').length;
  // the first evening is quiet: Rosa is still on the road and you have no weapon yet
  if (S.day === 1 && (S.hour < 22 && S.hour > 6)) return;
  const want = night ? Math.min(7, 2 + Math.floor(S.day / 2)) : S.day > 2 ? 2 : 0;
  if (wild >= want) return;
  const p = findSpot(player.x, player.z, night ? 28 : 45, night ? 48 : 70);
  if (!p) return;
  const roll_ = Math.random();
  const type = night && S.day > 1 && roll_ < 0.28 ? 'wolf' : S.day > 3 && roll_ > 0.84 ? 'runner' : 'walker';
  spawn(type, p[0], p[1]);
  if (type === 'wolf' && S.day > 4) spawn('wolf', p[0] + 2, p[1] + 1);
}

/* ---------- AI ---------- */
function goal(e) {
  if (player.indoor && !G.doorOpen) {
    const [x, z] = cabinWorld(0, 3.15);
    return { x, z, door: true };
  }
  if (player.indoor) {
    const [lx, lz] = cabinLocal(e.x, e.z);
    if (!(Math.abs(lx) < 0.5 && lz < 3.6)) {
      const [x, z] = cabinWorld(0, 3.2);
      return { x, z };
    }
  }
  // round the cabin rather than grind along its walls
  const [lx, lz] = cabinLocal(e.x, e.z);
  const [, pz] = cabinLocal(player.x, player.z);
  if (Math.abs(lx) < 5 && lz < 0 && pz > 3) {
    const [x, z] = cabinWorld(lx < 0 ? -5.5 : 5.5, 2);
    return { x, z, via: true };
  }
  return { x: player.x, z: player.z, player: true };
}

function turnTowards(e, dx, dz, rate) {
  const want = Math.atan2(dx, dz),
    d = Math.atan2(Math.sin(want - e.yaw), Math.cos(want - e.yaw));
  e.yaw += clamp(d, -rate, rate);
}

function move(e, dx, dz, speed, dt) {
  const len = Math.hypot(dx, dz) || 1,
    base = Math.atan2(dx / len, dz / len),
    step = speed * dt;
  for (const bend of [0, 0.6, -0.6, 1.3, -1.3, 2.2]) {
    const a = base + bend,
      x = e.x + Math.sin(a) * step,
      z = e.z + Math.cos(a) * step;
    if (!walkable(x, z, e.x, e.z)) continue;
    const p = { x, z };
    collideCircle(p, e.def.rad, !G.doorOpen);
    const got = Math.hypot(p.x - e.x, p.z - e.z);
    if (got < step * 0.45 && bend !== 2.2) continue;
    e.x = p.x;
    e.z = p.z;
    turnTowards(e, Math.sin(a), Math.cos(a), dt * 7);
    return got;
  }
  return 0;
}

/* distance to a piece; walls and fences are 2.4 m segments, not points */
function pieceDistance(o, x, z) {
  const dx = x - o.p.x,
    dz = z - o.p.z;
  if (!['palisade', 'stonewall', 'gate', 'fence'].includes(o.p.id)) return Math.hypot(dx, dz);
  const ax = Math.cos(o.p.ry),
    az = -Math.sin(o.p.ry),
    k = clamp(dx * ax + dz * az, -1.2, 1.2);
  return Math.hypot(dx - ax * k, dz - az * k);
}

function obstacle(e) {
  let best = null,
    bd = e.def.rad + 0.9;
  for (const o of placedObjects) {
    if (o.p.id === 'spikes') continue;
    const d = pieceDistance(o, e.x, e.z);
    if (d < bd) {
      bd = d;
      best = o;
    }
  }
  return best;
}

function think(e, dt) {
  const def = e.def,
    dist = Math.hypot(player.x - e.x, player.z - e.z),
    night = G.S.hour >= 20 || G.S.hour < 6;
  e.cd -= dt;
  if (e.stagger > 0) {
    e.stagger -= dt;
    e.speed = 0;
    e.wind = 0;
    return;
  }
  if (e.state === 'wander') {
    let sight = player.indoor ? 6 : (night ? 19 : 12) * (def.model === 'wolf' ? 1.25 : 1) * (motion.sneaking ? 0.35 : motion.running ? 1.3 : 1);
    // sneaking up from behind: they only notice you when you are all but touching them
    const facing = ((player.x - e.x) * Math.sin(e.yaw) + (player.z - e.z) * Math.cos(e.yaw)) / (dist || 1);
    if (motion.sneaking && facing < 0.25) sight = 1;
    if (dist < sight) {
      e.state = 'chase';
      sfx(def.model === 'wolf' ? 'growl' : 'groan');
      // wolves hunt as a pack
      if (def.model === 'wolf') for (const o of enemies) if (o.type === 'wolf' && o.state === 'wander' && Math.hypot(o.x - e.x, o.z - e.z) < 14) o.state = 'chase';
    }
    e.t -= dt;
    if (e.t < 0) {
      e.t = 3 + Math.random() * 6;
      e.tx = e.x + (Math.random() - 0.5) * 12;
      e.tz = e.z + (Math.random() - 0.5) * 12;
    }
    const dx = e.tx - e.x,
      dz = e.tz - e.z;
    e.speed = Math.hypot(dx, dz) > 0.6 ? def.walk : 0;
    if (e.speed) move(e, dx, dz, e.speed, dt);
    return;
  }
  if (!e.horde && dist > 45) {
    e.state = 'wander';
    return;
  }

  // winding up an attack: a readable warning before the damage lands
  if (e.wind > 0) {
    e.wind -= dt;
    e.speed = 0;
    if (e.wind <= 0) strike(e);
    return;
  }
  const g = goal(e),
    dx = g.x - e.x,
    dz = g.z - e.z,
    d = Math.hypot(dx, dz);
  const inReach = g.player ? d < def.reach && Math.abs(player.y - groundAt(e.x, e.z)) < 1.6 : g.door && d < 0.9 + def.rad;
  if (inReach) {
    e.speed = 0;
    turnTowards(e, dx, g.door ? -1e-3 + CABIN.z - e.z : dz, dt * 8);
    if (e.cd <= 0) {
      e.wind = def.model === 'wolf' ? 0.32 : 0.55;
      e.hitTarget = g.door ? 'door' : 'player';
    }
    return;
  }
  e.speed = night || e.horde || dist < 7 ? def.run : def.walk * 1.4;
  move(e, dx, dz, e.speed, dt);
  // progress is measured towards the target: pacing back and forth along a wall counts as stuck
  const gained = d - Math.hypot(g.x - e.x, g.z - e.z);
  e.stuck = gained < e.speed * dt * 0.35 ? e.stuck + dt : Math.max(0, e.stuck - dt * 0.5);
  if (e.stuck > 0.35 && e.cd <= 0) {
    const o = obstacle(e);
    if (o) {
      e.wind = 0.5;
      e.hitTarget = o;
      turnTowards(e, o.p.x - e.x, o.p.z - e.z, 7);
    }
  }
}

function strike(e) {
  const def = e.def;
  e.cd = def.rate;
  e.lunge = 0.3;
  if (e.hitTarget === 'player') {
    if (Math.hypot(player.x - e.x, player.z - e.z) < def.reach + 0.45 && G.mode === 'play' && !G.modalOpen) hurtPlayer(def.dmg);
  } else if (e.hitTarget === 'door') {
    if (G.doorOpen) return;
    siege.doorHp -= def.dmg * 0.6;
    sfx('knock');
    addTrauma(0.2);
    if (siege.doorHp <= 0) {
      G.doorOpen = true;
      siege.doorHp = 100;
      sfx('crack');
      toast('<b>The door gave way!</b>', 3);
    }
  } else if (e.hitTarget?.p) damagePlaced(e.hitTarget, def.dmg);
}

/* ---------- damage ---------- */
export function damage(e, amount, fx = 0, fz = 0, head = false) {
  if (e.state === 'dead') return;
  e.hp -= amount;
  focus = e;
  focusT = 5;
  const big = e.type === 'brute';
  e.stagger = big ? 0.08 : 0.28;
  e.kx = fx * (big ? 1.2 : 4);
  e.kz = fz * (big ? 1.2 : 4);
  if (e.state === 'wander') e.state = 'chase';
  const y = e.root.position.y + e.def.height * 0.75;
  damageNumber(e.x, y + 0.2, e.z, (head ? '✦ ' : '') + Math.round(amount), head ? 'crit' : '');
  burst(e.x - fx * 0.2, y - 0.2, e.z - fz * 0.2, M.berry, 9, 0.55);
  sfx('hit');
  if (e.hp <= 0) kill(e);
}

function kill(e) {
  e.state = 'dead';
  e.t = 0;
  e.loot = roll(e.type);
  e.blob.visible = false;
  hitStop(0.05);
  addTrauma(0.25);
  sfx(e.def.model === 'wolf' ? 'yelp' : 'die');
  award(e.type === 'brute' ? 'brute' : 'kill');
}

function collect(o) {
  if (!Object.keys(o.loot).length) return (o.loot = null);
  give(o.loot);
  toast(listLoot(o.loot), 2);
  sfx('pluck');
  o.loot = null;
}

/* ---------- player attacks ---------- */
const forward = () => [-Math.sin(player.yaw), -Math.cos(player.yaw)];

/* returns true when the swing landed on something alive */
export function meleeAttack(dmg, reach) {
  const [fx, fz] = forward();
  let best = null,
    bd = 1e9;
  const consider = (o, rad, isDeer) => {
    const dx = o.x - player.x,
      dz = o.z - player.z,
      d = Math.hypot(dx, dz);
    if (d - rad < reach && d < bd && (dx * fx + dz * fz) / (d || 1) > (d < 1.2 ? 0.2 : 0.62)) {
      best = { o, isDeer };
      bd = d;
    }
  };
  for (const e of enemies) if (e.state !== 'dead') consider(e, e.def.rad, false);
  const stealth = motion.sneaking && best && !best.isDeer && best.o.state === 'wander';
  for (const d of deer) if (!d.dead) consider(d, 0.55, true);
  if (!best) return false;
  addTrauma(0.3);
  hitStop(0.035);
  if (best.isDeer) hurtDeer(best.o, dmg);
  else damage(best.o, stealth ? dmg * 3 : dmg, fx, fz, stealth);
  return true;
}

function hurtDeer(d, dmg) {
  d.hp = (d.hp ?? 60) - dmg;
  d.mode = 'flee';
  d.t = 6;
  damageNumber(d.x, H(d.x, d.z) + 1.5, d.z, Math.round(dmg));
  burst(d.x, H(d.x, d.z) + 0.9, d.z, M.berry, 8, 0.5);
  sfx('hit');
  if (d.hp <= 0) {
    d.dead = true;
    d.deadDay = G.S.day;
    d.loot = roll('deer');
    d.speed = 0;
    award('hunt');
    sfx('thud');
  }
}

/* rifle: instant hit along the view ray; trees and ground stop it, and the noise draws a crowd */
export function fireShot(dmg) {
  camera.getWorldDirection(dir);
  const o = camera.position;
  addTrauma(0.55);
  sfx('shot');
  for (const e of enemies)
    if (e.state === 'wander' && Math.hypot(e.x - player.x, e.z - player.z) < 55) e.state = 'chase';
  for (let d = 0.6; d < 70; d += 0.3) {
    const x = o.x + dir.x * d,
      y = o.y + dir.y * d,
      z = o.z + dir.z * d;
    const e = enemies.find((q) => q.state !== 'dead' && Math.hypot(x - q.x, z - q.z) < q.def.rad && y > q.root.position.y && y < q.root.position.y + q.def.height);
    if (e) {
      const head = y > e.root.position.y + e.def.height * 0.8,
        l = Math.hypot(dir.x, dir.z) || 1;
      return damage(e, dmg * (head ? 2 : 1), dir.x / l, dir.z / l, head);
    }
    const beast = deer.find((q) => !q.dead && Math.hypot(x - q.x, z - q.z) < 0.65 && y > H(q.x, q.z) && y < H(q.x, q.z) + 1.7);
    if (beast) return hurtDeer(beast, dmg);
    const list = colliders.get(Math.floor(x / 6) + ',' + Math.floor(z / 6));
    const solid = list?.some((c) => c.r && Math.hypot(x - c.x, z - c.z) < c.r * 0.75 && y < H(c.x, c.z) + 5);
    if (solid || y < groundAt(x, z)) return burst(x, Math.max(y, groundAt(x, z)) + 0.05, z, solid ? M.end : M.stone, 8, 0.5);
  }
}

const arrows = [];
const UP = new THREE.Vector3(0, 1, 0),
  dir = new THREE.Vector3();

export function fireArrow(dmg) {
  camera.getWorldDirection(dir);
  const mesh = assets.arrow.clone(true);
  mesh.traverse((o) => o.layers.set(1));
  const p = camera.position;
  mesh.position.set(p.x + dir.x * 0.5, p.y - 0.1 + dir.y * 0.5, p.z + dir.z * 0.5);
  mesh.quaternion.setFromUnitVectors(UP, dir);
  scene.add(mesh);
  arrows.push({ mesh, v: dir.clone().multiplyScalar(42).add(new THREE.Vector3(0, 1.1, 0)), dmg, t: 0, stuck: false });
  sfx('bow');
}

function stopArrow(a, i, keep) {
  if (keep) {
    a.stuck = true;
    a.t = 0;
  } else {
    scene.remove(a.mesh);
    arrows.splice(i, 1);
  }
}

function updateArrows(dt) {
  for (let i = arrows.length - 1; i >= 0; i--) {
    const a = arrows[i],
      p = a.mesh.position;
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
      p.addScaledVector(a.v, dt / n);
      for (const e of enemies) {
        if (e.state === 'dead') continue;
        const gy = e.root.position.y;
        if (Math.hypot(p.x - e.x, p.z - e.z) < e.def.rad && p.y > gy && p.y < gy + e.def.height) {
          const head = p.y > gy + e.def.height * 0.8,
            l = Math.hypot(a.v.x, a.v.z) || 1;
          damage(e, a.dmg * (head ? 2 : 1), a.v.x / l, a.v.z / l, head);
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
          hurtDeer(d, a.dmg);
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

/* ---------- animation ---------- */
function animate(e, dt, t) {
  const L = e.limbs,
    wolf = e.def.model === 'wolf';
  e.step += dt * (e.speed * (wolf ? 2.3 : 3.1) + 0.001);
  const amp = Math.min(wolf ? 0.75 : 0.55, e.speed * 0.3),
    s = Math.sin(e.step);
  e.lunge = Math.max(0, (e.lunge || 0) - dt);
  const windK = e.wind > 0 ? 1 - e.wind / 0.55 : 0;
  if (wolf) {
    if (L.legFL) {
      L.legFL.rotation.x = s * amp;
      L.legFR.rotation.x = Math.sin(e.step + 0.7) * amp;
      L.legBL.rotation.x = Math.sin(e.step + Math.PI) * amp;
      L.legBR.rotation.x = Math.sin(e.step + Math.PI + 0.7) * amp;
      L.tail.rotation.y = Math.sin(t * 3 + e.step) * 0.3;
      L.head.rotation.x = e.wind > 0 ? 0.35 : e.lunge > 0 ? -0.35 : Math.sin(t * 2 + e.x) * 0.06;
    }
    e.g.position.z = e.lunge * 1.1 - windK * 0.15;
    e.g.position.y = e.speed > 3 ? Math.abs(Math.sin(e.step)) * 0.09 : 0;
  } else if (L.legL) {
    L.legL.rotation.x = s * amp;
    L.legR.rotation.x = -s * amp;
    const reach = e.state === 'wander' ? 0 : -0.55;
    const raise = e.wind > 0 ? -1.6 * windK : e.lunge > 0 ? 0.35 : 0;
    L.armL.rotation.x = reach + raise + Math.sin(e.step * 0.5 + 1) * 0.16;
    L.armR.rotation.x = reach + raise - Math.sin(e.step * 0.5) * 0.16;
    L.head.rotation.z = Math.sin(t * 1.3 + e.z) * 0.13;
    L.head.rotation.x = 0.08 + Math.sin(t * 2.1 + e.x) * 0.06;
    e.g.rotation.x = e.stagger > 0 ? -0.18 : 0.07 + (e.speed > 3.5 ? 0.18 : 0);
    e.g.rotation.z = s * amp * 0.09;
    e.g.position.y = Math.abs(s) * amp * 0.07;
  }
}

/* ---------- frame ---------- */
export function updateEnemies(dt, t) {
  director(dt);
  const day = G.S.hour >= 6.5 && G.S.hour < 19;
  for (let i = enemies.length - 1; i >= 0; i--) {
    const e = enemies[i],
      dist = Math.hypot(player.x - e.x, player.z - e.z);
    if (e.state === 'dead') {
      e.t += dt;
      const fall = Math.min(1, e.t * 2.6);
      if (e.def.model === 'wolf') e.g.rotation.z = fall * 1.5;
      else e.g.rotation.x = -fall * 1.52;
      e.g.position.y = fall * 0.16 - Math.max(0, e.t - (e.loot ? 40 : 4)) * 0.25;
      if (e.loot && dist < 2.3) collect(e);
      else if (e.loot && e.t < 40 && Math.random() < dt * 1.4) burst(e.x, e.root.position.y + 0.3, e.z, M.ember, 1, 0.45);
      if (e.t > (e.loot ? 43 : 7)) remove(e);
      continue;
    }
    if ((day && !e.guard && !e.horde && dist > 38) || (!e.horde && dist > 95)) {
      remove(e);
      continue;
    }
    think(e, dt);
    // knockback eases out
    if (Math.abs(e.kx) + Math.abs(e.kz) > 0.05) {
      const p = { x: e.x + e.kx * dt, z: e.z + e.kz * dt };
      if (walkable(p.x, p.z, e.x, e.z)) {
        collideCircle(p, e.def.rad, !G.doorOpen);
        e.x = p.x;
        e.z = p.z;
      }
      const k = Math.exp(-dt * 8);
      e.kx *= k;
      e.kz *= k;
    }
    // personal space: the crowd spreads instead of stacking into one body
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
    if (dist < e.def.rad + 0.3 && dist > 1e-4) {
      e.x = player.x + ((e.x - player.x) / dist) * (e.def.rad + 0.3);
      e.z = player.z + ((e.z - player.z) / dist) * (e.def.rad + 0.3);
    }
    for (const o of placedObjects)
      if (o.p.id === 'spikes' && Math.hypot(o.p.x - e.x, o.p.z - e.z) < 1.05) {
        o.tick = (o.tick || 0) + dt;
        e.slow = 0.3;
        if (o.tick > 0.6) {
          o.tick = 0;
          damage(e, 14);
          damagePlaced(o, 3);
        }
      }
    const y = groundAt(e.x, e.z);
    e.root.position.x = e.x;
    e.root.position.z = e.z;
    e.root.position.y += (y - e.root.position.y) * Math.min(1, dt * 12);
    e.root.rotation.y = e.yaw;
    e.root.visible = dist < 110;
    animate(e, dt, t);
  }
  for (const d of deer) {
    if (d.dead && d.loot && Math.hypot(player.x - d.x, player.z - d.z) < 2.3) collect(d);
    if (d.dead && G.S.day > d.deadDay + 1) {
      d.dead = false;
      d.hp = 60;
      d.loot = null;
    }
  }
  updateArrows(dt);
  updateTargetBar(dt);
  groanT -= dt;
  if (groanT < 0) {
    groanT = 3.5 + Math.random() * 4;
    const close = enemies.find((e) => e.state !== 'dead' && Math.hypot(e.x - player.x, e.z - player.z) < 16);
    if (close) sfx(close.def.model === 'wolf' ? 'growl' : 'groan');
  }
}

function updateTargetBar(dt) {
  const el = $('target');
  focusT -= dt;
  if (!focus || focusT <= 0 || focus.state === 'dead') {
    el.style.display = 'none';
    return;
  }
  el.style.display = 'block';
  if (el.dataset.name !== focus.def.name) {
    el.dataset.name = focus.def.name;
    el.firstElementChild.textContent = focus.def.name;
  }
  el.querySelector('i').style.transform = `scaleX(${clamp(focus.hp / focus.def.hp, 0, 1)})`;
}

export function resetSiege() {
  siege.doorHp = 100;
}
