// The sonar picture on the pause screen: what the suit hears of the rock around her, drawn like an ultrasound scan.
const BEAMS = 360, STEPS = 110, TAU = Math.PI * 2;

/** One sweep all the way round, at her own height. Beam 0 looks the way she faces. */
function listen(vis, p, yaw, range) {
  const out = new Float32Array(BEAMS * STEPS), dr = range / STEPS;
  for (let b = 0; b < BEAMS; b++) {
    const a = b / BEAMS * TAU - yaw, sx = Math.sin(a), sz = -Math.cos(a); let into = 0;
    for (let i = 1; i < STEPS && into < 3.2; i++) {
      const r = i * dr, x = p.x + sx * r, z = p.z + sz * r, f = vis.field(x, p.y, z); let v;
      if (f < 0) { v = Math.exp(-into * 1.1); into += dr; } // rock answers loudest at its face, and hides what is behind it
      else { const under = p.y - vis.groundAt(x, z); v = .05 + .2 * Math.exp(-Math.max(0, under - 1) * .55) + .5 * Math.exp(-f * 3.2); }
      out[b * STEPS + i] = v;
    }
  }
  return out;
}

/** Draws into `cv`. o: {vis, pos, yaw, range, goal, dist, lights:[{position, lit}], things:[Vector3], blind, stranger, still} */
export function createSonar(cv, o) {
  const S = 340, r = Math.min(2, devicePixelRatio || 1); cv.width = cv.height = S * r; const c = cv.getContext('2d'), mid = S / 2, R = mid - 16, range = o.range;
  const base = document.createElement('canvas'), N = base.width = base.height = 300, g = base.getContext('2d'), img = g.createImageData(N, N), echo = o.blind ? null : listen(o.vis, o.pos, o.yaw, range);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const dx = (x - N / 2 + .5) / (N / 2), dy = (y - N / 2 + .5) / (N / 2), d = Math.hypot(dx, dy); if (d >= 1) continue;
    const b = Math.floor((Math.atan2(dx, -dy) / TAU + 1) * BEAMS) % BEAMS, v = echo ? echo[b * STEPS + Math.floor(d * STEPS)] : .05, n = Math.random(), k = Math.min(1, v * (.55 + 1.3 * n) + .05 * n), i = (y * N + x) * 4;
    img.data[i] = 205 * k * k + 12 * k; img.data[i + 1] = 232 * k; img.data[i + 2] = 222 * k; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const place = p => { const dx = p.x - o.pos.x, dz = p.z - o.pos.z, a = Math.atan2(dx, -dz) + o.yaw, d = Math.hypot(dx, dz) / range; return { a, d, x: mid + Math.sin(a) * d * R, y: mid - Math.cos(a) * d * R }; };
  function dot(p, size, col, ring) { if (p.d > .98) return; c.beginPath(); c.arc(p.x, p.y, size, 0, TAU); if (ring) { c.strokeStyle = col; c.lineWidth = 1.5; c.stroke(); } else { c.fillStyle = col; c.fill(); } }
  return function draw(t) {
    c.setTransform(r, 0, 0, r, 0, 0); c.clearRect(0, 0, S, S); c.save(); c.beginPath(); c.arc(mid, mid, R, 0, TAU); c.clip(); c.imageSmoothingEnabled = true; c.drawImage(base, mid - R, mid - R, R * 2, R * 2);
    const turn = o.still ? 0 : t * TAU / 5, seen = a => o.still ? 1 : .35 + .65 * (1 - (((turn - a) % TAU + TAU) % TAU) / TAU); // how lately the beam went over it
    if (!o.still && c.createConicGradient) { const s = c.createConicGradient(turn - Math.PI / 2, mid, mid); s.addColorStop(0, '#01060900'); s.addColorStop(.001, '#01060999'); s.addColorStop(.35, '#01060977'); s.addColorStop(1, '#01060900'); c.fillStyle = s; c.fillRect(0, 0, S, S); c.strokeStyle = '#d5fff466'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(mid, mid); c.lineTo(mid + Math.sin(turn) * R, mid - Math.cos(turn) * R); c.stroke(); }
    c.strokeStyle = '#8fd6c933'; c.lineWidth = 1; for (let m = 10; m < range; m += 10) { c.beginPath(); c.arc(mid, mid, m / range * R, 0, TAU); c.stroke(); }
    for (const p of o.things || []) { const q = place(p); c.globalAlpha = seen(q.a); dot(q, 2.6, '#e9fffa'); }
    if (o.stranger && t < 9) { const q = { a: o.stranger.a, d: o.stranger.d }; c.globalAlpha = Math.max(0, seen(q.a) - .3) * Math.min(1, (9 - t) / 4); c.save(); c.translate(mid + Math.sin(q.a) * q.d * R, mid - Math.cos(q.a) * q.d * R); c.rotate(q.a); const e = c.createRadialGradient(0, 0, 0, 0, 0, 26); e.addColorStop(0, '#f4fffc'); e.addColorStop(.4, '#bfe6de99'); e.addColorStop(1, '#bfe6de00'); c.scale(1, .36); c.fillStyle = e; c.fillRect(-26, -26, 52, 52); c.restore(); }
    c.globalAlpha = 1; for (const l of o.lights || []) { const q = place(l.position); dot(q, 5, '#f2ab45', !l.lit); } c.restore();
    c.strokeStyle = '#8fd6c988'; c.lineWidth = 1; c.beginPath(); c.arc(mid, mid, R, 0, TAU); c.stroke();
    c.fillStyle = '#fff'; c.beginPath(); c.moveTo(mid, mid - 9); c.lineTo(mid + 6, mid + 7); c.lineTo(mid, mid + 3); c.lineTo(mid - 6, mid + 7); c.fill(); // her, always facing up
    c.font = '13px "B612 Mono",monospace'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#c4ddd8'; c.fillText('N', mid + Math.sin(o.yaw) * (R + 8), mid - Math.cos(o.yaw) * (R + 8));
    c.fillStyle = '#a9d6cf'; for (const m of [10, 20, 30]) if (m < range) c.fillText(m + '', mid + m / range * R * .707 + 8, mid + m / range * R * .707 + 6);
    if (o.goal) { const q = place(o.goal), k = Math.min(q.d, .955), x = mid + Math.sin(q.a) * k * R, y = mid - Math.cos(q.a) * k * R, s = 8 + (o.still ? 0 : 1.5 * Math.sin(t * 4)); c.fillStyle = '#f2ab45'; c.strokeStyle = '#02080b'; c.lineWidth = 2; c.beginPath(); c.moveTo(x, y - s); c.lineTo(x + s * .8, y); c.lineTo(x, y + s); c.lineTo(x - s * .8, y); c.closePath(); c.stroke(); c.fill(); }
  };
}
