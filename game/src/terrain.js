// Skylark Ridge — the world: ridges, river, runway, rings, clouds, trees.
// One job: build the course from a seed and answer "what is the ground here?".

import { CFG } from './config.js';
import { mulberry32, range, smoothHash2 } from './rng.js';

export class World {
  constructor(seed, missionId) {
    this.seed = seed;
    this.missionId = missionId;
    const rng = mulberry32(seed * 7919 + 13);
    // Ridge phases: rolling hills that read as recognisable terrain.
    this.ridgeA = range(rng, 0, 6.28);
    this.ridgeB = range(rng, 0, 6.28);
    this.ridgeC = range(rng, 0, 6.28);
    this.canyon = missionId === 'slalom';
    this.buildCourse(rng);
    this.buildScenery(rng);
  }

  buildCourse(rng) {
    // Rings / gates along the course.
    this.rings = [];
    const n = this.missionId === 'landing' ? 0 : this.missionId === 'slalom' ? 10 : 8;
    const z0 = this.missionId === 'slalom' ? 2200 : 700;
    const zStep = this.missionId === 'slalom' ? 520 : 780;
    for (let i = 0; i < n; i++) {
      const z = z0 + i * zStep + range(rng, -40, 40);
      const swing = this.canyon ? 55 : 120;
      const x = Math.sin(i * 1.35 + this.ridgeA) * swing + range(rng, -18, 18);
      const y = this.canyon
        ? 95 + Math.sin(i * 0.9 + this.ridgeB) * 35
        : 130 + Math.sin(i * 0.8 + this.ridgeC) * 70;
      this.rings.push({ x, y, z, r: CFG.ringRadius, passed: false, index: i });
    }
    this.nextRing = 0;
  }

  buildScenery(rng) {
    // Clouds: fixed billboards high over the valley.
    this.clouds = [];
    for (let i = 0; i < 26; i++) {
      this.clouds.push({
        x: range(rng, -700, 700),
        y: range(rng, 320, 520),
        z: range(rng, 0, CFG.courseLength),
        s: range(rng, 60, 170),
      });
    }
    // Trees: cones on the valley floor near the course.
    this.trees = [];
    for (let i = 0; i < 150; i++) {
      const z = range(rng, 100, CFG.courseLength);
      const side = rng() < 0.5 ? -1 : 1;
      const x = side * range(rng, 45, 320);
      this.trees.push({ x, z, h: range(rng, 9, 18), y: this.groundHeight(x, z) });
    }
    // A little village beside the runway, so the terrain reads as inhabited.
    this.houses = [];
    for (let i = 0; i < 9; i++) {
      const x = range(rng, 60, 190) * (rng() < 0.5 ? -1 : 1);
      const z = range(rng, 500, 1300);
      this.houses.push({ x, z, w: range(rng, 14, 24), h: range(rng, 8, 14), y: this.groundHeight(x, z) });
    }
  }

  // Height of the ground at (x, z). Flat inside the runway strip and the
  // valley corridor; rising ridges and canyon walls further out.
  groundHeight(x, z) {
    const ax = Math.abs(x);
    const corridor = Math.max(0, (ax - 55) / 130); // 0 in the valley, 1+ on the ridges
    const hills =
      Math.sin(z * 0.004 + this.ridgeA) * 26 +
      Math.sin(z * 0.011 + this.ridgeB) * 14 +
      smoothHash2(x * 0.02, z * 0.02, this.seed) * 60;
    const walls = this.canyon ? Math.pow(Math.max(0, (ax - 70) / 90), 2) * 160 : 0;
    let h = hills * corridor + walls;
    // Runway strip is graded flat.
    const r = CFG.runway;
    if (z > r.z0 - 60 && z < r.z1 + 60 && ax < r.halfWidth + 40) {
      const edge = Math.min(1, (ax - r.halfWidth) / 40);
      h = h * Math.max(0, edge) * 0.4;
      if (ax < r.halfWidth + 8) h = 0;
    }
    return Math.max(0, h);
  }

  // Far ridge silhouette height (for the horizon), in world metres.
  ridgeHeight(t) {
    return (
      150 +
      Math.sin(t * 1.7 + this.ridgeA) * 70 +
      Math.sin(t * 3.1 + this.ridgeB) * 42 +
      Math.sin(t * 5.3 + this.ridgeC) * 22
    );
  }

  ringAt(i) {
    return this.rings[i] ?? null;
  }

  resetRings() {
    for (const r of this.rings) r.passed = false;
    this.nextRing = 0;
  }
}
