import * as THREE from 'three';
import type { Town, Tree, TreeKind } from '../core/town';
import { districtAt } from '../core/roads';
import { random } from '../core/util';
import { K, Kit, kitMaterial, shared, toonRamp } from './kit';

/** A spray of leaves, drawn once: grey for light and shade, clear between. */
function leafTexture(needles: boolean) {
  const S = 256, canvas = document.createElement('canvas');
  canvas.width = S * 2; canvas.height = S;
  const c = canvas.getContext('2d')!, r = random(needles ? 5 : 2);
  for (const ox of [0, S]) for (let i = 0; i < (needles ? 190 : 120); i++) {
    const a = r() * 6.28, q = Math.sqrt(r()) * S * 0.37, x = ox + S / 2 + Math.cos(a) * q, y = S / 2 + Math.sin(a) * q, tone = 150 + r() * 105 - (y / S) * 30;
    c.save(); c.translate(x, y); c.rotate(needles ? -1.57 + (r() - 0.5) * 2.2 : a + (r() - 0.5) * 1.6);
    c.fillStyle = `rgb(${tone},${tone},${tone})`;
    c.beginPath(); if (needles) c.ellipse(12, 0, 21, 2.8, 0, 0, 7); else { c.moveTo(-14, 0); c.quadraticCurveTo(0, -11, 17, 0); c.quadraticCurveTo(0, 11, -14, 0); } c.fill();
    c.restore();
  }
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
function leafMaterial(needles: boolean) {
  const m = new THREE.MeshToonMaterial({ map: leafTexture(needles), gradientMap: toonRamp, vertexColors: true, alphaTest: 0.42, alphaToCoverage: true, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = shared.uTime; s.uniforms.uWind = shared.uWind;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime,uWind;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
        vec3 root=instanceMatrix[3].xyz;float gust=sin(uTime*1.3+root.x*.05+root.z*.04)*.5+.5;transformed+=vec3(sin(uTime*2.1+root.x+position.y*1.4),sin(uTime*3.+position.x*3.)*.4,cos(uTime*1.8+root.z+position.y))*.045*uWind*(.4+gust)*smoothstep(0.,4.,position.y);
        #endif`);
    // Both faces of a leaf card take the light of the crown they hang on.
    s.fragmentShader = s.fragmentShader.replace('float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;', 'float faceDirection = 1.0;').replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal=normalize(vNormal);');
  };
  return m;
}

type Lobe = [number, number, number, number, number]; // x, y, z, radius, squash
interface Shape { trunk: (k: Kit) => void; lobes: Lobe[]; cards: number; size: number; light: string; dark: string; needles: boolean }
const bark = '#6a4f3b';
const SHAPES: Record<TreeKind, Shape> = {
  broad: { trunk: (k) => k.use(K.boards, bark).rod([0, -0.4, 0], [0.1, 2.6, 0], 0.27, 0.17, 8).rod([0.1, 2.3, 0], [1.1, 3.9, 0.3], 0.12, 0.06, 6).rod([0.1, 2.3, 0], [-1, 3.8, -0.4], 0.12, 0.06, 6), lobes: [[0, 5.2, 0, 1.75, 0.85], [1.35, 4.1, 0.4, 1.35, 0.8], [-1.3, 4, -0.5, 1.4, 0.8], [0.2, 3.9, 1.35, 1.25, 0.8], [-0.2, 4, -1.4, 1.25, 0.8]], cards: 19, size: 1.75, light: '#9ccb45', dark: '#2f6b2e', needles: false },
  maple: { trunk: (k) => k.use(K.boards, bark).rod([0, -0.4, 0], [0, 2.2, 0], 0.17, 0.11, 7).rod([0, 1.8, 0], [0.8, 3, 0.2], 0.07, 0.04, 5), lobes: [[0, 3.7, 0, 1.25, 0.7], [0.95, 3, 0.2, 0.95, 0.65], [-0.9, 2.95, 0.3, 1, 0.65], [0, 2.9, -1, 0.9, 0.65]], cards: 17, size: 1.35, light: '#d8dc52', dark: '#6d8f2e', needles: false },
  pine: { trunk: (k) => k.use(K.boards, '#7a4f38').rod([0, -0.4, 0], [0.5, 2.6, 0.1], 0.25, 0.18, 8).rod([0.5, 2.6, 0.1], [-0.2, 5.6, 0], 0.18, 0.08, 7).rod([0.4, 2.7, 0], [2.1, 3.5, 0.3], 0.09, 0.04, 5).rod([0.2, 3.7, 0], [-1.7, 4.3, -0.4], 0.09, 0.04, 5), lobes: [[-0.2, 6, 0, 1.35, 0.4], [2, 3.8, 0.3, 1.2, 0.36], [-1.7, 4.6, -0.4, 1.3, 0.36], [0.7, 5, 1, 1.05, 0.36], [0.4, 4.4, -1.3, 1.05, 0.36]], cards: 16, size: 1.35, light: '#6fae4c', dark: '#1f5238', needles: true },
  cedar: { trunk: (k) => k.use(K.boards, '#70493a').rod([0, -0.5, 0], [0, 7.6, 0], 0.26, 0.06, 8), lobes: [[0, 2.7, 0, 1.75, 0.55], [0, 4.1, 0, 1.45, 0.65], [0, 5.5, 0, 1.12, 0.75], [0, 6.8, 0, 0.78, 0.95], [0, 7.9, 0, 0.42, 1.5]], cards: 15, size: 1.5, light: '#5c9a48', dark: '#1a4a33', needles: true },
  bush: { trunk: () => {}, lobes: [[0, 0.7, 0, 1, 0.75], [0.8, 0.5, 0.3, 0.7, 0.75], [-0.7, 0.5, -0.2, 0.72, 0.75]], cards: 14, size: 1.05, light: '#96c94a', dark: '#2f6f33', needles: false },
};

function crown(s: Shape, seed: number) {
  const r = random(seed), pos: number[] = [], nor: number[] = [], uv: number[] = [], col: number[] = [], light = new THREE.Color(s.light), dark = new THREE.Color(s.dark), c = new THREE.Color();
  const low = Math.min(...s.lobes.map((l) => l[1] - l[3] * l[4])), high = Math.max(...s.lobes.map((l) => l[1] + l[3] * l[4]));
  const n = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), p = new THREE.Vector3(), v = new THREE.Vector3();
  for (const [x, y, z, R, q] of s.lobes) for (let i = 0; i < s.cards; i++) {
    const t = 1 - ((i + 0.5) / s.cards) * 1.72, g = i * 2.39996 + r(), ring = Math.sqrt(Math.max(0, 1 - t * t));
    n.set(Math.cos(g) * ring, t, Math.sin(g) * ring);
    p.set(x + n.x * R * 0.82, y + n.y * R * q * 0.82, z + n.z * R * 0.82);
    a.set(-n.z, 0, n.x); if (a.lengthSq() < 0.01) a.set(1, 0, 0); a.normalize().applyAxisAngle(n, (r() - 0.5) * 1.4);
    // Tip the cards so they never all lie flat against the crown.
    b.crossVectors(n, a).addScaledVector(n, 0.55 + r() * 0.5).normalize();
    const size = s.size * (0.75 + r() * 0.5) * 0.5, cell = r() < 0.5 ? 0 : 0.5;
    const flat = [[-1, -1, 0, 0], [1, -1, 0.5, 0], [1, 1, 0.5, 1], [-1, -1, 0, 0], [1, 1, 0.5, 1], [-1, 1, 0, 1]];
    for (const [i0, j0, u, w] of flat) {
      v.copy(p).addScaledVector(a, i0 * size).addScaledVector(b, j0 * size);
      pos.push(v.x, v.y, v.z);
      n.set(v.x - x, (v.y - y) / q + R * 0.35, v.z - z).normalize(); nor.push(n.x, n.y, n.z);
      uv.push(cell + u, w);
      const up = (v.y - low) / (high - low); c.lerpColors(dark, light, Math.min(1, Math.max(0, up * 0.75 + n.y * 0.28 + (r() - 0.5) * 0.12))); col.push(c.r, c.g, c.b);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}
function solid(s: Shape, size: number, detail: number) {
  const k = new Kit(), c = new THREE.Color();
  s.trunk(k);
  for (const [x, y, z, R, q] of s.lobes) k.use(K.leafy, c.set(s.dark).lerp(new THREE.Color(s.light), size > 0.9 ? 0.5 : 0.12)).ball(x, y, z, R * size, R * q * size, R * size, detail);
  return k.build();
}

export class Plants {
  readonly group = new THREE.Group();
  private readonly cells: { x: number; z: number; near: THREE.Object3D[]; far: THREE.Object3D[] }[] = [];
  private readonly grass: { mesh: THREE.InstancedMesh; x: number; z: number }[] = [];

  constructor(town: Town) {
    const body = kitMaterial(), leaves = { true: leafMaterial(true), false: leafMaterial(false) };
    const parts = Object.fromEntries(Object.entries(SHAPES).map(([k, s], i) => [k, { crown: crown(s, i + 3), core: solid(s, 0.74, 7), far: solid(s, 1.12, 6) }])) as Record<TreeKind, { crown: THREE.BufferGeometry; core: THREE.BufferGeometry; far: THREE.BufferGeometry }>;
    const cells = new Map<string, Map<TreeKind, Tree[]>>(), size = 110;
    for (const t of town.trees) { const key = `${Math.floor(t.x / size)},${Math.floor(t.z / size)}`; let c = cells.get(key); if (!c) cells.set(key, (c = new Map())); const l = c.get(t.kind); if (l) l.push(t); else c.set(t.kind, [t]); }
    const o = new THREE.Object3D(), tint = new THREE.Color(), r = random(12);
    for (const [key, kinds] of cells) {
      const [i, j] = key.split(',').map(Number), cell = { x: (i + 0.5) * size, z: (j + 0.5) * size, near: [] as THREE.Object3D[], far: [] as THREE.Object3D[] };
      for (const [kind, list] of kinds) {
        const p = parts[kind], needles = String(SHAPES[kind].needles) as 'true' | 'false';
        const meshes = [new THREE.InstancedMesh(p.crown, leaves[needles], list.length), new THREE.InstancedMesh(p.core, body, list.length), new THREE.InstancedMesh(p.far, body, list.length)];
        list.forEach((t, n) => {
          o.position.set(t.x, t.y - 0.1, t.z); o.rotation.y = t.spin; o.scale.setScalar(t.scale); o.updateMatrix();
          tint.setHSL(0.2 + r() * 0.1, 0.25, 0.82 + r() * 0.16);
          for (const m of meshes) { m.setMatrixAt(n, o.matrix); m.setColorAt(n, tint); }
        });
        for (const m of meshes) { m.computeBoundingSphere(); this.group.add(m); }
        meshes[0].receiveShadow = true;
        meshes[1].castShadow = true;
        cell.near.push(meshes[0], meshes[1]); cell.far.push(meshes[2]);
      }
      this.cells.push(cell);
    }
    this.sow(town);
  }

  private sow(town: Town) {
    const S = 64, canvas = document.createElement('canvas');
    canvas.width = canvas.height = S;
    const c = canvas.getContext('2d')!, r = random(21);
    for (let i = 0; i < 17; i++) { const x = 6 + r() * 52, t = 150 + r() * 105; c.fillStyle = `rgb(${t},${t},${t})`; c.beginPath(); c.moveTo(x - 2.6, S); c.quadraticCurveTo(x, S * 0.5, x + (r() - 0.5) * 22, S * (0.05 + r() * 0.4)); c.quadraticCurveTo(x + 2, S * 0.6, x + 2.6, S); c.fill(); }
    const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace;
    const pos: number[] = [], uv: number[] = [], nor: number[] = [], col: number[] = [];
    for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI, x = Math.cos(a) * 0.42, z = Math.sin(a) * 0.42; for (const [s, y] of [[-1, 0], [1, 0], [1, 1], [-1, 0], [1, 1], [-1, 1]]) { pos.push(x * s, y * 0.52 - 0.03, z * s); uv.push((s + 1) / 2, y); nor.push(0, 1, 0); const k = 0.5 + 0.6 * y; col.push(0.42 * k, 0.72 * k, 0.16 * k); } }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    const m = new THREE.MeshToonMaterial({ map, gradientMap: toonRamp, vertexColors: true, alphaTest: 0.4, alphaToCoverage: true, side: THREE.DoubleSide });
    m.onBeforeCompile = (s) => { s.uniforms.uTime = shared.uTime; s.uniforms.uWind = shared.uWind; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime,uWind;').replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifdef USE_INSTANCING\ntransformed.x+=sin(uTime*2.2+instanceMatrix[3].x*.6+instanceMatrix[3].z*.4)*.11*uv.y*uWind;\n#endif'); s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal=normalize(vNormal);'); };
    const cells = new Map<string, [number, number][]>();
    for (let gx = -780; gx < 780; gx += 2.1) for (let gz = -750; gz < 560; gz += 2.1) {
      const x = gx + r() * 2, z = gz + r() * 2, kerb = town.roads.kerbDistance(x, z), wild = z < -480 || x > 270 || r() < 0.3;
      if (z > 345 || districtAt(x, z) === 'arcade' || kerb < 2.6 || kerb > 17 || !wild || r() < 0.35 || !town.free(x, z, 0.5)) continue;
      const key = `${Math.floor(x / 60)},${Math.floor(z / 60)}`; const l = cells.get(key); if (l) l.push([x, z]); else cells.set(key, [[x, z]]);
    }
    const o = new THREE.Object3D(), tint = new THREE.Color();
    for (const [key, list] of cells) {
      const mesh = new THREE.InstancedMesh(g, m, list.length), [i, j] = key.split(',').map(Number);
      list.forEach(([x, z], n) => { o.position.set(x, town.roads.ground(x, z), z); o.rotation.y = r() * 3; o.scale.setScalar(0.7 + r() * 0.9); o.updateMatrix(); mesh.setMatrixAt(n, o.matrix); mesh.setColorAt(n, tint.setHSL(0.18 + r() * 0.1, 0.3, 0.75 + r() * 0.2)); });
      mesh.receiveShadow = true; mesh.computeBoundingSphere();
      this.grass.push({ mesh, x: (i + 0.5) * 60, z: (j + 0.5) * 60 }); this.group.add(mesh);
    }
  }

  update(at: THREE.Vector3, quality: number) {
    for (const c of this.cells) { const near = Math.hypot(c.x - at.x, c.z - at.z) < 95 + 85 * quality; for (const m of c.near) m.visible = near; for (const m of c.far) m.visible = !near; }
    for (const g of this.grass) g.mesh.visible = quality > 0.5 && Math.hypot(g.x - at.x, g.z - at.z) < 125;
  }
}
