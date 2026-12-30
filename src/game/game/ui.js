/* Toasts, dialogs, menus and the heads-up display. */
import { G } from '../core/G.js';
import { $ } from '../core/helpers.js';
import { canvas } from '../core/renderer.js';
import { setCargo } from '../world/truck.js';
import { ITEMS, save, order, LETTERS } from './state.js';
import { canPay, pay } from '../systems/inventory.js';
import { icon } from '../systems/assets.js';
import { award, xpNeed } from '../systems/progression.js';
import { siege } from '../systems/enemies.js';
import { updateDurability } from './harvest.js';
export { canPay, pay };
import { sfx } from './audio.js';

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
  m.classList.remove('wide');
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
export const row = (title, sub, act, label, on = true) =>
  `<div class="row"><div><b>${title}</b><small>${sub}</small></div><button data-a="${act}" ${on ? '' : 'disabled'}>${label}</button></div>`;

export function crateMenu() {
  const S = G.S,
    h = {};
  let html =
    '<h2>Supply crate</h2><p>Everything in your crates is kept together.</p><div class="sortRow"><button data-a="all-in">Store all materials</button> <button data-a="all-out">Take all</button></div>';
  const moveAll = (from, to, keys) => () => {
    for (const k of keys) {
      to[k] += from[k];
      from[k] = 0;
    }
    sfx('knock');
    save();
    crateMenu();
  };
  // food, dressings and arrows stay in your pack: you do not want to be caught without them
  h['all-in'] = moveAll(S.inv, S.store, ['log', 'plank', 'stone', 'iron', 'fiber', 'rope', 'cloth', 'hide', 'scrap']);
  h['all-out'] = moveAll(S.store, S.inv, Object.keys(ITEMS));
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
      award('sell', 3);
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
  html += row('Sell 4 hides', `${Math.round(36 * bonus)} coins`, 'hide', 'Sell', S.inv.hide >= 4);
  h.hide = () => {
    S.inv.hide -= 4;
    S.money += Math.round(36 * bonus);
    sfx('coin');
    save();
    again();
  };
  for (const [k, n, price] of [
    ['arrow', 10, 15],
    ['cloth', 3, 14],
    ['bandage', 2, 22],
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
    ['log', 'plank', 'stone', 'iron', 'fiber', 'rope', 'cloth', 'hide', 'scrap']
      .filter((k) => S.inv[k] > 0)
      .map((k) => `<span title="${ITEMS[k]}">${icon(k, 'mini')}<b>${S.inv[k]}</b></span>`)
      .join(''),
  );
  const food = S.inv.meal + S.inv.berry + S.inv.mushroom,
    heals = S.inv.bandage + S.inv.medkit;
  set(
    'quick',
    'innerHTML',
    `<button data-k="KeyQ" title="Heal (Q)"><kbd>Q</kbd>${icon(S.inv.bandage || !S.inv.medkit ? 'bandage' : 'medkit')}<b>${heals}</b></button>` +
      `<button data-k="KeyF" title="Eat (F)"><kbd>F</kbd>${icon(S.inv.meal ? 'meal' : 'berry')}<b>${food}</b></button>` +
      `<button data-k="Tab" title="Backpack (Tab)"><kbd>Tab</kbd>${icon('rope')}<b>Pack</b></button>` +
      // touch screens have no keys for these
      (touchDev ? '<button data-k="KeyZ">Sneak</button>' : '') +
      (touchDev ? (G.placing ? '<button data-k="KeyR">Turn</button><button data-k="KeyX">Cancel</button>' : '<button data-k="KeyX">Take</button>') : '') +
      (S.gear.bow ? `<span class="ammo">${icon(S.gear.bow.id === 'rifle' ? 'bullet' : 'arrow', 'mini')} ${S.inv[S.gear.bow.id === 'rifle' ? 'bullet' : 'arrow']}</span>` : ''),
  );
  set('lvl', 'textContent', `Lv ${S.level}`);
  $('xp').firstElementChild.style.transform = `scaleX(${S.xp / xpNeed(S.level)})`;
  set(
    'tasks',
    'innerHTML',
    (S.tasks || []).map((t) => `<div class="${t.done ? 'done' : ''}">${t.done ? '✔' : '▫'} ${t.text} <small>${t.have}/${t.n}</small></div>`).join(''),
  );
  const nights = S.hordeDay - S.day;
  set(
    'horde',
    'textContent',
    siege.active ? '☠ HORDE — survive until dawn or kill them all' : nights <= 0 ? '☠ The horde comes tonight at 21:00' : `Horde in ${nights} night${nights > 1 ? 's' : ''}`,
  );
  $('horde').classList.toggle('hot', siege.active || nights <= 0);
  updateDurability();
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
