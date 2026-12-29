/* Toasts, dialogs, menus and the heads-up display. */
import { G } from '../core/G.js';
import { $ } from '../core/helpers.js';
import { canvas } from '../core/renderer.js';
import { BUILDS, SITES } from '../world/structures.js';
import { cabinWorld } from '../world/cabin.js';
import { setCargo } from '../world/truck.js';
import { ITEMS, save, order, PAGES, PAGE_HINTS, LETTERS } from './state.js';
import { sfx } from './audio.js';
import { near, nearFire } from './physics.js';

export const touchDev = matchMedia('(pointer:coarse)').matches;

export function toast(text, seconds = 3.5) {
  $('toast').innerHTML = text;
  G.toastT = seconds;
}

export const lockPointer = () => {
  if (touchDev) return;
  // raw, unaccelerated mouse input where supported; older browsers reject the option
  canvas.requestPointerLock?.({ unadjustedMovement: true })?.catch?.(() => canvas.requestPointerLock?.()?.catch?.(() => {}));
};

export const releaseKeys = { fn: () => {} };

export function openModal(html, handlers = {}) {
  const m = $('modal'),
    scroll = G.modalOpen ? m.scrollTop : 0;
  G.modalOpen = true;
  document.exitPointerLock?.();
  releaseKeys.fn();
  m.innerHTML = html + '<div style="text-align:right;margin-top:14px"><button data-a="close">Close</button></div>';
  m.style.display = 'block';
  m.scrollTop = scroll;
  m.onclick = (e) => {
    const a = e.target.closest('[data-a]');
    if (!a || a.disabled) return;
    const k = a.dataset.a;
    if (k === 'close') closeModal();
    else handlers[k]?.();
  };
}

export function closeModal() {
  G.modalOpen = false;
  $('modal').style.display = 'none';
  canvas.focus();
  if (G.mode === 'play') lockPointer();
}

export const costText = (c) =>
  Object.entries(c)
    .map(([k, v]) => `${v} ${ITEMS[k]} (${G.S.inv[k]})`)
    .join(', ');
export const canPay = (c) => Object.entries(c).every(([k, v]) => G.S.inv[k] >= v);
export const pay = (c) => {
  for (const [k, v] of Object.entries(c)) G.S.inv[k] -= v;
};
export const row = (title, sub, act, label, on = true) =>
  `<div class="row"><div><b>${title}</b><small>${sub}</small></div><button data-a="${act}" ${on ? '' : 'disabled'}>${label}</button></div>`;

export function craftMenu() {
  const S = G.S,
    wb = cabinWorld(2.25, 1.95),
    atBench = near(wb[0], wb[1], 2.6),
    mill = S.built.sawmill && near(43, -7, 6),
    fire = nearFire();
  const recipes = [
    ['Saw planks', mill ? '1 log → 4 planks (sawmill)' : '1 log → 2 planks', { log: 1 }, () => (S.inv.plank += mill ? 4 : 2), true, ''],
    ['Twist rope', 'For bridge and tower', { fiber: 5 }, () => S.inv.rope++, true, ''],
    ['Cook a meal', 'Fish + mushroom. Needs stove or campfire.', { fish: 1, mushroom: 1 }, () => S.inv.meal++, fire, 'needs fire'],
    ['Berry mash', 'Needs stove or campfire.', { berry: 6 }, () => S.inv.meal++, fire, 'needs fire'],
    [
      'Sharpen the axe',
      'Fells trees in 3 strikes. Needs workbench.',
      { iron: 2, stone: 3 },
      () => (S.sharp = true),
      atBench && !S.sharp,
      S.sharp ? 'done' : 'at workbench',
    ],
  ];
  const h = {};
  let html = '<h2>Craft</h2>';
  recipes.forEach((r, i) => {
    html += row(r[0], r[1] + ' · ' + costText(r[2]), 'c' + i, r[4] ? 'Make' : r[5], r[4] && canPay(r[2]));
    h['c' + i] = () => {
      if (!canPay(r[2])) return;
      pay(r[2]);
      r[3]();
      sfx('knock');
      save();
      craftMenu();
    };
  });
  html += '<h2 style="margin-top:14px">Eat</h2>';
  for (const [k, food, health] of [
    ['berry', 8, 2],
    ['mushroom', 7, 0],
    ['meal', 45, 25],
  ]) {
    html += row(ITEMS[k] + ' × ' + S.inv[k], `+${food} food`, 'e' + k, 'Eat', S.inv[k] > 0);
    h['e' + k] = () => {
      if (S.inv[k] < 1) return;
      S.inv[k]--;
      S.food = Math.min(100, S.food + food);
      S.health = Math.min(100, S.health + health);
      S.energy = Math.min(100, S.energy + food * 0.4);
      sfx('eat');
      craftMenu();
    };
  }
  openModal(html, h);
}

export function buildMenu(startPlacing) {
  const h = {};
  let html =
    '<h2>Build</h2><p>Choose a piece, walk, then click (or Use) to set it. R turns it, X cancels. Stand by a placed piece and press X to take it down again.</p>';
  for (const [id, d] of Object.entries(BUILDS)) {
    html += row(d.name, d.desc + ' · ' + costText(d.cost), id, 'Place', canPay(d.cost));
    h[id] = () => {
      closeModal();
      startPlacing(id);
    };
  }
  html += '<h2 style="margin-top:14px">Big projects</h2><p>Walk to the marked stakes and press E.</p>';
  for (const s of SITES)
    html += `<div class="row"><div><b>${s.name}${G.S.built[s.id] ? ' ✔' : ''}</b><small>${s.desc} · ${costText(s.cost)}</small></div></div>`;
  openModal(html, h);
}

export function crateMenu() {
  const S = G.S,
    h = {};
  let html = '<h2>Supply crate</h2><p>Everything in your crates is kept together.</p>';
  for (const [k, name] of Object.entries(ITEMS)) {
    if (!S.inv[k] && !S.store[k]) continue;
    html += `<div class="row"><div><b>${name}</b><small>pack ${S.inv[k]} · crate ${S.store[k]}</small></div><div class="btns">
      <button data-a="in-${k}" ${S.inv[k] ? '' : 'disabled'}>Store</button><button data-a="out-${k}" ${S.store[k] ? '' : 'disabled'}>Take</button></div></div>`;
    const move = (from, to) => () => {
      to[k] += from[k];
      from[k] = 0;
      sfx('knock');
      save();
      crateMenu();
    };
    h['in-' + k] = move(S.inv, S.store);
    h['out-' + k] = move(S.store, S.inv);
  }
  openModal(html, h);
}

export function journal() {
  const S = G.S;
  let html = `<h2>Journal</h2><p><b>Debt to Vell Timber:</b> ${S.debt} · <b>Money:</b> ${S.money}</p><p>You are a woodcutter in your late father's cabin at Tarn Hollow. Cut wood, load Rosa's truck each week, pay the debt, rebuild the sawmill and find the four journal pages.</p>`;
  for (let i = 0; i < 4; i++)
    html += `<p style="opacity:${S.pages.includes(i) ? 1 : 0.45}">${S.pages.includes(i) ? PAGES[i] : 'Page ' + (i + 1) + ' — ' + PAGE_HINTS[i]}</p>`;
  html +=
    '<p><small>WASD move · Shift run · Space jump · E action · Click (hold) use tool · 1-4 or wheel tools · C craft/eat · B build · X take down · J journal · V scenic view · G graphics · M mute · K screenshot · H hide interface</small></p>';
  openModal(html);
}

export function truckMenu(sendOff) {
  const S = G.S,
    o = order(S.week),
    h = {},
    bonus = S.built.shed ? 1.2 : 1,
    again = () => truckMenu(sendOff);
  let html = `<h2>Rosa's truck — week ${S.week + 1}</h2><p>${LETTERS[Math.min(S.week, 3)]}</p>`;
  const can = Object.entries(o).every(([k, v]) => S.inv[k] >= v),
    value = Math.round((o.log * 8 + o.plank * 6 + o.stone * 5 + 40) * bonus);
  if (!S.flags.loaded) {
    const need = Object.entries(o)
      .filter((e) => e[1])
      .map(([k, v]) => v + ' ' + ITEMS[k] + ' (' + S.inv[k] + ')')
      .join(', ');
    html += row('Fill the weekly order', `${need} → ${value} coins`, 'load', 'Load', can);
    h.load = () => {
      pay(o);
      S.money += value;
      S.flags.loaded = true;
      setCargo(Math.min(o.log, 18));
      sfx('coin');
      save();
      again();
    };
  } else html += '<p><b>The order is loaded.</b></p>';
  html += row('Sell 5 spare logs', `${Math.round(30 * bonus)} coins`, 'sell', 'Sell', S.inv.log >= 5);
  h.sell = () => {
    S.inv.log -= 5;
    S.money += Math.round(30 * bonus);
    sfx('coin');
    save();
    again();
  };
  for (const [k, n, price] of [
    ['iron', 2, 25],
    ['meal', 2, 18],
    ['rope', 1, 20],
  ]) {
    html += row(`Buy ${n} ${ITEMS[k]}`, price + ' coins', 'b' + k, 'Buy', S.money >= price);
    h['b' + k] = () => {
      S.money -= price;
      S.inv[k] += n;
      sfx('coin');
      save();
      again();
    };
  }
  html += row('Pay down the debt', `${S.debt} owed, you hold ${S.money}`, 'debt', 'Pay', S.money > 0 && S.debt > 0);
  h.debt = () => {
    const p = Math.min(S.money, S.debt);
    S.money -= p;
    S.debt -= p;
    sfx('coin');
    save();
    again();
  };
  html += row('Send the truck off', 'It returns in one week.', 'go', 'Goodbye');
  h.go = () => {
    closeModal();
    sendOff();
  };
  openModal(html, h);
}

/* the display is only touched when something changed: writing to the page every frame causes jank */
const shown = new Map();
function set(id, prop, value) {
  const key = id + prop;
  if (shown.get(key) === value) return;
  shown.set(key, value);
  $(id)[prop] = value;
}
const bars = {};

export function hud() {
  const S = G.S,
    h = Math.floor(S.hour),
    m = Math.floor((S.hour % 1) * 6) * 10,
    left = (S.flags.truckDay || 1) - S.day,
    truckText =
      G.truckState === 'wait'
        ? 'here now'
        : G.truckState === 'arrive'
          ? 'arriving'
          : left <= 0
            ? 'today'
            : 'in ' + left + ' day' + (left > 1 ? 's' : '');
  set('dayIcon', 'textContent', h >= 7 && h < 18 ? '☀️' : h >= 5 && h < 21 ? '🌅' : '🌙');
  set('dayText', 'textContent', `Day ${S.day} · ${h}:${String(m).padStart(2, '0')}`);
  set('dayInfo', 'textContent', `Truck ${truckText} · ${S.money} coins · debt ${S.debt}`);
  for (const k of ['health', 'energy', 'food', 'warmth']) {
    const v = Math.round(S[k]);
    if (bars[k] === v) continue;
    bars[k] = v;
    const el = $('st-' + k);
    el.classList.toggle('low', v < 25);
    el.querySelector('i').style.transform = `scaleX(${v / 100})`;
  }
  set(
    'inv',
    'innerHTML',
    Object.entries(S.inv)
      .filter(([, v]) => v > 0)
      .map(([k, v]) => `<span>${ITEMS[k]}<b>${v}</b></span>`)
      .join('') || '<span>Your pack is empty</span>',
  );
  const o = order(S.week);
  set(
    'goal',
    'textContent',
    !S.flags.loaded
      ? `Order: ${Object.entries(o)
          .filter((e) => e[1])
          .map(([k, v]) => `${Math.min(S.inv[k], v)}/${v} ${ITEMS[k]}`)
          .join(', ')}${!S.built.bridge ? ' · Later: bridge the river' : ''}`
      : 'Order loaded. Build, explore, pay the debt.',
  );
  const vignette = S.health < 30 ? 'hurt' : S.warmth < 22 ? 'cold' : '';
  set('vignette', 'className', vignette);
}

export function showPrompt(main, extra) {
  const key = touchDev ? 'Action' : 'E';
  let html = main ? `<kbd>${key}</kbd>${main}` : '';
  if (extra) html += `${main ? ' &nbsp; ' : ''}<kbd>${touchDev ? 'Use' : 'X'}</kbd>${extra}`;
  set('prompt', 'innerHTML', html);
  $('prompt').style.display = html ? 'block' : 'none';
}
