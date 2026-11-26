// Skylark Ridge — keyboard and mouse input.
// One job: read the pilot's hands and hand the flight model clean -1..1 axes.

export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.mouseX = 0; // -1..1 across the canvas
    this.mouseActive = false;
    this.pressed = new Set(); // edge-triggered keys, consumed by the game
    this.canvas = canvas;
    this.attach();
  }

  attach() {
    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) {
        e.preventDefault();
      }
      if (!e.repeat) this.pressed.add(e.key.toLowerCase());
      this.keys.add(e.key.toLowerCase());
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    window.addEventListener('blur', () => this.keys.clear());
    this.canvas.addEventListener('mousemove', (e) => {
      const rect = this.canvas.getBoundingClientRect();
      this.mouseX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.mouseActive = true;
    });
    this.canvas.addEventListener('mouseleave', () => {
      this.mouseActive = false;
    });
    this.canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.wheelDelta = (this.wheelDelta ?? 0) + (e.deltaY < 0 ? 1 : -1);
    }, { passive: false });
  }

  // Axes for the flight model. Mouse steers when it has moved recently;
  // keys always work. Wheel nudges the throttle.
  axes() {
    let pitch = 0;
    let bank = 0;
    if (this.keys.has('arrowup') || this.keys.has('w')) pitch += 1;
    if (this.keys.has('arrowdown') || this.keys.has('s')) pitch -= 1;
    if (this.keys.has('arrowleft') || this.keys.has('a')) bank -= 1;
    if (this.keys.has('arrowright') || this.keys.has('d')) bank += 1;
    if (this.mouseActive && Math.abs(this.mouseX) > 0.08) {
      bank += Math.max(-1, Math.min(1, this.mouseX * 1.4));
    }
    let throttle = 0;
    if (this.keys.has('shift')) throttle += 1;
    if (this.keys.has('control') || this.keys.has(' ')) throttle -= 1;
    if (this.wheelDelta) {
      throttle += Math.max(-1, Math.min(1, this.wheelDelta * 0.25));
      this.wheelDelta = 0;
    }
    return {
      pitch: Math.max(-1, Math.min(1, pitch)),
      bank: Math.max(-1, Math.min(1, bank)),
      throttle: Math.max(-1, Math.min(1, throttle)),
    };
  }

  wasPressed(key) {
    const k = key.toLowerCase();
    if (this.pressed.has(k)) {
      this.pressed.delete(k);
      return true;
    }
    return false;
  }

  consumeAll() {
    this.pressed.clear();
  }
}
