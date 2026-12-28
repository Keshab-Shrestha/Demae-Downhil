import * as THREE from 'three';
import type { Building } from '../core/town';
import { random } from '../core/util';
import { K, type Kit } from './kit';
import type { Signs } from './signs';

type R = () => number;
const pick = <T>(r: R, list: readonly T[]) => list[Math.floor(r() * list.length)];
const ROOFS = ['#4b5a70', '#3f4957', '#5b6472', '#6e4a3e', '#46606a', '#39455e'];
const PLASTER = ['#f2e8d3', '#e9dcc2', '#f6f1e6', '#dfd3bd', '#e8d5c0', '#d9dfd9'];
const WOOD = ['#7a5237', '#5f4030', '#8a6344', '#4d382d'];
const CLOTH = ['#25407c', '#b23a2e', '#2f6b57', '#4a2f56', '#d8892b'];

/** Windows across a wall that faces +z at depth z. */
function windows(k: Kit, x: number, y: number, z: number, w: number, h: number, panes: number, seed: number, kind: number = K.glass) {
  k.use(kind, '#4a3b30').quad([x - w / 2, y, z], [x + w / 2, y, z], [x + w / 2, y + h, z], [x - w / 2, y + h, z], [seed, seed, seed + panes, seed + 1]);
}
/** Two sagging tiled slopes with their ridge along x, gable walls and rafters. */
function gable(k: Kit, w: number, d: number, y: number, rise: number, over: number, roof: string, wall: string, wallKind: number = K.plaster, kind: number = K.tiles) {
  const x = w / 2 + over * 0.8, z = d / 2 + over, e = y - over * (rise / (d / 2)) * 0.75, mz = d * 0.26, my = e + (rise + y - e) * 0.44, top = y + rise;
  for (const s of [1, -1]) {
    k.use(kind, roof);
    k.quad([-x * s, e, z * s], [x * s, e, z * s], [x * s, my, mz * s], [-x * s, my, mz * s]);
    k.quad([-x * s, my, mz * s], [x * s, my, mz * s], [x * s, top, 0], [-x * s, top, 0]);
    k.use(K.plain, '#4a3a30').quad([-x * s, e - 0.17, z * s], [x * s, e - 0.17, z * s], [x * s, e, z * s], [-x * s, e, z * s]);
    k.quad([x * s, e - 0.06, z * s], [-x * s, e - 0.06, z * s], [-x * s, y - 0.02, (d / 2) * s * 0.98], [x * s, y - 0.02, (d / 2) * s * 0.98]);
    k.use(wallKind, wall).tri([(w / 2) * s, y - 0.05, (d / 2) * s], [(w / 2) * s, y - 0.05, (-d / 2) * s], [(w / 2) * s, top - 0.12, 0]);
    // Barge boards along the gable ends.
    k.use(K.plain, '#54402f');
    for (const q of [1, -1]) { k.quad([x * s, e - 0.18, z * q], [x * s, my - 0.2, mz * q], [x * s, my + 0.03, mz * q], [x * s, e + 0.03, z * q]); k.quad([x * s, my - 0.2, mz * q], [x * s, top - 0.22, 0], [x * s, top + 0.03, 0], [x * s, my + 0.03, mz * q]); }
  }
  if (kind === K.tiles) { k.use(K.plain, new THREE.Color(roof).multiplyScalar(0.72)).box(x * 2 + 0.06, 0.24, 0.32, 0, top - 0.06, 0); for (const s of [1, -1]) k.box(0.2, 0.5, 0.4, s * x, top - 0.08, 0); }
}
/** Four slopes meeting in a short ridge, with lifted corners. */
function hip(k: Kit, w: number, d: number, y: number, rise: number, over: number, roof: string, lift = 0, kind: number = K.tiles) {
  const x = w / 2 + over, z = d / 2 + over, r = Math.max(0.15, w / 2 - d / 2), e = y - over * 0.32, top = y + rise;
  k.use(kind, roof);
  const c = e + lift, n = 4;
  for (const s of [1, -1]) {
    for (let i = 0; i < n; i++) {
      const a = -1 + (2 * i) / n, b = -1 + (2 * (i + 1)) / n, up = (t: number) => e + lift * Math.pow(Math.abs(t), 3);
      k.quad([a * x * s, up(a), z * s], [b * x * s, up(b), z * s], [b * r * s, top, 0], [a * r * s, top, 0]);
      k.quad([x * s, up(a), -a * z * s], [x * s, up(b), -b * z * s], [r * s, top, 0], [r * s, top, 0]);
    }
  }
  k.use(K.plain, '#4a3a30');
  k.quad([-x, e - 0.05, -z], [x, e - 0.05, -z], [x, e - 0.05, z], [-x, e - 0.05, z]);
  k.use(K.plain, new THREE.Color(roof).multiplyScalar(0.7)).box(r * 2 + 0.5, 0.24, 0.34, 0, top - 0.08, 0);
  for (const a of [1, -1]) for (const b of [1, -1]) k.rod([a * x, c + 0.04, b * z], [a * r, top + 0.06, 0], 0.09, 0.09, 5, false);
}
/** A narrow tiled canopy over the ground floor. */
function canopy(k: Kit, w: number, y: number, z: number, out: number, roof: string) {
  k.use(K.tiles, roof).quad([-w / 2, y, z + out], [w / 2, y, z + out], [w / 2, y + 0.42, z], [-w / 2, y + 0.42, z]);
  k.use(K.plain, '#4a3a30').quad([-w / 2, y - 0.12, z + out], [w / 2, y - 0.12, z + out], [w / 2, y, z + out], [-w / 2, y, z + out]);
  k.quad([w / 2, y - 0.12, z + out], [-w / 2, y - 0.12, z + out], [-w / 2, y - 0.05, z], [w / 2, y - 0.05, z]);
}
function curtain(k: Kit, x: number, y: number, z: number, w: number, h: number, color: string) {
  const n = Math.max(2, Math.round(w / 0.62)), one = w / n;
  k.use(K.plain, '#6b4b34').rod([x - w / 2 - 0.12, y + 0.03, z], [x + w / 2 + 0.12, y + 0.03, z], 0.03, 0.03, 5);
  k.use(K.cloth, color);
  for (let i = 0; i < n; i++) { const a = x - w / 2 + i * one + 0.02; k.quad([a, y - h, z], [a + one - 0.04, y - h, z], [a + one - 0.04, y, z], [a, y, z], [0, 0, 1, 1]); }
}
function lantern(k: Kit, x: number, y: number, z: number, color = '#e2492f') {
  k.use(K.lamp, color).ball(x, y, z, 0.2, 0.27, 0.2, 8);
  k.use(K.plain, '#2a2420').box(0.18, 0.05, 0.18, x, y + 0.24, z).box(0.18, 0.05, 0.18, x, y - 0.29, z);
}
function shell(k: Kit, b: Building, y0: number, h: number, wall: string, kind: number, low?: string) {
  const { w, d } = b;
  k.use(kind, wall).box(w, h, d, 0, y0, 0);
  if (low) { k.use(K.boards, low); k.box(w + 0.05, 1.05, d + 0.05, 0, y0, 0); }
}

export function buildHouse(k: Kit, b: Building, signs: Signs) {
  const r = random(b.seed), { w, d } = b, z = d / 2;
  const world = new THREE.Matrix4().makeRotationY(b.rot).setPosition(b.x, b.y, b.z);
  k.matrix(world);
  k.use(K.stone, '#a7a196').box(w + 0.24, b.y - b.base + 0.18, d + 0.24, 0, b.base - b.y, 0);
  const board = (upright: boolean, i: number, x: number, y: number, zz: number, bw: number, bh: number, turn = 0, both = false) =>
    signs.add(upright, i, world.clone().multiply(new THREE.Matrix4().makeRotationY(turn).setPosition(x, y, zz)), bw, bh, both);
  const roof = pick(r, ROOFS), wood = pick(r, WOOD), plaster = pick(r, PLASTER), F = 2.75, seed = Math.floor(r() * 40);
  const y0 = 0.18;

  if (b.style === 'house' || b.style === 'machiya') {
    const shop = b.style === 'machiya', tall = b.floors > 1, wall = shop && r() < 0.6 ? wood : plaster, wallKind = wall === wood ? K.boards : K.plaster;
    shell(k, b, y0, b.h, wall, wallKind, shop ? undefined : wood);
    // Corner posts and beams.
    k.use(K.plain, new THREE.Color(wood).multiplyScalar(0.7));
    for (const s of [1, -1]) for (const q of [1, -1]) k.box(0.16, b.h, 0.16, s * (w / 2), y0, q * z);
    k.box(w + 0.1, 0.16, 0.12, 0, y0 + F - 0.16, z + 0.02);
    if (shop) {
      const open = w * 0.78;
      windows(k, 0, y0 + 0.02, z + 0.05, open, 2.15, Math.max(3, Math.round(open / 1.1)), seed, r() < 0.6 ? K.paper : K.glass);
      curtain(k, 0, y0 + 2.2, z + 0.42, open * 0.72, 0.72, pick(r, CLOTH));
      canopy(k, w + 0.5, y0 + 2.5, z, 1.15, roof);
      if (b.sign) board(false, signs.name(b.sign), 0, y0 + 3.55, z + 0.95, Math.min(w * 0.8, 5.4), 1.25);
      else if (tall) board(false, Math.floor(r() * 24), 0, y0 + 3.42, z + 0.2, Math.min(w * 0.62, 3.6), 0.85);
      if (r() < 0.75 || b.sign) board(true, Math.floor(r() * 64), w / 2 - 0.1, y0 + 3.5, z + 0.75, 0.72, 1.44, Math.PI / 2, true);
      const lamps = b.sign ? 4 : r() < 0.55 ? 2 : 0;
      for (let i = 0; i < lamps; i++) lantern(k, (i / (lamps - 1) - 0.5) * (w - 0.6), y0 + 2.12, z + 1.0, r() < 0.5 ? '#e2492f' : '#f2e2bd');
      if (r() < 0.5) { k.use(K.boards, '#8a6344').box(1.1, 0.5, 0.55, -w / 2 + 0.9, y0, z + 0.55); for (let i = 0; i < 5; i++) k.use(K.plain, pick(r, ['#e2622d', '#7eb344', '#d9bf3d', '#b23a48'])).ball(-w / 2 + 0.5 + i * 0.2, y0 + 0.56, z + 0.5 + (i % 2) * 0.16, 0.12, 0.12, 0.12, 6); }
    } else {
      const side = r() < 0.5 ? 1 : -1;
      k.use(K.boards, '#5a3c2b').box(1.15, 2.1, 0.1, side * w * 0.26, y0, z + 0.03);
      windows(k, -side * w * 0.2, y0 + 0.75, z + 0.05, w * 0.4, 1.35, 3, seed);
      canopy(k, 2.2, y0 + 2.3, z, 0.95, roof);
      if (tall) canopy(k, w + 0.4, y0 + F + 0.02, z, 0.7, roof);
      k.use(K.plain, '#d9d9d4').box(0.8, 0.62, 0.32, -side * w * 0.4, y0, z + 0.3);
      k.use(K.plain, '#c43f2b').box(0.26, 0.3, 0.16, side * (w * 0.26 + 0.85), y0 + 1.05, z + 0.1);
    }
    if (tall) {
      const up = y0 + F;
      windows(k, 0, up + 0.72, z + 0.05, w * 0.66, 1.25, Math.max(2, Math.round(w / 2)), seed + 7, shop && r() < 0.5 ? K.paper : K.glass);
      if (!shop && r() < 0.6) {
        k.use(K.plain, '#6b4b34').box(w * 0.74, 0.1, 0.95, 0, up + 0.28, z + 0.48);
        for (let i = 0; i <= 8; i++) k.box(0.06, 0.8, 0.06, (i / 8 - 0.5) * w * 0.72, up + 0.36, z + 0.92);
        k.box(w * 0.74, 0.07, 0.09, 0, up + 1.14, z + 0.92);
        if (r() < 0.6) k.use(K.cloth, pick(r, ['#f3efe6', '#9ec3dd', '#e7b0b8'])).quad([-w * 0.24, up + 0.42, z + 0.99], [w * 0.05, up + 0.42, z + 0.99], [w * 0.05, up + 1.2, z + 0.99], [-w * 0.24, up + 1.2, z + 0.99], [0, 0, 1, 1]);
      }
    }
    for (const s of [1, -1]) for (let f = 0; f < b.floors; f++) if (r() < 0.75) {
      const save = world.clone().multiply(new THREE.Matrix4().makeRotationY((s * Math.PI) / 2));
      k.matrix(save); windows(k, (r() - 0.5) * d * 0.4, y0 + f * F + 0.95, w / 2 + 0.05, 1.5, 1.05, 2, seed + f + 11); k.matrix(world);
    }
    if (r() < 0.55) { k.use(K.plain, '#e4e4de').box(0.75, 0.6, 0.32, w * 0.3, y0 + 0.05, -z - 0.2); }
    if (r() < 0.6) gable(k, w, d, y0 + b.h, d * 0.3, 0.75, roof, wallKind === K.boards ? wood : plaster, wallKind);
    else hip(k, w, d, y0 + b.h, d * 0.3, 0.8, roof);
    if (r() < 0.35) { k.use(K.plain, '#8b9098'); const y = y0 + b.h + d * 0.3; k.rod([w * 0.2, y - 0.2, 0], [w * 0.2, y + 1.5, 0], 0.025, 0.025, 4); for (let i = 0; i < 4; i++) k.rod([w * 0.2 - 0.45, y + 0.8 + i * 0.18, 0], [w * 0.2 + 0.45, y + 0.8 + i * 0.18, 0], 0.014, 0.014, 3, false); }
  } else if (b.style === 'modern') {
    const wall = pick(r, ['#e8e4da', '#d3cfc6', '#c9b8a4', '#bfcad0', '#dcc7b8']);
    shell(k, b, y0, b.h, wall, K.plaster);
    windows(k, 0, y0 + 0.1, z + 0.05, w * 0.84, 2.2, Math.max(3, Math.round(w / 1.6)), seed);
    const stripe = pick(r, CLOTH);
    for (let i = 0; i < 10; i++) { const a = (i / 10 - 0.5) * w * 0.92; k.use(K.cloth, i % 2 ? '#f6f1e6' : stripe).quad([a, y0 + 2.35, z + 1.15], [a + w * 0.092, y0 + 2.35, z + 1.15], [a + w * 0.092, y0 + 2.85, z + 0.03], [a, y0 + 2.85, z + 0.03], [0, 1, 1, 1]); }
    board(false, Math.floor(r() * 24), 0, y0 + 3.2, z + 0.14, Math.min(w * 0.72, 4), 0.8);
    board(true, Math.floor(r() * 64), -w / 2 - 0.42, y0 + b.h * 0.62, z - 0.3, 0.8, 1.9, 0, true);
    for (let f = 1; f < b.floors; f++) {
      const y = y0 + f * 3.1;
      windows(k, 0, y + 0.75, z + 0.05, w * 0.8, 1.5, Math.max(2, Math.round(w / 1.7)), seed + f * 3);
      k.use(K.plain, new THREE.Color(wall).multiplyScalar(0.84)).box(w + 0.16, 0.2, d + 0.16, 0, y + 0.1, 0);
      for (const s of [1, -1]) { k.matrix(world.clone().multiply(new THREE.Matrix4().makeRotationY((s * Math.PI) / 2))); windows(k, 0, y + 0.8, w / 2 + 0.05, d * 0.5, 1.3, 2, seed + f * 5); k.matrix(world); }
      if (r() < 0.6) k.use(K.plain, '#e4e4de').box(0.8, 0.6, 0.32, w * 0.36, y + 0.2, z + 0.2);
    }
    const top = y0 + b.h;
    k.use(K.plain, new THREE.Color(wall).multiplyScalar(0.9)).box(w + 0.2, 0.6, 0.18, 0, top, z).box(w + 0.2, 0.6, 0.18, 0, top, -z).box(0.18, 0.6, d, w / 2, top, 0).box(0.18, 0.6, d, -w / 2, top, 0);
    k.use(K.plain, '#9aa1a6').box(w, 0.06, d, 0, top, 0);
    if (r() < 0.6) { k.use(K.plain, '#a9c0c8').rod([w * 0.2, top + 0.5, -d * 0.2], [w * 0.2, top + 1.9, -d * 0.2], 0.75, 0.75, 12); k.use(K.plain, '#6b7078').box(1.3, 0.5, 1.3, w * 0.2, top, -d * 0.2); }
    k.use(K.plain, '#c8ccd0').box(0.9, 0.7, 0.6, -w * 0.25, top + 0.05, 0);
  } else if (b.style === 'warehouse' || b.style === 'station') {
    const station = b.style === 'station', wall = station ? '#f2e8d3' : pick(r, ['#8fa6ad', '#a8836b', '#6f8f86', '#b9b2a2', '#7c8ba6']);
    shell(k, b, y0, b.h, wall, station ? K.plaster : K.ribbed);
    if (station) { windows(k, 0, y0, z + 0.05, w * 0.8, 2.3, 4, seed); canopy(k, w + 1, y0 + 2.6, z, 1.5, '#b23a2e'); board(false, signs.name(b.sign ?? '駅'), 0, y0 + 3.9, z + 0.3, Math.min(5, w * 0.7), 1.2); }
    else {
      k.use(K.ribbed, pick(r, ['#c9cfd2', '#d8cdb8', '#5f7d8c'])).box(w * 0.42, 3.2, 0.1, -w * 0.2, y0, z + 0.02).box(w * 0.3, 3.2, 0.1, w * 0.26, y0, z + 0.02);
      board(false, Math.floor(r() * 24), 0, y0 + 4.25, z + 0.08, 3.6, 0.9);
      for (let i = 0; i < 3; i++) k.use(K.boards, '#a97f55').box(1, 0.75 + r() * 0.4, 0.9, -w / 2 + 0.9 + i * 1.15, y0, z + 0.62);
    }
    gable(k, w, d, y0 + b.h, d * 0.2, 0.5, station ? '#46606a' : pick(r, ['#6d7c86', '#8a5a48', '#58707a']), wall, station ? K.plaster : K.ribbed, station ? K.tiles : K.ribbed);
  } else if (b.style === 'farm') {
    shell(k, b, y0, b.h, plaster, K.plaster, wood);
    windows(k, 0, y0 + 0.35, z + 0.05, w * 0.72, 1.85, 6, seed, K.paper);
    k.use(K.boards, wood).box(w * 0.8, 0.14, 1.1, 0, y0 + 0.2, z + 0.55);
    for (const x of [-0.4, -0.13, 0.13, 0.4]) k.box(0.13, 2.2, 0.13, x * w, y0, z + 1.02);
    if (r() < 0.6) gable(k, w, d, y0 + b.h, d * 0.62, 1.15, '#a58d62', plaster, K.plaster, K.thatch); else gable(k, w, d, y0 + b.h, d * 0.33, 1.1, roof, plaster);
    for (let i = 0; i < 4; i++) k.use(K.plain, '#c65a2a').ball(w * 0.42, y0 + 1.9 - i * 0.2, z + 0.62, 0.08, 0.1, 0.08, 6);
  } else if (b.style === 'shrine') {
    const red = '#c33a25';
    k.use(K.stone, '#b8b2a4').box(w + 2.6, 0.5, d + 2.8, 0, -0.1, 0.4);
    for (let i = 0; i < 4; i++) k.box(4.6, 0.55 - i * 0.13, 0.42, 0, -0.1, z + 1.9 + i * 0.4);
    k.use(K.plaster, '#f8f1e2').box(w * 0.82, 3.3, d * 0.66, 0, 0.5, -0.4);
    windows(k, 0, 0.6, d * 0.33 - 0.33, w * 0.56, 2.5, 6, seed, K.paper);
    k.use(K.plain, red);
    for (const x of [-0.48, -0.29, -0.1, 0.1, 0.29, 0.48]) { k.rod([x * w, 0.4, z + 0.4], [x * w, 4, z + 0.4], 0.19, 0.17, 8); if (Math.abs(x) > 0.4) k.rod([x * w, 0.4, -z], [x * w, 4, -z], 0.19, 0.17, 8); }
    k.box(w + 0.4, 0.34, 0.3, 0, 3.7, z + 0.4).box(w + 0.4, 0.22, 0.24, 0, 3.1, z + 0.4).box(w, 0.12, 0.12, 0, 1.25, z + 0.5);
    hip(k, w, d, 4.2, 3.4, 2, '#4d6b63', 0.8);
    k.use(K.plain, '#d9a93a').box(w * 0.5, 0.2, 0.44, 0, 7.55, 0);
    for (const s of [1, -1]) { k.rod([s * w * 0.2, 7.5, 0], [s * w * 0.28, 9, 0.5], 0.09, 0.05, 6); k.rod([s * w * 0.2, 7.5, 0], [s * w * 0.28, 9, -0.5], 0.09, 0.05, 6); }
    k.use(K.plain, '#d8c493').rod([-w * 0.28, 3, z + 0.64], [w * 0.28, 3, z + 0.64], 0.17, 0.17, 8);
    for (let i = 0; i < 4; i++) k.use(K.cloth, '#ffffff').quad([(i / 3 - 0.5) * w * 0.48 - 0.12, 2.1, z + 0.8], [(i / 3 - 0.5) * w * 0.48 + 0.12, 2.1, z + 0.8], [(i / 3 - 0.5) * w * 0.48 + 0.12, 2.9, z + 0.8], [(i / 3 - 0.5) * w * 0.48 - 0.12, 2.9, z + 0.8], [0, 0, 1, 1]);
    for (const s of [1, -1]) lantern(k, s * w * 0.4, 2.7, z + 1, '#f2e2bd');
  } else if (b.style === 'pagoda') {
    k.use(K.stone, '#b8b2a4').box(w + 1, 0.7, d + 1, 0, -0.1, 0);
    for (let i = 0; i < 5; i++) {
      const s = w * (0.72 - i * 0.075), y = 0.6 + i * 3.35;
      k.use(K.plaster, '#f8f1e2').box(s, 2.3, s, 0, y, 0);
      k.use(K.plain, '#c33a25'); for (const a of [1, -1]) for (const c of [1, -1]) k.box(0.26, 2.4, 0.26, (a * s) / 2, y, (c * s) / 2);
      k.box(s + 0.7, 0.2, s + 0.7, 0, y + 0.25, 0).box(s + 0.5, 0.26, s + 0.5, 0, y + 2.1, 0);
      windows(k, 0, y + 0.5, s / 2 + 0.05, s * 0.4, 1.5, 2, seed + i, K.paper);
      hip(k, s, s, y + 2.45, i === 4 ? 2 : 1.2, 1.35, '#46525f', 0.45);
    }
    k.use(K.plain, '#d9a93a').rod([0, 18, 0], [0, 23.5, 0], 0.09, 0.05, 6); for (let i = 0; i < 7; i++) k.rod([0, 19 + i * 0.5, 0], [0, 19.12 + i * 0.5, 0], 0.42 - i * 0.03, 0.42 - i * 0.03, 10);
  } else {
    k.use(K.plaster, '#fbf7ee').rod([0, 0, 0], [0, 12.5, 0], 2, 1.35, 20);
    k.use(K.plain, '#c43f2b').rod([0, 4, 0], [0, 6.2, 0], 1.83, 1.68, 20).rod([0, 12.5, 0], [0, 12.8, 0], 2, 2, 20);
    k.use(K.lamp, '#ffe9a8').rod([0, 12.8, 0], [0, 14.7, 0], 1, 1, 12);
    k.use(K.plain, '#c43f2b').rod([0, 14.7, 0], [0, 16.2, 0], 1.45, 0.1, 16);
    for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.28; k.use(K.plain, '#f4f4f0').rod([Math.cos(a) * 1.9, 12.8, Math.sin(a) * 1.9], [Math.cos(a) * 1.9, 13.7, Math.sin(a) * 1.9], 0.04, 0.04, 4); }
  }
}
