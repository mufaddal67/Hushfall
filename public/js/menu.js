// The menu is a sounding line dropped from the sub: every choice hangs at a depth,
// and moving down it takes the light out of the window and the sound out of the sea.
const $ = id => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

export const NAME = 'Hushfall'; // the only place in the code that holds the game's name; index.html repeats it for the tab
export const ACTIONS = [
  ['forward', 'Swim forward', 'KeyW'], ['back', 'Swim back', 'KeyS'], ['left', 'Swim left', 'KeyA'], ['right', 'Swim right', 'KeyD'],
  ['up', 'Rise', 'Space'], ['down', 'Sink, crouch', 'KeyC'], ['use', 'Use, answer', 'KeyE'], ['fish', 'Look at, touch', 'Mouse0'], ['skip', 'Skip a line', 'KeyX'], ['lamp', 'Lamp', 'KeyF'], ['ping', 'Sonar', 'KeyQ'], ['hold', 'Hold your breath', 'ShiftLeft'], ['pause', 'Pause', 'KeyP']
];
export const DEFAULT_KEYS = Object.fromEntries(ACTIONS.map(a => [a[0], a[2]]));
export const DEFAULTS = {
  q: 'auto', res: 'auto', fps: '0', bri: 1, fov: 68, showFps: false, vol: .9, voice: 1, sea: 1, fx: 1, breath: 1, music: 1, out: 'headphones',
  sen: 1, inv: false, holdToggle: false, keys: { ...DEFAULT_KEYS }, sub: true, subSize: 'medium', compass: true, scares: true, mot: !matchMedia('(prefers-reduced-motion: reduce)').matches
};
const NAMES = { Space: 'Space', ShiftLeft: 'Left Shift', ShiftRight: 'Right Shift', ControlLeft: 'Left Ctrl', ControlRight: 'Right Ctrl', AltLeft: 'Left Alt', AltRight: 'Right Alt', Enter: 'Enter', Tab: 'Tab', Backspace: 'Backspace', ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right', Mouse0: 'Left mouse', Mouse1: 'Middle mouse', Mouse2: 'Right mouse', Mouse3: 'Mouse 4', Mouse4: 'Mouse 5', Semicolon: ';', Comma: ',', Period: '.', Slash: '/', Backquote: '`', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Quote: "'", Backslash: '\\' };
export const keyName = c => NAMES[c] || (c || '').replace(/^Key|^Digit/, '').replace(/^Numpad/, 'Num ') || 'None';

const pct = v => Math.round(v * 100) + '%';
const PAGES = {
  Picture: [
    { k: 'q', name: 'Quality', pick: [['auto', 'Automatic'], ['minimum', 'Very low'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High'], ['ultra', 'Very high']], note: { auto: 'Chooses for your computer, and steps down if the game runs slowly.', minimum: 'For old laptops and PCs without a graphics card.', low: 'For laptops and older PCs.', medium: 'For most gaming PCs.', high: 'For a strong graphics card.', ultra: 'For a high-end gaming PC. Needs a recent, powerful graphics card.' } },
    { k: 'res', name: 'Resolution', pick: [['auto', 'Automatic'], ['360', '640 × 360'], ['480', '854 × 480'], ['540', '960 × 540'], ['720', '1280 × 720'], ['900', '1600 × 900'], ['1080', '1920 × 1080'], ['1440', '2560 × 1440']], note: 'Lower is faster and softer. The width follows the shape of your window.' },
    { k: 'fps', name: 'Frame limit', pick: [['30', '30'], ['60', '60'], ['0', 'No limit']] },
    { k: 'bri', name: 'Brightness', range: [.7, 2, .05], show: pct }, { k: 'fov', name: 'Field of view', range: [55, 95, 1], show: v => v + '°' },
    { name: 'Full screen', act: 'full', label: 'Switch' }, { k: 'showFps', name: 'Show frame rate', sw: 1 }
  ],
  Sound: [
    { k: 'vol', name: 'Everything', range: [0, 1, .05], show: pct }, { k: 'voice', name: 'Voices', range: [0, 1.5, .05], show: pct }, { k: 'sea', name: 'The sea', range: [0, 1.5, .05], show: pct },
    { k: 'fx', name: 'Effects', range: [0, 1.5, .05], show: pct }, { k: 'breath', name: 'Breath and heart', range: [0, 1.5, .05], show: pct }, { k: 'music', name: 'Music', range: [0, 1.5, .05], show: pct },
    { k: 'out', name: 'Listening on', pick: [['headphones', 'Headphones'], ['speakers', 'Speakers']], note: { headphones: 'Sounds come from above, below and behind you.', speakers: 'Sounds only move left and right.' } }
  ],
  Controls: [
    { k: 'sen', name: 'Look speed', range: [.2, 3, .05], show: pct }, { k: 'inv', name: 'Invert up and down', sw: 1 }, { k: 'holdToggle', name: 'Press once to hold breath', sw: 1 }, { keys: 1 }
  ],
  Comfort: [
    { k: 'sub', name: 'Subtitles', sw: 1 }, { k: 'subSize', name: 'Subtitle size', pick: [['small', 'Small'], ['medium', 'Medium'], ['large', 'Large']] }, { k: 'compass', name: 'Compass', sw: 1 }, { k: 'scares', name: 'Jump scares', sw: 1 }, { k: 'mot', name: 'Camera sway', sw: 1 }
  ]
};

export function createMenu({ opt, save, onChange, sound, reduced }) {
  const root = $('menu'), list = $('line-items'), weight = $('weight'), read = $('reading'), panel = $('panel'), body = $('panel-body');
  { const w = NAME.split(' '), last = w.length > 1 ? w.pop() : ''; $('w-noise').textContent = w.join(' '); $('w-floor').textContent = last; document.title = NAME; }
  let items = [], at = 0, stack = [], depth = 12, tab = 'Picture', waiting = null;
  const api = { get depth() { return depth; }, get open() { return !root.hidden; }, show, hide, back, get waiting() { return !!waiting; } };

  function show(page, push) { // page: {title, items:[{label, note, depth, run}], back}
    if (push && api.page) stack.push([api.page, at]); else if (!push) stack = [];
    api.page = page; root.hidden = false; panel.hidden = !page.settings; $('line').hidden = !!page.settings; root.classList.toggle('sub-page', !!page.small); root.classList.toggle('over', !!page.over);
    $('page-title').textContent = page.title || ''; $('page-title').hidden = !page.title; $('logo').hidden = !!page.title;
    $('tag').hidden = !page.tag; $('tag').textContent = page.tag || ''; $('note').hidden = !page.foot;
    log(page); if (page.settings) { depth = page.depth ?? 520; tabs(); fill(); return; }
    items = page.items.filter(Boolean); list.textContent = ''; list.classList.toggle('tight', items.length > 6);
    items.forEach((it, i) => {
      const li = el('li'), b = el('button', it.main ? 'main' : '', it.label); b.type = 'button'; if (it.id) b.id = it.id; if (it.note) b.append(el('small', '', it.note));
      b.onpointerenter = () => pick(i); b.onfocus = () => pick(i); b.onclick = () => { sound('press'); it.run(); }; li.append(b); list.append(li);
    });
    at = -1; pick(page.at ?? 0, true); requestAnimationFrame(place);
  }
  let scan = null, scanT = 0;
  function log(page) { // the diver's log, beside the pause menu
    const l = $('log'); l.hidden = !page.log; if (!page.log) return; l.textContent = ''; const [now, before] = page.log; scan = null; if (page.map) { const f = el('figure'), c = el('canvas'); c.setAttribute('role', 'img'); c.ariaLabel = page.map.text; f.append(c, el('figcaption', '', page.map.text)); l.append(f); scan = page.map.make(c); scanT = 0; }
    l.append(el('h2', '', 'Dive log'), el('p', 'now', now.text), el('p', 'at', now.where)); if (before) l.append(el('p', 'was', before.text), el('p', 'at', 'Done. ' + before.where));
  }
  function hide() { root.hidden = true; stack = []; api.page = null; waiting = null; }
  function back() { if (waiting) { waiting = null; fill(); return true; } const p = stack.pop(); if (!p) return false; sound('press'); p[0].at = p[1]; const s = stack; show(p[0]); stack = s; list.children[at]?.firstChild.focus({ preventScroll: true }); return true; }
  function pick(i, quiet) {
    if (i === at || !items[i]) return; at = i; [...list.children].forEach((l, n) => l.classList.toggle('on', n === i)); depth = items[i].depth ?? 12; if (!quiet) sound('move'); place();
  }
  function place() { // let the lead sink to the choice
    const li = list.children[at]; if (!li) return; const y = li.offsetTop + Math.min(li.offsetHeight / 2, 24); weight.style.transform = `translateY(${y}px)`; $('cable').style.height = y + 'px';
  }
  addEventListener('resize', () => api.open && place());

  // ---- settings
  function tabs() {
    const t = $('tabs'); t.textContent = '';
    for (const n of Object.keys(PAGES)) { const b = el('button', '', n); b.type = 'button'; b.role = 'tab'; b.id = 'tab-' + n.toLowerCase(); b.setAttribute('aria-selected', n === tab); b.onclick = () => { tab = n; sound('move'); waiting = null; tabs(); fill(); $('tab-' + n.toLowerCase()).focus(); }; t.append(b); }
  }
  const changed = k => { save(); onChange(k); };
  function fill() {
    body.textContent = ''; body.scrollTop = 0;
    for (const r of PAGES[tab]) {
      if (r.keys) { keyRows(); continue; }
      const row = el('div', 'row'), id = 'set-' + (r.k || r.act), name = el(r.range || r.sw ? 'label' : 'span', 'name', r.name); if (r.range || r.sw) name.htmlFor = id; else name.id = id + '-n'; row.append(name);
      const cell = el('div', 'cell'); row.append(cell);
      const note = r.note && el('p', 'why'), tell = () => { if (note) note.textContent = typeof r.note === 'string' ? r.note : r.note[opt[r.k]]; };
      if (r.range) {
        const i = el('input'); i.type = 'range'; i.id = id;[i.min, i.max, i.step] = r.range; i.value = opt[r.k]; const o = el('output', '', r.show(opt[r.k]));
        const f = () => i.style.setProperty('--f', (i.value - i.min) / (i.max - i.min)); f(); i.oninput = () => { opt[r.k] = +i.value; o.textContent = r.show(+i.value); f(); changed(r.k); }; cell.append(i, o);
      } else if (r.sw) { const i = el('input', 'lever'); i.type = 'checkbox'; i.id = id; i.checked = opt[r.k]; i.onchange = () => { opt[r.k] = i.checked; sound('press'); changed(r.k); }; cell.append(i); }
      else if (r.pick) {
        const s = el('div', 'step'); s.role = 'group'; s.setAttribute('aria-labelledby', id + '-n'); const o = el('output'), n = () => Math.max(0, r.pick.findIndex(p => p[0] === String(opt[r.k])));
        const go = d => { const j = n() + d; if (!r.pick[j]) return; opt[r.k] = r.pick[j][0]; sound('move'); draw(); changed(r.k); };
        const a = el('button', '', '‹'), b = el('button', '', '›'); a.type = b.type = 'button'; a.id = id + '-less'; b.id = id + '-more'; a.ariaLabel = r.name + ': previous'; b.ariaLabel = r.name + ': next'; a.onclick = () => go(-1); b.onclick = () => go(1);
        const draw = () => { o.textContent = r.pick[n()][1]; a.disabled = !n(); b.disabled = n() === r.pick.length - 1; tell(); }; s.append(a, o, b); cell.append(s); draw();
      } else if (r.act) { const b = el('button', 'plain', r.label); b.type = 'button'; b.id = id; b.onclick = () => onChange(r.act, t => { why.textContent = t; }); const why = el('p', 'why'); cell.append(b); row.append(why); }
      if (note) { tell(); row.append(note); }
      body.append(row);
    }
  }
  function keyRows() {
    for (const [a, name] of ACTIONS) {
      const row = el('div', 'row'), b = el('button', 'key', waiting === a ? 'Press a key' : keyName(opt.keys[a])); row.append(el('span', 'name', name)); b.type = 'button'; b.id = 'key-' + a; b.ariaLabel = `${name}: ${keyName(opt.keys[a])}. Change`;
      b.classList.toggle('wait', waiting === a); b.onclick = () => { if (waiting) return; waiting = a; sound('move'); const y = body.scrollTop; fill(); body.scrollTop = y; $('key-' + a).focus({ preventScroll: true }); }; const c = el('div', 'cell'); c.append(b); row.append(c); body.append(row);
    }
    const r = el('button', 'plain', 'Put all keys back'); r.type = 'button'; r.id = 'keys-reset'; r.onclick = () => { opt.keys = { ...DEFAULT_KEYS }; sound('press'); changed('keys'); const y = body.scrollTop; fill(); body.scrollTop = y; }; body.append(r);
    const p = el('p', 'why', 'The arrow keys always swim too. Esc always pauses.'); body.append(p);
  }
  function take(code) { // a key or mouse button for the action that is waiting; a clash swaps the two
    if (!waiting) return false; const a = waiting; waiting = null;
    if (code !== 'Escape' && !/^Digit[12]$/.test(code)) { const other = Object.keys(opt.keys).find(k => opt.keys[k] === code); if (other && other !== a) opt.keys[other] = opt.keys[a]; opt.keys[a] = code; sound('press'); changed('keys'); }
    const y = body.scrollTop; fill(); body.scrollTop = y; $('key-' + a)?.focus({ preventScroll: true }); return true;
  }
  addEventListener('keydown', e => {
    if (!api.open) return; if (waiting) { e.preventDefault(); e.stopImmediatePropagation(); take(e.code); return; }
    if (e.code === 'Escape') { if (back()) { e.preventDefault(); e.stopImmediatePropagation(); } return; }
    if (api.page.settings) return; const d = e.code === 'ArrowDown' || e.code === 'KeyS' ? 1 : e.code === 'ArrowUp' || e.code === 'KeyW' ? -1 : 0;
    if (d) { e.preventDefault(); const n = (at + d + items.length) % items.length; list.children[n].firstChild.focus({ preventScroll: true }); list.children[n].scrollIntoView({ block: 'nearest' }); }
  }, true);
  let eat = 0; addEventListener('pointerdown', e => { if (waiting && e.pointerType === 'mouse') { e.preventDefault(); e.stopImmediatePropagation(); if (!e.button) eat = performance.now(); take('Mouse' + e.button); } }, true);
  addEventListener('click', e => { if (performance.now() - eat < 600) { e.preventDefault(); e.stopImmediatePropagation(); eat = 0; } }, true);
  addEventListener('contextmenu', e => e.preventDefault());
  $('panel-back').onclick = () => back();
  // The live reading beside the lead, and the trace under the title: noise on the left, floor on the right.
  let shown = 0;
  api.tick = (dt, t) => {
    if (root.hidden) return; if (scan && !$('log').hidden) scan(scanT += dt); shown += (depth - shown) * (reduced ? 1 : 1 - Math.exp(-dt * 3)); read.textContent = Math.round(shown).toLocaleString('en-US') + ' m'; const c = $('trace'); if (c.offsetParent === null) return;
    const r = devicePixelRatio || 1, W = c.clientWidth, H = c.clientHeight; if (c.width !== Math.round(W * r)) { c.width = Math.round(W * r); c.height = Math.round(H * r); }
    const g = c.getContext('2d'); g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, W, H); g.strokeStyle = '#f2ab45'; g.lineWidth = 1.7; g.beginPath(); const loud = Math.exp(-shown / 900), split = $('w-noise').offsetWidth * ($('w-floor').textContent ? 1 : .55) + 6; if (reduced) t = 1;
    for (let x = 0; x <= W; x += 1.5) { const k = Math.min(1, Math.max(0, (split - x) / 60)) * Math.min(1, x / 24), n = Math.sin(x * .09 + t * 3) * .45 + Math.sin(x * .23 - t * 5) * .3 + Math.sin(x * .61 + t * 9) * .28 + Math.sin(x * 1.7 - t * 13) * .16; g.lineTo(x, H / 2 + n * k * (.06 + .94 * loud) * H * .46); } g.stroke();
  };
  return api;
}
