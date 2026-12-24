// Sound playback: voices, looping beds that can be taken away one by one, one-shots, breathing and heartbeat.
const BASE = 'audio/';
// Beds the script starts and stops itself.
const SCRIPTED = new Set(['rain_home', 'kitchen_radio', 'tape_hiss', 'topside_room', 'danny_breath']);
export function createAudio() {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  const ctx = new Ctx();
  const out = ctx.createDynamicsCompressor();
  out.threshold.value = -10; out.ratio.value = 4; out.attack.value = .004; out.release.value = .3;
  const master = ctx.createGain(); master.gain.value = .9; master.connect(out); out.connect(ctx.destination);
  const bus = {};
  for (const n of ['voice', 'amb', 'sfx', 'body', 'music']) { bus[n] = ctx.createGain(); bus[n].connect(master); }
  const duckG = ctx.createGain(); duckG.connect(bus.amb); // beds step back while somebody speaks
  // A long, dark reverb for things that are out in the water.
  const verb = ctx.createConvolver(), len = ctx.sampleRate * 4, ir = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = ir.getChannelData(c); let lp = 0;
    for (let i = 0; i < len; i++) { const t = i / len, k = .5 - .46 * t; lp += k * ((Math.random() * 2 - 1) - lp); d[i] = lp * Math.pow(1 - t, 3.2); }
  }
  verb.buffer = ir;
  const wet = ctx.createGain(); wet.gain.value = .55; verb.connect(wet); wet.connect(master);

  let manifest = {}; const buffers = new Map(), beds = new Map();
  const has = id => !!manifest[id];
  async function init() {
    try { manifest = await (await fetch(BASE + 'manifest.json')).json(); } catch { manifest = {}; }
    return manifest;
  }
  // Short sounds of one place share a file and are cut out of it by byte range.
  const files = new Map();
  function fileOf(f) {
    if (!files.has(f)) { const p = fetch(BASE + f).then(r => { if (!r.ok) throw r.status; return r.arrayBuffer(); }); p.catch(() => files.delete(f)); files.set(f, p); }
    return files.get(f);
  }
  function load(id) {
    const m = manifest[id]; if (!m) return Promise.resolve(null);
    if (!buffers.has(id)) buffers.set(id, fileOf(m.file).then(b => m.size ? b.slice(m.at, m.at + m.size) : b.slice(0)).then(b => ctx.decodeAudioData(b)).catch(e => { console.warn('sound', id, e); buffers.delete(id); return null; }));
    return buffers.get(id);
  }
  const drop = ids => ids.forEach(i => buffers.delete(i));
  let panning = 'HRTF';
  function place(node, pos, wetAmt = .5) {
    if (!pos) return node;
    const p = ctx.createPanner(); p.panningModel = panning; p.distanceModel = 'inverse'; p.refDistance = 4; p.rolloffFactor = .8;
    setPos(p, pos); node.connect(p);
    const s = ctx.createGain(); s.gain.value = wetAmt; p.connect(s); s.connect(verb);
    return p;
  }
  function setPos(p, v) {
    if (p.positionX) { const t = ctx.currentTime; p.positionX.setTargetAtTime(v.x, t, .05); p.positionY.setTargetAtTime(v.y, t, .05); p.positionZ.setTargetAtTime(v.z, t, .05); }
    else p.setPosition(v.x, v.y, v.z);
  }
  async function play(id, { bus: b = 'sfx', gain = 1, pos = null, rate = 1, delay = 0, wet: w = .5, filter = null, cut = 0, tremble = 0 } = {}) {
    const buf = await load(id); if (!buf) return null;
    const s = ctx.createBufferSource(); s.buffer = buf; s.playbackRate.value = rate;
    const g = ctx.createGain(); g.gain.value = gain * (manifest[id].gain ?? 1); let head = s;
    if (filter === 'radio') { const h = ctx.createBiquadFilter(), l = ctx.createBiquadFilter(); h.type = 'highpass'; h.frequency.value = 420; l.type = 'lowpass'; l.frequency.value = 2900; l.Q.value = 1.2; s.connect(h); h.connect(l); head = l; g.gain.value *= 1.5; }
    head.connect(g);
    if (tremble > 0) { // an unsteady voice: pitch and loudness waver together, never quite evenly
      const a = ctx.createOscillator(), z = ctx.createOscillator(), d = ctx.createGain(), v = ctx.createGain(), t = ctx.currentTime + delay; a.frequency.value = 6.3; z.frequency.value = 1.7; d.gain.value = 34 * tremble; v.gain.value = g.gain.value * .2 * tremble;
      const w = ctx.createGain(); w.gain.value = 2.2; z.connect(w).connect(a.frequency); a.connect(d).connect(s.detune); a.connect(v).connect(g.gain); s.detune.value = 40 * tremble; for (const o of [a, z]) { o.start(t); o.stop(t + buf.duration + .3); }
    }
    if (cut) { const t = ctx.currentTime + delay + cut; g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(0, t + .012); }
    place(g, pos, w).connect(bus[b]);
    if (b === 'voice') { const t = ctx.currentTime + delay; duckG.gain.setTargetAtTime(.56, t, .05); clearTimeout(play.d); play.d = setTimeout(() => duckG.gain.setTargetAtTime(1, ctx.currentTime, .2), (delay + buf.duration + .15) * 1000); } s.start(ctx.currentTime + delay);
    return { dur: buf.duration / rate, stop(f = .1) { g.gain.setTargetAtTime(0, ctx.currentTime, f / 3); try { s.stop(ctx.currentTime + f * 2); } catch { } } };
  }
  // --- beds
  const breathG = ctx.createGain(); breathG.connect(bus.body); const breathe = (v, tc) => breathG.gain.setTargetAtTime(v, ctx.currentTime, tc);
  async function bed(id, level, fade = 4) {
    let b = beds.get(id);
    if (!b) {
      if (level <= 0) return;
      const g = ctx.createGain(); g.gain.value = 0; g.connect(/^breath_/.test(id) ? breathG : /^heart_/.test(id) ? bus.body : /^listen_/.test(id) ? master : duckG); b = { g, level: 0, src: null }; beds.set(id, b);
    }
    b.level = level;
    if (level > 0 && !b.src) {
      b.src = 'loading'; const buf = await load(id);
      if (!buf) { b.src = null; return; }
      const s = ctx.createBufferSource(), m = manifest[id]; s.buffer = buf; s.loop = true;
      if (m.loopEnd) { s.loopStart = m.loopStart || 0; s.loopEnd = m.loopEnd; }
      s.connect(b.g); s.start(0, (m.loopStart || 0) + (/^listen_/.test(id) ? Math.random() * 20 : 0)); b.src = s; // a listening loop never starts on the same call twice
    }
    const t = ctx.currentTime; b.g.gain.cancelScheduledValues(t); b.g.gain.setTargetAtTime(b.level * (manifest[id]?.gain ?? 1), t, fade / 3);
    if (level <= 0) setTimeout(() => { if (b.level <= 0 && b.src && b.src !== 'loading') { b.src.stop(); b.src = null; buffers.delete(id); files.delete(manifest[id]?.file); } }, fade * 2500);
  }
  function zone(id, fade = 5) {
    for (const [k, m] of Object.entries(manifest)) if (m.loop && m.zones?.length && !SCRIPTED.has(k)) bed(k, m.zones.includes(id) ? 1 : 0, fade);
  }
  const allBeds = (level, fade) => { for (const k of beds.keys()) if (level === 0 || beds.get(k).level > 0) bed(k, level, fade); };
  function listener(pos, f, u) {
    const l = ctx.listener, t = ctx.currentTime;
    if (l.positionX) {
      l.positionX.setTargetAtTime(pos.x, t, .03); l.positionY.setTargetAtTime(pos.y, t, .03); l.positionZ.setTargetAtTime(pos.z, t, .03);
      l.forwardX.setTargetAtTime(f.x, t, .03); l.forwardY.setTargetAtTime(f.y, t, .03); l.forwardZ.setTargetAtTime(f.z, t, .03);
      l.upX.setTargetAtTime(u.x, t, .03); l.upY.setTargetAtTime(u.y, t, .03); l.upZ.setTargetAtTime(u.z, t, .03);
    } else { l.setPosition(pos.x, pos.y, pos.z); l.setOrientation(f.x, f.y, f.z, u.x, u.y, u.z); }
  }
  const user = { voice: 1, amb: 1, sfx: 1, body: 1, music: 1 }, now = { voice: 1, amb: 1, sfx: 1, body: 1, music: 1 };
  const level = (n, v, tc = .3) => { now[n] = v; bus[n].gain.setTargetAtTime(v * user[n], ctx.currentTime, tc); };
  const mix = (n, v) => { if (user[n] !== v) { user[n] = v; level(n, now[n], .05); } };
  const volume = v => master.gain.setTargetAtTime(v, ctx.currentTime, .05);
  return { mix, breathe, set output(o) { panning = o === 'speakers' ? 'equalpower' : 'HRTF'; }, ctx, init, load, drop, play, bed, zone, allBeds, listener, level, volume, has, get manifest() { return manifest; } };
}
