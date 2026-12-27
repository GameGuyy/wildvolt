// Everything the player sees and touches: drawing, dragging, sound, saves and
// the phone test. The rules, textures and sounds come from board.wasm.
/* global BOARD_WASM, WildvoltShell */

const scriptBegan = performance.now();
const { gameId, version } = JSON.parse(document.getElementById('game').textContent);
const $ = (id) => document.getElementById(id);
const canvas = $('view');
const calm = matchMedia('(prefers-reduced-motion: reduce)');

const SIDE = 8;
const CELLS = SIDE * SIDE;
const USED = -1; // a tray slot whose piece has been placed
const EMPTY_BOARD = '0'.repeat(CELLS);

const clamp = (x, low, high) => Math.min(high, Math.max(low, x));
const mix = (a, b, t) => a + (b - a) * t;
const easeOut = (t) => 1 - (1 - t) ** 3;
const pause = () => new Promise((done) => setTimeout(done, 16));

// ---- Colours, as light amounts rather than screen values ----

const light = (hex) => [16, 8, 0].map((shift) => (((hex >> shift) & 255) / 255) ** 2.2);
// By piece number: square, bar of 4, bar of 3, L, single.
const TINTS = [0xff9a1f, 0x22d3f5, 0x2be38f, 0xa35cff, 0xff3d6e].map(light);
const GOLD = light(0xf5c518);

// ---- What is measured ----

const measured = { gl: false, wasm: false, saves: 'new', opens: 1, buildMs: 0, soundMs: 0, fps: 0, p95: 0 };

function result() {
  return { ...measured, audio: soundIsPlaying() };
}

function resultLine() {
  const r = result();
  // Rounded so that art and sound add up to the whole wait.
  const tenths = (ms) => Math.round(ms / 100);
  const seconds = (count) => `${(count / 10).toFixed(1)}s`;
  const sound = tenths(r.soundMs);
  const art = tenths(r.buildMs + r.soundMs) - sound;
  const ok = (value) => (value ? 'ok' : 'no');
  return `PK0 v${version} fps=${Math.round(r.fps)} p95=${Math.round(r.p95)} art=${seconds(art)}`
    + ` sound=${seconds(sound)} saves=${r.saves} opens=${r.opens}`
    + ` gl=${ok(r.gl)} wasm=${ok(r.wasm)} audio=${ok(r.audio)}`;
}

// ---- Progress: one line of text, used for both saves and copying ----

const SAVE_KEY = `pk0.${gameId}`;
const shell = typeof WildvoltShell === 'undefined' ? null : WildvoltShell;
let opens = 1;

function checksum(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(16).padStart(8, '0');
}

function encode({ opens: count, cells, tray: pieces }) {
  const body = `PK0-${count}-${cells}-${pieces.map((piece) => piece + 1).join('')}`;
  return `${body}-${checksum(gameId + body)}`;
}

// Returns null for anything that is not a whole, undamaged line for this game.
function decode(line) {
  const parts = /^(PK0-([1-9]\d{0,8})-([0-5]{64})-([0-5]{3}))-([0-9a-f]{8})$/.exec(String(line).replace(/\s+/g, ''));
  if (!parts || checksum(gameId + parts[1]) !== parts[5]) return null;
  return { opens: Number(parts[2]), cells: parts[3], tray: [...parts[4]].map((n) => Number(n) - 1) };
}

function readSave() {
  try {
    return decode((shell ? shell.load(SAVE_KEY) : localStorage.getItem(SAVE_KEY)) ?? '');
  } catch {
    measured.saves = 'blocked';
    return null;
  }
}

function writeSave(progress) {
  try {
    if (shell) shell.save(SAVE_KEY, encode(progress));
    else localStorage.setItem(SAVE_KEY, encode(progress));
  } catch {
    measured.saves = 'blocked';
    showNote();
  }
}

function showNote() {
  $('note').textContent = measured.saves === 'blocked'
    ? "Progress won't be kept in this browser."
    : `Opened ${opens} ${opens === 1 ? 'time' : 'times'}`;
}

// ---- The board ----

let board; // the exports of board.wasm
let tray = [USED, USED, USED];

async function startBoard() {
  const bytes = Uint8Array.from(atob(BOARD_WASM), (c) => c.charCodeAt(0));
  const { instance } = await WebAssembly.instantiate(bytes, { env: { abort() { throw new Error('board stopped'); } } });
  return instance.exports;
}

// Views are made fresh each time: memory can move when it grows.
const cellsView = () => new Uint8Array(board.memory.buffer, board.cellsPtr(), CELLS);
const cellsNow = () => cellsView().join('');
const progressNow = () => ({ opens, cells: cellsNow(), tray });
const save = () => writeSave(progressNow());

function shapeOf(piece) {
  const mask = board.pieceMask(piece);
  const parts = [];
  for (let bit = 0; bit < 16; bit++) if (mask & (1 << bit)) parts.push([bit >> 2, bit & 3]);
  return {
    parts,
    rows: Math.max(...parts.map((p) => p[0])) + 1,
    cols: Math.max(...parts.map((p) => p[1])) + 1,
  };
}
let shapes = [];

function refillTray() {
  if (tray.every((piece) => piece === USED)) {
    tray = tray.map(() => Math.floor(Math.random() * board.PIECES.value));
    trayMoves = [0, 1, 2].map((slot) => ({ start: performance.now() + slot * 70, from: null }));
  }
}

function anythingFits() {
  return tray.some((piece) => {
    if (piece === USED) return false;
    for (let i = 0; i < CELLS; i++) if (board.canPlace(piece, i >> 3, i & 7)) return true;
    return false;
  });
}

function useProgress(progress) {
  drag = null;
  dying = [];
  born.fill(0);
  cellsView().set([...progress.cells].map(Number));
  tray = [...progress.tray];
  refillTray();
  checkStuck();
}

function placePiece(slot, row, col) {
  const piece = tray[slot];
  const earlier = cellsView().slice();
  const now = performance.now();
  const filled = shapes[piece].parts.map(([r, c]) => (row + r) * SIDE + col + c);
  const lines = board.place(piece, row, col);
  for (const i of filled) {
    earlier[i] = piece + 1;
    born[i] = now;
  }
  tray[slot] = USED;
  if (lines > 0) {
    const after = cellsView();
    const cleared = [];
    earlier.forEach((colour, i) => { if (colour && !after[i]) cleared.push({ cell: i, piece: colour - 1 }); });
    shatter(cleared, now + 90);
  }
  playSound(lines > 0 ? 2 : 1);
  vibrate(lines > 0 ? 30 : 12);
  refillTray();
  save();
  checkStuck();
}

function startAgain() {
  useProgress({ opens, cells: EMPTY_BOARD, tray: [USED, USED, USED] });
  save();
}

function checkStuck() {
  if (anythingFits()) return;
  openCard('None of these pieces fit', [
    ['p', 'The board has no room left for them.'],
  ], [['Start again', () => { startAgain(); closeCard(); }, 'gold']]);
}

// Returns whether the line was good. A bad line changes nothing.
function bringBack(line) {
  const progress = decode(line);
  if (!progress || !board) return false;
  opens = Math.max(opens, progress.opens);
  measured.opens = opens;
  useProgress(progress);
  closeCard();
  save();
  showNote();
  return true;
}

// ---- Sound ----

const SOUNDS = 4;
const RATE = 44100;
const MUSIC_SECONDS = 60;
let samples = null; // four sounds, then the music
let audio = null; // { context, buffers }, or false once refused

function makeSamples() {
  const copy = (ptr) => new Float32Array(board.memory.buffer, ptr, board.soundLength()).slice();
  const made = [];
  for (let kind = 0; kind < SOUNDS; kind++) made.push(copy(board.makeSound(kind, RATE)));
  made.push(copy(board.makeMusic(MUSIC_SECONDS, RATE)));
  return made;
}

const soundIsPlaying = () => Boolean(audio && audio.context.state === 'running' && audio.context.currentTime > 0);

// Browsers allow sound only from inside a touch, a click or a key press.
function wakeSound() {
  if (audio === false || !samples) return;
  if (navigator.userActivation && !navigator.userActivation.isActive) return;
  try {
    if (!audio) {
      const context = new (window.AudioContext || window.webkitAudioContext)();
      const buffers = samples.map((data) => {
        const buffer = context.createBuffer(1, data.length, RATE);
        buffer.getChannelData(0).set(data);
        return buffer;
      });
      audio = { context, buffers };
      startSound(SOUNDS, 0.22, true);
      samples = []; // the buffers hold them now
    }
    if (audio.context.state !== 'running') audio.context.resume().catch(() => {});
  } catch {
    audio = false;
  }
}

function startSound(index, volume, loop = false) {
  const source = audio.context.createBufferSource();
  const gain = audio.context.createGain();
  source.buffer = audio.buffers[index];
  source.loop = loop;
  gain.gain.value = volume;
  source.connect(gain).connect(audio.context.destination);
  source.start();
}

function playSound(kind) {
  if (audio) startSound(kind, 0.6);
}

function vibrate(ms) {
  try {
    if (shell?.vibrate) shell.vibrate(ms);
    else if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(ms);
  } catch { /* a phone that will not buzz still plays */ }
}

for (const kind of ['pointerdown', 'pointerup', 'click', 'keydown']) addEventListener(kind, wakeSound, true);
document.addEventListener('visibilitychange', () => {
  if (!audio) return;
  if (document.hidden) audio.context.suspend().catch(() => {});
  else audio.context.resume().catch(() => {});
});

// ---- Where things are. x goes right, y up, z towards the player ----

const BLOCK = 0.47; // half the width of a block; a cell is 1 wide
const DEPTH = 0.26; // half its thickness
const GROUND = -0.4; // the table under the board, whose floor is at 0
const RIM = 4.62; // outer edge of the gold rim
const SLOT_SCALE = 0.64;
const FLOAT_Z = 1.5; // height of a dragged piece
const FINGER_GAP = 64; // screen pixels between a finger and the piece above it
const GAP_SHRINKS_OVER = 160; // pixels of finger travel above the lowest place it needs

const cellX = (col) => col - 3.5;
const cellY = (row) => 3.5 - row;

const scene = { slots: [], slotHalf: [1, 1], corners: [], centre: [0, 0], lowest: 0, lowestGap: 0 };
const camera = { f: 1, cx: 0, cy: 0, eye: [0, 0, 1], right: [1, 0, 0], up: [0, 1, 0], forward: [0, 0, -1] };
let laidOut = false; // cleared when the space for the board changes
let size = { width: 1, height: 1, dpr: 1 };

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const minus = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(...a); return a.map((v) => v / l); };

const EYE_DISTANCE = 23;
const PITCH = 0.26;

function aimCamera(yaw, pitch) {
  const target = [...scene.centre, 0];
  const away = [Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)];
  camera.eye = target.map((v, i) => v + away[i] * EYE_DISTANCE);
  camera.forward = away.map((v) => -v);
  camera.right = unit(cross(camera.forward, [0, 1, 0]));
  camera.up = cross(camera.right, camera.forward);
}

// Sideways and upward slope from the eye, before screen size comes in.
function slope(point) {
  const v = minus(point, camera.eye);
  const ahead = dot(v, camera.forward);
  return [dot(v, camera.right) / ahead, dot(v, camera.up) / ahead];
}

function toScreen(point) {
  const [x, y] = slope(point);
  return { x: camera.cx + camera.f * x, y: camera.cy - camera.f * y };
}

// The point at height z under a place on the screen.
function toHeight(x, y, z) {
  const sx = (x - camera.cx) / camera.f;
  const sy = (camera.cy - y) / camera.f;
  const ray = camera.forward.map((v, i) => v + camera.right[i] * sx + camera.up[i] * sy);
  const t = (z - camera.eye[2]) / ray[2];
  return [camera.eye[0] + ray[0] * t, camera.eye[1] + ray[1] * t];
}

// Puts the tray under the board, or beside it when the space is wide, then
// makes both fill the space the page leaves for them.
function layOut() {
  laidOut = true;
  const area = $('stage').getBoundingClientRect();
  size = {
    width: innerWidth,
    height: innerHeight,
    dpr: Math.min(devicePixelRatio || 1, 2),
  };
  canvas.width = Math.round(size.width * size.dpr);
  canvas.height = Math.round(size.height * size.dpr);

  const beside = area.width > area.height * 1.08;
  // On a tall phone the width sets the size; spare height goes to the tray.
  const spare = beside ? 0 : clamp(area.height / area.width * RIM * 2 - 12, 0, 3);
  scene.slotHalf = beside ? [1.5, 1.42] : [1.42, 1.18 + spare * 0.09];
  const trayAt = RIM + 0.34 + spare * 0.16 + scene.slotHalf[beside ? 0 : 1];
  const step = RIM - scene.slotHalf[beside ? 1 : 0];
  scene.slots = [-step, 0, step].map((along) => (beside ? [trayAt, -along] : [along, -trayAt]));
  const far = trayAt + scene.slotHalf[beside ? 0 : 1];
  const right = beside ? far : RIM;
  const bottom = beside ? -RIM : -far;
  scene.centre = [(right - RIM) / 2, (bottom + RIM) / 2];
  scene.corners = [
    [-RIM, RIM, 0.35], [RIM, RIM, 0.35], [-RIM, -RIM, 0.35], [RIM, -RIM, 0.35],
    [right, RIM, GROUND], [-RIM, bottom, GROUND], [right, bottom, GROUND], [-RIM, RIM, GROUND],
  ];

  aimCamera(0, PITCH);
  const slopes = scene.corners.map(slope);
  const xs = slopes.map((s) => s[0]);
  const ys = slopes.map((s) => s[1]);
  const [left, rightmost, low, high] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  // The last few per cent are room for the sway.
  camera.f = 0.965 * Math.min(area.width / (rightmost - left), area.height / (high - low));
  camera.cx = area.left + area.width / 2 - camera.f * (left + rightmost) / 2;
  camera.cy = area.top + area.height / 2 + camera.f * (low + high) / 2;

  // With the finger at the bottom of the space, a held piece reaches the last row.
  scene.lowest = area.bottom - 12;
  scene.lowestGap = Math.min(FINGER_GAP, scene.lowest - toScreen([0, -SIDE / 2, FLOAT_Z]).y);
}

function sceneBox() {
  const points = scene.corners.map(toScreen);
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

// ---- Dragging ----

let drag = null; // { slot, id, x, y, finger, start, from }
let trayMoves = []; // by slot: a piece on its way to its place
const born = new Float64Array(CELLS); // when each cell was filled

const slotRest = (slot) => ({ x: scene.slots[slot][0], y: scene.slots[slot][1], z: GROUND + DEPTH * SLOT_SCALE, scale: SLOT_SCALE });

// The gap closes towards the bottom, or a short screen would leave no room to
// drag a piece down to the last row.
function gapAt(y) {
  const low = clamp((y - scene.lowest) / GAP_SHRINKS_OVER + 1, 0, 1);
  return mix(FINGER_GAP, scene.lowestGap, low);
}

function dragPose(now) {
  const { rows } = shapes[tray[drag.slot]];
  const [x, y] = toHeight(drag.x, drag.y - (drag.finger ? gapAt(drag.y) : 0), FLOAT_Z);
  const held = { x, y: y + (drag.finger ? rows / 2 : 0), z: FLOAT_Z, scale: 0.94 };
  return blend(drag.from, held, easeOut(clamp((now - drag.start) / 140, 0, 1)));
}

const blend = (a, b, t) => ({ x: mix(a.x, b.x, t), y: mix(a.y, b.y, t), z: mix(a.z, b.z, t), scale: mix(a.scale, b.scale, t) });

// The row and column straight below the piece. It floats above them, so on
// screen they show under its lower edge.
function dropTarget() {
  if (!drag) return null;
  const piece = tray[drag.slot];
  const { parts, rows, cols } = shapes[piece];
  const { x, y } = dragPose(Infinity);
  const col = Math.round(x + 3.5 - (cols - 1) / 2);
  const row = Math.round(3.5 - y - (rows - 1) / 2);
  return {
    row, col,
    overBoard: Math.abs(x) < RIM && Math.abs(y) < RIM,
    cells: board.canPlace(piece, row, col) ? parts.map(([r, c]) => (row + r) * SIDE + col + c) : null,
  };
}

function slotAt(x, y) {
  const [wx, wy] = toHeight(x, y, GROUND);
  return scene.slots.findIndex(([sx, sy]) => Math.abs(wx - sx) <= scene.slotHalf[0] + 0.1 && Math.abs(wy - sy) <= scene.slotHalf[1] + 0.15);
}

const canPlay = () => pk0.ready && !phoneTest && $('cover').hidden;

canvas.addEventListener('pointerdown', (event) => {
  if (drag || !canPlay()) return;
  const slot = slotAt(event.clientX, event.clientY);
  if (slot < 0 || tray[slot] === USED) return;
  drag = {
    slot, id: event.pointerId, x: event.clientX, y: event.clientY,
    finger: event.pointerType !== 'mouse',
    start: performance.now(), from: slotRest(slot),
  };
  try { canvas.setPointerCapture(event.pointerId); } catch { /* already lifted */ }
  playSound(0);
});

canvas.addEventListener('pointermove', (event) => {
  if (drag?.id !== event.pointerId) return;
  drag.x = event.clientX;
  drag.y = event.clientY;
});

function letGo(event, place) {
  if (drag?.id !== event.pointerId) return;
  const now = performance.now();
  const { slot } = drag;
  const target = place ? dropTarget() : null;
  const from = dragPose(now);
  drag = null;
  if (target?.cells) {
    placePiece(slot, target.row, target.col);
    return;
  }
  trayMoves[slot] = { start: now, from };
  if (target?.overBoard) playSound(3);
}
canvas.addEventListener('pointerup', (event) => letGo(event, true));
canvas.addEventListener('pointercancel', (event) => letGo(event, false));
canvas.addEventListener('contextmenu', (event) => event.preventDefault());

// ---- Clearing: blocks flare and shrink, and 200 particles fly ----

const PARTICLES = 200;
const FLARE_MS = 280;
let dying = []; // { cell, piece, start }
const particles = Array.from({ length: PARTICLES }, () => ({ end: 0 }));

function shatter(cleared, start) {
  const slow = calm.matches;
  dying.push(...cleared.map((c) => ({ ...c, start: start + (slow ? 0 : ((c.cell & 7) + (c.cell >> 3)) * 14) })));
  const count = slow ? 60 : PARTICLES;
  for (let i = 0; i < count; i++) {
    const from = cleared[i % cleared.length];
    const angle = Math.random() * Math.PI * 2;
    const speed = slow ? 0.25 : 1 + Math.random() * 4.5;
    const begins = start + (slow ? 0 : ((from.cell & 7) + (from.cell >> 3)) * 14 + 60);
    Object.assign(particles[i], {
      x: cellX(from.cell & 7) + Math.random() - 0.5,
      y: cellY(from.cell >> 3) + Math.random() - 0.5,
      z: DEPTH * 2,
      vx: Math.cos(angle) * speed,
      vy: slow ? 0.4 : Math.sin(angle) * speed + 1.5,
      vz: slow ? 0.2 : 1 + Math.random() * 5,
      size: 0.1 + Math.random() * 0.22,
      tint: Math.random() < 0.3 ? GOLD : TINTS[from.piece],
      start: begins,
      end: begins + (slow ? 700 : 500 + Math.random() * 800),
    });
  }
}

// ---- Shaders ----

const LIGHTING = `#version 300 es
precision highp float;
precision highp sampler2DShadow;
uniform mat4 uView, uSunView;
uniform vec3 uEye, uSun;
uniform vec2 uScreen;
uniform sampler2DShadow uShadow;
uniform sampler2D uShadowTint, uSky, uArt;

// Sunlight at a point. rgb: colour thrown by the glass it came through; a: the
// share that arrives untouched. spread is the softness, in shadow map texels.
vec4 sunlight(vec3 p, float spread) {
  vec3 s = (uSunView * vec4(p, 1.)).xyz * .5 + .5;
  if (any(lessThan(s, vec3(0.))) || any(greaterThan(s, vec3(1.)))) return vec4(0., 0., 0., 1.);
  float open = 0.;
  vec3 stain = vec3(0.);
  for (int i = 0; i < 9; i++) {
    vec2 at = s.xy + vec2(i % 3 - 1, i / 3 - 1) * spread / 1024.;
    float clear = texture(uShadow, vec3(at, s.z - .003));
    vec3 tint = texture(uShadowTint, at).rgb;
    open += clear;
    stain += tint * tint * (1. - clear);
  }
  return vec4(stain, open) / 9.;
}

// The sky picture holds the half of the world in front of the board.
vec3 sky(vec3 d, float blur) {
  vec2 uv = d.xy / (1.05 + max(d.z, -.2)) * .5 + .5;
  vec3 c = textureLod(uSky, uv, blur).rgb;
  return c * c * 3.2;
}

float box(vec2 p, vec2 half_, float r) {
  vec2 q = abs(p) - half_ + r;
  return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r;
}

// Light amounts to screen values, easing the brightest parts off gently.
vec3 toScreen(vec3 c) {
  c = c * (1. + c * .18) / (1. + c * .55);
  return pow(clamp(c, 0., 1.), vec3(1. / 2.2));
}
`;

const FLAT_VERTEX = `#version 300 es
layout(location=0) in vec2 aAt;
uniform mat4 uView;
uniform vec3 uPlace; // half width, half height, z
out vec3 vWorld;
void main() {
  vWorld = vec3(aAt * uPlace.xy, uPlace.z);
  gl_Position = uView * vec4(vWorld, 1.);
}`;

const TABLE_FRAGMENT = `${LIGHTING}
uniform vec2 uSlots[3];
uniform vec2 uSlotHalf;
uniform float uHeld;
in vec3 vWorld;
out vec4 outColor;
void main() {
  vec2 uv = gl_FragCoord.xy / uScreen;
  vec2 p = vWorld.xy;
  float cloud = texture(uArt, p * .035).r;
  float fine = texture(uArt, p * .17 + .3).r;
  vec3 night = mix(vec3(.0030, .0009, .0150), vec3(.0105, .0032, .042), cloud);
  float wide = min(uScreen.x / uScreen.y, 1.6);
  // Warm light falls from above, a cool one lies low.
  night += vec3(.115, .009, .036) * exp(-dot(vec2((uv.x - .5) * wide * 2.4, (uv.y - 1.06) * 3.2), vec2((uv.x - .5) * wide * 2.4, (uv.y - 1.06) * 3.2))) * (.55 + cloud * .8);
  night += vec3(.003, .022, .044) * exp(-pow((uv.y + .04) * 3.6, 2.)) * (.45 + cloud);
  night += vec3(.030, .010, .085) * exp(-dot(p, p) * .026) * (.6 + fine * .5);

  // Tray places: shallow glass dishes.
  for (int i = 0; i < 3; i++) {
    vec2 q = p - uSlots[i];
    float d = box(q, uSlotHalf, .34);
    float inside = smoothstep(.02, -.02, d);
    float lip = smoothstep(.055, .0, abs(d + .03));
    float up = clamp(q.y / uSlotHalf.y * .5 + .5, 0., 1.);
    vec3 dish = mix(vec3(.024, .0085, .080), vec3(.008, .0025, .032), up) * (.8 + fine * .4);
    night = mix(night, dish, inside * .88);
    night += lip * mix(vec3(.30, .15, .62), vec3(.075, .04, .20), up) * (uHeld == float(i) ? 1.8 : .75);
  }

  // The board shades the table around it.
  float near = box(p - vec2(.18, -.24), vec2(4.55), .5);
  night *= mix(.30, 1., smoothstep(-.2, 1.5, near));
  vec4 sun = sunlight(vWorld, 1.5);
  night = night * mix(.38, 1., sun.a) + sun.rgb * .10;
  outColor = vec4(toScreen(night), 1.);
}`;

const FLOOR_FRAGMENT = `${LIGHTING}
uniform sampler2D uCells;
uniform vec3 uTargets[4]; // column, row, 1 when used
uniform vec3 uTargetTint;
uniform float uPulse;
in vec3 vWorld;
out vec4 outColor;
void main() {
  vec2 p = vWorld.xy;
  vec2 at = vec2(p.x + 4., 4. - p.y);
  vec2 id = floor(at);
  vec2 f = fract(at) - .5;
  float grain = texture(uArt, p * .23).r;
  float inBoard = step(max(abs(p.x), abs(p.y)), 4.);

  float d = box(f, vec2(.462), .10);
  float tile = smoothstep(.012, -.012, d) * inBoard;
  // Each tile dips a little: its far edges catch the sun.
  vec2 slope_ = vec2(f.x, -f.y) * smoothstep(-.11, -.02, d) * 1.5;
  vec3 n = normalize(vec3(-slope_, 1.));
  float lit = max(dot(n, uSun), 0.);
  vec3 albedo = mix(vec3(.0052, .0018, .024), mix(vec3(.026, .0095, .100), vec3(.050, .021, .168), grain), tile);
  float chequer = mod(id.x + id.y, 2.);
  albedo *= 1. - chequer * tile * .13;

  vec4 sun = sunlight(vWorld, 1.5);
  vec3 color = albedo * (vec3(.30, .28, .46) + sun.a * vec3(1.30, 1.05, 1.0) * lit);

  // Glass throws its colour on the floor, and glows into the cells beside it.
  color += sun.rgb * .34;
  vec3 spill = texture(uCells, at / 8.).rgb;
  color += spill * spill * .13 * (tile * .75 + .25);

  vec3 v = normalize(uEye - vWorld);
  color += sky(reflect(-v, n), 3.) * .020 * tile;

  // Where the held piece would land.
  for (int i = 0; i < 4; i++) {
    if (uTargets[i].z < .5) continue;
    float t = box(at - uTargets[i].xy - .5, vec2(.485), .12);
    color = mix(color, uTargetTint * .50 + .03, smoothstep(.02, -.02, t) * .85);
    color += vec3(1.5, 1.05, .34) * smoothstep(.075, .025, abs(t + .02)) * uPulse;
    color += (uTargetTint + vec3(.4, .26, .05)) * .30 * exp(-max(t, 0.) * 7.) * step(0., t);
  }

  // The rim shades the floor next to it.
  float wall = 4.2 - max(abs(p.x), abs(p.y));
  color *= mix(.35, 1., smoothstep(0., .55, wall));
  outColor = vec4(toScreen(color), 1.);
}`;

const RIM_VERTEX = `#version 300 es
layout(location=0) in vec3 aAt;
layout(location=1) in vec3 aNormal;
uniform mat4 uView;
out vec3 vWorld, vNormal;
void main() {
  vWorld = aAt;
  vNormal = aNormal;
  gl_Position = uView * vec4(aAt, 1.);
}`;

const RIM_FRAGMENT = `${LIGHTING}
in vec3 vWorld, vNormal;
out vec4 outColor;
void main() {
  vec3 n = normalize(vNormal);
  vec3 v = normalize(uEye - vWorld);
  float brushed = texture(uArt, vWorld.xy * .31).r;
  n = normalize(n + (brushed - .5) * .10);
  vec3 gold = mix(vec3(.92, .46, .055), vec3(1., .66, .14), brushed);
  float sun = mix(.72, 1., sunlight(vWorld + n * .10, 1.5).a);
  float lit = max(dot(n, uSun), 0.);
  vec3 r = reflect(-v, n);
  // Gold warms whatever it mirrors; a cool sky would turn it green.
  vec3 mirrored = sky(r, 2.6);
  float bright = dot(mirrored, vec3(.4, .4, .2));
  vec3 color = gold * (vec3(.07, .05, .07) + .50 * lit * sun + mix(vec3(bright), mirrored, .18) * vec3(1.05, .88, .80));
  color += vec3(1., .86, .55) * pow(max(dot(r, uSun), 0.), 46.) * 1.2 * sun;
  color *= mix(vec3(.30, .20, .26), vec3(1.), smoothstep(-.4, .16, vWorld.z));
  outColor = vec4(toScreen(color), 1.);
}`;

const GLASS_VERTEX = `#version 300 es
layout(location=0) in vec3 aAt;
layout(location=1) in vec3 aNormal;
layout(location=2) in vec4 aPlace; // centre, scale
layout(location=3) in vec4 aTint; // colour, extra glow
uniform mat4 uView;
out vec3 vWorld, vLocal, vNormal;
out vec4 vTint;
void main() {
  vLocal = aAt;
  vNormal = aNormal;
  vTint = aTint;
  vWorld = aPlace.xyz + aAt * aPlace.w;
  gl_Position = uView * vec4(vWorld, 1.);
}`;

const GLASS_FRAGMENT = `${LIGHTING}
uniform float uFront;
in vec3 vWorld, vLocal, vNormal;
in vec4 vTint;
out vec4 outColor;
void main() {
  vec3 v = normalize(uEye - vWorld);
  vec2 q = vLocal.xy / ${BLOCK};
  vec3 tint = vTint.rgb;
  float streak = texture(uArt, vWorld.xy * vec2(.12, .19) + tint.xy).r;
  // Sunlight goes in at the lit side and gathers on the far side.
  float gather = clamp(dot(q, -normalize(uSun.xy)) * .5 + .5, 0., 1.);

  if (uFront < .5) {
    vec3 inner = tint * (.16 + .80 * gather * gather) * (.7 + streak * .6);
    outColor = vec4(toScreen(inner + tint * vTint.a) * .62, .62);
    return;
  }

  vec3 n = normalize(vNormal);
  float top = smoothstep(.80, .985, n.z);
  float edge = 1. - top;
  // The top is very slightly domed, so every block shows its own reflection.
  n = normalize(n + vec3(q * .15 * top, 0.));
  float facing = max(dot(n, v), 0.);
  float sun = mix(.45, 1., sunlight(vWorld + vec3(0., 0., .35), 1.5).a);
  float lit = max(dot(n, uSun), 0.);

  vec3 body = tint * (.24 + .42 * sun * lit + 1.05 * gather * gather * sun) + tint * tint * .16;
  body *= .72 + streak * .56;
  // Thick glass at the bevel is deeper in the shade and brighter in the sun.
  body = mix(body, tint * (.14 + 1.55 * lit * lit * sun), edge * .70);
  // A bright line inside the glass, opposite the sun.
  float line = max(q.x, -q.y);
  body += (tint * .8 + .05) * smoothstep(.60, .78, line) * smoothstep(.92, .80, line) * top * gather * sun;
  body += (tint + .10) * vTint.a;

  vec3 r = reflect(-v, n);
  float mirror = .05 + .95 * pow(1. - facing, 4.);
  vec3 seen = sky(r, edge * 3.);
  // The window is far brighter than the rest of the sky.
  vec3 shine = seen * mirror * .55 * mix(tint, vec3(1.), .30) + smoothstep(1.5, 3., seen) * .34 * top * sun;
  shine += vec3(1., .90, .72) * pow(max(dot(r, uSun), 0.), 90.) * 1.5 * sun;

  float gloss = clamp(max(shine.r, max(shine.g, shine.b)), 0., 1.);
  float alpha = clamp(mix(.74, .92, max(edge, gloss)) + vTint.a * .3, 0., 1.);
  vec3 color = toScreen(body + shine) * alpha;
  outColor = vec4(min(color, 1.), alpha);
}`;

const SHADE_VERTEX = `#version 300 es
layout(location=0) in vec3 aAt;
layout(location=2) in vec4 aPlace;
layout(location=3) in vec4 aTint;
uniform mat4 uSunView;
uniform float uSolid;
out vec3 vTint;
void main() {
  vec3 p = uSolid > .5 ? aAt : aPlace.xyz + aAt * aPlace.w;
  vTint = uSolid > .5 ? vec3(0.) : sqrt(aTint.rgb) * .72;
  gl_Position = uSunView * vec4(p, 1.);
}`;

const SHADE_FRAGMENT = `#version 300 es
precision mediump float;
in vec3 vTint;
out vec4 outColor;
void main() { outColor = vec4(vTint, 1.); }`;

const SPARK_VERTEX = `#version 300 es
layout(location=0) in vec4 aPlace; // position, size on screen at distance 1
layout(location=1) in vec4 aTint;
uniform mat4 uView;
out vec4 vTint;
void main() {
  vTint = aTint;
  gl_Position = uView * vec4(aPlace.xyz, 1.);
  gl_PointSize = aPlace.w / gl_Position.w;
}`;

const SPARK_FRAGMENT = `#version 300 es
precision highp float;
in vec4 vTint;
out vec4 outColor;
void main() {
  float d = length(gl_PointCoord - .5) * 2.;
  float glow = pow(max(1. - d, 0.), 2.4) + smoothstep(.26, .10, d) * .9;
  outColor = vec4((sqrt(vTint.rgb) + smoothstep(.22, .0, d) * .6) * glow * vTint.a, 0.);
}`;

// ---- Shapes ----

// A box with rounded edges, made by pushing a grid on each face outwards.
function blockShape() {
  const round = 0.13;
  const steps = 4;
  const half = [BLOCK, BLOCK, DEPTH];
  const line = [];
  for (let i = 0; i <= steps; i++) line.push([-1, i / steps]);
  for (let i = 0; i <= steps; i++) line.push([1, 1 - i / steps]);
  // Each entry: which side, and how far round the corner (1 is flat).
  const along = ([side, t], axis) => {
    const slant = Math.tan((1 - t) * Math.PI / 4);
    return { flat: side * (half[axis] - round), lean: side * slant };
  };
  const vertices = [];
  const indices = [];
  for (let axis = 0; axis < 3; axis++) {
    for (const side of [-1, 1]) {
      const [u, w] = side > 0 ? [(axis + 1) % 3, (axis + 2) % 3] : [(axis + 2) % 3, (axis + 1) % 3];
      const start = vertices.length / 6;
      for (const b of line) {
        for (const a of line) {
          const pa = along(a, u);
          const pb = along(b, w);
          const n = [0, 0, 0];
          n[axis] = side; n[u] = pa.lean; n[w] = pb.lean;
          const normal = unit(n);
          const at = [0, 0, 0];
          at[axis] = side * (half[axis] - round); at[u] = pa.flat; at[w] = pb.flat;
          vertices.push(...at.map((v, i) => v + normal[i] * round), ...normal);
        }
      }
      const n = line.length;
      for (let y = 0; y < n - 1; y++) {
        for (let x = 0; x < n - 1; x++) {
          const i = start + y * n + x;
          indices.push(i, i + 1, i + n, i + 1, i + n + 1, i + n);
        }
      }
    }
  }
  return { vertices: new Float32Array(vertices), indices: new Uint16Array(indices) };
}

// The gold rim: a rounded bar swept round the board.
function rimShape() {
  const inner = 4.08;
  const middle = (RIM + inner) / 2;
  const thick = (RIM - inner) / 2;
  const corner = 0.5;
  const path = [];
  for (let quarter = 0; quarter < 4; quarter++) {
    const turn = quarter * Math.PI / 2;
    const cx = Math.sign(Math.cos(turn + 0.1) + Math.cos(turn + 1.4)) * (middle - corner);
    const cy = Math.sign(Math.sin(turn + 0.1) + Math.sin(turn + 1.4)) * (middle - corner);
    for (let i = 0; i <= 8; i++) {
      const a = turn + (i / 8) * Math.PI / 2;
      path.push([cx + Math.cos(a) * corner, cy + Math.sin(a) * corner, Math.cos(a), Math.sin(a)]);
    }
  }
  // Across the bar, from the table outside to the floor inside: [out, z, normal out, normal z].
  const bar = [[thick, GROUND, 1, 0], [thick, 0.12, 1, 0]];
  for (let i = 1; i < 8; i++) {
    const a = (i / 8) * Math.PI;
    bar.push([Math.cos(a) * thick, 0.12 + Math.sin(a) * 0.24, Math.cos(a) * 0.8, Math.sin(a)]);
  }
  bar.push([-thick, 0.12, -1, 0], [-thick, -0.02, -1, 0]);
  const vertices = [];
  const indices = [];
  path.forEach(([x, y, nx, ny], i) => {
    for (const [out, z, no, nz] of bar) {
      vertices.push(x + nx * out, y + ny * out, z, ...unit([nx * no, ny * no, nz]));
    }
    const next = (i + 1) % path.length;
    for (let j = 0; j < bar.length - 1; j++) {
      const a = i * bar.length + j;
      const b = next * bar.length + j;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  });
  return { vertices: new Float32Array(vertices), indices: new Uint16Array(indices) };
}

// What the glass and gold reflect: a warm sunset above, cool water below and a
// four-pane window high on the left.
function skyPicture(width) {
  const pixels = new Uint8Array(width * width * 4);
  const soft = (x, a, b) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  for (let y = 0; y < width; y++) {
    for (let x = 0; x < width; x++) {
      const u = (x + 0.5) / width - 0.5;
      const w = (y + 0.5) / width - 0.5;
      const out = Math.hypot(u, w) * 2;
      const warm = soft(w, -0.05, 0.42) * soft(out, 0.15, 0.95);
      const cool = soft(-w, 0.0, 0.42) * soft(out, 0.15, 0.95);
      let c = [0.16 + warm * 0.80 + cool * 0.06, 0.09 + warm * 0.42 + cool * 0.52, 0.30 + warm * 0.24 + cool * 0.62];
      const px = Math.abs(u + 0.052);
      const py = Math.abs(w - 0.118);
      const pane = soft(px, 0.003, 0.007) * soft(py, 0.003, 0.007) * soft(-px, -0.046, -0.040) * soft(-py, -0.046, -0.040);
      const strip = soft(-Math.abs(u - 0.115 - w * 0.25), -0.012, -0.004) * soft(-Math.abs(w + 0.02), -0.10, -0.03);
      c = c.map((v, i) => mix(mix(v, [1, 0.97, 0.88][i], pane), [0.72, 0.80, 1][i], strip * 0.55));
      pixels.set([...c.map((v) => clamp(v, 0, 1) * 255), 255], (y * width + x) * 4);
    }
  }
  return pixels;
}

// ---- Drawing ----

const SHADOW_SIZE = 1024;
const ART_SIZE = 1024;
const MAX_BLOCKS = 160;
const SUN = unit([-0.42, 0.52, 1]);
let gl;
let kit; // programs, shapes and textures; made again if the picture is lost

function makeProgram(vertex, fragment) {
  const program = gl.createProgram();
  const parts = [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]].map(([kind, text]) => {
    const shader = gl.createShader(kind);
    gl.shaderSource(shader, text);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    return shader;
  });
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error(parts.map((s) => gl.getShaderInfoLog(s)).join('\n') || gl.getProgramInfoLog(program) || 'no program');
  }
  const at = {};
  const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < count; i++) {
    const { name } = gl.getActiveUniform(program, i);
    at[name.replace('[0]', '')] = gl.getUniformLocation(program, name);
  }
  return { program, at };
}

function makeShape({ vertices, indices }) {
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
  for (const place of [0, 1]) {
    gl.enableVertexAttribArray(place);
    gl.vertexAttribPointer(place, 3, gl.FLOAT, false, 24, place * 12);
  }
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
  return { vao, count: indices.length };
}

// Eight numbers a point, sent every frame.
function movingBuffer(count, first, perInstance) {
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, count * 32, gl.DYNAMIC_DRAW);
  for (const i of [0, 1]) {
    gl.enableVertexAttribArray(first + i);
    gl.vertexAttribPointer(first + i, 4, gl.FLOAT, false, 32, i * 16);
    if (perInstance) gl.vertexAttribDivisor(first + i, 1);
  }
  return { buffer, data: new Float32Array(count * 8) };
}

function makeTexture(width, pixels, { repeat = false, mips = true } = {}) {
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, width, 0, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
  const wrap = repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE;
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
  if (mips) gl.generateMipmap(gl.TEXTURE_2D);
  return texture;
}

// One 1024 noise picture from the board code, used grey and tinted when drawn.
function makeArt(seed) {
  const ptr = board.makeTexture(ART_SIZE, seed);
  return makeTexture(ART_SIZE, new Uint8Array(board.memory.buffer, ptr, ART_SIZE * ART_SIZE * 4), { repeat: true });
}

function makeShadowMap() {
  const depth = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, depth);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SHADOW_SIZE, SHADOW_SIZE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const tint = makeTexture(SHADOW_SIZE, null, { mips: false });
  const frame = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tint, 0);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0);
  if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('no shadow map');
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return { frame, depth, tint };
}

// Makes everything the drawing needs. `art` is the four noise pictures.
function makeKit(art) {
  const quad = gl.createVertexArray();
  gl.bindVertexArray(quad);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  const block = makeShape(blockShape());
  const blocks = movingBuffer(MAX_BLOCKS, 2, true);
  const rim = makeShape(rimShape());
  const sparkVao = gl.createVertexArray();
  gl.bindVertexArray(sparkVao);
  const sparks = movingBuffer(PARTICLES, 0, false);

  const made = {
    art, quad, block, blocks, rim, sparkVao, sparks,
    sky: makeTexture(256, skyPicture(256)),
    cells: makeTexture(SIDE, null, { mips: false }),
    shadow: makeShadowMap(),
    table: makeProgram(FLAT_VERTEX, TABLE_FRAGMENT),
    floor: makeProgram(FLAT_VERTEX, FLOOR_FRAGMENT),
    gold: makeProgram(RIM_VERTEX, RIM_FRAGMENT),
    glass: makeProgram(GLASS_VERTEX, GLASS_FRAGMENT),
    shade: makeProgram(SHADE_VERTEX, SHADE_FRAGMENT),
    spark: makeProgram(SPARK_VERTEX, SPARK_FRAGMENT),
  };
  if (gl.getError() !== gl.NO_ERROR && !gl.isContextLost()) throw new Error('drawing refused');
  return made;
}

// Column by column, as WebGL reads them.
function cameraMatrix() {
  const { f, cx, cy, eye, right, up, forward } = camera;
  const { width, height } = size;
  const [near, far] = [EYE_DISTANCE - 9, EYE_DISTANCE + 60];
  const depth = (far + near) / (far - near);
  const shift = [2 * cx / width - 1, 1 - 2 * cy / height];
  const zoom = [2 * f / width, 2 * f / height];
  const m = [];
  for (let i = 0; i < 3; i++) {
    m.push(right[i] * zoom[0] + forward[i] * shift[0], up[i] * zoom[1] + forward[i] * shift[1], forward[i] * depth, forward[i]);
  }
  const ahead = dot(eye, forward);
  m.push(
    -dot(eye, right) * zoom[0] - ahead * shift[0],
    -dot(eye, up) * zoom[1] - ahead * shift[1],
    -ahead * depth - (2 * far * near) / (far - near),
    -ahead,
  );
  return new Float32Array(m);
}

function sunMatrix() {
  const reach = 8.2;
  const right = unit(cross([0, 1, 0], SUN));
  const up = cross(SUN, right);
  const centre = [...scene.centre, 0];
  const m = [];
  for (let i = 0; i < 3; i++) m.push(right[i] / reach, up[i] / reach, -SUN[i] / 12, 0);
  m.push(-dot(centre, right) / reach, -dot(centre, up) / reach, dot(centre, SUN) / 12, 1);
  return new Float32Array(m);
}

// Every block to draw now, as [x, y, z, scale, tint, glow].
function blocksNow(now) {
  const list = [];
  const cells = phoneTest ? phoneTest.cells : cellsView();
  cells.forEach((colour, i) => {
    if (!colour) return;
    const age = clamp((now - born[i]) / 260, 0, 1);
    // A placed block drops in, squeezes and settles.
    const bounce = calm.matches || age === 1 ? 0 : Math.sin(age * Math.PI * 2) * (1 - age) * 0.10;
    const drop = calm.matches ? 0 : (1 - easeOut(clamp(age * 2, 0, 1))) * 0.5;
    list.push([cellX(i & 7), cellY(i >> 3), DEPTH + drop, 1 + bounce, TINTS[colour - 1], (1 - age) * 0.35]);
  });
  dying = dying.filter((d) => now < d.start + FLARE_MS);
  for (const { cell, piece, start } of dying) {
    const t = clamp((now - start) / FLARE_MS, 0, 1);
    const flare = Math.sin(Math.min(1, t * 1.6) * Math.PI / 2);
    list.push([cellX(cell & 7), cellY(cell >> 3), DEPTH + t * 0.5, t < 0.25 ? 1 + t * 0.35 : 1.09 * (1 - easeOut((t - 0.25) / 0.75)), TINTS[piece], flare * 1.1]);
  }
  tray.forEach((piece, slot) => {
    if (piece === USED) return;
    let pose = slotRest(slot);
    let glow = 0;
    if (drag?.slot === slot) {
      pose = dragPose(now);
      glow = 0.10;
    } else if (trayMoves[slot]) {
      const { start, from } = trayMoves[slot];
      const t = clamp((now - start) / 220, 0, 1);
      pose = blend(from ?? { ...pose, scale: 0.01 }, pose, easeOut(t));
      if (t === 1) trayMoves[slot] = null;
    }
    const { parts, rows, cols } = shapes[piece];
    for (const [r, c] of parts) {
      list.push([
        pose.x + (c - (cols - 1) / 2) * pose.scale, pose.y + ((rows - 1) / 2 - r) * pose.scale, pose.z,
        pose.scale, TINTS[piece], glow,
      ]);
    }
  });
  return list.slice(0, MAX_BLOCKS);
}

function sparksNow(now, data) {
  let count = 0;
  for (const p of particles) {
    if (now < p.start || now >= p.end) continue;
    const t = (now - p.start) / 1000;
    const left = (p.end - now) / (p.end - p.start);
    const slowed = (1 - Math.exp(-2.2 * t)) / 2.2;
    const fall = calm.matches ? 0 : 4.5 * t * t;
    data.set([
      p.x + p.vx * slowed, p.y + p.vy * slowed - fall, p.z + p.vz * slowed,
      p.size * (0.45 + left * 0.55) * camera.f * size.dpr * 2.2, ...p.tint, Math.min(1, left * 1.7),
    ], count * 8);
    count++;
  }
  return count;
}

function useProgram({ program, at }, view, sunView, art) {
  gl.useProgram(program);
  const set = (name, kind, ...values) => { if (at[name]) gl[`uniform${kind}`](at[name], ...values); };
  set('uView', 'Matrix4fv', false, view);
  set('uSunView', 'Matrix4fv', false, sunView);
  set('uEye', '3fv', camera.eye);
  set('uSun', '3fv', SUN);
  set('uScreen', '2f', canvas.width, canvas.height);
  [['uShadow', kit.shadow.depth], ['uShadowTint', kit.shadow.tint], ['uSky', kit.sky], ['uArt', art], ['uCells', kit.cells]]
    .forEach(([name, texture], unitNumber) => {
      if (!at[name]) return;
      gl.activeTexture(gl.TEXTURE0 + unitNumber);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.uniform1i(at[name], unitNumber);
    });
  gl.activeTexture(gl.TEXTURE0);
  return set;
}

function draw(now) {
  const sway = calm.matches ? 0 : 1;
  aimCamera(Math.sin(now / 2600) * 0.040 * sway, PITCH + Math.sin(now / 3400) * 0.022 * sway);
  const view = cameraMatrix();
  const sunView = sunMatrix();

  // See-through blocks are drawn from the farthest to the nearest.
  const list = blocksNow(now)
    .map((b) => [Math.hypot(b[0] - camera.eye[0], b[1] - camera.eye[1], b[2] - camera.eye[2]), b])
    .sort((a, b) => b[0] - a[0]);
  list.forEach(([, [x, y, z, scale, tint, glow]], i) => kit.blocks.data.set([x, y, z, scale, ...tint, glow], i * 8));
  gl.bindBuffer(gl.ARRAY_BUFFER, kit.blocks.buffer);
  gl.bufferSubData(gl.ARRAY_BUFFER, 0, kit.blocks.data, 0, list.length * 8);

  const glows = new Uint8Array(CELLS * 4);
  (phoneTest ? phoneTest.cells : cellsView()).forEach((colour, i) => {
    if (colour) glows.set(TINTS[colour - 1].map((v) => Math.sqrt(v) * 255), i * 4);
  });
  gl.bindTexture(gl.TEXTURE_2D, kit.cells);
  gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, SIDE, SIDE, gl.RGBA, gl.UNSIGNED_BYTE, glows);

  const drawBlocks = () => {
    gl.bindVertexArray(kit.block.vao);
    gl.drawElementsInstanced(gl.TRIANGLES, kit.block.count, gl.UNSIGNED_SHORT, 0, list.length);
  };
  const drawRim = () => {
    gl.bindVertexArray(kit.rim.vao);
    gl.drawElements(gl.TRIANGLES, kit.rim.count, gl.UNSIGNED_SHORT, 0);
  };
  const drawFlat = (set, width, height, z) => {
    set('uPlace', '3f', width, height, z);
    gl.bindVertexArray(kit.quad);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };

  gl.enable(gl.DEPTH_TEST);
  gl.depthMask(true);
  gl.disable(gl.BLEND);
  gl.disable(gl.CULL_FACE);

  // What the sun sees: how far, and which colour of glass.
  gl.bindTexture(gl.TEXTURE_2D, null);
  gl.bindFramebuffer(gl.FRAMEBUFFER, kit.shadow.frame);
  gl.viewport(0, 0, SHADOW_SIZE, SHADOW_SIZE);
  gl.clearColor(1, 1, 1, 1);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.useProgram(kit.shade.program);
  gl.uniformMatrix4fv(kit.shade.at.uSunView, false, sunView);
  gl.uniform1f(kit.shade.at.uSolid, 1);
  drawRim();
  gl.uniform1f(kit.shade.at.uSolid, 0);
  drawBlocks();
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);

  // Solid things.
  gl.viewport(0, 0, canvas.width, canvas.height);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  let set = useProgram(kit.table, view, sunView, kit.art[0]);
  set('uSlots', '2fv', scene.slots.flat());
  set('uSlotHalf', '2fv', scene.slotHalf);
  set('uHeld', '1f', drag ? drag.slot : -1);
  drawFlat(set, 80, 80, GROUND);

  set = useProgram(kit.floor, view, sunView, kit.art[1]);
  const target = dropTarget()?.cells ?? [];
  set('uTargets', '3fv', [0, 1, 2, 3].flatMap((i) => (i < target.length ? [target[i] & 7, target[i] >> 3, 1] : [0, 0, 0])));
  set('uTargetTint', '3fv', drag ? TINTS[tray[drag.slot]] : GOLD);
  set('uPulse', '1f', 0.85 + Math.sin(now / 170) * 0.15 * sway);
  drawFlat(set, 4.2, 4.2, 0);

  useProgram(kit.gold, view, sunView, kit.art[2]);
  drawRim();

  // Glass: insides first, then the faces towards the player.
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.depthMask(false);
  gl.enable(gl.CULL_FACE);
  set = useProgram(kit.glass, view, sunView, kit.art[3]);
  for (const front of [0, 1]) {
    gl.cullFace(front ? gl.BACK : gl.FRONT);
    set('uFront', '1f', front);
    drawBlocks();
  }
  gl.disable(gl.CULL_FACE);

  const sparks = sparksNow(now, kit.sparks.data);
  if (sparks) {
    useProgram(kit.spark, view, sunView);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.bindBuffer(gl.ARRAY_BUFFER, kit.sparks.buffer);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, kit.sparks.data, 0, sparks * 8);
    gl.bindVertexArray(kit.sparkVao);
    gl.drawArrays(gl.POINTS, 0, sparks);
  }
  gl.depthMask(true);
}

let frameAsked = 0;

function frame(time) {
  frameAsked = requestAnimationFrame(frame);
  if (!kit) return;
  if (!laidOut) layOut();
  // The frame's own time can be a little behind touches; never go before them.
  const now = Math.max(time, performance.now());
  if (phoneTest) measureFrame(time, now);
  draw(now);
}

// ---- Test my phone ----

const asked = Number(new URLSearchParams(location.search).get('testSeconds'));
const TEST_SECONDS = asked > 0 ? Math.min(asked, 20) : 20; // shorter only in our own tests
let phoneTest = null; // { cells, frames, last, spent, nextShatter, lost }

function startPhoneTest() {
  drag = null;
  measured.gl = Boolean(kit);
  // Its own full board: the player's stays as it is, out of sight.
  phoneTest = {
    cells: Uint8Array.from({ length: CELLS }, (_, i) => 1 + (((i >> 3) * 2 + (i & 7) + ((i >> 4) & 1)) % 5)),
    frames: [], last: 0, spent: 0, nextShatter: 0, lost: false,
  };
  showTimeLeft(TEST_SECONDS);
  $('tested').style.transform = 'scaleX(0)';
  $('actions').hidden = true;
  $('testing').hidden = false;
}

function showTimeLeft(seconds) {
  const whole = Math.max(1, Math.ceil(seconds));
  const text = `${whole} ${whole === 1 ? 'second' : 'seconds'}`;
  if ($('left').textContent !== text) $('left').textContent = text;
}

function measureFrame(time, now) {
  if (phoneTest.last) {
    const ms = time - phoneTest.last;
    phoneTest.frames.push(ms);
    phoneTest.spent += ms;
  }
  phoneTest.last = time;
  const { spent, cells } = phoneTest;
  if (spent >= phoneTest.nextShatter) {
    phoneTest.nextShatter += 1500;
    const row = Math.floor(Math.random() * SIDE);
    shatter(Array.from({ length: SIDE }, (_, c) => ({ cell: row * SIDE + c, piece: cells[row * SIDE + c] - 1 })), now);
    playSound(2);
  }
  showTimeLeft(TEST_SECONDS - spent / 1000);
  $('tested').style.transform = `scaleX(${clamp(spent / 1000 / TEST_SECONDS, 0, 1)})`;
  if (spent >= TEST_SECONDS * 1000) endPhoneTest();
}

function endPhoneTest() {
  const times = phoneTest.frames.sort((a, b) => a - b);
  const at = (share) => times[Math.min(times.length - 1, Math.floor(times.length * share))];
  measured.fps = times.length ? 1000 / at(0.5) : 0;
  measured.p95 = times.length ? at(0.95) : 0;
  if (phoneTest.lost) measured.gl = false; // it came back, but the test should say it went
  phoneTest = null;
  dying = [];
  for (const p of particles) p.end = 0;
  $('actions').hidden = false;
  $('testing').hidden = true;
  showResult();
}

// Time spent looking at something else is not a slow frame.
document.addEventListener('visibilitychange', () => { if (phoneTest) phoneTest.last = 0; });

function showResult() {
  const r = result();
  const ready = (r.buildMs + r.soundMs) / 1000;
  const smooth = r.gl && r.fps >= 50 && r.p95 <= 34;
  const rows = [
    ['Movement', `${smooth ? 'Smooth' : 'Not smooth'}, ${Math.round(r.fps)} pictures a second`],
    ['Getting ready', `${ready <= 5 ? 'Quick' : 'Slow'}, ${ready.toFixed(1)} seconds`],
    ['Progress', { kept: 'Kept', new: 'Open it again to check', blocked: "Can't be kept here" }[r.saves]],
    ['Sound', r.audio ? 'Working' : 'Not working'],
  ];
  const good = smooth && ready <= 5 && r.audio && r.saves !== 'blocked';
  openCard(good ? 'Your phone runs this well' : 'Your phone had some trouble', [
    ['rows', rows],
    ['code', 'Result line', resultLine()],
  ], [['Copy', copyFromCard, 'gold'], ['Close', closeCard]]);
}

// ---- Cards over the board ----

function element(tag, props = {}, ...children) {
  const made = Object.assign(document.createElement(tag), props);
  made.append(...children);
  return made;
}

let openedFrom = null;

// Parts: ['p', text], ['rows', pairs], ['code', label, text], ['field', label].
function openCard(title, parts, choices) {
  drag = null;
  openedFrom ??= document.activeElement;
  const body = parts.map(([kind, first, second]) => {
    if (kind === 'p') return element('p', { textContent: first });
    if (kind === 'rows') {
      return element('dl', {}, ...first.map(([name, value]) => element('div', {},
        element('dt', { textContent: name }), element('dd', { textContent: value }))));
    }
    return element('label', { textContent: first }, element('textarea', {
      rows: 3, value: second ?? '', readOnly: kind === 'code', spellcheck: false, autocapitalize: 'off', autocomplete: 'off',
    }));
  });
  $('card').replaceChildren(
    element('h2', { id: 'heading', textContent: title }),
    ...body,
    element('p', { className: 'say', role: 'status' }),
    element('div', { className: 'choices' }, ...choices.map(([name, act, look = '']) => (
      element('button', { textContent: name, className: look, onclick: act })))),
  );
  $('cover').hidden = false;
  holdPage(true);
  $('card').setAttribute('role', 'dialog');
  $('card').focus();
}

// Nothing behind an open card can be touched or reached with the keyboard.
function holdPage(held) {
  for (const part of document.querySelectorAll('canvas, header, main, footer')) part.inert = held;
}

function closeCard() {
  $('cover').hidden = true;
  holdPage(false);
  if (openedFrom?.isConnected) openedFrom.focus?.({ preventScroll: true });
  openedFrom = null;
  if (pk0.ready) checkStuck();
}

const say = (text) => { document.querySelector('#card .say').textContent = text; };

async function copyText(field) {
  try {
    await navigator.clipboard.writeText(field.value);
    return true;
  } catch {
    field.focus();
    field.select();
    try { return document.execCommand('copy'); } catch { return false; }
  }
}

async function copyFromCard() {
  const copied = await copyText(document.querySelector('#card textarea'));
  say(copied ? 'Copied.' : 'Hold the text above to copy it.');
}

$('copy').onclick = () => {
  openCard('Copy my progress', [
    ['p', 'Paste this into a new version of the game to go on from here.'],
    ['code', 'Your progress', encode(progressNow())],
  ], [['Copy', copyFromCard, 'gold'], ['Close', closeCard]]);
  copyFromCard();
};

$('bring').onclick = () => {
  openCard('Bring back progress', [
    ['p', 'Paste your progress code. It takes the place of this board.'],
    ['field', 'Progress code'],
  ], [['Bring it back', () => {
    if (!bringBack(document.querySelector('#card textarea').value)) say("That progress code doesn't work.");
  }, 'gold'], ['Cancel', closeCard]]);
  document.querySelector('#card textarea').focus();
};

$('test').onclick = startPhoneTest;

addEventListener('keydown', (event) => {
  if (event.key !== 'Escape' || $('cover').hidden || !pk0.ready) return;
  // The last choice only closes, except on the card that has just one.
  const choices = document.querySelectorAll('#card button');
  if (choices.length > 1) choices[choices.length - 1].click();
});

// ---- Starting, and what happens when a phone can't ----

function play() {
  $('loading').hidden = true;
  $('actions').hidden = false;
  started = true;
  pk0.ready = true;
  closeCard();
  frameAsked = requestAnimationFrame(frame);
}

function fail(message) {
  pk0.ready = false;
  phoneTest = null;
  cancelAnimationFrame(frameAsked);
  $('loading').hidden = true;
  $('actions').hidden = true;
  $('testing').hidden = true;
  openCard(message, [['code', 'Result line', resultLine()]], [['Copy', copyFromCard], ['Try again', () => location.reload(), 'gold']]);
  $('card').setAttribute('role', 'alert');
}

const CANT_DRAW = "This phone can't draw this game.";
const CANT_RUN = "This phone can't run this game.";
const LOST_WAIT_MS = 4000;
const LOST_STEP_MS = 250;
let started = false; // the game has been playable since the page opened
let lostTimer = 0;

canvas.addEventListener('webglcontextlost', (event) => {
  event.preventDefault(); // asks the browser to give it back
  kit = null;
  measured.gl = false;
  drag = null;
  if (phoneTest) Object.assign(phoneTest, { last: 0, lost: true });
  if (!pk0.ready) return;
  $('making').textContent = 'One moment';
  $('loading').hidden = false;
  // Phones take the picture away from apps in the background, so only time
  // spent looking at the game counts.
  let waited = 0;
  clearInterval(lostTimer);
  lostTimer = setInterval(() => {
    if (document.hidden) return;
    waited += LOST_STEP_MS;
    if (waited < LOST_WAIT_MS) return;
    clearInterval(lostTimer);
    fail(CANT_DRAW);
  }, LOST_STEP_MS);
});

canvas.addEventListener('webglcontextrestored', () => {
  if (!started) return;
  clearInterval(lostTimer);
  try {
    kit = makeKit([1, 2, 3, 4].map(makeArt));
  } catch {
    if (!gl.isContextLost()) fail(CANT_DRAW); // lost again: wait for the next one
    return;
  }
  measured.gl = true;
  $('loading').hidden = true;
  if (!pk0.ready) play(); // it came back after the message was shown
});

const pk0 = window.pk0 = {
  ready: false,
  result,
  forceSave: save,
  copyProgress: () => encode(progressNow()),
  bringBack,
  // For our own tests: where things are on the screen, and codes for set boards.
  hooks: {
    cells: cellsNow,
    tray: () => [...tray],
    target: () => dropTarget()?.cells ?? null,
    codeFor: (cells, pieces) => encode({ opens, cells, tray: pieces }),
    sceneBox,
    slotPoint: (slot) => toScreen([...scene.slots[slot], GROUND]),
    dropPoint(slot, row, col) {
      const { rows, cols } = shapes[tray[slot]];
      const held = toScreen([cellX(col + (cols - 1) / 2), cellY(row + (rows - 1) / 2) - rows / 2, FLOAT_Z]);
      let y = held.y;
      for (let i = 0; i < 60; i++) y += (held.y + gapAt(y) - y) / 2; // the finger whose gap ends there
      return { x: held.x, y };
    },
  },
};

async function start() {
  const made = (share) => { $('made').style.transform = `scaleX(${share})`; };
  const kept = readSave();
  if (kept) {
    opens = kept.opens + 1;
    if (measured.saves === 'new') measured.saves = 'kept';
  }
  measured.opens = opens;
  writeSave({ opens, cells: kept?.cells ?? EMPTY_BOARD, tray: kept?.tray ?? tray });
  showNote();

  gl = canvas.getContext('webgl2', { alpha: false, antialias: true, powerPreference: 'high-performance' });
  measured.gl = Boolean(gl);
  try {
    board = await startBoard();
    measured.wasm = true;
  } catch { /* told below */ }
  if (!gl) return fail(CANT_DRAW);
  if (!board) return fail(CANT_RUN);

  shapes = Array.from({ length: board.PIECES.value }, (_, piece) => shapeOf(piece));
  const art = [];
  for (let seed = 1; seed <= 4; seed++) {
    art.push(makeArt(seed));
    made(seed * 0.18);
    await pause();
  }
  const soundBegan = performance.now();
  samples = makeSamples();
  measured.soundMs = performance.now() - soundBegan;
  made(1);
  await pause();

  try {
    kit = makeKit(art);
  } catch (error) {
    measured.gl = false;
    console.info(error.message);
    return fail(CANT_DRAW);
  }
  $('actions').hidden = false; // the buttons take their share of the screen
  layOut();
  const layOutAgain = () => { laidOut = false; };
  addEventListener('resize', layOutAgain);
  new ResizeObserver(layOutAgain).observe($('stage'));
  useProgress({ cells: kept?.cells ?? EMPTY_BOARD, tray: kept?.tray ?? tray });
  save();
  // Some phones finish their shaders only when they are first used. Reading a
  // pixel back waits for that, so it counts as getting ready.
  draw(performance.now());
  gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
  play();
  measured.buildMs = performance.now() - scriptBegan - measured.soundMs;
  return undefined;
}

start().catch((error) => {
  console.info(error.message);
  fail(CANT_RUN);
});
