import * as THREE from 'three';
import { shared } from './kit';
import { Sky } from './sky';

const VERT = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
const quad = (fragment: string, uniforms: Record<string, THREE.IUniform>) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: `varying vec2 vUv;${fragment}`, uniforms, depthTest: false, depthWrite: false });

/** Everything that happens to the picture after the town is drawn: mirrors in puddles, glow, speed blur, colour. */
export class Post {
  high = true;
  speed = 0;
  flash = 0;
  private readonly screen = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  private readonly flat = new THREE.Scene();
  private readonly eye = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly scene: THREE.WebGLRenderTarget;
  private readonly mixed: THREE.WebGLRenderTarget;
  private readonly glow: THREE.WebGLRenderTarget[] = [];
  private readonly copy = quad('uniform sampler2D uMap;void main(){gl_FragColor=texture2D(uMap,vUv);}', { uMap: { value: null } });
  private readonly bright = quad('uniform sampler2D uMap;void main(){vec3 c=min(texture2D(uMap,vUv).rgb,vec3(4.));float l=max(c.r,max(c.g,c.b));gl_FragColor=vec4(c*smoothstep(.92,1.5,l),1.);}', { uMap: { value: null } });
  private readonly blur = quad('uniform sampler2D uMap;uniform vec2 uStep;void main(){vec3 c=texture2D(uMap,vUv).rgb*.227;c+=(texture2D(uMap,vUv+uStep*1.38).rgb+texture2D(uMap,vUv-uStep*1.38).rgb)*.316;c+=(texture2D(uMap,vUv+uStep*3.23).rgb+texture2D(uMap,vUv-uStep*3.23).rgb)*.0703;gl_FragColor=vec4(c,1.);}', { uMap: { value: null }, uStep: { value: new THREE.Vector2() } });
  private readonly final = quad(/* glsl */`uniform sampler2D uMap,uG0,uG1;uniform float uSpeed,uTime,uFlash,uAspect,uNight;
    float r(vec2 p){p=fract(p*vec2(233.34,851.73));p+=dot(p,p+23.45);return fract(p.x*p.y);}
    void main(){vec2 mid=vec2(.5,.52),d=vUv-mid;float edge=smoothstep(.16,.62,length(d*vec2(uAspect*.62,1.)));vec3 c=vec3(0.);float amount=uSpeed*edge*.085;
      if(amount>.0008){float j=r(gl_FragCoord.xy);for(int i=0;i<9;i++)c+=texture2D(uMap,vUv-d*amount*(float(i)+j)/9.).rgb;c/=9.;}else c=texture2D(uMap,vUv).rgb;
      c+=texture2D(uG0,vUv).rgb*.32+texture2D(uG1,vUv).rgb*.42;
      float a=atan(d.y,d.x*uAspect),ray=r(vec2(floor(a*46.),floor(uTime*14.)));c+=smoothstep(.955,1.,ray)*smoothstep(.42,.75,length(d*vec2(uAspect*.62,1.)))*max(uSpeed-.55,0.)*.35;
      // Film curve: bright whites stay clean, shadows lean blue.
      c=c/(1.+max(c-vec3(.82),0.)*.75);float l=dot(c,vec3(.25,.6,.15));c=mix(vec3(l),c,1.14);c=mix(c*vec3(.96,.99,1.07),c*vec3(1.03,1.,.96),smoothstep(.05,.7,l));
      c*=1.-.24*pow(length(d*vec2(uAspect*.62,1.)),2.6);c+=uFlash*vec3(1.,.4,.25)*edge*.5;gl_FragColor=vec4(max(c,0.),1.);
      #include <colorspace_fragment>
    }`, { uMap: { value: null }, uG0: { value: null }, uG1: { value: null }, uSpeed: { value: 0 }, uTime: shared.uTime, uFlash: { value: 0 }, uAspect: { value: 1 }, uNight: shared.uNight });
  /** Uniforms for surfaces drawn over the finished scene that need to look back at it. */
  readonly mirror = { uScene: { value: null as THREE.Texture | null }, uDepth: { value: null as THREE.Texture | null }, uSize: { value: new THREE.Vector2() }, uProj: { value: new THREE.Matrix4() }, uUnproj: { value: new THREE.Matrix4() } };
  readonly wetScene = new THREE.Scene();

  constructor(private readonly renderer: THREE.WebGLRenderer) {
    const opt = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
    this.scene = new THREE.WebGLRenderTarget(4, 4, { ...opt, samples: 4 });
    this.scene.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
    this.mixed = new THREE.WebGLRenderTarget(4, 4, { ...opt, depthBuffer: false });
    for (let i = 0; i < 4; i++) this.glow.push(new THREE.WebGLRenderTarget(4, 4, { ...opt, depthBuffer: false }));
    this.screen.frustumCulled = false;
    this.flat.add(this.screen);
  }
  resize(w: number, h: number) {
    const k = this.renderer.getPixelRatio(), W = Math.round(w * k), H = Math.round(h * k);
    this.scene.setSize(W, H);
    this.mixed.setSize(W, H);
    this.glow.forEach((g, i) => { const d = i < 2 ? 4 : 12; g.setSize(Math.ceil(W / d), Math.ceil(H / d)); });
    this.mirror.uSize.value.set(W, H);
    this.final.uniforms.uAspect.value = w / h;
  }
  private pass(m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null) {
    this.screen.material = m;
    this.renderer.setRenderTarget(to);
    this.renderer.render(this.flat, this.eye);
  }
  render(scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
    const r = this.renderer;
    r.autoClear = true;
    r.setRenderTarget(this.scene);
    r.render(scene, camera);
    this.copy.uniforms.uMap.value = this.scene.texture;
    this.pass(this.copy, this.mixed);
    this.mirror.uScene.value = this.scene.texture;
    this.mirror.uDepth.value = this.scene.depthTexture;
    this.mirror.uProj.value.copy(camera.projectionMatrix);
    this.mirror.uUnproj.value.copy(camera.projectionMatrixInverse);
    r.autoClear = false;
    r.setRenderTarget(this.mixed);
    r.render(this.wetScene, camera);
    r.autoClear = true;
    const [a, b, c, d] = this.glow;
    if (this.high) {
      this.bright.uniforms.uMap.value = this.mixed.texture;
      this.pass(this.bright, a);
      const soften = (from: THREE.WebGLRenderTarget, to: THREE.WebGLRenderTarget, x: number, y: number) => { this.blur.uniforms.uMap.value = from.texture; this.blur.uniforms.uStep.value.set(x / from.width, y / from.height); this.pass(this.blur, to); };
      soften(a, b, 1, 0); soften(b, a, 0, 1); soften(a, c, 1, 0); soften(c, d, 0, 1); soften(d, c, 1.6, 0); soften(c, d, 0, 1.6);
    }
    const u = this.final.uniforms;
    u.uMap.value = this.mixed.texture; u.uG0.value = a.texture; u.uG1.value = d.texture;
    u.uSpeed.value = this.high ? this.speed : 0;
    u.uFlash.value = this.flash;
    this.pass(this.final, null);
  }
}

/** Puddles. They trace the finished picture for what stands above them and fall back to the sky. */
export function puddleMaterial(post: Post, sky: Sky) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, depthTest: false, uniforms: { ...sky.uniforms, ...post.mirror, uWet: shared.uWet, uFogK: { value: 0.001 } },
    vertexShader: 'attribute vec3 aSpot;varying vec3 vSpot,vWorld,vView;void main(){vSpot=aSpot;vec4 w=modelMatrix*vec4(position,1.);vWorld=w.xyz;vec4 v=viewMatrix*w;vView=v.xyz;gl_Position=projectionMatrix*v;}',
    fragmentShader: /* glsl */`varying vec3 vSpot,vWorld,vView;uniform sampler2D uScene;uniform highp sampler2D uDepth;uniform vec2 uSize;uniform mat4 uProj,uUnproj;uniform float uWet,uFogK;${Sky.GLSL}
      float viewZ(vec2 uv){vec4 p=uUnproj*vec4(uv*2.-1.,texture2D(uDepth,uv).r*2.-1.,1.);return p.z/p.w;}
      void main(){vec2 uv=gl_FragCoord.xy/uSize;if(viewZ(uv)>vView.z+.12+.004*-vView.z)discard;
        float rim=length(vSpot.xy)+(sn(vWorld.xz*1.1+vSpot.z*40.)-.5)*.62+(sn(vWorld.xz*3.4)-.5)*.16,on=smoothstep(.80+.2*uWet,.74+.2*uWet,rim);if(on<.01)discard;
        float t=uTime*3.,drop=uRain*.022;vec2 rip=vec2(sn(vWorld.xz*2.2+t*.6)-.5,sn(vWorld.xz*2.2+9.-t*.6)-.5)*(.008+drop)/(1.+.05*-vView.z);
        vec3 n=normalize(vec3(rip.x,1.,rip.y)),eye=normalize(vWorld-cameraPosition),b=reflect(eye,n);b.y=max(b.y,.02);vec3 c=skyColor(normalize(b),1.);
        vec3 dir=normalize((viewMatrix*vec4(b,0.)).xyz),p=vView;float step_=.14+.012*-vView.z;bool hit=false;vec2 at=uv;
        for(int i=0;i<56;i++){p+=dir*step_;step_*=1.07;vec4 q=uProj*vec4(p,1.);if(q.w<=0.)break;at=q.xy/q.w*.5+.5;if(at.x<0.||at.x>1.||at.y<0.||at.y>1.)break;float z=viewZ(at);if(p.z<z&&z-p.z<step_*1.6+.35){hit=true;break;}}
        if(hit){vec3 lo=p-dir*step_/1.07,hi=p;for(int i=0;i<5;i++){vec3 m=(lo+hi)*.5;vec4 q=uProj*vec4(m,1.);at=q.xy/q.w*.5+.5;if(m.z<viewZ(at))hi=m;else lo=m;}vec2 e=smoothstep(vec2(0.),vec2(.06),at)*smoothstep(vec2(0.),vec2(.06),1.-at);c=mix(c,texture2D(uScene,at).rgb,e.x*e.y);}
        float f=mix(.42,.95,pow(1.-max(-eye.y,0.),1.6));vec3 bed=texture2D(uScene,uv).rgb*.42;gl_FragColor=vec4(mix(bed,c*.94,f),on);}`,
  });
}
