// input.js — keyboard and mouse state for the game.
// Tracks held keys, keys pressed this frame, and clicks on the canvas so
// the match can read intent without touching DOM events itself.

const KEY_ALIASES = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  KeyJ: 'pass', KeyZ: 'pass',
  KeyK: 'shoot', KeyX: 'shoot',
  KeyL: 'sprint', ShiftLeft: 'sprint', ShiftRight: 'sprint',
  Space: 'switch',
  KeyP: 'pause', Escape: 'pause',
  KeyM: 'mute',
  Enter: 'confirm',
};

export class Input {
  constructor(canvas) {
    this.held = new Set();
    this.pressedNow = new Set();
    this.click = null; // {x, y} in canvas coordinates, consumed by the reader
    this.canvas = canvas;

    window.addEventListener('keydown', (event) => {
      const action = KEY_ALIASES[event.code];
      if (!action) return;
      if (['up', 'down', 'left', 'right', 'switch'].includes(action)) event.preventDefault();
      if (!this.held.has(action)) this.pressedNow.add(action);
      this.held.add(action);
    });
    window.addEventListener('keyup', (event) => {
      const action = KEY_ALIASES[event.code];
      if (action) this.held.delete(action);
    });
    window.addEventListener('blur', () => this.held.clear());
    canvas.addEventListener('pointerdown', (event) => {
      const rect = canvas.getBoundingClientRect();
      this.click = {
        x: ((event.clientX - rect.left) / rect.width) * canvas.width,
        y: ((event.clientY - rect.top) / rect.height) * canvas.height,
      };
    });
  }

  isHeld(action) {
    return this.held.has(action);
  }

  wasPressed(action) {
    return this.pressedNow.has(action);
  }

  moveVector() {
    let x = 0;
    let y = 0;
    if (this.held.has('left')) x -= 1;
    if (this.held.has('right')) x += 1;
    if (this.held.has('up')) y -= 1;
    if (this.held.has('down')) y += 1;
    if (x !== 0 && y !== 0) {
      const inv = Math.SQRT1_2;
      x *= inv;
      y *= inv;
    }
    return { x, y };
  }

  takeClick() {
    const click = this.click;
    this.click = null;
    return click;
  }

  endFrame() {
    this.pressedNow.clear();
  }
}
