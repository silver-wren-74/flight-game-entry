// Skylark Ridge — the flight model.
// One job: turn throttle, pitch and bank inputs into motion, fuel and damage.

import { CFG } from './config.js';

export class Plane {
  constructor() {
    this.reset(0, 150, 0, 48, 0.6);
  }

  reset(x, y, z, speed, throttle) {
    this.x = x;
    this.y = y;
    this.z = z;
    this.speed = speed;
    this.throttle = throttle;
    this.pitch = 0; // + climbs
    this.bank = 0; // + banks right
    this.heading = 0; // lateral drift angle, rad
    this.verticalSpeed = 0;
    this.fuel = 100;
    this.damage = 0;
    this.gearDown = false;
    this.flaps = false;
    this.stalled = false;
    this.onGround = false;
    this.landed = false;
    this.crashed = false;
  }

  // dt seconds; input: { pitch: -1..1, bank: -1..1, throttle: -1..1 }
  // Returns events: ['stall'] | ['fuel-empty'] | [].
  step(dt, input, world) {
    const events = [];
    if (this.crashed || this.landed) return events;

    // Throttle responds, then speed chases it.
    this.throttle = Math.min(1, Math.max(0, this.throttle + input.throttle * CFG.throttleStep * dt));
    const targetSpeed = this.throttle * CFG.maxSpeed;
    this.speed += (targetSpeed - this.speed) * Math.min(1, dt * 0.55);

    // Pitch and bank ease toward the commanded values.
    const pitchTarget = input.pitch * CFG.pitchMax;
    const bankTarget = input.bank * CFG.bankMax;
    this.pitch += (pitchTarget - this.pitch) * Math.min(1, dt * 3.2);
    this.bank += (bankTarget - this.bank) * Math.min(1, dt * 3.0);

    // Lift: below minimum flying speed the wing quits and she sinks.
    this.stalled = this.speed < CFG.minFlySpeed && !this.onGround;
    const liftFactor = Math.min(1, Math.max(0, (this.speed - 12) / (CFG.cruiseSpeed - 12)));
    let climb = Math.sin(this.pitch) * CFG.climbRate * liftFactor;
    if (this.stalled) {
      climb = -CFG.sinkRate;
      events.push('stall');
    }
    if (this.flaps) climb *= 0.55;
    this.verticalSpeed = climb;

    // Turning: bank rolls the lift vector sideways; heading follows.
    const turn = Math.sin(this.bank) * CFG.turnRate * (0.35 + 0.65 * liftFactor);
    this.heading += turn * dt;
    const forward = Math.cos(this.heading);
    const lateral = Math.sin(this.heading);

    this.z += this.speed * forward * dt;
    this.x += this.speed * lateral * dt;
    // A banked turn also slips the nose sideways a little.
    this.x += Math.sin(this.bank) * this.speed * 0.12 * dt;
    this.y += this.verticalSpeed * dt;

    // Fuel: throttle drinks it; idle sips it.
    const burn = CFG.fuelBurnIdle + (CFG.fuelBurn - CFG.fuelBurnIdle) * this.throttle;
    this.fuel = Math.max(0, this.fuel - burn * dt);
    if (this.fuel <= 0 && this.throttle > 0) {
      this.throttle = 0;
      events.push('fuel-empty');
    }

    // Ground contact.
    const ground = world.groundHeight(this.x, this.z);
    if (this.y <= ground) {
      this.y = ground;
      this.onGround = true;
      const r = CFG.runway;
      const onRunway =
        this.z > r.z0 && this.z < r.z1 && Math.abs(this.x) < r.halfWidth;
      const soft = Math.abs(this.verticalSpeed) < 3.2 && this.speed < 58 && Math.abs(this.bank) < 0.18;
      if (onRunway && soft && this.gearDown) {
        this.landed = true;
        this.speed = Math.max(0, this.speed - 22 * dt);
      } else if (onRunway && soft && !this.gearDown) {
        // Belly landing on the runway: survivable, but it costs the airframe.
        this.damage += CFG.damageHardLanding;
        this.landed = true;
        this.speed = Math.max(0, this.speed - 30 * dt);
      } else if (this.speed < 20 && Math.abs(this.verticalSpeed) < 2.5) {
        // Gentle field landing off-runway.
        this.damage += 18;
        this.landed = true;
      } else {
        this.crashed = true;
        this.damage = CFG.damageGroundHit;
      }
    } else {
      this.onGround = false;
    }
    // Flying past the end of the world turns you back toward the field.
    if (this.z > CFG.courseLength + 400) {
      this.heading += Math.PI;
      this.z = CFG.courseLength + 380;
    }
    if (Math.abs(this.x) > 900) this.heading = -Math.sign(this.x) * 0.4;
    return events;
  }

  get knots() {
    return Math.round(this.speed * 1.944);
  }
  get feet() {
    return Math.round(this.y * 3.281);
  }
  get headingDeg() {
    let d = ((this.heading * 180) / Math.PI) % 360;
    if (d < 0) d += 360;
    return Math.round(d);
  }
}
