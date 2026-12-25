// NOISE FLOOR: visuals entry point. See ../CONTRACT.md for the agreed interface.
import * as THREE from 'three';
import { patchWater } from './water.js';
import { makeTextures } from './textures.js';
import { shared } from './surface.js';
import { buildTerrain, collide as collideRock, field, rippleUniforms } from './terrain.js';
import { Post, GLOWS } from './post.js';
import { makeSnow, makeHalos } from './snow.js';
import { LEVELS, Models, Rig } from './lod.js';
import { buildRich } from './rich.js';
import { setDetail } from './kit.js';
import { ZONES, at, groundAt, depthAt, zoneAt, PLAIN_Y } from './layout.js';
import { buildPlover, buildCockpit, HULL } from './sub.js';
import { CABIN, collideCabin, eyeAt } from './cabin.js';
import { Arms, buildDiver, buildHelmetRim } from './suit.js';
import * as Props from './props.js';
import { floor as buildFloor, THINGS } from './floor.js';
import { life as buildLife } from './life.js';
import { drawings as buildDrawings } from './drawings.js';
import { lanterns, starer, BLUE } from './glimmer.js';
import { seabed as buildSeabed } from './seabed.js';
import { quiet as buildQuiet } from './quiet.js';
import { shelter as buildShelter, DOOR_Z } from './shelter.js';
import { dread as buildDread } from './dread.js';
import { recorders as buildRecorders } from './recorders.js';
import { clamp, lerp, smooth, damp } from './noise.js';

patchWater();
const PI = Math.PI, V = (x, y, z) => new THREE.Vector3(x, y, z);
const SEAT = V(0, 400, 0);
// Look of each place: water density, haze colour, faint ambient above and below.
// The deeper, the darker: from the Fall on, almost nothing is seen outside the lamp.
const LOOK = {
  sub: { d: 0.030, haze: [0.0002, 0.0007, 0.0013], sky: [0.03, 0.07, 0.10], gnd: [0.008, 0.012, 0.016] },
  sill: { d: 0.038, haze: [0.00015, 0.00067, 0.00113], sky: [0.021, 0.0546, 0.0798], gnd: [0.00504, 0.00924, 0.01176] },
  garden: { d: 0.042, haze: [0.00015, 0.00069, 0.00096], sky: [0.021, 0.051, 0.066], gnd: [0.006, 0.0108, 0.012] },
  array: { d: 0.040, haze: [0.0001, 0.00032, 0.00046], sky: [0.011, 0.024, 0.032], gnd: [0.0036, 0.0052, 0.0056] },
  narrows: { d: 0.060, haze: [0.00006, 0.00021, 0.00033], sky: [0.0066, 0.015, 0.0195], gnd: [0.0021, 0.0036, 0.0042] },
  fall: { d: 0.043, haze: [0.00005, 0.00017, 0.00025], sky: [0.0065, 0.013, 0.0169], gnd: [0.00234, 0.00312, 0.00338] },
  station: { d: 0.043, haze: [0.00003, 0.00009, 0.00014], sky: [0.0032, 0.0065, 0.0088], gnd: [0.0012, 0.0018, 0.002] },
  stair: { d: 0.046, haze: [0.00004, 0.00009, 0.00011], sky: [0.004, 0.0065, 0.008], gnd: [0.0014, 0.0018, 0.0018] },
  room: { d: 0.045, haze: [0.0003, 0.00035, 0.0004], sky: [0.0225, 0.026, 0.029], gnd: [0.01, 0.01, 0.009] },
  floor: { d: 0.036, haze: [0.00004, 0.00012, 0.0002], sky: [0.0039, 0.00845, 0.01196], gnd: [0.00156, 0.00234, 0.00286] },
};

/** Models every object in the world at one level of detail. */
function modelWorld(tex, detail) {
  setDetail(Math.max(detail, 0.62)); const cockpit = buildCockpit(tex); // seen close, and alone on screen
  setDetail(detail); const w = { plover: buildPlover(tex), cockpit, beacons: Props.beacons(tex), garden: Props.garden(tex), choir: Props.choir(tex), whales: Props.whaleFall(tex), rovers: Props.rovers(tex), stair: Props.stair(tex), room: buildShelter(tex), line: Props.guideLine(tex), way: Props.wayside(tex), pryce: buildDiver(tex), rim: buildHelmetRim(tex), floor: buildFloor(tex), life: buildLife(tex), pics: buildDrawings(tex), quiet: buildQuiet(tex), tapes: buildRecorders(tex), dread: buildDread(tex) }; w.danny = w.pryce.clone(); w.bed = buildSeabed(tex, [...w.way.userData.solids, ...w.pics.userData.solids]);
  // The stone Pryce sits on.
  const k = new THREE.Mesh(new THREE.DodecahedronGeometry(0.42, detail < 0.5 ? 1 : 2), w.stair.children[0].children[0].material), p = k.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const n = 1 + 0.12 * Math.sin(p.getX(i) * 9 + p.getZ(i) * 7); p.setXYZ(i, p.getX(i) * n * 1.05, p.getY(i) * 0.62, p.getZ(i) * n); } k.geometry.computeVertexNormals(); k.geometry.deleteAttribute('uv'); k.castShadow = k.receiveShadow = true; const seat = new THREE.Group(); seat.userData.kit = true; seat.position.set(0, 0.19, 0.08); seat.add(k); w.pryce.add(seat);
  setDetail(1); return w;
}
const rootsOf = (w) => [w.plover, w.cockpit, ...Object.values(w.beacons), w.garden, w.choir, w.whales, w.rovers, w.stair, w.room, w.line, w.way, w.pryce, w.rim, w.floor, w.danny, w.life, w.pics, w.quiet, w.tapes, w.dread, w.bed];
const modelArms = (tex, detail) => { setDetail(detail); const a = new Arms(tex); setDetail(1); return a; };

export function createVisuals({ renderer, scene, camera, quality = 'medium' }) {
  if (!LEVELS[quality]) quality = 'medium'; let L = LEVELS[quality];
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  const texTargets = {}, tex = makeTextures(renderer, L.lite ? 2 : quality === 'low' ? 4 : 8, L.rich ? 2 : 1, texTargets); let texUp = L.rich ? 2 : 1; shared.uGrime.value = tex.rock;
  const post = new Post(renderer, quality), vu = post.vu, fu = post.fu;
  scene.background = new THREE.Color(0x000000); scene.fog = new THREE.FogExp2(0x000000, 0.035); camera.near = 0.04; camera.far = 160;
  if (!camera.parent) scene.add(camera);
  const world = new THREE.Group(); world.name = 'world'; scene.add(world);
  const hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 1); scene.add(hemi);
  // Lights are a fixed set, moved to wherever they matter, so shaders never recompile mid-game.
  const lamp = new THREE.SpotLight(0xe8f1ff, 0, 60, 0.66, 0.35, 2); lamp.castShadow = true; lamp.shadow.bias = -0.0006; lamp.shadow.normalBias = 0.03; lamp.shadow.camera.near = 0.25; lamp.shadow.camera.far = 45; scene.add(lamp, lamp.target);
  const flood = new THREE.SpotLight(0xffe9c8, 0, 60, 0.6, 0.5, 2); flood.shadow.bias = -0.0008; flood.shadow.normalBias = 0.04; flood.shadow.mapSize.set(2048, 2048); flood.shadow.camera.near = 0.6; flood.shadow.camera.far = 40; scene.add(flood, flood.target);
  const points = [0, 1, 2, 3, 4, 5, 6, 7].map(() => { const p = new THREE.PointLight(0xffffff, 0, 16, 2); scene.add(p); return p; });

  // Objects
  const W0 = modelWorld(tex, L.detail), { plover, cockpit, beacons, garden, choir, whales, rovers, stair, room, line, way, pryce, rim, floor: deep, danny, life, pics, quiet, tapes, dread, bed } = W0; plover.position.set(0, groundAt(0, 10) + 0.02, 11.5); plover.rotation.y = 0; world.add(plover);
  cockpit.position.copy(SEAT); scene.add(cockpit); const cabinLights = cockpit.userData.lights; cabinLights.forEach((l) => cockpit.remove(l));
  Object.values(beacons).forEach((b) => world.add(b));
  world.add(garden, choir, whales, rovers, stair, room, line, way);
  { const x = 5.4, z = -381; pryce.position.set(x, Props.ground(x, z) - 0.02, z); pryce.rotation.y = 0.12; } world.add(pryce); danny.position.set(THINGS.danny[0], PLAIN_Y - 0.03, THINGS.danny[1]); danny.rotation.set(-0.03, PI, 0.03, 'YXZ'); world.add(deep, danny, life, pics, bed, bed.userData.puffs); scene.add(quiet, tapes, dread); const D8 = dread.userData; D8.use(deep.userData); const Q = quiet.userData; Q.puff = (...a) => bed.userData.puff(...a); const shoals = lanterns(), stare = starer(); world.add(shoals, stare); stare.userData.event = (what, p) => { if (what === 'gone') bed.userData.puff(p.clone().setY(p.y + 0.2), 10, 4, 0.2, 0.2); api?.onStare?.(what, p); };
  const choirAmber = choir.userData.amber.color.clone(), arms = modelArms(tex, L.arms), rig = new THREE.Group(); rig.name = 'rig'; camera.add(rig); rig.add(arms.root); rim.position.z = -0.125; rig.add(rim);
  const models = new Models(rootsOf(W0), L.mesh, (l) => rootsOf(modelWorld(tex, l.detail)), tex), hands = new Rig(arms.root, L.mesh, (l) => modelArms(tex, l.arms).root, tex);
  let extras = null, snow = makeSnow(L.snow, vu, L.box); scene.add(snow); const halos = makeHalos(vu, GLOWS); scene.add(halos);
  // Silt cloud thrown up on touchdown and by sudden movement.
  const P = {}; for (const z of ZONES) P[z.id] = z;

  // Route
  const swimY = (x, z) => groundAt(x, z) + 1.55, pts = []; for (let z = 2; z >= -575; z -= 4) pts.push(V(at('x', z), swimY(at('x', z), z), z)); pts[0].set(0, swimY(0, 2), 2);
  const curve = new THREE.CatmullRomCurve3(pts); curve.arcLengthDivisions = 800;
  const uOfZ = (z) => { let a = 0, b = 1; for (let i = 0; i < 24; i++) { const m = (a + b) / 2; if (curve.getPointAt(m).z > z) a = m; else b = m; } return (a + b) / 2; };
  const checkpoints = ZONES.slice(1).map((z) => { const cz = z.id === 'room' ? -474.1 : z.at[2] + 3.6, x = lerp(at('x', cz), z.at[0], 0.3), u = clamp(uOfZ(cz)); return { id: z.id, u, position: V(x, swimY(x, cz), cz), yaw: z.id === 'room' ? 0 : Math.atan2(-(z.at[0] - x), -(z.at[2] - cz)), depth: z.depth }; });

  // Things too solid to swim through, as upright cylinders.
  const solids = [...way.userData.solids, ...deep.userData.solids, ...pics.userData.solids, ...bed.userData.solids, ...room.userData.solids], solid = (p, r, h) => solids.push({ x: p.x, z: p.z, r, y0: p.y - 9, y1: p.y + h });
  for (const l of rovers.userData.lamps) for (const o of [0.4, 1.1, 1.9]) solid(V(l.pos.x, l.pos.y, l.pos.z + o), 0.85, 0.9);
  for (const l of choir.userData.lamps) solid(V(l.x, l.y, l.z - 0.2), 0.28, 9); solid(choir.userData.console, 0.62, 0.2); solid(pryce.position, 0.5, 1.5); solid(danny.position, 0.5, 1.5); for (const id in beacons) solid(beacons[id].position, 0.12, 1.1);
  // Anchors
  const A = {}, mark = (name, p) => { const o = new THREE.Object3D(); o.name = 'anchor_' + name; o.position.copy(p); scene.add(o); o.updateMatrixWorld(); return (A[name] = o); };
  for (const id in beacons) mark('beacon_' + id, beacons[id].userData.pos);
  for (const id in cockpit.userData.cabin.at) mark(id, SEAT.clone().add(cockpit.userData.cabin.at[id])); mark('window', SEAT.clone().add(V(0, -0.12, -1))); mark('speaker', SEAT.clone().add(V(-0.3, -0.5, -0.6)));
  mark('sub', plover.position.clone().add(V(0, 1.5 * HULL, 0))); mark('sub_hatch', plover.position.clone().add(V(0, 2.9 * HULL, 0))); mark('fish', garden.userData.focus); mark('masts', choir.userData.lamps[8].clone().add(V(0, 3.4, 0)));
  mark('ripples', V(-5, Props.ground(-5, -164), -164)); mark('console', choir.userData.console); mark('skulls', V(1, groundAt(1, -298) + 1, -298)); mark('rovers', rovers.userData.lamps[1].pos); mark('suit_pryce', pryce.position.clone().add(V(0, 1.2, 0)));
  mark('mug', room.userData.mug); for (let i = 0; i < 3; i++) mark('room_drawing_' + (i + 1), room.userData.drawings[i]); for (const r of tapes.userData.list) mark('recorder_' + r.id, r.home); mark('fall_rib', V(at('x', -298), groundAt(at('x', -298), -298) + 1.5, -298)); mark('sill_edge', V(9, -2, -9)); mark('room_door', V(0, room.userData.lampPos.y + 0.4, DOOR_Z)); mark('headset', room.userData.headsetPos); mark('desk', room.userData.lampPos); mark('floor', V(0, PLAIN_Y, -575)); mark('edge', V(9, -2, -9)); for (const id in deep.userData.at) mark(id, deep.userData.at[id]); for (const id in pics.userData.at) mark(id, pics.userData.at[id]);
  const rel = { ahead: [0, 0.5, -14], behind: [0.4, 0.1, 2.2], left: [-3, 0, -0.5], right: [3, 0, -0.5] }; for (const n in rel) mark(n, V(0, 0, 0));

  // State
  const S = { zone: 'sub', look: null, t: 0, snowY: 0, snowV: 1, snowSet: null, flick: 0, lampOut: 1, bump: 0, fluid: 0, fluidGo: 0, fade: 1, fadeTo: 1, fadeRate: 0.5, heave: 0, heaveTo: 0, voice: 0, voiceTo: 0, rip: 0, ripTo: 0, blue: 0, blueTo: 0, sit: 0, roverQ: [], cabin: 1, cabinTo: 1, stress: 0, touchdown: -1, bloomSilt: 0, montage: null, open: 0, openTo: 0, loaded: 0, ready: false, amberLamp: 0, montageI: -1 };
  let look = structuredClone(LOOK.sub), terrain = null, W = 0, H = 0; const def = { velocity: V(0, 0, 0), breath: 0.5, stress: 0, lamp: 1, ambient: 62, depth: 0 };
  let api = null; const grounds = {}; let job = 0;
  // The trench is meshed once per level. While a new one is being made, the old one stays in place.
  // The finest one takes several times longer, so the dive starts on High's rock and the fine rock is made
  // a little at a time behind it. `api.fine` resolves when it is in place.
  async function refine(l, mine) {
    const t = grounds[l.mesh] ??= await buildTerrain(tex, null, { cell: l.cell, mode: 'rich', plain: l.plain, budget: 4, stop: () => mine !== job }); if (!t || mine !== job) { if (!t) delete grounds[l.mesh]; return; }
    await renderer.compileAsync(t, camera, scene); if (mine !== job) return; world.remove(terrain); terrain = t; world.add(t);
  }
  async function useTerrain() {
    const mine = ++job, want = L, l = L.rich && !grounds[L.mesh] ? LEVELS.high : L; let t = grounds[l.mesh];
    if (!t) { t = await buildTerrain(tex, (p) => { if (mine === job) { if (!S.ready) S.loaded = p; api?.onProgress?.(p); } }, { cell: l.cell, mode: l.lite ? 'lite' : l.mesh === 'low' ? 'low' : l.rich ? 'rich' : '', plain: l.plain, stop: () => mine !== job }); if (t) grounds[l.mesh] = t; }
    if (mine !== job) return api.ready; // the level changed again meanwhile
    if (terrain) world.remove(terrain); terrain = t; world.add(t); S.loaded = 1; S.ready = true; renderer.toneMapping = THREE.NoToneMapping; await renderer.compileAsync(scene, camera); if (mine !== job) return api.ready; api?.onProgress?.(1); api.fine = l !== want ? refine(want, mine) : null;
  }
  const tmp = V(0, 0, 0), tmp2 = V(0, 0, 0), tmp3 = V(0, 0, 0), m4 = new THREE.Matrix4(), vm = new THREE.Matrix4(), col = new THREE.Color(), smoothOff = V(0, 0, 0); let lastPing = null;

  // Sonar: contour lines sweeping the rock, added to every terrain shader through one uniform set.
  const near = (z, d) => Math.abs(camera.position.z - z) < d;
  const reach = new THREE.Sphere(), within = (g, d) => { let c = g; while (c && !c.isMesh) c = c.children[0]; if (!c) return true; if (c.isInstancedMesh) reach.copy(c.boundingSphere); else { if (!c.geometry.boundingSphere) c.geometry.computeBoundingSphere(); reach.copy(c.geometry.boundingSphere); c.updateWorldMatrix(true, false); reach.applyMatrix4(c.matrixWorld); } return reach.center.distanceTo(camera.position) - reach.radius < d; };
  function cullProps(sub) {
    world.visible = !sub; cockpit.visible = sub; const z = camera.position.z; plover.visible = z > -45; garden.visible = z > -135 && z < -38; choir.visible = z > -205 && z < -112; whales.visible = z > -365 && z < -235; rovers.visible = z > -415 && z < -328; pryce.visible = rovers.visible; stair.visible = z > -475 && z < -362; room.visible = z < -445 && z > -530; for (const c of pics.children) c.visible = within(c, Math.min(26, L.cut)); deep.visible = danny.visible = z < -474; if (deep.visible) for (const c of deep.children) c.visible = within(c, Math.min(60, L.cut)); line.visible = z > -175; way.visible = z < -5 && z > -430; for (const c of way.children) c.visible = within(c, Math.min(50, L.cut));
    for (const g of [garden, whales, stair, line]) if (g.visible) for (const c of g.children) if (c.name !== 'fish') c.visible = L.cut >= 60 || within(c, L.cut); // always set, or what a low level hid stays hidden after a switch up
    for (const id in beacons) beacons[id].visible = Math.abs(P[id].at[2] - z) < 70;
    bed.visible = z > -475; if (bed.visible) for (const c of bed.children) c.visible = within(c, /chimneys|rocks/.test(c.name) ? Math.min(50, L.cut * 0.7) : /^(nodule|split_nodule|worm_track|holes|skin)$/.test(c.name) ? 15 : Math.min(32, L.cut * 0.5));
    if (extras?.visible) for (const c of extras.children) c.visible = c.userData.show(z) && (c.isPoints || within(c, c.userData.far));
    if (terrain) for (const c of terrain.children) if (c.name !== 'plain') { const b = c.geometry.boundingSphere; c.visible = b.center.distanceTo(camera.position) - b.radius < L.cut; } else c.visible = z < -455;
  }
  const glows = []; // {pos, r, g, b, light}
  const G = (pos, c, k, light = k, rank = 1) => glows.push({ pos, c, k, light, rank });
  function gatherLights(t, sub, s) {
    glows.length = 0; if (sub) return;
    for (const id in beacons) { const b = beacons[id].userData; if (beacons[id].visible) G(b.pos, b.color, b.now * 0.5, b.now * 3.4); }
    if (plover.visible) { G(tmp2.copy(plover.userData.amberPos).add(plover.position).clone(), V(1, 0.5, 0.16), 0.18 + 0.12 * Math.max(0, Math.sin(t * 1.6)), 1.2); G(plover.position.clone().add(V(0, 1.47 * HULL, -2.0 * HULL)), V(1, 0.5, 0.17), 0.05, 1.2); for (const l of plover.userData.lampPos) G(l.clone().add(plover.position), V(1, 0.86, 0.66), 0.12, 0); }
    for (const r of tapes.userData.list) if (r.k > 0.02 && r.o.visible) G(r.p, V(1, 0.09, 0.05), 0.012 * r.k, (r.to ? 0.16 : 0.5) * r.k, 6);
    if (arms.act?.name === 'knock') G(arms.scr.getWorldPosition(V(0, 0, 0)).addScaledVector(camera.getWorldDirection(V(0, 0, 0)), -0.02).add(V(0, 0.16, 0)), V(1, 0.6, 0.25), 0, 0.05, 90);
    for (const l of D8.lamps) l.light ? G(l.p, l.warm ? V(1, 0.55, 0.2) : V(0.8, 0.9, 1), 0, l.light, 60) : G(l.p, V(1, 0.46, 0.11), l.k, 0);
    if (Q.glow) G(Q.pos.clone().lerp(camera.position, Q.id ? 0.16 : 0), V(1, 0.72, 0.42), 0.012 * Q.glow, 1.5 * Q.glow, 50);
    if (life.visible) for (const f of life.userData.fish) if (f.visible && (f.kind === 'jelly' || f.kind === 'dumbo')) G(f.position, BLUE, 0.007, 0.22 * (1 - garden.userData.still * (f.position.z > -127)));
    if (shoals.visible) for (const l of shoals.userData.lights) G(l.p, BLUE, 0.022 * l.k, 0.75 * l.k);
    if (choir.visible) choir.userData.lamps.forEach((l) => G(l, V(1, 0.5, 0.14), 0.1 * choir.userData.level, 0.7 * choir.userData.level));
    if (rovers.visible) for (const l of rovers.userData.lamps) G(l.pos, V(0.86, 0.95, 1), 0.09 * l.level, 0);
    if (pryce.visible) G(pryce.position.clone().add(V(0.22, 1.42, -0.12)), V(1, 0.5, 0.15), 0.07, 0.6);
    if (deep.visible) { deep.userData.lights.forEach((l, i) => { const q = deep.userData.level[i]; if (q > 0.02) G(l, V(1, 0.46, 0.11), 0.045 * q, (i < deep.userData.trail ? 0.85 : 0.3) * q * smooth(0.2, 2.6, l.distanceTo(camera.position))); }); G(danny.position.clone().add(V(0.35, 1.0, 1.15)), V(1, 0.5, 0.15), 0, 2.4 * deep.userData.level.at(-1), 9); }
    if (room.visible) for (const q of room.userData.spots) if (q.now > 0.02) G(q.p, V(1, 0.66, 0.34), 0.03 * q.now, 2.6 * q.now, 9);
  }
  post.onVolume = (cam) => {
    vm.copy(cam.matrixWorldInverse); vu.uDensity.value = scene.fog.density;
    // Same projection the shadow pass used, taken from view space.
    const sh = lamp.shadow; if (sh.map?.depthTexture && lamp.intensity > 0) { vu.tShadow.value = sh.map.depthTexture; vu.uShadowM.value.multiplyMatrices(sh.matrix, cam.matrixWorld); vu.uHasShadow.value = 1; } else vu.uHasShadow.value = 0;
    const s2 = flood.shadow; if (L.rich && s2.map?.depthTexture && flood.intensity > 0) { vu.tShadow2.value = s2.map.depthTexture; vu.uShadowM2.value.multiplyMatrices(s2.matrix, cam.matrixWorld); vu.uHasShadow2.value = 1; } else vu.uHasShadow2.value = 0;
  };
  function lightUniforms() {
    camera.updateMatrixWorld(); vm.copy(camera.matrixWorld).invert(); const set = (i, L, k) => { L.updateMatrixWorld(); L.target.updateMatrixWorld(); vu.uSpotP.value[i].setFromMatrixPosition(L.matrixWorld).applyMatrix4(vm); tmp.setFromMatrixPosition(L.target.matrixWorld).sub(tmp2.setFromMatrixPosition(L.matrixWorld)).normalize().transformDirection(vm); vu.uSpotD.value[i].copy(tmp); vu.uSpotC.value[i].set(L.color.r, L.color.g, L.color.b).multiplyScalar(L.intensity * k); vu.uSpotA.value[i] = Math.cos(L.angle); };
    set(0, lamp, 0.0021); set(1, flood, 0.0045); vu.uSpotC.value[2].set(0, 0, 0);
    const cp = camera.getWorldPosition(tmp2).clone(); glows.forEach((g) => { g.d = g.pos.distanceTo(cp); }); glows.sort((a, b) => b.k / (b.d + 2) - a.k / (a.d + 2));
    for (let i = 0; i < GLOWS; i++) { const g = glows[i]; if (g && g.d < 75) { vu.uGlowP.value[i].copy(g.pos).applyMatrix4(vm); vu.uGlowC.value[i].copy(g.c).multiplyScalar(g.k); } else vu.uGlowC.value[i].set(0, 0, 0); }
    if (S.zone !== 'sub') { const near3 = glows.filter((g) => g.light > 0.01 && g.d < 45).sort((a, b) => (b.rank * b.light) / (b.d * b.d + 4) - (a.rank * a.light) / (a.d * a.d + 4)); points.forEach((p, i) => { if (L.rich && i === 7) return; const g = near3[i]; if (g) { p.position.copy(g.pos); p.color.setRGB(g.c.x, g.c.y, g.c.z); p.intensity = g.light * (1 - smooth(30, 45, g.d)); p.distance = 16; } else p.intensity = 0; }); }
  }

  // Highest level: light that lands on rock lights the water and walls around it.
  const bounceAt = V(0, 0, 0); let bounceD = 6;
  function bounce(lv, dt) {
    const p = points[7]; tmp.copy(lamp.target.position).sub(lamp.position).normalize(); let d = 0.6, f = 1; while (d < 26 && (f = field(lamp.position.x + tmp.x * d, lamp.position.y + tmp.y * d, lamp.position.z + tmp.z * d)) > 0.15) d += Math.max(0.2, f * 0.7);
    bounceD = damp(bounceD, d, 7, dt); bounceAt.copy(lamp.position).addScaledVector(tmp, Math.max(0.4, bounceD * 0.8 - 1.2)); p.position.copy(bounceAt); p.color.copy(lamp.color); p.distance = 22; p.intensity = 5 * lv * lerp(1, 0.13, S.roomK) * (1 - smooth(15, 26, bounceD)) * smooth(0.8, 6, bounceD);
  }
  // Minimum level: where the lamp's cone sits on screen. It ends early when rock is close.
  const beamEnd = V(0, 0, 0);
  function beam(lv) {
    const c = fu.uBeamC.value; if (lv <= 0) { c.set(0, 0, 0); return; } tmp.copy(lamp.target.position).sub(lamp.position).normalize(); let d = 1; while (d < 9 && field(lamp.position.x + tmp.x * d, lamp.position.y + tmp.y * d, lamp.position.z + tmp.z * d) > 0.2) d += 1; S.beamD = lerp(S.beamD ?? d, d, 0.15); beamEnd.copy(lamp.position).addScaledVector(tmp, S.beamD);
    const put = (p, u) => { p.project(camera); u.set(p.x * 0.5 * camera.aspect, p.y * 0.5); }; put(beamEnd, fu.uBeamB.value); put(tmp2.copy(lamp.position), fu.uBeamA.value); c.set(lamp.color.r * 0.9, lamp.color.g, lamp.color.b).multiplyScalar(0.085 * lv * lerp(1, 0.13, S.roomK) * smooth(0, 8, S.beamD));
  }
  // The engine names a spot a few metres off; the glimpse hangs as far beyond it as the water is open, and stays at that distance.
  const farP = V(0, 0, 0); let farId = null, farD = 0;
  function farOff(id, p) {
    if (id === 'window' || id === 'mast' || id === 'double') return p; const c = camera.position; farP.copy(p).sub(c).normalize(); if (Q.id !== id || farId !== id) { farId = id; farD = 18; }
    let d = 2; while (d < farD && field(c.x + farP.x * d, c.y + farP.y * d, c.z + farP.z * d) > 0.7) d += 0.5; farD = Math.max(d, 4); return farP.multiplyScalar(farD - 0.3).add(c);
  }
  // Where a glimpse that stands on something waits: the mast just past the left edge of the view, the double a few steps up.
  function spotFor(id) {
    const c = camera.position; if (id === 'double') { const z = c.z - 15 > -456 ? Math.min(c.z - 15, -406) : c.z + 15, x = at('x', z) + 0.35; return V(x, groundAt(x, z) + 1.25, z); }
    camera.getWorldDirection(tmp3); const a = Math.atan2(-tmp3.x, -tmp3.z) + Math.atan(Math.tan((camera.fov * Math.PI) / 360) * camera.aspect) + 0.3; let d = 21, x, z, y; do { x = c.x - Math.sin(a) * d; z = c.z - Math.cos(a) * d; y = groundAt(x, z); d -= 0.5; } while (d > 3.5 && field(x, y + 2.5, z) < 1); return V(x, y + 2.2, z);
  }
  const INIT = { snowSet: null, flick: 0, lampOut: 1, lampFade: 0, bump: 0, fluid: 0, fluidGo: 0, fade: 1, fadeTo: 1, fadeRate: 0.5, heave: 0, heaveTo: 0, voice: 0, voiceTo: 0, rip: 0, ripTo: 0, blue: 0, blueTo: 0, sit: 0, cabin: 1, cabinTo: 1, touchdown: -1, montage: null, montageI: -1, open: 0, openTo: 0, amberLamp: 0, lastD: undefined, hits: null, two: null };
  const order = ZONES.map((z) => z.id);
  const cues = {
    reset() {
      Object.assign(S, INIT); S.roverQ = []; for (const id in beacons) { const b = beacons[id].userData; b.level = b.target = 0.42; b.pulse = 0; }
      Object.assign(garden.userData, { still: 0, target: 0, leaver: 0 }); choir.userData.level = 1; choir.userData.amber.color.copy(choirAmber); for (const l of rovers.userData.lamps) l.level = l.target = 1; room.userData.reset(); deep.userData.reset(); life.userData.reset(); bed.userData.reset(); shoals.userData.reset(); stare.userData.reset(); tapes.userData.reset(); D8.reset(); Q.settle(); Q.reset(); arms.act = null; lastPing = null; cockpit.userData.cabin.reset();
    },
    /** Set the world up as it stands when a saved game continues at checkpoint p.id. */
    restore(p) {
      cues.reset(); const n = order.indexOf(p.id); if (n < 0) return; const past = (id) => n > order.indexOf(id);
      for (const id in beacons) if (past(id)) { const b = beacons[id].userData; b.level = b.target = id === 'narrows' ? 0 : 1; } if (past('garden')) garden.userData.still = garden.userData.target = 1;
      if (n >= order.indexOf('station')) S.snowSet = n >= order.indexOf('room') ? -1 : 0; if (past('station')) for (const l of rovers.userData.lamps) l.level = l.target = 0;
      if (past('room')) { cues.room_open({ instant: true }); room.userData.headset.visible = false; } for (const q of ['narrows', 'fall', 'station']) if (past(q)) tapes.userData.skip(q); S.snowV = S.snowSet ?? 1;
    },
    beacon_on(p) { const b = beacons[p.id || p.target?.replace('beacon_', '') || S.zone]?.userData; if (b) { b.target = 1; if (p.instant) b.level = 1; else b.pulse = p.silent ? 0.5 : 1.3; } if (!p.instant) arms.play('touch', 2.6); },
    beacon_off(p) { const b = beacons[p.target?.replace('beacon_', '') || S.zone]?.userData; if (b) { b.target = 0; b.pulse = 0; } },
    beacons_dark() { for (const id in beacons) { const b = beacons[id].userData; b.target = 0; b.pulse = 0; } choir.userData.level = 0; choir.userData.amber.color.setRGB(0.01, 0.005, 0.002); },
    fish_freeze() { garden.userData.target = 1; }, fish_free() { garden.userData.target = 0; }, fish_wake() { garden.userData.target = 0; garden.userData.leaver = 0.001; }, fish_leave() { garden.userData.leaver = 0.001; },
    snow_set(p) { S.snowSet = p.value ?? 1; }, rover_lights_out() { S.roverQ = [0.0, 1.3, 2.6].map((d, i) => ({ d, i })); const b = beacons.station.userData; b.target = 1.25; },
    sub_use(p) { cockpit.userData.cabin.use(p.id || p.target); arms.play('touch', 1.5); }, cabin_dim(p) { S.cabinTo = p.value ?? 0.45; }, sub_touchdown() { S.bump = 1; S.touchdown = 0; }, helmet_fill(p) { S.fluidGo = 1 / (p.seconds ?? 7); S.fluid = 0.0001; arms.play('seal', 3); }, hatch_open() { S.fadeRate = 1.2; S.fade = 1; },
    lamp_flicker() { S.flick = 1; }, lamp_out(p) { S.lampFade = p.seconds ?? 9; }, lamp_on() { S.lampFade = 0; S.lampOut = 1; S.amberLamp = 0; },
    /** A real fright, one of Q.scares. */ scare(p) { if (Q.locked) return; if (p.id === 'ceiling') return D8.drop(); Q.settle(); camera.updateMatrixWorld(); Q.fright(p.id, camera, p.id === 'lurch' && rovers.visible && pryce.position.distanceTo(camera.position) < 11 ? pryce : null); S.bump = Math.max(S.bump, 0.55); }, fish_touch(p) { life.userData.touch(p.index ?? -1); }, find_touch(p) { bed.userData.touch(p.index ?? -1); arms.play('touch', 1.8); }, arms_stir(p) { deep.userData.stir(p.target || p.id); if (p.target) arms.play('touch', 2); }, arms_rise() { deep.userData.riseTo = 1; }, arms_close() { deep.userData.riseTo = deep.userData.closeTo = 1; }, arms_rest() { deep.userData.riseTo = deep.userData.closeTo = deep.userData.leanTo = 0; },
    headset_on() { arms.play('ear', 2.6); room.userData.headset.visible = false; }, headset_off() { S.sit = 0; arms.play('ear', 2.2); S.voiceTo = 0; S.heaveTo = 0; S.ripTo = 0.25; }, /** The far door of the shelter, and the lights beyond it. */ room_open(p) { room.userData.unbar(p.instant); S.openTo = 1; if (p.instant) S.open = 1; deep.userData.lead(p.instant); }, room_collapse(p) { cues.room_open(p); }, room_drawing_light(p) { room.userData.light(p.n ?? p.id ?? 1); }, room_drawing_seen(p) { if ((p.id ?? p.n) < 3) room.userData.light((p.id ?? p.n) + 1); },
    recorder_take(p) { const id = p.id || p.target; for (const r of tapes.userData.list) if (r.to) return; tapes.userData.take(id); arms.play('touch', 1.6); }, recorder_play(p) { cues.recorder_take(p); }, recorder_done(p) { tapes.userData.done(p.id || p.target); },
    /** The engine dims the dying lamp itself, through state.lamp. */ lamp_fail() {}, /** Her left hand hits the lamp at these times. On the last of the first set, something is there. */ torch_hit(p) { const h = p.hits?.length ? p.hits : [0.35, 0.7]; arms.knock(h); S.hits = { t: 0, h: [...h], last: p.short ? -1 : h.at(-1) }; }, lights_out_behind() { deep.userData.snuff(); },
    /** It hunts by sound: every frame { k, position }, then hunt_end { caught }. */ hunt(p) { if (p.position) Q.stalk(clamp(p.k ?? 0, 0, 1), tmp.set(p.position.x ?? p.position[0], p.position.y ?? p.position[1], p.position.z ?? p.position[2])); }, hunt_end(p) { Q.lose(!!p.caught); },
    /** One step of the dark walk: passing, false_lights, curl, behind, snatch. */ dark(p) { camera.updateMatrixWorld(); D8.dark(p.id, camera); if (p.id === 'snatch') S.bump = Math.max(S.bump, 0.7); },
    shadow_watch(p) { if (p.behind) return cues.dark({ id: 'behind' }); const c = camera.position, d = camera.getWorldDirection(tmp3), a = Math.atan2(d.x, d.z) + 0.3, x = c.x + Math.sin(a) * 23, z = c.z + Math.cos(a) * 23; Q.loom('watch', tmp.set(x, groundAt(x, z) + 2.7, z)); }, shadow_near() { Q.loom('near', tmp.set(THINGS.danny[0] - 2.2, PLAIN_Y + 1.5, THINGS.danny[1] + 7.2)); }, shadow_pass() { Q.loom('pass', tmp.set(THINGS.danny[0] - 2.2, PLAIN_Y + 1.5, THINGS.danny[1] + 7.2)); },
    ripples_on() { S.voiceTo = 1; S.ripTo = 1; }, voice_level(p) { S.voiceTo = p.value ?? 0; }, floor_breathe() { S.heaveTo = 0.16; S.ripTo = 1.25; }, choir_open() { S.voiceTo = 2; S.heaveTo = 0.24; }, floor_still() { S.heaveTo = 0; S.voiceTo = 0; },
    sit_down() { S.sit = 1; arms.play('ear', 9999); }, black_screen(p) { S.fadeTo = 0; S.fadeRate = p.rate ?? 0.6; }, title_end() { S.fadeTo = 0; S.fadeRate = 0.25; }, fade_in(p) { S.fadeTo = 1; S.fadeRate = p.rate ?? 0.6; }, fade_out(p) { S.fadeTo = 0; S.fadeRate = p.rate ?? 0.6; },
    ascent_montage(p) { S.montage = { t: 0, each: p.each ?? 4.5 }; cues.beacons_dark(); cues.fish_leave(); S.fadeTo = 1; }, /** Home again: the cabin exactly as the dive began, whatever was touched, and nothing in it or outside it. */ sub_interior() { cues.reset(); api.setZone('sub'); api.snapLook(); Q.locked = true; }, /** The last picture of "Answer him": black, then two small amber lights that never move. */ two_lights(p) { S.two = { t: 0, delay: p.delay ?? 4, hold: p.hold ?? 8 }; }, ascent_blue(p) { S.blueTo = 1; S.blueRate = 1 / (p.seconds ?? 45); },
    link_dies() { S.flick = 0.6; }, gauge() { arms.play('gauge', 3.2); }, wall() { arms.play('wall', 3); }, reach() { arms.play('touch', 2); },
  };
  // Where the camera drifts during the wordless ascent, last place first.
  const MONT = [[-430, 0.5, 2.4], [-371, 2.8, 2.0], [-283, 0.2, 2.1], [-226, 0, 2.0], [-158, 3.4, 2.4], [-94, -2, 2.0], [-4, 0.6, 2.2]];

  api = {
    ready: null, onProgress: null, adaptive: true, get resolutionScale() { return post.scale ?? 1; }, get loaded() { return S.loaded; }, path: { curve, checkpoints }, anchors: A, objects: { plover, cockpit, beacons, garden, choir, whales, rovers, stair, room, pryce, arms, get terrain() { return terrain; } }, /** The cabin. seat = seated eye, start = standing behind the seat. walk() keeps p inside and sets its eye height. */
    sub: { seat: SEAT.clone(), yaw: 0, start: V(0, SEAT.y + CABIN.stand, 1.15), controls: Object.keys(cockpit.userData.cabin.at).filter((k) => k !== 'hatch'), walk(p, radius = 0.16, crouch = 0) { S.walkT = S.t; tmp3.copy(p).sub(SEAT); collideCabin(tmp3, Math.min(radius, 0.2)); return p.set(SEAT.x + tmp3.x, SEAT.y + eyeAt(tmp3.z, crouch), SEAT.z + tmp3.z); } }, state: S,
    /** Seen for an instant, then not there. show() every frame while it waits (k 0) and is seen (k to 1). at(id) is a fixed place, or null when the caller may choose. */
    glimpse: { ids: Q.ids, show(id, p, k = 0) { if (Q.locked) return; Q.gain = L.lite ? 0.5 : 1; Q.show(id, farOff(id, p), k, camera.position); }, hide() { Q.hide(); }, at(id) { return id === 'window' ? SEAT.clone().add(V(0.6, 0.6, -16)) : id === 'mast' || id === 'double' ? (Q.spot?.id === id ? Q.spot : (Q.spot = Object.assign(spotFor(id), { id }))) : null; } },
    /** Live list of animals to ask about: { kind, position, visible }. */ fish: life.userData.fish,
    /** Sea bed things to touch: { kind, name, verb, position, visible, range }. */ finds: bed.userData.finds,
    /** Called with ('there' | 'gone', position) when the far figure appears and when it vanishes. */ onStare: null, get dread() { return D8.ev; }, /** True while the thing over the Narrows is above the player: only then fire scare 'ceiling'. */ get ceiling() { return D8.ceiling; }, starer: stare.userData,
    /** A drawing to show large: 'room_drawing_1' to 3, or just the number. Returns a canvas, 1024 by 640. */ drawingCanvas(id) { return room.userData.panel(clamp((+String(id).match(/\d+/)?.[0] || 1) - 1, 0, 2)); },
    groundAt, depthAt: (z, y) => depthAt(z, y), zoneAt: (z) => zoneAt(z).id, field,
    collide(p, radius = 0.45) {
      if (S.zone === 'sub') return p; const before = p.y; collideRock(p, radius);
      for (let i = 0; i < solids.length; i++) { const o = solids[i], dz = p.z - o.z; if (dz > 3 || dz < -3) continue; const dx = p.x - o.x, m = o.r + radius, q = dx * dx + dz * dz; if (q < m * m && p.y > o.y0 && p.y < o.y1 + radius) { const l = Math.sqrt(q) || 1e-3; p.x = o.x + (dx / l) * m; p.z = o.z + (dz / l) * m; } }
      { const d = p.z - DOOR_Z, h = 0.1 + radius * 0.8; if (Math.abs(d) < h) { if (room.userData.open > 0.6 && Math.abs(p.x) < 0.85) { p.x = clamp(p.x, -0.42, 0.42); p.y = Math.min(p.y, groundAt(p.x, p.z) + 1.9); } else p.z = DOOR_Z + (d >= 0 ? h : -h); } }
      const g = groundAt(p.x, p.z), top = p.z < -460 && p.z > -487 ? 2.5 : 7.5;
      p.y = clamp(p.y, g + Math.max(0.55, radius), g + top); if (p.z > 6.8 && Math.abs(p.x) < 2.9 && p.y < plover.position.y + 4.8) p.z = 6.8; p.z = Math.min(p.z, 14);
      const half = Math.max(0.7, at('w', p.z)), cx = at('x', p.z); if (p.z > -500) { const lim = p.z > -46 && p.x > cx ? 5.2 : half - radius * 0.3; p.x = clamp(p.x, cx - half, cx + lim); } else { const d = Math.hypot(p.x, p.z + 575); if (d > 88) { p.x *= 88 / d; p.z = -575 + (p.z + 575) * 88 / d; } }
      return p;
    },
    setZone(id) { if (!LOOK[id]) return; S.zone = id; S.walkT = -9; if (id === 'sub') { camera.position.copy(SEAT); S.fluid = 0; S.fluidGo = 0; } else if (S.fluid > 0) { S.fluid = 0; S.fluidGo = 0; } const n = LOOK[id]; if (!S.look) { look = structuredClone(n); } S.look = n; },
    snapLook() { look = structuredClone(LOOK[S.zone]); },
    cue(name, params) { try { cues[name]?.(params || {}); } catch (e) { console.warn('visual cue failed', name, e); } }, cueNames: Object.keys(cues),
    levels: Object.keys(LEVELS),
    /** 'minimum' | 'low' | 'medium' | 'high' | 'ultra'. Works mid-game. Resolves when the new trench mesh is in place. */
    setQuality(q) {
      if (!LEVELS[q]) q = 'medium'; if (q === quality && api.ready) return api.ready; quality = q; L = LEVELS[q]; if (texUp !== (L.rich ? 2 : 1)) { texUp = L.rich ? 2 : 1; makeTextures(renderer, L.rich ? 16 : 8, texUp, texTargets); }
      models.use(L); hands.use(L); if (L.rich && !extras) { extras = buildRich(tex, { garden, deep }, L); world.add(extras); } if (extras) extras.visible = !!L.rich;
      lamp.shadow.radius = L.rich ? 2.2 : 1; if (flood.castShadow !== !!L.rich) { flood.castShadow = !!L.rich; if (!L.rich && flood.shadow.map) { flood.shadow.map.dispose(); flood.shadow.map = null; } }
      lamp.castShadow = L.shadow > 0; if (L.shadow && lamp.shadow.mapSize.x !== L.shadow) lamp.shadow.mapSize.set(L.shadow, L.shadow); if (lamp.shadow.map && lamp.shadow.map.width !== L.shadow) { lamp.shadow.map.dispose(); lamp.shadow.map = null; }
      points.forEach((p, i) => { p.visible = i < L.points; }); halos.visible = L.lite; post.setQuality(q);
      if (snow.geometry.attributes.position.count !== L.snow) { scene.remove(snow); snow.geometry.dispose(); snow.material.dispose(); snow = makeSnow(L.snow, vu, L.box); scene.add(snow); }
      return (api.ready = useTerrain());
    },
    /** Cost of the last whole frame, shadow and screen passes included. */
    stats() { return { ...S.stats, textures: renderer.info.memory.textures, programs: renderer.info.programs.length }; },
    resize(w, h, dpr = 1) { renderer.setPixelRatio(dpr); renderer.setSize(w, h, false); W = Math.max(2, Math.floor(w * dpr)); H = Math.max(2, Math.floor(h * dpr)); post.setSize(W, H); camera.aspect = w / h; camera.updateProjectionMatrix(); },
    setBrightness(b) { fu.uBright.value = b; },
    update(dt, state = {}) {
      const s = { ...def, ...state };
      // Slow machine: draw fewer pixels rather than drop frames. Steps down quickly, back up cautiously, ignores stalls.
      if (api.adaptive && S.ready && dt > 0.004 && dt < 0.12) { S.fAvg = lerp(S.fAvg ?? 0.0167, dt, 0.04); S.fN = (S.fN || 0) + 1; const sc = post.scale ?? 1; if (S.fN > 70 && S.fAvg > 0.0235 && sc > 0.55) { post.scale = Math.max(0.55, sc - 0.15); S.fN = 0; S.fDrop = (S.fDrop || 0) + 1; post.setSize(W, H); } else if (S.fN > 900 && S.fAvg < 0.0172 && sc < 1 && (S.fDrop || 0) < 4) { post.scale = Math.min(1, sc + 0.15); S.fN = 0; post.setSize(W, H); } }
      dt = Math.min(dt, 0.1); S.t += dt; const t = S.t, sub = S.zone === 'sub'; shared.uTime.value = t; fu.uTime.value = t; S.stress = damp(S.stress, s.stress || 0, 1.5, dt); shared.uStress.value = S.stress; fu.uStress.value = S.stress; fu.uBreath.value = s.breath ?? 0.5;
      // Director-controlled camera moves used by the endings.
      if (S.montage) { const M = S.montage; M.t += dt; const n = Math.min(MONT.length - 1, Math.floor(M.t / M.each)), f = M.t / M.each - n, [z, dx, h] = MONT[n], zz = z + 3 - f * -5, x = at('x', zz) + dx; camera.position.set(x, groundAt(x, zz) + h + f * 0.7, zz); camera.rotation.set(0.12 + f * 0.05, Math.PI + 0.12 * Math.sin(n * 2.1), 0, 'YXZ'); fu.uFade.value = Math.min(1, smooth(0, 0.22, f), n === MONT.length - 1 ? 1 : 1 - smooth(0.8, 1, f)); if (n !== S.montageI) { S.montageI = n; S.zone = zoneAt(zz).id; look = structuredClone(LOOK[S.zone]); } if (M.t > M.each * MONT.length) S.montage = null; }
      s.walking = sub && S.t - (S.walkT ?? -9) < 0.4; const target = LOOK[S.zone], k = 1 - Math.exp(-dt * 0.55); look.d = lerp(look.d, target.d, k); for (const c of ['haze', 'sky', 'gnd']) for (let i = 0; i < 3; i++) look[c][i] = lerp(look[c][i], target[c][i], k);
      S.roomK = damp(S.roomK ?? 0, S.zone === 'room' ? room.userData.power : S.zone === 'narrows' ? 0.62 : 0, 1.6, dt); S.open = damp(S.open, S.openTo, 0.35, dt); S.blue = clamp(S.blue + Math.sign(S.blueTo - S.blue) * dt * (S.blueRate || 0.03)); const day = sub ? Math.max(S.blue * S.blue, 0) : 0, above = sub && !S.blue ? Math.exp(-(s.depth || 0) / 190) : day;
      scene.fog.density = look.d * 0.88 * (sub ? 1 : L.fog) * (1 - above * 0.45); scene.fog.color.setRGB(look.haze[0] + 0.012 * above, look.haze[1] + 0.13 * above, look.haze[2] + 0.24 * above); hemi.intensity = L.lite ? 3 : L.rich && !sub ? 3 : 2.3; hemi.color.setRGB(look.sky[0] + 0.1 * above, look.sky[1] + 0.8 * above, look.sky[2] + 1.2 * above); hemi.groundColor.setRGB(look.gnd[0], look.gnd[1] + 0.1 * above, look.gnd[2] + 0.2 * above); scene.background.copy(scene.fog.color);
      // Sub ride
      S.cabin = damp(S.cabin, S.cabinTo, 0.8, dt); if (sub) { cockpit.userData.power = S.cabin; cockpit.userData.beam.value = L.lite ? (S.touchdown > 0 ? 0.75 : 1) : 0; cockpit.userData.update(t, s, S.stress); const cab = cockpit.userData.cabin; cab.update(dt, t, S.cabin); cab.water.uniforms.c.value.copy(scene.fog.color); cab.water.uniforms.l.value = Math.min(1, flood.intensity / 420);
        // Walking about: the game places the camera, this only adds the hull's sway.
        if (s.walking) { camera.position.x += Math.sin(t * 0.37) * 0.006; camera.position.y += Math.sin(t * 0.51) * 0.007; } else camera.position.set(SEAT.x + Math.sin(t * 0.37) * 0.006, SEAT.y + Math.sin(t * 0.51) * 0.007 + Math.sin(t * 40) * 0.0008 * (S.touchdown < 0 ? 1 : 0), SEAT.z); }
      if (S.bump > 0) { camera.position.y -= Math.sin((1 - S.bump) * 12) * S.bump * 0.035; S.bump = Math.max(0, S.bump - dt * 0.7); } if (S.touchdown >= 0) S.touchdown += dt;
      if (S.fluidGo) { S.fluid = Math.min(1, S.fluid + dt * S.fluidGo); if (S.fluid >= 1) S.fluidGo = 0; } fu.uFluid.value = S.fluid; if (!S.montage) { S.fade += Math.sign(S.fadeTo - S.fade) * Math.min(Math.abs(S.fadeTo - S.fade), dt * S.fadeRate); fu.uFade.value = S.fade; }
      fu.uTwo.value = 0; if (S.two) { const w = S.two; w.t += dt; fu.uFade.value = 0; fu.uTwo.value = smooth(w.delay, w.delay + 1.4, w.t) * (1 - smooth(w.delay + w.hold - 0.3, w.delay + w.hold, w.t)); }
      // Hand lamp
      S.flick = Math.max(0, S.flick - dt * 0.8); const fl = S.flick > 0 ? 0.45 + 0.55 * Math.sin(t * 9 + Math.sin(t * 23) * 2) * 0.5 + 0.25 : 1; if (S.lampFade > 0) { S.lampOut = Math.max(0, S.lampOut - dt / S.lampFade); S.amberLamp = smooth(1, 0.55, S.lampOut); }
      if (S.hits) { const K = S.hits; K.t += dt; while (K.h.length && K.t >= K.h[0]) { if (K.h.shift() === K.last && S.zone === 'floor') D8.glimpse(camera); S.bump = Math.max(S.bump, 0.2); } if (!K.h.length) S.hits = null; }
      const lv = sub ? 0 : (S.montage ? 1 : s.lamp ?? 1) * lerp(1, fl, Math.min(1, S.flick * 3)) * smooth(0, 0.6, S.lampOut) * D8.dim * Q.update(dt, camera); lamp.color.setRGB(lerp(0.84, 1, S.amberLamp), lerp(0.94, 0.5, S.amberLamp), lerp(1, 0.16, S.amberLamp)); lamp.intensity = (L.rich ? 600 : 460) * lv * lerp(1, 0.13, S.roomK); arms.lamp.userData.lens.color.copy(lamp.color).multiplyScalar(0.02 + 12 * lv);
      rig.visible = true; arms.root.visible = !S.montage; rim.visible = !sub || S.fluid > 0; arms.lamp.visible = !sub; arms.update(dt, sub ? { ...s, velocity: null } : s, { seated: sub && !s.walking });
      const fov = Math.tan((camera.fov * Math.PI) / 360); rim.scale.set((fov * camera.aspect * 0.125 * 1.19) / 0.2, (fov * 0.125 * 1.21) / 0.2, 1); arms.root.position.x *= clamp(camera.aspect / 1.6, 0.5, 1.2); arms.root.scale.x = 1; arms.root.position.z += camera.aspect < 1 ? -0.08 : 0;
      camera.updateMatrixWorld(true); arms.lampTip.getWorldPosition(tmp); lamp.position.copy(tmp); tmp2.set(0.0, -0.015, -14).applyMatrix4(camera.matrixWorld); const lag = 1 - Math.exp(-dt * 9); if (smoothOff.lengthSq() === 0 || smoothOff.distanceTo(tmp2) > 20) smoothOff.copy(tmp2); smoothOff.lerp(tmp2, lag); lamp.target.position.copy(smoothOff); lamp.shadow.camera.far = 45;
      // Second spot: sub floodlights, or the rovers' headlamps.
      if (sub) { flood.position.set(SEAT.x, SEAT.y + 0.9, SEAT.z - 1.6); flood.target.position.set(SEAT.x, SEAT.y - 2.2, SEAT.z - 12); flood.color.setRGB(1, 0.92, 0.78); flood.intensity = 420 * (S.touchdown > 0 ? 0.75 : 1); flood.angle = 0.75; }
      else if (camera.position.z > -60) { flood.position.copy(plover.position).add(tmp.set(0, 2.4, -1.5)); flood.target.position.copy(plover.position).add(tmp.set(0, -1.6, -16)); flood.color.setRGB(1, 0.86, 0.64); flood.intensity = 150; flood.angle = 0.72; }
      else if (rovers.visible) { const l = rovers.userData.lamps, sum = l.reduce((a, q) => a + q.level, 0) / 3; flood.position.copy(l[1].pos).add(tmp.set(0, 0.05, -0.12)); flood.target.position.copy(l[1].pos).add(tmp.set(0, -3.6, -9)); flood.color.setRGB(0.88, 0.96, 1); flood.intensity = 130 * sum; flood.angle = 0.82; } else flood.intensity = 0;
      // Animated objects
      if (S.roverQ.length) { for (const q of S.roverQ) { q.d -= dt; if (q.d <= 0) rovers.userData.lamps[q.i].target = 0; } S.roverQ = S.roverQ.filter((q) => q.d > 0); } for (const id in beacons) beacons[id].userData.update(dt, t);
      cullProps(sub); if (garden.visible && !sub) garden.userData.update(dt, t); if (choir.visible) choir.userData.update(dt, t); rovers.userData.update(dt); if (room.visible) room.userData.update(dt, t); life.visible = !sub && camera.position.z > -390; if (life.visible) life.userData.update(dt, t, camera.position, camera.getWorldDirection(tmp3), garden.userData.still, lv, scene.fog.density, Math.min(26, L.cut)); if (!sub) { shoals.userData.update(dt, t, camera.position, garden.userData.still, lv, scene.fog.density, Math.min(30, L.cut)); stare.userData.gain = L.lite ? 0.5 : 1; stare.userData.update(dt, t, camera.position, camera.getWorldDirection(tmp3), scene.fog.density, !!Q.id || !!Q.scare || !!S.montage); } D8.puff ??= Q.puff; camera.updateMatrixWorld(); D8.update(sub ? 0 : dt, t, camera, sub ? '' : S.zone, L.lite); if (deep.visible) deep.userData.update(dt, t, camera.position); if (!sub) tapes.userData.update(dt, t, camera, Math.min(26, L.cut)); else for (const r of tapes.userData.list) r.o.visible = false; if (bed.visible && !sub) bed.userData.update(dt, t, camera.position, Math.min(26, L.cut), lamp, lv, scene.fog, H / (2 * Math.tan((camera.fov * Math.PI) / 360))); else { bed.userData.puffs.visible = false; for (const f of bed.userData.finds) f.visible = false; }
      // Silt that listens
      S.heave = damp(S.heave, S.heaveTo, 0.5, dt); S.voice = damp(S.voice, S.voiceTo * (s.voice ?? (0.55 + 0.45 * Math.sin(t * 3.1) * Math.sin(t * 1.3))), 3, dt); S.rip = damp(S.rip, S.ripTo, 0.4, dt); shared.uHeave.value = S.heave; rippleUniforms.uVoice.value = S.voice; rippleUniforms.uRipple.value = S.rip * 0.5; if (S.zone === 'floor') rippleUniforms.uRingB.value.set(camera.position.x, camera.position.z, 16, 1);
      { const p = s.ping; if (p) { lastPing = p; shared.uPing.value.set(p.origin.x, p.origin.y, p.origin.z, p.radius); } shared.uPingK.value = p ? p.strength ?? 1 : 0; }
      // Snow
      const rising = sub && (s.depth || 0) < (S.lastD ?? 0) - 1e-4; S.lastD = s.depth || 0; const sv = S.snowSet ?? s.snow ?? (S.zone === 'room' || S.zone === 'floor' ? -1 : S.zone === 'station' || S.zone === 'stair' ? 0 : 1); S.snowV = damp(S.snowV, sv, 0.7, dt); const su = snow.userData.u, rate = sub ? (S.touchdown >= 0 && !rising ? -0.02 : (rising ? -1 : 1) * 1.5) : S.snowV > 0 ? -0.055 * S.snowV : -0.05 * S.snowV; S.snowY += (sub ? rate : rate) * dt; su.uOff.value.set(sub ? 0 : t * 0.018 * clamp(S.snowV), S.snowY, sub ? 0 : t * -0.026 * clamp(S.snowV)); su.uStir.value = sub ? 1 : clamp(Math.abs(S.snowV)); su.uTime.value = t; camera.getWorldPosition(su.uCam.value); if (sub) su.uCam.value.z -= snow.userData.box / 2 + 1.2; su.uPx.value = halos.material.uniforms.uPx.value = H / (2 * fov); su.uAmb.value.set(0.02, 0.05, 0.07).multiplyScalar(0.2 + above * 14);
      snow.visible = true; vu.uTime.value = t; vu.uDrift.value.set(t * 0.05, S.snowY * 0.4, t * -0.04); vu.uScatter.value = L.rich && !sub ? 1.15 : 1;
      gatherLights(t, sub, s); if (sub) { const on = 0.12 + 0.88 * cockpit.userData.cabin.lights; points[0].position.copy(SEAT).add(tmp.set(0, 0.52, -0.1)); points[0].color.setRGB(1, 0.5, 0.2); points[0].intensity = cabinLights[0].intensity; points[0].distance = 3; points[1].position.copy(SEAT).add(tmp.set(0, 1.55, 1.75)); points[1].color.setRGB(1, 0.62, 0.34); points[1].intensity = 3.6 * on * S.cabin; points[1].distance = 6; points[2].position.copy(SEAT).add(tmp.set(0, -0.42, -0.42)); points[2].color.setRGB(1, 0.55, 0.22); points[2].intensity = cabinLights[1].intensity; points[2].distance = 2; for (let i = 3; i < points.length; i++) points[i].intensity = 0; }
      lightUniforms(); if (L.lite) beam(lv); if (L.rich && !sub) { bounce(lv, dt); extras.userData.update(t, garden.userData.still, camera, su.uPx.value); } for (const n in rel) { A[n].position.set(...rel[n]).applyMatrix4(camera.matrixWorld); A[n].updateMatrixWorld(); }
    },
    render() { if (!W) { const v = renderer.getSize(new THREE.Vector2()); api.resize(v.x, v.y, renderer.getPixelRatio()); } const info = renderer.info, auto = info.autoReset; info.autoReset = false; info.reset(); post.render(scene, camera); S.stats = { triangles: info.render.triangles, calls: info.render.calls }; info.autoReset = auto; },
    dispose() { post.dispose(); },
  };
  api.setQuality(quality); api.setZone('sub'); return api;
}
