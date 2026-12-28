import { RAIL_Z } from './core/roads';
import type { Game } from './core/game';

/** Every sound is made here in the browser, from noise and simple tones. */
export class Sound {
  on = true;
  private ctx: AudioContext | null = null;
  private out!: GainNode;
  private noise!: AudioBuffer;
  private loops: Record<string, { gain: GainNode; filter: BiquadFilterNode }> = {};
  private beat = 0;
  private step = 0;
  private ding = 0;
  private quiet = false;

  start() {
    if (this.ctx) { void this.ctx.resume(); return; }
    try {
      const c = (this.ctx = new AudioContext());
      this.out = c.createGain(); this.out.gain.value = this.on ? 0.7 : 0;
      const squash = c.createDynamicsCompressor(); this.out.connect(squash).connect(c.destination);
      this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
      const d = this.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      for (const [name, type, f, q] of [['wind', 'bandpass', 500, 0.5], ['tyre', 'lowpass', 220, 0.7], ['rain', 'highpass', 2600, 0.4], ['cicada', 'bandpass', 4700, 14], ['sea', 'lowpass', 420, 0.3], ['skid', 'bandpass', 1500, 2.5], ['train', 'lowpass', 160, 1], ['motor', 'lowpass', 130, 4]] as const) {
        const s = c.createBufferSource(), filter = c.createBiquadFilter(), gain = c.createGain();
        s.buffer = this.noise; s.loop = true; filter.type = type; filter.frequency.value = f; filter.Q.value = q; gain.gain.value = 0;
        s.connect(filter).connect(gain).connect(this.out); s.start(0, Math.random()); this.loops[name] = { gain, filter };
      }
    } catch { this.ctx = null; }
  }
  toggle() { this.on = !this.on; this.hush(this.quiet); return this.on; }
  /** Leaves only silence while a menu is open. */
  hush(quiet: boolean) { this.quiet = quiet; if (this.ctx) this.out.gain.setTargetAtTime(this.on && !quiet ? 0.7 : 0, this.ctx.currentTime, 0.12); }

  private tone(f: number, t: number, long: number, loud: number, type: OscillatorType = 'sine', slide = 1) {
    const c = this.ctx; if (!c) return;
    const o = c.createOscillator(), g = c.createGain(), at = c.currentTime + t;
    o.type = type; o.frequency.setValueAtTime(f, at); if (slide !== 1) o.frequency.exponentialRampToValueAtTime(f * slide, at + long);
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(loud, at + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, at + long);
    o.connect(g).connect(this.out); o.start(at); o.stop(at + long + 0.02);
  }
  private burst(f: number, long: number, loud: number, type: BiquadFilterType = 'bandpass', q = 1) {
    const c = this.ctx; if (!c) return;
    const s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(), at = c.currentTime;
    s.buffer = this.noise; b.type = type; b.frequency.value = f; b.Q.value = q; g.gain.setValueAtTime(loud, at); g.gain.exponentialRampToValueAtTime(0.0001, at + long);
    s.connect(b).connect(g).connect(this.out); s.start(at, Math.random()); s.stop(at + long);
  }
  play(name: string, force = 1) {
    if (!this.ctx) return;
    const chord = (notes: number[], gap: number, loud = 0.12, type: OscillatorType = 'triangle') => notes.forEach((n, i) => this.tone(n, i * gap, 0.5, loud, type));
    if (name === 'bell') { for (const t of [0, 0.13]) { this.tone(2350, t, 0.5, 0.12); this.tone(3520, t, 0.3, 0.05); } }
    else if (name === 'hop') this.tone(260, 0, 0.16, 0.1, 'triangle', 1.7);
    else if (name === 'land') { this.burst(140, 0.18, Math.min(0.5, 0.08 * force), 'lowpass'); this.clatter(0.3); }
    else if (name === 'kerb' || name === 'bump') { this.burst(210, 0.1, 0.3, 'lowpass'); this.clatter(0.35); }
    else if (name === 'hit') { this.burst(320, 0.28, Math.min(0.7, 0.1 + force * 0.06), 'lowpass'); this.clatter(1); }
    else if (name === 'splash') this.burst(1700, 0.35, 0.26, 'bandpass', 0.6);
    else if (name === 'drop') { for (let i = 0; i < 6; i++) this.tone(1500 + Math.random() * 2400, i * 0.045, 0.14, 0.09, 'square', 0.8); this.burst(3000, 0.4, 0.22, 'highpass'); }
    else if (name === 'offer') { for (const t of [0, 0.09, 0.18, 0.45, 0.54, 0.63]) this.tone(t * 100 % 2 < 1 ? 980 : 1180, t, 0.09, 0.05, 'square'); }
    else if (name === 'score') chord([784, 988], 0.06, 0.08);
    else if (name === 'load') chord([392, 523, 659], 0.07);
    else if (name === 'deliver') { chord([523, 659, 784, 1047], 0.08, 0.14); this.tone(2093, 0.36, 0.6, 0.06); this.tone(2637, 0.42, 0.7, 0.05); }
    else if (name === 'cat') chord([880, 1109, 1319, 1760], 0.07, 0.11, 'sine');
    else if (name === 'win') chord([523, 659, 784, 1047, 1319, 1568], 0.09, 0.14);
    else if (name === 'miss') chord([392, 330, 262], 0.16, 0.12);
    else if (name === 'go') this.tone(1047, 0, 0.5, 0.16, 'triangle'); else if (name === 'tick') this.tone(660, 0, 0.12, 0.1, 'triangle');
  }
  private clatter(loud: number) { for (let i = 0; i < 3; i++) this.tone(1900 + Math.random() * 1500, i * 0.03, 0.05, 0.035 * loud, 'square'); }

  update(g: Game, dt: number) {
    const c = this.ctx; if (!c || !this.on) return;
    const b = g.bike, v = Math.min(Math.abs(b.speed) / 18, 1.2), to = (n: string, x: number) => this.loops[n].gain.gain.setTargetAtTime(x, c.currentTime, 0.12);
    to('wind', v * v * 0.2); this.loops.wind.filter.frequency.setTargetAtTime(340 + v * 700, c.currentTime, 0.2);
    to('tyre', b.airborne ? 0 : v * 0.32); to('skid', b.slide * v * 0.2); to('rain', g.rain * 0.13);
    const day = g.daylight, green = b.z < 345 ? 1 : 0.35;
    to('cicada', (1 - g.rain) * green * (0.05 + 0.055 * Math.max(0, Math.sin(g.time * 0.9))) * (day > 0.4 ? 1 : 0.35)); this.loops.cicada.filter.frequency.setTargetAtTime(day > 0.4 ? 4700 : 3600, c.currentTime, 0.5);
    to('sea', Math.max(0, 1 - (590 - b.z) / 220) * (0.16 + 0.07 * Math.sin(g.time * 0.7)));
    const t = g.traffic.train, far = Math.hypot(b.x - t.x, b.z - RAIL_Z); to('train', t.running ? Math.max(0, 1 - far / 170) * 0.8 : 0);
    const car = g.traffic.cars.reduce((m, x) => Math.min(m, Math.hypot(b.x - x.x, b.z - x.z)), 99); to('motor', Math.max(0, 1 - car / 22) * 0.5);
    const cross = g.traffic.crossings.reduce((m, x) => (x.closed > 0.02 ? Math.max(m, 1 - Math.hypot(b.x - x.x, b.z - RAIL_Z) / 130) : m), 0);
    if (cross > 0 && (this.ding -= dt) < 0) { this.ding = 0.42; this.tone(720, 0, 0.36, 0.13 * cross, 'triangle'); this.tone(748, 0, 0.36, 0.1 * cross, 'triangle'); }
    // A quiet plucked tune in a Japanese scale. It leaves gaps, and changes with the hour.
    if ((this.beat -= dt) < 0) {
      const low = day > 0.5 ? 293.66 : 220, scale = day > 0.5 ? [0, 2, 4, 7, 9] : [0, 1, 5, 7, 8], bar = this.step++ % 16, seed = Math.sin(Math.floor(this.step / 16) * 12.9 + bar * 78.2) * 43758.5, r = seed - Math.floor(seed);
      this.beat = 0.29;
      const pitch = (n: number) => low * Math.pow(2, (Math.floor(n / 5) * 12 + scale[((n % 5) + 5) % 5]) / 12);
      if (bar % 8 === 0) { this.tone(pitch(-5), 0, 1.5, 0.05, 'triangle'); this.tone(pitch(-2), 0.02, 1.4, 0.03, 'triangle'); }
      if (r > (bar % 2 ? 0.62 : 0.3)) { const n = Math.floor(r * 9); this.tone(pitch(n), 0, 0.85, 0.05, 'triangle'); this.tone(pitch(n) * 2, 0, 0.4, 0.016, 'sine'); }
    }
  }
}
