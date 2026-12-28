import * as THREE from 'three';
import { shared, toonRamp } from './kit';

const WORDS = ['そば処', '寿司', 'お茶', '酒', '八百屋', '居酒屋', '銭湯', '花屋', '薬', '魚', '米', '本屋', '床屋', '豆腐', '団子', '電器', '写真館', '喫茶', '食堂', '畳', '和菓子', 'たばこ', '氷', '時計', '呉服', '自転車', '金物', '旅館', '海苔', '釣具', '文具', '茶房'];
const COLORS = [['#b8322a', '#fff8ea'], ['#20386b', '#fff8ea'], ['#f6efdd', '#22222a'], ['#2f6b4f', '#fff8ea'], ['#e8a62c', '#2b1d12'], ['#5a2b3f', '#ffe9c9'], ['#f6efdd', '#b8322a'], ['#2c2a2e', '#ffd98a']];
export const FONT = '"Hiragino Sans","Yu Gothic","Noto Sans JP",sans-serif';

/** Every shop sign in town, painted once: 64 upright boards above, 32 wide ones below. */
export class Signs {
  readonly material: THREE.MeshToonMaterial;
  private readonly pos: number[] = [];
  private readonly uv: number[] = [];
  private readonly nor: number[] = [];
  private readonly named = new Map<string, number>();
  private readonly canvas = document.createElement('canvas');
  private readonly map: THREE.CanvasTexture;

  constructor() {
    const S = 2048;
    this.canvas.width = this.canvas.height = S;
    const c = this.canvas.getContext('2d')!;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    // Upright: 16 across, 4 down, 128 x 256.
    for (let i = 0; i < 64; i++) {
      const x = (i % 16) * 128, y = Math.floor(i / 16) * 256, word = WORDS[i % 32], [bg, fg] = COLORS[(i * 5 + (i >> 5)) % 8];
      this.board(c, x, y, 128, 256, bg, fg);
      const size = Math.min(92, 216 / word.length);
      c.font = `900 ${size}px ${FONT}`;
      [...word].forEach((ch, k) => c.fillText(ch, x + 64, y + 128 + (k - (word.length - 1) / 2) * size * 1.08));
    }
    for (let i = 0; i < 24; i++) this.wide(c, i, WORDS[(i * 7 + 3) % 32], COLORS[(i * 3) % 8]);
    this.map = new THREE.CanvasTexture(this.canvas);
    this.map.colorSpace = THREE.SRGBColorSpace;
    this.map.anisotropy = 8;
    this.material = new THREE.MeshToonMaterial({ map: this.map, gradientMap: toonRamp, side: THREE.DoubleSide });
    this.material.onBeforeCompile = (s) => {
      s.uniforms.uNight = shared.uNight;
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNight;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=diffuseColor.rgb*(.08+.85*uNight);');
    };
  }
  private board(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, bg: string, fg: string) {
    c.fillStyle = bg; c.fillRect(x, y, w, h);
    c.strokeStyle = fg; c.globalAlpha = 0.55; c.lineWidth = 5; c.strokeRect(x + 9, y + 9, w - 18, h - 18); c.globalAlpha = 1;
    c.fillStyle = fg;
  }
  // Wide: 4 across, 8 down, 512 x 128, in the lower half.
  private wide(c: CanvasRenderingContext2D, i: number, text: string, [bg, fg]: string[]) {
    const x = (i % 4) * 512, y = 1024 + Math.floor(i / 4) * 128;
    this.board(c, x, y, 512, 128, bg, fg);
    c.font = `900 ${Math.min(80, 440 / text.length)}px ${FONT}`;
    c.fillText(text, x + 256, y + 68);
  }
  /** Gives a named place its own wide board. */
  name(text: string) {
    let i = this.named.get(text);
    if (i === undefined) { i = 24 + (this.named.size % 8); this.named.set(text, i); this.wide(this.canvas.getContext('2d')!, i, text, ['#b8322a', '#fff8ea']); this.map.needsUpdate = true; }
    return i;
  }
  /** Adds one board, both sides readable. `index` picks the picture. */
  add(upright: boolean, index: number, m: THREE.Matrix4, w: number, h: number, both = false) {
    const [u, v, du, dv] = upright ? [(index % 16) / 16, 1 - Math.floor((index % 64) / 16) / 8, 1 / 16, 1 / 8] : [(index % 4) / 4, 0.5 - Math.floor(index / 4) / 16, 1 / 4, 1 / 16];
    const p = new THREE.Vector3();
    for (const side of both ? [1, -1] : [1]) {
      const n = new THREE.Vector3(0, 0, side).transformDirection(m);
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) {
        p.set((a * w * side) / 2, (b * h) / 2, side * 0.01).applyMatrix4(m);
        this.pos.push(p.x, p.y, p.z);
        this.nor.push(n.x, n.y, n.z);
        this.uv.push(u + (du * (a + 1)) / 2, v - dv + (dv * (b + 1)) / 2);
      }
    }
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    return new THREE.Mesh(g, this.material);
  }
}
