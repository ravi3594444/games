/* Everything you can do with E, plus sleeping, the passing of days and the story beats. */
import * as THREE from 'three';
import { G } from '../core/G.js';
import { canvas, scene } from '../core/renderer.js';
import { H } from '../world/land.js';
import { trees } from '../world/forest.js';
import { bushes, mushrooms, boulders } from '../world/meadow.js';
import { cabinWorld, cabinLocal } from '../world/cabin.js';
import { truck } from '../world/truck.js';
import { rosa } from '../world/rosa.js';
import { SITES, BUILDS } from '../world/structures.js';
import { Builder, M } from '../render/builder.js';
import { player, save, PAGES, PAGE_AT } from './state.js';
import { sfx } from './audio.js';
import { toast, openModal, closeModal, row, costText, truckMenu, crateMenu } from './ui.js';
import { canPay, pay } from '../systems/inventory.js';
import { survivalMenu } from '../systems/menu.js';
import { lootInteractions, dropPack } from '../systems/loot.js';
import { siege, nearestThreat, isHordeDay, clearEnemies, resetSiege } from '../systems/enemies.js';
import { rollTasks, award } from '../systems/progression.js';
import { near } from '../physics/collision.js';
import { finishSite, nearestPlaced, placedObjects, setGate, repair, repairCost, maxHp } from './build.js';
import { gatherFiber, regrowTree, restoreBoulder } from './harvest.js';
import { leaveTruck } from './delivery.js';

const pageProps = [];

/* the journal pages out in the valley: an old satchel and a loose leaf on a flat stone */
export function buildPageProps() {
  const paper = new THREE.MeshStandardMaterial({ color: 0xf0e2bc, roughness: 0.9, emissive: 0xffc766, emissiveIntensity: 0.35 }),
    leather = new THREE.MeshStandardMaterial({ color: 0x5a3418, roughness: 0.7 });
  PAGE_AT.forEach((p) => {
    if (!p.pos) return;
    const b = new Builder();
    b.add(new THREE.DodecahedronGeometry(0.34), M.stoneD, 0, 0.1, 0, 0, 0.4, 0, 1.3, 0.7, 1);
    b.box(paper, 0.26, 0.008, 0.34, -0.08, 0.35, 0.02, 0.04, 0.35, 0.02);
    for (let i = 0; i < 5; i++) b.box(leather, 0.17, 0.003, 0.008, -0.08, 0.357, -0.08 + i * 0.045, 0.04, 0.35, 0.02);
    b.box(leather, 0.24, 0.13, 0.17, 0.2, 0.39, -0.05, 0, -0.3, -0.08);
    b.box(leather, 0.25, 0.03, 0.19, 0.2, 0.465, -0.04, 0.08, -0.3, -0.08);
    b.box(M.steel, 0.035, 0.04, 0.012, 0.228, 0.44, 0.048, 0, -0.3, -0.08);
    b.add(new THREE.TorusGeometry(0.13, 0.009, 6, 20, Math.PI), leather, 0.2, 0.45, -0.05, 0, -0.3);
    const g = b.build();
    const [x, z] = p.pos;
    g.position.set(x, H(x, z), z);
    g.visible = false;
    scene.add(g);
    pageProps.push({ p, g });
  });
}

export function updatePageProps() {
  for (const { p, g } of pageProps) {
    g.visible = !G.S.pages.includes(p.i) && (!p.need || !!G.S.built[p.need]);
  }
}

export function newDay() {
  const S = G.S;
  rollTasks();
  resetSiege();
  for (const b of bushes)
    if (!b.full && S.day - b.day >= 2) {
      b.full = true;
      b.berries.visible = true;
    }
  for (const m of mushrooms)
    if (!m.full && S.day - m.day >= 2) {
      m.full = true;
      m.mesh.visible = true;
    }
  for (const [id, day] of Object.entries(S.felled))
    if (S.day - day >= 12) {
      const t = trees[id];
      if (t) regrowTree(t);
      delete S.felled[id];
    }
  for (const [id, day] of Object.entries(S.mined)) {
    const b = boulders[id];
    if (b && S.day - day >= 6 && !near(b.x, b.z, 4)) restoreBoulder(b);
  }
}

let sleeping = false;
export function sleep() {
  if (sleeping) return;
  if (siege.active || nearestThreat() < 25) return toast('You cannot sleep. Something is out there.', 2.5);
  if (isHordeDay() && G.S.hour >= 15) return toast('The horde comes tonight. No sleeping through this one.', 3);
  sleeping = true;
  canvas.style.opacity = 0;
  setTimeout(() => {
    const S = G.S;
    if (S.hour > 5) S.day++;
    S.hour = 7;
    S.energy = 100;
    S.health = Math.min(100, S.health + 30);
    S.food = Math.max(10, S.food - 18);
    S.warmth = 100;
    newDay();
    save();
    toast('Morning of day ' + S.day + '.');
    canvas.style.opacity = 1;
    sleeping = false;
  }, 900);
}

export function checkStory() {
  const S = G.S;
  if (S.health <= 0) {
    const lost = dropPack();
    clearEnemies();
    S.hordeDay = Math.max(S.hordeDay, S.day + 2);
    S.health = 60;
    S.food = 50;
    S.warmth = 100;
    S.day++;
    S.hour = 8;
    newDay();
    [player.x, player.z] = cabinWorld(0, 0.3);
    player.y = 2;
    player.vx = player.vz = 0;
    S.money = Math.max(0, S.money - 20);
    toast('You collapsed. Rosa found you and put you to bed.' + (lost ? '<br>Half your pack lies where you fell. Go back for it.' : ''), 7);
    save();
  }
  if (!S.flags.won && S.debt <= 0 && S.built.sawmill && S.pages.length >= 4) {
    S.flags.won = true;
    save();
    openModal(
      '<h2>The valley is yours</h2><p>Rosa reads the receipt twice, then folds it into your shirt pocket. The wheel turns in the river. Smoke rises from your chimney.</p><p>"First snow\'s coming," she says. "See you next week."</p><p>You can keep living here as long as you like.</p>',
    );
  }
}

function toggleDoor() {
  const [lx, lz] = cabinLocal(player.x, player.z);
  if (G.doorOpen && Math.abs(lx) < 0.95 && Math.abs(lz - 2.5) < 0.45) return toast('Step out of the doorway first.', 1.5);
  G.doorOpen = !G.doorOpen;
  sfx('knock');
}

export function findInteraction() {
  const S = G.S;
  let best = null;
  const add = (x, z, r, text, fn) => {
    const d = Math.hypot(player.x - x, player.z - z);
    if (d < r && (!best || d < best.d)) best = { d, text, fn };
  };
  const at = (lx, lz, r, text, fn) => add(...cabinWorld(lx, lz), r, text, fn);
  at(0, 2.5, 1.7, G.doorOpen ? 'Close the door' : 'Open the door', toggleDoor);
  if (player.indoor) {
    at(-1.6, -1.2, 1.6, 'Sleep until morning', sleep);
    at(2.25, 1.95, 1.7, 'Use the workbench', () => survivalMenu('craft'));
    at(-2.4, 0.55, 1.6, 'Cook at the stove', () => survivalMenu('craft'));
  }
  for (const p of PAGE_AT) {
    if (S.pages.includes(p.i) || (p.need && !S.built[p.need])) continue;
    const [x, z] = p.pos || cabinWorld(1.75, -1.58);
    add(x, z, p.r, 'Read the old journal page', () => {
      S.pages.push(p.i);
      sfx('page');
      save();
      openModal("<h2>A page in your father's hand</h2><p>" + PAGES[p.i] + '</p>');
    });
  }
  if (G.truckState === 'wait') {
    const talk = () => truckMenu(leaveTruck);
    add(rosa.position.x, rosa.position.z, 3, 'Talk to Rosa', talk);
    add(truck.position.x, truck.position.z, 4.8, 'Load the truck with Rosa', talk);
  }
  for (const s of SITES)
    if (!S.built[s.id])
      add(s.x, s.z, 2.8, 'Build ' + s.name, () => {
        openModal(`<h2>${s.name}</h2><p>${s.desc}</p>` + row('Materials', costText(s.cost), 'go', 'Build', canPay(s.cost)), {
          go: () => {
            pay(s.cost);
            finishSite(s.id);
            sfx('build');
            closeModal();
            toast(s.name + ' is finished.');
            save();
          },
        });
      });
  lootInteractions(add);
  for (const o of placedObjects) {
    if (o.p.id === 'gate') add(o.p.x, o.p.z, 2.2, o.p.open ? 'Shut the gate' : 'Open the gate', () => setGate(o, !o.p.open));
    else if (o.p.hp < maxHp(o) * 0.85)
      add(o.p.x, o.p.z, 1.9, `Repair ${BUILDS[o.p.id].name.toLowerCase()} (${Object.entries(repairCost(o)).map(([k, v]) => v + ' ' + k).join(', ')})`, () => repair(o));
  }
  for (const b of bushes)
    if (b.full)
      add(b.x, b.z, 1.8, 'Pick berries', () => {
        b.full = false;
        b.day = S.day;
        b.berries.visible = false;
        S.inv.berry += 5;
        S.inv.fiber += 2;
        award('gather');
        sfx('pluck');
        toast('+5 berries, +2 fiber', 1.5);
      });
  for (const m of mushrooms)
    if (m.full)
      add(m.x, m.z, 1.5, 'Gather mushrooms', () => {
        m.full = false;
        m.day = S.day;
        m.mesh.visible = false;
        S.inv.mushroom += 3;
        award('gather');
        sfx('pluck');
        toast('+3 mushrooms', 1.5);
      });
  for (const p of S.placed) {
    if (p.id === 'bench')
      add(p.x, p.z, 1.6, 'Sit and rest', () => {
        S.hour += 1;
        S.energy = Math.min(100, S.energy + 35);
        toast('An hour by the water.');
      });
    if (p.id === 'crate') add(p.x, p.z, 1.7, 'Open the crate', crateMenu);
    if (p.id === 'campfire') add(p.x, p.z, 2, 'Cook at the fire', () => survivalMenu('craft'));
  }
  if (!best && G.tool === 'hand' && !player.indoor && H(player.x, player.z) > 0.3)
    best = { d: 9, text: 'Gather grass fiber', fn: gatherFiber };
  return best;
}

export function takeDownLabel() {
  const o = nearestPlaced();
  return o ? 'Take down ' + BUILDS[o.p.id].name.toLowerCase() : '';
}
