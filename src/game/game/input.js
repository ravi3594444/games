/* Keyboard, mouse and touch. */
import { G } from '../core/G.js';
import { $, clamp } from '../core/helpers.js';
import { canvas } from '../core/renderer.js';
import { cycleQuality } from '../render/post.js';
import { player, save, SAVE } from './state.js';
import { initAudio, toggleMute } from './audio.js';
import { toast, openModal, closeModal, lockPointer, releaseKeys, touchDev } from './ui.js';
import { HOTBAR } from '../content/items.js';
import { survivalMenu, setPlacer } from '../systems/menu.js';
import { quickHeal, quickEat } from '../systems/inventory.js';
import { toggleMap } from '../systems/minimap.js';
import { BUILDS } from '../world/structures.js';
import { motion } from '../physics/player.js';
import { playerId, switchPlayer, flushCloudSave } from '../systems/cloud.js';
import { deleteCloudSave } from '../systems/cloud.js';
import { findInteraction } from './interact.js';
import { startPlacing, cancelPlacing, confirmPlace, takeDown } from './build.js';
import { swingTool, shoot, doFish, setTool, nextTool } from './harvest.js';

export let keys = {};
export const stick = { x: 0, y: 0 };
let drag = null,
  holding = false;
releaseKeys.fn = () => {
  keys = {};
  holding = false;
};

function useTool() {
  if (G.placing) return confirmPlace();
  if (G.tool === 'rod') return doFish();
  if (G.tool === 'bow') return shoot();
  swingTool();
}
/* holding the button keeps swinging */
export function repeatUse() {
  if (holding && !G.modalOpen && !G.placing && G.tool !== 'rod' && G.tool !== 'bow') swingTool();
}

export function startPlay() {
  const name = $('pname').value.trim().slice(0, 20);
  if (name) G.S.name = name;
  G.mode = 'play';
  $('title').style.display = 'none';
  $('hud').style.display = 'block';
  if (touchDev) $('touch').style.display = 'block';
  initAudio();
  canvas.focus();
  if (!G.S.flags.intro) {
    G.S.flags.intro = true;
    openModal(
      `<h2>Tarn Hollow</h2><p>Your father is gone. The cabin, the lake and the debt are yours now.</p><p>By day the valley feeds you. By night the <b>Hollowed</b> walk out of the trees, and every third night they come as a horde.</p><p>You make your living with an axe. Every seventh day Rosa's truck comes for timber — the first time, this very evening. Cut trees with the <b>axe</b>, break boulders with the <b>pickaxe</b>, pick berries, fish, build, and keep yourself fed and warm.</p><p><small>${touchDev ? 'Left stick to walk, drag to look, buttons to act.' : 'WASD walk · click strike · E act · Tab backpack · C craft · B build · Q bandage · F eat · J all controls. Esc frees the mouse.'}</small></p>`,
    );
  } else {
    lockPointer();
    toast('Welcome back. Day ' + G.S.day + '.');
  }
}

function stopPlay() {
  G.mode = 'scenic';
  cancelPlacing();
  releaseKeys.fn();
  document.exitPointerLock?.();
  $('hud').style.display = 'none';
  $('touch').style.display = 'none';
  $('title').style.display = 'block';
  $('bStart').textContent = 'Keep living';
  G.orbitYaw = G.orbitPitch = 0;
  save();
}

const graphics = () => toast('Graphics: ' + cycleQuality(), 2);

function press(code) {
  G.idle = 0;
  if (code === 'KeyN') return toast(toggleMute() ? 'Sound off' : 'Sound on', 1.5);
  if (code === 'KeyM') return toggleMap();
  if (code === 'KeyG') return graphics();
  if (code === 'KeyK') return (G.wantShot = true);
  if (G.mode !== 'play') {
    if (code === 'KeyH') $('title').style.display = $('title').style.display === 'none' ? 'block' : 'none';
    if (code === 'Enter') startPlay();
    return;
  }
  if (G.modalOpen) {
    if (['Escape', 'KeyJ', 'KeyE', 'KeyC', 'KeyB', 'KeyI', 'Tab'].includes(code)) closeModal();
    return;
  }
  if (code === 'KeyE') findInteraction()?.fn();
  else if (code === 'use') useTool();
  else if (code.startsWith('Digit') && HOTBAR[+code.slice(5) - 1]) setTool(HOTBAR[+code.slice(5) - 1]);
  else if (code === 'Tab' || code === 'KeyI') survivalMenu('pack');
  else if (code === 'KeyC') survivalMenu('craft');
  else if (code === 'KeyB') survivalMenu('build');
  else if (code === 'KeyJ') survivalMenu('journal');
  else if (code === 'KeyT') survivalMenu('tasks');
  else if (code === 'KeyQ') quickHeal();
  else if (code === 'KeyZ') {
    motion.sneaking = !motion.sneaking;
    toast(motion.sneaking ? 'Sneaking: harder to notice, triple damage from stealth.' : 'Standing up.', 1.8);
  }
  else if (code === 'KeyF') quickEat();
  else if (code === 'KeyR') G.ghostRot += G.placing && BUILDS[G.placing].wall ? Math.PI / 2 : Math.PI / 8;
  else if (code === 'KeyX') G.placing ? cancelPlacing() : takeDown();
  else if (code === 'KeyV') stopPlay();
  else if (code === 'KeyH') {
    G.uiHidden = !G.uiHidden;
    $('hud').style.opacity = G.uiHidden ? 0 : 1;
  }
}

function look(dx, dy, sensitivity) {
  if (G.mode === 'scenic') {
    G.orbitYaw = clamp(G.orbitYaw - dx * 0.0022, -0.42, 0.42);
    G.orbitPitch = clamp(G.orbitPitch + dy * 0.0016, -0.08, 0.2);
  } else if (!G.modalOpen) {
    player.yaw -= dx * sensitivity;
    player.pitch = clamp(player.pitch - dy * sensitivity, -1.4, 1.4);
  }
}

export function initInput() {
  setPlacer(startPlacing);
  $('map').onclick = toggleMap;
  $('quick').onclick = (e) => {
    const k = e.target.closest('button')?.dataset.k;
    if (k) press(k);
  };
  // the browser grants the mouse capture a moment after it is asked for; a dialog may be open by then
  document.addEventListener('pointerlockchange', () => {
    if (document.pointerLockElement && (G.modalOpen || G.mode !== 'play')) document.exitPointerLock();
  });
  canvas.addEventListener('pointerdown', (e) => {
    canvas.focus();
    G.idle = 0;
    initAudio();
    if (G.mode === 'play' && !touchDev && e.pointerType === 'mouse') {
      if (document.pointerLockElement !== canvas) {
        lockPointer();
        drag = { x: e.clientX, y: e.clientY, id: e.pointerId };
      } else if (e.button === 0 && !G.modalOpen) {
        holding = true;
        useTool();
      } else if (e.button === 2) cancelPlacing();
      return;
    }
    drag = { x: e.clientX, y: e.clientY, id: e.pointerId };
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      /* the pointer is already gone */
    }
  });
  const release = (e) => {
    holding = false;
    if (drag && e.pointerId === drag.id) drag = null;
  };
  addEventListener('pointerup', release);
  addEventListener('pointercancel', release);
  addEventListener('pointermove', (e) => {
    const locked = document.pointerLockElement === canvas;
    if (!locked && (!drag || e.pointerId !== drag.id)) return;
    const dx = locked ? e.movementX : e.clientX - drag.x,
      dy = locked ? e.movementY : e.clientY - drag.y;
    if (!locked) {
      drag.x = e.clientX;
      drag.y = e.clientY;
    } else if (Math.abs(dx) > 300 || Math.abs(dy) > 300) return; // some browsers emit one huge jump
    G.idle = 0;
    look(dx, dy, locked ? 0.0022 : 0.0045);
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  addEventListener(
    'wheel',
    (e) => {
      if (G.mode === 'play' && !G.modalOpen && Math.abs(e.deltaY) > 2) nextTool(Math.sign(e.deltaY));
    },
    { passive: true },
  );
  addEventListener('keydown', (e) => {
    if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    if (e.ctrlKey || e.metaKey) return;
    keys[e.code] = true;
    if (!e.repeat) press(e.code);
  });
  addEventListener('keyup', (e) => (keys[e.code] = false));
  addEventListener('blur', releaseKeys.fn);
  addEventListener('pagehide', () => G.mode === 'play' && save());
  document.addEventListener('visibilitychange', () => document.hidden && G.mode === 'play' && save());
  initTouch();

  $('pname').value = G.S.name || '';
  $('pname').addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Enter') startPlay();
  });
  $('bStart').onclick = startPlay;
  $('bCode').onclick = async () => {
    const code = prompt('Your save code. Copy it to continue on another device, or paste another code to load that save:', playerId());
    if (!code || code.trim() === playerId()) return;
    if (G.S.flags.intro) flushCloudSave();
    if (await switchPlayer(code.trim())) {
      localStorage.removeItem(SAVE);
      location.reload();
    } else alert('No saved game was found for that code.');
  };
  $('bHide').onclick = () => {
    $('title').style.display = 'none';
    toast('Double-click to bring the menu back.', 3);
  };
  $('bNew').onclick = () => {
    if (confirm('Erase the saved game and start again?')) {
      deleteCloudSave().then(() => {
        localStorage.removeItem(SAVE);
        location.reload();
      });
    }
  };
  canvas.addEventListener('dblclick', () => {
    if (G.mode === 'scenic') $('title').style.display = 'block';
  });
}

function initTouch() {
  const st = $('stick'),
    kn = $('knob');
  let id = null;
  const move = (e) => {
    const r = st.getBoundingClientRect();
    let x = (e.clientX - r.left - r.width / 2) / 45,
      y = (e.clientY - r.top - r.height / 2) / 45;
    const l = Math.hypot(x, y);
    if (l > 1) {
      x /= l;
      y /= l;
    }
    stick.x = x;
    stick.y = -y;
    kn.style.transform = `translate(${x * 36}px,${y * 36}px)`;
  };
  st.addEventListener('pointerdown', (e) => {
    id = e.pointerId;
    st.setPointerCapture(id);
    move(e);
  });
  st.addEventListener('pointermove', (e) => e.pointerId === id && move(e));
  const end = () => {
    id = null;
    stick.x = stick.y = 0;
    kn.style.transform = '';
  };
  st.addEventListener('pointerup', end);
  st.addEventListener('pointercancel', end);
  for (const b of $('tbtn').children)
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      initAudio();
      const k = b.dataset.k;
      if (k === 'Space') {
        keys.Space = true;
        setTimeout(() => (keys.Space = false), 120);
      } else if (k === 'use' && !G.placing) {
        holding = true;
        press(k);
      } else press(k);
    });
}
