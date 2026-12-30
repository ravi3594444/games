/* Builds the valley step by step, restores the save and starts the loop. */
import { G } from './core/G.js';
import { $ } from './core/helpers.js';
import { canvas } from './core/renderer.js';
import './render/fog.js';
import { buildContact } from './world/contact.js';
import { initParticles, warmParticles, splash, dust } from './physics/particles.js';
import { falling } from './physics/trees.js';
import { uBend } from './physics/bend.js';
import { EYE_START } from './world/land.js';
import { NOISE, initNoise, makeTextures } from './render/textures.js';
import { skyU, makeEnv } from './world/sky.js';
import { buildTerrain, buildCliff } from './world/terrain.js';
import { buildWaterfall } from './world/waterfall.js';
import { makeMats } from './render/builder.js';
import { trees, buildForest, updateTreeLOD } from './world/forest.js';
import { buildMeadowAssets, growMeadow, updateMeadow, boulders, buildStones, buildUndergrowth } from './world/meadow.js';
import { buildWater } from './world/water.js';
import { buildCabin, buildDock, cabinWorld } from './world/cabin.js';
import { buildTruck, truck } from './world/truck.js';
import { buildSiteMarkers } from './world/structures.js';
import { buildRosa, rosa } from './world/rosa.js';
import { buildWildlife, deer } from './world/wildlife.js';
import { H } from './world/land.js';
import { camps, lootMarks } from './systems/loot.js';
import { resize, render, quality, MODES, cycleQuality } from './render/post.js';
import { initStats, stats, statsFrame } from './render/stats.js';
import { loadSave, save, player } from './game/state.js';
import { loadAssets, assets } from './systems/assets.js';
import { scene } from './core/renderer.js';
import { buildTools, refreshTools, clearTree, removeBoulder, setTool } from './game/harvest.js';
import { buildLoot } from './systems/loot.js';
import { fetchCloudSave, fetchLeaderboard, flushCloudSave } from './systems/cloud.js';
import { rollTasks } from './systems/progression.js';
import { spawn, clearEnemies } from './systems/enemies.js';
import { groundAt } from './physics/collision.js';
import { finishSite, placeObject } from './game/build.js';
import { buildPageProps, updatePageProps } from './game/interact.js';
import { initInput } from './game/input.js';
import { setLight, startLoop, tick, debug } from './game/loop.js';
import { startPlay } from './game/input.js';
import { survivalMenu } from './systems/menu.js';
import { enemies } from './systems/enemies.js';
import { give } from './systems/inventory.js';
import { closeModal } from './game/ui.js';

function restore(cloud) {
  if (!loadSave(cloud)) return;
  const S = G.S;
  $('bStart').textContent = 'Continue (day ' + S.day + ')';
  for (const id in S.built) finishSite(id);
  for (const p of S.placed) placeObject(p);
  for (const id in S.felled) {
    const t = trees[id];
    if (t && !t.far) clearTree(t);
  }
  for (const [id, day] of Object.entries(S.mined)) if (boulders[id]) removeBoulder(boulders[id], day);
}

async function showLeaderboard() {
  const rows = await fetchLeaderboard();
  if (!rows.length) return;
  const el = $('board');
  el.replaceChildren();
  const h = document.createElement('small');
  h.textContent = 'Longest survivors';
  el.appendChild(h);
  rows.slice(0, 5).forEach((r, i) => {
    const d = document.createElement('div');
    d.textContent = `${i + 1}. ${r.name} — day ${r.day} · level ${r.level} · ${r.kills} kills`;
    el.appendChild(d);
  });
}

export async function boot() {
  document.getElementById('root').prepend(canvas);
  // yield to the browser between stages so the progress bar can paint
  const progress = async (p, t) => {
    $('bar').firstElementChild.style.width = p * 100 + '%';
    $('loadtxt').textContent = t;
    await new Promise((r) => setTimeout(r, 0));
  };
  await progress(0.02, 'Drawing textures…');
  initNoise();
  skyU.tN.value = NOISE;
  makeTextures();
  makeMats();
  makeEnv();
  const cloud = fetchCloudSave();
  await progress(0.04, 'Unpacking tools…');
  await loadAssets((p) => ($('bar').firstElementChild.style.width = (0.04 + p * 0.08) * 100 + '%'));
  await buildTerrain(progress);
  await progress(0.53, 'Splitting the cliff…');
  buildCliff();
  buildWaterfall();
  await progress(0.6, 'Growing the forest, needle by needle…');
  buildForest();
  await progress(0.72, 'Sowing the meadow…');
  buildMeadowAssets();
  buildStones();
  buildUndergrowth();
  await growMeadow(progress);
  await progress(0.8, 'Filling the lake…');
  buildWater();
  await progress(0.85, 'Raising the cabin…');
  buildCabin();
  buildDock();
  buildTruck();
  buildRosa();
  buildSiteMarkers();
  buildPageProps();
  buildTools();
  buildWildlife();
  initParticles();
  buildContact(); // before restore(), so mined boulders can hide their patch
  restore(await cloud);
  buildLoot();
  refreshTools();
  setTool('axe');
  rollTasks();
  player.y = groundAt(player.x, player.z);
  await progress(0.93, 'Lighting the lamps…');
  resize();
  // phones fire a stream of resizes while the address bar slides; rebuild the buffers once it settles
  let settle = 0;
  addEventListener('resize', () => {
    clearTimeout(settle);
    settle = setTimeout(resize, 150);
  });
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    save();
    const el = $('err');
    el.style.display = 'block';
    el.textContent = 'The graphics driver stopped. Your game is saved: reload the page to carry on.';
  });
  updateMeadow(EYE_START.x, EYE_START.z + 4);
  updateTreeLOD(EYE_START.x, EYE_START.z);
  updatePageProps();
  initInput();
  initStats(() => `${MODES[quality.mode]}${quality.mode ? '' : ' → ' + MODES[quality.level + 1]}  F3 hides`);
  setLight(17.6);
  // draw once with the hidden actors shown, so their shaders do not compile mid-game
  tick(0.016);
  truck.visible = rosa.visible = true;
  // one of each creature too, for the same reason
  for (const [i, type] of ['walker', 'runner', 'brute', 'wolf'].entries()) spawn(type, 2 - i, 10);
  const props = ['arrow', 'backpack', 'spikes', 'supply_crate', 'axe_iron', 'rifle'].map((n, i) => {
    const m = assets[n].clone(true);
    m.position.set(i - 2, 2.5, 12);
    scene.add(m);
    return m;
  });
  warmParticles(true);
  render(true);
  warmParticles(false);
  props.forEach((m) => scene.remove(m));
  clearEnemies();
  truck.visible = rosa.visible = false;
  render(true);
  await progress(1, 'Ready');
  $('load').style.display = 'none';
  $('title').style.display = 'block';
  startLoop();
  if (new URLSearchParams(location.search).has('debug')) {
    window.__tarn = { G, player, debug, tick, render, spawn, enemies, survivalMenu, closeModal, startPlay, give, setTool, refreshTools, groundAt, place: placeObject, deer, camps, marks: lootMarks, rosa, H, cabin: cabinWorld, stats, statsFrame, quality, cycleQuality, trees, falling, uBend, splash, dust };
  }
  addEventListener('pagehide', () => G.mode === 'play' && flushCloudSave());
  showLeaderboard();
}
