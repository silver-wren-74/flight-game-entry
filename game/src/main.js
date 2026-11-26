// Skylark Ridge — the game loop and state machine.
// One job: own the screens (title / brief / fly / done), step the world, and
// hand one frame at a time to the renderer.

import { CFG, MISSIONS } from './config.js';
import { World } from './terrain.js';
import { Plane } from './physics.js';
import { Renderer } from './render.js';
import { Input } from './input.js';
import { AudioEngine } from './audio.js';
import { MissionRun } from './missions.js';
import { shotState } from './shots.js';

const canvas = document.getElementById('game');
const renderer = new Renderer(canvas);
const input = new Input(canvas);
const audio = new AudioEngine();

const query = new URLSearchParams(window.location.search);
const shot = shotState(query);

const state = {
  mode: 'title', // title | brief | fly | done
  briefIndex: 0,
  time: 0,
  paused: false,
  world: new World(7, 'rings'),
  plane: new Plane(),
  mission: null,
  seed: 7,
};

if (shot) {
  // Screenshot mode: one fixed frame, no loop — the shot is the render.
  state.world = shot.world;
  state.plane = shot.plane;
  state.mission = shot.mission;
  state.mode = shot.mode;
  state.time = shot.time;
  state.seed = 7;
  renderer.render(state);
} else {
  state.mission = MissionRun.forIndex(0, state.world);
  state.plane.reset(0, 170, 900, 0, 0);
  window.addEventListener('resize', () => renderer.resize());
  requestAnimationFrame(loop);
}

function startMission(index) {
  const def = MISSIONS[index];
  state.seed = (Math.random() * 1e9) | 0;
  const missionId = def.id;
  state.world = new World(state.seed, missionId);
  state.plane = new Plane();
  state.plane.reset(def.start.x, def.start.y, def.start.z, def.start.speed, def.start.throttle);
  state.plane.fuel = def.fuel;
  state.mission = new MissionRun(def, state.world);
  state.mode = 'fly';
  state.paused = false;
  audio.ensure();
}

function startBrief(index) {
  state.briefIndex = index;
  state.mode = 'brief';
  audio.ensure();
}

let last = performance.now();

function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
  last = now;
  state.time += dt;

  // Global keys.
  if (input.wasPressed('m')) audio.toggleMute();
  if (state.mode === 'title') {
    if (input.wasPressed('1')) startBrief(0);
    else if (input.wasPressed('2')) startBrief(1);
    else if (input.wasPressed('3')) startBrief(2);
    // Attract mode: the camera drifts slowly over the valley.
    state.plane.z += 6 * dt;
    if (state.plane.z > 2400) state.plane.z = 900;
    state.plane.y = 170 + Math.sin(state.time * 0.2) * 12;
  } else if (state.mode === 'brief') {
    if (input.wasPressed('enter') || input.wasPressed(' ')) startMission(state.briefIndex);
    if (input.wasPressed('escape')) state.mode = 'title';
  } else if (state.mode === 'fly') {
    if (input.wasPressed('p') || input.wasPressed('escape')) {
      state.paused = !state.paused;
      input.consumeAll();
    }
    if (!state.paused) {
      if (input.wasPressed('g')) state.plane.gearDown = !state.plane.gearDown;
      if (input.wasPressed('f')) state.plane.flaps = !state.plane.flaps;
      const prevZ = state.plane.z;
      const axes = input.axes();
      const events = state.plane.step(dt, axes, state.world);
      state.mission.update(dt, state.plane, prevZ);
      for (const e of events) {
        if (e === 'stall') audio.blip(220, 0.15, 0.1);
      }
      for (const e of state.mission.events.splice(0)) {
        if (e === 'ring') audio.chime();
        else if (e === 'miss') audio.blip(160, 0.2, 0.1);
      }
      if (state.plane.crashed) audio.thud();
      if (state.plane.landed) audio.thud();
      audio.setEngine(state.plane.throttle, state.plane.speed, !state.plane.onGround);
      if (state.mission.state === 'done') state.mode = 'done';
    }
  } else if (state.mode === 'done') {
    if (input.wasPressed('r')) startMission(state.briefIndex);
    if (input.wasPressed('t')) {
      state.mode = 'title';
      state.world = new World(7, 'rings');
      state.plane.reset(0, 170, 900, 0, 0);
      state.mission = MissionRun.forIndex(0, state.world);
    }
  }

  renderer.render(state);
}

void CFG;
