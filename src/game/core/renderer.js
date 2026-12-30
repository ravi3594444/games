import * as THREE from 'three';

/* ===================== 2. renderer, fog, textures ===================== */
// Created here and attached by boot(), so importing the engine never touches the page.
const canvas = document.createElement('canvas');
canvas.id = 'view';
canvas.tabIndex = 0;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false;
const MAXA = renderer.capabilities.getMaxAnisotropy();
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(50, 1, 0.16, 2600);
camera.layers.enable(1);
scene.add(camera);
const SUN = new THREE.Vector3(-0.74, 0.31, -0.56).normalize();
// 0 on the Fast preset: shaders skip their extra detail without recompiling anything
const uDetail = { value: 1 };
const uTime = { value: 0 },
  uSunDir = { value: SUN };

export { canvas, renderer, MAXA, scene, camera, SUN, uTime, uSunDir, uDetail };
