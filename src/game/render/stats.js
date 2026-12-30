/*
 * Debug overlay: FPS, frame time, CPU time, draw calls and triangles for ALL render passes
 * (shadow map, lake reflection, main view, bloom and the final pass).
 * Toggle with F3 or ` (backquote); `?stats` in the address turns it on from the start.
 */
import { renderer } from '../core/renderer.js';

// three.js would otherwise clear its counters on every render() call and only the last pass would show
renderer.info.autoReset = false;

export const stats = { fps: 0, ms: 0, cpu: 0, calls: 0, triangles: 0 };
let el = null,
  on = false,
  label = () => '';
let frames = 0,
  spent = 0,
  work = 0;

/* called once, at the start of every drawn frame */
export function statsBegin() {
  renderer.info.reset();
}
/* called after the last pass */
export function statsEnd() {
  stats.calls = renderer.info.render.calls;
  stats.triangles = renderer.info.render.triangles;
}
/* interval = seconds since the previous animation frame, cpu = milliseconds spent in tick + render */
export function statsFrame(interval, cpu) {
  frames++;
  spent += interval;
  work += cpu;
  if (spent < 0.5) return;
  stats.fps = frames / spent;
  stats.ms = (spent / frames) * 1000;
  stats.cpu = work / frames;
  frames = spent = work = 0;
  paint();
}
export function paint() {
  if (!on || !el) return;
  el.textContent =
    `${stats.fps.toFixed(0)} FPS  ${stats.ms.toFixed(1)} ms (cpu ${stats.cpu.toFixed(1)})\n` +
    `${stats.calls} draws  ${(stats.triangles / 1000).toFixed(0)}k tris\n${label()}`;
}
export function showStats(v = !on) {
  on = v;
  if (el) el.style.display = on ? 'block' : 'none';
  paint();
}
export function initStats(describe) {
  label = describe;
  el = document.createElement('div');
  el.id = 'perfstats';
  el.style.cssText =
    'position:fixed;left:50%;bottom:2px;transform:translateX(-50%);z-index:50;pointer-events:none;white-space:pre;' +
    'text-align:center;font:11px/1.35 ui-monospace,monospace;color:#cfe;background:rgba(0,0,0,.62);padding:3px 8px;border-radius:4px';
  document.body.appendChild(el);
  addEventListener('keydown', (e) => {
    if (e.code !== 'F3' && e.code !== 'Backquote') return;
    e.preventDefault();
    showStats();
  });
  showStats(new URLSearchParams(location.search).has('stats'));
}
