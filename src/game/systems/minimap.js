/* A north-up map: terrain painted once, markers drawn over it a few times a second. */
import { $ } from '../core/helpers.js';
import { H, CABIN, ROAD, onCliff } from '../world/land.js';
import { truck } from '../world/truck.js';
import { player } from '../game/state.js';
import { enemies } from './enemies.js';
import { lootMarks } from './loot.js';

const B = { x: -84, z: -96, s: 168 };
const RES = 168;
let base;

function paint() {
  base = document.createElement('canvas');
  base.width = base.height = RES;
  const g = base.getContext('2d'),
    img = g.createImageData(RES, RES);
  for (let j = 0; j < RES; j++)
    for (let i = 0; i < RES; i++) {
      const x = B.x + (i / RES) * B.s,
        z = B.z + (j / RES) * B.s,
        h = H(x, z),
        light = Math.max(-0.35, Math.min(0.35, (H(x - 1.5, z - 1.5) - h) * -0.12));
      let c = h < 0 ? [34, 68, 86] : onCliff(x, z) || h > 14 ? [105, 98, 92] : h < 0.45 ? [128, 112, 80] : [62, 82, 44];
      c = c.map((v) => v * (1 + (h < 0 ? 0 : light)));
      img.data.set([c[0], c[1], c[2], 255], (j * RES + i) * 4);
    }
  g.putImageData(img, 0, 0);
  g.strokeStyle = 'rgba(190,150,100,.9)';
  g.lineWidth = 2.5;
  g.beginPath();
  ROAD.forEach(([x, z], i) => g[i ? 'lineTo' : 'moveTo'](((x - B.x) / B.s) * RES, ((z - B.z) / B.s) * RES));
  g.stroke();
}

export function drawMinimap() {
  const cv = $('map');
  if (!cv || cv.offsetParent === null) return;
  if (!base) paint();
  const g = cv.getContext('2d'),
    big = cv.classList.contains('big'),
    W = cv.width;
  // close-up follows you; the big view shows the whole valley
  const span = big ? B.s : 70,
    ox = big ? B.x : player.x - span / 2,
    oz = big ? B.z : player.z - span / 2,
    k = W / span;
  const px = (x) => (x - ox) * k,
    pz = (z) => (z - oz) * k;
  g.fillStyle = '#1b2418';
  g.fillRect(0, 0, W, W);
  g.drawImage(base, px(B.x), pz(B.z), B.s * k, B.s * k);
  const dot = (x, z, color, r, edge = true) => {
    let X = px(x),
      Y = pz(z);
    // things off the edge are pinned to it so you can still find them
    if (edge) {
      X = Math.max(6, Math.min(W - 6, X));
      Y = Math.max(6, Math.min(W - 6, Y));
    }
    g.beginPath();
    g.arc(X, Y, r, 0, 6.29);
    g.fillStyle = color;
    g.fill();
    g.lineWidth = 1.5;
    g.strokeStyle = 'rgba(0,0,0,.65)';
    g.stroke();
  };
  const marks = lootMarks();
  dot(CABIN.x, CABIN.z, '#ffd08a', 6);
  for (const c of marks.camps) if (c.full) dot(c.x, c.z, '#d9d06a', 4, big);
  if (marks.drop) dot(marks.drop.x, marks.drop.z, '#ff7a20', 7);
  if (marks.pack) dot(marks.pack.x, marks.pack.z, '#7fd6ff', 6);
  if (truck.visible) dot(truck.position.x, truck.position.z, '#fff', 5);
  for (const e of enemies)
    if (e.state !== 'dead') dot(e.x, e.z, e.type === 'wolf' ? '#ff9a3c' : '#ff4438', e.type === 'brute' ? 5 : 3.5, e.horde);
  g.save();
  g.translate(px(player.x), pz(player.z));
  g.rotate(-player.yaw);
  g.beginPath();
  g.moveTo(0, -9);
  g.lineTo(6, 7);
  g.lineTo(0, 3);
  g.lineTo(-6, 7);
  g.closePath();
  g.fillStyle = '#fff6e0';
  g.fill();
  g.strokeStyle = '#000';
  g.lineWidth = 1.2;
  g.stroke();
  g.restore();
  $('mapLabel').textContent = 'N ▲  ·  M map';
}

export const toggleMap = () => $('map').classList.toggle('big');
