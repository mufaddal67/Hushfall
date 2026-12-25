import * as THREE from 'three';
import { createAudio } from './audio.js';
import { createDirector } from './director.js';
import { createSonar } from './sonar.js';
import { createMenu, NAME, DEFAULTS, DEFAULT_KEYS, keyName } from './menu.js';

const $ = id => document.getElementById(id), clamp = (x, a, b) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t;
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('noisefloor.' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('noisefloor.' + k, JSON.stringify(v)); } catch { } } };
const opt = Object.assign({}, DEFAULTS, store.get('opt', {})); opt.keys = { ...DEFAULT_KEYS, ...opt.keys };
const touch = matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches;
if (touch) document.body.classList.add('touch');

let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: false, powerPreference: 'high-performance' }); } catch (e) {
  $('load').textContent = 'The game could not use your graphics card. Turn on hardware acceleration in your browser settings, restart the browser, then open this page again.'; throw e;
}
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(68, 1, .05, 600);
camera.rotation.order = 'YXZ';
// A first guess from the name of the graphics chip; the frame rate corrects it later.
const LEVELS = ['minimum', 'low', 'medium', 'high', 'ultra'];
function guess() {
  try {
    const gl = renderer.getContext(), x = gl.getExtension('WEBGL_debug_renderer_info'), n = gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
    if (/swiftshader|llvmpipe|basic render|intel.*(hd|uhd|gma)|mali|powervr/i.test(n)) return 'minimum';
    if (touch || /intel|iris|adreno|vega|radeon\(tm\) graphics|geforce (gt|mx|[4-9]\d\dm?\b)|gtx? [4-9]\d\d\b/i.test(n)) return 'low';
    if (/rtx (30[89]0|40[789]0|50[789]0)(?!.*laptop)|rx (6[89]\d0|7[89]\d0|90[789]0)(?!m)|apple m\d+ (max|ultra)/i.test(n)) return 'ultra';
    if (/rtx|rx [67]\d{3}|apple m\d+ (pro|max|ultra)/i.test(n)) return 'high';
  } catch { } return touch ? 'low' : 'medium';
}
let quality = opt.q === 'auto' ? store.get('auto') || guess() : opt.q, vis, script, audio, dir;

const S = { // everything the pictures and the HUD read
  t: 0, zone: 'sill', progress: 0, depth: 0, velocity: new THREE.Vector3(), yaw: 0, pitch: 0, breath: 0, holding: false, stress: .1,
  lamp: 0, ambient: 62, snow: 1, ping: null
};
const G = { mode: 'menu', paused: false, idx: 0, next: 0, u: 0, lampOn: false, lag: 0, ambTarget: 62, held: 0, breathT: 0, pingCd: 0, locked: false, fade: 1, fadeTo: 1, fadeRate: 1, ending: null, subT: 0 };
const pos = new THREE.Vector3(), vel = new THREE.Vector3(), keys = {}, look = { x: 0, y: 0 }, stick = { x: 0, y: 0 };

// ---------- words on screen
const names = { nell: 'Nell', teague: 'O.T.I.S.', pryce: 'Pryce', danny: 'Danny', suit: 'Suit', quiet: '' };
const subs = {
  show(l) {
    clearTimeout(this.t);
    if (!opt.sub || !l.text) return; const d = $('subs'); d.textContent = '';
    if (l.who && l.mode !== 'thought') { const s = document.createElement('small'); s.textContent = l.speaker ?? names[l.who] ?? l.who; d.append(s); }
    const p = document.createElement('span'); p.textContent = l.text; p.className = l.mode || ''; d.append(p);
  }, hide(s) { clearTimeout(this.t); if (s) this.t = setTimeout(() => $('subs').textContent = '', s * 1000); else $('subs').textContent = ''; }
};
let hintT = 0; const shown = new Set();
const HINTS = {
  hunt: [['hold', 'It follows sound. Hold your breath until it passes.']],
  lost: [['ping', 'sonar. The echo comes from the way on.']],
  hold: [['hold', 'hold your breath and listen']], ping: [['ping', 'sonar. It is loud.']], answer: [['use', 'answer, or say nothing']]
};
const TOUCHKEY = { lamp: 'Lamp', hold: 'Hold breath', ping: 'Sonar', use: 'Use', fish: 'Tap', 'forward left back right': 'Left pad', up: 'Rise', down: 'Sink' };
const label = a => touch ? TOUCHKEY[a] || a : a.split(' ').map(x => opt.keys[x] ? keyName(opt.keys[x]) : x).join(' ');
function keyed(el, a, text) { const b = document.createElement('kbd'); b.textContent = label(a); el.append(b, text); }
function hint(id, again) {
  if (shown.has(id) && !again) return; shown.add(id); const h = $('hint'); h.textContent = '';
  HINTS[id].forEach(([k, t], i) => { if (i) h.append('\u2003'); keyed(h, k, t); }); h.classList.add('on'); hintT = 8;
}
// Every control stays on the screen until its key has been pressed once.
const LESSONS = {
  sub: [['forward left back right', 'walk', 'walk'], ['down', 'crouch', 'crouch'], ['use', 'use', 'work the controls'], ['hold', 'hold', 'hold your breath'], ['skip', 'skip', 'skip a line'], ['esc', 'esc', 'pause and settings']],
  dive: [['forward left back right', 'swim', 'swim'], ['up', 'rise', 'rise'], ['down', 'sink', 'sink'], ['fish', 'fish', 'look at things, touch them'], ['use', 'use', 'touch a light'], ['lamp', 'lamp', 'lamp'], ['ping', 'ping', 'sonar'], ['hold', 'hold', 'hold your breath'], ['skip', 'skip', 'skip a line'], ['esc', 'map', 'sonar map']]
};
const learned = new Set(store.get('learned', []));
function lessons() {
  const box = $('keys'); box.textContent = ''; let any = false;
  for (const [acts, id, text] of LESSONS[G.mode] || []) {
    const left = (touch && acts.includes(' ') ? [acts] : acts.split(' ')).filter(a => !learned.has(id + ':' + a.split(' ')[0]) && !(touch && a === 'skip')); if (!left.length) continue;
    const p = document.createElement('p'); for (const a of left) { const k = document.createElement('kbd'); k.textContent = a === 'esc' ? 'Esc' : label(a); p.append(k); } p.append(text); box.append(p); any = true;
  }
  box.classList.toggle('on', any);
}
function learn(act) {
  let hit = false; for (const [acts, id] of LESSONS[G.mode] || []) if (acts.split(' ').includes(act) && !learned.has(id + ':' + act)) { learned.add(id + ':' + act); hit = true; }
  if (hit) { store.set('learned', [...learned]); lessons(); }
}
const ARROWS = { ArrowUp: 'forward', ArrowDown: 'back', ArrowLeft: 'left', ArrowRight: 'right' };
function card(title, text, secs = 4.5) {
  const c = $('card'); c.textContent = ''; const h = document.createElement('h2'); h.textContent = title; c.append(h);
  if (text) { const p = document.createElement('p'); p.textContent = text; c.append(p); }
  c.classList.add('on'); clearTimeout(card.t); if (secs) card.t = setTimeout(() => c.classList.remove('on'), secs * 1000);
}
function note(t) { const n = $('note2'); n.textContent = t.replace(/^\[|\]$/g, ''); n.classList.add('on'); clearTimeout(note.t); note.t = setTimeout(() => n.classList.remove('on'), 7000); }
let promptText = '';
function prompt(text, act = 'use') {
  if (text + act === promptText) return; promptText = text + act; const p = $('prompt'); p.classList.toggle('on', !!text);
  if (text) { p.textContent = ''; keyed(p, act, text); }
}
let askNow = null, choiceCb = null;
const REL = { ahead: [0, -.5, -16], behind: [.6, .1, -2.2], left: [-6, .5, 0], right: [6, .5, 0], speaker: [.3, .2, -.8] };
const CALM = .1; // below this she has her voice back; until then only frightened takes are played
const ui = {
  /** A line that exists only in a calm voice waits until she is calm. What was written to be said in fright does not. */
  notYet: b => G.shaken > CALM && !/^(scare|glimpse|shaken|hunt)_/.test(b.id) && (b.lines || []).some(l => l.who === 'nell' && !l.copy && !l.silent && !l.fear && (l.clips || [l.id]).some(c => audio.has(c) && !audio.has(c + '__shaken'))),
  hold: () => !!G.auto,
  voice: (l, c) => l.who === 'nell' && !l.copy && G.shaken > CALM && audio.has(c + '__shaken') ? c + '__shaken' : c,
  tremble: () => 0, // the fear is in the recordings
  rel(f) { const r = REL[f]; if (!r) return null; const v = new THREE.Vector3(...r); if (f === 'behind') v.z = 2.2; return v.applyEuler(camera.rotation).add(camera.position); },
  hint: id => hint(id), ask(a) { askNow = a; if (a?.answer) hint('answer'); },
  choice(list, cb) {
    const c = $('choice'); c.textContent = ''; c.classList.toggle('on', !!list); G.choice = list ? list.map((o, i) => ({ ...o, i, p: 0 })) : null; choiceCb = cb; if (!list) return;
    for (const o of G.choice) {
      const b = document.createElement('button'); { const k = document.createElement('kbd'); k.textContent = touch ? 'Hold' : 'Hold ' + (dir.strict && o.id === 'leave' ? label('hold') : o.i + 1); G.choiceT = 0; b.append(k, o.label); } o.el = b; c.append(b);
      b.addEventListener('pointerdown', () => o.down = true); for (const e of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(e, () => o.down = false);
    }
  }
};
function updateChoice(dt) { // held, not tapped: a decision, not a click
  if (!G.choice) return;
  for (const o of G.choice) {
    const mute = dir.strict && o.id === 'leave', on = o.down || keys['Digit' + (o.i + 1)] || mute && (S.holding || (G.choiceT = (G.choiceT || 0) + dt) > 30); o.p = clamp(o.p + (on ? dt / 2.2 : -dt), 0, 1); o.el.style.setProperty('--p', o.p);
    if (o.p >= 1) { const cb = choiceCb; cb(o.id); return; }
  }
}

// ---------- the way down
const cps = () => vis.path.checkpoints, secs = () => script.checkpoints;
const cpOf = id => cps().find(c => c.id === id), scOf = id => secs().find(c => c.id === id);
const order = ['sub', 'sill', 'garden', 'array', 'narrows', 'fall', 'station', 'stair', 'room', 'floor'];
const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3(), fwd = new THREE.Vector3(), up = new THREE.Vector3();
function nearestU(p, from, to) {
  let best = 1e9, bu = from; const n = 48;
  for (let i = 0; i <= n; i++) { const u = lerp(from, to, i / n), d = vis.path.curve.getPointAt(u, tmp).distanceToSquared(p); if (d < best) { best = d; bu = u; } }
  return bu;
}
function anchorPos(n, out = tmp2) { const a = vis.anchors[n]; if (!a) return null; return a.getWorldPosition ? a.getWorldPosition(out) : out.copy(a.position); }
const near = n => { if (G.mode === 'sub' && !/^(sub|drawing)_/.test(n)) return 0; const p = anchorPos(n); return p ? p.distanceTo(pos) : 0; };
function looking(n, tight = .9) {
  if (G.mode === 'sub' && !/^(sub|drawing)_/.test(n)) return true;
  const p = anchorPos(n); if (!p) return true; p.sub(camera.position); const d = p.length();
  return d < 1.2 || (d < 34 && p.normalize().dot(fwd) > (d < 5 ? Math.min(tight, .8) : tight));
}
function section(i, keep) { // start working towards checkpoint i
  G.idx = i; const id = order[i], sc = scOf(id), prev = order[i - 1];
  G.arrived = false; G.passed = false; G.swept = false; G.stressTo = Math.min(.75, .15 + Math.max(0, i - 3) * .09); S.zone = id === 'sill' ? 'sill' : prev || 'sub';
  if (sc) dir.section(id, keep); newQuest();
  if (i > 0) { const a = cpOf(prev), b = cpOf(id); G.u0 = a ? a.u : 0; G.u1 = b.u; G.u = keep ? nearestU(pos, G.u0, G.u1) : G.u0; }
  const n = scOf(order[i + 1]); if (n) for (const b of n.beats) for (const l of b.lines || []) for (const c of l.clips || [l.id]) audio.load(c);
  if (i > 1) for (const b of scOf(order[i - 2])?.beats || []) audio.drop((b.lines || []).map(l => l.id).filter(id => !usedLater.has(id)));
}
const usedLater = new Set();
function enterSub() {
  G.mode = 'sub'; vis.cue('reset'); G.subT = 0; S.depth = SILL - 210; S.lamp = 0; vis.setZone('sub'); audio.zone('sub', 2); section(0); G.arrived = true;
  G.subLen = Math.max(75, lineTime('sub') + 14); S.yaw = S.pitch = 0; vel.set(0, 0, 0); pos.copy(vis.sub.start ?? vis.sub.seat); G.crouch = 0; G.stepD = 0; cabin(0);
  lessons();
  fade(1, 0); fade(0, 4); $('hud').classList.add('on'); $('dot').classList.add('on');
}
const lineTime = id => (scOf(id)?.beats || []).filter(b => !b.optional && b.id !== 'sub_read_no' && !['sub_land', 'sub_hatch'].includes(b.id)).reduce((s, b) => s + (b.lines || []).reduce((q, l) => q + (dir?.strict ? l.pause ?? .3 : (l.pause ?? .3) * 1.15 + .4) + (l.clips || [l.id]).reduce((r, c) => r + (audio.manifest[c]?.duration ?? Math.max(1.4, (l.text || '').length * .062)), 0) + .2, .3), 0);
function placeInSub() {
  const s = vis.sub?.seat; if (!s) return; const p = s.isVector3 ? s : s.getWorldPosition(tmp); pos.copy(p); camera.position.copy(p);
}
function state(i) { // how the sea and her body are by the time she heads for checkpoint i
  const c = scOf(order[i === 1 ? 1 : i - 1]); G.ambTarget = c?.ambient ?? 40; G.lag = c?.lag ?? null; G.linkDead = i >= 4; Object.assign(G, { noBreath: i >= 7, noSteps: i >= 5, noHeart: i >= 8 }); S.snow = i >= 9 ? -1 : i >= 7 ? 0 : 1;
}
function enterDive(i) { // stand at the start of the stretch that leads to checkpoint i
  G.mode = 'dive'; G.look = null; G.bestU = 0; G.lostT = 0; const from = cpOf(order[Math.max(1, i - 1)]);
  pos.copy(from.position); if (i === 1) vis.path.curve.getPointAt(Math.max(0, from.u - 0.0), pos);
  pos.y += 1.5; pos.copy(vis.collide(pos, .6)); S.yaw = from.yaw ?? 0; S.pitch = -.08; vel.set(0, 0, 0);
  state(i); S.ambient = G.ambTarget;
  const z = order[Math.max(1, i - 1)]; vis.setZone(z); audio.zone(z, 3); G.lampOn = i > 1; S.lamp = G.lampOn ? 1 : 0;
  section(i); vis.cue('reset'); vis.cue('restore', { id: order[i] }); vis.setZone(z); if (i > 1) for (let k = 1; k < i; k++) vis.cue('beacon_on', { id: order[k], instant: true });
  $('hud').classList.add('on'); $('dot').classList.add('on'); fade(1, 0); fade(0, 3.5);
  lessons();
}
function arrive(late) { // late: already beyond it, so the place around her stays as it is
  G.arrived = true; const id = order[G.idx], sc = scOf(id); if (!late) { S.zone = id; vis.setZone(id); audio.zone(id, 7); }
  if (sc?.ambient != null && !G.ambCued) G.ambTarget = sc.ambient; G.ambCued = false; if (sc?.lag !== undefined && !(G.linkDead && sc.lag)) G.lag = sc.lag;
  store.set('save', { i: G.idx }); store.set('best', Math.max(store.get('best', 0), G.idx));
}
function useBeacon(keep) {
  store.set('save', { i: G.idx + 1 }); if (G.idx < order.length - 1) section(G.idx + 1, keep);
}
function ending(id) {
  G.ending = id; G.mode = 'end'; lessons(); const sc = scOf('end_' + id) ? 'end_' + id : id; dir.section(sc); G.arrived = true; newQuest();
  const c = scOf(sc); if (c?.ambient != null) G.ambTarget = c.ambient; G.lag = c?.lag ?? null; if (id === 'stay') audio.zone(sc, 6); store.set('done', true);
}
const HALF = 4.35; // seconds into the whale's call at which everything stops: the length of whale_cut
const soonAt = (t, run) => G.tail.push({ t, run }); // in game time, so that a paused ending waits
function openTitle() {
  G.mode = 'credits'; fade(1, .1); audio.allBeds(0, 3); for (const x of ['hud', 'dot', 'quest']) $(x).classList.remove('on'); prompt('');
  soonAt(2.5, () => card(NAME, '', 0)); soonAt(10.5, () => { $('card').classList.remove('on'); store.set('save', null); toMenu(); });
}
function credits() {
  if (G.mode === 'credits') return; G.mode = 'credits'; fade(1, 5); audio.allBeds(0, 6); $('hud').classList.remove('on'); $('dot').classList.remove('on'); $('quest').classList.remove('on'); prompt('');
  const f = G.fate ? 7500 : 0; if (f) setTimeout(() => card(G.fate[0] + G.fate.slice(1).toLowerCase().replace(/\bnell\b|\bsorley\b|(?<=\. )\w/g, w => w[0].toUpperCase() + w.slice(1)), '', 6), 5500);
  setTimeout(() => card(NAME, (G.ending === 'stay' ? 'You stayed on the line.' : 'You took the headset off.') + ' Some sounds from earshot by Leon Lin (MIT).', 0), 6000 + f);
  setTimeout(() => { $('card').classList.remove('on'); store.set('save', null); toMenu(); }, 15000 + f);
}

// ---------- stage cues that belong to the game; everything is also offered to the visuals
const fade = (to, secs) => { G.fadeTo = to; G.fadeRate = secs > 0 ? 1 / secs : 1e9; if (!secs) G.fade = to; };
const OWN = { breath: 'noBreath', footsteps: 'noSteps', heartbeat: 'noHeart' };
const hush = (on, tc = .01) => { for (const n of ['amb', 'sfx', 'body']) audio.level(n, on ? 0 : 1, on ? tc : 1.2); G.hushed = on; };
const world = p => p?.from ? anchorPos(p.from, new THREE.Vector3()) : null;
const firstOf = (...ids) => ids.find(i => audio.has(i));
const CUES = {
  arms_stir: () => { audio.bed('arms_stir', .8, 2); clearTimeout(G.armT); G.armT = setTimeout(() => audio.bed('arms_stir', 0, 4), 7000); }, arms_close: () => { audio.play('arm_drag_1'); audio.play('arm_drag_2', { delay: 1.4 }); },
  ambient_set: p => { G.ambTarget = p.value; G.ambCued = true; }, snow_set: p => { S.snow = p.value; },
  layer_off: p => { if (OWN[p.name]) { G[OWN[p.name]] = true; const re = p.name === 'breath' ? /^breath_/ : p.name === 'heartbeat' ? /^heart_/ : null; if (re) for (const k in audio.manifest) if (re.test(k) && audio.manifest[k].loop) audio.bed(k, 0, 1.5); }
    else if (p.name === 'rain_home') { audio.bed('rain_home', 0, .3); audio.bed('kitchen_radio', 0, .3); } else audio.bed(p.name, 0, p.secs ?? .6); },
  layer_on: p => { if (G.hushed) hush(false); if (OWN[p.name]) G[OWN[p.name]] = false; else audio.bed(p.name, 1, p.secs ?? 8); if (p.name === 'rain_home') { audio.bed('kitchen_radio', 1, 10); audio.play('kettle', { delay: 6 }); } },
  whale_call_full: () => whale(firstOf('whale_call_full', 'whale_1')),
  whale_call_cut: () => { whale('whale_cut'); audio.bed('whales', 0, .05); },
  whale_call_finish: () => whale('whale_finish'),
  total_silence: p => { hush(true); if (p.seconds) G.unhush = S.t + p.seconds; },
  link_dies: () => { G.lag = null; G.linkDead = true; audio.bed('topside_room', 0, .05); },
  helmet_fill: () => { audio.play('fluid_fill'); audio.play('choke', { delay: 5.5 }); }, hatch_open: () => audio.play(firstOf('hatch_open', 'hatch')),
  sub_touchdown: () => { audio.play('sub_land'); audio.bed('sub_motor', 0, 2.5); G.shake = 1; }, cabin_dim: () => { },
  breath_other: () => dir.strict || audio.play('breath_other', { pos: ui.rel('behind'), gain: 1.2 }),
  ping_return_double: () => { audio.play('ping_return_double', { pos: ui.rel('ahead'), delay: .8, wet: 1, gain: 1.3 }); },
  headset_on: () => { hush(false); audio.play('headset'); audio.play('desk_slump', { delay: 1.2 }); G.stressTo = .45; },
  headset_off: () => { audio.allBeds(0, .05); audio.play(firstOf('headset_off', 'headset'), { bus: 'voice', gain: 1.6 }); setTimeout(() => hush(true), 700); },
  danny_breath_stops: () => { audio.bed('danny_breath', 0, .3); audio.play('danny_last_breaths'); setTimeout(() => audio.bed('tape_hiss', 0, .05), 6500); }, floor_breathe: () => { G.lift = 0; audio.play('skin_ripple'); },
  sit_down: () => { G.noMove = true; G.sit = true; }, sea_returns: () => { hush(false); G.ambTarget = 62; for (const n of ['sea_alive', 'whales', 'ships_storm']) audio.bed(n, 1, 14); },
  lamp_fail: p => { if (!G.lampDead && !(G.fail > 0)) { G.fail = p.seconds || 8; G.failT = 0; G.lampOn = true; audio.play(firstOf('torch_stutter_1', 'lamp_off')); } },
  lamp_out: () => { G.lampFade = 9; }, black_screen: () => { fade(1, 2.5); if (dir.strict) for (const x of ['hud', 'quest', 'compass', 'note2', 'dot']) $(x).classList.remove('on'); }, title_end: () => { if (dir.strict) soonAt(G.titleIn ?? 1, openTitle); else credits(); },
  // The dark walk to Danny. The picture does the work; only the last of the four is loud.
  dark: p => {
    const own = firstOf('dark_' + p.id, 'sting_' + p.id); if (own) audio.play(own, { wet: 0 });
    if (p.id === 'snatch') { G.quietLife = 20; G.snatched = true; lull(0, .02); soonAt(3, () => lull(1, 1.5)); soonAt(.36, () => { G.sinceScare = 0; G.shake = 1.6; S.stress = 1; frighten(60); }); }
  },
  // The open endings. Nothing on screen may say what became of her.
  two_lights: () => { G.titleIn = 20; G.stare2 = true; fade(0, 0); }, // the picture is black by itself here, with the lights in it
  breath_two: () => { audio.breathe(0, .3); audio.bed('sub_motor', 0, .3); audio.play(firstOf('breath_two', 'breath_other'), { gain: 1.5, wet: 0 }); G.titleIn = 6 + HALF + 2; },
  cut_on_whale: () => { soonAt(6, () => audio.play('whale_cut', { gain: 2.4, wet: 0 })); soonAt(6 + HALF, () => { fade(1, 0); audio.allBeds(0, .02); G.rise = null; }); },
  ascent_montage: () => { hush(false); $('hud').classList.remove('on'); G.auto = { t: 0, i: -1 }; G.noMove = true; },
  sub_interior: () => { G.auto = null; $('hud').classList.add('on'); G.endSub = true; $('dot').classList.remove('on'); vis.setZone('sub'); S.zone = 'sub'; S.depth = 7900; G.depthTo = null; S.yaw = S.pitch = 0; G.lampOn = false; G.ambTarget = 58; G.lag = scOf('end_leave')?.lag ?? 4; G.linkDead = false; audio.zone('sub', 4); audio.bed('sub_motor', 0, .1); audio.bed('whales', 0, .1); fade(1, 0); fade(0, 4); },
  radio_off: () => { audio.play('radio_switch'); G.lag = null; audio.bed('topside_room', 0, .05); }, ascent_blue: () => { G.rise = 0; $('hud').classList.remove('on'); audio.bed('sub_motor', .7, 6); },
  beacon_on: p => { const id = p.id || order[G.idx]; if (!p.silent) audio.play('beacon_chirp', { pos: anchorPos('beacon_' + id, new THREE.Vector3()) }); },
  music: p => { G.twist = S.t; clearTimeout(G.musicT); if (!G.hushed) { audio.level('amb', 0, .6); clearTimeout(G.quietT); G.quietT = setTimeout(() => { if (!S.holding && !G.hunt && !G.hushed) audio.level('amb', 1, 2); }, ((p.delay || 0) + (audio.manifest[p.id]?.duration || 10) + 2) * 1000); } G.musicT = setTimeout(() => music(p.id, p.gain, p.fade), (p.delay || 0) * 1000); }, music_stop: p => setTimeout(() => music(null, 0, p.fade ?? 2), (p.delay || 0) * 1000),
  hunt: () => { if (G.dread && !G.hunt && opt.scares) { G.dread.hunts++; startHunt(); } }, life_hush: p => { if (G.look === 'floor') G.quietLife = 1e6; G.lifeT = p.seconds || 10; G.lifeNow?.then(h => h?.stop(.4)); }, recorder_play: () => { }, room_drawing_light: () => { }, // the picking up itself does the rest
  room_open: () => { hush(false); audio.play(firstOf('door_rusted', 'hatch')); }, shadow_watch: () => { G.stressTo = .6; audio.play('stare_there', { pos: ui.rel('ahead'), gain: .6, wet: 1 }); },
  lights_out_behind: () => { for (let i = 0; i < 6; i++) audio.play('lamp_small_off_' + (1 + i % 3), { pos: ui.rel('behind').addScaledVector(fwd, -(10 - i * 1.7)), delay: i * 1.5 + Math.random() * .4, wet: 1 }); },
  shadow_near: () => { G.stressTo = .9; audio.bed('arms_stir', .5, 3); }, shadow_pass: () => { audio.bed('arms_stir', 0, 2); audio.play('pass_close'); G.stressTo = 1; },
  fade_out: p => fade(1, p.secs ?? 3), fade_in: p => fade(0, p.secs ?? 3), sound: p => audio.play(p.id, { gain: p.gain ?? 1, pos: world(p) }), credits
};
/** Music comes only when something is uncovered, and leaves again. One piece at a time. */
function music(id, gain = 1, fade = 2) { G.music?.then(h => h?.stop(Math.max(.02, fade))); G.music = id && audio.has(id) ? audio.play(id, { bus: 'music', gain }) : null; if (G.music) G.musicEnd = S.t + (audio.manifest[id].duration || 10); }
/** A whale fills the water, and everything else steps back for it. */
function whale(id) {
  audio.play(id, { gain: 1.15 }); for (const b of ['sub_motor', 'sea_alive', 'ships_storm', 'deep_still']) if (audio.has(b)) audio.bed(b, .25, .8);
  if (!S.holding) audio.level('body', .3, .5); clearTimeout(G.whaleT); G.whaleT = setTimeout(() => { audio.zone(S.zone, 3); if (!S.holding && !G.hushed) audio.level('body', 1, 1); }, (audio.manifest[id]?.duration ?? 8) * 900);
}
const MINE = new Set(['hunt', 'lamp_fail', 'music', 'music_stop', 'life_hush']); // the picture has no part in these, or gets them another way
function cue(name, p) { if (name === 'recorder_play' && G.look === 'floor') G.quietLife = 1e6; const at = CUES[name]; if (at) at(p); if (MINE.has(name) || dir?.strict && name === 'title_end') return; if (!at && audio.has(name)) CUES.sound({ id: name, ...p }); if (name === 'beacon_on') p = { id: order[G.idx], ...p }; try { vis.cue(name, p); } catch (e) { console.warn('cue', name, e); } }

// ---------- each frame
const on = a => !!keys[opt.keys[a]];
const move = () => [(on('right') || keys.ArrowRight ? 1 : 0) - (on('left') || keys.ArrowLeft ? 1 : 0) + stick.x, (on('forward') || keys.ArrowUp ? 1 : 0) - (on('back') || keys.ArrowDown ? 1 : 0) - stick.y];
function cabin(dt) { // on foot inside the Plover
  const s = vis.sub, [mx, mz] = move(), sy = Math.sin(S.yaw), cy = Math.cos(S.yaw); G.crouch = lerp(G.crouch, on('down') ? 1 : 0, 1 - Math.exp(-dt * 8)); if (on('down') !== !!G.low) { G.low = on('down'); if (dt) audio.play('cloth_crouch', { gain: .5 }); }
  tmp.set(mx * cy - mz * sy, 0, -mx * sy - mz * cy); if (tmp.lengthSq() > 1) tmp.normalize(); tmp.multiplyScalar(1.25 * (1 - .45 * G.crouch)); vel.lerp(tmp, 1 - Math.exp(-dt * 9)); vel.y = 0;
  const x = pos.x, z = pos.z; pos.addScaledVector(vel, dt);
  if (s.walk) s.walk(pos, .22, G.crouch); else { const c = s.seat, d = Math.hypot(pos.x - c.x, pos.z - c.z), m = .3; if (d > m) { pos.x = c.x + (pos.x - c.x) / d * m; pos.z = c.z + (pos.z - c.z) / d * m; } pos.y = c.y + .06 - .34 * G.crouch; }
  const went = Math.hypot(pos.x - x, pos.z - z); if (dt && went < 1.5) { G.stepD += went; if (G.stepD > .62) { G.stepD = 0; audio.play('step_metal_' + (1 + (Math.random() * 4 | 0)), { bus: 'body', gain: .45 }); } }
  camera.position.copy(pos); if (opt.mot) camera.position.y += Math.sin(G.stepD / .62 * Math.PI) * .018 * Math.min(1, vel.length());
}
function movement(dt) {
  if (G.stare2) look.x = look.y = 0;
  const k = opt.sen * .0021; S.yaw -= look.x * k; S.pitch = clamp(S.pitch - look.y * k * (opt.inv ? -1 : 1), -1.45, 1.45); look.x = look.y = 0;
  camera.rotation.set(S.pitch, S.yaw, 0);
  if (G.mode === 'sub') { S.pitch = clamp(S.pitch, -1.2, 1.2); camera.rotation.set(S.pitch, S.yaw, 0); cabin(dt); return; }
  if (G.endSub) { S.yaw = clamp(S.yaw, -1.3, 1.3); S.pitch = clamp(S.pitch, -.8, .7); placeInSub(); return; }
  const f = tmp.set(0, 0, -1).applyEuler(camera.rotation), r = tmp2.set(1, 0, 0).applyEuler(camera.rotation), a = new THREE.Vector3();
  const [mx, mz] = move();
  a.addScaledVector(f, mz).addScaledVector(r, mx); a.y += (on('up') ? 1 : 0) - (on('down') ? 1 : 0); if (a.lengthSq() > 1) a.normalize();
  if (G.noMove) a.set(0, 0, 0);
  // Water: slow to start, slow to stop, with a stroke you can feel.
  const stroke = 1 + .22 * Math.sin(S.t * 2.6); G.ease = lerp(G.ease ?? 1, dir.telling ? dir.behind ? .44 : .6 : 1, 1 - Math.exp(-dt * .8)); vel.addScaledVector(a, dt * 3.6 * stroke * G.ease); /* she swims slower while the story is being told, so it is not left behind */ vel.y -= dt * .06; vel.multiplyScalar(Math.exp(-dt * 1.35));
  pos.addScaledVector(vel, dt); const c = vis.collide(pos, .6); tmp.copy(c).sub(pos); if (tmp.lengthSq() > 1e-8) { const n = tmp.normalize(), d = vel.dot(n); if (d < 0) vel.addScaledVector(n, -d); } pos.copy(c);
  camera.position.copy(pos);
  if (opt.mot) { const s = S.t; camera.position.y += Math.sin(s * .9) * .05; camera.rotation.z = Math.sin(s * .55) * .012 - clamp(vel.dot(r), -2, 2) * .012; camera.rotation.x += Math.sin(s * .7) * .006; }
}
function body(dt) { // breath, heart, held breath, sonar
  const speed = vel.length(); G.stressTo ??= .15; const want = clamp(G.stressTo + speed * .06, 0, 1); S.stress = lerp(S.stress, want, 1 - Math.exp(-dt * .3));
  const want2 = opt.holdToggle ? G.holdOn : on('hold'), hold = want2 && (G.mode === 'dive' || G.mode === 'sub') && G.held < 14; if (!hold && G.held >= 14) { G.holdOn = false; if (!on('hold') || opt.holdToggle) G.held = 0; }
  if (hold !== S.holding) {
    S.holding = hold; $('held').classList.toggle('on', hold); $('lungs').classList.toggle('on', hold); document.body.classList.toggle('held', hold); if (audio.has('breath_strain')) audio.bed('breath_strain', hold ? .4 : 0, .5); listenIn(hold); if (hold && !G.noBreath) audio.play('breath_hold'); if (!G.hushed) { audio.level('body', hold ? 0 : 1, hold ? .08 : .4); audio.level('amb', hold ? .12 : G.hunt ? .1 : 1, hold ? .17 : .27); }
    // From the whale fall on, somebody goes on breathing for a moment after you stop.
    if (dir.strict && hold && G.look === 'fall' && !G.hunt && !G.otherBreath) { G.otherBreath = true; audio.play('breath_other', { pos: ui.rel('behind'), delay: .9 }); }
    if (!dir.strict && hold && G.idx >= 5 && G.idx < 8) audio.play('breath_other', { pos: camera.position.clone().addScaledVector(fwd, -3).add(new THREE.Vector3(.6, -.4, 0)), delay: .9, gain: .7 });
    if (!hold) { G.held = 0; if (!G.noBreath) audio.play(G.heldFor > 5 ? 'breath_gasp' : 'breath_out', { bus: 'sfx' }); G.breathT = .5; }
  }
  if (hold) { G.held += dt; G.heldFor = G.held; $('air').style.strokeDashoffset = 100 * G.held / 14; $('held').classList.toggle('low', G.held > 9.5); }
  const period = lerp(5.4, 2.5, S.stress);
  if (!hold && G.mode === 'dive' && G.idx > 0) {
    const b = G.breathT; G.breathT = (b + dt / period) % 1; S.breath = .5 - .5 * Math.cos(G.breathT * Math.PI * 2);
      }
  G.strokeT = (G.strokeT || 0) - dt; if (G.mode === 'dive' && !G.noSteps && speed > .7 && G.strokeT <= 0) { G.strokeT = 2.42; audio.play('swim_' + (1 + (Math.random() * 4 | 0)), { bus: 'body', gain: .5 }); }
  G.pingCd -= dt; if (S.ping) { S.ping.radius += dt * 15; S.ping.strength = clamp(1.15 - S.ping.radius / 75, 0, 1); if (S.ping.radius > 86) S.ping = null; }
}
/** With her own breath out of the way, the sea draws back and something else can be heard. */
function listenIn(on) {
  clearTimeout(G.earT); const id = G.mode === 'dive' && G.idx <= 7 && !G.hushed ? order.indexOf(G.look) >= order.indexOf('narrows') ? 'listen_deep' : 'listen_upper' : null;
  if (on && id && audio.has(id) && (audio.load(id), true)) G.earT = setTimeout(() => { if (S.holding) audio.bed(G.ear = id, 1, .7); }, 200); else if (G.ear) { audio.bed(G.ear, 0, .6); G.ear = null; }
}
function sonar() {
  if (G.mode !== 'dive' || G.pingCd > 0 || G.noPing) return; G.pingCd = 6.5; S.ping = { origin: pos.clone(), radius: .5, strength: 1 }; G.pinged = true; audio.play('ping');
  // Deeper down the echo comes back from the wrong place, and a little too soon.
  // It always answers from the way on, so the ear can follow it.
  const late = G.idx >= 4, p = vis.path.curve.getPointAt(Math.min(1, G.u + 20 / vis.path.curve.getLength()), new THREE.Vector3()); audio.play(late ? 'ping_return_wrong' : 'ping_return', { pos: p, delay: late ? Math.max(.25, 2.4 - G.idx * .28) : 2.4, gain: late ? 1.2 : .7, wet: 1 });
}
let hudT = 0;
function hud(dt) {
  S.ambient = lerp(S.ambient, G.ambTarget, 1 - Math.exp(-dt * .55)); hudT -= dt; if (hudT > 0) return; hudT = .12;
  $('h-depth').textContent = Math.round(S.depth).toLocaleString('en-US'); const a = Math.round(S.ambient + (S.ambient > 5 ? Math.random() * 1.6 - .8 : 0)); $('h-amb').textContent = String(a).replace('-', '\u2212');
  $('h-lag').textContent = G.lag == null ? '--' : G.lag.toFixed(1); trace($('h-wave'), S.ambient / 62, S.t, '#8fd6c9', 1.5);
}
function trace(cv, amp, t, col, w, y = .5) {
  const c = cv.getContext('2d'), W = cv.width, H = cv.height; c.clearRect(0, 0, W, H); c.strokeStyle = col; c.lineWidth = w; c.beginPath(); amp = Math.max(0, amp);
  for (let x = 0; x <= W; x += 2) { const q = x * .045; const n = Math.sin(q * 1.7 + t * 3) * .4 + Math.sin(q * 4.3 - t * 5.1) * .3 + Math.sin(q * 9.7 + t * 8.3) * .22 + (Math.random() - .5) * .35; c.lineTo(x, H * y + n * amp * H * .42); }
  c.stroke();
}
let last = 0, slow = 0, frames = 0;
function step(dt) {
  S.t += dt;
  G.fade += clamp(G.fadeTo - G.fade, -dt * G.fadeRate, dt * G.fadeRate); $('shade').style.opacity = G.fade;
  if (G.unhush && S.t > G.unhush) { G.unhush = 0; hush(false); }
  if (hintT > 0 && (hintT -= dt) <= 0) $('hint').classList.remove('on');
  if (G.mode === 'menu') menuCam(dt);
  else {
    movement(dt); camera.updateMatrixWorld(); fwd.set(0, 0, -1).applyQuaternion(camera.quaternion); up.set(0, 1, 0).applyQuaternion(camera.quaternion);
    body(dt); audio.listener(camera.position, fwd, up); compass();
    glimpse(dt); shaken(dt); if (G.mode === 'sub') subRide(dt); else if (G.mode === 'dive') dive(dt);
    endings(dt);
    S.lamp = G.lampFade ? Math.max(0, S.lamp - dt / G.lampFade) : lerp(S.lamp, G.lampOn && !G.lampDead && !G.torchCut ? 1 : 0, 1 - Math.exp(-dt * (G.torchCut ? 60 : 9))); torch(dt);
    dir.update(dt, { progress: S.progress, arrived: G.arrived, near, look: looking, force: G.passed, get held() { return G.held; }, get pinged() { return G.pinged; }, get use() { return G.use; }, set use(v) { G.use = v; } });
    const says = dir.speaker === 'nell'; if (says !== G.says) { G.says = says; audio.breathe(says ? 0 : 1, says ? .05 : .17); } // nobody breathes over their own words
    afterDirector(dt); updateChoice(dt); hud(dt); G.pinged = false; G.use = false;
  }
  S.velocity.copy(vel); vis.update(dt, S);
}
const SILL = 7900;
function subRide(dt) {
  // The dive waits for the talking, so nobody misses a line, and never stands still for long.
  const left = dir.reqLeft().length; G.subT += dt * (dir.busy && G.subT / G.subLen > .93 ? 0 : 1); S.progress = clamp(G.subT / G.subLen, 0, 1);
  const p = S.progress; S.depth = SILL - 210 * Math.pow(1 - p, 1.15); G.drop = Math.max(0, (G.drop || 0) - dt); G.lag = G.drop > 0 && G.drop < 2.6 ? null : S.depth / SILL * (scOf('sub')?.lag ?? 4); G.ambTarget = scOf('sub')?.ambient ?? 62; // the last couple of hundred metres, at the pace of a real one
  if (p >= 1 && !left && !dir.busy && !G.leaving) { G.leaving = true; fade(1, 3); audio.play('fluid_fill'); setTimeout(() => { G.leaving = false; store.set('save', { i: 1 }); enterDive(1); }, 5200); }
}
/** The first drawing in the Room she has not looked at yet. One that is missing from the place does not count. */
const drawingLeft = () => dir.active.find(a => /^room_drawing_/.test(thing(a.b)) && ['wait', 'ask'].includes(a.state) && vis.anchors[thing(a.b)]);
/** The headset in the Room. It must work from any side, at any moment, whatever is still being said, and in the end without her. */
function headset(dt) {
  if (G.idx > ROOM || G.look !== 'room' && near('headset') > 4) { G.roomT = 0; return ''; }
  const beat = dir.active.find(a => a.b.trigger.target === 'headset'), taken = G.idx === ROOM && beat && !['wait', 'ask'].includes(beat.state), close = near('headset') < 6;
  if (taken && dir.talking) { G.roomT = 0; return ''; }
  G.roomT = dir.talking ? G.roomT || 0 : (G.roomT || 0) + dt; if (taken) { if (G.roomT > 20) { cue('room_collapse', {}); vis.cue('room_open', {}); useBeacon(); } return ''; } // should its own scene ever fail, the way still opens
  if (drawingLeft() && G.idx === ROOM && G.roomT < 60) return ''; // first the drawings
  if (!(close && G.use) && G.roomT < 30) return close ? beat?.b.trigger.prompt || 'Pick up' : '';
  G.use = false; G.roomT = 0; if (G.idx < ROOM) { dir.stop(); for (let k = G.idx; k < ROOM; k++) vis.cue('beacon_on', { id: order[k], instant: true }); section(ROOM); state(ROOM); G.arrived = true; }
  audio.play(firstOf('switch_big', 'radio_switch')); dir.take('headset'); return '';
}
function dive(dt) {
  const u = nearestU(pos, Math.max(0, G.u0 - .03), G.u1); G.u = u; const span = G.u1 - G.u0; const b = cpOf(order[G.idx]);
  // Being lost is annoying, not frightening: offer help after half a minute without progress.
  if (u > (G.bestU ?? 0) + .002 || G.arrived || dir.busy) { G.bestU = Math.max(G.bestU ?? 0, u); G.lostT = 0; } else if ((G.lostT = (G.lostT || 0) + dt) > 30) { G.lostT = -30; hint('lost', true); }
  S.progress = span > 1e-4 ? clamp((u - G.u0) / span, 0, 1) : 1; S.depth = SILL - pos.y; // a metre swum is a metre on the gauge
  if (vis.zoneAt) { const z = vis.zoneAt(pos.z); if (z !== G.look) { G.look = z; vis.setZone(z); } }
  // A light that was missed or left early must never stop the story. Beyond it, the rest plays while she swims on.
  const by = b.position.z - pos.z, gate = G.idx < order.indexOf('room');
  const last = b.id === 'floor'; G.idle = last && !dir.busy ? (G.idle || 0) + dt : 0;
  if (last && (!G.arrived && G.idle > 9 && dir.nudge() || G.idle > 75 && dir.nudge(true))) G.idle = 0; // his voice goes on, even if she stands still
  if (!G.arrived && (pos.distanceTo(b.position) < (last ? 16 : 8) || (gate || last) && by > 1 || G.idle > 40)) arrive(gate && by > 12); // on the open Floor, seeing him is enough, and so is waiting
  if (gate && by > 12) G.passed = true;
  if (G.idx === ROOM && (anchorPos('headset')?.z ?? b.position.z) - pos.z > 6) { // there is space to swim round the desk: then what she passed by comes to her, and nothing is left waiting
    if (dir.strict) { if (!G.swept) { G.swept = true; dir.take('headset'); } } else { cue('headset_on', {}); cue('room_collapse', {}); useBeacon(true); state(G.idx); return; }
  }
  if (G.passed) { const n = cpOf(order[G.idx + 1]); if (pos.distanceTo(n.position) < 9 || n.position.z - pos.z > 4) { vis.cue('beacon_on', { id: b.id, instant: true }); useBeacon(true); state(G.idx); } /* the next light answers as soon as she reaches it; what they were saying goes on */ }
  scares(dt); life(dt); listening(dt); reading(dt);
}
function afterDirector(dt) {
  const id = order[G.idx]; let text = '';
  if (G.mode === 'sub' && !askNow?.answer) hands();
  if (G.mode === 'dive' && G.arrived && G.idx < order.length - 1) {
    const done = !dir.reqLeft().filter(a => a.b.trigger.type !== 'progress').length, d = near('beacon_' + id);
    const own = dir.active.find(a => a.b.trigger.type === 'interact' && a.b.trigger.target === 'beacon_' + id), lit = G.passed || own && !['wait', 'ask'].includes(own.state); // the script gave this beacon its own scene
    if (done && !dir.busy && !askNow && (own || G.passed || id === 'room')) useBeacon();
    else if (!lit && !askNow && id !== 'room' && d < 5) { // the light answers at once, whatever is still being said
      text = scOf(id)?.beaconPrompt || 'Touch the light'; if (G.use) { G.use = false; text = ''; if (done && !dir.busy) useBeacon(); else { G.passed = true; cue('beacon_on', { id }); if (dir.strict) dir.leave('beacon_' + id); } }
    }
  }
  hum(); if (askNow && askNow.target !== 'headset') text = askNow.text; if (G.mode === 'dive') text = headset(dt) || text; if (G.choice) text = ''; const f = !text && fishNear(); if (f) prompt(f.text, 'fish'); else if (!text && G.hand) prompt(G.hand); else prompt(text);
  G.inspect = false;
  if (!dir.strict && G.mode === 'end' && !dir.reqLeft().length && !dir.busy) credits();
}
// ---------- things to touch
const HAND = { sub_lights: 'Cabin lights', sub_radio: 'Radio', sub_valve: 'Turn the valve', sub_locker: 'Locker', sub_wheel: 'Turn the wheel', sub_tape: 'Tape machine' };
function hands() { // the cabin's controls work whenever you reach them; the ones she talks about wait until nobody is talking
  let best = null, bd = .92; G.hand = ''; // the one nearest the middle of the view
  for (const n in vis.anchors) if (/^sub_/.test(n)) { const b = scOf('sub').beats.find(b => b.trigger.target === n); if (!HAND[n] && !(b && !dir.done(b.id))) continue; if (dir.busy && b?.lines?.length && !dir.done(b.id)) continue; if (near(n) > 1.7) continue; const d = anchorPos(n).sub(camera.position).normalize().dot(fwd); if (d > bd) { best = n; bd = d; } }
  if (!best) return; const b = scOf('sub').beats.find(b => b.trigger.target === best); G.hand = b?.trigger.prompt || HAND[best] || 'Use';
  if (G.use) { G.use = false; vis.cue('sub_use', { id: best }); if (best === 'sub_radio') { G.radio = !G.radio; audio.bed('whales', G.radio ? 1.4 : 0, 1.2); } audio.play(firstOf('switch_big', 'radio_switch')); dir.touch(best); }
}
const HUM = 'find_ringstone_hum';
function hum(stop) { // the holed stone is heard before it is seen; a hand on it ends the sound for good
  let v = 0, i = stop || G.mode !== 'dive' ? -1 : vis.finds?.findIndex(f => f.kind === 'ringstone' && f.visible) ?? -1;
  if (i >= 0 && !G.fishSaid['find_ringstone' + i]) v = Math.round(clamp(1 - (vis.finds[i].position.distanceTo(camera.position) - 2) / 14, 0, 1) ** 2 * 20) / 20;
  if (v !== (hum.was || 0)) { hum.was = v; audio.bed(HUM, v, stop ? .012 : .6); }
}
function fishNear() { // the animal or sea bed find nearest the middle of the view, and what a click on it does
  G.hand = G.mode === 'sub' ? G.hand : ''; if (G.mode !== 'dive' || G.choice) return null; let best = null, top = .86;
  if (G.findSay) { const f = G.findSay, late = S.t - f.t; if (late > 25) G.findSay = null; else if (late >= 0 && !dir.busy) { G.findSay = null; dir.say(f.lines, f.key); } } // she waits for a gap before she speaks of it
  const said = k => G.fishSaid[k] || 0, look = (o, i, fish) => {
    if (!o.visible) return; tmp.copy(o.position).sub(camera.position); const d = tmp.length(); if (d > (o.range ?? 4) + .8) return; const dot = tmp.normalize().dot(fwd) - d * .004; if (dot < top) return;
    const k = (fish ? script.fish : script.finds)?.[o.kind], key = (fish ? 'fish_' : 'find_') + o.kind, lines = k?.lines?.[said(key)]; if (fish ? !lines : o.once && G.fishSaid[key + i]) return;
    top = dot; best = { o, i, fish, key, lines: fish || lines?.every(l => audio.has(l.id)) ? lines : null, text: fish ? 'look at the ' + k.name.toLowerCase() : (o.verb || 'look at') + ' ' + o.name };
  };
  vis.fish?.forEach((f, i) => look(f, i, true)); vis.finds?.forEach((f, i) => look(f, i, false)); if (!best) return null;
  if (!G.inspect || S.t < (G.touchT || 0)) return best;
  G.touchT = S.t + .8; const at = best.o.position.clone(); if (best.lines || best.fish) G.fishSaid[best.key] = said(best.key) + 1; if (!best.fish) { G.fishSaid[best.key + best.i] = 1; if (best.o.kind === 'ringstone') hum(true); }
  vis.cue(best.fish ? 'fish_touch' : 'find_touch', { index: best.i }); audio.play(best.fish ? 'fish_flick_' + (1 + (Math.random() * 3 | 0)) : best.key, { pos: at, gain: .8 });
  if (best.lines) { G.findSay = { t: S.t + (best.fish ? 0 : 1), lines: best.lines, key: best.key }; G.touchT = S.t + 1.3; } return null; // a find answers her hand first, then she speaks
}

// The sea and her own body drop away just before a fright, and creep back after it.
const lull = (v, tc) => { if (!G.hushed) for (const n of ['amb', 'body']) audio.level(n, v, tc); };
// ---------- after a fright: her voice, breath and heart take a while to come back
function frighten(secs) {
  G.shaken = 1; G.calm = secs; G.rattle = 10; const say = b => (b?.lines || []).filter(l => l.who === 'nell' && !l.copy).forEach(l => (l.clips || [l.id]).forEach(c => audio.has(c + '__shaken') && audio.load(c + '__shaken')));
  scOf(order[G.idx])?.beats.forEach(say); scOf(order[G.idx + 1])?.beats.forEach(say);
}
const breathOf = z => Object.keys(audio.manifest).filter(k => /^(breath|heart)_/.test(k) && audio.manifest[k].loop && audio.manifest[k].zones?.includes(z));
function shaken(dt) {
  if (!(G.shaken > 0)) return; G.shaken = Math.max(0, G.shaken - dt / G.calm); const k = G.shaken, zone = G.mode === 'sub' ? 'sub' : G.look; S.stress = Math.max(S.stress, k);
  if (opt.mot) { camera.position.x += Math.sin(S.t * 23) * .006 * k; camera.position.y += Math.sin(S.t * 29 + 1) * .006 * k; }
  if (G.rattle > 0 && (G.rattle -= dt) <= 0) { // one more thing she can't help saying
    const x = !dir.talking && !askNow && !G.choice && (script.shaken || []).find(x => !G.rattled[x.id] && x.zones.includes(zone) && x.lines.every(l => audio.has(l.id))); if (x) { G.rattled[x.id] = 1; dir.say(x.lines, 'shaken_' + x.id, { before: .1, after: 2 }); } else if (dir.talking && G.shaken > .5) G.rattle = 1;
  }
  if ((G.shT = (G.shT || 0) - dt) > 0 && k > 0) return; G.shT = .5; const ease = Math.min(1, k * 1.6);
  if (audio.has('breath_shaken') || audio.has('breath_fast')) audio.bed(firstOf('breath_shaken', 'breath_fast'), G.noBreath || G.mode === 'end' ? 0 : ease, .8); audio.bed('heart_fast', G.noHeart || G.mode === 'end' ? 0 : ease, .8);
  for (const b of breathOf(zone)) audio.bed(b, (/^breath/.test(b) ? G.noBreath : G.noHeart) || G.mode === 'end' ? 0 : 1 - ease, 1.2);
}

const soon = (lines, at) => Math.max(.05, at - (lines[0].pause ?? .3)); // so that she starts to speak at that moment, her own pause included
// ---------- the scares: a few in a dive, well apart, and never when they are expected
const SCARES = { most: [3, 4], first: [30, 80], apart: [80, 140] }, between = ([a, b]) => a + Math.random() * (b - a); // seconds
const DUE = [0, 0, 0, 1, 1, 2, 3, 3]; // how many she should have had by each place
const FRIGHTS = () => [...new Set([...(script.scares || []).map(x => x.id), ...(vis.frights || [])])];
function planScares() {
  const last = scOf('floor')?.beats.find(b => b.cues?.some(c => c.name === 'dark' && c.params?.id === 'snatch')); if (last) { last.trigger.at = .74 + Math.random() * .05; for (const l of last.lines) { l.fear = true; l.pause = 3.4; } }
  G.dread = { t: 0, next: between(SCARES.first), most: SCARES.most[Math.random() * SCARES.most.length | 0], gap: 1 + Math.random() * 5, bag: [], last: '', soft: false, calm: 0, pre: 0, said: {}, n: 0, hunts: 0 }; G.hunt = null; }
function scares(dt) {
  const D = G.dread; if (!D || !vis.glimpse) return; if (!opt.scares) { if (G.hunt) { endHunt(false); } dir.wait(false); D.pre = D.dark = 0; G.torchCut = false; return; }
  if (D.dark > 0) { const was = D.dark; D.dark -= dt; if (was > .6 && D.dark <= .6) audio.play(firstOf('torch_back', 'lamp_on')); if (D.dark < .24) G.torchCut = false; if (D.dark <= 0) { S.lamp = 1; strike(D); } return; }
  if (D.pre > 0) { if ((D.pre -= dt) <= 0) strike(D); return; }
  if (G.hunt) { hunt(dt, D); return; }
  secrets(dt);
  const z = order.indexOf(G.look); if (z < 2 || z > 7 || G.gl || G.choice || G.reading) { dir.wait(false); return; }
  // a hunt counts as one of them; a quick diver who is behind for this place waits less, but never under 45 seconds
  const had = () => D.n + (dir.strict ? D.hunts : 0), behind = dir.strict && had() < DUE[z];
  if ((D.t += dt) < (behind ? Math.min(D.next, 45) : D.next)) return;
  dir.wait(true); if (dir.talking || askNow?.answer || S.holding) { D.calm = 0; return; } // the next thing to be said waits until this has happened
  if ((D.calm += dt) < D.gap) return;
  D.t = D.calm = 0; D.next = between(dir.strict ? [75, 125] : SCARES.apart); D.gap = 1 + Math.random() * 5; dir.wait(false);
  const x = (had() >= D.most || !D.soft && !behind && Math.random() < .3) && G.glimpses?.find(x => x.s.zones.includes(G.look)); D.soft = !!x; if (x) { openGlimpse(x); return; }
  if (!D.bag.length) D.bag = FRIGHTS().sort(() => Math.random() - .5); if (D.bag[0] === D.last && D.bag[1]) D.bag.push(D.bag.shift());
  if (dir.strict && S.t - (G.twist ?? -99) < 20) { D.t = D.next - 3; return; } // never on top of something she has just learned
  if (z >= (dir.strict ? 5 : 4) && had() < D.most && !D.hunted && D.hunts < 3 && (!D.hunts || Math.random() < .5)) { D.hunted = true; D.hunts++; startHunt(); return; } D.hunted = false;
  if (had() >= D.most) return;
  const fits = D.bag.findIndex(id => id !== D.last && (script.scares || []).find(s => s.id === id)?.zones.includes(G.look) !== false); D.last = D.id = D.bag.splice(Math.max(0, fits), 1)[0];
  if (D.id === 'lampout') { G.lampOn = true; G.torchCut = true; D.dark = 2.4 + Math.random() * 1.6; audio.play(firstOf('torch_stutter_' + (1 + (Math.random() * 3 | 0)), 'lamp_off')); lull(.2, .3); } else { D.pre = .6; lull(.04, .16); }
}
// ---------- hunts: it follows sound. Breath, haste and sonar draw it in; holding still and holding her breath lose it.
const HUNT = { loud: 15, quiet: 3.6 }; // seconds of ordinary noise until it has her, seconds of silence until it has lost her
function startHunt() {
  G.hunt = { t: 0, k: 0, safe: 0, next: .4, a: S.yaw + 2 + Math.random() * 2.3, dir: Math.random() < .5 ? 1 : -1, pos: new THREE.Vector3() };
  // The sea goes. Her own breath stays, and is loud.
  if (!G.hushed) audio.level('amb', .1, 1.2);
  audio.play(firstOf('near_approach', 'arm_drag_1')); hint('hunt', shown.has('hunt') && !G.huntHeld);
}
function hunt(dt, D) {
  const h = G.hunt, fast = vel.length(); h.t += dt; dir.wait(true);
  if (S.holding) { h.safe += dt * (fast < 1 ? 1 : .55); h.k = Math.max(0, h.k - dt * .05); } else { h.safe = Math.max(0, h.safe - dt * .8); if (h.t > 2.5 && !dir.talking) h.k += dt / HUNT.loud * (1 + fast * .22) + (G.pinged ? .3 : 0); }
  h.a += h.dir * dt * (.22 + h.k * .5); const r = 13 - h.k * 9.5, ear = 6 - h.k * 3; h.pos.set(Math.sin(h.a) * r, .8 + Math.sin(h.t * .6) * .7, Math.cos(h.a) * r).add(camera.position); vis.cue('hunt', { k: h.k, position: h.pos });
  S.stress = Math.max(S.stress, .35 + h.k * .65); if ((h.next -= dt) <= 0) { h.next = 3.4 - h.k * 1.9 + Math.random() * .6; const at = h.pos.clone().sub(camera.position).setLength(ear).add(camera.position); if (S.holding && audio.has('near_search_1')) { if (!h.felt) { h.felt = 1; h.next = 3.2; audio.play('near_search_' + (1 + (Math.random() * 2 | 0))); } } else { h.felt = 0; if (h.t > 5) audio.play(Math.random() < .5 ? 'arm_drag_1' : 'arm_drag_2', { pos: at, gain: .7 + h.k * .9, wet: .4 }); } }
  if (h.safe >= HUNT.quiet || G.choice || order.indexOf(G.look) > 7) endHunt(false); else if (h.k >= 1) { endHunt(true); D.t = 0; D.id = ['rush', 'visor', 'lurch', 'bolt'].find(x => FRIGHTS().includes(x)); D.pre = .5; lull(.04, .16); }
}
function endHunt(caught) {
  const h = G.hunt; if (!h) return; G.hunt = null; if (!caught) G.huntHeld = true; vis.cue('hunt_end', { caught }); if (caught) dir.skip('narrows_hide'); dir.wait(false);
  if (!caught) { audio.play(firstOf('near_lost', 'pass_close')); if (!G.hushed) setTimeout(() => { if (!S.holding && !G.hunt) audio.level('amb', 1, 2); }, 5000); dir.hush(3.5); }
}
// ---------- what lives down here: a click, a grunt, something small on the rock, and long silences between
const SOFT = ['life_snaps_1', 'life_snaps_2', 'life_scuttle_1', 'life_scuttle_2'], ALIVE = [...SOFT, 'life_drum_1', 'life_drum_2', 'life_drum_3', 'life_grunt_1', 'life_grunt_2', 'life_quack', 'life_fluke'];
const LIFE = { sill: [ALIVE, 25, 50], garden: [ALIVE, 25, 50], array: [ALIVE, 50, 90], narrows: [ALIVE, 50, 90], fall: [SOFT, 90, 150], station: [SOFT, 90, 150], floor: [SOFT, 40, 60, .5] };
function life(dt) {
  const L = LIFE[G.look]; if (!L) return; if (G.look === 'floor' && (G.quietLife || !dir.strict)) { if (G.quietLife > 0 && G.quietLife < 900) G.quietLife = Math.max(0, G.quietLife - dt); if (G.quietLife || !dir.strict) return; } if (G.hunt || G.gl || G.hushed || G.sinceScare < 12) { G.lifeT = Math.max(G.lifeT, 10); return; }
  if ((G.lifeT -= dt) > 0 || dir.talking || G.music && S.t < G.musicEnd) return; G.lifeT = L[1] + Math.random() * (L[2] - L[1]);
  const of = L[0].filter(audio.has), a = Math.random() * 6.3; if (of.length) G.lifeNow = audio.play(of[Math.random() * of.length | 0], { pos: new THREE.Vector3(Math.sin(a) * 5.5, -1.2, Math.cos(a) * 5.5).add(camera.position), wet: 0, gain: L[3] ? G.snatched ? .3 : L[3] : 1 });
}
/** Holding her breath at any other time: the nearest thing she has not found yet makes itself heard, and the compass marks it. */
function unfound() {
  let best = null, bd = 34; const see = (p, key) => { const d = p.distanceTo(pos); if (d < bd && d > 1.5) { bd = d; best = { p, d, key }; } };
  for (const a of dir.active) if (['wait', 'ask'].includes(a.state) && /^(recorder|room_drawing|drawing)_|^console$/.test(thing(a.b)) && vis.anchors[thing(a.b)]) see(anchorPos(thing(a.b), new THREE.Vector3()), 'story');
  (vis.finds || []).forEach((f, i) => { if (f.visible && !G.fishSaid['find_' + f.kind + i] && !G.fishSaid['find_' + f.kind]) see(f.position, 'find'); }); return best;
}
function listening(dt) {
  if (!S.holding || G.mode !== 'dive' || G.hunt || G.held < .9) { G.heard = null; G.heardT = 0; return; }
  if ((G.heardT -= dt) > 0) return; G.heardT = 1.9; G.heard = unfound(); if (G.heard) audio.play(firstOf('listen_ping', 'lure_tap'), { pos: G.heard.p.clone().sub(camera.position).setLength(Math.min(G.heard.d, 7)).add(camera.position), gain: 1.3 - G.heard.d / 50, wet: .9 });
}
/** Something only a curious player finds. It is not one of the three or four, and nothing points to it. */
function secrets(dt) {
  const x = script.secrets?.find(x => x.zone === G.look && x.trigger.type === 'look_up' && !G.secret[x.id]); if (!x) return;
  if (vis.ceiling === false) { G.upT = 0; return; }
  const up = S.pitch > x.trigger.pitch * Math.PI / 180, busy = dir.talking || G.hunt || G.gl || G.reading || G.torchCut || dir.speaker || S.holding || G.sinceScare < 12;
  G.upT = up && !busy ? (G.upT || 0) + dt : 0; if (G.upT < x.trigger.hold) return;
  G.secret[x.id] = true; G.dread.t = 0;
  // Her own sounds stop dead first. It comes out of that, the torch goes, and only then does she find her voice.
  lull(0, .02); audio.play(firstOf('sting_' + x.id, 'sting_bolt'), { wet: 0 }); dir.hush(4);
  soonAt(.45, () => { G.sinceScare = 0; G.shake = 1.6; S.stress = 1; for (const c of x.cues) cue(c.name, c.params || {}); });
  soonAt(1.64, () => { G.torchCut = true; }); soonAt(3.1, () => { G.torchCut = false; audio.play(firstOf('torch_back', 'lamp_on')); lull(1, 1.4); });
  soonAt(1.75, () => { audio.play(firstOf('nell_gasp_1', 'nell_yelp_1'), { bus: 'voice' }); frighten(60); });
  soonAt(3.2, () => { if (x.lines?.every(l => audio.has(l.id))) dir.say(x.lines, 'scare_' + x.id, { before: x.lines[0].pause ? .05 : .5, after: 6 }); else dir.hush(6); });
}
function strike(D) {
  const id = D.id, s = [...(script.scares || []), ...(script.secrets || [])].find(x => x.id === id), cues = s?.cues || [{ name: 'scare', params: { id } }]; lull(1, 1.4); D.n++;
  G.sinceScare = 0; G.shake = 1.6; S.stress = 1; const own = firstOf('sting_' + id, 'scare_' + id, 'sting_bolt'); if (own) audio.play(own, { gain: 1, wet: .3 });
  for (const c of cues) if (!c.at) cue(c.name, c.params || {}); else setTimeout(() => G.mode === 'dive' && cue(c.name, c.params || {}), c.at * 1000);
  audio.play(['nell_scream', 'nell_yelp_1', 'nell_yelp_2'].filter(audio.has)[Math.random() * 3 | 0] || 'nell_scream', { bus: 'voice', delay: .15 }); frighten(60);
  const l = !D.said[id] && s?.lines?.every(l => audio.has(l.id)) && s.lines; D.said[id] = 1; if (l?.length) dir.say(l, 'scare_' + id, { before: soon(l, 2.4), after: 6 }); else { audio.play('nell_shaky_1', { bus: 'voice', delay: 2.2 }); dir.hush(8); }
}

// Something waits just past the edge of the view. Look at it and it is there; blink and it is not.
const gAt = new THREE.Vector3(), gDir = new THREE.Vector3();
function planGlimpses(i) { // about four of the six, so no two dives are the same
  const all = (script.glimpses || []).filter(g => g.zones.some(z => order.indexOf(z) >= Math.max(0, i - 1))).sort(() => Math.random() - .5); G.glimpses = all.map(s => ({ s, t: 0, at: (s.after ?? 18) + Math.random() * 25 })); G.gl = null;
}
function blink(then) { audio.play('blink', { gain: .6 }); $('lids').classList.add('shut'); G.blinkT = { t: .1, then }; }
const showIt = g => { if (vis.glimpse) vis.glimpse.show(g.s.id, gAt, g.k); };
function goneIt(g, secs) { if (vis.glimpse) vis.glimpse.hide(); lull(1, 1.4); G.gl = null; if (secs) G.sinceScare = 0; }
/** She hits the dead torch with the flat of her hand. Every blow does something different, and the last bright one is the end of it. */
const BLOWS = [[.3, .12], [.5, .45], [0, 0], [.95, .24]], BLOWS_SHORT = [[.16, .1], [.28, .14]]; // how bright, how long
function hitTorch(secs) {
  const short = !secs, d = secs || 0, hits = short ? [.35, .7] : [.4, Math.max(1, d * .48), Math.max(1.6, d * .7), Math.max(2.3, d + .3)];
  G.hits = { t: 0, n: 0, hits, short, lit: 0, k: 0 }; vis.cue('torch_hit', { hits, short });
}
function torchHits(dt) {
  if (G.fail > 0) { // first it stutters by itself, then goes out, and waits for her
    G.failT += dt; const t = G.failT, n = Math.sin(t * 15) + Math.sin(t * 8.7); if (!G.hits) S.lamp = t < 2.7 ? S.lamp * (n < t * 1.3 - 2 ? .06 : 1 - t * .15) : 0;
    if (t >= 2.7 && !G.failEnd) { G.failEnd = true; audio.play(firstOf('torch_die', 'lamp_off')); }
    if (t > 9 && !G.hits) hitTorch(3.2);
  }
  const h = G.hits; if (!h) return; h.t += dt; h.lit -= dt;
  while (h.n < h.hits.length && h.t >= h.hits[h.n]) {
    const [k, secs] = (h.short ? BLOWS_SHORT : BLOWS)[h.n]; h.n++; h.k = k; h.lit = secs; G.shake = Math.max(G.shake || 0, .25);
    audio.play(firstOf('torch_hit_' + h.n, 'torch_hit', 'glove_tap', 'lamp_off'), { gain: 1.1, wet: .1 }); if (k && audio.has('torch_stutter_' + h.n)) audio.play('torch_stutter_' + h.n, { gain: .6 });
  }
  S.lamp = h.lit > 0 ? h.k * (.75 + .25 * Math.sin(h.t * 19)) : 0;
  if (h.n === h.hits.length && h.lit <= 0) { S.lamp = 0; G.hits = null; if (G.fail > 0) { G.fail = 0; G.failEnd = false; G.lampDead = true; } }
}
/** Her torch gives out: it stutters, catches, and then does not. Trying it again only gets a spark. */
function torch(dt) {
  if (dir.strict && (G.fail > 0 || G.hits)) { torchHits(dt); return; }
  if (G.fail > 0) {
    G.failT += dt; const k = G.failT / G.fail, n = Math.sin(G.failT * 15) + Math.sin(G.failT * 8.7) + Math.sin(G.failT * 5.1); S.lamp *= n < k * 4.4 - 2.2 ? .06 : 1 - k * .5;
    if (n < k * 4.4 - 2.2 !== !!G.failOff) { G.failOff = !G.failOff; const id = 'torch_stutter_' + (1 + (Math.random() * 3 | 0)); if (G.failOff && !G.failEnd && Math.random() < .35 && audio.has(id)) audio.play(id, { gain: .7 }); }
    const end = G.fail - G.failT; if (end < 3.65 && !G.failEnd) { G.failEnd = true; audio.play(firstOf('torch_die', 'lamp_off')); }
    if (end < 3.65) { const e = 3.65 - end; S.lamp = e < .7 || e > 1.25 && e < 1.7 ? (Math.sin(e * 18) > 0 ? .5 : .08) : .5 * clamp(end / 1.95, 0, 1); }
    if (end <= 0) { G.fail = 0; G.failEnd = false; G.lampDead = true; S.lamp = 0; }
  } else if (G.spark > 0) { G.spark -= dt; S.lamp = Math.random() * .3; }
}
// ---------- drawings held up to the glass, and Joan's recorder
function examine(id) {
  const c = id === 'console' ? terminal() : vis.drawingCanvas?.(+id.slice(-1)); G.reading = { id, t: 0, open: !!c }; if (id !== 'console') audio.play('paper'); if (!c) return; document.body.classList.add('reading'); $('plate').classList.toggle('screen', id === 'console');
  const e = $('plate'); if (c.width && c.tagName !== 'IMG' && id !== 'console') { const k = document.createElement('canvas'); k.width = c.width; k.height = c.height; k.getContext('2d').drawImage(c, 0, 0); e.replaceChildren(k); } else e.replaceChildren(c); e.classList.add('on');
}
function reading(dt) { // the picture stays while she speaks, and goes when the player swims on
  const r = G.reading; if (!r) return; if ((r.t += dt) > 45) r.said = true; const moved = r.t > 2.5 && (on('forward') || on('back') || on('left') || on('right') || G.use || G.inspect);
  if (r.open && (moved || r.said && r.t > (r.id === 'console' ? 8 : 4.5))) { r.open = false; $('plate').classList.remove('on'); document.body.classList.remove('reading'); G.use = G.inspect = false; }
  if (r.id === 'console' && r.open) terminal(r.t); if (r.said && !r.open) { if (/drawing/.test(r.id)) vis.cue('room_drawing_seen', { id: +r.id.slice(-1) }); G.reading = null; }
}
/** The screen at the microphones. Everything on it works, and nothing on it moves. */
let termCv = null;
function terminal(t = 0) {
  const c = termCv ||= Object.assign(document.createElement('canvas'), { width: 1100, height: 660 }), x = c.getContext('2d'), rows = 6; const say = (s, a, b, col = '#9fe8c6', size = 25, al = 'left') => { x.font = size + 'px "B612 Mono",monospace'; x.fillStyle = col; x.textAlign = al; x.fillText(s, a, b); };
  x.fillStyle = '#04100d'; x.fillRect(0, 0, 1100, 660); say('DEEP MICROPHONES', 48, 66, '#c8fff0', 32); say('200 of 200 connected', 1052, 66, '#c8fff0', 25, 'right'); x.fillStyle = '#9fe8c640'; x.fillRect(48, 88, 1004, 2);
  for (let i = 0; i < rows; i++) {
    const y = 140 + i * 62, live = t > .25 + i * .18; say('MIC ' + String(i * 34 + 1).padStart(3, '0'), 48, y + 9); if (!live) continue; say('WORKING', 196, y + 9, '#7dffb2');
    x.strokeStyle = '#9fe8c6'; x.lineWidth = 2; x.beginPath(); x.moveTo(350, y); x.lineTo(880, y); x.stroke(); x.fillStyle = '#c8fff0'; x.fillRect(350 + (t * 120 + i * 90) % 530, y - 5, 3, 10); say('0.0 dB', 1052, y + 9, '#ffb35c', 25, 'right');
  }
  if (t > 1.5) { say('FAULTS: NONE', 48, 566, '#7dffb2', 30); say('SOUND: NONE', 48, 616, '#ffb35c', 30); if (t % 1.2 < .7) { x.fillStyle = '#ffb35c'; x.fillRect(268, 592, 15, 27); } } say('last sound: 19 days ago', 1052, 616, '#9fe8c6', 25, 'right');
  return c;
}
const thing = b => b?.trigger?.target || '';
function pickedUp(b) {
  const t = thing(b); if (/^(room_drawing_|recorder_|console$|suit_pryce$|headset$)/.test(t)) G.twist = S.t; if (/^room_drawing_|^console$/.test(t)) examine(t);
  if (t === 'floor_piano') audio.play('piano_drowned');
  if (/^recorder_/.test(t)) { vis.cue('recorder_take', { id: t }); audio.play('recorder_pickup'); audio.play('recorder_click_on', { delay: .7 }); if (audio.has('recorder_hiss')) audio.bed('recorder_hiss', 1, .4); }
}
function putDown(b) {
  const t = thing(b); if (G.reading?.id === t) G.reading.said = true;
  if (/^recorder_/.test(t)) { vis.cue('recorder_done', { id: t }); audio.play('recorder_click_off'); if (audio.has('recorder_hiss')) audio.bed('recorder_hiss', 0, .3); }
}
function openGlimpse(x) {
  G.glimpses.splice(G.glimpses.indexOf(x), 1); const s = x.s, half = camera.fov / 2 * Math.PI / 180, side = { left: 1, right: -1 }[s.where] || 0;
  G.gl = { s, t: 0, k: 0, seen: 0, side: s.where !== 'above', yaw: S.yaw + (s.where === 'behind' ? 2.6 : side ? side * (Math.atan(Math.tan(half) * camera.aspect) + .3) : (Math.random() - .5) * .5), pitch: s.where === 'above' ? Math.min(1.25, Math.max(.2, S.pitch) + half + .3) : 0 };
  lull(.4, 1.2); aim(G.gl); const lure = s.near && audio.has(s.near) ? s.near : 'glimpse_near'; audio.play(lure, { pos: gAt.clone(), gain: .45, wet: 1 });
}
function glimpse(dt) {
  G.sinceScare += dt; if (G.blinkT && (G.blinkT.t -= dt) <= 0) { const f = G.blinkT.then; G.blinkT = null; f?.(); $('lids').classList.remove('shut'); }
  const g = G.gl, zone = G.mode === 'sub' ? 'sub' : G.look;
  if (!g) {
    if (!opt.scares || !G.glimpses || !vis.glimpse || G.mode !== 'sub') return; const x = G.glimpses.find(x => x.s.zones.includes(zone)); if (!x) return; x.t += dt;
    if (x.t < x.at || dir.busy || askNow || G.choice || G.sinceScare < 45) return;
    const own = x.s.id === 'window' && vis.glimpse.at?.('window'); if (own && tmp.copy(own).sub(camera.position).normalize().dot(fwd) > Math.cos(Math.atan(Math.tan(camera.fov * Math.PI / 360) * camera.aspect) + .1)) return; // not while the window is in view
    openGlimpse(x); return;
  }
  g.t += dt; aim(g); const ang = Math.acos(clamp(gDir.dot(fwd), -1, 1));
  if (!g.k) {
    // It settles a little lower, until its edge hangs in the corner of the eye.
    if (!g.side && g.t < 9) g.pitch -= dt * .022; showIt(g);
    if (ang < camera.fov * .5 * .72 * Math.PI / 180 && g.t > .9) g.seen += dt; else g.seen = 0;
    if (g.seen > Math.max(.05, (g.s.seen ?? .4) - .3)) { g.k = .001; lull(.04, .05); G.shake = 1.4; S.stress = 1; const own = firstOf('sting_' + g.s.id, 'scare_' + g.s.id); if (own) audio.play(own, { pos: gAt.clone(), wet: .4 }); }
    else if (g.t > 25 && ang > .5 || g.t > 45 || G.choice) goneIt(g);
    return;
  }
  g.k = Math.min(1, g.k + dt / .42); if (!g.gone) showIt(g);
  if (g.k >= 1 && !g.gone) {
    g.gone = true; const after = () => { goneIt(g, true); const talks = g.s.lines?.length; if (!g.s.quiet) { frighten(30); if (!talks) audio.play('nell_shaky_1', { bus: 'voice', delay: 1.1 }); } if (talks) dir.say(g.s.lines, 'glimpse_' + g.s.id, { before: soon(g.s.lines, 1.4), after: 5 }); else dir.hush(4); };
    const n = 'nell_gasp_' + (1 + (Math.random() * 3 | 0)); if (!g.s.quiet && audio.has(n)) audio.play(n, { bus: 'voice' }); blink(after);
  }
}
function aim(g) { // the nearest open water in its direction, or its own fixed place
  const own = vis.glimpse?.at?.(g.s.id); if (own) { gAt.copy(own); gDir.copy(gAt).sub(camera.position).normalize(); return gAt; }
  gDir.set(-Math.sin(g.yaw) * Math.cos(g.pitch), Math.sin(g.pitch), -Math.cos(g.yaw) * Math.cos(g.pitch)); let d = 2.5; const c = camera.position;
  while (d < 6 && (!vis.field || vis.field(c.x + gDir.x * d, c.y + gDir.y * d, c.z + gDir.z * d) > .8)) d += .5; return gAt.copy(gDir).multiplyScalar(d - .3).add(c);
}

// ---------- the goal: quest log and compass
const QUEST = { sub: 'Get used to the sub', sill: 'Find the first light', garden: 'Follow the lights into the garden', array: 'Reach the listening posts', narrows: 'Get through the narrows', fall: 'Follow the slope down', station: 'Find who left the lights', stair: 'Climb the stair', room: 'Go into the room', floor: 'Find out what is listening', end_stay: 'Stay on the line', end_leave: 'Go home' };
const questOf = id => ({ text: scOf(id)?.quest || QUEST[id] || scOf(id)?.title || '', where: scOf(id)?.title || '' });
const questNow = () => G.mode === 'end' ? 'end_' + G.ending : order[G.idx];
function newQuest() {
  const q = $('quest'), t = questOf(questNow()).text; if (!t || G.questText === t) return; G.questText = t; q.textContent = t; clearTimeout(G.questT); G.questT = setTimeout(() => { q.classList.add('on'); audio.play('quest_new', { gain: .5 }); G.questT = setTimeout(() => q.classList.remove('on'), 7000); }, 2500);
}
function diveLog() { const id = questNow(), before = G.mode === 'end' ? 'floor' : order[G.idx - 1]; return [questOf(id), before ? questOf(before) : null]; }
const goalAt = new THREE.Vector3(), ROOM = order.indexOf('room'); let goalName = '';
const NAMED = { room_drawing_1: 'drawing', room_drawing_2: 'drawing', room_drawing_3: 'drawing', recorder_narrows: 'recorder', recorder_fall: 'recorder', recorder_station: 'recorder', recorder_danny: 'recorder', console: 'microphone screen', suit_pryce: 'diver', headset: 'headset', room: 'doorway', floor: 'voice' }; // everything else the marker leads to is a light
function goal() { // where the marker points, and how far there is to go
  if (G.mode !== 'dive' || G.choice) return null; const L = vis.path.curve.getLength();
  const id = order[G.idx], own = dir.active.find(a => a.b.trigger.target === 'beacon_' + id); // a light she has touched is behind her, even while they still talk about it
  if (G.idx < ROOM && (G.passed || G.arrived && own && !['wait', 'ask'].includes(own.state))) { const n = cpOf(order[G.idx + 1]), u = nearestU(pos, G.u1, n.u); vis.path.curve.getPointAt(Math.min(n.u, u + 13 / L), goalAt); goalName = NAMED[n.id] || 'light'; return (n.u - u) * L + 3.6; }
  if (G.arrived) { const t = G.idx === ROOM ? drawingLeft()?.b.trigger.target || 'headset' : dir.goal(), it = NAMED[t], p = (it && anchorPos(t, goalAt)) || anchorPos('beacon_' + order[G.idx], goalAt) || anchorPos('floor_danny', goalAt); goalName = it || NAMED[id] || 'light'; return p ? p.distanceTo(pos) : null; }
  vis.path.curve.getPointAt(Math.min(G.u1, G.u + 13 / L), goalAt); goalName = NAMED[id] || 'light'; return (G.u1 - G.u) * L + 3.6;
}
const NAMES = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'], wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
function compass() {
  const el = $('compass'); el.classList.toggle('on', opt.compass && (G.mode === 'sub' || G.mode === 'dive')); if (!opt.compass || G.mode === 'end') return;
  const cv = el.firstElementChild, c = cv.getContext('2d'), W = cv.width, px = W / (2 * Math.PI / 180 * 68), head = -S.yaw; c.clearRect(0, 0, W, cv.height); c.textAlign = 'center'; c.lineWidth = 2;
  for (let d = 0; d < 360; d += 15) {
    const a = wrap(d * Math.PI / 180 - head), x = W / 2 + a * px; if (x < 0 || x > W) continue; const big = d % 90 === 0, named = d % 45 === 0;
    if (named) { c.font = `${big ? 32 : 24}px "B612 Mono",monospace`; c.fillStyle = big ? '#fff' : '#a9d6cf'; c.fillText(NAMES[d / 45], x, 32); } else { c.strokeStyle = '#a9d6cf99'; c.beginPath(); c.moveTo(x, 14); c.lineTo(x, 30); c.stroke(); }
  }
  c.fillStyle = '#fff'; c.fillRect(W / 2 - 1, 40, 2, 10);
  if (G.heard) { const v = G.heard.p, w = W / 2 + clamp(wrap(Math.atan2(v.x - pos.x, -(v.z - pos.z)) - head) * px, 105 - W / 2, W / 2 - 105); c.fillStyle = '#c9fff4'; c.beginPath(); c.arc(w, 62, 7, 0, 7); c.fill(); c.strokeStyle = '#c9fff488'; c.beginPath(); c.arc(w, 62, 14, 0, 7); c.stroke(); }
  const dist = goal(); if (dist == null) return; const dx = goalAt.x - pos.x, dz = goalAt.z - pos.z, a = Math.hypot(dx, dz) < .4 ? 0 : wrap(Math.atan2(dx, -dz) - head), edge = W / 2 - 105, x = W / 2 + clamp(a * px, -edge, edge), off = Math.abs(a * px) > edge;
  c.fillStyle = '#f2ab45'; c.beginPath(); if (off) { const s = Math.sign(a); c.moveTo(x + s * 22, 62); c.lineTo(x, 48); c.lineTo(x, 76); } else { c.moveTo(x, 44); c.lineTo(x + 13, 60); c.lineTo(x, 76); c.lineTo(x - 13, 60); } c.fill();
  c.font = '24px "B612 Mono",monospace'; const dy = goalAt.y - pos.y; c.fillText(`${goalName} ${Math.round(dist)} m${dy > 3 ? ' \u2191' : dy < -3 ? ' \u2193' : ''}`, x, 100);
}
function endings(dt) {
  for (const x of [...G.tail]) if ((x.t -= dt) <= 0) { G.tail.splice(G.tail.indexOf(x), 1); x.run(); }
  if (G.lift != null) { G.lift += dt; camera.position.y += .32 * Math.sin(Math.min(1, G.lift / 7) * Math.PI); if (G.lift > 7) G.lift = null; }
  if (G.sit) { G.sitT = Math.min(1, (G.sitT || 0) + dt / 4); camera.position.y -= .7 * G.sitT * G.sitT * (3 - 2 * G.sitT); }
  if (G.shake) { G.shake = Math.max(0, G.shake - dt * .7); camera.position.y += Math.sin(S.t * 31) * .02 * G.shake; }
  if (G.rise != null) { G.rise = Math.min(1, G.rise + dt / 26); S.depth = lerp(7900, 60, Math.pow(G.rise, .55)); G.ambTarget = 62; }
  const a = G.auto; if (!a) return;
  // Going home: each place once more, from the other side, in silence.
  const stops = ['stair', 'station', 'fall', 'narrows', 'array', 'garden', 'sill'], each = 4.5; a.t += dt; const i = Math.floor(a.t / each);
  if (i >= stops.length) { fade(1, .3); G.auto = null; return; }
  if (i !== a.i) { a.i = i; const id = stops[i]; S.zone = id; S.snow = 1; G.depthTo = SILL - cpOf(id).position.y; G.lampOn = true; G.ambTarget = Math.min(58, 10 + i * 9); }
  S.depth = lerp(S.depth, G.depthTo, 1 - Math.exp(-dt * .9));
}
const RESET = () => ({ stare2: false, snatched: false, hits: null, otherBreath: false, quietLife: 0, secret: {}, upT: 0, tail: [], titleIn: null, lampDead: false, noBreath: false, noSteps: false, noHeart: false, ending: null, stressTo: .15, leaving: false, noMove: false, sit: false, sitT: 0, lampFade: 0, lifeT: 6, twist: -99, heard: null, hunt: null, choiceT: 0, fail: 0, failT: 0, failEnd: false, spark: 0, torchCut: false, reading: null, endSub: false, rise: null, auto: null, lift: null, linkDead: false, unhush: 0, hushed: false, hand: '', shaken: 0, rattle: 0, rattled: {}, fishSaid: {}, findSay: null, touchT: 0, questText: '', crouch: 0, sinceScare: 99 });
const menuP = { t: 0, mx: 0, my: 0, d: 12, was: -1 };
addEventListener('pointermove', e => { menuP.mx = e.clientX / innerWidth - .5; menuP.my = e.clientY / innerHeight - .5; });
function menuCam(dt) { // sitting in the Plover, looking past the menu at the window
  menuP.t += dt; const t = menuP.t, wide = innerWidth > innerHeight * 1.1, sway = opt.mot ? 1 : 0, s = vis.sub?.seat; if (s) camera.position.copy(s.isVector3 ? s : s.position);
  S.yaw = lerp(S.yaw, (wide ? .36 : 0) + sway * (Math.sin(t * .13) * .02 - menuP.mx * .07), 1 - Math.exp(-dt * 2)); S.pitch = lerp(S.pitch, .01 + sway * (Math.sin(t * .17) * .012 - menuP.my * .04), 1 - Math.exp(-dt * 2)); camera.rotation.set(S.pitch, S.yaw, 0);
  menuP.d = lerp(menuP.d, menu.depth, 1 - Math.exp(-dt * 1.6)); S.depth = menuP.d; S.lamp = 0; S.stress = .1; S.breath = .5 - .5 * Math.cos(t * 1.1); S.ambient = 62 * Math.exp(-menuP.d / 5200);
  if (audio.ctx.state === 'running' && Math.abs(menu.depth - menuP.was) > 1) { menuP.was = menu.depth; const q = Math.exp(-menu.depth / 2600); audio.bed('sea_alive', .9 * q, 2); audio.bed('ships_storm', .5 * q, 2); audio.bed('whales', .8 * q, 2); audio.bed('sub_motor', .35, 3); }
}
let fpsN = 0, fpsT = 0;
function frame(now) {
  requestAnimationFrame(frame); const cap = +opt.fps; if (cap && now - last < 1000 / cap - 2) return; const dt = Math.min(.05, (now - last) / 1000 || 0), raw = now - last; last = now; if (!vis) return; menu.tick(dt, now / 1000);
  if (opt.showFps) { fpsN++; if (now - fpsT > 500) { const st = vis.stats?.(); $('fps').textContent = `${Math.round(fpsN * 1000 / (now - fpsT))} fps, ${quality}, ${renderer.domElement.width} × ${renderer.domElement.height}`; void st; fpsN = 0; fpsT = now; } }
  if (G.paused) return;
  step(dt); vis.render();
  if (vis.fine && vis.fine !== fineSeen) { fineSeen = vis.fine; settling = true; const f = () => { settling = false; frames = slow = 0; }; fineSeen.then(f, f); } // finer rock is still being made: hitches now say nothing about the card
  if (opt.q === 'auto' && !building && !settling && document.visibilityState === 'visible' && !(cap && cap <= 30)) { // three slow seconds: step down one level
    frames++; slow += raw > (quality === 'ultra' ? 21 : 29) ? 1 : 0; if (frames >= 150) { const i = LEVELS.indexOf(quality); if (slow > 100 && i > 0) { setLevel(LEVELS[i - 1]); size(); store.set('auto', quality); } frames = slow = 0; }
  }
}
let building = 0, settling = false, fineSeen = null;
function setLevel(q) { // the new trench is built while the old one still shows
  quality = q; const mine = ++building, done = () => { if (building !== mine) return; building = 0; frames = slow = 0; $('busy').hidden = true; if (G.paused) vis.render(); };
  $('busy').hidden = false; Promise.resolve(vis.setQuality(q)).then(done, done);
}
function size() {
  const w = innerWidth, h = innerHeight, fixed = opt.res !== 'auto', d = fixed ? Math.min(3, +opt.res / Math.min(w, h)) : Math.min(devicePixelRatio || 1, { ultra: 2, high: 1.5, medium: 1, low: .8, minimum: .6 }[quality]);
  if ('adaptive' in vis) vis.adaptive = !fixed; camera.aspect = w / h; camera.fov = w < h ? Math.min(100, opt.fov + 14) : opt.fov; camera.updateProjectionMatrix();
  renderer.setPixelRatio(d); renderer.setSize(w, h, false); vis?.resize(w, h, d);
}

// ---------- hands on the controls
const playing = () => ['sub', 'dive', 'end'].includes(G.mode) && !G.paused;
addEventListener('keydown', e => {
  if (e.code === 'Escape' && ['sub', 'dive', 'end'].includes(G.mode)) { pause(!G.paused); return; }
  if (!playing()) return; if (!e.metaKey && e.code !== 'F11' && e.code !== 'F12' && e.code !== 'F5') e.preventDefault(); if (e.repeat) return; keys[e.code] = true; press(e.code);
});
addEventListener('keyup', e => { keys[e.code] = false; }); addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
addEventListener('mousedown', e => { if (playing() && e.target === view) { keys['Mouse' + e.button] = true; press('Mouse' + e.button); } }); addEventListener('mouseup', e => { keys['Mouse' + e.button] = false; });
function press(c) {
  const is = a => opt.keys[a] === c; for (const a in opt.keys) if (is(a)) learn(a); if (ARROWS[c]) learn(ARROWS[c]);
  if (is('use') || c === 'Enter') G.use = true; if (is('ping')) sonar(); if (is('pause')) pause(true); if (is('hold') && opt.holdToggle) G.holdOn = !G.holdOn;
  if (is('fish')) G.inspect = true; if (is('skip')) dir.skipLine();
  if (is('lamp') && G.mode === 'dive') { if (G.lampDead) { if (dir.strict) { if (!G.hits) hitTorch(0); } else { G.spark = .16; audio.play('lamp_off'); } } else { G.lampOn = !G.lampOn; audio.play(G.lampOn ? 'lamp_on' : 'lamp_off'); } }
}
const view = $('view');
function lock() { if (touch) return; try { const p = view.requestPointerLock?.(); p?.catch?.(() => { }); } catch { } }
document.addEventListener('pointerlockchange', () => { const on = document.pointerLockElement === view; if (G.locked && !on && ['sub', 'dive', 'end'].includes(G.mode) && !G.choice) pause(true); G.locked = on; });
let drag = null;
view.addEventListener('pointerdown', e => { if (G.mode === 'menu') return; if (e.pointerType === 'mouse' && !G.locked) lock(); if (!drag) { drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; } });
addEventListener('pointermove', e => { if (G.paused) return; if (G.locked) { look.x += e.movementX; look.y += e.movementY; } else if (drag?.id === e.pointerId) { const k = e.pointerType === 'touch' ? 2.4 : 1.6; look.x += (e.clientX - drag.x) * k; look.y += (e.clientY - drag.y) * k; drag.x = e.clientX; drag.y = e.clientY; } });
for (const n of ['pointerup', 'pointercancel']) addEventListener(n, e => { if (drag?.id === e.pointerId) drag = null; });
{
  const s = $('stick'), nub = s.firstElementChild; let id = null;
  const mv = e => { const r = s.getBoundingClientRect(); let x = (e.clientX - r.left - 64) / 50, y = (e.clientY - r.top - 64) / 50; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } stick.x = x; stick.y = y; nub.style.transform = `translate(${x * 38}px,${y * 38}px)`; };
  s.addEventListener('pointerdown', e => { id = e.pointerId; s.setPointerCapture(id); mv(e); }); s.addEventListener('pointermove', e => { if (e.pointerId === id) mv(e); });
  for (const n of ['pointerup', 'pointercancel']) s.addEventListener(n, () => { id = null; stick.x = stick.y = 0; nub.style.transform = ''; });
  for (const b of $('tbtns').children) { const act = b.dataset.k, k = opt.keys[act]; b.addEventListener('pointerdown', () => { keys[k] = true; press(k); }); for (const n of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(n, () => keys[k] = false); }
  $('tpause').onclick = () => pause(true);
}
function pause(on) { if (G.mode === 'menu' || G.mode === 'credits' || G.paused === on) return; G.paused = on; document.body.classList.toggle('paused', on); if (on) { learn('esc'); menu.show(PAUSE()); } else { menu.hide(); lessons(); } for (const k in keys) keys[k] = false; if (on) { document.exitPointerLock?.(); audio.allBeds && audio.ctx.suspend(); $('m-resume')?.focus(); } else { audio.ctx.resume(); lock(); last = performance.now(); } }
document.addEventListener('visibilitychange', () => { if (document.hidden && ['sub', 'dive', 'end'].includes(G.mode)) pause(true); });
// ---------- menus
function toMenu() {
  hum(true); clearTimeout(G.musicT); music(null); audio.breathe(1, .5);
  dir?.stop(); G.mode = 'menu'; G.paused = false; document.body.classList.remove('paused'); G.choice = null; $('plate').classList.remove('on'); document.body.classList.remove('reading'); $('choice').classList.remove('on'); document.body.dataset.screen = 'menu'; if (audio.ctx.state === 'suspended' && G.woken) audio.ctx.resume(); audio.allBeds(0, 1); hush(false); prompt('');
  Object.assign(G, RESET()); vis.cue('reset'); vis.setZone('sub'); S.zone = 'sub'; S.snow = 1; S.ping = null; S.holding = false; menuP.was = -1; menuP.d = 12; vel.set(0, 0, 0); S.yaw = .36; S.pitch = 0;
  fade(1, 0); fade(0, 2.5); $('hud').classList.remove('on'); for (const x of ['held', 'lungs', 'compass', 'quest', 'keys']) $(x).classList.remove('on'); $('dot').classList.remove('on'); $('hint').classList.remove('on'); menu.show(MAIN()); document.exitPointerLock?.();
}
const last_ = order.length - 1, title = i => scOf(order[i])?.title || order[i];
const SETTINGS = () => ({ title: 'Settings', settings: true, depth: 520, small: true, over: G.mode !== 'menu' });
const MAIN = () => {
  const s = store.get('save'), i = s ? Math.min(s.i, last_) : 0, best = store.get('done') ? last_ : store.get('best', 0), going = i > 0;
  return { tag: 'Nineteen days ago a trench in the Pacific stopped making sound. You were selected to find out why.', foot: true, items: [
    going && { id: 'm-continue', label: 'Continue the dive', note: `${title(i)}, ${scOf(order[i])?.depth.toLocaleString('en-US')} m`, main: true, depth: 12, run: () => begin(i) },
    { id: 'b-start', label: going ? 'Start again' : 'Begin the dive', main: !going, depth: going ? 90 : 12, run: () => begin(0) },
    best > 0 && { id: 'm-places', label: 'Places you have reached', depth: 260, run: () => menu.show({ title: 'Places you have reached', small: true, items: [...order.slice(0, best + 1).map((id, n) => ({ label: title(n), depth: n ? scOf(id).depth : 12, run: () => begin(n) })), { label: 'Back', depth: 12, run: () => menu.back() }] }, true) },
    { id: 'm-settings', label: 'Settings', depth: 700, run: () => menu.show(SETTINGS(), true) }
  ] };
};
function scan() { // the sonar picture for the pause screen, taken where she is now
  if (!vis.field || G.mode === 'end') return null; const sub = G.mode === 'sub', d = goal(), next = scOf(order[G.idx])?.title, deep = G.idx >= 5 && G.idx < 9;
  const o = { vis, pos: pos.clone(), yaw: S.yaw, range: 36, blind: sub, still: !opt.mot, goal: d == null ? null : goalAt.clone(), stranger: deep ? { a: Math.PI + (Math.random() - .5) * 1.4, d: .3 + Math.random() * .3 } : null,
    lights: sub ? [] : order.slice(1).map((id, i) => ({ position: anchorPos('beacon_' + id, new THREE.Vector3()), lit: i + 1 < G.idx || i + 1 === G.idx && G.passed })).filter(l => l.position), things: sub ? [] : [...(vis.fish || []), ...(vis.finds || [])].filter(f => f.visible).map(f => f.position) };
  return { make: cv => createSonar(cv, o), text: sub ? 'Sonar. Too high to hear the bottom.' : d == null ? 'Sonar' : `Sonar. Next: ${goalName}, ${Math.round(d)} m.` };
}
const PAUSE = () => ({ title: 'Paused', log: diveLog(), map: scan(), small: true, over: true, items: [
  { id: 'm-resume', label: 'Go on', depth: S.depth, run: () => pause(false) }, { id: 'm-settings', label: 'Settings', depth: S.depth, run: () => menu.show(SETTINGS(), true) },
  { id: 'm-quit', label: 'Leave the dive', note: 'You can go on from your last light.', depth: 12, run: toMenu }] });
function begin(i) {
  if (i <= 0) { learned.clear(); store.set('learned', []); }
  dir.stop(); ui.choice(null); $('plate').classList.remove('on'); document.body.classList.remove('reading'); menu.hide(); G.woken = true; audio.ctx.resume(); document.body.dataset.screen = 'play'; lock(); Object.assign(G, RESET(), { stressTo: .15 + Math.max(0, i - 3) * .06 }); hush(false); G.holdOn = false; planScares(); planGlimpses(i); for (const l of [...[...Object.values(script.fish || {}), ...Object.values(script.finds || {})].flatMap(k => k.lines.flat()), ...[...(script.scares || []), ...(script.glimpses || []), ...(script.shaken || [])].flatMap(x => x.lines || [])]) audio.load(l.id); $('lids').classList.remove('shut'); G.blinkT = null; vis.glimpse?.hide(); $('quest').classList.remove('on'); last = performance.now();
  for (const n of ['sea_alive', 'ships_storm', 'whales', 'sub_motor']) audio.bed(n, 0, 2); if (i <= 0) enterSub(); else enterDive(i);
}
function apply(k, tell) {
  if (k === 'full') { const d = document; try { const p = d.fullscreenElement ? d.exitFullscreen() : d.documentElement.requestFullscreen(); p?.catch(() => tell('Full screen is blocked here. Press F11, or open the game in its own tab.')); } catch { tell('Full screen is blocked here. Press F11, or open the game in its own tab.'); } return; }
  audio.volume(opt.vol); audio.mix('voice', opt.voice); audio.mix('amb', opt.sea * (audio.has('deep_still') ? 1 : .55)); audio.mix('sfx', opt.fx); audio.mix('body', opt.breath); audio.mix('music', opt.music ?? 1); audio.output = opt.out;
  if (vis.setBrightness) vis.setBrightness(opt.bri); document.body.dataset.subs = opt.subSize; $('fps').hidden = !opt.showFps; if (!opt.sub) subs.hide();
  if (k === 'q' || !k) { const q = opt.q === 'auto' ? (k ? guess() : store.get('auto') || quality) : opt.q; if (k) store.set('auto', null); if (q !== quality) setLevel(q); frames = slow = 0; }
  if (!k || ['q', 'res', 'fov'].includes(k)) { size(); if (G.paused) { vis.update(0, S); } } if (G.paused && ['q', 'res', 'fov', 'bri'].includes(k)) vis.render();
}
let menu;
function wake() { if (G.woken || G.mode !== 'menu') return; G.woken = true; audio.ctx.resume(); menuP.was = -1; }
addEventListener('pointerdown', wake); addEventListener('keydown', wake);

// ---------- start
(async () => {
  const say = t => $('load').textContent = t;
  try {
    audio = createAudio(); say('Listening for the sea');
    const [sc] = await Promise.all([fetch('story/script.json').then(r => r.json()), audio.init()]); script = sc;
    for (const c of script.checkpoints) for (const b of c.beats) for (const l of b.lines || []) for (const x of l.clips || []) usedLater.add(x);
    for (const l of script.checkpoints.find(c => c.id === 'end_stay')?.beats.flatMap(b => b.lines || []) || []) if (l.who === 'nell' && l.mode === 'radio') l.clips = (l.clips || [l.id]).map(x => audio.manifest[x + '__radio'] ? x + '__radio' : x);
    say('Building the trench'); await new Promise(r => setTimeout(r, 30));
    const { createVisuals } = await import('../visuals/visuals.js'); vis = await createVisuals({ renderer, scene, camera, quality });
    vis.onStare = (what, at) => { // somebody far off, looking this way
if (what === 'there') { G.stare = audio.play('stare_there', { pos: at?.clone?.(), wet: 1 }); if (!G.hushed) audio.level('amb', .66, 2); }
      else { G.stare?.then(h => h?.stop(.3)); G.stare = null; audio.play('stare_gone', { pos: at?.clone?.(), wet: 1 }); if (!G.hushed) audio.level('amb', 1, 1.2); }
    };
    vis.onProgress = p => say(`Building the trench: ${Math.round(p * 100)}%`); await vis.ready;
    dir = createDirector({ script, audio, subs, onCue: (n, p) => { if (n !== 'sub_use') cue(n, p); }, // the cabin works its own controls
      anchors: () => vis.anchors, ui }); dir.on('choice', id => ending(id));
    dir.on('begin', b => { if (/^drawing/.test(b.trigger?.target || '')) audio.play('paper', { gain: .6 }); const words = (b.hud || []).filter(h => !h.startsWith('[')); if (/^end_/.test(b.cp) && b.cues?.some(c => c.name === 'title_end')) G.fate = words.pop(); words.forEach((h, i) => setTimeout(() => note(h), i * 7600)); });
    dir.on('begin', pickedUp); dir.on('beat', putDown);
    dir.on('use', (b, talking) => { if (talking && /^beacon_/.test(b.trigger.target)) cue('beacon_on', {}); }); // the light answers her hand at once
    dir.on('line', (l, b) => {
      if (l.id === 'floor_n1' && dir.strict && G.fail > 0 && !G.hits) hitTorch(audio.manifest[l.id]?.duration || 3.2);
      if (l.id === 'sub_hi_n') { G.drop = dir.left + 2.6; audio.bed('topside_room', 0, .1); } // the line drops out for a moment
      // The gauge only reports what it measures: how long the last reply took.
      if (l.copy && l.mode === 'radio' && G.linkDead && ['station', 'fall', 'narrows', 'array'].includes(b.cp)) G.lag = l.pause || (b.cp === 'array' ? 5 : 0);
      const real = l.bed && !l.copy; if (real) { audio.bed(l.bed, 1, .2); clearTimeout(G.bedT); G.bedT = setTimeout(() => audio.bed(l.bed, 0, .8), (l.bed === 'danny_breath' ? 5200 : 1200) + 1000 * (l.clips || [l.id]).reduce((s, c) => s + (audio.manifest[c]?.duration || 2), 0)); }
    });
    menu = createMenu({ opt, save: () => store.set('opt', opt), onChange: apply, reduced: !opt.mot, sound: n => { if (audio.ctx.state === 'running') audio.play(n === 'move' ? 'visor_tick' : 'radio_switch', { gain: n === 'move' ? .35 : .7 }); } });
    apply(); addEventListener('resize', size); vis.setZone('sub'); S.zone = 'sub'; S.yaw = .36;
    say('Warming up the lamp'); await new Promise(r => setTimeout(r, 30)); G.mode = 'menu'; step(.016); vis.render();
    $('load').hidden = true; toMenu(); window.game = { script, pos, menu, opt, apply, toMenu, S, G, pos, vel, vis, audio, dir, step, begin, ending, section, enterDive, keys, camera, order, press, renderer, goal, goalAt };
    if (!window.TEST) requestAnimationFrame(t => { last = t; requestAnimationFrame(frame); });
  } catch (e) { console.error(e); $('load').hidden = false; say('The dive could not start: ' + (e?.message || e) + '. This game needs WebGL2. Try a current version of Chrome, Edge, Firefox or Safari.'); }
})();
