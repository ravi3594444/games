/* Time of day, survival needs, the camera and the frame loop. */
import * as THREE from 'three';
import { G } from '../core/G.js';
import { $, clamp, lerp, smooth } from '../core/helpers.js';
import { EYE_START, H } from '../world/land.js';
import { canvas, scene, camera, SUN, uTime, uDetail } from '../core/renderer.js';
import { skyU, sun, hemi } from '../world/sky.js';
import { dayU, updateSpray } from '../world/waterfall.js';
import { updateTreeLOD, updateShake } from '../world/forest.js';
import { updateMeadow } from '../world/meadow.js';
import { dynGlow, door, smoke, setPorch } from '../world/cabin.js';
import { showContact } from '../world/contact.js';
import { wheelMesh } from '../world/structures.js';
import { updateRosa } from '../world/rosa.js';
import { updateWildlife } from '../world/wildlife.js';
import { M } from '../render/builder.js';
import { updateWind, wind } from '../world/wind.js';
import { updateLights } from '../render/lights.js';
import { finalM, render, adapt } from '../render/post.js';
import { statsFrame } from '../render/stats.js';
import { player, save } from './state.js';
import { sfx, updateAmbient } from './audio.js';
import { hud, showPrompt, touchDev } from './ui.js';
import { motion } from '../physics/player.js';
import { nearFire, groundAt } from '../physics/collision.js';
import { stepPhysics, view } from '../physics/index.js';
import { splash } from '../physics/particles.js';
import { updateBend } from '../physics/bend.js';
import { deer } from '../world/wildlife.js';
import { enemies } from '../systems/enemies.js';
import { updateGhost } from './build.js';
import { updateHarvest, target } from './harvest.js';
import { updateDelivery } from './delivery.js';
import { findInteraction, newDay, checkStory, updatePageProps, takeDownLabel } from './interact.js';
import { keys, stick, repeatUse } from './input.js';
import { updateEnemies } from '../systems/enemies.js';
import { updateLoot } from '../systems/loot.js';
import { drawMinimap } from '../systems/minimap.js';
import { rollTasks } from '../systems/progression.js';
import { shake, updateFeel, updateFloats } from '../systems/fx.js';

let smoothDt = 0,
  last = 0,
  elapsed = 0,
  frame = 0,
  hudT = 0,
  saveT = 0,
  callT = 4,
  fov = 0;

// the lantern you carry: a warm, slightly unsteady flame
const torch = new THREE.PointLight(0xffb873, 0, 19, 1.35);
scene.add(torch);

const lowSun = new THREE.Color(1, 0.44, 0.16),
  highSun = new THREE.Color(1, 0.86, 0.68),
  moon = new THREE.Color(0.25, 0.38, 0.7),
  nightSky = new THREE.Color(0.02, 0.035, 0.09),
  daySky = new THREE.Color(0.95, 1, 1.05);
export function setLight(hour) {
  const h = ((hour % 24) + 24) % 24,
    day = smooth(5, 7.5, h) * (1 - smooth(18.8, 20.8, h));
  const noon = 1 - clamp(Math.abs(h - 12) / 5.6, 0, 1);
  // the direction moves in quarter-hour steps: a sun that creeps every frame makes shadow edges shimmer
  const step = Math.round(h * 4) / 4,
    noonStep = 1 - clamp(Math.abs(step - 12) / 5.6, 0, 1);
  SUN.set(-0.74, 0.31 + noonStep * 0.42, -0.56).normalize();
  sun.color
    .copy(lowSun)
    .lerp(highSun, noon)
    .lerp(moon, 1 - day);
  sun.intensity = lerp(1.25, 4.6, day);
  // midday gets extra sky fill so the shade under the trees stays readable
  hemi.intensity = lerp(0.8, 0.95 + noon * 0.9, day);
  scene.environmentIntensity = lerp(0.3, 0.75 + noon * 0.2, day);
  // the sky seen through the cabin windows from indoors
  M.pane.emissive.copy(nightSky).lerp(daySky, day);
  dayU.value = day;
  torch.intensity = G.mode === 'play' ? (1 - day) * 8.5 * (1 + Math.sin(elapsed * 9.1) * 0.035 + Math.sin(elapsed * 23) * 0.02) : 0;
  setPorch(day < 0.6);
  torch.position.set(camera.position.x, camera.position.y + 0.5, camera.position.z);
  skyU.uDay.value = day;
  scene.fog.far = lerp(0.12, 1, day);
  finalM.uniforms.uExp.value = lerp(1.35, 1 + noon * 0.18, day);
}

export function followShadow(cx, cz) {
  // snap to whole shadow-map texels (several of them) so edges do not crawl as you walk
  const q = (136 / sun.shadow.mapSize.x) * 8,
    x = Math.round(cx / q) * q,
    z = Math.round(cz / q) * q;
  sun.target.position.set(x, 2, z);
  sun.position.set(x + SUN.x * 200, 2 + SUN.y * 200, z + SUN.z * 200);
  sun.target.updateMatrixWorld();
}

function updateNeeds(dt) {
  const S = G.S;
  S.hour += dt / 14;
  if (S.hour >= 24) {
    S.hour -= 24;
    S.day++;
    newDay();
  }
  S.food = Math.max(0, S.food - dt * 0.09);
  const night = S.hour < 6 || S.hour > 20,
    warm = player.indoor || nearFire();
  S.warmth = clamp(S.warmth + dt * (warm ? 5 : night ? -0.45 : 0.4), 0, 100);
  if (H(player.x, player.z) < -0.1 && groundAt(player.x, player.z) < -0.1) S.warmth = Math.max(0, S.warmth - dt * 0.8);
  S.energy = clamp(S.energy + dt * (S.food > 20 ? 0.8 : 0.25), 0, 100);
  if (S.food <= 0 || S.warmth <= 0) S.health -= dt * 0.8;
  else if (S.food > 40 && S.health > 0) S.health = Math.min(100, S.health + dt * 0.25);
  checkStory();
}

function updateScenery(dt, t) {
  for (const s of smoke) {
    const u = s.userData,
      k = (t * 0.09 + u.ph) % 1;
    // smoke leaves the chimney upwards and leans further with the wind as it slows
    const drift = k * k * 3.6 * wind.strength;
    s.position.set(u.x + wind.x * drift + Math.sin(k * 9 + t) * 0.2, u.y + k * 5, u.z + wind.z * drift);
    s.scale.setScalar(0.45 + k * 2.4);
    s.material.opacity = Math.sin(Math.PI * Math.min(1, k * 1.3)) * 0.3 * (1 - k) * 1.6;
  }
  updateSpray(t);
  G.doorA += ((G.doorOpen ? 1.75 : 0) - G.doorA) * Math.min(1, dt * 6);
  door.rotation.y = G.doorA;
  if (dynGlow.boat) {
    dynGlow.boat.position.y = -0.14 + Math.sin(t * 1.3) * 0.018;
    dynGlow.boat.rotation.x = Math.sin(t * 0.9) * 0.015;
  }
  if (wheelMesh) wheelMesh.rotateZ(dt * 0.6);
  callT -= dt;
  if (callT < 0) {
    callT = 3 + Math.random() * 9;
    sfx(dayU.value > 0.4 ? 'bird' : Math.random() < 0.35 ? 'owl' : '');
  }
}

const splashAt = (x, z) => {
  splash(x, z, 1.3);
  if (Math.hypot(camera.position.x - x, camera.position.z - z) < 40) sfx('plop');
};

function scenicCamera() {
  const auto = smooth(3, 8, G.idle);
  const yaw = G.orbitYaw + Math.sin(elapsed * 0.085) * 0.075 * auto,
    pitch = G.orbitPitch + Math.sin(elapsed * 0.061) * 0.015 * auto;
  const tx = EYE_START.x,
    tz = EYE_START.z - 60,
    dist = 60;
  const x = tx + Math.sin(yaw) * dist * 0.3,
    z = tz + Math.cos(yaw * 0.9) * dist - Math.sin(elapsed * 0.047) * 0.6 * auto;
  camera.position.set(x, Math.max(H(x, z), 0) + 1.75 + pitch * 8, z);
  camera.lookAt(tx - Math.sin(yaw) * 30 - 0.8, camera.position.y + (camera.aspect < 1 ? 0.4 : 5.2) - pitch * 22, tz - 10);
}

function playCamera() {
  const j = shake(elapsed);
  camera.position.set(view.x, view.y + 1.68 + motion.bob - motion.dip - motion.crouch, player.z);
  camera.rotation.set(player.pitch + j.pitch, player.yaw + j.yaw, j.roll, 'YXZ');
}

function updateFov(dt) {
  const want = (camera.userData.baseFov || 55) + (G.mode === 'play' && motion.running ? 6 : 0) - (G.mode === 'play' ? 0 : 5);
  fov = fov ? fov + (want - fov) * (1 - Math.exp(-dt * 6)) : want;
  if (Math.abs(camera.fov - fov) > 0.01) {
    camera.fov = fov;
    camera.updateProjectionMatrix();
  }
}

function updatePrompt() {
  if (G.modalOpen) return showPrompt('');
  if (G.placing) return showPrompt('', `${touchDev ? '' : 'Click to place · R turn · '}X cancel`);
  showPrompt(findInteraction()?.text || '', takeDownLabel());
}

export function tick(realDt) {
  const dt = updateFeel(realDt);
  updateFloats(realDt);
  elapsed += dt;
  frame++;
  G.idle += dt;
  uTime.value = elapsed;
  updateWind(dt, elapsed);
  scene.fog.near = elapsed;
  const playing = G.mode === 'play';
  let cx = 2,
    cz = -25;
  stepPhysics(dt, playing, keys, stick);
  if (!playing) {
    if (G.idle > 6) {
      G.orbitYaw *= 1 - dt * 0.15;
      G.orbitPitch *= 1 - dt * 0.15;
    }
    scenicCamera();
    setLight(17.6);
  } else {
    if (!G.modalOpen) {
      rollTasks();
      updateNeeds(dt);
      repeatUse();
      updateEnemies(dt, elapsed);
      updateLoot(dt, elapsed);
    }
    playCamera();
    cx = player.x - Math.sin(player.yaw) * 30;
    cz = player.z - Math.cos(player.yaw) * 30;
    setLight(G.S.hour);
    if (G.placing) updateGhost();
    hudT -= dt;
    if (hudT < 0) {
      hudT = 0.15;
      hud();
      updatePrompt();
      updatePageProps();
      drawMinimap();
      $('sneak').style.display = motion.sneaking ? 'block' : 'none';
      $('cross').classList.toggle('active', !!target());
    }
    saveT += dt;
    if (saveT > 10) {
      saveT = 0;
      save();
    }
  }
  updateFov(dt);
  updateBend(player, enemies, deer, playing && uDetail.value > 0.5);
  updateDelivery(dt);
  updateScenery(dt, elapsed);
  updateHarvest(dt, elapsed);
  updateShake(dt);
  const px = playing ? player.x : camera.position.x,
    pz = playing ? player.z : camera.position.z;
  updateWildlife(dt, elapsed, px, pz, dayU.value, splashAt);
  updateRosa(dt, elapsed, px, pz);
  updateLights(camera.position, elapsed, dt);
  updateAmbient(elapsed, dayU.value, playing && player.indoor, playing && nearFire());
  if (G.toastT > 0) {
    G.toastT -= dt;
    if (G.toastT <= 0) $('toast').innerHTML = '';
  }
  // detail changes are spread over different frames to avoid spikes
  if (frame % 6 === 1) updateTreeLOD(camera.position.x, camera.position.z);
  if (frame % 6 === 4) updateMeadow(camera.position.x, camera.position.z);
  followShadow(cx, cz);
  showContact(uDetail.value > 0.5);
}

function screenshot() {
  G.wantShot = false;
  render(true);
  canvas.toBlob((b) => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(b);
    a.download = 'tarn-hollow.png';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });
}

/* lets automated playtests freeze the loop and step the world by hand (see docs/TESTING.md) */
export const debug = { paused: new URLSearchParams(location.search).has('debug') };

function frameStep(now) {
  requestAnimationFrame(frameStep);
  if (debug.paused) {
    last = now;
    return;
  }
  const raw = (now - last) / 1000;
  last = now;
  // clamp long gaps (tab switches, loading hitches) so nothing teleports, and average out
  // timer jitter so motion does not judder between slightly uneven frames
  const step = clamp(raw, 0, 0.05);
  smoothDt = !smoothDt || Math.abs(step - smoothDt) > 0.012 ? step : smoothDt + (step - smoothDt) * 0.15;
  const t0 = performance.now();
  tick(smoothDt);
  render();
  statsFrame(raw, performance.now() - t0);
  if (G.wantShot) screenshot();
  adapt(raw);
}

export function startLoop() {
  last = performance.now();
  requestAnimationFrame(frameStep);
}
