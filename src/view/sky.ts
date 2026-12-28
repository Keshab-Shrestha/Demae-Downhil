import * as THREE from 'three';
import { clamp, lerp, random, smooth } from '../core/util';
import { shared } from './kit';

/** A long strip of cumulus clouds. Red holds how brightly each puff is lit, alpha where the cloud is. */
function paintClouds() {
  const W = 4096, H = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const c = canvas.getContext('2d')!;
  const r = random(9);
  const puff = (x: number, y: number, R: number, tone: number) => {
    c.fillStyle = `rgb(${tone},${tone},${tone})`;
    for (const o of [0, -W, W]) { if (x + o < -R || x + o > W + R) continue; c.beginPath(); c.arc(x + o, y, R, 0, 7); c.fill(); }
  };
  const cloud = (x: number, base: number, wide: number, tall: number) => {
    const list: [number, number, number][] = [];
    const lumps = 16 + Math.round(wide / 24);
    for (let i = 0; i < lumps; i++) {
      const t = i / lumps, spread = wide * 0.5 * (1 - 0.68 * t);
      const px = x + (r() + r() - 1) * spread, py = base - t * tall * (0.75 + 0.25 * r());
      const R = lerp(wide * 0.17, wide * 0.085, t) * (0.7 + 0.6 * r());
      list.push([px, py, R]);
      for (let k = 0; k < 7; k++) { const a = Math.PI * (1 + r()), q = R * (0.35 + 0.3 * r()); list.push([px + Math.cos(a) * R * 0.88, py + Math.sin(a) * R * 0.88, q]); }
    }
    c.save();
    c.beginPath(); c.rect(-W, 0, W * 3, base + 6); c.clip();
    // Same puffs four times, each smaller and nudged towards the sun, gives flat painted tones.
    [[96, 0, 1], [150, 0.13, 0.93], [205, 0.27, 0.82], [255, 0.42, 0.64]].forEach(([tone, shift, size]) => { for (const [px, py, R] of list) puff(px - R * shift * 0.55, py - R * shift, R * size, tone); });
    c.restore();
  };
  for (let i = 0; i < 46; i++) cloud(r() * W, 985 + r() * 25, 90 + r() * 150, 40 + r() * 90);
  for (let i = 0; i < 15; i++) cloud((i + 0.2 + r() * 0.6) * (W / 15), 960 + r() * 40, 230 + r() * 260, 260 + r() * 380);
  for (let i = 0; i < 24; i++) cloud(r() * W, 320 + r() * 420, 50 + r() * 110, 18 + r() * 40);
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

const COLOR = (h: string) => new THREE.Color(h);
interface Mood { at: number; top: THREE.Color; mid: THREE.Color; low: THREE.Color; lit: THREE.Color; shade: THREE.Color; sun: THREE.Color; power: number; sky: THREE.Color; ground: THREE.Color; ambient: number }
const mood = (at: number, top: string, mid: string, low: string, lit: string, shade: string, sun: string, power: number, sky: string, ground: string, ambient: number): Mood =>
  ({ at, top: COLOR(top), mid: COLOR(mid), low: COLOR(low), lit: COLOR(lit), shade: COLOR(shade), sun: COLOR(sun), power, sky: COLOR(sky), ground: COLOR(ground), ambient });
const NIGHT = ['#0b1436', '#1a2b5c', '#33508a', '#6f86bd', '#23356a', '#8fb0ff', 0.75, '#5b74b8', '#2b3560', 1.35] as const;
const DAY = ['#1558c0', '#3f97e8', '#b9e4f7', '#ffffff', '#8fb6e2', '#fff0d2', 3.0, '#a9c8ff', '#8fa06a', 1.55] as const;
const MOODS: Mood[] = [
  mood(0, ...NIGHT), mood(0.17, ...NIGHT), mood(0.23, '#3a5aa8', '#e6a08c', '#ffd9a0', '#ffe3c4', '#8a7fb4', '#ffc890', 2.1, '#a7a6d8', '#8c7a68', 1.3), mood(0.31, ...DAY), mood(0.6, ...DAY),
  mood(0.69, '#2c4a9c', '#f08a5a', '#ffd27a', '#ffd7a2', '#a06a96', '#ff9a50', 2.6, '#a58fcc', '#8a6a58', 1.25), mood(0.75, '#1f2c6e', '#8a5a94', '#f59a72', '#e89a9a', '#54447e', '#ff8a5a', 1.2, '#7d78bd', '#4c4468', 1.25), mood(0.82, ...NIGHT), mood(1, ...NIGHT),
];

export class Sky {
  readonly mesh: THREE.Mesh;
  readonly sun = new THREE.DirectionalLight(0xffffff, 3);
  readonly fill = new THREE.HemisphereLight(0xffffff, 0xffffff, 1.5);
  readonly toSun = new THREE.Vector3(0.5, 0.7, 0.3);
  readonly horizon = new THREE.Color();
  night = 0;
  readonly uniforms = {
    uClouds: { value: paintClouds() }, uTop: { value: new THREE.Color() }, uMid: { value: new THREE.Color() }, uLow: { value: new THREE.Color() }, uLit: { value: new THREE.Color() }, uShade: { value: new THREE.Color() },
    uSunDir: { value: new THREE.Vector3() }, uSunColor: { value: new THREE.Color() }, uRain: { value: 0 }, uTime: shared.uTime, uNight: shared.uNight,
  };
  /** Shared by the sky itself and by everything that mirrors it. */
  static readonly GLSL = /* glsl */`
    uniform sampler2D uClouds;uniform vec3 uTop,uMid,uLow,uLit,uShade,uSunDir,uSunColor;uniform float uRain,uTime,uNight;
    float sh(vec2 p){p=fract(p*vec2(233.34,851.73));p+=dot(p,p+23.45);return fract(p.x*p.y);}
    float sn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(sh(i),sh(i+vec2(1,0)),f.x),mix(sh(i+vec2(0,1)),sh(i+vec2(1,1)),f.x),f.y);}
    vec3 skyColor(vec3 d,float blur){
      float e=d.y;vec3 c=mix(uLow,uMid,smoothstep(-.02,.22,e));c=mix(c,uTop,smoothstep(.16,.75,e));
      float toward=max(dot(d,uSunDir),0.);c+=uSunColor*(pow(toward,7.)*.16+pow(toward,60.)*.22)*(1.-uNight*.8);
      if(e>.05){vec2 q=d.xz/(e+.12);float wisp=sn(q*vec2(1.1,3.4)+uTime*.004)*.6+sn(q*vec2(3.,9.)+7.)*.4;c=mix(c,uLit,smoothstep(.52,.86,wisp)*.42*smoothstep(.12,.5,e)*(1.-uNight*.7));}
      float a=atan(d.x,-d.z)/6.28318+uTime*.00016;vec2 uv=vec2(a,clamp((e+.015)/.70,0.,1.));
      vec4 t=textureLod(uClouds,uv,blur);float on=smoothstep(.35,.65,t.a)*step(-.015,e);
      vec3 cl=mix(uShade,uLit,smoothstep(.36,.95,t.r));cl=mix(cl,mix(uLow,uShade,.35),(1.-smoothstep(0.,.13,e))*.5);
      cl+=uSunColor*pow(toward,5.)*.14*(1.-uNight);c=mix(c,cl,on);
      vec3 grey=mix(vec3(.60,.67,.75),vec3(.42,.49,.60),smoothstep(0.,.6,e))*(1.-uNight*.8);grey*=.92+.14*sn(d.xz/(abs(e)+.25)*2.+uTime*.02);return mix(c,grey,uRain*.86);
    }`;

  constructor(scene: THREE.Scene) {
    const material = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, depthTest: true, uniforms: this.uniforms,
      vertexShader: 'varying vec3 vDir;void main(){vDir=position;vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.);gl_Position=p.xyww;}',
      fragmentShader: /* glsl */`varying vec3 vDir;${Sky.GLSL}
        void main(){vec3 d=normalize(vDir);vec3 c=skyColor(d,0.);float m=dot(d,uSunDir);
          vec4 t=textureLod(uClouds,vec2(atan(d.x,-d.z)/6.28318+uTime*.00016,clamp((d.y+.015)/.70,0.,1.)),0.);float open=(1.-smoothstep(.35,.65,t.a))*(1.-uRain);
          c=mix(c,mix(vec3(1.,.97,.88),vec3(.95,.97,1.),uNight)*1.12,smoothstep(.99935,.99955,m)*open);
          vec2 g=vec2(atan(d.x,-d.z)*90.,d.y*150.);float s=sh(floor(g));vec2 f=fract(g)-.5;c+=uNight*open*step(.985,s)*smoothstep(.2,.0,length(f))*(.6+.4*sin(uTime*2.+s*90.))*smoothstep(.03,.25,d.y);
          gl_FragColor=vec4(c,1.);
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 32), material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -10;
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.normalBias = 0.12;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.intensity = 0.92;
    Object.assign(this.sun.shadow.camera, { left: -62, right: 62, top: 62, bottom: -62, near: 1, far: 420 });
    scene.add(this.mesh, this.sun, this.sun.target, this.fill);
    scene.fog = new THREE.FogExp2(0xffffff, 0.0011);
  }

  update(clock: number, rain: number, scene: THREE.Scene, at: THREE.Vector3) {
    let i = 1;
    while (i < MOODS.length - 1 && MOODS[i].at < clock) i++;
    const a = MOODS[i - 1], b = MOODS[i], t = smooth(a.at, b.at, clock), u = this.uniforms;
    u.uTop.value.lerpColors(a.top, b.top, t); u.uMid.value.lerpColors(a.mid, b.mid, t); u.uLow.value.lerpColors(a.low, b.low, t);
    u.uLit.value.lerpColors(a.lit, b.lit, t); u.uShade.value.lerpColors(a.shade, b.shade, t); u.uSunColor.value.lerpColors(a.sun, b.sun, t);
    u.uRain.value = rain;
    this.night = Math.max(smooth(0.71, 0.8, clock), 1 - smooth(0.19, 0.27, clock));
    shared.uNight.value = clamp(this.night + rain * 0.25, 0, 1);
    // The sun swings from the hills round to the sea. At night the moon takes its place.
    const day = this.night < 0.5, k = day ? clamp((clock - 0.2) / 0.55, 0, 1) : ((clock + 0.25) % 1) / 0.5;
    const lift = Math.max(Math.sin(k * Math.PI), 0.0) * (day ? 0.95 : 0.7) + 0.17, turn = lerp(1.9, -1.5, k);
    this.toSun.set(Math.sin(turn) * Math.cos(lift), Math.sin(lift), Math.cos(turn) * Math.cos(lift) * 0.8).normalize();
    u.uSunDir.value.copy(this.toSun);
    this.sun.color.copy(u.uSunColor.value);
    this.sun.intensity = lerp(a.power, b.power, t) * (1 - 0.72 * rain);
    this.fill.color.lerpColors(a.sky, b.sky, t); this.fill.groundColor.lerpColors(a.ground, b.ground, t);
    this.fill.intensity = lerp(a.ambient, b.ambient, t) * (1 + 0.25 * rain);
    // Move the shadow window in whole texels so shadow edges do not crawl.
    const step = 124 / 2048 * 4;
    this.sun.target.position.set(Math.round(at.x / step) * step, Math.round(at.y / step) * step, Math.round(at.z / step) * step);
    this.sun.position.copy(this.sun.target.position).addScaledVector(this.toSun, 210);
    this.horizon.lerpColors(u.uLow.value, u.uMid.value, 0.35);
    if (rain) this.horizon.lerp(new THREE.Color(0.6, 0.67, 0.75).multiplyScalar(1 - this.night * 0.8), rain * 0.86);
    const fog = scene.fog as THREE.FogExp2;
    fog.color.copy(this.horizon);
    fog.density = lerp(0.00085, 0.0036, rain * rain);
    shared.uWind.value = 1 + rain * 1.4;
  }
}
