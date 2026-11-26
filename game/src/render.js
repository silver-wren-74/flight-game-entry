// Skylark Ridge — the renderer: sky, terrain, runway, rings, aircraft, HUD.
// One job: turn the world and the plane into one readable chase-view frame.

import { CFG, COLORS, MISSIONS } from './config.js';

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function lerpColor(c1, c2, t) {
  return [0, 1, 2].map((i) => Math.round(lerp(c1[i], c2[i], t)));
}

function rgb(c) {
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

function hex(h) {
  return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
}

const G_LOW = hex(COLORS.groundLow);
const G_MID = hex(COLORS.groundMid);
const G_HIGH = hex(COLORS.groundHigh);
const ROCK = hex(COLORS.rock);
const SNOW = hex(COLORS.snow);

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.W = 0;
    this.H = 0;
    this.resize();
  }

  resize() {
    this.W = this.canvas.width = this.canvas.clientWidth || CFG.canvas.width;
    this.H = this.canvas.height = this.canvas.clientHeight || CFG.canvas.height;
  }

  // Camera follows the plane from behind and above.
  camera(plane) {
    return {
      x: plane.x * 0.92,
      y: plane.y + CFG.camUp,
      z: plane.z - CFG.camBack,
      f: (this.H / 2) / Math.tan(((CFG.fovDeg / 2) * Math.PI) / 180),
    };
  }

  project(cam, x, y, z, bank) {
    const zr = z - cam.z;
    if (zr < 2) return null;
    const sx = this.W / 2 + ((x - cam.x) * cam.f) / zr;
    const sy = this.H * CFG.horizon + ((cam.y - y) * cam.f) / zr;
    if (!bank) return { x: sx, y: sy, z: zr };
    // Roll the world around the screen centre so the bank reads.
    const cx = this.W / 2;
    const cy = this.H * CFG.horizon;
    const a = -bank * 0.45;
    const dx = sx - cx;
    const dy = sy - cy;
    const cos = Math.cos(a);
    const sin = Math.sin(a);
    return { x: cx + dx * cos - dy * sin, y: cy + dx * sin + dy * cos, z: zr };
  }

  render(state) {
    const { ctx, W, H } = this;
    const { plane, world, mission, mode, time } = state;
    const cam = this.camera(plane);
    const horizonY = H * CFG.horizon;
    const bank = mode === 'fly' || mode === 'done' ? plane.bank : 0;

    this.drawSky(cam, horizonY, time);
    this.drawRidges(cam, horizonY, bank);
    this.drawGround(cam, plane, world, horizonY, bank, time);
    this.drawClouds(cam, world, horizonY, bank);
    this.drawRings(cam, world, bank, time, mission);
    if (mode === 'title') this.drawTitle(state);
    else if (mode === 'brief') this.drawBrief(state);
    else {
      this.drawAircraft(plane, time);
      this.drawHUD(state);
      if (mode === 'done') this.drawResults(state);
    }
  }

  drawSky(cam, horizonY, time) {
    const { ctx, W, H } = this;
    const g = ctx.createLinearGradient(0, 0, 0, horizonY * 1.15);
    g.addColorStop(0, COLORS.skyTop);
    g.addColorStop(0.55, COLORS.skyMid);
    g.addColorStop(1, COLORS.skyHorizon);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, horizonY * 1.15 + 2);
    // Sun, upper right.
    const sx = W * 0.78;
    const sy = H * 0.12;
    const sg = ctx.createRadialGradient(sx, sy, 4, sx, sy, 90);
    sg.addColorStop(0, 'rgba(255, 243, 196, 0.95)');
    sg.addColorStop(0.25, 'rgba(255, 240, 180, 0.55)');
    sg.addColorStop(1, 'rgba(255, 240, 180, 0)');
    ctx.fillStyle = sg;
    ctx.fillRect(sx - 100, sy - 100, 200, 200);
    ctx.fillStyle = COLORS.sun;
    ctx.beginPath();
    ctx.arc(sx, sy, 26, 0, Math.PI * 2);
    ctx.fill();
    void time;
    void cam;
  }

  drawRidges(cam, horizonY, bank) {
    const { ctx, W } = this;
    // Two far silhouettes, drawn in screen space from the world's ridge function.
    const layers = [
      { amp: 1.0, color: 'rgba(96, 128, 158, 0.55)', base: 0 },
      { amp: 0.62, color: 'rgba(70, 96, 120, 0.75)', base: 26 },
    ];
    for (const layer of layers) {
      ctx.fillStyle = layer.color;
      ctx.beginPath();
      ctx.moveTo(-4, horizonY + 2);
      for (let sx = -4; sx <= W + 4; sx += 32) {
        const t = sx / W;
        const h = layer.base + 46 * layer.amp + Math.sin(t * 9 + 1.3) * 34 * layer.amp + Math.sin(t * 17 + 4.1) * 18 * layer.amp;
        ctx.lineTo(sx, horizonY - h);
      }
      ctx.lineTo(W + 4, horizonY + 2);
      ctx.closePath();
      ctx.fill();
    }
    void cam;
    void bank;
  }

  groundColor(height) {
    if (height > 130) return rgb(lerpColor(ROCK, SNOW, Math.min(1, (height - 130) / 90)));
    if (height > 70) return rgb(lerpColor(G_HIGH, ROCK, (height - 70) / 60));
    if (height > 25) return rgb(lerpColor(G_MID, G_HIGH, (height - 25) / 45));
    return rgb(lerpColor(G_LOW, G_MID, Math.max(0, height) / 25));
  }

  drawGround(cam, plane, world, horizonY, bank, time) {
    const { ctx, W, H } = this;
    const slices = 34;
    const zFar = cam.z + CFG.viewDistance;
    const zNear = cam.z + 10;
    const xs = [-520, -320, -190, -110, -55, -25, 0, 25, 55, 110, 190, 320, 520];
    // Far-to-near bands so nearer ground covers farther ground.
    let prev = null;
    for (let i = 0; i <= slices; i++) {
      const z = zFar - ((zFar - zNear) * i) / slices;
      const pts = [];
      for (const ox of xs) {
        const x = cam.x + ox;
        const y = world.groundHeight(x, z);
        const p = this.project(cam, x, y, z, bank);
        if (p) pts.push(p);
      }
      if (pts.length < 2) continue;
      if (prev) {
        const midH = world.groundHeight(cam.x, z);
        ctx.fillStyle = this.groundColor(midH);
        ctx.beginPath();
        ctx.moveTo(prev[0].x, prev[0].y);
        for (const p of prev) ctx.lineTo(p.x, p.y);
        for (let k = pts.length - 1; k >= 0; k--) ctx.lineTo(pts[k].x, pts[k].y);
        ctx.closePath();
        ctx.fill();
      }
      // Runway strip, river and trees ride on this slice.
      this.drawSliceFeatures(cam, world, z, bank, time);
      prev = pts;
    }
    // Fill below the nearest band to the bottom of the screen.
    if (prev) {
      ctx.fillStyle = this.groundColor(world.groundHeight(cam.x, zNear));
      ctx.beginPath();
      ctx.moveTo(prev[0].x, prev[0].y);
      for (const p of prev) ctx.lineTo(p.x, p.y);
      ctx.lineTo(W + 4, H + 4);
      ctx.lineTo(-4, H + 4);
      ctx.closePath();
      ctx.fill();
    }
    void plane;
    void horizonY;
  }

  drawSliceFeatures(cam, world, z, bank, time) {
    const { ctx } = this;
    const r = CFG.runway;
    // River: a winding blue band west of the valley.
    const rx = 210 + Math.sin(z * 0.0016) * 70;
    const rA = this.project(cam, rx - 13, world.groundHeight(rx - 13, z) + 0.4, z, bank);
    const rB = this.project(cam, rx + 13, world.groundHeight(rx + 13, z) + 0.4, z, bank);
    const rC = this.project(cam, rx + 13, world.groundHeight(rx + 13, z + 30) + 0.4, z + 30, bank);
    const rD = this.project(cam, rx - 13, world.groundHeight(rx - 13, z + 30) + 0.4, z + 30, bank);
    if (rA && rB && rC && rD) {
      ctx.fillStyle = COLORS.river;
      ctx.beginPath();
      ctx.moveTo(rA.x, rA.y);
      ctx.lineTo(rB.x, rB.y);
      ctx.lineTo(rC.x, rC.y);
      ctx.lineTo(rD.x, rD.y);
      ctx.closePath();
      ctx.fill();
    }
    // Runway: asphalt quad + centre dashes + threshold bars.
    if (z > r.z0 - 40 && z < r.z1 + 40) {
      const zA = Math.max(z, r.z0);
      const zB = Math.min(z + 28, r.z1);
      const a = this.project(cam, -r.halfWidth, 0.4, zA, bank);
      const b = this.project(cam, r.halfWidth, 0.4, zA, bank);
      const c = this.project(cam, r.halfWidth, 0.4, zB, bank);
      const d = this.project(cam, -r.halfWidth, 0.4, zB, bank);
      if (a && b && c && d) {
        ctx.fillStyle = COLORS.runway;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.lineTo(c.x, c.y);
        ctx.lineTo(d.x, d.y);
        ctx.closePath();
        ctx.fill();
        // Centreline dash when this slice lands on a dash.
        if (Math.floor(z / 60) % 2 === 0) {
          const m1 = this.project(cam, -1.2, 0.5, zA + 4, bank);
          const m2 = this.project(cam, 1.2, 0.5, zA + 4, bank);
          const m3 = this.project(cam, 1.2, 0.5, zB - 4, bank);
          const m4 = this.project(cam, -1.2, 0.5, zB - 4, bank);
          if (m1 && m2 && m3 && m4) {
            ctx.fillStyle = COLORS.runwayLine;
            ctx.beginPath();
            ctx.moveTo(m1.x, m1.y);
            ctx.lineTo(m2.x, m2.y);
            ctx.lineTo(m3.x, m3.y);
            ctx.lineTo(m4.x, m4.y);
            ctx.closePath();
            ctx.fill();
          }
        }
      }
    }
    // Trees and houses near this slice.
    for (const t of world.trees) {
      if (Math.abs(t.z - z) > 16) continue;
      const p = this.project(cam, t.x, t.y, t.z, bank);
      if (!p || p.z > CFG.viewDistance) continue;
      const s = (cam.f / p.z) * 0.9;
      const h = t.h * s;
      if (h < 2) continue;
      ctx.fillStyle = '#2e5d2a';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - h);
      ctx.lineTo(p.x - h * 0.45, p.y);
      ctx.lineTo(p.x + h * 0.45, p.y);
      ctx.closePath();
      ctx.fill();
    }
    for (const hs of world.houses) {
      if (Math.abs(hs.z - z) > 16) continue;
      const p = this.project(cam, hs.x, hs.y, hs.z, bank);
      if (!p || p.z > CFG.viewDistance) continue;
      const s = cam.f / p.z;
      const w = hs.w * s;
      const h = hs.h * s;
      if (w < 2) continue;
      ctx.fillStyle = '#e8dcc0';
      ctx.fillRect(p.x - w / 2, p.y - h, w, h);
      ctx.fillStyle = '#a34a2e';
      ctx.beginPath();
      ctx.moveTo(p.x - w / 2 - 2, p.y - h);
      ctx.lineTo(p.x, p.y - h - h * 0.55);
      ctx.lineTo(p.x + w / 2 + 2, p.y - h);
      ctx.closePath();
      ctx.fill();
    }
    void time;
  }

  drawClouds(cam, world, horizonY, bank) {
    const { ctx } = this;
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (const c of world.clouds) {
      const p = this.project(cam, c.x, c.y, c.z, bank);
      if (!p || p.y > horizonY + 10) continue;
      const s = (cam.f / p.z) * (c.s / 90);
      if (s < 3) continue;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, s, s * 0.32, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(p.x - s * 0.5, p.y + s * 0.08, s * 0.6, s * 0.24, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawRings(cam, world, bank, time, mission) {
    const { ctx } = this;
    for (let i = 0; i < world.rings.length; i++) {
      const ring = world.rings[i];
      const p = this.project(cam, ring.x, ring.y, ring.z, bank);
      if (!p || p.z < 4 || p.z > CFG.viewDistance) continue;
      const rx = (ring.r * cam.f) / p.z;
      if (rx < 2) continue;
      const isNext = mission && world.nextRing === i;
      const pulse = isNext ? 1 + 0.18 * Math.sin(time * 5) : 1;
      ctx.lineWidth = Math.max(2, Math.min(10, (260 / p.z) * pulse));
      ctx.strokeStyle = ring.passed ? COLORS.ringPassed : COLORS.ring;
      ctx.globalAlpha = ring.passed ? 0.45 : 0.95;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, rx * pulse, rx * 0.96 * pulse, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
      // Next-ring beacon: a small chevron above it.
      if (isNext && rx > 14) {
        ctx.fillStyle = COLORS.ring;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y - rx - 26);
        ctx.lineTo(p.x - 10, p.y - rx - 12);
        ctx.lineTo(p.x + 10, p.y - rx - 12);
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  drawAircraft(plane, time) {
    const { ctx, W, H } = this;
    const cx = W / 2;
    const cy = H * 0.6;
    const S = Math.min(W, H) / 800; // scale
    ctx.save();
    ctx.translate(cx, cy + Math.sin(time * 2.2) * 2 * S);
    ctx.rotate(plane.bank * 0.55);
    ctx.scale(S, S);
    // Soft shadow blob under the aircraft (it sits over the terrain).
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath();
    ctx.ellipse(0, 96, 150, 16, 0, 0, Math.PI * 2);
    ctx.fill();
    // Wings (rear view: wide, slightly swept).
    ctx.fillStyle = '#dfe6ea';
    ctx.strokeStyle = '#5a6b76';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-14, 18);
    ctx.lineTo(-168, 42);
    ctx.lineTo(-172, 58);
    ctx.lineTo(-16, 44);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(14, 18);
    ctx.lineTo(168, 42);
    ctx.lineTo(172, 58);
    ctx.lineTo(16, 44);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Wing tip nav lights: red left, green right, blinking.
    const blink = Math.sin(time * 6) > 0;
    if (blink) {
      ctx.fillStyle = '#ff3b30';
      ctx.beginPath();
      ctx.arc(-170, 50, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#34d17b';
      ctx.beginPath();
      ctx.arc(170, 50, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    // Fuselage: rounded body seen from behind, tapering to the tail.
    const body = ctx.createLinearGradient(-26, 0, 26, 0);
    body.addColorStop(0, '#9fb2bd');
    body.addColorStop(0.5, '#f4f7f8');
    body.addColorStop(1, '#9fb2bd');
    ctx.fillStyle = body;
    ctx.strokeStyle = '#54636e';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-24, -58);
    ctx.quadraticCurveTo(0, -72, 24, -58);
    ctx.lineTo(30, 46);
    ctx.quadraticCurveTo(0, 60, -30, 46);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Orange cheatline stripe.
    ctx.fillStyle = '#ff7a1a';
    ctx.fillRect(-25, -6, 50, 7);
    // Tail fin.
    ctx.fillStyle = '#e8eef1';
    ctx.strokeStyle = '#54636e';
    ctx.beginPath();
    ctx.moveTo(-12, -58);
    ctx.lineTo(0, -118);
    ctx.lineTo(12, -58);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ff7a1a';
    ctx.beginPath();
    ctx.moveTo(-6, -58);
    ctx.lineTo(0, -104);
    ctx.lineTo(6, -58);
    ctx.closePath();
    ctx.fill();
    // Horizontal stabilisers.
    ctx.fillStyle = '#dfe6ea';
    ctx.beginPath();
    ctx.moveTo(-10, -42);
    ctx.lineTo(-72, -28);
    ctx.lineTo(-72, -18);
    ctx.lineTo(-10, -28);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(10, -42);
    ctx.lineTo(72, -28);
    ctx.lineTo(72, -18);
    ctx.lineTo(10, -28);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Engine exhausts, glowing when the throttle is up.
    const glow = 0.35 + plane.throttle * 0.65;
    ctx.fillStyle = `rgba(255, 176, 66, ${glow})`;
    ctx.beginPath();
    ctx.ellipse(-13, 52, 7, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(13, 52, 7, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    // Lit cockpit instruments seen over the pilot's shoulders: two green dots.
    ctx.fillStyle = '#37d67a';
    ctx.beginPath();
    ctx.arc(-8, -34, 2.5, 0, Math.PI * 2);
    ctx.arc(8, -34, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  panel(x, y, w, h) {
    const { ctx } = this;
    ctx.fillStyle = COLORS.panel;
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = 'rgba(184,255,206,0.35)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, w, h);
  }

  text(str, x, y, size = 14, color = COLORS.hud, align = 'left', weight = '600') {
    const { ctx } = this;
    ctx.font = `${weight} ${size}px ui-monospace, Menlo, Consolas, monospace`;
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(str, x, y);
  }

  drawHUD(state) {
    const { ctx, W, H } = this;
    const { plane, mission, time } = state;
    // Top-left: altitude.
    this.panel(16, 14, 190, 64);
    this.text('ALTITUDE', 28, 34, 11, COLORS.hudDim);
    this.text(`${plane.feet.toLocaleString()} FT`, 28, 62, 22, COLORS.hud);
    // Top-right: airspeed + throttle.
    this.panel(W - 206, 14, 190, 64);
    this.text('AIRSPEED', W - 194, 34, 11, COLORS.hudDim);
    this.text(`${plane.knots} KT`, W - 194, 62, 22, COLORS.hud);
    const thrW = 150;
    ctx.fillStyle = 'rgba(184,255,206,0.25)';
    ctx.fillRect(W - 194, 84, thrW, 8);
    ctx.fillStyle = COLORS.hud;
    ctx.fillRect(W - 194, 84, thrW * plane.throttle, 8);
    this.text('THR', W - 194, 108, 11, COLORS.hudDim);
    // Bottom-left: fuel + damage.
    this.panel(16, H - 78, 190, 64);
    this.text('FUEL', 28, H - 56, 11, COLORS.hudDim);
    ctx.fillStyle = 'rgba(184,255,206,0.25)';
    ctx.fillRect(28, H - 48, 120, 8);
    ctx.fillStyle = plane.fuel < 20 ? COLORS.warn : COLORS.hud;
    ctx.fillRect(28, H - 48, 120 * (plane.fuel / 100), 8);
    this.text(`${Math.round(plane.fuel)}%`, 156, H - 38, 13, COLORS.hud);
    this.text(plane.gearDown ? 'GEAR DOWN' : 'GEAR UP', 28, H - 22, 11, plane.gearDown ? COLORS.hud : COLORS.hudDim);
    // Bottom-centre: heading compass strip.
    const cw = 300;
    const cx = W / 2 - cw / 2;
    const cy = H - 46;
    this.panel(cx - 10, cy - 26, cw + 20, 44);
    ctx.save();
    ctx.beginPath();
    ctx.rect(cx, cy - 26, cw, 44);
    ctx.clip();
    const heading = plane.headingDeg;
    for (let d = -60; d <= 60; d += 5) {
      let deg = (heading + d + 360) % 360;
      const x = cx + cw / 2 + d * 2.4;
      const major = deg % 45 === 0;
      ctx.strokeStyle = major ? COLORS.hud : COLORS.hudDim;
      ctx.beginPath();
      ctx.moveTo(x, cy + 8);
      ctx.lineTo(x, cy + (major ? -6 : 2));
      ctx.stroke();
      if (major) {
        const label = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' }[deg];
        this.text(label, x, cy - 12, 11, COLORS.hud, 'center');
      }
    }
    ctx.restore();
    ctx.fillStyle = COLORS.hud;
    ctx.beginPath();
    ctx.moveTo(W / 2, cy - 26);
    ctx.lineTo(W / 2 - 6, cy - 36);
    ctx.lineTo(W / 2 + 6, cy - 36);
    ctx.closePath();
    ctx.fill();
    this.text(`${String(heading).padStart(3, '0')}°`, W / 2, cy + 2, 12, COLORS.hud, 'center');
    // Top-centre: mission + objective + score + time.
    this.panel(W / 2 - 190, 14, 380, 64);
    this.text(mission.def.name.toUpperCase(), W / 2, 34, 13, COLORS.hud, 'center');
    this.text(mission.objectiveText, W / 2, 54, 12, COLORS.hudDim, 'center');
    this.text(`SCORE ${mission.score}`, W / 2 - 178, 34, 12, COLORS.hud, 'left');
    this.text(`TIME ${Math.floor(mission.elapsed / 60)}:${String(Math.floor(mission.elapsed % 60)).padStart(2, '0')}`, W / 2 + 178, 34, 12, COLORS.hud, 'right');
    // Centre: flight-path marker that drifts with pitch and bank.
    const mx = W / 2 - plane.bank * 60;
    const my = H * 0.5 - plane.pitch * 160;
    ctx.strokeStyle = COLORS.hud;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(mx, my, 12, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(mx - 20, my);
    ctx.lineTo(mx - 8, my);
    ctx.moveTo(mx + 8, my);
    ctx.lineTo(mx + 20, my);
    ctx.moveTo(mx, my - 20);
    ctx.lineTo(mx, my - 8);
    ctx.stroke();
    // Warnings.
    const warnY = H * 0.24;
    const blink = Math.sin(time * 8) > 0;
    if (plane.stalled && blink) this.text('!! STALL — NOSE DOWN, FULL THROTTLE !!', W / 2, warnY, 20, COLORS.warn, 'center', '700');
    else if (plane.fuel < 15 && blink) this.text('LOW FUEL', W / 2, warnY, 20, COLORS.warn, 'center', '700');
    else if (plane.y < 45 && plane.verticalSpeed < -4 && !plane.landed && blink) this.text('PULL UP', W / 2, warnY, 26, COLORS.warn, 'center', '700');
    // Next-ring distance readout.
    const next = mission.world.ringAt(mission.world.nextRing);
    if (next && mission.state === 'flying') {
      const dz = Math.max(0, next.z - plane.z);
      this.text(`NEXT RING ${Math.round(dz)} M`, W / 2, H * 0.16, 13, COLORS.ring, 'center');
    }
    // Controls hint, first seconds of flight.
    if (mission.elapsed < 6 && mission.state === 'flying') {
      this.text('ARROWS / WASD fly  •  SHIFT throttle up  •  CTRL throttle down  •  G gear  •  F flaps  •  P pause', W / 2, H - 92, 12, COLORS.hudDim, 'center');
    }
  }

  drawTitle(state) {
    const { ctx, W, H } = this;
    const { time } = state;
    ctx.fillStyle = 'rgba(6, 18, 12, 0.45)';
    ctx.fillRect(0, 0, W, H);
    const bob = Math.sin(time * 1.4) * 4;
    this.text('SKYLARK RIDGE', W / 2, H * 0.3 + bob, 64, '#f4f7f8', 'center', '800');
    this.text('a flight game over the ridge valley', W / 2, H * 0.3 + 44 + bob, 18, COLORS.hud, 'center');
    this.text('PICK A MISSION — PRESS 1, 2 OR 3', W / 2, H * 0.48, 16, '#ffffff', 'center', '700');
    MISSIONS.forEach((m, i) => {
      const y = H * 0.55 + i * 52;
      this.text(`${m.key} — ${m.name}`, W / 2, y, 20, COLORS.hud, 'center');
      this.text(m.tagline, W / 2, y + 22, 13, COLORS.hudDim, 'center');
    });
    this.text('ARROWS / WASD to fly  •  mouse steers  •  SHIFT / CTRL throttle  •  G gear  •  M mute', W / 2, H * 0.86, 13, COLORS.hudDim, 'center');
    this.text('fly the rings, mind the fuel, bring her home', W / 2, H * 0.9, 13, COLORS.hudDim, 'center');
  }

  drawBrief(state) {
    const { ctx, W, H } = this;
    const m = MISSIONS[state.briefIndex];
    ctx.fillStyle = 'rgba(6, 18, 12, 0.55)';
    ctx.fillRect(0, 0, W, H);
    this.text(m.name.toUpperCase(), W / 2, H * 0.3, 44, '#f4f7f8', 'center', '800');
    this.text(m.tagline, W / 2, H * 0.3 + 36, 16, COLORS.hud, 'center');
    // Word-wrap the briefing.
    const words = m.briefing.split(' ');
    const lines = [''];
    for (const word of words) {
      if ((lines[lines.length - 1] + ' ' + word).trim().length > 72) lines.push(word);
      else lines[lines.length - 1] = (lines[lines.length - 1] + ' ' + word).trim();
    }
    lines.forEach((line, i) => this.text(line, W / 2, H * 0.44 + i * 26, 15, '#e8eef1', 'center'));
    this.text('PRESS ENTER TO FLY  •  ESC FOR THE MENU', W / 2, H * 0.62, 15, '#ffffff', 'center', '700');
  }

  drawResults(state) {
    const { ctx, W, H } = this;
    const { mission } = state;
    ctx.fillStyle = 'rgba(6, 18, 12, 0.6)';
    ctx.fillRect(0, 0, W, H);
    const pw = 520;
    const ph = 300;
    const px = W / 2 - pw / 2;
    const py = H / 2 - ph / 2;
    this.panel(px, py, pw, ph);
    this.text(mission.resultTitle(), W / 2, py + 52, 30, '#f4f7f8', 'center', '800');
    this.text(`${mission.def.name}  •  GRADE ${mission.grade}`, W / 2, py + 86, 15, COLORS.hud, 'center');
    const rows = [
      ['Rings / gates', `${mission.ringsPassed} passed · ${mission.ringsMissed} missed`],
      ['Time', `${mission.elapsed.toFixed(1)} s  (par ${mission.def.parSeconds} s)`],
      ['Time bonus', `+${mission.timeBonus ?? 0}`],
      ['Fuel left', `${Math.round(state.plane.fuel)}%`],
    ];
    if (mission.landingQuality != null) rows.push(['Landing quality', `${Math.round(mission.landingQuality * 100)}%`]);
    rows.push(['SCORE', `${mission.score}`]);
    rows.forEach((row, i) => {
      const y = py + 124 + i * 26;
      this.text(row[0], px + 36, y, 14, COLORS.hudDim);
      this.text(row[1], px + pw - 36, y, 14, COLORS.hud, 'right');
    });
    this.text('R — FLY AGAIN    T — MENU', W / 2, py + ph - 22, 14, '#ffffff', 'center', '700');
  }
}
