import { startDrawing } from './draw.js';
import { buildModel } from '../build.mjs';
import '../ready.mjs';
import { BASES } from '../registry.mjs';
import { Mover } from '../move.mjs';

const canvas = document.querySelector('canvas');
const drawing = startDrawing(canvas);
const spot = new Float32Array(12);
const still = new Float32Array(64 * 12);
for (let i = 0; i < 64; i++) { still[i * 12] = 1; still[i * 12 + 5] = 1; still[i * 12 + 10] = 1; }
const fill = (m) => { const f = BASES[m.base ?? 'person'].fields; const out = { base: 'person', parts: [], ...m }; for (const [k, d] of Object.entries(f)) { if (!(k in out)) out[k] = d.kind === 'flag' ? d.usual === 'yes' : d.usual; } if (m.holds) out.holds = Object.fromEntries(Object.entries(m.holds).map(([k, v]) => [k, fill(v)])); return out; };
window.sheet = (cells, { width, height, columns }) => {
  canvas.width = width; canvas.height = height;
  const rows = Math.ceil(cells.length / columns);
  const [w, h] = [Math.floor(width / columns), Math.floor(height / rows)];
  const notes = [];
  cells.forEach((cell, i) => {
    const t = performance.now();
    const model = fill(cell.model);
    const made = buildModel(model, cell.detail ?? 0);
    notes.push(`${model.base} ${made.triangles} triangles, ${(performance.now() - t).toFixed(1)} ms`);
    let joints = still;
    if (cell.move || made.rig.kind !== 'person') {
      const mover = new Mover(made.rig); mover.aim = cell.aim ?? 0; const move = mover.kind.moves[cell.move ?? 'idle'];
      if (move.arms) mover.play(cell.under ?? 'idle', { fade: 0 });
      if (cell.from) { mover.aim = 0; mover.play(cell.from, { fade: 0 }); mover.step(1); mover.aim = cell.aim ?? 0; }
      mover.play(cell.move ?? 'idle', { fade: cell.from ? 0.3 : 0, ...(cell.speed === undefined ? {} : { speed: cell.speed }) }); mover.step(cell.t ?? 0);
      for (const [name, seconds, options] of cell.then ?? []) { mover.play(name, options); for (let left = seconds; left > 0; left -= 1 / 60) mover.step(Math.min(left, 1 / 60)); }
      joints = mover.joints; if (cell.on) { mover.point(cell.on, spot); cell.focus = [spot[10], cell.tall]; }
    }
    const up = drawing.upload(made.mesh);
    const area = [(i % columns) * w, height - (Math.floor(i / columns) + 1) * h, w, h];
    const box = made.high.map((v, k) => v - made.low[k]); const flat = Math.sqrt(box[0] ** 2 + box[2] ** 2);
    const [cy, tall] = cell.focus ?? [(up.high[1] + up.low[1]) / 2, Math.max(box[1] * 1.12 + flat * 0.22, flat * h / w * 1.10)];
    const pitch = cell.pitch ?? 0.12; const wide = 0.2; const far = tall / 2 / wide;
    const mid = cell.on ? [spot[9], spot[11]] : cell.focus ? [0, 0] : [(made.low[0] + made.high[0]) / 2, (made.low[2] + made.high[2]) / 2];
    const cam = { eye: [0, cy + Math.sin(pitch) * far, Math.cos(pitch) * far], look: [0, cy, 0], wide, near: far * 0.1, far: far * 6 };
    const turn = cell.turn ?? 0; const [s, c] = [Math.sin(turn), Math.cos(turn)];
    drawing.draw([{ mesh: up, joints, turn, at: [-(mid[0] * c + mid[1] * s), cell.lift ?? 0, -(-mid[0] * s + mid[1] * c)] }], cam, area, { light: cell.light ?? 'day', spot: [0, 0, Math.max(tall, flat) * 0.7], floorY: Math.min(0, made.low[1]) });
    up.free();
  });
  return notes;
};
window.names = Object.keys(BASES);
window.ready = true;
