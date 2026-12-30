/* Experience, levels and the three daily tasks. Every system reports what happened through award(). */
import { G } from '../core/G.js';
import { rng } from '../core/helpers.js';
import { toast } from '../game/ui.js';
import { sfx } from '../game/audio.js';
import { RECIPES } from '../content/items.js';

export const xpNeed = (level) => 60 + (level - 1) * 55;

const XP = { chop: 2, fell: 14, mine: 3, boulder: 10, gather: 3, craft: 5, fish: 8, kill: 20, brute: 70, hunt: 25, build: 90, place: 5, loot: 15, sell: 10 };

const POOL = [
  { type: 'fell', n: 3, text: 'Fell 3 trees', coins: 12 },
  { type: 'fell', n: 6, text: 'Fell 6 trees', coins: 25, lvl: 3 },
  { type: 'mine', n: 6, text: 'Strike stone 6 times', coins: 12 },
  { type: 'gather', n: 4, text: 'Forage 4 times', coins: 10 },
  { type: 'craft', n: 3, text: 'Craft 3 things', coins: 14 },
  { type: 'kill', n: 3, text: 'Put down 3 threats', coins: 30 },
  { type: 'kill', n: 8, text: 'Put down 8 threats', coins: 60, lvl: 4 },
  { type: 'fish', n: 2, text: 'Catch 2 fish', coins: 18 },
  { type: 'hunt', n: 1, text: 'Hunt a deer', coins: 22, lvl: 2 },
  { type: 'loot', n: 1, text: 'Search a camp or crate', coins: 20 },
];

export function rollTasks() {
  const S = G.S;
  if (S.tasks && S.taskDay === S.day) return;
  const r = rng(S.day * 977 + 13),
    pool = POOL.filter((p) => S.level >= (p.lvl || 1)),
    picked = [],
    types = new Set();
  while (picked.length < 3 && types.size < new Set(pool.map((p) => p.type)).size) {
    const p = pool[(r() * pool.length) | 0];
    if (types.has(p.type)) continue;
    types.add(p.type);
    picked.push({ type: p.type, n: p.n, text: p.text, coins: p.coins, have: 0, done: false });
  }
  S.tasks = picked;
  S.taskDay = S.day;
}

export function addXp(amount) {
  const S = G.S;
  S.xp += amount;
  while (S.xp >= xpNeed(S.level)) {
    S.xp -= xpNeed(S.level);
    S.level++;
    S.health = 100;
    S.energy = 100;
    sfx('level');
    const unlocked = RECIPES.filter((r) => r.lvl === S.level).map((r) => r.name);
    toast(`<b>Level ${S.level}!</b>${unlocked.length ? '<br>New recipes: ' + unlocked.join(', ') : ''}`, 5);
  }
}

export function award(type, n = 1) {
  const S = G.S;
  if (type === 'kill' || type === 'brute') S.kills++;
  addXp((XP[type] || 0) * n);
  const key = type === 'brute' ? 'kill' : type;
  for (const t of S.tasks || []) {
    if (t.done || t.type !== key) continue;
    t.have = Math.min(t.n, t.have + n);
    if (t.have >= t.n) {
      t.done = true;
      S.money += t.coins;
      S.tasksDone++;
      addXp(40);
      sfx('coin');
      toast(`Task done: ${t.text} · +${t.coins} coins`, 3.5);
    }
  }
}
