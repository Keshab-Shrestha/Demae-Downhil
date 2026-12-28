import * as THREE from 'three';
import { CELL, HALF_SIZE, RAIL_Y, RAIL_Z, districtAt, natural } from '../core/roads';
import type { Town } from '../core/town';
import { clamp, noise, random, smooth } from '../core/util';
import { K, Kit, kitMaterial, shared, toonRamp } from './kit';
import { Sky } from './sky';

const N = (HALF_SIZE * 2) / CELL + 1;
const CHUNK = 100;

/** The ground. Roads, pavements and kerbs are drawn from a distance map, so every junction joins cleanly. */
export class Land {
  readonly group = new THREE.Group();
  private readonly chunks: { near: THREE.Mesh; far: THREE.Mesh; x: number; z: number }[] = [];
  readonly sea: THREE.Mesh;

  constructor(town: Town, sky: Sky) {
    const roads = town.roads;
    const height = new THREE.DataTexture(roads.height as Float32Array<ArrayBuffer>, N, N, THREE.RedFormat, THREE.FloatType);
    height.needsUpdate = true;
    // Distance to the kerb, pavement width, how green the place is, how rough the road is.
    const info = new Float32Array(N * N * 4);
    const tone: Record<string, number> = { shrine: 0.85, lanes: 0.5, arcade: 0.06, tea: 1, harbour: 0.08 };
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const k = j * N + i, x = i * CELL - HALF_SIZE, z = j * CELL - HALF_SIZE, spot = roads.kerb[k] < 14 ? roads.spot(x, z) : null;
      let green = 0;
      for (const [ox, oz] of [[0, 0], [22, 0], [-22, 0], [0, 22], [0, -22]]) green += tone[districtAt(x + ox, z + oz)] / 5;
      green = Math.max(green, 0.8 * smooth(5, 13, roads.kerb[k]));
      if (Math.abs(x) > 760 || z < -735) green = 1;
      info[k * 4] = roads.kerb[k];
      info[k * 4 + 1] = spot ? spot.road.pavement : 1;
      info[k * 4 + 2] = z > 586 ? 0 : green;
      info[k * 4 + 3] = spot?.road.kind === 'steps' ? 1 : spot?.road.kind === 'arcade' ? 0.5 : 0;
    }
    const half = new Uint16Array(info.length);
    info.forEach((v, i) => { half[i] = THREE.DataUtils.toHalfFloat(clamp(v, -60, 100)); });
    const map = new THREE.DataTexture(half, N, N, THREE.RGBAFormat, THREE.HalfFloatType);
    map.minFilter = map.magFilter = THREE.LinearFilter;
    map.needsUpdate = true;

    // Pools of lamplight, only seen after dark.
    const pools = new Uint8Array(N * N);
    const pool = (x: number, z: number, r: number, power: number) => {
      const ci = (x + HALF_SIZE) / CELL, cj = (z + HALF_SIZE) / CELL, q = Math.ceil(r / CELL);
      for (let j = Math.max(0, Math.round(cj) - q); j <= Math.min(N - 1, Math.round(cj) + q); j++) for (let i = Math.max(0, Math.round(ci) - q); i <= Math.min(N - 1, Math.round(ci) + q); i++) {
        const d = Math.hypot(i - ci, j - cj) * CELL / r;
        if (d < 1) pools[j * N + i] = Math.min(255, pools[j * N + i] + 255 * power * (1 - d) * (1 - d * 0.5));
      }
    };
    const GLOW: Record<string, [number, number]> = { lamp: [11, 0.75], pole: [11, 0.7], vending: [5, 0.6], stall: [7, 0.7], lantern: [5, 0.6] };
    for (const p of town.props) { const g = GLOW[p.kind]; if (g) pool(p.x + Math.sin(p.rot) * (p.kind === 'lantern' ? 0 : 1), p.z + Math.cos(p.rot) * (p.kind === 'lantern' ? 0 : 1), ...g); }
    for (const b of town.buildings) if (b.style === 'machiya' || b.style === 'modern' || b.poi) pool(b.x + Math.sin(b.rot) * (b.d / 2 + 1), b.z + Math.cos(b.rot) * (b.d / 2 + 1), 7, 0.45);
    const lamps = new THREE.DataTexture(pools, N, N, THREE.RedFormat);
    lamps.minFilter = lamps.magFilter = THREE.LinearFilter; lamps.unpackAlignment = 1; lamps.needsUpdate = true;

    const material = new THREE.MeshToonMaterial({ gradientMap: toonRamp });
    material.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, shared, sky.uniforms, { uHeight: { value: height }, uInfo: { value: map }, uPools: { value: lamps } });
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
        uniform highp sampler2D uHeight;varying vec3 vLand;
        float hAt(ivec2 p){return texelFetch(uHeight,clamp(p,ivec2(0),ivec2(${N - 1})),0).r;}`)
        .replace('#include <beginnormal_vertex>', `ivec2 cell=ivec2(round((modelMatrix*vec4(position,1.)).xz/${CELL}.)+${(N - 1) / 2}.);
        vec3 objectNormal=normalize(vec3(hAt(cell-ivec2(1,0))-hAt(cell+ivec2(1,0)),${CELL * 2}.,hAt(cell-ivec2(0,1))-hAt(cell+ivec2(0,1))));`)
        .replace('#include <begin_vertex>', 'vec3 transformed=vec3(position.x,hAt(cell)-position.y,position.z);vLand=(modelMatrix*vec4(transformed,1.)).xyz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vLand;uniform sampler2D uInfo,uPools;uniform float uWet;uniform vec4 uLamp;${Sky.GLSL}`)
        .replace('#include <color_fragment>', `
        vec4 info=texture2D(uInfo,(vLand.xz/${CELL}.+${(N - 1) / 2}.+.5)/${N}.);float k=info.r,aa=max(fwidth(k),.02);
        float big=sn(vLand.xz*.045)*.6+sn(vLand.xz*.16)*.4,small=sn(vLand.xz*1.3)*.55+sn(vLand.xz*3.7)*.45,speck=sn(vLand.xz*11.),close=1.-smoothstep(25.,90.,distance(cameraPosition,vLand));
        vec3 grass=mix(vec3(.115,.30,.055),vec3(.36,.56,.10),smoothstep(.25,.75,big*.65+small*.35));grass*=mix(1.,.82+.36*speck,close);
        vec3 paved=mix(vec3(.47,.45,.41),vec3(.60,.57,.51),small*.5+big*.5);vec3 dirt=vec3(.42,.33,.21)*(.85+.3*small);
        vec3 land=mix(paved,grass,smoothstep(.34,.6,info.b+(small-.5)*.4));land=mix(land,dirt,smoothstep(1.7,.3,k-info.g)*smoothstep(.3,.6,info.b)*.55);
        vec3 slab=vec3(.60,.58,.55)*(.94+.1*small);vec2 joint=abs(fract(vLand.xz/1.1)-.5);slab*=1.-.16*close*smoothstep(.465,.49,max(joint.x,joint.y));
        vec3 kerbStone=vec3(.70,.69,.67);
        vec3 tar=mix(vec3(.165,.175,.205),vec3(.235,.24,.265),small*.45+big*.55);tar*=mix(1.,.93+.14*sn(vLand.xz*15.),1.-smoothstep(5.,16.,distance(cameraPosition,vLand)));vec2 mend=floor(vLand.xz/vec2(3.6,5.2)),in_=fract(vLand.xz/vec2(3.6,5.2));float patch_=step(.9,sh(mend+7.))*step(.08,in_.x)*step(in_.x,.8)*step(.1,in_.y)*step(in_.y,.75);tar*=1.-.2*patch_*close;float crack=abs(sn(vLand.xz*.55+3.)-.5+.12*(sn(vLand.xz*5.)-.5));tar*=1.-.3*close*smoothstep(.012,.0,crack)*smoothstep(.5,.62,sn(vLand.xz*.12+20.));tar*=1.-.18*smoothstep(-.9,-.1,k);
        vec3 brick=vec3(.52,.37,.29)*(.88+.2*sh(floor(vLand.xz*vec2(2.4,4.8))));vec2 bj=abs(fract(vLand.xz*vec2(2.4,4.8))-.5);brick*=1.-.22*close*step(.44,max(bj.x,bj.y));
        vec3 cobble=vec3(.47,.46,.45)*(.82+.34*sh(floor(vLand.xz*1.9)));vec2 cj=abs(fract(vLand.xz*1.9)-.5);cobble*=1.-.35*close*smoothstep(.38,.5,max(cj.x,cj.y));
        vec3 road=mix(mix(tar,brick,smoothstep(.2,.4,info.a)),cobble,smoothstep(.7,.9,info.a));
        float edgeLine=smoothstep(aa,0.,abs(k+.42)-.07)*(1.-smoothstep(.1,.3,info.a));road=mix(road,vec3(.86,.86,.82),edgeLine*.85);
        vec3 col=mix(land,slab,smoothstep(aa,-aa,k-info.g));col=mix(col,kerbStone,smoothstep(aa,-aa,k-.2));col=mix(col,vec3(.34,.33,.33),smoothstep(aa,-aa,k-.03));col=mix(col,road,smoothstep(aa,-aa,k));
        float rail=abs(vLand.z-${RAIL_Z}.);col=mix(col,vec3(.43,.38,.34)*(.7+.6*speck),smoothstep(2.6,2.2,rail)*smoothstep(-.2,.4,k));
        float hard=smoothstep(.4,-.2,k-info.g);col*=1.-uWet*mix(.18,.42,hard);
        diffuseColor.rgb=col;`)
        // Wet asphalt picks up the sky.
        .replace('#include <opaque_fragment>', `vec3 eye=normalize(vLand-cameraPosition);vec3 bounce=reflect(eye,normalize(vec3(sn(vLand.xz*2.)-.5,9.,sn(vLand.xz*2.+9.)-.5)));bounce.y=abs(bounce.y);
        float sheen=pow(1.-max(-eye.y,0.),3.)*uWet*hard*smoothstep(.15,.7,sn(vLand.xz*.35)+.2);outgoingLight=mix(outgoingLight,skyColor(bounce,3.)*.8,sheen*.75);
        if(uNight>.01){vec2 q=vLand.xz-uLamp.xy;float ahead=dot(q,uLamp.zw),off=abs(q.x*uLamp.w-q.y*uLamp.z);float beam=smoothstep(.6,3.,ahead)*smoothstep(26.,4.,ahead)*smoothstep(.42,.12,off/max(ahead,.1));
          float glow=texture2D(uPools,(vLand.xz/${CELL}.+${(N - 1) / 2}.+.5)/${N}.).r;outgoingLight+=col*uNight*(vec3(1.5,.98,.5)*glow*1.5+vec3(1.25,1.15,.85)*beam*1.1)*(1.+uWet*.8*hard);}
        #include <opaque_fragment>`);
    };
    const make = (step: number) => {
      const g = new THREE.PlaneGeometry(CHUNK, CHUNK, CHUNK / step, CHUNK / step).rotateX(-Math.PI / 2);
      // Turn the rim down a little so levels of detail never show a gap.
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) if (step > 2 && Math.max(Math.abs(p.getX(i)), Math.abs(p.getZ(i))) > CHUNK / 2 - 0.1) p.setY(i, 0.8);
      return g;
    };
    const fine = make(2), coarse = make(10);
    for (let x = -HALF_SIZE; x < HALF_SIZE; x += CHUNK) for (let z = -HALF_SIZE; z < HALF_SIZE; z += CHUNK) {
      const cx = x + CHUNK / 2, cz = z + CHUNK / 2, y = roads.ground(cx, cz);
      const mesh = (g: THREE.BufferGeometry) => {
        const own = g.clone();
        own.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, y, 0), CHUNK * 0.95);
        const m = new THREE.Mesh(own, material);
        m.position.set(cx, 0, cz);
        m.receiveShadow = true;
        this.group.add(m);
        return m;
      };
      this.chunks.push({ near: mesh(fine), far: mesh(coarse), x: cx, z: cz });
    }
    this.group.add(this.distance(), this.markings(town));
    this.sea = this.water(sky);
    this.group.add(this.sea);
  }

  update(at: THREE.Vector3) {
    for (const c of this.chunks) {
      const near = Math.max(Math.abs(c.x - at.x), Math.abs(c.z - at.z)) < 330;
      c.near.visible = near;
      c.far.visible = !near;
    }
  }

  /** Forested mountains, islands and one great cone, far beyond the town. */
  private distance() {
    const kit = new Kit(), step = 62, size = 3400, inner = 846;
    const y = (x: number, z: number) => {
      if (Math.abs(x) < inner - 4 && Math.abs(z) < inner - 4) return natural(x, z) - 24;
      const land = smooth(620, 480, z), out = Math.max(Math.abs(x) - 850, -850 - z, 0);
      const ridge = (70 + 330 * smooth(200, 1700, out)) * (0.55 + 0.5 * noise(x / 520 + 2, z / 520) + 0.16 * noise(x / 140, z / 140));
      return natural(x, z) * (1 - smooth(0, 300, out)) + land * smooth(0, 300, out) * Math.max(ridge, 30) - (1 - land) * 14 - 0.9;
    };
    for (let x = -size; x < size; x += step) for (let z = -size; z < 1700; z += step) {
      if (x > -inner && x + step < inner && z > -inner && z + step < inner) continue;
      const a = y(x, z), b = y(x + step, z), c = y(x + step, z + step), d = y(x, z + step);
      if (Math.max(a, b, c, d) < -8) continue;
      const k = 0.5 + 0.5 * noise(x / 210, z / 210);
      kit.use(K.leafy, new THREE.Color().setHSL(0.31 + 0.04 * k, 0.42, 0.17 + 0.08 * k));
      const uv: [number, number, number, number] = [x / 9, z / 9, (x + step) / 9, (z + step) / 9];
      kit.quad([x, d, z + step], [x + step, c, z + step], [x + step, b, z], [x, a, z], uv);
    }
    const r = random(3);
    for (const [x, z, w] of [[-1500, 1700, 260], [-700, 2300, 380], [500, 2600, 300], [1250, 1750, 230], [1900, 2300, 420]]) {
      for (let i = 0; i < 6; i++) { kit.use(K.leafy, '#3f6b3a'); kit.ball(x + (r() - 0.5) * w * 1.3, -14, z + (r() - 0.5) * w * 0.7, w * (0.35 + 0.3 * r()), w * (0.24 + 0.24 * r()), w * 0.4, 14); }
    }
    const peak = new Kit(), rows = 26, sides = 72, high = 1500, wide = 2700;
    const shape = (t: number, a: number): [number, number, number] => { const q = Math.pow(t, 0.62), rough = 1 + 0.035 * noise(a * 7, t * 9) * t; return [Math.cos(a) * wide * q * rough, high * (1 - t) - 40 + (t < 0.05 ? 16 * noise(a * 3, 1) : 0), Math.sin(a) * wide * q * rough]; };
    for (let j = 0; j < rows; j++) for (let i = 0; i < sides; i++) {
      const t0 = 0.035 + (j / rows) * 0.965, t1 = 0.035 + ((j + 1) / rows) * 0.965, a0 = (i / sides) * 6.2832, a1 = ((i + 1) / sides) * 6.2832;
      const snow = t0 < 0.2 + 0.1 * noise(a0 * 6, 4) + 0.05 * noise(a0 * 17, 2);
      peak.use(K.plain, snow ? '#f3f7ff' : '#4e6a9c');
      peak.quad(shape(t1, a1), shape(t1, a0), shape(t0, a0), shape(t0, a1));
    }
    const group = new THREE.Group();
    const hills = new THREE.Mesh(kit.build(), kitMaterial());
    // The great mountain stands alone to the north-east, softened by distance rather than swallowed by fog.
    const cone = new THREE.Mesh(peak.build(), new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: toonRamp, fog: false }));
    cone.position.set(4300, -60, -4300);
    (cone.material as THREE.MeshToonMaterial).onBeforeCompile = (s) => {
      s.uniforms.uHaze = this.haze; s.uniforms.uClear = this.clear;
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uHaze;uniform float uClear;').replace('#include <opaque_fragment>', 'outgoingLight=mix(uHaze,outgoingLight,uClear);\n#include <opaque_fragment>');
    };
    group.add(hills, cone);
    return group;
  }
  readonly haze = { value: new THREE.Color() };
  readonly clear = { value: 0.5 };

  /** Centre lines, zebra crossings, stop lines, stone steps and the railway. */
  private markings(town: Town) {
    const kit = new Kit(), roads = town.roads;
    const strip = (e: (typeof roads.edges)[number], s0: number, s1: number, d0: number, d1: number, lift = 0.045) => {
      const n = Math.max(1, Math.ceil((s1 - s0) / 2));
      for (let i = 0; i < n; i++) {
        const a = s0 + ((s1 - s0) * i) / n, b = s0 + ((s1 - s0) * (i + 1)) / n;
        const p = (s: number, d: number) => { const q = roads.place(e, s, d); return [q.x, q.y + lift, q.z] as [number, number, number]; };
        kit.quad(p(a, d0), p(a, d1), p(b, d1), p(b, d0));
      }
    };
    for (const e of roads.edges) {
      const back = 9.5;
      if (e.kind === 'main') { kit.use(K.plain, '#e9b93c'); for (let s = back + 5; s < e.length - back - 5; s += 8) strip(e, s, Math.min(s + 4.6, e.length - back - 5), -0.07, 0.07); }
      if (e.kind === 'main' && e.length > 60) {
        kit.use(K.plain, '#e9e8e2');
        for (const s of [back, e.length - back - 2.4]) for (let d = -e.half + 0.8; d < e.half - 0.8; d += 0.95) strip(e, s, s + 2.4, d, d + 0.5);
      }
      if (e.kind === 'steps') {
        for (let s = 12; s < e.length - 12; s += 1.2) { kit.use(K.plain, '#a7a49c'); strip(e, s, s + 0.3, -e.half, e.half, 0.06); kit.use(K.plain, '#5d5c5c'); strip(e, s + 0.3, s + 0.42, -e.half, e.half, 0.05); }
      }
    }
    for (const x of [-1, 1]) { kit.use(K.plain, '#8d8f98').box(HALF_SIZE * 2, 0.16, 0.09, 0, RAIL_Y + 0.06, RAIL_Z + x * 0.62); }
    kit.use(K.boards, '#6a5444');
    for (let x = -HALF_SIZE; x < HALF_SIZE; x += 1.3) if (roads.kerbDistance(x, RAIL_Z) > 0.5) kit.box(0.28, 0.09, 2.2, x, RAIL_Y + 0.03, RAIL_Z);
    // Sea wall along the quay.
    kit.use(K.stone, '#b9b4a8');
    for (let x = -790; x < 790; x += 10) { kit.box(10, 6.2, 1, x + 5, -3, 587); }
    kit.use(K.plain, '#d8d2c4');
    for (let x = -790; x < 790; x += 10) kit.box(10, 0.16, 1.3, x + 5, 3.2, 587);
    const g = kit.build();
    const mesh = new THREE.Mesh(g, kitMaterial());
    mesh.receiveShadow = true;
    return mesh;
  }

  private water(sky: Sky) {
    const material = new THREE.ShaderMaterial({
      uniforms: { ...sky.uniforms, uHaze: this.haze, uFog: { value: 0.0011 } }, fog: false,
      vertexShader: 'varying vec3 vAt;void main(){vAt=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(vAt,1.);}',
      fragmentShader: /* glsl */`varying vec3 vAt;uniform vec3 uHaze;uniform float uFog;${Sky.GLSL}
        void main(){float far=distance(cameraPosition,vAt);vec3 eye=normalize(vAt-cameraPosition);vec2 p=vAt.xz;float calm=1./(1.+far*.004);
          vec2 w=vec2(sn(p*.16+uTime*.5)-sn(p*.16+31.-uTime*.4),sn(p*.19+11.+uTime*.45)-sn(p*.19+57.-uTime*.5))*.30*calm+vec2(sn(p*.9+uTime)-.5,sn(p*.9+40.-uTime)-.5)*.2*calm;
          vec3 n=normalize(vec3(w.x,1.,w.y)),b=reflect(eye,n);b.y=abs(b.y);float f=.05+.95*pow(1.-max(dot(-eye,n),0.),4.);
          float shore=smoothstep(130.,0.,p.y-592.)*step(-840.,p.x)*step(p.x,840.);vec3 deep=mix(vec3(.015,.13,.32),vec3(.05,.52,.56),shore*.85+.18*sn(p*.02));deep*=mix(1.,.28,uNight)*mix(1.,.6,uRain);
          vec3 c=mix(deep,skyColor(b,2.),f*.85);
          float band=sn(vec2(p.x*.05,p.y*.16-uTime*.35))*.6+sn(p*.45+uTime*.3)*.4;c=mix(c,mix(vec3(.92,.98,1.),uLow,.3)*mix(1.,.4,uNight),smoothstep(.72,.78,band)*(.16+.5*shore)*calm);
          vec3 h=normalize(uSunDir-eye);c+=uSunColor*step(.985,dot(n,h))*step(.5,sn(p*1.7+uTime*2.))*(1.-uRain)*1.1;
          c=mix(c,uHaze,1.-exp(-far*far*uFog*uFog*.45));gl_FragColor=vec4(c,1.);
          #include <colorspace_fragment>
        }`,
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(9000, 5200).rotateX(-Math.PI / 2), material);
    m.position.set(0, -0.4, 3188);
    return m;
  }
}
