// Skylark Ridge — tuning and mission definitions.
// One job: every number the flight model, renderer and missions share.

export const CFG = {
  canvas: { width: 1280, height: 800 },
  // Flight model
  maxSpeed: 92, // m/s at full throttle
  minFlySpeed: 26, // below this the wing stops flying
  cruiseSpeed: 55,
  climbRate: 9.5, // m/s at full pitch up, full speed
  sinkRate: 7.0,
  turnRate: 0.55, // rad/s at full bank
  bankMax: 1.05, // rad
  pitchMax: 0.5,
  throttleStep: 0.55, // per second held
  fuelCapacity: 100,
  fuelBurn: 1.35, // per second at full throttle
  fuelBurnIdle: 0.25,
  damageHardLanding: 55,
  damageGroundHit: 100,
  // World
  courseLength: 8200,
  groundBase: 0,
  runway: { z0: 250, z1: 1450, halfWidth: 20, heading: 0 },
  ringRadius: 26,
  viewDistance: 950,
  fogStart: 620,
  // Camera
  fovDeg: 68,
  camBack: 15,
  camUp: 6.5,
  horizon: 0.42, // fraction of screen height
  // Scoring
  ringPoints: 250,
  gatePoints: 200,
  landingBase: 500,
  timeBonusPerSec: 12,
};

export const MISSIONS = [
  {
    id: 'rings',
    key: '1',
    name: 'Ring Run',
    tagline: 'Thread all 8 sky rings before the fuel runs dry.',
    briefing:
      'Eight rings hang over the ridge valley. Fly through the centre of each one. ' +
      'Full throttle burns fuel fast — ease off on the straights and save it for the climbs.',
    rings: 8,
    fuel: 100,
    start: { x: 0, y: 150, z: 0, speed: 48, throttle: 0.6, heading: 0 },
    parSeconds: 150,
  },
  {
    id: 'slalom',
    key: '2',
    name: 'Canyon Slalom',
    tagline: 'Ten gates down the canyon against the clock.',
    briefing:
      'The canyon narrows and the gates come fast. Bank early, keep your speed up, ' +
      'and do not kiss the rock — every gate is worth 200 points and the clock is running.',
    rings: 10,
    fuel: 100,
    start: { x: 0, y: 90, z: 1800, speed: 62, throttle: 0.75, heading: 0 },
    parSeconds: 110,
  },
  {
    id: 'landing',
    key: '3',
    name: 'Runway Landing',
    tagline: 'Bring her home: touch down soft, on the numbers.',
    briefing:
      'You are on final approach to Skylark Field. Gear down, throttle back, and put ' +
      'her down inside the touchdown zone, slow and level. A hard or crooked landing ' +
      'bends the airframe — a soft one is worth 500 points.',
    rings: 0,
    fuel: 60,
    start: { x: 60, y: 210, z: 3400, speed: 58, throttle: 0.45, heading: 0 },
    parSeconds: 120,
  },
];

export const COLORS = {
  skyTop: '#1d4e89',
  skyMid: '#5f9fd0',
  skyHorizon: '#cfe8f5',
  sun: '#fff3c4',
  groundLow: '#4d7a3a',
  groundMid: '#6b8f4e',
  groundHigh: '#8a7a52',
  rock: '#7d7468',
  snow: '#eef3f6',
  river: '#3f7fb8',
  runway: '#3a3f46',
  runwayLine: '#f2f2e8',
  ring: '#ff7a1a',
  ringPassed: '#37d67a',
  hud: '#b8ffce',
  hudDim: '#7fb894',
  warn: '#ff5252',
  panel: 'rgba(8, 20, 14, 0.55)',
};
