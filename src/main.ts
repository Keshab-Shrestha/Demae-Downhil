import * as THREE from 'three';
import './style.css';
import { Sound } from './audio';
import type { Input } from './core/bike';
import { Game, readSave, type GameEvent } from './core/game';
import { Town } from './core/town';
import { CAR } from './core/traffic';
import { clamp, turn } from './core/util';
import { Keyboard } from './input';
import { Crowd, Rider } from './view/actors';
import { Effects, Markers } from './view/effects';
import { Hud, Panel, yen } from './view/hud';
import { shared } from './view/kit';
import { Land } from './view/land';
import { Maps } from './view/maps';
import { Plants } from './view/plants';
import { Post, puddleMaterial } from './view/post';
import { Townscape } from './view/props';
import { Sky } from './view/sky';

const STORE = 'demae-downhill';
const stored = (key: string) => { try { return localStorage.getItem(key); } catch { return null; } };
const store = (key: string, value: string) => { try { localStorage.setItem(key, value); } catch { /* play on without saving */ } };

function begin() {
  const canvas = document.querySelector<HTMLCanvasElement>('#view')!;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.info.autoReset = false;

  const town = new Town();
  let game = new Game(town, readSave(stored(STORE)));
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(60, 1, 0.25, 9000);
  const sky = new Sky(scene), land = new Land(town, sky), scape = new Townscape(town), plants = new Plants(town), crowd = new Crowd(town, game), effects = new Effects(town), markers = new Markers(town);
  const rider = new Rider(), rival = new Rider(true), post = new Post(renderer);
  scene.add(land.group, scape.group, plants.group, crowd.group, effects.group, markers.group, rider.group, rival.group);
  post.wetScene.add(puddles());
  const maps = new Maps(town, document.querySelector<HTMLCanvasElement>('#mini')!), hud = new Hud(maps), keys = new Keyboard(), sound = new Sound();

  function puddles() {
    const pos: number[] = [], spot: number[] = [];
    for (const p of town.puddles) for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) for (const [a, b] of [[0, 0], [1, 1], [1, 0], [0, 0], [0, 1], [1, 1]]) {
      const u = ((i + a) / 6) * 2.4 - 1.2, v = ((j + b) / 6) * 2.4 - 1.2, along = v * p.r * p.stretch, across = u * p.r;
      const x = p.x + Math.cos(p.rot) * across + Math.sin(p.rot) * along, z = p.z + Math.sin(p.rot) * across - Math.cos(p.rot) * along;
      pos.push(x, town.roads.ground(x, z) + 0.05, z); spot.push(u, v, p.r);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aSpot', new THREE.Float32BufferAttribute(spot, 3));
    const m = new THREE.Mesh(g, puddleMaterial(post, sky));
    (m.material as THREE.ShaderMaterial).side = THREE.DoubleSide;
    m.frustumCulled = false;
    return m;
  }

  // ---- picture quality ----
  let wish = stored(`${STORE}-picture`) ?? 'auto', quality = 1, slow = 0;
  function applyQuality() {
    const low = quality < 0.5;
    renderer.setPixelRatio(Math.min(devicePixelRatio, low ? 1 : quality < 0.9 ? 1.25 : 1.75));
    post.high = !low;
    sky.sun.castShadow = !low;
    resize();
  }
  function resize() { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); post.resize(innerWidth, innerHeight); }
  addEventListener('resize', resize);
  quality = wish === 'low' ? 0.3 : 1;
  applyQuality();

  // ---- state ----
  type State = 'title' | 'riding' | 'paused' | 'map' | 'shop' | 'over';
  let state: State = 'title', saveIn = 5, autopilot: ((g: Game, dt: number) => Input) | null = null, look: ((c: THREE.PerspectiveCamera) => void) | null = null, frozen = false;
  const palette = new Map<string, string>();
  const paletteOf = (id: string) => { const ids = [...new Set(game.tower.trays)]; return ids.indexOf(id) % 2 === 0 ? '#a5271d' : '#2a1d1c'; };
  const keep = () => store(STORE, JSON.stringify(game.save));
  const panel = new Panel({
    play, end() { keep(); state = 'over'; panel.summary(game); hud.show(false); }, again() { game = new Game(town, readSave(JSON.stringify(game.save)), Math.floor(Math.random() * 1e6)); palette.clear(); eye.fresh = true; play(); },
    toggleSound: () => { const on = sound.toggle(); store(`${STORE}-sound`, on ? 'on' : 'off'); return on; }, setQuality(q) { wish = q; quality = q === 'low' ? 0.3 : 1; slow = 0; store(`${STORE}-picture`, q); applyQuality(); }, quality: () => wish, bought() { sound.play('deliver'); keep(); }, reset() {},
  }, maps);
  if (stored(`${STORE}-sound`) === 'off') sound.toggle();

  function play() { panel.close(); hud.show(true); keys.release(); keys.active = true; state = 'riding'; sound.start(); sound.hush(false); }
  function pauseWith(next: State, open: () => void) { if (state !== 'riding') return; state = next; keys.active = false; keys.release(); sound.hush(true); down.forEach((k) => stale.add(k)); open(); keep(); }
  const pause = () => pauseWith('paused', () => panel.paused(sound.on));

  // A key still held from riding must not press a button in the menu that just opened.
  const down = new Set<string>(), stale = new Set<string>();
  addEventListener('keydown', (e) => { if (stale.has(e.code)) { if (e.repeat) { e.preventDefault(); return; } stale.delete(e.code); } down.add(e.code); }, true);
  addEventListener('keyup', (e) => { down.delete(e.code); if (stale.delete(e.code)) e.preventDefault(); }, true);
  addEventListener('blur', () => { down.clear(); stale.clear(); });

  addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (state === 'map') { if ((e.code === 'KeyM' || e.code === 'Escape') && !e.repeat) play(); else panel.mapKey(e, game); return; }
    if (e.repeat) return;
    if (e.code === 'KeyP' || e.code === 'Escape') { if (state === 'riding') pause(); else if (state === 'paused' || state === 'shop') play(); return; }
    if (state !== 'riding') return;
    if (e.code === 'KeyE') { if (!game.act() && game.accept()) { sound.play('load'); hud.toast('Order accepted', `Pick up at ${game.jobs[game.jobs.length - 1].shop.name}`); } }
    else if (e.code === 'KeyQ') game.skip();
    else if (e.code === 'Tab') { e.preventDefault(); game.cycle(); maps.refresh(); }
    else if (e.code === 'KeyM') pauseWith('map', () => { maps.refresh(); maps.navigate(game, 1); panel.map(game); });
    else if (e.code === 'KeyR') { game.rescue(); eye.fresh = true; }
    else if (e.code === 'KeyX') game.quitRun();
    else if (e.code === 'KeyB') sound.play('bell');
    else if (e.code === 'KeyN') { const on = sound.toggle(); store(`${STORE}-sound`, on ? 'on' : 'off'); hud.toast(on ? 'Sound on' : 'Sound off'); }
  });
  addEventListener('blur', () => { keys.release(); if (!autopilot) pause(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) keep(); });

  // ---- camera ----
  const eye = { heading: 0, y: 0, roll: 0, shake: 0, fov: 60, back: 4.7, fresh: true };
  const v = new THREE.Vector3(), at = new THREE.Vector3(), forward = (h: number, out: THREE.Vector3) => out.set(Math.sin(h), 0, -Math.cos(h));
  function moveCamera(dt: number, time: number) {
    const b = game.bike;
    if (state === 'title') {
      // Circle the rider slowly while the title is up.
      const a = b.heading + Math.PI * 0.82 + Math.sin(time * 0.12) * 0.35;
      camera.fov = 42; camera.updateProjectionMatrix();
      at.set(b.x, b.y + 1.35, b.z);
      camera.position.set(b.x - Math.sin(a) * 5.4, b.y + 1.5, b.z + Math.cos(a) * 5.4);
      forward(a + Math.PI / 2, v); at.addScaledVector(v, -1.5);
      camera.up.set(0, 1, 0); camera.lookAt(at); eye.fresh = true;
      return;
    }
    const want = b.heading;
    if (eye.fresh) { eye.heading = want; eye.y = b.y; eye.roll = 0; eye.fresh = false; }
    eye.heading += turn(eye.heading, want) * Math.min(1, dt * (b.speed < 1 ? 2.5 : 4.6));
    const lift = b.height * 0.5; eye.y += (b.y - lift - eye.y) * Math.min(1, dt * 16);
    eye.roll += (rider.roll * 0.3 - eye.roll) * Math.min(1, dt * 5);
    eye.shake = Math.max(0, eye.shake - dt * 2.5);
    const fast = clamp((b.speed - 5) / 14, 0, 1);
    eye.fov += (62 + fast * 20 - eye.fov) * Math.min(1, dt * 3);
    const dir = forward(eye.heading, v).clone(), slope = clamp(b.slope, -0.25, 0.25);
    // Come closer when a wall, car or bus would block the view.
    let room = 4.9 - fast * 0.6;
    for (let q = 1.2; q <= room; q += 0.4) { const x = b.x - dir.x * q, z = b.z - dir.z * q, y = eye.y + 2 + q * slope; let hit = false; for (const c of town.colliders.near(x, z, 0.35)) { if (c.top < y || (c.prop && c.prop.kind !== 'van')) continue; const dx = x - c.x, dz = z - c.z, cs = Math.cos(c.rot), sn = Math.sin(c.rot); if (c.round) continue; if (Math.abs(dx * cs - dz * sn) < c.hw + 0.35 && Math.abs(dx * sn + dz * cs) < c.hd + 0.35) { hit = true; break; } } if (!hit) for (const c of game.traffic.cars) { const size = CAR[c.kind], dx = x - c.x, dz = z - c.z; if (Math.abs(dx * Math.sin(c.heading) - dz * Math.cos(c.heading)) < size.length / 2 + 0.2 && Math.abs(dx * Math.cos(c.heading) + dz * Math.sin(c.heading)) < size.width / 2 + 0.3) { hit = true; break; } } if (hit) { room = Math.max(1.6, q - 0.5); break; } }
    eye.back += (room - eye.back) * Math.min(1, dt * (room < eye.back ? 14 : 2.5));
    camera.position.set(b.x - dir.x * eye.back, eye.y + 2.55 + eye.back * slope, b.z - dir.z * eye.back);
    camera.position.y = Math.max(camera.position.y, town.height(camera.position.x, camera.position.z) + 0.7);
    const rough = b.spot?.road.kind === 'steps' && !b.airborne ? 0.018 * Math.min(b.speed / 10, 1.5) : 0, jolt = eye.shake * 0.13 + rough;
    camera.position.x += (Math.random() - 0.5) * jolt; camera.position.y += (Math.random() - 0.5) * jolt;
    at.set(b.x + dir.x * 9, eye.y + 1.05 - 9 * slope, b.z + dir.z * 9);
    camera.up.set(0, 1, 0); camera.lookAt(at); camera.rotateZ(-eye.roll);
    camera.fov = eye.fov; camera.updateProjectionMatrix();
  }

  function react(e: GameEvent) {
    const b = game.bike;
    switch (e.type) {
      case 'hop': case 'kerb': case 'bump': case 'offer': sound.play(e.type); if (e.type === 'bump') eye.shake = 0.4; break;
      case 'bell': sound.play('score'); break;
      case 'splash': sound.play('splash'); effects.splash(b.x, b.y, b.z, b.heading, b.speed); break;
      case 'land': sound.play('land', e.impact); eye.shake = Math.max(eye.shake, e.impact * 0.07); effects.dust(b.x, b.y, b.z, 1.5); break;
      case 'hit': sound.play('hit', e.force); eye.shake = Math.min(1.2, 0.4 + e.force * 0.1); post.flash = Math.min(1, e.force * 0.12); break;
      case 'score': sound.play('score'); hud.toast(e.label, `+${e.points}`); break;
      case 'stand': scape.refresh(e.prop); break;
      case 'topple': scape.refresh(e.prop); effects.dust(e.prop.x, e.prop.y + 0.3, e.prop.z, 2); break;
      case 'drop': {
        sound.play('drop'); hud.toast('Tray down!', `${game.tower.trays.length} left`);
        const m = rider.newTray(paletteOf(e.order) !== '#2a1d1c'), dir = forward(b.heading, new THREE.Vector3()).multiplyScalar(b.speed * 0.7);
        dir.x += Math.cos(b.heading) * Math.sign(game.tower.side) * 2.4; dir.z += Math.sin(b.heading) * Math.sign(game.tower.side) * 2.4; dir.y = 1.6;
        effects.drop(m, rider.top(at).clone(), dir); effects.sparks(at.x, at.y, at.z, ['#f2dfae', '#6fb04a', '#cbb089'], 14); break;
      }
      case 'loaded': sound.play('load'); hud.toast('Loaded', e.orders.map((o) => `${o.dish} for ${o.door.name}`).join(', ')); maps.refresh(); break;
      case 'delivered': { const o = e.order; sound.play(o.saved ? 'deliver' : 'miss'); if (o.saved) effects.sparks(o.door.ownerX, o.door.y + 1.4, o.door.ownerZ, ['#ffd23e', '#ffffff', '#ff8a5a'], 34); hud.toast(e.perfect ? 'Delivered!' : o.saved === o.trays ? 'Delivered late' : o.saved ? 'Delivered, some spilled' : 'Nothing left to serve', `${yen(o.earned + o.tip)}${e.perfect && game.streak > 1 ? `, ${game.streak} in a row` : ''}`); keep(); maps.refresh(); break; }
      case 'missed': sound.play('miss'); hud.toast('Order missed', e.order.door.name); maps.refresh(); break;
      case 'cat': sound.play('cat'); effects.sparks(b.x, b.y + 1, b.z, ['#ffd23e', '#fffaf0', '#e2492f'], 40); hud.toast('Lucky cat found!', `${e.found} of 24, ¥500`); keep(); break;
      case 'menu': pauseWith('shop', () => panel.cycle(game)); break;
      case 'cable': { const f = document.querySelector('#fade')!; f.classList.add('on'); setTimeout(() => f.classList.remove('on'), 420); eye.fresh = true; hud.toast(e.to.name, e.to.japanese); maps.refresh(); break; }
      case 'say': if (e.text === 'Go!') sound.play('go'); hud.toast(e.text, e.small); break;
      case 'finish': sound.play(e.reward ? 'win' : 'miss'); hud.toast(e.result, e.reward ? yen(e.reward) : ''); keep(); maps.refresh(); break;
      case 'coin': case 'train': break;
    }
  }

  let last = performance.now(), time = 0, count = 0;
  function frame(now: number) {
    requestAnimationFrame(frame);
    const real = (now - last) / 1000, dt = Math.min(real, 0.05);
    last = now;
    if (frozen) return;
    if (dt <= 0) return;
    const live = state === 'riding';
    if (live || state === 'title') time += dt;
    shared.uTime.value = time;
    const b = game.bike;
    if (live) {
      const input = autopilot ? autopilot(game, dt) : keys.read(), steps = Math.max(1, Math.ceil(dt * 120));
      const before = game.run ? Math.ceil(-game.run.time) : 0;
      for (let i = 0; i < steps; i++) game.step(dt / steps, input);
      if (game.run && game.run.time < 0 && Math.ceil(-game.run.time) !== before) sound.play('tick');
      for (const e of game.takeEvents()) react(e);
      if (b.slide > 0.4 && !b.airborne && Math.random() < dt * 45) effects.dust(b.x - Math.sin(b.heading) * 0.6, b.y, b.z + Math.cos(b.heading) * 0.6);
      maps.navigate(game, dt); maps.drawMini(game, dt); hud.update(game, paletteOf); sound.update(game, dt);
      if ((saveIn -= dt) < 0) { saveIn = 10; keep(); }
    }
    if (live || state === 'title') {
      const pedalling = live && !b.airborne && b.speed < 13.2 && (autopilot ? b.forwardForce > 0.15 : keys.read().pedal);
      rider.update({ ...pick(b), pedalling }, game.tower, game.save.paint, dt, time);
      const r = game.run?.rival; rival.group.visible = !!r;
      if (r) rival.update({ x: r.x, z: r.z, y: town.height(r.x, r.z), heading: r.heading, slope: 0, speed: r.speed, sideForce: 0, steer: 0, slide: 0, height: 0, pedalling: true }, { trays: ['r', 'r', 'r'], side: Math.sin(time * 3) * 0.12, front: 0 }, 0, dt, time);
      crowd.update(game, dt, time); effects.update(live ? dt : 0, camera, game); moveCamera(dt, time);
    }
    if (look) look(camera);
    camera.updateMatrixWorld();
    sky.update(game.clock, game.rain, scene, at.set(b.x + Math.sin(b.heading) * 26, b.y, b.z - Math.cos(b.heading) * 26));
    land.haze.value.copy(sky.horizon); land.clear.value = 0.52 * (1 - game.rain * 0.95) * (1 - sky.night * 0.75);
    shared.uWet.value = town.wet;
    shared.uLamp.value.set(b.x, b.z, Math.sin(b.heading), -Math.cos(b.heading));
    land.update(camera.position); plants.update(camera.position, quality);
    scape.update(time, camera.position, game.traffic.crossings, game.traffic.train, game.traffic.trainCars(), quality);
    markers.update(game, camera.position, time); markers.group.visible = state !== 'title';
    post.speed = live ? clamp((b.speed - 9) / 9, 0, 1) : 0; post.flash = Math.max(0, post.flash - dt * 2.4);
    renderer.info.reset();
    post.render(scene, camera);
    // Give up some detail if this computer cannot keep up, and never flip back and forth.
    if (wish === 'auto' && live && count++ > 90) { if (real > 0.0225) slow++; else if (slow > 0) slow -= 0.5; if (slow > 70 && quality > 0.5) { quality = quality > 0.9 ? 0.7 : 0.3; slow = 0; applyQuality(); } }
  }
  const pick = (b: Game['bike']) => ({ x: b.x, y: b.y, z: b.z, heading: b.heading, slope: b.slope, speed: b.speed, sideForce: b.sideForce, steer: b.steer, slide: b.slide, height: b.height });
  panel.title(game);
  document.querySelector('#loading')!.remove();
  requestAnimationFrame((t) => { last = t; frame(t); });

  // For automated checks only: open the page with ?debug.
  if (new URLSearchParams(location.search).has('debug')) Object.assign(window, { demae: {
    get game() { return game; }, get state() { return state; }, get quality() { return quality; }, info: renderer.info, sound, camera, scene, THREE, town,
    ride(f: typeof autopilot) { autopilot = f; }, look(f: typeof look) { look = f; }, freeze(x: boolean) { frozen = x; },
  } });
}
// Let the loading note appear before the town is built.
requestAnimationFrame(() => setTimeout(begin, 30));
