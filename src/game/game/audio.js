/* All sound is synthesised: nothing to download. */
import { camera } from '../core/renderer.js';
import { FALL } from '../world/land.js';
import { clamp } from '../core/helpers.js';
import { wind } from '../world/wind.js';

let AC, master, noiseBuf, fallGain, windGain, cricketGain, fireGain;

function loopedNoise(type, freq, q = 0.7) {
  const s = AC.createBufferSource();
  s.buffer = noiseBuf;
  s.loop = true;
  const f = AC.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  const g = AC.createGain();
  g.gain.value = 0;
  s.connect(f).connect(g).connect(master);
  s.start(0, Math.random() * 1.5);
  return g;
}

export function initAudio() {
  if (AC) {
    if (AC.state === 'suspended') AC.resume();
    return;
  }
  try {
    AC = new (window.AudioContext || window.webkitAudioContext)();
  } catch {
    return;
  }
  master = AC.createGain();
  master.gain.value = muted ? 0 : 1;
  master.connect(AC.destination);
  noiseBuf = AC.createBuffer(1, AC.sampleRate * 2, AC.sampleRate);
  const d = noiseBuf.getChannelData(0);
  let l = 0;
  for (let i = 0; i < d.length; i++) {
    l = (l + (Math.random() * 2 - 1) * 0.18) * 0.94;
    d[i] = l + (Math.random() * 2 - 1) * 0.12;
  }
  fallGain = loopedNoise('lowpass', 1400);
  windGain = loopedNoise('bandpass', 420, 0.5);
  fireGain = loopedNoise('highpass', 2600);
  // crickets: a high tone chopped by a slow square wave
  cricketGain = AC.createGain();
  cricketGain.gain.value = 0;
  const tone = AC.createOscillator(),
    chop = AC.createOscillator(),
    depth = AC.createGain(),
    amp = AC.createGain();
  tone.frequency.value = 4300;
  chop.type = 'square';
  chop.frequency.value = 17;
  amp.gain.value = 0.5;
  depth.gain.value = 0.5;
  chop.connect(depth).connect(amp.gain);
  tone.connect(amp).connect(cricketGain).connect(master);
  tone.start();
  chop.start();
}

let muted = false;
export function toggleMute() {
  muted = !muted;
  if (AC) master.gain.value = muted ? 0 : 1;
  return muted;
}

export function updateAmbient(t, day, indoor, fireNear) {
  if (!AC) return;
  const d = Math.hypot(camera.position.x - FALL.x, camera.position.z + 78);
  const muffle = indoor ? 0.35 : 1;
  const set = (g, v) => g.gain.setTargetAtTime(v, AC.currentTime, 0.2);
  set(fallGain, clamp(1.1 / (1 + (d * d) / 700), 0.02, 0.5) * muffle);
  // the same wind that bends the grass
  set(windGain, (0.012 + 0.055 * wind.strength) * muffle);
  set(cricketGain, day < 0.4 ? 0.006 * muffle * (Math.sin(t * 2.1) > -0.3 ? 1 : 0.2) : 0);
  set(fireGain, fireNear ? (Math.random() < 0.08 ? 0.35 : 0.025) : 0);
}

function tone(f0, f1, dur, vol, type = 'sine', when = 0) {
  const o = AC.createOscillator(),
    g = AC.createGain(),
    t = AC.currentTime + when;
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(master);
  o.start(t);
  o.stop(t + dur + 0.02);
}

function hiss(freq, dur, vol) {
  const s = AC.createBufferSource(),
    f = AC.createBiquadFilter(),
    g = AC.createGain(),
    t = AC.currentTime;
  s.buffer = noiseBuf;
  f.type = 'bandpass';
  f.frequency.value = freq;
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  s.connect(f).connect(g).connect(master);
  s.start(t, Math.random());
  s.stop(t + dur);
}

const SOUNDS = {
  groan() {
    tone(95 + Math.random() * 30, 62, 0.9, 0.09, 'sawtooth');
    tone(142, 90, 0.7, 0.04, 'square', 0.08);
  },
  growl() {
    tone(150, 80, 0.55, 0.09, 'sawtooth');
    hiss(320, 0.5, 0.1);
  },
  yelp() {
    tone(820, 260, 0.28, 0.08, 'triangle');
  },
  die() {
    tone(160, 45, 0.7, 0.1, 'sawtooth');
    hiss(500, 0.35, 0.12);
  },
  hit() {
    tone(130, 55, 0.14, 0.22, 'triangle');
    hiss(1100, 0.07, 0.2);
  },
  hurt() {
    tone(220, 90, 0.25, 0.2, 'square');
    hiss(700, 0.15, 0.2);
  },
  shot() {
    hiss(900, 0.45, 1);
    hiss(3200, 0.12, 0.6);
    tone(120, 35, 0.35, 0.5, 'square');
  },
  bow() {
    tone(310, 120, 0.16, 0.13, 'triangle');
    hiss(2600, 0.12, 0.1);
  },
  level() {
    [392, 494, 587, 784].forEach((f, i) => tone(f, f, 0.35, 0.08, 'triangle', i * 0.11));
  },
  warhorn() {
    tone(147, 139, 1.6, 0.14, 'sawtooth');
    tone(196, 185, 1.6, 0.08, 'sawtooth', 0.2);
  },
  chop() {
    hiss(700, 0.14, 0.9);
    tone(150, 55, 0.14, 0.35, 'triangle');
  },
  clink() {
    tone(1500, 900, 0.12, 0.12, 'square');
    hiss(2500, 0.08, 0.4);
  },
  crack() {
    hiss(400, 1.4, 0.8);
    tone(90, 30, 1.2, 0.4, 'sawtooth');
  },
  thud() {
    hiss(160, 0.6, 1);
    tone(70, 30, 0.5, 0.5);
  },
  step: () => hiss(900 + Math.random() * 400, 0.07, 0.17),
  woodStep: () => hiss(300 + Math.random() * 120, 0.08, 0.3),
  splash() {
    hiss(1800, 0.22, 0.2);
    hiss(600, 0.18, 0.25);
  },
  knock: () => tone(220, 110, 0.1, 0.3, 'triangle'),
  build() {
    tone(220, 110, 0.1, 0.3, 'triangle');
    tone(240, 120, 0.1, 0.3, 'triangle', 0.18);
    tone(200, 100, 0.12, 0.3, 'triangle', 0.36);
  },
  pluck: () => tone(500, 800, 0.12, 0.12),
  page() {
    hiss(3200, 0.25, 0.18);
    tone(500, 800, 0.2, 0.08);
  },
  coin() {
    tone(1250, 1250, 0.09, 0.1);
    tone(1660, 1660, 0.25, 0.1, 'sine', 0.08);
  },
  eat() {
    hiss(1500, 0.12, 0.3);
    hiss(1100, 0.12, 0.25);
  },
  plop: () => tone(400, 120, 0.2, 0.25),
  bite() {
    tone(700, 300, 0.12, 0.2);
    hiss(1400, 0.15, 0.25);
  },
  horn() {
    tone(220, 215, 0.7, 0.12, 'sawtooth');
    tone(277, 272, 0.7, 0.1, 'sawtooth');
  },
  bird() {
    const f = 2200 + Math.random() * 1800;
    for (let i = 0; i < 3; i++) tone(f, f * 1.3, 0.09, 0.022, 'sine', i * 0.13);
  },
  owl() {
    tone(390, 370, 0.35, 0.05);
    tone(330, 300, 0.6, 0.05, 'sine', 0.5);
  },
  engine: () => tone(62 + Math.random() * 8, 55, 0.12, 0.12, 'sawtooth'),
};

export function sfx(name) {
  if (AC) SOUNDS[name]?.();
}
