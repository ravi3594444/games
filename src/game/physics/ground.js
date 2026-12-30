/* What is underfoot, and the splash or puff a footfall makes there. */
import { CABIN, ROAD, segDist, H } from '../world/land.js';
import { cabinLocal } from '../world/cabin.js';
import { groundAt, onDock, onBridge } from './collision.js';
import { splash, dust } from './particles.js';

/* the same places the terrain paints as bare earth: the cart road and the trampled yard */
function isDirt(x, z) {
  if (x > -160 && x < 0 && z > -30 && z < 45 && segDist(x, z, ROAD) < 2.1) return true;
  return Math.hypot(x - CABIN.x, z - CABIN.z) < 6.2;
}

export function footfall(x, z, power = 1) {
  if (H(x, z) < 0 && groundAt(x, z) < 0) return splash(x, z, 0.7 * power);
  const [lx, lz] = cabinLocal(x, z);
  if ((Math.abs(lx) < 3.4 && lz > -2.6 && lz < 4.4) || onDock(x, z) || onBridge(x, z) !== null) return;
  if (isDirt(x, z)) dust(x, groundAt(x, z), z, power);
}
