// Pictures for walls, windows, signs and people, drawn on small canvases for the stack that lit.js reads. Each painter
// draws colour, and returns how much a place shines by itself. `rnd` gives its chances, `words` are names from the game,
// for its own signs, and `accent` is the look's bright colour. A page holds only the painters that it names.

import { rounded } from './gl.js';
import { SIDE, css, fitText } from './stack.js';

const SEATS = '#33363f'; // also behind the people, see STAND in scenery.js

export function plain(g, rnd) {
  for (let i = 0; i < 900; i++) {
    const v = 0.82 + rnd() * 0.18;
    g.fillStyle = css(v, v, v);
    g.fillRect(rnd() * SIDE, rnd() * SIDE, 10, 10);
  }
  return () => 0;
}

/** Windows in frames, each with its own room: some lit, some half behind a blind or curtains. */
export function office(g, rnd) {
  g.fillStyle = css(0.80, 0.79, 0.78);
  g.fillRect(0, 0, SIDE, SIDE);
  const lit = [];
  const fill = (colour, x, y, wide, high) => { g.fillStyle = colour; g.fillRect(x, y, wide, high); };
  for (let n = 0; n < 64; n++) {
    const [x, y] = [(n & 7) * 32 + 6, (n >> 3) * 32 + 5];
    const on = rnd() < 0.42;
    lit.push(on ? 0.45 + rnd() * 0.55 : 0);
    const kind = rnd() * 5 | 0;
    const cool = rnd() < 0.2;
    const room = g.createLinearGradient(0, y, 0, y + 20);
    const tones = !on ? ['#4d6076', '#1d2836'] : cool ? ['#f2fbff', '#6f93a8'] : ['#ffe9b8', '#b8743a'];
    tones.forEach((tone, i) => room.addColorStop(i, tone));
    fill('#4a4644', x - 1.5, y - 1.5, 23, 23); // the frame
    fill(room, x, y, 20, 20);
    if (on) { // what stands in the room
      fill('#5a381e88', x + rnd() * 12, y + 12, 7, 8);
      if (rnd() < 0.3) { const at = x + 5 + rnd() * 8; fill('#3a2620', at - 2.5, y + 10, 5, 10); g.beginPath(); g.arc(at, y + 7.5, 2.2, 0, 7); g.fill(); } // someone at home
    } else { g.fillStyle = '#a8c0d828'; g.beginPath(); g.moveTo(x + 4, y); g.lineTo(x + 11, y); g.lineTo(x + 4, y + 20); g.lineTo(x, y + 20); g.fill(); }
    const cloth = on ? '#e0a868' : '#6d7178';
    if (kind === 0) for (let k = 0; k < 5 + rnd() * 5; k++) fill(on ? '#d8a870' : '#7c8088', x, y + k * 2, 20, 1.2); // a blind
    if (kind === 1) { fill(cloth, x, y, 4.5, 20); fill(cloth, x + 15.5, y, 4.5, 20); }
    if (kind === 2) fill(cloth, x, y, 20, 5 + rnd() * 6);
    fill('#3a3634', x + 9.3, y, 1.4, 20);
    fill('#0005', x, y, 20, 2);
    fill('#f4f2ee', x - 2.5, y + 21, 25, 2); // the sill and its shade
    fill('#0004', x - 2.5, y + 23, 25, 2);
  }
  for (let y = 0; y < 8; y++) fill('#0002', 0, y * 32 + 30, SIDE, 2);
  return (x, y) => ((x & 31) > 5 && (x & 31) < 26 && (y & 31) > 4 && (y & 31) < 25 ? lit[(y >> 5) * 8 + (x >> 5)] : 0);
}

export function glass(g, rnd) {
  const fill = g.createLinearGradient(0, 0, SIDE, SIDE);
  fill.addColorStop(0, css(0.62, 0.74, 0.86));
  fill.addColorStop(0.5, css(0.34, 0.46, 0.60));
  fill.addColorStop(1, css(0.55, 0.68, 0.80));
  g.fillStyle = fill;
  g.fillRect(0, 0, SIDE, SIDE);
  const lit = Array.from({ length: 16 }, () => (rnd() < 0.3 ? 0.55 + rnd() * 0.45 : rnd() < 0.3 ? 0.18 : 0));
  for (let y = 0; y < 16; y++) {
    if (lit[y] > 0.5) { g.fillStyle = css(0.75, 0.9, 1); g.globalAlpha = 0.5; g.fillRect(0, y * 16 + 3, SIDE, 10); g.globalAlpha = 1; }
    g.fillStyle = css(0.16, 0.2, 0.26);
    g.fillRect(0, y * 16, SIDE, 3);
  }
  g.fillStyle = css(0.2, 0.25, 0.32);
  for (let x = 0; x < 8; x++) g.fillRect(x * 32, 0, 2, SIDE);
  return (x, y) => ((y & 15) > 3 && (y & 15) < 13 && (x & 31) > 2 ? lit[y >> 4] : 0);
}

/** Sixteen people, sitting in the lower half and cheering in the upper one. */
export function crowd(g, rnd, words, accent) {
  g.fillStyle = SEATS;
  g.fillRect(0, 0, SIDE, SIDE);
  g.lineCap = 'round';
  for (let n = 0; n < 16; n++) {
    const skin = ['#f0c09a', '#d79b70', '#a86a44', '#6f4229'][rnd() * 4 | 0];
    const hair = ['#1c1613', '#3a2415', '#7a4a20', '#d8b060', '#8d8d90'][rnd() * 5 | 0];
    const shirt = rnd() < 0.2 ? accent : ['#e9e6df', '#c43c34', '#2f62b8', '#e2a52c', '#3d8a58', '#5a4a86', '#3b4350', '#d8779a'][rnd() * 8 | 0];
    const [hat, wide, flag] = [rnd(), 9.5 + rnd() * 2, rnd() < 0.25];
    const x = (n & 7) * 32 + 16;
    for (const up of [0, 1]) {
      const y = (up ? 0 : 128) + (n >> 3) * 64 + (up ? 19 : 17) + rnd() * 3;
      const arm = (dx, dy, hx, hy) => {
        g.lineWidth = 5.5; g.strokeStyle = shirt;
        g.beginPath(); g.moveTo(x + dx * wide * 0.8, y + 14); g.lineTo(x + dx * (wide + 1.5), y + dy); g.stroke();
        g.lineWidth = 4; g.strokeStyle = skin;
        g.beginPath(); g.moveTo(x + dx * (wide + 1.5), y + dy); g.lineTo(x + dx * hx, y + hy); g.stroke();
      };
      g.save(); // nobody reaches into the picture of the next
      g.beginPath(); g.rect(x - 16, (up ? 0 : 128) + (n >> 3) * 64, 32, 64); g.clip();
      g.fillStyle = shirt; // shoulders and body, darker towards the seat
      rounded(g, x - wide, y + 9, wide * 2, 44, 8); g.fill();
      if (up) { arm(-1, 5, 11, -9); arm(1, 5, 12, -12); } else { arm(-1, 26, 4, 30); arm(1, 26, 4, 31); }
      if (up && flag) { g.fillStyle = accent; g.fillRect(x + 1, y - 19, 14, 8); }
      g.fillStyle = skin;
      g.fillRect(x - 2.5, y + 4, 5, 7);
      g.beginPath(); g.ellipse(x, y, 5.6, 6.8, 0, 0, 7); g.fill();
      g.fillStyle = hat < 0.12 ? accent : hat < 0.24 ? '#e8e4da' : hair;
      g.beginPath(); g.ellipse(x, y - 2.4, 6.4, 5.4, 0, Math.PI, Math.PI * 2); g.fill();
      if (hat < 0.24) g.fillRect(x - (hat < 0.12 ? 9 : 5.5), y - 3.6, 14.5, 1.8); // the peak of a cap
      g.fillStyle = '#2a1a16';
      if (up) { g.beginPath(); g.ellipse(x, y + 3, 1.8, 2.2, 0, 0, 7); g.fill(); }
      g.fillRect(x - 3, y - 0.6, 1.6, 1.6); g.fillRect(x + 1.6, y - 0.6, 1.6, 1.6);
      const shade = g.createLinearGradient(0, y + 14, 0, y + 46);
      shade.addColorStop(0, `${SEATS}00`); shade.addColorStop(1, SEATS);
      g.fillStyle = shade; g.fillRect(x - 16, y + 14, 32, 50);
      g.restore();
    }
  }
  // Only the people shine, so that what is behind them looks like the seats.
  const { data } = g.getImageData(0, 0, SIDE, SIDE);
  return (x, y) => {
    const at = (y * SIDE + x) * 4;
    return Math.min(1, (Math.abs(data[at] - 51) + Math.abs(data[at + 1] - 54) + Math.abs(data[at + 2] - 63)) / 90);
  };
}

export function neon(g, rnd, words) {
  g.fillStyle = '#0a0a12';
  g.fillRect(0, 0, SIDE, SIDE);
  const hues = [185, 320, 48, 275];
  for (let i = 0; i < 4; i++) {
    const x = (i & 1) * 128;
    const y = (i >> 1) * 128;
    g.save();
    g.beginPath(); g.rect(x, y, 128, 128); g.clip();
    g.strokeStyle = g.fillStyle = `hsl(${hues[i]} 100% 62%)`;
    g.shadowColor = `hsl(${hues[i]} 100% 55%)`;
    g.shadowBlur = 10;
    g.lineWidth = 5;
    g.strokeRect(x + 9, y + 9, 110, 110);
    if (i === 1) { // arrows
      for (let k = 0; k < 3; k++) { g.beginPath(); g.moveTo(x + 30 + k * 24, y + 34); g.lineTo(x + 52 + k * 24, y + 64); g.lineTo(x + 30 + k * 24, y + 94); g.stroke(); }
    } else if (i === 2) { // rings
      for (const r of [38, 24, 10]) { g.beginPath(); g.arc(x + 64, y + 64, r, 0, 7); g.stroke(); }
    } else {
      const [first, second = ''] = words[(i + 1) % words.length].toUpperCase().split(' ');
      fitText(g, first, x + 64, y + (second ? 46 : 64), 94, 46);
      if (second) fitText(g, second, x + 64, y + 86, 94, 46);
    }
    g.restore();
  }
  return () => 1;
}

export function board(g, rnd, words, accent) { // two wide signs, one above the other
  for (let i = 0; i < 2; i++) {
    const y = i * 128;
    g.fillStyle = i ? '#f3f1ea' : accent;
    g.fillRect(0, y, SIDE, 128);
    g.fillStyle = i ? accent : '#12131a';
    g.beginPath(); g.moveTo(0, y + 128); g.lineTo(0, y + 92); g.lineTo(SIDE, y + 66); g.lineTo(SIDE, y + 128); g.fill();
    g.fillStyle = i ? '#12131a' : '#fff';
    fitText(g, words[i % words.length].toUpperCase(), 128, y + 50, 226, 66);
    g.fillStyle = '#fff';
    fitText(g, words[(i + 2) % words.length].toUpperCase(), 176, y + 106, 140, 26);
  }
  return () => 0.5;
}

export function metal(g) {
  for (let x = 0; x < 32; x++) {
    const v = x & 1 ? 0.95 : 0.7;
    g.fillStyle = css(v, v, v);
    g.fillRect(x * 8, 0, 8, SIDE);
  }
  g.fillStyle = '#0004';
  g.fillRect(0, 0, SIDE, 8); g.fillRect(0, 248, SIDE, 8); g.fillRect(0, 0, 6, SIDE);
  return () => 0;
}
