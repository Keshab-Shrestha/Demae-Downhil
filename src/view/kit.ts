import * as THREE from 'three';

/** Values every painted surface shares. */
export const shared = {
  uTime: { value: 0 }, uNight: { value: 0 }, uWet: { value: 0 }, uWind: { value: 1 }, uLamp: { value: new THREE.Vector4() },
};

/** Surface patterns, drawn in the shader so one material covers the whole town. */
export const K = { plain: 0, tiles: 1, boards: 2, plaster: 3, glass: 4, paper: 5, stone: 6, glow: 7, cloth: 8, ribbed: 9, leafy: 10, thatch: 11, lamp: 12 } as const;

const PATTERN = /* glsl */`
float h1(float n){return fract(sin(n*91.7)*43758.5);}
float h2(vec2 p){p=fract(p*vec2(233.34,851.73));p+=dot(p,p+23.45);return fract(p.x*p.y);}
float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
void paint(float kind,vec2 uv,inout vec3 c,inout vec3 glow){
  int k=int(kind+.5);
  // Fade fine lines with distance so they never shimmer.
  float px=max(fwidth(uv.x),fwidth(uv.y)),fine=1.-smoothstep(.05,.22,px);
  if(k==1){float u=fract(uv.x/.34),v=fract(uv.y/.42);float ridge=smoothstep(.5,.12,abs(u-.5));c*=mix(1.,mix(.62,1.16,ridge)*mix(.66,1.,smoothstep(0.,.2,v)),fine);c*=.93+.14*n2(uv*.9);}
  else if(k==2){float b=uv.x/.19;float g=smoothstep(.0,.09,fract(b))*smoothstep(1.,.91,fract(b));c*=mix(1.,mix(.6,1.,g)*(.9+.2*h1(floor(b))),fine);c*=.94+.1*n2(vec2(uv.x*5.,uv.y*.6));}
  else if(k==3){c*=.94+.1*n2(uv*.8);c*=mix(.86,1.,smoothstep(0.,.9,uv.y+.25*n2(uv*2.)));}
  else if(k==4){vec2 id=floor(uv),f=fract(uv);vec2 e=vec2(.07,.05);float frame=step(e.x,f.x)*step(f.x,1.-e.x)*step(e.y,f.y)*step(f.y,1.-e.y)*step(.022,abs(f.x-.5));
    vec3 sky=mix(vec3(.24,.36,.48),vec3(.62,.80,.90),smoothstep(.1,.95,f.y+.28*f.x));sky+=.14*step(.0,sin((f.x+f.y)*7.+id.x))*step(.35,f.y);
    float lit=step(.45,h2(id+3.7));glow+=frame*lit*uNight*mix(vec3(1.,.68,.32),vec3(1.,.86,.6),h2(id+9.))*(.75+.25*f.y);c=mix(c,sky*(1.-.72*uNight*(1.-lit)),frame);}
  else if(k==5){vec2 f=fract(uv);float g=smoothstep(.03,.05,min(min(f.x,1.-f.x),min(f.y,1.-f.y)));vec3 paper=vec3(.98,.95,.86);c=mix(c,paper,g);glow+=g*uNight*vec3(1.,.74,.42)*.85;}
  else if(k==6){vec2 q=uv/vec2(.62,.4);q.x+=.5*mod(floor(q.y),2.);vec2 f=fract(q);float j=smoothstep(0.,.1,min(min(f.x,1.-f.x)*1.5,min(f.y,1.-f.y)));c*=mix(1.,mix(.66,.9+.24*h2(floor(q)),j),fine);}
  else if(k==7){glow+=c*(.12+.95*uNight);}
  else if(k==8){c*=.95+.09*sin(uv.x*9.);}
  else if(k==9){c*=mix(1.,.86+.2*smoothstep(-.6,.6,sin(uv.x*25.)),fine);c*=.95+.09*n2(uv*.7);}
  else if(k==10){float n=n2(uv*3.2)*.6+n2(uv*8.)*.4;c*=mix(.74,1.24,smoothstep(.3,.7,n));}
  else if(k==11){c*=mix(1.,.82+.3*h2(vec2(floor(uv.x/.05),floor(uv.y/.35))),fine);c*=.88+.12*smoothstep(0.,.25,fract(uv.y/.7));}
  else if(k==12){glow+=c*(.25+1.5*uNight);}
}`;

const ramp = new THREE.DataTexture(new Uint8Array([70, 150, 236, 255]), 4, 1, THREE.RedFormat);
ramp.minFilter = ramp.magFilter = THREE.NearestFilter;
ramp.needsUpdate = true;
export const toonRamp = ramp;

/** A cel-shaded material that reads its colour and pattern from the geometry. */
export function kitMaterial(options: { walk?: boolean; sway?: boolean } = {}) {
  const m = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: ramp, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute vec3 aUv;varying vec3 vPaint;uniform float uTime;
      ${options.walk ? 'attribute float aLimb;attribute vec4 aLife;' : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      vPaint=aUv;
      ${options.walk ? `float gait=sin(aLife.x)*aLife.y;float pivot=abs(aLimb)>1.5?1.22:.78;float swing=gait*sign(aLimb)*(abs(aLimb)>1.5?-.6:.75)*step(.5,abs(aLimb));
        float cs=cos(swing),sn=sin(swing);float yy=transformed.y-pivot;if(abs(aLimb)>.5){transformed.y=pivot+yy*cs-transformed.z*sn;transformed.z=yy*sn+transformed.z*cs;}
        transformed.y+=abs(cos(aLife.x))*.035*aLife.y+aLife.z;` : ''}
      ${options.sway ? 'if(aUv.z>7.5&&aUv.z<8.5){float k=clamp(1.-aUv.y,0.,1.);transformed.z+=sin(uTime*2.4+position.x*1.7+position.z*.9)*.09*k;transformed.x+=sin(uTime*1.7+position.z)*.03*k;}' : ''}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vPaint;uniform float uNight,uTime,uWet;${PATTERN}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      vec3 kitGlow=vec3(0.);paint(vPaint.z,vPaint.xy,diffuseColor.rgb,kitGlow);diffuseColor.rgb*=1.-.16*uWet;`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=kitGlow;');
  };
  m.customProgramCacheKey = () => `kit${options.walk ? 'w' : ''}${options.sway ? 's' : ''}`;
  return m;
}

type V3 = [number, number, number];
const scratch = new THREE.Color();

/** Collects painted shapes into one geometry. */
export class Kit {
  private pos: number[] = [];
  private nor: number[] = [];
  private col: number[] = [];
  private uvs: number[] = [];
  private limbs: number[] = [];
  private index: number[] = [];
  private kind: number = K.plain;
  private c = new THREE.Color(1, 1, 1);
  private m = new THREE.Matrix4();
  private n = new THREE.Matrix3();
  private readonly v = new THREE.Vector3();
  limb = 0;

  use(kind: number, color: THREE.ColorRepresentation, shade = 1) { this.kind = kind; this.c.copy(scratch.set(color)).multiplyScalar(shade); return this; }
  at(x: number, y: number, z: number, ry = 0, rx = 0, rz = 0, scale = 1) {
    this.m.compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(scale, scale, scale));
    this.n.getNormalMatrix(this.m);
    return this;
  }
  matrix(m: THREE.Matrix4) { this.m.copy(m); this.n.getNormalMatrix(m); return this; }
  private point(p: V3, normal: V3, u: number, v: number) {
    this.v.set(...p).applyMatrix4(this.m);
    this.pos.push(this.v.x, this.v.y, this.v.z);
    this.v.set(...normal).applyMatrix3(this.n).normalize();
    this.nor.push(this.v.x, this.v.y, this.v.z);
    this.col.push(this.c.r, this.c.g, this.c.b);
    this.uvs.push(u, v, this.kind);
    this.limbs.push(this.limb);
    return this.pos.length / 3 - 1;
  }
  /** Four corners, anticlockwise from outside. `uv` gives the pattern size; by default it is in metres. */
  quad(a: V3, b: V3, c: V3, d: V3, uv?: [number, number, number, number]) {
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    const n: V3 = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    const [u0, v0, u1, v1] = uv ?? [0, 0, Math.hypot(...(e1 as V3)), Math.hypot(...(e2 as V3))];
    const i = this.point(a, n, u0, v0);
    this.point(b, n, u1, v0); this.point(c, n, u1, v1); this.point(d, n, u0, v1);
    this.index.push(i, i + 1, i + 2, i, i + 2, i + 3);
    return this;
  }
  tri(a: V3, b: V3, c: V3) {
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n: V3 = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    const i = this.point(a, n, 0, 0);
    this.point(b, n, Math.hypot(...(e1 as V3)), 0); this.point(c, n, Math.hypot(...(e1 as V3)) / 2, 1);
    this.index.push(i, i + 1, i + 2);
    return this;
  }
  /** A box standing on y. Leaves out the bottom. */
  box(w: number, h: number, d: number, x = 0, y = 0, z = 0) {
    const [a, b, e, f, g, i] = [x - w / 2, x + w / 2, y, y + h, z - d / 2, z + d / 2];
    this.quad([a, e, i], [b, e, i], [b, f, i], [a, f, i]);
    this.quad([b, e, g], [a, e, g], [a, f, g], [b, f, g]);
    this.quad([b, e, i], [b, e, g], [b, f, g], [b, f, i]);
    this.quad([a, e, g], [a, e, i], [a, f, i], [a, f, g]);
    return this.quad([a, f, i], [b, f, i], [b, f, g], [a, f, g]);
  }
  /** A round post along any line, thinner at the end if asked. */
  rod(from: V3, to: V3, r0: number, r1 = r0, sides = 8, cap = true) {
    const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to), axis = b.clone().sub(a);
    const length = axis.length(), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis.normalize());
    const ring = (o: THREE.Vector3, r: number, t: number) => { const p = new THREE.Vector3(Math.cos(t) * r, 0, Math.sin(t) * r).applyQuaternion(q).add(o); return p.toArray() as V3; };
    const start = this.pos.length / 3;
    for (let i = 0; i <= sides; i++) {
      const t = (i / sides) * Math.PI * 2, n = new THREE.Vector3(Math.cos(t), 0, Math.sin(t)).applyQuaternion(q).toArray() as V3;
      this.point(ring(a, r0, t), n, (i / sides) * r0 * 6.28, 0);
      this.point(ring(b, r1, t), n, (i / sides) * r0 * 6.28, length);
    }
    for (let i = 0; i < sides; i++) { const k = start + i * 2; this.index.push(k, k + 1, k + 3, k, k + 3, k + 2); }
    if (cap) for (const [o, r, s] of [[a, r0, -1], [b, r1, 1]] as const) {
      const n = axis.clone().multiplyScalar(s).toArray() as V3, c = this.point(o.toArray() as V3, n, 0, 0);
      for (let i = 0; i <= sides; i++) this.point(ring(o, r, (i / sides) * Math.PI * 2 * -s), n, 0, 0);
      for (let i = 1; i <= sides; i++) this.index.push(c, c + i, c + i + 1);
    }
    return this;
  }
  /** An egg shape. */
  ball(x: number, y: number, z: number, rx: number, ry = rx, rz = rx, detail = 10) {
    const start = this.pos.length / 3, rows = Math.max(4, Math.round(detail * 0.7));
    for (let j = 0; j <= rows; j++) for (let i = 0; i <= detail; i++) {
      const a = (j / rows) * Math.PI, b = (i / detail) * Math.PI * 2;
      const n: V3 = [Math.sin(a) * Math.cos(b), Math.cos(a), Math.sin(a) * Math.sin(b)];
      this.point([x + n[0] * rx, y + n[1] * ry, z + n[2] * rz], [n[0] / rx, n[1] / ry, n[2] / rz], (b * rx), (a * ry));
    }
    for (let j = 0; j < rows; j++) for (let i = 0; i < detail; i++) { const k = start + j * (detail + 1) + i; this.index.push(k, k + 1, k + detail + 1, k + 1, k + detail + 2, k + detail + 1); }
    return this;
  }
  /** Copies another geometry in, painted with the current colour. */
  add(g: THREE.BufferGeometry) {
    const p = g.attributes.position, n = g.attributes.normal, start = this.pos.length / 3;
    for (let i = 0; i < p.count; i++) this.point([p.getX(i), p.getY(i), p.getZ(i)], [n.getX(i), n.getY(i), n.getZ(i)], p.getX(i), p.getY(i));
    if (g.index) for (let i = 0; i < g.index.count; i++) this.index.push(start + g.index.getX(i)); else for (let i = 0; i < p.count; i++) this.index.push(start + i);
    return this;
  }
  get empty() { return !this.index.length; }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('aUv', new THREE.Float32BufferAttribute(this.uvs, 3));
    if (this.limbs.some((l) => l)) g.setAttribute('aLimb', new THREE.Float32BufferAttribute(this.limbs, 1));
    g.setIndex(this.index);
    g.computeBoundingSphere();
    return g;
  }
}

/** A dark shell around a shape, for the drawn outline of an anime cel. */
export function outline(geometry: THREE.BufferGeometry, width = 0.012) {
  const m = new THREE.MeshBasicMaterial({ color: 0x1b2233, side: THREE.BackSide });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `vec3 transformed=position+normal*${width.toFixed(4)};`);
  };
  m.customProgramCacheKey = () => `outline${width}`;
  return new THREE.Mesh(geometry, m);
}
