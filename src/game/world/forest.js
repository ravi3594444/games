import * as THREE from 'three';
import { rng, fbm } from '../core/helpers.js';
import { CABIN, RIVER, ROAD, BRIDGE, segDist, shoreDist, H, slopeAt, onCliff } from './land.js';
import { scene } from '../core/renderer.js';
import { TX, HIRES, branchTexture } from '../render/textures.js';
import { foliageMat, swayTrunk } from '../render/materials.js';
import { crowds } from './spots.js';
import { spruceGeo, trunkGeo } from './vegetationGeo.js';
import { quality } from '../render/post.js';
import { addContact } from './contact.js';

/* ===================== 9. forest (instanced, chunked, LOD) ===================== */
const trees = [],
  treeCells = new Map(),
  colliders = new Map();
const dummy = new THREE.Object3D(),
  ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
function addCollider(x, z, r, ref) {
  const k = Math.floor(x / 6) + ',' + Math.floor(z / 6);
  if (!colliders.has(k)) colliders.set(k, []);
  const c = { x, z, r, ref };
  colliders.get(k).push(c);
  return c;
}
function treeAllowed(x, z) {
  if (onCliff(x, z)) return false;
  if (shoreDist(x, z) < 1.6 || H(x, z) < 0.45 || slopeAt(x, z) > 0.85) return false;
  if (Math.hypot(x - CABIN.x, z - CABIN.z) < 9.5 || Math.hypot(x + 27, z + 9) < 7 || Math.hypot(x + 27, z + 15.5) < 4.5) return false;
  if (segDist(x, z, ROAD) < 4 || segDist(x, z, RIVER) < 7) return false;
  if (Math.hypot(x - 43, z + 7) < 9 || Math.hypot(x - BRIDGE.x, z - BRIDGE.z) < 11 || Math.hypot(x + 40, z - 24) < 7) return false;
  if (crowds(x, z)) return false;
  /* keep the view from the meadow open */
  if (z > -34 && z < 60 && x > -24 - Math.max(0, z) * 0.3 && x < 30 + Math.max(0, z) * 0.2) return false;
  return true;
}
let spruceSets, TRUNK, leafMat, trunkMat, branchTex;
function buildForest() {
  branchTex = branchTexture();
  leafMat = foliageMat({ map: branchTex, color: 0xd6e0c8, roughness: 0.82 }, { wind: 0.0028, sss: 1.1, cut: true, tree: true, key: 'leaf' });
  trunkMat = swayTrunk(new THREE.MeshStandardMaterial({ map: TX.bark, roughness: 1, bumpMap: HIRES ? TX.bark : null, bumpScale: 4 }));
  spruceSets = [11, 23, 37].map((s) => [0, 1, 2].map((l) => spruceGeo(s, l)));
  TRUNK = trunkGeo();
  const thinTrunk = trunkGeo(5, 1);
  const r = rng(4242);
  const scatter = (x0, x1, z0, z1, sp, far) => {
    for (let z = z0; z < z1; z += sp)
      for (let x = x0; x < x1; x += sp) {
        const px = x + (r() - 0.5) * sp * 0.95,
          pz = z + (r() - 0.5) * sp * 0.95,
          dens = fbm(px * 0.045, pz * 0.045, 3);
        const s = (0.55 + r() * 0.65) * (dens > 0.55 ? 1.15 : 0.95),
          rot = r() * 6.28,
          tint = r(),
          vr = (r() * 3) | 0;
        if (dens < 0.34) continue;
        if (far) {
          if (H(px, pz) > 40 + r() * 10 || H(px, pz) < 1 || slopeAt(px, pz) > 1.15 || onCliff(px, pz)) continue;
        } else if (!treeAllowed(px, pz)) continue;
        trees.push({ id: trees.length, x: px, z: pz, y: H(px, pz) - 0.18 * s, s, rot, tint, vr, far, alive: true, hp: 5 });
      }
  };
  scatter(-105, 115, -112, 75, 3.7, false);
  scatter(-240, 240, -245, -112, 5.6, true);
  scatter(-190, -105, -112, 90, 6, true);
  scatter(115, 190, -112, 90, 6, true);
  for (const t of trees) {
    const size = t.far ? 90 : 40,
      key = (t.far ? 'F' : 'N') + Math.floor(t.x / size) + ',' + Math.floor(t.z / size) + ',' + t.vr;
    if (!treeCells.has(key)) treeCells.set(key, { list: [], far: t.far, vr: t.vr });
    treeCells.get(key).list.push(t);
  }
  const c = new THREE.Color();
  for (const cell of treeCells.values()) {
    const n = cell.list.length;
    cell.meshes = [];
    let cx = 0,
      cz = 0;
    for (const t of cell.list) {
      cx += t.x / n;
      cz += t.z / n;
    }
    cell.cx = cx;
    cell.cz = cz;
    const lods = cell.far ? [2] : [0, 1];
    for (const l of lods) {
      const f = new THREE.InstancedMesh(spruceSets[cell.vr][l], leafMat, n),
        tr = cell.far ? null : new THREE.InstancedMesh(l ? thinTrunk : TRUNK, trunkMat, n);
      cell.list.forEach((t, i) => {
        dummy.position.set(t.x, t.y, t.z);
        dummy.rotation.set(0, t.rot, 0);
        dummy.scale.set(t.s * (0.9 + t.tint * 0.25), t.s, t.s * (0.9 + t.tint * 0.25));
        dummy.updateMatrix();
        f.setMatrixAt(i, dummy.matrix);
        if (tr) tr.setMatrixAt(i, dummy.matrix);
        c.setHSL(0.2 + t.tint * 0.13, 0.25, 0.6 + t.tint * 0.25);
        f.setColorAt(i, c);
        t.idx = i;
        t.cell = cell;
      });
      for (const m of [f, tr]) {
        if (!m) continue;
        m.castShadow = !cell.far;
        m.receiveShadow = !cell.far;
        m.computeBoundingSphere();
        m.matrixAutoUpdate = false;
        scene.add(m);
      }
      cell.meshes.push({ l, f, tr });
    }
  }
  for (const t of trees) {
    if (t.far) continue;
    t.col = addCollider(t.x, t.z, 0.3 * t.s + 0.08, t);
    addContact(t.x, t.z, 1.15 * t.s, 0.55);
  }
}
function showLOD(cell, near) {
  for (const m of cell.meshes) {
    const v = (m.l === 0) === near;
    m.f.visible = v;
    m.tr.visible = v;
  }
}
function updateTreeLOD(px, pz) {
  for (const c of treeCells.values()) {
    if (c.far) continue;
    // a little hysteresis stops a cell flickering between detail levels on the boundary
    const limit = quality.preset.treeLod + (c.near ? 4 : 0);
    c.near = Math.hypot(c.cx - px, c.cz - pz) < limit;
    showLOD(c, c.near);
  }
}
/* the reflection is rippled and blurred, so it can always use the cheap trees */
function setReflectionLOD(on) {
  for (const c of treeCells.values()) if (!c.far && c.near) showLOD(c, !on);
}
function setTreeVisible(t, on) {
  if (on) {
    dummy.position.set(t.x, t.y, t.z);
    dummy.rotation.set(0, t.rot, 0);
    dummy.scale.set(t.s * (0.9 + t.tint * 0.25), t.s, t.s * (0.9 + t.tint * 0.25));
    dummy.updateMatrix();
  }
  const mx = on ? dummy.matrix : ZERO;
  for (const m of t.cell.meshes) {
    m.f.setMatrixAt(t.idx, mx);
    m.f.instanceMatrix.needsUpdate = true;
    if (m.tr) {
      m.tr.setMatrixAt(t.idx, mx);
      m.tr.instanceMatrix.needsUpdate = true;
    }
  }
}

/* a struck tree shudders for a moment */
const shaking = new Map();
const tilt = new THREE.Object3D();
function shakeTree(t) {
  shaking.set(t, 0.6);
}
function updateShake(dt) {
  for (const [t, left] of shaking) {
    const k = Math.max(0, left - dt);
    if (!t.alive) {
      shaking.delete(t);
      continue;
    }
    const sway = Math.sin(k * 40) * k * 0.05;
    tilt.position.set(t.x, t.y, t.z);
    tilt.rotation.set(sway, t.rot, sway * 0.7);
    tilt.scale.set(t.s * (0.9 + t.tint * 0.25), t.s, t.s * (0.9 + t.tint * 0.25));
    tilt.updateMatrix();
    for (const m of t.cell.meshes) {
      m.f.setMatrixAt(t.idx, tilt.matrix);
      m.f.instanceMatrix.needsUpdate = true;
      if (m.tr) {
        m.tr.setMatrixAt(t.idx, tilt.matrix);
        m.tr.instanceMatrix.needsUpdate = true;
      }
    }
    if (k > 0) shaking.set(t, k);
    else shaking.delete(t);
  }
}

export {
  trees,
  colliders,
  dummy,
  addCollider,
  spruceSets,
  TRUNK,
  leafMat,
  trunkMat,
  buildForest,
  updateTreeLOD,
  setReflectionLOD,
  setTreeVisible,
  shakeTree,
  updateShake,
};
