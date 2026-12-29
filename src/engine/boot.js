/* Builds the valley step by step, restores the save and starts the loop. */
import { G } from './core/G.js';
import { $ } from './core/helpers.js';
import { canvas } from './core/renderer.js';
import './render/fog.js';
import { EYE_START } from './world/land.js';
import { NOISE, initNoise, makeTextures } from './render/textures.js';
import { skyU, makeEnv } from './world/sky.js';
import { buildTerrain, buildCliff } from './world/terrain.js';
import { buildWaterfall } from './world/waterfall.js';
import { makeMats } from './render/builder.js';
import { trees, buildForest, updateTreeLOD } from './world/forest.js';
import { buildMeadowAssets, growMeadow, updateMeadow, boulders, buildStones, buildUndergrowth } from './world/meadow.js';
import { buildWater } from './world/water.js';
import { buildCabin, buildDock } from './world/cabin.js';
import { buildTruck, truck } from './world/truck.js';
import { buildSiteMarkers } from './world/structures.js';
import { buildRosa, rosa } from './world/rosa.js';
import { buildWildlife } from './world/wildlife.js';
import { resize, render } from './render/post.js';
import { loadSave, save, player } from './game/state.js';
import { groundAt } from './game/physics.js';
import { finishSite, placeObject } from './game/build.js';
import { buildTools, clearTree, removeBoulder } from './game/harvest.js';
import { buildPageProps, updatePageProps } from './game/interact.js';
import { initInput } from './game/input.js';
import { setLight, startLoop, tick } from './game/loop.js';

function restore() {
  if (!loadSave()) return;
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
  restore();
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
  setLight(17.6);
  // draw once with the hidden actors shown, so their shaders do not compile mid-game
  tick(0.016);
  truck.visible = rosa.visible = true;
  render(true);
  truck.visible = rosa.visible = false;
  render(true);
  await progress(1, 'Ready');
  $('load').style.display = 'none';
  $('title').style.display = 'block';
  startLoop();
}
