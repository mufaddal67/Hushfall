// Runs script.json: decides which beat plays when, speaks its lines, fires its cues.
export function createDirector({ script, audio, subs, onCue, anchors, ui }) {
  const byId = new Map(); for (const c of script.checkpoints) for (const b of c.beats) { b.cp = c.id; byId.set(b.id, b); }
  const listen = {}, strict = script.version >= 7; let held = false; // strict: what belongs to a place is said there or not at all
  let quiet = 0; // seconds in which nobody starts to speak
  let sec = null, active = [], queue = [], cur = null, clock = 0, answered = {};
  const targets = new Set(); // beats that only run when another beat's answer calls for them
  for (const b of byId.values()) { const t = b.trigger; if (t.type === 'answer' || t.type === 'choice') { if (t.beat) targets.add(t.beat); if (t.else) targets.add(t.else); } }

  /** With keep, what the last stretch still had to say comes along and is said on the way through this one. */
  function section(id, keep) {
    const old = sec?.id, late = keep ? active.filter(a => (!strict || a.state === 'queued') && (a.late || 0) < 2 && !a.b.optional && ['wait', 'ask', 'queued'].includes(a.state) && !['answer', 'choice'].includes(a.b.trigger.type)) : []; queue = [];
    sec = script.checkpoints.find(c => c.id === id); clock = 0;
    active = (sec?.beats || []).map((b, i) => ({ b, i, state: b.trigger.type === 'called' || targets.has(b.id) ? 'called' : 'wait', t: 0, seen: 0, extra: Math.random() * (b.trigger.jitter || 0) }));
    if (late.length) {
      for (const a of late) { a.late = (a.late || 0) + 1; a.state = 'wait'; if (a.b.cues) a.b = { ...a.b, cues: a.b.cues.map(c => c.name === 'beacon_on' ? { ...c, params: { id: a.from ??= old, silent: true, ...c.params } } : c) }; }
      active = [...late, ...active]; active.forEach((a, i) => a.i = i); late.forEach(fire);
    }
    // Decode what this section says before it is needed.
    for (const { b } of active) for (const l of b.lines || []) for (const id of l.clips || [l.id]) audio.load(id);
    return sec;
  }
  // A beat from an earlier stretch counts as played, so a saved game can start anywhere.
  const done = id => { const a = active.find(x => x.b.id === id); return a ? a.state === 'done' : true; };
  const blocked = () => !!cur || queue.length > 0;
  function fire(a) { if (a.state !== 'wait' && a.state !== 'called' && a.state !== 'ask') return; a.state = 'queued'; queue.push(a); queue.sort((x, y) => x.i - y.i); }
  function call(id) { const a = active.find(x => x.b.id === id); if (a) fire(a); }
  const reqLeft = () => active.filter(a => !a.b.optional && ['wait', 'queued', 'running', 'ask'].includes(a.state));

  // s: {progress, arrived, near(name)->distance, look(name)->bool, held, pinged, answer}
  function update(dt, s) {
    clock += dt;
    if (cur) run(dt); else if (quiet > 0) quiet -= dt;
    else if (queue.length && !held && !ui.notYet?.(queue[0].b)) begin(queue.shift());
    let ask = null; const asks = [];
    for (const a of active) {
      if (a.state !== 'wait' && a.state !== 'ask') continue;
      const t = a.b.trigger, prev = active.slice(0, a.i).filter(x => x.state !== 'called' && !x.b.optional);
      const free = prev.every(x => x.state === 'done');
      let go = false; if (a.b.optional && t.target && !anchors()[t.target]) continue; // nothing there to look at
      // The diver has already moved on: what must be said here is said on the way, and nothing is left to wait for.
      if (s.force && !strict && a.state === 'wait' && !a.b.optional && !['answer', 'choice'].includes(t.type)) { if (free && !blocked()) fire(a); continue; }
      switch (t.type) {
        case 'enter': go = s.arrived; break;
        case 'progress': go = s.progress >= t.at; break;
        case 'near': go = s.near(t.target) < (t.range || 6) && free; break;
        case 'after': if (done(t.beat)) { a.t += dt; go = a.t >= (t.delay || 0) + a.extra; } break;
        case 'look': if (a.b.optional && /^drawing_/.test(t.target)) { if (!blocked() && s.near(t.target) < 9 && s.look(t.target)) a.seen += dt; go = a.seen >= (t.seconds || 1); if (!go) continue; break; } // a drawing nobody looked at says nothing
          if (s.arrived && active.every(x => x.b.trigger.type !== 'enter' || x.state === 'done') && !blocked() && s.look(t.target)) a.seen += dt; go = a.seen >= (t.seconds || .6); break;
        case 'interact': if (/^sub_/.test(t.target)) break; // the cabin's own controls work at any time, see touch()
          // Offered as soon as it is in reach, whoever is talking. A light waits its turn here; the game lets it be touched early.
          if ((free || a.b.optional || s.arrived && !/^beacon_/.test(t.target)) && s.near(t.target) < (t.range || 4.5) && (!blocked() || !a.b.optional) && (free || !prev.some(x => x.b.trigger.type === 'interact' && ['wait', 'ask'].includes(x.state)))) asks.push({ a, text: t.prompt || 'Use', target: t.target, seen: s.look(t.target, .75), far: s.near(t.target) }); break;
        case 'hold': if (free && !blocked()) { ui.hint('hold'); go = s.held >= (t.seconds || 3); } break;
        case 'ping': if (free && !blocked()) { ui.hint('ping'); go = s.pinged; } break;
        case 'answer': if (free && !blocked()) {
          a.t += dt; a.state = 'ask'; ask = { a, text: t.prompt || 'Answer', answer: true };
          if (s.use) { s.use = false; a.state = 'done'; answered[a.b.id] = true; if (t.beat) call(t.beat); if (a.b.lines?.length) { a.state = 'wait'; go = true; } }
          else if (a.t > (t.timeout || 10)) { a.state = 'done'; answered[a.b.id] = false; if (t.else) call(t.else); }
        } break;
        case 'choice': if (free && !blocked()) { a.state = 'ask'; ui.choice(t.options || a.b.options, id => { ui.choice(null); a.state = 'done'; listen.choice?.(id, a.b); }); a.state = 'chosen'; } break;
      }
      if (go) fire(a);
      // A place that was passed by without its moment happening must never lock the way on.
      else if (s.arrived && !(a.b.optional && t.type !== 'look') && ['look', 'hold', 'ping'].includes(t.type) && !blocked()) { a.t += dt; if (a.t > (t.fallback ?? (t.type === 'look' ? 8 : 40))) { if (a.b.optional) a.state = 'done'; else fire(a); } }
    }
    if (asks.length && !ask) { // several things in reach: the one being looked at, then the nearest
      asks.sort((x, y) => y.seen - x.seen || !!x.a.b.optional - !!y.a.b.optional || x.far - y.far); ask = asks[0];
      if (s.use) { // what is offered always works; what should have been said before it is said first
        s.use = false; if (!ask.a.b.optional) for (const x of active.slice(0, ask.a.i)) if (x.state === 'wait' && !x.b.optional && !['answer', 'choice'].includes(x.b.trigger.type)) fire(x);
        listen.use?.(ask.a.b, blocked()); fire(ask.a);
      }
    }
    ui.ask(ask);
  }
  function begin(a) {
    a.state = 'running'; cur = { a, i: -1, wait: 0, t: 0, cues: (a.b.cues || []).map(c => ({ ...c })), h: null }; listen.begin?.(a.b); next();
  }
  function next() {
    cur.i++; const l = (cur.a.b.lines || [])[cur.i];
    if (!l) { cur.wait = .15; cur.line = null; cur.spoken = false; return; }
    cur.line = l; cur.wait = rest(l); cur.spoken = false;
  }
  /** The breath before a line. The copy's answers that come too soon stay too soon. */
  const rest = l => strict ? Math.max(.1, l.pause ?? .3) : (l.pause ?? .3) === 0 && l.copy ? 0 : (l.pause ?? .3) * 1.15 + .4;
  async function speak(me, l) {
    if (l.silent) { me.left = Math.max(2.8, l.text.length * .07); subs.show(l); listen.line?.(l, me.a.b); return; }
    const clips = (l.clips || [l.id]).map(c => ui.voice(l, c)), a = anchors(), rel = ui.rel(l.from), pos = rel ? () => rel : l.from && a[l.from] ? () => { const o = a[l.from]; return o.getWorldPosition ? o.getWorldPosition(new (o.position.constructor)()) : o.position; } : null;
    // The robot's real link opens and closes with a tone. A copy of its voice never has one.
    const real = x => x && x.who === 'teague' && x.mode === 'radio' && !x.copy && !x.silent, all = me.a.b.lines, tone = (id, delay) => { if (audio.manifest[id]) audio.play(id, { bus: 'voice', delay, wet: .3 }).then(h => { if (h) (me.hs ||= []).push(h); }); return audio.manifest[id]?.duration ?? 0; };
    const lead = real(l) && !real(all[me.i - 1]) ? tone('teague_on', 0) + .06 : 0, tail = real(l) && !real(all[me.i + 1]);
    const guess = Math.max(1.4, (l.text || '').length * .062);
    let total = lead;
    for (const c of clips) total += (audio.manifest[c]?.duration ?? guess / clips.length) + (l.gap ?? .1);
    me.left = Math.max(total + .3, l.copy ? 0 : .9 + (l.text || '').length * .055); subs.show(l, total); // long enough to read, too
    let off = lead;
    for (const c of clips) { const d = audio.manifest[c]?.duration ?? guess / clips.length; audio.play(c, { bus: 'voice', pos: pos?.(), delay: off, gain: l.gain ?? 1, wet: .7, filter: l.filter, tremble: ui.tremble(l, c) }).then(h => { if (h) (me.hs ||= []).push(h); }); off += d + (l.gap ?? .1); }
    if (tail) me.left += tone('teague_off', off);
    listen.line?.(l, me.a.b);
  }
  function run(dt) {
    cur.t += dt;
    for (const c of cur.cues) if (!c.fired && (c.after_line ? cur.said?.has(c.after_line) : cur.t >= (c.at || 0))) { c.fired = true; onCue(c.name, c.params || {}, cur.a.b); }
    if (cur.spoken) { cur.left -= dt; if (cur.left <= 0) { subs.hide(1.1); (cur.said ||= new Set()).add(cur.line.id); next(); } return; }
    cur.wait -= dt;
    if (cur.wait <= 0) {
      if (cur.line) { cur.spoken = true; speak(cur, cur.line); }
      else { if (ui.hold()) return; for (const c of cur.cues) if (!c.fired) onCue(c.name, c.params || {}, cur.a.b); cur.a.state = 'done'; const b = cur.a.b; quiet = Math.max(quiet, cur.a.after || 0); cur = null; listen.beat?.(b); }
    }
  }
  /** Lines that belong to no beat, such as what Nell says about a fish. */
  function say(lines, id = 'aside', { before = 0, after = 0 } = {}) { const a = { i: before ? -1 : 1e3, state: 'queued', after, b: { id, lines, cues: [], optional: true } }; if (before) { quiet = before; queue.unshift(a); } else queue.push(a); }
  /** Hold back whatever comes next, without cutting anybody off. */
  function wait(on) { held = on; }
  /** A line whose moment has gone is never said. */
  function skip(id) { const a = active.find(x => x.b.id === id); if (a && a !== cur?.a && a.state !== 'done') { queue = queue.filter(x => x !== a); a.state = 'done'; } }
  function hush(secs) { quiet = Math.max(quiet, secs); }
  /** The player worked something: its beat plays once, if the script gave it one. */
  function touch(target) { const a = active.find(x => x.b.trigger.type === 'interact' && x.b.trigger.target === target && x.state === 'wait'); if (a) fire(a); }
  /** What the player is waiting on here: the target of the first required beat that has one. */
  function goal() { const a = active.find(x => !x.b.optional && ['wait', 'ask'].includes(x.state)); return a?.b.trigger.target ?? null; }
  /** Say the next thing that waits only for her to move on. True if there was one. */
  function nudge(long) { const a = active.find(x => !x.b.optional && ['wait', 'ask'].includes(x.state)); if (a && !(long ? ['progress', 'near', 'interact', 'hold'] : ['progress']).includes(a.b.trigger.type)) return false; if (a) fire(a); return !!a; }
  /** Take what is offered here, and first say whatever should have been said before it. */
  function take(target) { const a = active.find(x => x.b.trigger.target === target); if (!a) return; queue = queue.filter(x => !x.late); for (const x of active) if (x.late && x !== cur?.a) x.state = 'done'; for (const x of active) if (x.i <= a.i && !x.b.optional && !['answer', 'choice'].includes(x.b.trigger.type)) fire(x); }
  /** She is moving on from here: what this place still has to say is said now, but for things she never picked up and what hangs on them. */
  function leave(light) { for (const x of active) { if (x.b.optional || x.state !== 'wait') continue; const t = x.b.trigger; if (t.type === 'interact' && t.target !== light) { if (/^recorder_|^console$/.test(t.target)) break; continue; } if (!['answer', 'choice'].includes(t.type)) fire(x); } }
  function stop() { cur?.hs?.forEach(h => h.stop()); cur = null; queue = []; quiet = 0; held = false; subs.hide(); }
  return {
    section, update, stop, wait, nudge, take, leave, skip, get strict() { return strict; }, call, say, touch, goal, done, reqLeft, on(n, f) { const g = listen[n]; listen[n] = g ? (...a) => { g(...a); f(...a); } : f; }, hush, get telling() { return !!cur && !cur.a.b.optional || queue.some(a => !a.b.optional); }, get behind() { return active.some(a => a.late && a.state !== 'done'); }, get talking() { return !!cur; }, get left() { return cur?.left ?? 0; }, get speaker() { return cur?.spoken && cur.line && !cur.line.copy ? cur.line.who : null; }, get busy() { return blocked() || quiet > 0; }, get active() { return active; },
    get section_() { return sec; }, skipLine() { if (cur?.spoken) { cur.hs?.forEach(h => h.stop()); cur.hs = []; cur.left = 0; } else if (cur) cur.wait = 0; }, answered
  };
}
