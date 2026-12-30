import * as THREE from 'three';
import { clamp, lerp, R, vnoise } from '../core/helpers.js';
import { MAXA } from '../core/renderer.js';

/* ===================== 2c. textures ===================== */
/* tileable noise: R height, G,B slope of the same noise, A second noise */
function makeNoiseTex(N = 512) {
  const h = new Float32Array(N * N),
    a = new Float32Array(N * N),
    d = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      let s = 0,
        s2 = 0,
        amp = 0.5,
        f = 8;
      for (let o = 0; o < 6; o++) {
        s += amp * vnoise((x / N) * f, (y / N) * f, f);
        s2 += amp * vnoise((x / N) * f + 3.7, (y / N) * f + 9.2, f);
        amp *= 0.55;
        f *= 2;
      }
      h[y * N + x] = s;
      a[y * N + x] = s2;
    }
  let mn = 9,
    mx = -9,
    m2 = 9,
    M2 = -9;
  for (let i = 0; i < N * N; i++) {
    mn = Math.min(mn, h[i]);
    mx = Math.max(mx, h[i]);
    m2 = Math.min(m2, a[i]);
    M2 = Math.max(M2, a[i]);
  }
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const i = y * N + x,
        xr = y * N + ((x + 1) % N),
        xl = y * N + ((x + N - 1) % N),
        yu = ((y + 1) % N) * N + x,
        yd = ((y + N - 1) % N) * N + x;
      d[i * 4] = ((h[i] - mn) / (mx - mn)) * 255;
      d[i * 4 + 1] = clamp(128 + ((h[xr] - h[xl]) / (mx - mn)) * 900, 0, 255);
      d[i * 4 + 2] = clamp(128 + ((h[yu] - h[yd]) / (mx - mn)) * 900, 0, 255);
      d[i * 4 + 3] = ((a[i] - m2) / (M2 - m2)) * 255;
    }
  const t = new THREE.DataTexture(d, N, N);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = MAXA;
  t.needsUpdate = true;
  return t;
}
let NOISE;
function initNoise() {
  NOISE = makeNoiseTex();
}

/* canvas textures */
// decided once at load: the Fast preset keeps the small textures and no relief
const HIRES = localStorage.getItem('tarnhollow.gfx') !== '1';
function canvasTex(w, h, draw, repeat = true, fine = null) {
  const c = document.createElement('canvas'),
    k = HIRES ? 2 : 1;
  c.width = w * k;
  c.height = h * k;
  const ctx = c.getContext('2d');
  ctx.scale(k, k);
  draw(ctx, w, h);
  // grain at the full resolution, the part you only see with your nose against it
  if (HIRES && fine) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    fine(ctx, c.width, c.height);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = MAXA;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
const rgb = (r, g, b, a = 1) => `rgba(${r | 0},${g | 0},${b | 0},${a})`;
function speck(g, w, h, n, col, sz) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = col();
    g.fillRect(R() * w, R() * h, 1 + R() * sz, 1 + R() * sz);
  }
}
function lines(g, w, h, n, col, lw, len, vert) {
  for (let i = 0; i < n; i++) {
    g.strokeStyle = col();
    g.lineWidth = 0.5 + R() * lw;
    const x = R() * w,
      y = R() * h,
      l = len * (0.3 + R());
    g.beginPath();
    g.moveTo(x, y);
    if (vert) g.bezierCurveTo(x + R() * 6 - 3, y + l * 0.3, x + R() * 6 - 3, y + l * 0.7, x + R() * 4 - 2, y + l);
    else g.bezierCurveTo(x + l * 0.3, y + R() * 6 - 3, x + l * 0.7, y + R() * 6 - 3, x + l, y + R() * 4 - 2);
    g.stroke();
  }
}
const TX = {};
const barkFine = (g, w, h) => {
  lines(g, w, h, 260, () => rgb(8, 5, 3, 0.75), 3.5, 90, true);
  lines(g, w, h, 900, () => rgb(172, 142, 112, 0.34), 1, 34, true);
  lines(g, w, h, 1100, () => rgb(20, 12, 8, 0.6), 1.2, 9, false);
  speck(g, w, h, 9000, () => (R() < 0.5 ? rgb(12, 8, 5, 0.45) : rgb(178, 160, 138, 0.3)), 1.5);
};
const woodFine = (g, w, h) => {
  lines(g, w, h, 1500, () => (R() < 0.65 ? rgb(38, 20, 8, 0.4) : rgb(222, 184, 132, 0.22)), 0.6, 70, false);
  lines(g, w, h, 70, () => rgb(16, 9, 4, 0.75), 1.4, 90, false);
  speck(g, w, h, 8000, () => rgb(30, 16, 8, R() * 0.4), 1.2);
};
const stoneFine = (g, w, h) => {
  speck(g, w, h, 14000, () => (R() < 0.55 ? rgb(22, 20, 18, 0.4) : rgb(226, 220, 208, 0.34)), 1.6);
  lines(g, w, h, 110, () => rgb(18, 16, 14, 0.55), 0.7, 34, false);
  lines(g, w, h, 80, () => rgb(232, 226, 214, 0.3), 0.7, 22, true);
};
function makeTextures() {
  TX.bark = canvasTex(256, 512, (g, w, h) => {
    g.fillStyle = '#3a281c';
    g.fillRect(0, 0, w, h);
    lines(g, w, h, 900, () => (R() < 0.55 ? rgb(18, 11, 7, 0.8) : rgb(120, 92, 68, 0.55)), 5, 90, true);
    speck(g, w, h, 2500, () => rgb(150, 130, 105, R() * 0.35), 2);
    speck(g, w, h, 500, () => rgb(110, 125, 60, R() * 0.4), 5);
  }, true, barkFine);
  const wood = (base, dark, light) => (g, w, h) => {
    g.fillStyle = base;
    g.fillRect(0, 0, w, h);
    lines(g, w, h, 700, () => (R() < 0.6 ? dark : light), 1.6, 220, false);
    for (let i = 0; i < 7; i++) {
      const x = R() * w,
        y = R() * h;
      for (let r = 9; r > 1; r -= 2) {
        g.strokeStyle = rgb(45, 24, 10, 0.55);
        g.beginPath();
        g.ellipse(x, y, r * 2.2, r * 0.7, 0, 0, 7);
        g.stroke();
      }
    }
  };
  TX.log = canvasTex(512, 256, wood('#6e4a2c', rgb(40, 22, 10, 0.45), rgb(180, 135, 85, 0.3)), true, woodFine);
  TX.plank = canvasTex(512, 512, (g, w, h) => {
    wood('#8a6440', rgb(52, 32, 16, 0.4), rgb(205, 165, 110, 0.3))(g, w, h);
    for (let y = 0; y < h; y += 64) {
      g.fillStyle = rgb(25, 14, 6, 0.85);
      g.fillRect(0, y, w, 3);
      const x = R() * w;
      g.fillRect(x, y, 3, 64);
      g.fillStyle = rgb(40, 38, 36);
      for (const o of [-9, 11]) {
        g.beginPath();
        g.arc(x + o, y + 18, 2.5, 0, 7);
        g.arc(x + o, y + 46, 2.5, 0, 7);
        g.fill();
      }
      g.fillStyle = rgb(R() * 60, R() * 30, 0, 0.14);
      g.fillRect(0, y, w, 64);
    }
  }, true, woodFine);
  TX.end = canvasTex(
    256,
    256,
    (g, w, h) => {
      g.fillStyle = '#b88a57';
      g.fillRect(0, 0, w, h);
      for (let r = 124; r > 3; r -= 5 + R() * 5) {
        g.strokeStyle = rgb(92, 56, 28, 0.75);
        g.lineWidth = 1 + R() * 2.5;
        g.beginPath();
        for (let a = 0; a <= 6.3; a += 0.2) {
          const rr = r + vnoise(a * 3, r * 0.1) * 5 - 2;
          g.lineTo(128 + Math.cos(a) * rr, 128 + Math.sin(a) * rr);
        }
        g.stroke();
      }
      for (let i = 0; i < 9; i++) {
        const a = R() * 7;
        g.strokeStyle = rgb(60, 34, 15, 0.8);
        g.lineWidth = 1.5;
        g.beginPath();
        g.moveTo(128, 128);
        g.lineTo(128 + Math.cos(a) * (40 + R() * 80), 128 + Math.sin(a) * (40 + R() * 80));
        g.stroke();
      }
      g.strokeStyle = '#3b281b';
      g.lineWidth = 12;
      g.beginPath();
      g.arc(128, 128, 124, 0, 7);
      g.stroke();
    },
    false,
  );
  TX.stone = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#77726a';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) {
      // one brightness per blotch with a faint warm or cool cast, so the rock never looks multicoloured
      const v = 68 + R() * 108,
        warm = (R() - 0.5) * 10;
      g.fillStyle = rgb(v + warm, v - 2, v - 7 - warm, 0.35);
      g.beginPath();
      g.ellipse(R() * w, R() * h, 4 + R() * 18, 3 + R() * 12, R() * 3, 0, 7);
      g.fill();
    }
    speck(g, w, h, 5000, () => (R() < 0.5 ? rgb(30, 28, 26, 0.5) : rgb(210, 205, 195, 0.4)), 1.5);
    lines(g, w, h, 30, () => rgb(25, 22, 20, 0.6), 1, 60, false);
  }, true, stoneFine);
  TX.shingle = canvasTex(512, 128, (g, w, h) => {
    g.fillStyle = '#463224';
    g.fillRect(0, 0, w, h);
    for (let x = 0; x < w;) {
      const sw = 22 + R() * 22;
      const s = R() * 40;
      g.fillStyle = rgb(62 + s, 46 + s * 0.7, 34 + s * 0.5);
      g.fillRect(x, 0, sw, h - R() * 16);
      g.fillStyle = rgb(15, 9, 5, 0.9);
      g.fillRect(x, 0, 2.5, h);
      x += sw;
    }
    lines(g, w, h, 500, () => rgb(20, 12, 8, 0.45), 1.5, 60, true);
    speck(g, w, h, 800, () => rgb(95, 115, 55, R() * 0.5), 4);
  });
  TX.metal = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#8c8f92';
    g.fillRect(0, 0, w, h);
    speck(g, w, h, 6000, () => (R() < 0.5 ? rgb(40, 40, 45, 0.25) : rgb(235, 235, 240, 0.2)), 2);
    lines(g, w, h, 120, () => rgb(230, 232, 236, 0.25), 1, 50, false);
  });
  TX.paint = canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#8f3226';
    g.fillRect(0, 0, w, h);
    speck(g, w, h, 9000, () => (R() < 0.5 ? rgb(60, 15, 10, 0.2) : rgb(200, 100, 70, 0.14)), 2);
    for (let i = 0; i < 120; i++) {
      g.fillStyle = rgb(105 + R() * 30, 58, 28, 0.6);
      g.beginPath();
      g.ellipse(R() * w, h * 0.75 + R() * h * 0.25, 1 + R() * 12, 1 + R() * 7, 0, 0, 7);
      g.fill();
    }
    lines(g, w, h, 60, () => rgb(220, 200, 190, 0.18), 0.7, 70, false);
  });
  TX.cloth = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#7d2f28';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < w; i += 32) {
      g.fillStyle = rgb(230, 200, 150, 0.22);
      g.fillRect(i, 0, 6, h);
      g.fillRect(0, i, w, 6);
      g.fillStyle = rgb(20, 30, 40, 0.35);
      g.fillRect(i + 14, 0, 9, h);
      g.fillRect(0, i + 14, w, 9);
    }
    speck(g, w, h, 4000, () => rgb(0, 0, 0, 0.18), 1);
  });
  /* window panes: a soft glow behind hanging curtains. `inside` is the view from the room. */
  const pane = (inside) => (g, w, h) => {
    const gr = g.createRadialGradient(128, 190, 10, 128, 150, 210);
    for (const [at, c] of inside
      ? [
          [0, '#ffffff'],
          [0.6, '#dfe9ff'],
          [1, '#8ea0c8'],
        ]
      : [
          [0, '#ffd995'],
          [0.5, '#d98a35'],
          [1, '#63300f'],
        ])
      gr.addColorStop(at, c);
    g.fillStyle = gr;
    g.fillRect(0, 0, w, h);
    if (inside) {
      // a treeline outside the glass
      g.fillStyle = rgb(30, 55, 45, 0.55);
      g.beginPath();
      g.moveTo(0, h);
      for (let x = 0; x <= w; x += 16) g.lineTo(x, 180 - (x % 32 ? 0 : 26 + R() * 34));
      g.lineTo(w, h);
      g.fill();
    }
    for (const side of [0, 1]) {
      for (let fold = 0; fold < 4; fold++) {
        const x = side ? w - 12 - fold * 13 : 12 + fold * 13,
          lean = (side ? 1 : -1) * 9;
        g.strokeStyle = fold % 2 ? rgb(105, 34, 22, 0.92) : rgb(140, 52, 30, 0.92);
        g.lineWidth = 17;
        g.beginPath();
        g.moveTo(x, 0);
        g.quadraticCurveTo(x, 130, x - lean * -1, 175);
        g.quadraticCurveTo(x + lean, 215, x + lean * 0.5, h);
        g.stroke();
      }
    }
    g.fillStyle = rgb(95, 30, 20, 0.95);
    g.fillRect(0, 0, w, 24);
  };
  TX.window = canvasTex(256, 256, pane(false), false);
  TX.windowIn = canvasTex(256, 256, pane(true), false);
  TX.sign = (txt) =>
    canvasTex(
      512,
      256,
      (g, w, h) => {
        wood('#8a6440', rgb(52, 32, 16, 0.4), rgb(205, 165, 110, 0.3))(g, w, h);
        g.strokeStyle = '#2c1a0c';
        g.lineWidth = 14;
        g.strokeRect(7, 7, w - 14, h - 14);
        g.fillStyle = '#22130a';
        g.textAlign = 'center';
        g.font = 'bold 52px Georgia';
        txt.split('\n').forEach((l, i, a) => g.fillText(l, 256, 142 + (i - (a.length - 1) / 2) * 62));
      },
      false,
    );
}

/* spruce branch drawn needle by needle */
function cutoutTexture(w, h, avg, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  draw(g, w, h);
  const d = g.getImageData(0, 0, w, h).data,
    out = new Uint8Array(d.length);
  out.set(d);
  for (let i = 0; i < out.length; i += 4)
    if (out[i + 3] < 8) {
      out[i] = avg[0];
      out[i + 1] = avg[1];
      out[i + 2] = avg[2];
    }
  const t = new THREE.DataTexture(out, w, h);
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = MAXA;
  t.needsUpdate = true;
  return t;
}
function branchTexture() {
  return cutoutTexture(1024, 512, [44, 70, 34], (g, w, h) => {
    g.lineCap = 'round';
    const needles = (x0, y0, x1, y1, len, n) => {
      const ang = Math.atan2(y1 - y0, x1 - x0);
      g.strokeStyle = '#3d2a18';
      g.lineWidth = 4;
      g.beginPath();
      g.moveTo(x0, y0);
      g.lineTo(x1, y1);
      g.stroke();
      for (let i = 0; i < n; i++) {
        const t = i / n + R() * 0.02,
          x = lerp(x0, x1, t),
          y = lerp(y0, y1, t),
          side = i % 2 ? 1 : -1,
          a = ang + side * (0.6 + R() * 0.6),
          l = len * (0.65 + R() * 0.6) * (1 - t * 0.35);
        const k = R();
        g.strokeStyle = rgb(30 + k * 52 + t * 22, 56 + k * 66 + t * 24, 28 + k * 26);
        g.lineWidth = 2.6 + R() * 1.8;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
        g.stroke();
      }
    };
    const mid = h / 2;
    for (let i = 0; i < 15; i++) {
      const t = (i + 0.4) / 16,
        x = 20 + t * (w - 90),
        len = (1 - t * 0.72) * 235 * (0.8 + R() * 0.35);
      for (const s of [-1, 1]) {
        const a = s * (0.72 + R() * 0.3),
          x1 = x + Math.cos(a) * len,
          y1 = mid + Math.sin(a) * len;
        needles(x, mid, x1, y1, 36, Math.floor(len * 0.55));
        if (len > 110) {
          const mx = lerp(x, x1, 0.45),
            my = lerp(mid, y1, 0.45);
          needles(mx, my, mx + len * 0.35, my + s * len * 0.08, 28, 34);
        }
      }
    }
    needles(8, mid, w - 26, mid, 42, 260);
  });
}

export { NOISE, initNoise, canvasTex, rgb, TX, makeTextures, cutoutTexture, branchTexture, HIRES };
