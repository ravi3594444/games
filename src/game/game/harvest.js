/* Tools in hand, and everything you gather with them: trees, stone, fish. */
import * as THREE from 'three';
import { G } from '../core/G.js';
import { $ } from '../core/helpers.js';
import { scene, camera } from '../core/renderer.js';
import { H } from '../world/land.js';
import { Builder, M } from '../render/builder.js';
import { trees, spruceSets, TRUNK, leafMat, trunkMat, setTreeVisible, shakeTree } from '../world/forest.js';
import { boulders } from '../world/meadow.js';
import { player, save } from './state.js';
import { sfx } from './audio.js';
import { toast } from './ui.js';
import { motion } from './physics.js';
import { addTrauma } from '../systems/fx.js';
import { HOTBAR, SLOT_NAMES } from '../content/items.js';
import { assets, icon } from '../systems/assets.js';
import { gearIn, wear, onGearChange } from '../systems/inventory.js';
import { meleeAttack, fireArrow, fireShot } from '../systems/enemies.js';
import { award } from '../systems/progression.js';

let bowWait = 0,
  bowPull = 0,
  flash,
  flashTime = 0;
const hand = new THREE.Group(),
  toolMeshes = {};
let bobber, line;
const tip = new THREE.Vector3();
const falling = [],
  chips = [];

export function buildTools() {
  camera.add(hand);
  const skin = new THREE.MeshStandardMaterial({ color: 0xb57a58, roughness: 0.7 });
  /* a right fist round a handle that runs up the y axis */
  const grip = (b) => {
    const finger = (i) => {
      const y = -0.152 + i * 0.025,
        reach = 0.031 - (i === 0 ? 0.002 : 0);
      // each finger curls from the knuckle on the right, round the far side of the handle
      b.add(new THREE.TorusGeometry(reach, 0.0115, 8, 20, Math.PI * 1.3), skin, 0, y, 0, -Math.PI / 2);
      const end = Math.PI * 1.3;
      b.add(new THREE.SphereGeometry(0.0115, 10, 8), skin, Math.cos(end) * reach, y, -Math.sin(end) * reach);
      b.add(new THREE.SphereGeometry(0.0145, 10, 8), skin, reach + 0.002, y, 0.002);
    };
    for (let i = 0; i < 4; i++) finger(i);
    b.add(new THREE.CapsuleGeometry(0.022, 0.068, 6, 14), skin, 0.028, -0.116, 0.022, 0, 0, 0, 0.85, 1, 1.05);
    // thumb laid across the near side of the handle
    b.add(new THREE.CapsuleGeometry(0.0135, 0.036, 6, 10), skin, 0.016, -0.069, 0.03, 0, 0, 1.0);
    b.add(new THREE.CapsuleGeometry(0.012, 0.028, 6, 10), skin, -0.012, -0.058, 0.027, 0, 0, 1.45);
    // wrist, cuff and sleeve running back towards the elbow
    b.cyl(skin, 0.028, 0.033, 0.07, 0.036, -0.175, 0.045, 0.75, 0, 0.25, 14);
    b.cyl(M.linen, 0.04, 0.041, 0.032, 0.047, -0.211, 0.077, 0.85, 0, 0.3, 16);
    b.cyl(M.cloth, 0.043, 0.058, 0.32, 0.087, -0.315, 0.182, 0.95, 0, 0.33, 16);
  };
  const make = (name, fill) => {
    const b = new Builder();
    grip(b);
    fill?.(b);
    const g = b.build(false, false);
    g.traverse((o) => o.layers.set(1));
    if (name === 'axe' || name === 'pick' || name === 'melee') g.rotation.y = 0.95;
    toolMeshes[name] = g;
    hand.add(g);
  };
  make('axe');
  make('pick');
  make('melee');
  make('hand');
  make('rod', (b) => {
    b.cyl(M.log, 0.006, 0.02, 1.35, 0, 0.42, -0.28, -0.55);
    b.cyl(M.metal, 0.035, 0.035, 0.04, 0, 0.02, -0.045, 0, 0, Math.PI / 2, 16);
  });
  toolMeshes.bow = new THREE.Group();
  hand.add(toolMeshes.bow);

  const b = new Builder();
  b.add(new THREE.SphereGeometry(0.07, 14, 10), M.berry, 0, 0.035, 0);
  b.add(new THREE.SphereGeometry(0.068, 14, 10, 0, 6.3, 1.57, 1.57), M.linen, 0, 0.033, 0);
  b.cyl(M.linen, 0.008, 0.008, 0.09, 0, 0.13, 0);
  bobber = b.build(false);
  bobber.visible = false;
  scene.add(bobber);
  line = new THREE.Line(
    new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(3 * 12), 3)),
    new THREE.LineBasicMaterial({ color: 0xd9d4c4, transparent: true, opacity: 0.7 }),
  );
  line.frustumCulled = false;
  line.visible = false;
  line.layers.set(1);
  scene.add(line);

  const chipGeo = new THREE.BoxGeometry(0.07, 0.025, 0.04);
  for (let i = 0; i < 80; i++) {
    const m = new THREE.Mesh(chipGeo, M.end);
    m.visible = false;
    m.userData = { v: new THREE.Vector3(), life: 0 };
    scene.add(m);
    chips.push(m);
  }

  HOTBAR.forEach((key, i) => {
    const btn = document.createElement('button');
    btn.dataset.t = key;
    btn.onclick = () => setTool(key);
    btn.innerHTML = `<kbd>${i + 1}</kbd><span></span><em><i></i></em>`;
    $('tools').appendChild(btn);
  });
  flash = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.075),
    new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.95, depthWrite: false, fog: false }),
  );
  flash.scale.set(1, 1, 1.9);
  flash.layers.set(1);
  flash.visible = false;
  flash.position.set(-0.03, 0.02, -0.82);
  hand.add(flash);
  onGearChange.push(refreshTools);
}

/* swap the held models and hotbar pictures to match the equipped gear */
export function refreshTools() {
  for (const slot of ['axe', 'pick', 'melee', 'bow']) {
    const holder = toolMeshes[slot],
      g = gearIn(slot);
    if (holder.userData.model) holder.remove(holder.userData.model);
    holder.userData.model = null;
    if (!g) continue;
    const m = assets[g.id].clone(true);
    m.traverse((o) => {
      o.layers.set(1);
      o.castShadow = false;
    });
    if (g.id === 'spear') {
      m.rotation.set(-1.3, 0.1, 0);
      m.position.set(0.04, -0.1, 0.06);
      m.scale.setScalar(0.85);
    }
    if (g.id === 'machete') m.position.y = -0.05;
    if (g.id === 'rifle') {
      m.rotation.set(0.02, 0.06, 0);
      m.position.set(0, -0.04, 0);
    } else if (slot === 'bow') {
      // canted and low on the left, curve showing, so it frames the target without covering it
      m.rotation.set(-0.12, 0.62, 0.55);
      m.position.set(-0.56, -0.02, -0.22);
      m.scale.setScalar(0.72);
    }
    holder.userData.model = m;
    holder.add(m);
  }
  for (const btn of $('tools').children) {
    const slot = btn.dataset.t,
      g = gearIn(slot);
    btn.querySelector('span').innerHTML = g ? icon(g.id) : `<small>${SLOT_NAMES[slot]}</small>`;
    btn.title = g ? g.name : SLOT_NAMES[slot];
    btn.classList.toggle('empty', !g && slot !== 'hand' && slot !== 'rod');
  }
  updateDurability();
}

export function updateDurability() {
  for (const btn of $('tools').children) {
    const g = gearIn(btn.dataset.t),
      bar = btn.lastElementChild;
    const v = g ? g.left / g.dur : 0;
    bar.style.display = g ? 'block' : 'none';
    bar.firstElementChild.style.transform = `scaleX(${v})`;
  }
}

export function setTool(t) {
  G.tool = t;
  for (const [k, m] of Object.entries(toolMeshes)) m.visible = k === t;
  stopFishing();
  [...$('tools').children].forEach((b) => b.classList.toggle('on', b.dataset.t === t));
}
export function nextTool(dir) {
  setTool(HOTBAR[(HOTBAR.indexOf(G.tool) + dir + HOTBAR.length) % HOTBAR.length]);
}

let nextChip = 0;
export function burst(x, y, z, mat, count = 14, force = 1) {
  for (let i = 0; i < count; i++) {
    const m = chips[nextChip++ % chips.length];
    m.material = mat;
    m.position.set(x, y, z);
    m.userData.v.set((Math.random() - 0.5) * 3 * force, (1 + Math.random() * 2.5) * force, (Math.random() - 0.5) * 3 * force);
    m.userData.life = 1.1;
    m.visible = true;
  }
}

export function swingTool() {
  if (G.swing > 0 || G.tool === 'rod' || G.tool === 'bow') return;
  if (G.tool !== 'hand' && !G.S.gear[G.tool]) {
    toast(G.tool === 'melee' ? 'No weapon yet. Craft a spear (C).' : 'It is broken or missing. Craft a new one (C).', 2);
    return;
  }
  G.swing = 0.001;
  G.swingHit = false;
}

export function shoot() {
  if (bowWait > 0) return;
  const g = gearIn('bow');
  if (!g) return toast('No bow yet. Craft one at level 2.', 2);
  const ammo = g.ammo || 'arrow';
  if (G.S.inv[ammo] < 1) return toast(g.gun ? 'Out of bullets.' : 'Out of arrows.', 1.5);
  bowWait = g.gun ? 1.15 : 0.85;
  bowPull = 1;
  G.S.inv[ammo]--;
  if (g.gun) {
    flashTime = 0.07;
    fireShot(g.dmg);
  } else fireArrow(g.dmg);
  wear('bow');
  updateDurability();
}

/* what the current tool would hit, if anything */
export function target() {
  const fx = -Math.sin(player.yaw),
    fz = -Math.cos(player.yaw);
  const pick = (list, reach) => {
    let best = null,
      bd = 1e9;
    for (const o of list) {
      if (!o.alive) continue;
      const dx = o.x - player.x,
        dz = o.z - player.z,
        d = dx * dx + dz * dz;
      if (d > 16 || d >= bd) continue;
      const len = Math.sqrt(d);
      if (len < reach(o) && (dx * fx + dz * fz) / (len || 1) > 0.6) {
        best = o;
        bd = d;
      }
    }
    return best;
  };
  if (G.tool === 'axe' && G.S.gear.axe) return pick(trees, (o) => (o.far ? 0 : 2.1 + o.s * 0.4));
  if (G.tool === 'pick' && G.S.gear.pick) return pick(boulders, (o) => 2 + o.s);
  return null;
}

export function gatherFiber() {
  if (G.S.energy < 2) return toast('Too tired.');
  if (H(player.x, player.z) <= 0.3 || player.indoor) return;
  G.S.energy -= 2;
  G.S.inv.fiber += 1;
  const flint = Math.random() < 0.28;
  if (flint) G.S.inv.stone += 1;
  sfx('pluck');
  toast(flint ? '+1 fiber, +1 stone' : '+1 fiber', 1);
  award('gather');
}

function hit() {
  const slot = G.tool,
    g = gearIn(slot),
    S = G.S;
  // anything alive in front of you comes first
  if (meleeAttack(g ? g.dmg : 6, g ? g.reach : 1.7)) {
    if (g) wear(slot);
    S.energy = Math.max(0, S.energy - 1);
    updateDurability();
    return;
  }
  if (slot === 'hand') return gatherFiber();
  const o = target();
  if (!o || !g) return;
  const fx = -Math.sin(player.yaw),
    fz = -Math.cos(player.yaw);
  if (S.energy < (slot === 'axe' ? 3 : 4)) return toast('Too tired. Eat or sleep.');
  addTrauma(0.4);
  if (slot === 'axe') {
    S.energy -= 3;
    sfx('chop');
    burst(o.x - fx * 0.3, H(o.x, o.z) + 1.1, o.z - fz * 0.3, M.end);
    o.hp -= g.power;
    award('chop');
    if (o.hp <= 0) fell(o, fx, fz);
    else shakeTree(o);
  } else {
    S.energy -= 4;
    sfx('clink');
    burst(o.x - fx * o.s * 0.8, H(o.x, o.z) + 0.6, o.z - fz * o.s * 0.8, M.stone);
    o.hp -= g.power;
    S.inv.stone += 2;
    award('mine');
    if (Math.random() < 0.2) {
      S.inv.iron++;
      toast('+2 stone, +1 iron', 1.5);
    } else toast('+2 stone', 1.2);
    o.mesh.scale.multiplyScalar(g.power > 1 ? 0.78 : 0.88);
    if (o.hp <= 0) {
      removeBoulder(o, S.day);
      award('boulder');
    }
  }
  wear(slot);
  updateDurability();
}

export function removeBoulder(b, day) {
  b.alive = false;
  b.mesh.visible = false;
  b.col.r = 0;
  G.S.mined[b.id] = day;
}
export function restoreBoulder(b) {
  b.alive = true;
  b.hp = 4;
  b.mesh.visible = true;
  b.mesh.scale.setScalar(b.s);
  b.col.r = b.s * 0.85;
  delete G.S.mined[b.id];
}

/* a felled tree leaves a solid stump */
export function clearTree(t) {
  t.alive = false;
  t.col.r = 0.3 * t.s;
  setTreeVisible(t, false);
  const b = new Builder();
  b.cyl(M.bark, 0.22 * t.s, 0.34 * t.s, 0.5, 0, 0.22, 0, 0, 0, 0, 14);
  b.add(new THREE.CircleGeometry(0.22 * t.s, 14), M.end, 0, 0.472, 0, -Math.PI / 2);
  for (let i = 0; i < 5; i++) {
    const a = i * 1.26;
    b.cyl(
      M.bark,
      0.03,
      0.1 * t.s,
      0.5 * t.s,
      Math.cos(a) * 0.34 * t.s,
      0.05,
      Math.sin(a) * 0.34 * t.s,
      Math.sin(a) * 1.2,
      0,
      -Math.cos(a) * 1.2,
      7,
    );
  }
  t.stump = b.build();
  t.stump.position.set(t.x, H(t.x, t.z) - 0.06, t.z);
  scene.add(t.stump);
}
export function regrowTree(t) {
  t.alive = true;
  t.hp = 5;
  t.col.r = 0.3 * t.s + 0.08;
  setTreeVisible(t, true);
  if (t.stump) {
    scene.remove(t.stump);
    t.stump.traverse((m) => m.geometry?.dispose());
    t.stump = null;
  }
}

/* instanced meshes of one, so they reuse the forest's shaders: no stall on the first tree felled */
function loneTree(t) {
  const g = new THREE.Group(),
    leaves = new THREE.InstancedMesh(spruceSets[t.vr][0], leafMat, 1),
    trunk = new THREE.InstancedMesh(TRUNK, trunkMat, 1),
    at = new THREE.Matrix4().makeScale(0.9 + t.tint * 0.25, 1, 0.9 + t.tint * 0.25);
  leaves.setMatrixAt(0, at);
  leaves.setColorAt(0, new THREE.Color().setHSL(0.2 + t.tint * 0.13, 0.25, 0.6 + t.tint * 0.25));
  trunk.setMatrixAt(0, at);
  leaves.castShadow = trunk.castShadow = true;
  g.add(leaves, trunk);
  g.position.set(t.x, t.y + 0.3, t.z);
  g.scale.setScalar(t.s);
  g.children.forEach((m) => (m.rotation.y = t.rot));
  return g;
}

function fell(t, fx, fz) {
  const n = Math.round(2 + t.s * 3);
  G.S.felled[t.id] = G.S.day;
  clearTree(t);
  const g = loneTree(t);
  falling.push({ g, t, axis: new THREE.Vector3(fz, 0, -fx), a: 0, v: 0.12, n, fx, fz, rest: 0 });
  scene.add(g);
  // the logs are yours from this moment, so saving or quitting mid-fall loses nothing
  G.S.inv.log += n;
  award('fell');
  sfx('crack');
  save();
}

/* ---------- fishing ---------- */
function waterAhead() {
  const fx = -Math.sin(player.yaw),
    fz = -Math.cos(player.yaw);
  for (let d = 2.5; d < 7; d += 1) if (H(player.x + fx * d, player.z + fz * d) < -0.3) return [player.x + fx * d, player.z + fz * d];
  return null;
}
function stopFishing() {
  G.fishing = null;
  if (bobber) bobber.visible = false;
}
export function doFish() {
  const f = G.fishing;
  if (!f) {
    const w = waterAhead();
    if (!w) return toast('Face the water to cast.');
    G.fishing = { x: w[0], z: w[1], px: player.x, pz: player.z, t: 0, bite: 3 + Math.random() * 7, bitten: false };
    bobber.visible = true;
    sfx('plop');
    toast('Wait for the float to dip, then click again.', 3);
    return;
  }
  if (f.t > f.bite && f.t < f.bite + 1.6) {
    G.S.inv.fish++;
    award('fish');
    toast('A fish! 🐟');
    sfx('splash');
    save();
  } else toast('Nothing this time.', 1.5);
  G.S.energy = Math.max(0, G.S.energy - 2);
  stopFishing();
}

const sway = { x: 0, y: 0, yaw: 0, pitch: 0 };
export function updateHarvest(dt, t) {
  bowWait = Math.max(0, bowWait - dt);
  bowPull = Math.max(0, bowPull - dt * 3.5);
  flashTime -= dt;
  flash.visible = flashTime > 0 && G.tool === 'bow';
  flash.rotation.z = t * 40;
  if (G.swing > 0) {
    G.swing += dt * (gearIn(G.tool)?.rate || 2.1);
    if (G.swing > 0.45 && !G.swingHit) {
      G.swingHit = true;
      hit();
    }
    if (G.swing >= 1) G.swing = 0;
  }
  const s = G.swing,
    sw = s > 0 ? (s < 0.3 ? (-s / 0.3) * 0.6 : s < 0.5 ? -0.6 + ((s - 0.3) / 0.2) * 2 : 1.4 * (1 - (s - 0.5) / 0.5)) : 0;
  // the tool lags a little behind quick looks and swings with your stride
  const k = 1 - Math.exp(-dt * 10);
  sway.x += (THREE.MathUtils.clamp((player.yaw - sway.yaw) * 0.25, -0.05, 0.05) - sway.x) * k;
  sway.y += (THREE.MathUtils.clamp((sway.pitch - player.pitch) * 0.25, -0.04, 0.04) - sway.y) * k;
  sway.yaw = player.yaw;
  sway.pitch = player.pitch;
  const narrow = camera.aspect < 1 ? 0.15 : 0.35;
  hand.position.set(narrow + sway.x, -0.19 + Math.sin(t * 1.8) * 0.004 + sway.y - motion.bob * 0.35, -0.62);
  hand.scale.setScalar(camera.aspect < 1 ? 0.74 : 0.88);
  hand.rotation.set(-0.25 - sw * 0.95, -0.15, 0.12 + sw * 0.2);
  if (G.tool === 'melee' && G.S?.gear.melee?.id === 'spear') {
    // a spear thrusts instead of chopping
    hand.rotation.set(-0.1 - sw * 0.1, -0.05, 0.08);
    hand.position.z -= sw * 0.42;
    hand.position.x -= Math.max(0, sw) * 0.12;
  } else if (G.tool === 'bow') {
    hand.rotation.set(bowPull * (G.S?.gear.bow?.id === 'rifle' ? 0.22 : 0.12), 0.05, 0);
    hand.position.z += bowPull * 0.07;
  }
  hand.visible = G.mode === 'play';

  for (let i = falling.length - 1; i >= 0; i--) {
    const f = falling[i];
    if (f.a < 1.5) {
      f.v += dt * (0.25 + Math.sin(f.a) * 1.8);
      f.a = Math.min(1.5, f.a + f.v * dt);
      f.g.quaternion.setFromAxisAngle(f.axis, -f.a);
      if (f.a >= 1.5) {
        sfx('thud');
        for (let d = 2; d < 9; d += 2)
          burst(f.t.x + f.fx * d * f.t.s, H(f.t.x + f.fx * d, f.t.z + f.fz * d) + 0.3, f.t.z + f.fz * d * f.t.s, M.bark, 6, 0.8);
        if (Math.hypot(player.x - f.t.x, player.z - f.t.z) < 14) addTrauma(0.6);
        toast(`Timber! +${f.n} logs`);
      }
    } else {
      f.rest += dt;
      if (f.rest > 0.9) {
        scene.remove(f.g);
        f.g.children.forEach((m) => m.dispose());
        falling.splice(i, 1);
      }
    }
  }
  for (const c of chips) {
    if (!c.visible) continue;
    const u = c.userData;
    u.v.y -= 9 * dt;
    c.position.addScaledVector(u.v, dt);
    c.rotation.x += dt * 8;
    c.rotation.z += dt * 5;
    u.life -= dt;
    if (u.life < 0) c.visible = false;
  }
  const f = G.fishing;
  line.visible = !!f;
  if (f) {
    camera.updateMatrixWorld();
    // the rod runs from the grip up and away; this is its far end
    hand.localToWorld(tip.set(0, 0.99, -0.63));
    const points = line.geometry.attributes.position;
    for (let i = 0; i < points.count; i++) {
      const k = i / (points.count - 1);
      points.setXYZ(
        i,
        THREE.MathUtils.lerp(tip.x, bobber.position.x, k),
        THREE.MathUtils.lerp(tip.y, bobber.position.y + 0.17, k) - Math.sin(k * Math.PI) * 0.25,
        THREE.MathUtils.lerp(tip.z, bobber.position.z, k),
      );
    }
    points.needsUpdate = true;
    f.t += dt;
    const bit = f.t > f.bite && f.t < f.bite + 1.6;
    if (bit && !f.bitten) {
      f.bitten = true;
      sfx('bite');
      toast('Now! Click!', 1.4);
    }
    bobber.position.set(f.x, bit ? -0.07 + Math.sin(t * 25) * 0.03 : Math.sin(t * 2) * 0.012, f.z);
    if (f.t > f.bite + 1.6) {
      f.bite = f.t + 3 + Math.random() * 5;
      f.bitten = false;
    }
    if (Math.hypot(player.x - f.px, player.z - f.pz) > 1.5) stopFishing();
  }
}
