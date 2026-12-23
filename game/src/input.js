// Keyboard + touch input. Held keys feed the kart physics every fixed
// tick; taps (pause, item, confirm) are edge-triggered queues the main
// loop drains. Touch buttons are drawn by the renderer and hit-tested
// here against the same layout rectangles.
export class Input {
  constructor(canvas) {
    this.keys = new Set(); this.taps = [];
    this.touch = { left: false, right: false, gas: false, brake: false, drift: false, item: false };
    this.touchButtons = []; // {id,x,y,w,h} in CSS pixels, set by renderer
    this.pointer = null;
    window.addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
      if (!e.repeat) this.taps.push(k);
      this.keys.add(k);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    window.addEventListener('blur', () => { this.keys.clear(); this.clearTouch(); });
    const setTouch = (e, down) => {
      const rect = canvas.getBoundingClientRect();
      for (const t of e.changedTouches ? e.changedTouches : [e]) {
        const x = t.clientX - rect.left, y = t.clientY - rect.top;
        if (down) this.pointer = { x, y };
        for (const b of this.touchButtons) {
          if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
            if (down && !this.touch[b.id]) this.taps.push('touch:' + b.id);
            this.touch[b.id] = down;
          }
        }
      }
      if (e.cancelable) e.preventDefault();
    };
    canvas.addEventListener('touchstart', (e) => setTouch(e, true), { passive: false });
    canvas.addEventListener('touchend', (e) => { setTouch(e, false); if (!e.touches.length) this.clearTouch(); }, { passive: false });
    canvas.addEventListener('touchcancel', () => this.clearTouch(), { passive: false });
    canvas.addEventListener('mousedown', (e) => setTouch(e, true));
    window.addEventListener('mouseup', () => this.clearTouch());
  }
  clearTouch() { for (const k in this.touch) this.touch[k] = false; }
  drainTaps() { const t = this.taps; this.taps = []; return t; }
  drive() {
    const k = this.keys;
    return {
      steer: (k.has('arrowleft') || k.has('a') || this.touch.left ? -1 : 0) +
             (k.has('arrowright') || k.has('d') || this.touch.right ? 1 : 0),
      gas: k.has('arrowup') || k.has('w') || this.touch.gas,
      brake: k.has('arrowdown') || k.has('s') || this.touch.brake,
      drift: k.has('shift') || k.has('x') || this.touch.drift,
    };
  }
}
