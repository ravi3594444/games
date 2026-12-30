/*
 * Cloud saves and the valley leaderboard. localStorage stays the primary, instant save;
 * the server copy is a throttled backup. Every call fails quietly so the game works offline.
 */
import { G } from '../core/G.js';

const ID_KEY = 'tarnhollow.player';

export function playerId() {
  let id = localStorage.getItem(ID_KEY);
  if (!id) {
    id = crypto.randomUUID?.() ?? 'p-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 12);
    localStorage.setItem(ID_KEY, id);
  }
  return id;
}

let last = 0,
  timer = 0,
  disabled = false;

function send(keepalive = false) {
  if (disabled || !G.S) return;
  last = Date.now();
  fetch('/api/save', {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ id: playerId(), data: G.S }),
    keepalive,
  }).catch(() => {});
}

export function queueCloudSave() {
  if (timer) return;
  timer = setTimeout(
    () => {
      timer = 0;
      send();
    },
    Math.max(500, 20000 - (Date.now() - last)),
  );
}

export function flushCloudSave() {
  clearTimeout(timer);
  timer = 0;
  send(true);
}

export async function fetchCloudSave() {
  try {
    const r = await fetch('/api/save?id=' + encodeURIComponent(playerId()), { signal: AbortSignal.timeout(2500) });
    if (!r.ok) return null;
    return (await r.json()).data ?? null;
  } catch {
    return null;
  }
}

export async function deleteCloudSave() {
  disabled = true;
  clearTimeout(timer);
  try {
    await fetch('/api/save?id=' + encodeURIComponent(playerId()), { method: 'DELETE', signal: AbortSignal.timeout(2500) });
  } catch {
    /* offline: the newer local save wins next time anyway */
  }
}

export async function fetchLeaderboard() {
  try {
    const r = await fetch('/api/leaderboard', { signal: AbortSignal.timeout(2500) });
    return r.ok ? (await r.json()).rows : [];
  } catch {
    return [];
  }
}

/* adopt another device's save code, but only if a save really exists for it */
export async function switchPlayer(code) {
  if (!/^[A-Za-z0-9-]{16,64}$/.test(code)) return false;
  try {
    const r = await fetch('/api/save?id=' + encodeURIComponent(code), { signal: AbortSignal.timeout(4000) });
    if (!r.ok || !(await r.json()).data) return false;
    disabled = true; // nothing from the current game may overwrite the save being loaded
    clearTimeout(timer);
    localStorage.setItem(ID_KEY, code);
    return true;
  } catch {
    return false;
  }
}
