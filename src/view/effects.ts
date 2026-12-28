import * as THREE from 'three';
import type { Game } from '../core/game';
import type { Place, Town } from '../core/town';
import { Kit, shared } from './kit';
import { torii } from './props';
import { kitMaterial } from './kit';
import { FONT } from './signs';

const MAX = 420;
interface Bit { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; full: number; size: number; grow: number; fall: number; color: THREE.Color; soft: number }

/** Dust, spray, sparks and drifting petals, all drawn as one batch. */
export class Effects {
  readonly group = new THREE.Group();
  private readonly bits: Bit[] = [];
  private readonly mesh: THREE.InstancedMesh;
  private readonly look: THREE.InstancedBufferAttribute;
  private readonly rain: THREE.LineSegments;
  private readonly falling: { mesh: THREE.Mesh; v: THREE.Vector3; spin: THREE.Vector3; life: number }[] = [];
  private readonly o = new THREE.Object3D();
  private petal = 0;

  constructor(private readonly town: Town) {
    const g = new THREE.PlaneGeometry(1, 1);
    this.look = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4);
    g.setAttribute('aLook', this.look);
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: 'attribute vec4 aLook;varying vec4 vLook;varying vec2 vP;void main(){vLook=aLook;vP=position.xy*2.;vec4 c=modelViewMatrix*instanceMatrix*vec4(0.,0.,0.,1.);c.xy+=position.xy*length(instanceMatrix[0].xyz)*smoothstep(1.2,4.5,-c.z);gl_Position=projectionMatrix*c;}',
      fragmentShader: 'varying vec4 vLook;varying vec2 vP;void main(){float r=length(vP);float a=smoothstep(1.,.82,r)*vLook.a;if(a<.01)discard;gl_FragColor=vec4(vLook.rgb*(vP.y>-.1?1.08:.92),a);\n#include <colorspace_fragment>\n}' });
    this.mesh = new THREE.InstancedMesh(g, m, MAX); this.mesh.frustumCulled = false; this.mesh.count = 0; this.group.add(this.mesh);
    const pos: number[] = [], end: number[] = [];
    for (let i = 0; i < 1500; i++) { const p = [Math.random(), Math.random(), Math.random()]; pos.push(...p, ...p); end.push(0, 1); }
    const r = new THREE.BufferGeometry(); r.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); r.setAttribute('aEnd', new THREE.Float32BufferAttribute(end, 1));
    this.rain = new THREE.LineSegments(r, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uTime: shared.uTime, uAt: { value: new THREE.Vector3() }, uRain: { value: 0 }, uNight: shared.uNight }, vertexShader: 'attribute float aEnd;uniform float uTime;uniform vec3 uAt;varying float vA;void main(){vec3 box=vec3(34.,20.,34.);vec3 p=position*box;p.y-=uTime*21.;p.x+=uTime*2.5;p=mod(p-uAt,box)-box*.5+uAt+vec3(0.,4.,0.);p+=aEnd*vec3(-.06,.62,0.);vA=1.-aEnd;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}', fragmentShader: 'uniform float uRain,uNight;varying float vA;void main(){gl_FragColor=vec4(mix(vec3(.86,.93,1.),vec3(.45,.55,.75),uNight),uRain*(.18+.4*vA));}' }));
    this.rain.frustumCulled = false; this.group.add(this.rain);
  }
  private put(x: number, y: number, z: number, v: [number, number, number], life: number, size: number, color: string, o: { grow?: number; fall?: number; soft?: number } = {}) {
    if (this.bits.length >= MAX) this.bits.shift();
    this.bits.push({ x, y, z, vx: v[0], vy: v[1], vz: v[2], life, full: life, size, grow: o.grow ?? 0, fall: o.fall ?? 0, color: new THREE.Color(color), soft: o.soft ?? 0.7 });
  }
  dust(x: number, y: number, z: number, power = 1) { for (let i = 0; i < 2; i++) this.put(x + (Math.random() - 0.5) * 0.3, y + 0.1, z + (Math.random() - 0.5) * 0.3, [(Math.random() - 0.5) * 1.4, 0.7 + Math.random(), (Math.random() - 0.5) * 1.4], 0.65, 0.18 * power, '#efe9dc', { grow: 1.3, soft: 0.5 }); }
  splash(x: number, y: number, z: number, heading: number, speed: number) { for (let i = 0; i < 26; i++) { const side = i % 2 ? 1 : -1, a = heading + side * (0.7 + Math.random() * 0.8), q = speed * (0.16 + Math.random() * 0.24); this.put(x, y + 0.06, z, [Math.sin(a) * q, 1.6 + Math.random() * 2.6, -Math.cos(a) * q], 0.6, 0.045 + Math.random() * 0.07, i % 3 ? '#e6f6ff' : '#9fd4f2', { fall: 9.8, soft: 0.95 }); } }
  sparks(x: number, y: number, z: number, colors: string[], n = 26) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, q = 1 + Math.random() * 3; this.put(x, y, z, [Math.cos(a) * q, 2 + Math.random() * 3.4, Math.sin(a) * q], 0.9, 0.07 + Math.random() * 0.06, colors[i % colors.length], { fall: 6, soft: 1 }); } }
  drop(mesh: THREE.Mesh, at: THREE.Vector3, v: THREE.Vector3) { mesh.position.copy(at); this.group.add(mesh); this.falling.push({ mesh, v, spin: new THREE.Vector3(4, 2, 6), life: 4 }); }

  update(dt: number, camera: THREE.Camera, game: Game) {
    const b = game.bike;
    this.rain.visible = game.rain > 0.02; (this.rain.material as THREE.ShaderMaterial).uniforms.uRain.value = game.rain; (this.rain.material as THREE.ShaderMaterial).uniforms.uAt.value.copy(camera.position);
    // Leaves and petals ride the wind through the greener parts of town.
    if ((this.petal -= dt) < 0) { this.petal = 0.12; const a = Math.random() * 6.28, q = 6 + Math.random() * 16, x = b.x + Math.cos(a) * q + Math.sin(b.heading) * 9, z = b.z + Math.sin(a) * q - Math.cos(b.heading) * 9, shrine = z < -480; if (this.town.roads.kerbDistance(x, z) > -5) this.put(x, this.town.roads.ground(x, z) + 3 + Math.random() * 5, z, [1.2, -0.7, 0.5], 5, 0.09, shrine ? '#ffc4d4' : ['#b8d95a', '#ffe08a', '#ffffff'][Math.floor(Math.random() * 3)], { soft: 0.95 }); }
    if (game.rain > 0.3 && Math.random() < game.rain) { const x = b.x + (Math.random() - 0.5) * 18, z = b.z + (Math.random() - 0.5) * 18; this.put(x, this.town.height(x, z) + 0.05, z, [0, 0.8, 0], 0.22, 0.05, '#e6f6ff', { grow: 0.8, soft: 0.6 }); }
    let n = 0;
    for (let i = this.bits.length - 1; i >= 0; i--) { const p = this.bits[i]; if ((p.life -= dt) <= 0) this.bits.splice(i, 1); }
    const dark = 1 - shared.uNight.value * 0.6;
    for (const p of this.bits) {
      p.vy -= p.fall * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.size += p.grow * dt;
      this.o.position.set(p.x, p.y, p.z); this.o.scale.setScalar(p.size * 2); this.o.updateMatrix(); this.mesh.setMatrixAt(n, this.o.matrix);
      this.look.setXYZW(n++, p.color.r * dark, p.color.g * dark, p.color.b * dark, p.soft * Math.min(1, (p.life / p.full) * 2));
    }
    this.mesh.count = n; this.mesh.instanceMatrix.needsUpdate = this.look.needsUpdate = true;
    for (let i = this.falling.length - 1; i >= 0; i--) {
      const f = this.falling[i]; f.life -= dt;
      if (f.life < 0) { f.mesh.removeFromParent(); this.falling.splice(i, 1); continue; }
      f.v.y -= 9.8 * dt; f.mesh.position.addScaledVector(f.v, dt); f.mesh.rotation.x += f.spin.x * dt; f.mesh.rotation.y += f.spin.y * dt; f.mesh.rotation.z += f.spin.z * dt;
      const floor = this.town.height(f.mesh.position.x, f.mesh.position.z) + 0.06; if (f.mesh.position.y < floor) { f.mesh.position.y = floor; if (f.v.y < -1) { f.v.y *= -0.4; f.v.x *= 0.6; f.v.z *= 0.6; f.spin.multiplyScalar(0.5); } else { f.v.set(0, 0, 0); f.spin.set(0, 0, 0); } }
    }
  }
}

function badge(text: string, color: string) {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d')!;
  x.fillStyle = '#fff'; x.beginPath(); x.arc(64, 64, 62, 0, 7); x.fill(); x.fillStyle = color; x.beginPath(); x.arc(64, 64, 53, 0, 7); x.fill(); x.fillStyle = '#fff'; x.font = `900 62px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, 64, 68);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
export const MARK: Record<Place['kind'], [string, string]> = { shop: ['店', '#c43f2b'], door: ['届', '#e07a1f'], cycle: ['輪', '#2f6b57'], cable: ['駅', '#2b5f9e'], trial: ['走', '#7a4bb0'], rival: ['勝', '#22252a'] };

/** Rings, beams and badges that show where to stop. */
export class Markers {
  readonly group = new THREE.Group();
  private readonly items: { place: Place; ring: THREE.Mesh; beam: THREE.Mesh; tag: THREE.Sprite }[] = [];
  private readonly gate: THREE.Mesh;
  private readonly light: THREE.Mesh;

  constructor(town: Town) {
    const beam = new THREE.CylinderGeometry(1, 1, 46, 20, 1, true).translate(0, 23, 0), tags = Object.fromEntries(Object.entries(MARK).map(([k, [t, c]]) => [k, badge(t, c)]));
    for (const p of town.places) {
      const color = new THREE.Color(MARK[p.kind][1]), pos: number[] = [], uv: number[] = [];
      for (let i = 0; i < 56; i++) for (const [j, e] of [[i, 0], [i + 1, 0], [i + 1, 1], [i, 0], [i + 1, 1], [i, 1]]) { const a = (j / 56) * 6.2832, q = e ? 4.9 : 4.2, x = p.x + Math.cos(a) * q, z = p.z + Math.sin(a) * q; pos.push(x, town.roads.ground(x, z) + 0.09, z); uv.push(j / 56, e); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      const shade = (code: string) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uTime: shared.uTime, uFade: { value: 1 }, uColor: { value: color.clone().multiplyScalar(1.7) } }, vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `varying vec2 vUv;uniform float uTime,uFade;uniform vec3 uColor;void main(){float a=uFade*${code};gl_FragColor=vec4(uColor,a);}` });
      const ring = new THREE.Mesh(g, shade('(.35+.6*step(.4,fract(vUv.x*14.+uTime*.5)))')), col = new THREE.Mesh(beam, shade('.34*pow(1.-vUv.y,2.2)'));
      col.position.set(p.x, p.y, p.z);
      const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: tags[p.kind], depthTest: false, fog: false, sizeAttenuation: true })); tag.renderOrder = 5;
      this.items.push({ place: p, ring, beam: col, tag }); this.group.add(ring, col, tag);
    }
    const k = new Kit(); torii(k.at(0, 0, 0), 5, 5.4); this.gate = new THREE.Mesh(k.build(), kitMaterial()); this.gate.castShadow = true;
    this.light = new THREE.Mesh(new THREE.PlaneGeometry(9.6, 5), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.1, 0.4), transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false })); this.light.position.y = 2.6; this.gate.add(this.light);
    this.group.add(this.gate);
  }
  update(game: Game, camera: THREE.Vector3, time: number) {
    const goals = new Set(game.jobs.map((o) => game.goal(o).id));
    for (const i of this.items) {
      const p = i.place, active = !game.run && (goals.has(p.id) || (p.kind !== 'door' && p.kind !== 'shop')), far = Math.hypot(p.x - camera.x, p.z - camera.z), goal = goals.has(p.id);
      i.ring.visible = active && far < 160; i.beam.visible = active && (goal ? far < 900 : far < 130); i.tag.visible = active && (goal ? far < 700 : far < 110);
      const near = Math.min(1, Math.max(0, (far - 9) / 26)); (i.beam.material as THREE.ShaderMaterial).uniforms.uFade.value = near; i.tag.material.opacity = 0.25 + 0.75 * near;
      const s = Math.max(0.9, far * 0.036); i.tag.scale.set(s, s, 1); i.tag.position.set(p.x, p.y + 3.7 + far * 0.03 + Math.sin(time * 2.2) * 0.16, p.z);
    }
    const g = game.run?.gates[game.run.next]; this.gate.visible = !!g;
    if (g) { const h = game.town.height(g.x, g.z); this.gate.position.set(g.x, h, g.z); this.gate.rotation.y = -g.heading; }
  }
}
