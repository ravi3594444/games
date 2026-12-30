/* Equipment, durability, damage to the player, crafting and consuming. */
import { G } from '../core/G.js';
import { GEAR, ITEM_DEFS, ITEMS, RECIPES } from '../content/items.js';
import { toast } from '../game/ui.js';
import { sfx } from '../game/audio.js';
import { award } from './progression.js';
import { addTrauma, hurtFlash } from './fx.js';
import { cabinWorld } from '../world/cabin.js';
import { near, nearFire } from '../physics/collision.js';

export const gearIn = (slot) => {
  const g = G.S.gear[slot];
  return g ? { ...GEAR[g.id], id: g.id, left: g.dur } : null;
};

/* callbacks so the held model and hotbar can react without this module importing them */
export const onGearChange = [];
const changed = () => onGearChange.forEach((f) => f());

export function wear(slot, n = 1) {
  const g = G.S.gear[slot];
  if (!g) return;
  g.dur -= n;
  if (g.dur <= 0) {
    G.S.gear[slot] = null;
    sfx('crack');
    toast(`Your ${GEAR[g.id].name.toLowerCase()} broke. Craft another (C).`, 4);
    changed();
  }
}

export function hurtPlayer(amount) {
  const S = G.S;
  const armor = gearIn('armor');
  if (armor) {
    amount *= 1 - armor.armor;
    wear('armor', 3);
  }
  S.health -= amount;
  addTrauma(0.55);
  hurtFlash();
  sfx('hurt');
}

export function stationReady(station) {
  if (!station) return true;
  if (station === 'fire') return nearFire();
  const [x, z] = cabinWorld(2.25, 1.95);
  return near(x, z, 2.8);
}

export const sawmillNear = () => G.S.built.sawmill && near(43, -7, 6);
export const canPay = (c) => Object.entries(c).every(([k, v]) => G.S.inv[k] >= v);
export const pay = (c) => {
  for (const [k, v] of Object.entries(c)) G.S.inv[k] -= v;
};
export const give = (o) => {
  for (const [k, v] of Object.entries(o)) G.S.inv[k] += v;
};

export function recipeState(r) {
  if (G.S.level < r.lvl) return `Level ${r.lvl}`;
  if (!stationReady(r.station)) return r.station === 'fire' ? 'Needs fire' : 'At workbench';
  if (!canPay(r.cost)) return 'Missing';
  return '';
}

export function craft(id) {
  const r = RECIPES.find((q) => q.id === id);
  if (!r || recipeState(r)) return false;
  pay(r.cost);
  if (r.gives) {
    const gives = { ...r.gives };
    if (r.id === 'plank' && sawmillNear()) gives.plank *= 2;
    give(gives);
  }
  if (r.gear) {
    const g = GEAR[r.gear];
    G.S.gear[g.slot] = { id: r.gear, dur: g.dur };
    changed();
  }
  sfx('knock');
  award('craft');
  return true;
}

export function consume(k) {
  const S = G.S,
    d = ITEM_DEFS[k];
  if (!d || S.inv[k] < 1) return false;
  if (d.heal) {
    if (S.health >= 100) return toast('You are not hurt.', 1.5), false;
    S.health = Math.min(100, S.health + d.heal);
  } else if (d.food) {
    S.food = Math.min(100, S.food + d.food);
    S.health = Math.min(100, S.health + d.health);
    S.energy = Math.min(100, S.energy + d.food * 0.4);
  } else return false;
  S.inv[k]--;
  sfx('eat');
  return true;
}

/* Q: the smallest dressing that does the job.  F: the best food you carry. */
export function quickHeal() {
  const S = G.S;
  const k = S.health < 45 && S.inv.medkit > 0 ? 'medkit' : S.inv.bandage > 0 ? 'bandage' : S.inv.medkit > 0 ? 'medkit' : null;
  if (!k) return toast('No bandages. Craft one from fiber and cloth.', 2);
  if (consume(k)) toast(`Used a ${ITEMS[k].toLowerCase()}.`, 1.2);
}
export function quickEat() {
  const k = ['meal', 'berry', 'mushroom'].find((f) => G.S.inv[f] > 0);
  if (!k) return toast('Nothing to eat.', 1.5);
  if (consume(k)) toast(`Ate: ${ITEMS[k].toLowerCase()}.`, 1.2);
}
