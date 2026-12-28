import { KINDS, PAINTS, PAINT_COST, UPGRADES, type Game, type Order, type UpgradeId } from '../core/game';
import { HALF_SIZE } from '../core/roads';
import type { Maps } from './maps';

const $ = <T extends HTMLElement>(q: string) => document.querySelector<T>(q)!;
export const yen = (n: number) => `¥${Math.round(n).toLocaleString('en-US')}`;
const clock = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;
const hours = (t: number) => { const m = Math.floor(((t * 24) % 24) * 6) * 10; return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`; };

export class Hud {
  private keys: Record<string, string> = {};
  constructor(private readonly maps: Maps) {}
  show(on: boolean) { $('#hud').hidden = !on; }
  /** Only touches the page when something changed. */
  private set(id: string, html: string) { if (this.keys[id] !== html) { this.keys[id] = html; $(id).innerHTML = html; } }

  toast(text: string, small = '') {
    const el = $('#toast');
    el.textContent = text;
    if (small) { const s = document.createElement('small'); s.textContent = small; el.append(s); }
    el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
  }
  private offer(o: Order, i: number, game: Game) {
    const kind = KINDS[o.kind].label ? `<span class="kind">${KINDS[o.kind].label}</span>` : '';
    if (i) return `<div class="offer"><div class="top"><span>${o.door.name}</span><b>${yen(o.pay)}</b></div></div>`;
    return `<div class="offer"><div class="top"><b>${o.door.name}</b><b>${yen(o.pay)}</b></div><div>${o.dish}, ${o.trays} ${o.trays === 1 ? 'tray' : 'trays'}, ${Math.round(o.length / 10) * 10} m ${kind}</div><div>From ${o.shop.name}</div>${KINDS[o.kind].note ? `<div>${KINDS[o.kind].note}</div>` : ''}<div class="keys">${game.jobs.length < 3 ? '<span><kbd>E</kbd> accept</span>' : '<span>Hands full</span>'}<span><kbd>Q</kbd> skip</span></div><div class="bar"><i style="width:${Math.round((o.expires / 32) * 50) * 2}%"></i></div></div>`;
  }

  update(game: Game, paletteOf: (order: string) => string) {
    const b = game.bike, now = game.target;
    this.set('#speed b', String(Math.round(Math.abs(b.speed) * 3.6)));
    this.set('#yen', yen(game.save.money));
    this.set('#stars', `${'★'.repeat(Math.round(game.save.rating))}${'☆'.repeat(5 - Math.round(game.save.rating))} ${game.save.rating.toFixed(1)}${game.streak > 1 ? ` · ${game.streak} in a row` : ''}`);
    this.set('#sky', `${hours(game.clock)}${game.rain > 0.3 ? ' · rain' : ''}`);
    this.set('#offers', game.run ? '' : game.offers.map((o, i) => this.offer(o, i, game)).join(''));
    this.set('#jobs', game.run ? '' : game.jobs.map((o) => {
      const g = game.goal(o), late = o.timeLeft < 0;
      return `<div class="job ${now?.order === o ? 'now' : ''} ${late ? 'late' : ''}"><b>${o.state === 'pickup' ? `Pick up: ${g.name}` : g.name}</b><br>${o.state === 'pickup' ? `for ${o.door.name}` : `${g.japanese}, ${game.tower.count(o.id)} of ${o.trays} trays`}<div class="bar"><i style="width:${late ? Math.round(((25 + o.timeLeft) / 25) * 50) * 2 : Math.round((o.timeLeft / o.patience) * 50) * 2}%"></i></div></div>`;
    }).join('') || '<div class="job"><b>No jobs yet</b><br>Press <kbd>E</kbd> to accept an order</div>');
    this.set('#far', now && this.maps.route.length ? `${Math.round(this.maps.distance / 10) * 10} m` : '');
    this.set('#trays', game.tower.trays.map((t) => `<i style="background:${paletteOf(t)}"></i>`).join(''));
    $('#trays').style.transform = `skewX(${(-game.tower.side * 60).toFixed(1)}deg)`;
    const d = game.tower.danger;
    $('#stack').className = d > 0.8 ? 'falling' : d > 0.55 ? 'shaky' : '';
    this.set('#steady', !game.tower.trays.length ? 'No trays' : d > 0.8 ? 'Tipping!' : d > 0.55 ? 'Wobbling' : 'Steady');
    const r = game.run;
    this.set('#count', !r ? '' : r.time < 0 ? String(Math.ceil(-r.time)) : `${clock(r.time)} · gate ${r.next + 1} of ${r.gates.length}`);
    this.set('#prompt', this.hint(game));
  }
  private hint(g: Game) {
    if (g.serving) return g.serving.place.kind === 'shop' ? 'まいど！ Loading your trays' : 'お待たせしました！ Here is your order';
    if (g.run) return g.run.time < 0 ? 'Get ready' : 'Ride through the lit gates. <kbd>X</kbd> to give up';
    const p = g.prompt;
    if (p) return p.kind === 'cycle' ? '<kbd>E</kbd> Open Wakaba Cycle' : p.kind === 'cable' ? '<kbd>E</kbd> Take the cable car' : p.kind === 'trial' ? `<kbd>E</kbd> Start time trial: ${p.name}` : '<kbd>E</kbd> Race Hayate';
    if (g.full) return 'Your tower is full. Deliver some trays, then come back';
    const t = g.target;
    if (t?.place && Math.hypot(t.x - g.bike.x, t.z - g.bike.z) < 34) return 'Hold <kbd>↓</kbd> and stop in the ring';
    if (g.time < 7) return 'Hold <kbd>↑</kbd> to pedal. Follow the orange line on the map';
    if (g.time < 14) return '<kbd>←</kbd> <kbd>→</kbd> Steer smoothly to keep the trays steady';
    if (g.time < 20) return '<kbd>Space</kbd> drifts, <kbd>J</kbd> hops over low things';
    if (Math.abs(g.bike.speed) < 0.4 && g.time > 25 && g.jobs.length) return '<kbd>↑</kbd> ride, <kbd>↓</kbd> walk back, <kbd>R</kbd> return to the road';
    return '';
  }
}

export interface Actions { play(): void; end(): void; again(): void; toggleSound(): boolean; setQuality(q: string): void; quality(): string; bought(): void; reset(): void }

export class Panel {
  private readonly el = $('#panel');
  private cursor = { x: 0, z: 0 };
  private back: HTMLElement | null = null;
  constructor(private readonly actions: Actions, private readonly maps: Maps) {}
  close() { this.el.hidden = true; this.el.className = ''; this.el.replaceChildren(); }
  private open(html: string, mode = '') { this.back = null; this.el.className = mode; this.el.innerHTML = html; this.el.hidden = false; this.el.querySelector<HTMLElement>('button')?.focus(); }
  private on(q: string, f: () => void) { this.el.querySelector(q)?.addEventListener('click', f); }

  title(game: Game) {
    const s = game.save, played = s.deliveries > 0;
    this.open(`<div class="hero"><h1>Demae Downhill</h1><div class="jp">出前ダウンヒル</div><p>${played ? `Welcome back. ${yen(s.money)} saved, ${s.deliveries} deliveries made, ${s.cats.length} of 24 lucky cats found.` : 'Carry a swaying tower of hot food through a hill town above the sea. The phone never stops ringing.'}</p><div class="row"><button class="go">${played ? 'Keep riding' : 'Start riding'}</button></div>
      <div class="keys"><span><kbd>←</kbd> <kbd>→</kbd> steer</span><span><kbd>↑</kbd> pedal</span><span><kbd>↓</kbd> brake</span><span><kbd>Space</kbd> drift</span><span><kbd>J</kbd> hop</span><span><kbd>E</kbd> accept, use</span><span><kbd>Q</kbd> skip order</span><span><kbd>Tab</kbd> next job</span><span><kbd>M</kbd> town map</span><span><kbd>P</kbd> pause</span></div></div>`, 'title');
    this.on('.go', this.actions.play);
  }
  paused(sound: boolean) {
    const q = this.actions.quality();
    this.open(`<div class="sheet"><h1>Paused</h1><p>The noodles are waiting too. Time is stopped.</p><div class="row"><button class="go">Keep riding</button><button class="plain" id="end">End the shift</button></div>
      <p style="margin-top:20px"><b>Picture</b></p><div class="row">${['auto', 'high', 'low'].map((x) => `<button class="plain q" data-q="${x}" aria-pressed="${q === x}">${x[0].toUpperCase() + x.slice(1)}</button>`).join('')}<button class="plain" id="sound" aria-pressed="${sound}">Sound ${sound ? 'on' : 'off'}</button></div>
      <p style="margin:20px 0 0"><b>While riding</b></p><div class="keys" style="margin-top:8px"><span><kbd>R</kbd> back to the road</span><span><kbd>Tab</kbd> next job</span><span><kbd>M</kbd> town map</span><span><kbd>N</kbd> sound</span><span><kbd>B</kbd> bell</span></div></div>`);
    this.on('.go', this.actions.play); this.on('#end', this.actions.end);
    this.on('#sound', () => { const b = $('#sound'), on = this.actions.toggleSound(); b.textContent = `Sound ${on ? 'on' : 'off'}`; b.setAttribute('aria-pressed', String(on)); });
    this.el.querySelectorAll<HTMLElement>('.q').forEach((b) => b.addEventListener('click', () => { this.actions.setQuality(b.dataset.q!); this.el.querySelectorAll('.q').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); }));
  }
  summary(g: Game) {
    this.open(`<div class="sheet"><h1>${g.delivered ? 'Good work today' : 'Shift over'}</h1><p>お疲れさまでした。 Your money, rating and finds are kept for next time.</p><table><tr><td>Earned this shift</td><td>${yen(g.earned)}</td></tr><tr><td>Deliveries</td><td>${g.delivered}</td></tr><tr><td>Missed orders</td><td>${g.missed}</td></tr><tr><td>Style points</td><td>${g.style.toLocaleString('en-US')}</td></tr><tr><td>Best run of perfect orders</td><td>${g.save.bestStreak}</td></tr><tr><td>Rating</td><td>${g.save.rating.toFixed(1)} of 5</td></tr><tr><td>Lucky cats</td><td>${g.save.cats.length} of 24</td></tr></table><div class="row"><button class="go">New shift</button></div></div>`);
    this.on('.go', this.actions.again);
  }
  cycle(g: Game) {
    const rows = (Object.keys(UPGRADES) as UpgradeId[]).map((id) => { const u = UPGRADES[id], level = g.save.upgrades[id], cost = u.costs[level]; return `<tr><td><b>${u.name}</b><small>${u.note}. Level ${level} of 3</small></td><td>${cost === undefined ? 'Best fitted' : `<button class="plain buy" data-id="${id}" ${g.save.money < cost ? 'disabled' : ''}>${yen(cost)}</button>`}</td></tr>`; }).join('');
    this.open(`<div class="sheet"><h1>Wakaba Cycle 若葉サイクル</h1><p>You have ${yen(g.save.money)}.</p><table>${rows}</table><div class="row">${PAINTS.map((p, i) => `<button class="swatch" data-i="${i}" style="background:${p}" aria-label="Paint colour ${i + 1}" aria-pressed="${g.save.paint === i}" ${g.save.money < PAINT_COST && g.save.paint !== i ? 'disabled' : ''}></button>`).join('')}<span>Repaint, ${yen(PAINT_COST)}</span></div><p></p><button class="go">Back to work</button></div>`);
    this.el.querySelectorAll<HTMLElement>('.buy').forEach((b) => b.addEventListener('click', () => { if (g.buy(b.dataset.id as UpgradeId)) { this.actions.bought(); this.cycle(g); } }));
    this.el.querySelectorAll<HTMLElement>('.swatch').forEach((b) => b.addEventListener('click', () => { if (g.buyPaint(Number(b.dataset.i))) { this.actions.bought(); this.cycle(g); } }));
    this.on('.go', this.actions.play);
    this.el.querySelector<HTMLElement>('.go')!.focus();
  }
  map(g: Game) {
    this.cursor = { x: g.bike.x, z: g.bike.z };
    this.open(`<div class="mapbox"><canvas width="1200" height="1200" aria-label="Town map"></canvas><div class="row"><span>Click, or use the arrow keys and <kbd>Enter</kbd>, to set a destination. <kbd>C</kbd> clears it. <kbd>M</kbd> closes.</span><button class="plain">Close</button></div></div>`);
    this.on('.plain', this.actions.play);
    const c = this.el.querySelector('canvas')!;
    this.back = c;
    c.addEventListener('click', (e) => { const r = c.getBoundingClientRect(); this.cursor = { x: ((e.clientX - r.left) / r.width - 0.5) * HALF_SIZE * 2, z: ((e.clientY - r.top) / r.height - 0.5) * HALF_SIZE * 2 }; this.mark(g); });
    this.maps.drawFull(c, g, null);
  }
  private mark(g: Game) {
    const near = g.town.roads.closest(this.cursor.x, this.cursor.z);
    if (near) { const p = g.town.roads.place(near.road, near.s); g.waypoint = { x: p.x, z: p.z }; }
    this.redraw(g);
  }
  private redraw(g: Game) { this.maps.refresh(); this.maps.navigate(g, 1); this.maps.drawFull(this.back as HTMLCanvasElement, g, this.cursor); }
  mapKey(e: KeyboardEvent, g: Game) {
    const step = e.shiftKey ? 60 : 22, move: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    const m = move[e.code];
    if (m) { this.cursor.x = Math.max(-840, Math.min(840, this.cursor.x + m[0] * step)); this.cursor.z = Math.max(-840, Math.min(840, this.cursor.z + m[1] * step)); this.redraw(g); }
    else if (e.code === 'Enter' && document.activeElement?.tagName !== 'BUTTON') this.mark(g);
    else if (e.code === 'KeyC') { g.waypoint = null; this.redraw(g); }
    else return;
    if (m) (document.activeElement as HTMLElement)?.blur();
    e.preventDefault();
  }
}
