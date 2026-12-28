import type { Input } from './core/bike';

const KEYS: Record<string, string> = {
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'pedal', KeyW: 'pedal',
  ArrowDown: 'brake', KeyS: 'brake', Space: 'drift', KeyJ: 'hop',
};

export class Keyboard {
  /** Off while a menu is open, so its buttons keep their normal keys. */
  active = false;
  private readonly down = new Set<string>();

  constructor() {
    addEventListener('keydown', (e) => {
      const action = KEYS[e.code];
      if (!action || !this.active || e.metaKey || e.ctrlKey || e.altKey) return;
      e.preventDefault();
      this.down.add(action);
    });
    addEventListener('keyup', (e) => this.down.delete(KEYS[e.code]));
  }
  release() { this.down.clear(); }
  read(): Input {
    const on = (k: string) => this.down.has(k);
    return { steer: Number(on('right')) - Number(on('left')), pedal: on('pedal'), brake: on('brake'), drift: on('drift'), hop: on('hop') };
  }
}
