// Skylark Ridge — mission logic: objectives, scoring, win and lose.
// One job: decide what counts as progress and what the flight was worth.

import { CFG, MISSIONS } from './config.js';

export class MissionRun {
  constructor(def, world) {
    this.def = def;
    this.world = world;
    this.score = 0;
    this.ringsPassed = 0;
    this.ringsMissed = 0;
    this.elapsed = 0;
    this.state = 'flying'; // flying | done
    this.outcome = null; // 'complete' | 'landed' | 'crashed' | 'fuel' | 'course-end'
    this.landingQuality = null;
    this.events = [];
  }

  static forIndex(i, world) {
    return new MissionRun(MISSIONS[i], world);
  }

  // Called after each physics step with the plane's previous z.
  update(dt, plane, prevZ) {
    if (this.state !== 'flying') return;
    this.elapsed += dt;
    const w = this.world;

    // Ring / gate crossings.
    for (let i = w.nextRing; i < w.rings.length; i++) {
      const ring = w.rings[i];
      if (prevZ < ring.z && plane.z >= ring.z) {
        const dx = plane.x - ring.x;
        const dy = plane.y - ring.y;
        const dist = Math.hypot(dx, dy);
        if (dist < ring.r) {
          ring.passed = true;
          this.ringsPassed++;
          this.score += this.def.id === 'slalom' ? CFG.gatePoints : CFG.ringPoints;
          this.events.push('ring');
        } else {
          this.ringsMissed++;
          this.events.push('miss');
        }
        w.nextRing = i + 1;
      } else if (plane.z < ring.z) {
        break;
      }
    }

    if (plane.crashed) {
      this.finish('crashed');
    } else if (plane.landed) {
      this.landingQuality = this.gradeLanding(plane);
      this.score += Math.round(CFG.landingBase * this.landingQuality);
      this.score += Math.round(plane.fuel * 2);
      this.finish('landed');
    } else if (plane.fuel <= 0 && plane.speed < 8 && plane.onGround === false && plane.y <= w.groundHeight(plane.x, plane.z) + 2) {
      this.finish('fuel');
    } else if (w.rings.length > 0 && plane.z > w.rings[w.rings.length - 1].z + 900) {
      this.finish('course-end');
    } else if (this.def.id === 'landing' && plane.z > CFG.runway.z1 + 600) {
      // Flew past the field without landing.
      this.finish('course-end');
    }
  }

  gradeLanding(plane) {
    // 1.0 is a textbook touchdown; penalties for speed, sink and crookedness.
    const r = CFG.runway;
    const zoneCentre = (r.z0 + r.z1) / 2;
    const zoneErr = Math.min(1, Math.abs(plane.z - zoneCentre) / ((r.z1 - r.z0) / 2));
    const sink = Math.min(1, Math.abs(plane.verticalSpeed) / 3.2);
    const speedErr = Math.min(1, Math.max(0, (plane.speed - 40) / 18));
    const bankErr = Math.min(1, Math.abs(plane.bank) / 0.18);
    const lateralErr = Math.min(1, Math.abs(plane.x) / r.halfWidth);
    const q = 1 - 0.25 * zoneErr - 0.3 * sink - 0.2 * speedErr - 0.15 * bankErr - 0.1 * lateralErr;
    return Math.max(0.1, q);
  }

  finish(outcome) {
    if (this.state !== 'flying') return;
    this.state = 'done';
    this.outcome = outcome;
    if (outcome === 'complete' || outcome === 'course-end' || outcome === 'landed') {
      const parBonus = Math.max(0, Math.round((this.def.parSeconds - this.elapsed) * CFG.timeBonusPerSec));
      this.timeBonus = parBonus;
      this.score += parBonus;
    } else {
      this.timeBonus = 0;
    }
  }

  get maxScore() {
    const ringScore = this.world.rings.length * (this.def.id === 'slalom' ? CFG.gatePoints : CFG.ringPoints);
    const landing = this.def.id === 'landing' ? CFG.landingBase + 200 : 0;
    return ringScore + landing + this.def.parSeconds * CFG.timeBonusPerSec;
  }

  get grade() {
    const ratio = this.maxScore > 0 ? this.score / this.maxScore : 0;
    if (this.outcome === 'crashed' || this.outcome === 'fuel') return '—';
    if (ratio >= 0.9) return 'S';
    if (ratio >= 0.75) return 'A';
    if (ratio >= 0.55) return 'B';
    return 'C';
  }

  get objectiveText() {
    if (this.def.id === 'landing') return 'LAND ON RUNWAY 27';
    const total = this.world.rings.length;
    const word = this.def.id === 'slalom' ? 'GATES' : 'RINGS';
    return `${word} ${this.ringsPassed}/${total}`;
  }

  resultTitle() {
    switch (this.outcome) {
      case 'landed': return this.landingQuality > 0.8 ? 'TEXTBOOK LANDING' : this.landingQuality > 0.5 ? 'DOWN IN ONE PIECE' : 'HARD LANDING';
      case 'crashed': return 'CRASHED';
      case 'fuel': return 'OUT OF FUEL';
      case 'course-end': return this.ringsPassed === this.world.rings.length ? 'COURSE COMPLETE' : 'COURSE COMPLETE';
      default: return 'FLIGHT OVER';
    }
  }
}
