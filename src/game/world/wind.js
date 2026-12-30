/*
 * One wind for the whole valley. Grass, flowers, bushes, trees, mist, clouds, chimney smoke,
 * falling debris and the wind sound all read it, so a gust is seen and heard at the same moment.
 */
import { clamp } from '../core/helpers.js';

export const wind = {
  strength: 1, // about 0.3 (still) to 1.6 (gusty)
  x: 0.86, // direction the wind blows towards, unit vector on the ground plane
  z: 0.5,
  travel: 0, // metres the air has moved; scrolls gust patterns without jumps when strength changes
};
// xy = direction, z = strength, w = travel
export const uWind = { value: new Float32Array([wind.x, wind.z, 1, 0]) };
// how far mist and cloud have drifted, in metres
export const mistDrift = new Float32Array(2);

export function updateWind(dt, t) {
  const angle = 0.52 + Math.sin(t * 0.013) * 0.55 + Math.sin(t * 0.037 + 2) * 0.25;
  wind.x = Math.cos(angle);
  wind.z = Math.sin(angle);
  wind.strength = clamp(0.85 + Math.sin(t * 0.071) * 0.35 + Math.sin(t * 0.23 + 1.7) * 0.22 + Math.sin(t * 0.61) * 0.1, 0.25, 1.6);
  wind.travel += dt * (1.2 + wind.strength * 2.6);
  mistDrift[0] += dt * wind.x * wind.strength * 0.7;
  mistDrift[1] += dt * wind.z * wind.strength * 0.7;
  const u = uWind.value;
  u[0] = wind.x;
  u[1] = wind.z;
  u[2] = wind.strength;
  u[3] = wind.travel;
}
