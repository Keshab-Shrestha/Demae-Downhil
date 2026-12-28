export const TAU = Math.PI * 2;
export const clamp = (x: number, lo: number, hi: number) => (x < lo ? lo : x > hi ? hi : x);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/** Signed difference from a to b, between -PI and PI. */
export const turn = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

/** Repeatable random numbers from a seed. */
export function random(seed: number) {
  let a = seed | 0;
  return () => {
    a = (a + 0x9e3779b9) | 0;
    let t = a ^ (a >>> 16);
    t = Math.imul(t, 0x21f0aaad);
    t ^= t >>> 15;
    t = Math.imul(t, 0x735a2d97);
    return ((t ^ (t >>> 15)) >>> 0) / 4294967296;
  };
}

const lattice = (x: number, z: number) => {
  let h = Math.imul(x, 374761393) + Math.imul(z, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
/** Smooth noise between -1 and 1, one feature per unit. */
export function noise(x: number, z: number) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = x - ix, fz = z - iz;
  const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  return lerp(lerp(lattice(ix, iz), lattice(ix + 1, iz), u), lerp(lattice(ix, iz + 1), lattice(ix + 1, iz + 1), u), v) * 2 - 1;
}

/** Things filed by place, so a look-up only touches what is close. */
export class Hash<T> {
  private readonly cells = new Map<number, T[]>();
  constructor(private readonly size: number) {}
  private key(i: number, j: number) { return (i + 4096) * 8192 + j + 4096; }
  add(item: T, x: number, z: number, reach: number) {
    for (let i = Math.floor((x - reach) / this.size); i <= Math.floor((x + reach) / this.size); i++)
      for (let j = Math.floor((z - reach) / this.size); j <= Math.floor((z + reach) / this.size); j++) {
        const k = this.key(i, j);
        const list = this.cells.get(k);
        if (list) list.push(item); else this.cells.set(k, [item]);
      }
  }
  at(x: number, z: number): readonly T[] { return this.cells.get(this.key(Math.floor(x / this.size), Math.floor(z / this.size))) ?? []; }
  near(x: number, z: number, reach: number): Set<T> {
    const out = new Set<T>();
    for (let i = Math.floor((x - reach) / this.size); i <= Math.floor((x + reach) / this.size); i++)
      for (let j = Math.floor((z - reach) / this.size); j <= Math.floor((z + reach) / this.size); j++)
        for (const t of this.cells.get(this.key(i, j)) ?? []) out.add(t);
    return out;
  }
}
