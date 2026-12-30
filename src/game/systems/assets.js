/*
 * Loads the Sculta-built GLBs and bakes them down: every part's material colour goes into vertex
 * colours, so a creature costs one draw call per moving limb instead of one per part.
 * Also renders the inventory icons from the same models.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ITEM_DEFS, GEAR } from '../content/items.js';

const NAMES = [
  ...Object.keys(ITEM_DEFS),
  ...Object.keys(GEAR),
  'zombie',
  'wolf',
  'supply_crate',
  'backpack',
  'spikes',
  'camp',
];

/* limbs that move, and which other parts ride along with each */
const RIGS = {
  zombie: {
    body: null,
    head: ['eyeL', 'eyeR', 'jaw', 'hair', 'neck', 'brow', 'nose', 'socket', 'mouth', 'teeth', 'ears', 'locks'],
    armL: ['elbowL', 'foreL', 'handL', 'fingersL'],
    armR: ['elbowR', 'foreR', 'handR', 'fingersR', 'armwound'],
    legL: ['kneeL', 'shinL', 'footL'],
    legR: ['kneeR', 'shinR', 'sockR', 'footR'],
  },
  wolf: {
    body: null,
    head: ['muzzle', 'nose', 'earL', 'earR', 'eyeL', 'eyeR', 'fangs'],
    legFL: [],
    legFR: [],
    legBL: [],
    legBR: [],
    tail: [],
  },
};

export const MAT = {
  matte: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0 }),
  metal: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.75 }),
  glow: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
};

/*
 * Creatures get a little of their own colour back as fill light, so faces and clothes still read when
 * backlit or at night instead of turning into black cut-outs. (clone() does not copy onBeforeCompile,
 * hence a factory.)
 */
export function creatureMaterial(tint = 0xffffff) {
  const m = MAT.matte.clone();
  m.color.set(tint);
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * 0.09;',
    );
  };
  m.customProgramCacheKey = () => 'creature';
  return m;
}
export const CREATURE = creatureMaterial();

export const assets = {};
export const icons = {};

/* gather meshes under `nodes`, expressed relative to `origin`, one geometry per material class */
function bake(nodes, origin, into) {
  const bins = { matte: [], metal: [], glow: [], cloth: [] };
  const inv = new THREE.Matrix4().makeTranslation(-origin.x, -origin.y, -origin.z);
  for (const node of nodes)
    node.traverse((m) => {
      if (!m.isMesh) return;
      const src = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
      if (!src.attributes.normal) src.computeVertexNormals();
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', src.attributes.position.clone());
      g.setAttribute('normal', src.attributes.normal.clone());
      g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld));
      const mat = m.material,
        glow = mat.emissive && mat.emissive.r + mat.emissive.g + mat.emissive.b > 0.05,
        // shirts are baked white so each creature can be given its own colour
        cloth = mat.name === 'shirt',
        kind = glow ? 'glow' : cloth ? 'cloth' : mat.metalness > 0.3 ? 'metal' : 'matte',
        c = glow ? mat.emissive.clone().multiplyScalar(2.2) : cloth ? new THREE.Color(1, 1, 1) : mat.color;
      const col = new Float32Array(g.attributes.position.count * 3);
      for (let i = 0; i < col.length; i += 3) col.set([c.r, c.g, c.b], i);
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      bins[kind].push(g);
    });
  for (const [kind, list] of Object.entries(bins)) {
    if (!list.length) continue;
    const mesh = new THREE.Mesh(mergeGeometries(list), kind === 'cloth' ? MAT.matte : MAT[kind]);
    mesh.userData.cloth = kind === 'cloth';
    mesh.castShadow = mesh.receiveShadow = kind !== 'glow';
    into.add(mesh);
    list.forEach((g) => g.dispose());
  }
}

function prepare(name, scene) {
  scene.updateMatrixWorld(true);
  const rig = RIGS[name];
  const out = new THREE.Group();
  if (!rig) {
    bake([scene], new THREE.Vector3(), out);
    return out;
  }
  const byName = {};
  scene.traverse((o) => o.name && (byName[o.name] ??= o));
  const used = new Set();
  for (const [limb, riders] of Object.entries(rig)) {
    if (limb === 'body') continue;
    const node = byName[limb];
    if (!node) continue;
    const pivot = node.getWorldPosition(new THREE.Vector3());
    const group = new THREE.Group();
    group.name = limb;
    group.position.copy(pivot);
    const nodes = [node, ...riders.map((r) => byName[r]).filter(Boolean)];
    nodes.forEach((n) => used.add(n));
    bake(nodes, pivot, group);
    out.add(group);
  }
  const rest = [];
  scene.traverse((o) => {
    if (o.isMesh) {
      let p = o;
      while (p && !used.has(p)) p = p.parent;
      if (!p) rest.push(o);
    }
  });
  const body = new THREE.Group();
  body.name = 'body';
  bake(rest, new THREE.Vector3(), body);
  out.add(body);
  return out;
}

export async function loadAssets(progress) {
  const loader = new GLTFLoader();
  let done = 0;
  await Promise.all(
    NAMES.map(async (name) => {
      try {
        const gltf = await loader.loadAsync(`/models/${name}.glb`);
        assets[name] = prepare(name, gltf.scene);
      } catch (e) {
        console.error('model failed to load', name, e);
        assets[name] = new THREE.Group();
      }
      progress?.(++done / NAMES.length);
    }),
  );
  renderIcons();
}

/* a private little renderer draws each model once, then is thrown away */
function renderIcons() {
  let r;
  try {
    r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  } catch {
    return;
  }
  r.setSize(128, 128, false);
  r.toneMapping = THREE.ACESFilmicToneMapping;
  r.toneMappingExposure = 1.6;
  const scene = new THREE.Scene();
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 50);
  scene.add(new THREE.HemisphereLight(0xfff2dc, 0x40342a, 2.6));
  const sun = new THREE.DirectionalLight(0xffffff, 3);
  sun.position.set(2, 4, 3);
  scene.add(sun);
  for (const name of [...Object.keys(ITEM_DEFS), ...Object.keys(GEAR)]) {
    const proto = assets[name];
    if (!proto) continue;
    const holder = new THREE.Group(),
      model = proto.clone(true);
    holder.add(model);
    const long = GEAR[name] && GEAR[name].slot !== 'armor';
    if (long || name === 'arrow') holder.rotation.z = -0.78; // lay weapons across the tile
    if (name === 'rifle') {
      // its length runs into the screen, so turn it side-on first
      model.rotation.y = -Math.PI / 2;
      holder.rotation.z = 0.45;
    }
    scene.add(holder);
    holder.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(holder),
      c = box.getCenter(new THREE.Vector3()),
      size = box.getSize(new THREE.Vector3());
    const dir = long || name === 'arrow' ? new THREE.Vector3(0, 0.1, 1) : new THREE.Vector3(0.55, 0.62, 1);
    cam.position.copy(c).addScaledVector(dir.normalize(), 6);
    cam.lookAt(c);
    const half = Math.max(size.x, size.y, size.z) * (long || name === 'arrow' ? 0.54 : 0.64) || 1;
    cam.left = cam.bottom = -half;
    cam.right = cam.top = half;
    cam.updateProjectionMatrix();
    r.render(scene, cam);
    icons[name] = r.domElement.toDataURL('image/png');
    scene.remove(holder);
  }
  r.dispose();
  r.forceContextLoss();
}

export const icon = (name, cls = 'ico') => (icons[name] ? `<img class="${cls}" src="${icons[name]}" alt="" draggable="false">` : '');
