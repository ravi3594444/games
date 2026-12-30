/* The survival menu: backpack, crafting, building, tasks and journal in one tabbed window. */
import { G } from '../core/G.js';
import { $ } from '../core/helpers.js';
import { ITEM_DEFS, ITEMS, GEAR, RECIPES, SLOT_NAMES } from '../content/items.js';
import { BUILDS, SITES } from '../world/structures.js';
import { openModal, closeModal } from '../game/ui.js';
import { save, PAGES, PAGE_HINTS, order } from '../game/state.js';
import { icon } from './assets.js';
import { craft, consume, recipeState, gearIn, sawmillNear } from './inventory.js';
import { xpNeed } from './progression.js';

const SORTS = ['type', 'amount', 'name'];
const TABS = { pack: 'Backpack', craft: 'Craft', build: 'Build', tasks: 'Tasks', journal: 'Journal' };
let selected = null,
  category = 'All',
  place = () => {};
export const setPlacer = (fn) => (place = fn);

const chips = (cost) =>
  Object.entries(cost)
    .map(([k, v]) => `<span class="chip ${G.S.inv[k] >= v ? '' : 'short'}" title="${ITEMS[k]}">${icon(k, 'mini')}${Math.min(G.S.inv[k], 999)}/${v}</span>`)
    .join('');

const gearCard = (slot) => {
  const g = gearIn(slot);
  return `<div class="equip ${g ? '' : 'empty'}">${g ? icon(g.id) : '<span class="ico"></span>'}<div><small>${SLOT_NAMES[slot]}</small><b>${g ? g.name : 'Empty'}</b>${
    g ? `<em><i style="width:${(g.left / GEAR[g.id].dur) * 100}%"></i></em>` : ''
  }</div></div>`;
};

function packTab(h) {
  const S = G.S,
    sort = SORTS.includes(S.sort) ? S.sort : 'type',
    owned = Object.keys(ITEM_DEFS).filter((k) => S.inv[k] > 0);
  // "type" is the declaration order in ITEM_DEFS: materials, then food, then medicine and ammo
  if (sort === 'amount') owned.sort((a, b) => S.inv[b] - S.inv[a]);
  if (sort === 'name') owned.sort((a, b) => ITEMS[a].localeCompare(ITEMS[b]));
  h.sort = () => {
    S.sort = SORTS[(SORTS.indexOf(sort) + 1) % SORTS.length];
    survivalMenu('pack');
  };
  if (!owned.includes(selected)) selected = owned[0] || null;
  let slots = owned
    .map((k) => {
      h['sel-' + k] = () => {
        selected = k;
        survivalMenu('pack');
      };
      return `<button class="slot ${k === selected ? 'on' : ''}" data-a="sel-${k}" title="${ITEMS[k]}">${icon(k)}<b>${S.inv[k]}</b></button>`;
    })
    .join('');
  for (let i = owned.length; i < 20; i++) slots += '<div class="slot blank"></div>';
  let detail = '<p>Your pack is empty. Cut a tree, search a camp.</p>';
  if (selected) {
    const d = ITEM_DEFS[selected],
      usable = d.food || d.heal;
    h.use = () => {
      if (consume(selected)) survivalMenu('pack');
    };
    detail = `${icon(selected, 'big')}<h3>${d.name}</h3><p>${d.desc}</p>${d.food ? `<p class="stat">+${d.food} food</p>` : ''}${
      usable ? `<button class="primary" data-a="use">${d.heal ? 'Use' : 'Eat'}</button>` : ''
    }`;
  }
  return `<div class="equipRow">${['axe', 'pick', 'melee', 'bow', 'armor'].map(gearCard).join('')}</div>
    <div class="sortRow"><button data-a="sort">⇅ Sort: ${sort}</button></div>
    <div class="pack"><div class="grid">${slots}</div><div class="detail">${detail}</div></div>`;
}

function craftTab(h) {
  const S = G.S,
    cats = ['All', 'Gear', 'Materials', 'Food', 'Medical'];
  let html = '<div class="cats">';
  for (const c of cats) {
    h['cat-' + c] = () => {
      category = c;
      survivalMenu('craft');
    };
    html += `<button class="${c === category ? 'on' : ''}" data-a="cat-${c}">${c}</button>`;
  }
  html += '</div><div class="cards">';
  const list = RECIPES.filter((r) => category === 'All' || r.cat === category);
  const rank = (r) => ({ '': 0, Missing: 1 })[recipeState(r)] ?? 2;
  for (const r of [...list].sort((a, b) => rank(a) - rank(b) || a.lvl - b.lvl)) {
    const why = recipeState(r),
      key = r.gear || Object.keys(r.gives)[0],
      mult = r.id === 'plank' && sawmillNear() ? ' ×4' : r.id === 'plank' ? ' ×2' : '';
    const worn = r.gear && S.gear[GEAR[r.gear].slot]?.id === r.gear;
    h['mk-' + r.id] = () => {
      if (craft(r.id)) {
        save();
        survivalMenu('craft');
      }
    };
    html += `<div class="card ${why ? 'off' : ''}">${icon(key)}<div class="info"><b>${r.name}${mult}</b>${
      r.gear ? `<small>${GEAR[r.gear].desc}</small>` : ''
    }<div>${chips(r.cost)}</div></div><button data-a="mk-${r.id}" ${why ? 'disabled' : ''}>${why && why !== 'Missing' ? why : worn ? 'Renew' : 'Make'}</button></div>`;
  }
  return html + '</div>';
}

function buildTab(h) {
  const S = G.S;
  let html = '<p>Choose a piece, walk, then click to set it. R turns it, X cancels. Stand by a placed piece and press X to take it down.</p><div class="cards">';
  for (const [id, d] of Object.entries(BUILDS)) {
    const ok = Object.entries(d.cost).every(([k, v]) => S.inv[k] >= v);
    h['pl-' + id] = () => {
      closeModal();
      place(id);
    };
    html += `<div class="card ${ok ? '' : 'off'}"><div class="info"><b>${d.name}</b><small>${d.desc}</small><div>${chips(d.cost)}</div></div><button data-a="pl-${id}" ${ok ? '' : 'disabled'}>Place</button></div>`;
  }
  html += '</div><h2>Big projects</h2><p>Walk to the marked stakes and press E.</p><div class="cards">';
  for (const s of SITES)
    html += `<div class="card ${S.built[s.id] ? 'done' : ''}"><div class="info"><b>${s.name}${S.built[s.id] ? ' ✔' : ''}</b><small>${s.desc}</small>${S.built[s.id] ? '' : `<div>${chips(s.cost)}</div>`}</div></div>`;
  return html + '</div>';
}

function tasksTab() {
  const S = G.S;
  const o = order(S.week);
  let html = `<p><b>Level ${S.level}</b> · ${S.xp}/${xpNeed(S.level)} XP · ${S.kills} kills · ${S.tasksDone} tasks done</p><h2>Today</h2>`;
  for (const t of S.tasks || [])
    html += `<div class="row ${t.done ? 'done' : ''}"><div><b>${t.done ? '✔ ' : ''}${t.text}</b><small>${t.have}/${t.n} · ${t.coins} coins + XP</small></div></div>`;
  html += `<h2>This week's truck order</h2><p>${Object.entries(o)
    .filter((e) => e[1])
    .map(([k, v]) => `${v} ${ITEMS[k]}`)
    .join(', ')}${S.flags.loaded ? ' — loaded ✔' : ''}</p>`;
  const night = S.hordeDay - S.day;
  html += `<h2>The horde</h2><p>${night <= 0 ? '<b>Tonight at 21:00.</b> Build walls and spikes, stock bandages and arrows.' : `Comes in ${night} night${night > 1 ? 's' : ''}.`}</p>`;
  return html;
}

function journalTab() {
  const S = G.S;
  let html = `<p><b>Debt to Vell Timber:</b> ${S.debt} · <b>Money:</b> ${S.money}</p><p>Cut wood, load Rosa's truck each week, pay the debt, rebuild the sawmill and find the four journal pages. At night the Hollowed come out of the trees. Every third night they come together.</p>`;
  for (let i = 0; i < 4; i++)
    html += `<p style="opacity:${S.pages.includes(i) ? 1 : 0.45}">${S.pages.includes(i) ? PAGES[i] : 'Page ' + (i + 1) + ' — ' + PAGE_HINTS[i]}</p>`;
  return (
    html +
    '<h2>Controls</h2><p><small>WASD move · Shift run · Space jump · E action · Click use tool / strike / shoot (4 = bow or rifle) · 1–6 or wheel hotbar · Q bandage · F eat · Tab or I backpack · C craft · B build · X take down · J journal · T tasks · Z sneak · M map · N mute · V scenic view · G graphics · K screenshot · H hide interface</small></p>'
  );
}

export function survivalMenu(tab = 'pack') {
  const h = {};
  const body = { pack: packTab, craft: craftTab, build: buildTab, tasks: tasksTab, journal: journalTab }[tab](h);
  let head = '<div class="tabs">';
  for (const [k, name] of Object.entries(TABS)) {
    h['tab-' + k] = () => survivalMenu(k);
    head += `<button class="${k === tab ? 'on' : ''}" data-a="tab-${k}">${name}</button>`;
  }
  openModal(head + '</div>' + body, h);
  $('modal').classList.add('wide');
}
