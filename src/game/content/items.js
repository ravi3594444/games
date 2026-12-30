/*
 * All balance data lives here. To add an item: add it to ITEM_DEFS, give it a model in
 * assets/sculta/build.mjs with the same name, then reference it from a recipe or a drop.
 */
export const ITEM_DEFS = {
  log: { name: 'Logs', desc: 'Felled spruce. Planks, building, and the truck order.' },
  plank: { name: 'Planks', desc: 'Sawn timber. The sawmill doubles your yield.' },
  stone: { name: 'Stone', desc: 'From boulders, or lucky finds in the grass.' },
  iron: { name: 'Iron', desc: 'Boulders, wreckage and Rosa. Makes the good tools.' },
  fiber: { name: 'Fiber', desc: 'Bushes, or pull grass with empty hands.' },
  rope: { name: 'Rope', desc: 'Twisted fiber.' },
  cloth: { name: 'Cloth', desc: 'Torn from the Hollowed, or found in camps.' },
  hide: { name: 'Hide', desc: 'From deer and wolves. Makes armour.' },
  scrap: { name: 'Scrap', desc: 'Rusted parts from the Hollowed and supply crates.' },
  berry: { name: 'Berries', desc: 'A light snack.', food: 8, health: 2 },
  mushroom: { name: 'Mushrooms', desc: 'Better cooked.', food: 7, health: 0 },
  fish: { name: 'Raw fish', desc: 'Cook it first.' },
  meat: { name: 'Raw meat', desc: 'Cook it first.' },
  meal: { name: 'Cooked meal', desc: 'Filling and warm.', food: 45, health: 25 },
  bandage: { name: 'Bandage', desc: 'Stops the worst of it. +35 health.', heal: 35 },
  medkit: { name: 'Medkit', desc: 'Full dressing. +90 health.', heal: 90 },
  arrow: { name: 'Arrows', desc: 'Ammunition for the bow.' },
  bullet: { name: 'Bullets', desc: 'Ammunition for the hunting rifle.' },
};

export const ITEMS = Object.fromEntries(Object.entries(ITEM_DEFS).map(([k, v]) => [k, v.name]));

/* slot: which hotbar slot the gear goes in; dur: hits before it breaks */
export const GEAR = {
  axe_stone: { slot: 'axe', name: 'Stone hatchet', dmg: 18, reach: 2.2, power: 1, dur: 90, desc: 'Father’s spare. It will do.' },
  axe_iron: { slot: 'axe', name: 'Iron felling axe', dmg: 30, reach: 2.3, power: 1.7, dur: 260, desc: 'Three strikes a tree.' },
  pick_stone: { slot: 'pick', name: 'Stone pick', dmg: 14, reach: 2.2, power: 1, dur: 80, desc: 'Cracks boulders, slowly.' },
  pick_iron: { slot: 'pick', name: 'Iron pickaxe', dmg: 24, reach: 2.3, power: 2, dur: 240, desc: 'Twice the bite.' },
  spear: { slot: 'melee', name: 'Stone spear', dmg: 30, reach: 3.1, rate: 1.9, dur: 70, desc: 'Keeps teeth at a distance.' },
  machete: { slot: 'melee', name: 'Machete', dmg: 48, reach: 2.5, rate: 2.5, dur: 180, desc: 'Fast and cruel.' },
  bow: { slot: 'bow', name: 'Hunting bow', dmg: 44, dur: 120, desc: 'Quiet. Uses arrows. Head shots hit twice as hard.' },
  rifle: { slot: 'bow', name: 'Hunting rifle', dmg: 95, dur: 90, ammo: 'bullet', gun: true, desc: 'Drops most things in one shot. Everything nearby will hear it.' },
  vest: { slot: 'armor', name: 'Hide vest', armor: 0.4, dur: 260, desc: 'Takes 40% off every bite.' },
};

export const HOTBAR = ['axe', 'pick', 'melee', 'bow', 'rod', 'hand'];
export const SLOT_NAMES = { axe: 'Axe', pick: 'Pickaxe', melee: 'Weapon', bow: 'Ranged', rod: 'Rod', hand: 'Hands', armor: 'Armour' };

/*
 * station: null (anywhere) | 'fire' (stove or campfire) | 'bench' (cabin workbench)
 * gives: items to add; gear: equipment to equip at full durability
 */
export const RECIPES = [
  { id: 'plank', name: 'Saw planks', lvl: 1, cost: { log: 1 }, gives: { plank: 2 }, cat: 'Materials' },
  { id: 'rope', name: 'Twist rope', lvl: 1, cost: { fiber: 5 }, gives: { rope: 1 }, cat: 'Materials' },
  { id: 'axe_stone', name: 'Stone hatchet', lvl: 1, cost: { fiber: 6, stone: 3 }, gear: 'axe_stone', cat: 'Gear' },
  { id: 'pick_stone', name: 'Stone pick', lvl: 1, cost: { fiber: 4, log: 2 }, gear: 'pick_stone', cat: 'Gear' },
  { id: 'spear', name: 'Stone spear', lvl: 1, cost: { log: 1, stone: 1, fiber: 3 }, gear: 'spear', cat: 'Gear' },
  { id: 'bow', name: 'Hunting bow', lvl: 2, cost: { log: 3, rope: 2 }, gear: 'bow', cat: 'Gear' },
  { id: 'arrow', name: 'Arrows ×8', lvl: 2, cost: { log: 1, stone: 1, fiber: 2 }, gives: { arrow: 8 }, cat: 'Gear' },
  { id: 'rifle', name: 'Hunting rifle', lvl: 5, cost: { iron: 8, scrap: 10, log: 2 }, gear: 'rifle', station: 'bench', cat: 'Gear' },
  { id: 'bullet', name: 'Bullets ×6', lvl: 5, cost: { iron: 1, scrap: 2 }, gives: { bullet: 6 }, station: 'bench', cat: 'Gear' },
  { id: 'vest', name: 'Hide vest', lvl: 3, cost: { hide: 4, rope: 1, cloth: 2 }, gear: 'vest', cat: 'Gear' },
  { id: 'axe_iron', name: 'Iron felling axe', lvl: 3, cost: { iron: 3, log: 2, rope: 1 }, gear: 'axe_iron', station: 'bench', cat: 'Gear' },
  { id: 'pick_iron', name: 'Iron pickaxe', lvl: 3, cost: { iron: 3, log: 2, rope: 1 }, gear: 'pick_iron', station: 'bench', cat: 'Gear' },
  { id: 'machete', name: 'Machete', lvl: 4, cost: { iron: 4, scrap: 5, cloth: 1 }, gear: 'machete', station: 'bench', cat: 'Gear' },
  { id: 'meal_fish', name: 'Fish supper', lvl: 1, cost: { fish: 1, mushroom: 1 }, gives: { meal: 1 }, station: 'fire', cat: 'Food' },
  { id: 'meal_meat', name: 'Roast meat', lvl: 1, cost: { meat: 1 }, gives: { meal: 1 }, station: 'fire', cat: 'Food' },
  { id: 'meal_berry', name: 'Berry mash', lvl: 1, cost: { berry: 6 }, gives: { meal: 1 }, station: 'fire', cat: 'Food' },
  { id: 'bandage', name: 'Bandage', lvl: 1, cost: { fiber: 4, cloth: 1 }, gives: { bandage: 1 }, cat: 'Medical' },
  { id: 'medkit', name: 'Medkit', lvl: 4, cost: { bandage: 2, cloth: 2, berry: 4 }, gives: { medkit: 1 }, cat: 'Medical' },
];

/* loot tables: [item, min, max, chance] */
export const LOOT = {
  walker: [['cloth', 1, 2, 0.6], ['scrap', 1, 2, 0.45], ['iron', 1, 1, 0.08], ['bandage', 1, 1, 0.08]],
  runner: [['cloth', 1, 2, 0.7], ['scrap', 1, 2, 0.4], ['berry', 2, 4, 0.3]],
  brute: [['scrap', 3, 6, 1], ['iron', 1, 3, 0.9], ['cloth', 2, 4, 0.8], ['medkit', 1, 1, 0.3]],
  wolf: [['hide', 1, 2, 1], ['meat', 1, 2, 0.8]],
  deer: [['hide', 2, 3, 1], ['meat', 2, 3, 1]],
  camp: [['cloth', 1, 3, 0.8], ['scrap', 1, 3, 0.7], ['rope', 1, 2, 0.5], ['bandage', 1, 2, 0.45], ['arrow', 3, 8, 0.5], ['iron', 1, 2, 0.3], ['meal', 1, 2, 0.35], ['bullet', 1, 3, 0.2]],
  drop: [['iron', 3, 6, 1], ['scrap', 4, 8, 1], ['medkit', 1, 2, 0.8], ['arrow', 8, 16, 0.8], ['meal', 2, 3, 0.9], ['rope', 2, 3, 0.6], ['cloth', 2, 4, 0.7], ['bullet', 4, 9, 0.7]],
};

export function roll(table, rand = Math.random) {
  const out = {};
  for (const [k, min, max, chance] of LOOT[table]) {
    if (rand() < chance) out[k] = (out[k] || 0) + min + Math.floor(rand() * (max - min + 1));
  }
  return out;
}

export const listLoot = (o) =>
  Object.entries(o)
    .map(([k, v]) => `+${v} ${ITEMS[k].toLowerCase()}`)
    .join(', ');
