import { uDetail } from '../core/renderer.js';
import * as THREE from 'three';
import { rng, fbm, smooth } from '../core/helpers.js';
import { CABIN, DOCK, FALL, ROAD, segDist, shoreDist, H, slopeAt, onCliff } from './land.js';
import { scene } from '../core/renderer.js';
import { rgb, TX, HIRES, cutoutTexture } from '../render/textures.js';
import { foliageMat } from '../render/materials.js';
import { Builder, M } from '../render/builder.js';
import { geoFrom, Mesher, col, grassGeo, flowerGeo, rockGeo } from './vegetationGeo.js';
import { dummy, addCollider } from './forest.js';
import { BUSH_SPOTS, MUSHROOM_SPOTS, BOULDER_SPOTS } from './spots.js';
import { quality } from '../render/post.js';
import { addContact } from './contact.js';

/* ===================== 10. meadow, flowers, stones ===================== */
let grassGeos, flowerGeos, grassMat, flowerMat;
const meadow = new Map(),
  CELL = 20;
function buildMeadowAssets() {
  grassGeos = [0, 1, 2, 3].map(grassGeo);
  flowerGeos = [0, 1, 2, 3].map(flowerGeo);
  grassMat = foliageMat({ roughness: 0.72 }, { wind: 0.11, sss: 1.35, key: 'grass' });
  flowerMat = foliageMat({ roughness: 0.6 }, { wind: 0.08, sss: 1.1, key: 'flower' });
}
function plantOk(x, z) {
  if (H(x, z) < 0.28 || slopeAt(x, z) > 0.75 || onCliff(x, z)) return false;
  const dx = x - CABIN.x,
    dz = z - CABIN.z;
  if (dx * dx + dz * dz < 30) return false;
  if (x < -18 && z > -30 && z < 45 && segDist(x, z, ROAD) < 1.9) return false;
  if (x > DOCK.x0 - 0.5 && x < DOCK.x1 && Math.abs(z - DOCK.z) < 1.3) return false;
  if (Math.hypot(x - 43, z + 7) < 4) return false;
  return true;
}
function makeCell(i, j) {
  const r = rng((i * 73856093) ^ (j * 19349663)),
    x0 = i * CELL,
    z0 = j * CELL,
    c = new THREE.Color(),
    list = [];
  const place = (geo, mat, arr) => {
    if (!arr.length) return;
    const m = new THREE.InstancedMesh(geo, mat, arr.length);
    arr.forEach((a, k) => {
      dummy.position.set(a[0], a[1], a[2]);
      dummy.rotation.set((r() - 0.5) * 0.2, r() * 6.28, (r() - 0.5) * 0.2);
      dummy.scale.set(a[3], a[3] * a[4], a[3]);
      dummy.updateMatrix();
      m.setMatrixAt(k, dummy.matrix);
      if (a[5] === 'f') c.setRGB(0.85 + r() * 0.3, 0.85 + r() * 0.3, 0.85 + r() * 0.3);
      else c.setHSL(0.13 + r() * 0.13, 0.35 + r() * 0.3, 0.62 + r() * 0.22);
      m.setColorAt(k, c);
    });
    m.receiveShadow = true;
    m.layers.set(1);
    m.computeBoundingSphere();
    m.userData.full = arr.length;
    m.matrixAutoUpdate = false;
    scene.add(m);
    list.push(m);
  };
  const G = [[], [], [], []],
    F = [[], [], [], []];
  for (let k = 0; k < 2500; k++) {
    const x = x0 + r() * CELL,
      z = z0 + r() * CELL,
      v = fbm(x * 0.13, z * 0.13, 2),
      t = r();
    if (!plantOk(x, z)) continue;
    const type = v > 0.6 ? (t < 0.6 ? 1 : 2) : v < 0.4 ? (t < 0.7 ? 0 : 3) : t < 0.45 ? 0 : t < 0.65 ? 1 : t < 0.82 ? 2 : 3;
    G[type].push([x, H(x, z) - 0.015, z, 0.7 + r() * 0.7, 0.75 + r() * 0.6, 'g']);
  }
  for (let k = 0; k < 430; k++) {
    const x = x0 + r() * CELL,
      z = z0 + r() * CELL;
    if (!plantOk(x, z)) continue;
    const v = fbm(x * 0.085 + 11, z * 0.085, 2),
      w = fbm(x * 0.1, z * 0.1 + 23, 2);
    if (v < 0.47 && r() > 0.12) continue;
    const type = w < 0.4 ? 1 : w < 0.52 ? 0 : w < 0.62 ? 2 : r() < 0.5 ? 3 : 0;
    F[type].push([x, H(x, z) - 0.01, z, 0.75 + r() * 0.55, 0.85 + r() * 0.35, 'f']);
  }
  G.forEach((a, t) => place(grassGeos[t], grassMat, a));
  F.forEach((a, t) => place(flowerGeos[t], flowerMat, a));
  if (list.length) meadow.set(i + ',' + j, { list, cx: x0 + CELL / 2, cz: z0 + CELL / 2 });
}
/*
 * Every cell is grown while the game loads (about a second) rather than while you walk, so there
 * is never a hitch from building grass mid-stride. Walking only changes what is drawn.
 */
async function growMeadow(progress) {
  const i0 = Math.floor(-112 / CELL),
    i1 = Math.floor(104 / CELL);
  for (let j = i0; j <= i1; j++) {
    for (let i = i0; i <= i1; i++) makeCell(i, j);
    await progress(0.74 + (0.05 * (j - i0)) / (i1 - i0), 'Sowing the meadow…');
  }
}
function updateMeadow(px, pz) {
  const R0 = quality.preset.meadow;
  for (const cell of meadow.values()) {
    const d = Math.hypot(cell.cx - px, cell.cz - pz);
    // thin out gradually with distance instead of in visible rings
    const f = 1 - 0.82 * smooth(16, 52, d);
    for (const m of cell.list) {
      m.visible = d < R0 + 10;
      m.count = Math.floor(m.userData.full * f * quality.density(d));
    }
  }
}
const boulders = [];
/* the foot of a rock sits in its own shade (rock geometry has radius 1, so height is in object units) */
function grounded(m) {
  m.onBeforeCompile = (s) => {
    s.uniforms.uDetail = uDetail;
    s.vertexShader =
      'attribute float aWear; varying float vFoot; varying float vWear;\n' +
      s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vFoot=position.y; vWear=aWear;');
    s.fragmentShader =
      'varying float vFoot; varying float vWear; uniform float uDetail;\n' +
      s.fragmentShader.replace(
        '#include <map_fragment>',
        '#include <map_fragment>\n diffuseColor.rgb*=mix(0.42,1.0,smoothstep(-0.3,0.45,vFoot));\n diffuseColor.rgb=mix(diffuseColor.rgb, diffuseColor.rgb*1.9+0.025, vWear*uDetail*smoothstep(-0.1,0.3,vFoot));',
      );
  };
  m.customProgramCacheKey = () => 'grounded';
  return m;
}
const sizeCasts = (s) => s > 0.24;
function buildStones() {
  const geos = [1, 2].map((s) => rockGeo(s, 1)),
    r = rng(808),
    cells = new Map(),
    c = new THREE.Color();
  const mat = grounded(new THREE.MeshStandardMaterial({ map: TX.stone, roughness: 0.9, bumpMap: HIRES ? TX.stone : null, bumpScale: 3 }));
  const add = (x, z, s) => {
    const y = H(x, z),
      v = (r() * 2) | 0,
      big = sizeCasts(s),
      key = Math.floor(x / 56) + ',' + Math.floor(z / 56) + ',' + v + big;
    if (!cells.has(key)) cells.set(key, { v, big, l: [] });
    cells.get(key).l.push([x, y + s * 0.08, z, s, r() * 6.28, y < 0.45 ? 0.3 + r() * 0.2 : 0.7 + r() * 0.35]);
  };
  for (let k = 0; k < 26000; k++) {
    const x = -60 + r() * 170,
      z = -86 + r() * 140,
      d = shoreDist(x, z);
    if (d > -1.4 && d < 1.4 && !onCliff(x, z)) add(x, z, 0.07 + Math.pow(r(), 3) * 0.55);
  }
  for (let k = 0; k < 3500; k++) {
    const x = -90 + r() * 180,
      z = -100 + r() * 170;
    if (shoreDist(x, z) > 1 && segDist(x, z, ROAD) > 2.5 && Math.hypot(x - CABIN.x, z - CABIN.z) > 7)
      add(x, z, 0.05 + Math.pow(r(), 4) * 0.35);
  }
  for (let k = 0; k < 140; k++) {
    const x = FALL.x + (r() - 0.5) * 42,
      z = -80 + r() * 5 + (Math.abs(x - FALL.x) < 4 ? 2 : 0);
    add(x, z, 0.4 + Math.pow(r(), 2) * 1.7);
  }
  for (const { v, big, l } of cells.values()) {
    const m = new THREE.InstancedMesh(geos[v], mat, l.length);
    l.forEach((a, i) => {
      dummy.position.set(a[0], a[1], a[2]);
      dummy.rotation.set(r() * 0.4 - 0.2, a[4], r() * 0.4 - 0.2);
      dummy.scale.setScalar(a[3]);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
      c.setRGB(a[5], a[5] * 0.97, a[5] * 0.92);
      m.setColorAt(i, c);
    });
    // only stones big enough to throw a visible shadow or show in the lake pay for either
    m.castShadow = big;
    m.receiveShadow = true;
    if (!big) m.layers.set(1);
    m.matrixAutoUpdate = false;
    m.computeBoundingSphere();
    scene.add(m);
  }
  /* big boulders that can be mined */
  const big = [rockGeo(9, 4), rockGeo(15, 4), rockGeo(21, 4)],
    boulderMat = grounded(new THREE.MeshStandardMaterial({ map: TX.stone, color: 0xb4aa9c, roughness: 0.92, bumpMap: HIRES ? TX.stone : null, bumpScale: 3.5 }));
  const spots = BOULDER_SPOTS;
  spots.forEach(([x, z], i) => {
    const s = 0.75 + r() * 0.55,
      m = new THREE.Mesh(big[i % 3], boulderMat);
    m.position.set(x, H(x, z) + s * 0.2, z);
    m.rotation.y = r() * 6;
    m.scale.setScalar(s);
    m.castShadow = m.receiveShadow = true;
    scene.add(m);
    const b = { id: i, x, z, s, mesh: m, hp: 4, alive: true };
    b.col = addCollider(x, z, s * 0.85, b);
    addContact(x, z, s * 1.55, 0.62, 'boulder' + i);
    boulders.push(b);
  });
}

/* bushes, mushrooms, reeds, fallen logs */
const bushes = [],
  mushrooms = [];
function buildUndergrowth() {
  const r = rng(321);
  const leafTex = cutoutTexture(256, 256, [52, 86, 30], (g) => {
    for (let i = 0; i < 150; i++) {
      const a = r() * 7,
        d = Math.sqrt(r()) * 105,
        x = 128 + Math.cos(a) * d,
        y = 128 + Math.sin(a) * d,
        s = 12 + r() * 10,
        k = r();
      g.save();
      g.translate(x, y);
      g.rotate(r() * 7);
      g.fillStyle = rgb(38 + k * 55, 70 + k * 70, 22 + k * 20);
      g.beginPath();
      g.moveTo(-s, 0);
      g.quadraticCurveTo(0, -s * 0.75, s, 0);
      g.quadraticCurveTo(0, s * 0.75, -s, 0);
      g.fill();
      g.strokeStyle = rgb(150, 180, 80, 0.7);
      g.lineWidth = 1.2;
      g.beginPath();
      g.moveTo(-s, 0);
      g.lineTo(s, 0);
      g.stroke();
      g.restore();
    }
  });
  const bmat = foliageMat({ map: leafTex }, { wind: 0.02, sss: 1.3, cut: true, key: 'bush' });
  const P = [],
    N = [],
    C = [],
    U = [],
    I = [];
  for (let k = 0; k < 90; k++) {
    const a = r() * 6.28,
      el = r() * 1.4,
      rr = 0.35 + r() * 0.3,
      cx = Math.cos(a) * Math.cos(el) * rr,
      cy = 0.15 + Math.sin(el) * rr * 1.1,
      cz = Math.sin(a) * Math.cos(el) * rr,
      s = 0.19 + r() * 0.1;
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(r() * 2 - 1, r() * 6, r() * 2 - 1)),
      b = P.length / 3;
    for (const [u, v] of [
      [0, 0],
      [1, 0],
      [0, 1],
      [1, 1],
    ]) {
      const p = new THREE.Vector3((u - 0.5) * s * 2, (v - 0.5) * s * 2, 0).applyQuaternion(q);
      P.push(cx + p.x, Math.max(0.02, cy + p.y), cz + p.z);
      const l = Math.hypot(cx, cy, cz);
      N.push(cx / l, cy / l + 0.3, cz / l);
      const sh = 0.55 + cy * 0.7;
      C.push(sh, sh, sh);
      U.push(u, v);
    }
    I.push(b, b + 1, b + 2, b + 2, b + 1, b + 3);
  }
  const bg = geoFrom(P, N, C, U, I),
    berryG = new THREE.SphereGeometry(0.028, 8, 6);
  const spots = BUSH_SPOTS;
  spots.forEach(([x, z], i) => {
    if (H(x, z) < 0.35) return;
    addContact(x, z, 1.0, 0.45);
    const g = new THREE.Group();
    g.position.set(x, H(x, z) - 0.04, z);
    const s = 0.9 + r() * 0.6;
    g.scale.setScalar(s);
    const m = new THREE.Mesh(bg, bmat);
    m.castShadow = m.receiveShadow = true;
    g.add(m);
    const bb = new Builder();
    for (let k = 0; k < 34; k++) {
      const a = r() * 6.28,
        el = 0.15 + r() * 1.1,
        rr = 0.62;
      bb.add(berryG, M.berry, Math.cos(a) * Math.cos(el) * rr, 0.17 + Math.sin(el) * rr, Math.sin(a) * Math.cos(el) * rr);
    }
    const berries = bb.build(false);
    g.add(berries);
    scene.add(g);
    bushes.push({ id: i, x, z, berries, full: true, day: 0 });
  });
  const cap = new THREE.SphereGeometry(0.09, 16, 8, 0, 6.29, 0, 1.45),
    stem = new THREE.CylinderGeometry(0.022, 0.032, 0.11, 10),
    gill = new THREE.CircleGeometry(0.088, 16),
    spot = new THREE.SphereGeometry(0.011, 6, 4);
  MUSHROOM_SPOTS.forEach(([x, z], i) => {
    const b = new Builder();
    for (let k = 0; k < 5; k++) {
      const ox = (r() - 0.5) * 0.55,
        oz = (r() - 0.5) * 0.55,
        s = 0.6 + r() * 0.8,
        tl = (r() - 0.5) * 0.3;
      b.add(stem, M.stem, ox, 0.055 * s, oz, 0, 0, tl, s, s, s);
      b.add(cap, M.mush, ox, 0.095 * s, oz, 0, 0, tl, s, s * 0.75, s);
      b.add(gill, M.stem, ox, 0.104 * s, oz, Math.PI / 2, tl, 0, s, s, s);
      for (let n = 0; n < 6; n++) {
        const a = r() * 6.28,
          e = r() * 1;
        b.add(
          spot,
          M.linen,
          ox + Math.cos(a) * Math.sin(e) * 0.09 * s,
          0.095 * s + Math.cos(e) * 0.069 * s,
          oz + Math.sin(a) * Math.sin(e) * 0.09 * s,
          0,
          0,
          0,
          s,
          s * 0.5,
          s,
        );
      }
    }
    const g = b.build(false);
    g.traverse((o) => o.layers.set(1));
    g.position.set(x, H(x, z), z);
    scene.add(g);
    mushrooms.push({ id: i, x, z, mesh: g, full: true, day: 0 });
  });
  /* reeds along the shore */
  const m = Mesher();
  for (let i = 0; i < 14; i++) {
    const a = r() * 6.28;
    m.blade((r() - 0.5) * 0.35, 0, (r() - 0.5) * 0.35, a, 0.6 + r() * 0.8, 0.022, 0.15 + r() * 0.3, col(0x25300f), col(0xb8a24e), 5);
  }
  const reed = m.geo(),
    list = [];
  for (let k = 0; k < 9000 && list.length < 650; k++) {
    const x = -50 + r() * 150,
      z = -78 + r() * 110,
      d = shoreDist(x, z);
    if (d > -0.7 && d < 0.5 && fbm(x * 0.2, z * 0.2, 2) > 0.52 && !(z > -22 && z < -12 && x < 2 && x > -12) && !(x > -8 && x < 12 && z > 0))
      list.push([x, z]);
  }
  const im = new THREE.InstancedMesh(reed, grassMat, list.length),
    c = new THREE.Color();
  list.forEach(([x, z], i) => {
    dummy.position.set(x, Math.max(H(x, z), -0.2), z);
    dummy.rotation.set(0, r() * 6, 0);
    dummy.scale.setScalar(0.6 + r() * 0.7);
    dummy.updateMatrix();
    im.setMatrixAt(i, dummy.matrix);
    c.setHSL(0.12 + r() * 0.1, 0.4, 0.65 + r() * 0.2);
    im.setColorAt(i, c);
  });
  im.receiveShadow = true;
  scene.add(im);
  /* fallen logs */
  const fl = new Builder();
  for (const [x, z, a, len] of [
    [-24, 6, 0.5, 3.4],
    [30, 14, 2.2, 2.8],
    [-38, -24, 1.2, 4],
    [44, -55, 0.2, 3.2],
    [21, 37, 1.9, 2.2],
  ]) {
    fl.log(M.bark, 0.27, len, x, H(x, z) + 0.2, z, a);
    fl.cyl(M.bark, 0.05, 0.09, 0.55, x + 0.3, H(x, z) + 0.55, z, 0.3, 0, 0.4, 7);
  }
  scene.add(fl.build());
}

export { buildMeadowAssets, growMeadow, updateMeadow, boulders, buildStones, bushes, mushrooms, buildUndergrowth };
