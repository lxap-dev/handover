// QR codes for short links: byte mode, error correction L, versions 1 to 5 (up to 106 characters).
const DATA = [19, 34, 55, 80, 108], CHECK = [7, 10, 15, 20, 26];

const EXP = [], LOG = [];
for (let i = 0, x = 1; i < 255; i++) { EXP[i] = x; LOG[x] = i; x = x * 2 ^ (x > 127 ? 0x11d : 0); }
const mul = (a, b) => (a && b ? EXP[(LOG[a] + LOG[b]) % 255] : 0);

function checkBytes(data, n) {
  let gen = [1];
  for (let i = 0; i < n; i++) gen = [...gen, 0].map((g, k) => g ^ mul(gen[k - 1] ?? 0, EXP[i]));
  const rest = [...data, ...Array(n).fill(0)];
  for (let i = 0; i < data.length; i++) { const f = rest[i]; gen.forEach((g, k) => { rest[i + k] ^= mul(g, f); }); }
  return rest.slice(data.length);
}

const MASKS = [(r, c) => (r + c) % 2, (r) => r % 2, (r, c) => c % 3, (r, c) => (r + c) % 3, (r, c) => ((r >> 1) + Math.floor(c / 3)) % 2, (r, c) => (r * c) % 2 + (r * c) % 3, (r, c) => ((r * c) % 2 + (r * c) % 3) % 2, (r, c) => ((r + c) % 2 + (r * c) % 3) % 2];

function penalty(m) {
  const n = m.length, lines = [...m, ...m.map((_, c) => m.map((row) => row[c]))];
  let score = 0, dark = 0;
  for (const line of lines) {
    const s = line.map(Number).join('');
    for (const run of s.match(/0{5,}|1{5,}/g) ?? []) score += run.length - 2;
    score += 40 * [...s.matchAll(/(?=10111010000|00001011101)/g)].length;
  }
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
    dark += m[r][c];
    if (r && c && m[r][c] === m[r - 1][c] && m[r][c] === m[r][c - 1] && m[r][c] === m[r - 1][c - 1]) score += 3;
  }
  return score + 10 * Math.floor(Math.abs(dark / (n * n) - 0.5) * 20);
}

/** Returns the QR code as rows of 0 and 1 (1 = dark), without the white border. */
export function qr(text) {
  const bytes = [...new TextEncoder().encode(text)];
  const v = DATA.findIndex((d) => bytes.length <= d - 2);
  if (v < 0) throw new Error('Text is too long for this QR code.');
  const bits = ['0100', bytes.length.toString(2).padStart(8, '0'), ...bytes.map((b) => b.toString(2).padStart(8, '0')), '0000'].join('');
  const data = bits.match(/.{8}/g).map((b) => parseInt(b, 2));
  for (let i = 0; data.length < DATA[v]; i++) data.push(i % 2 ? 17 : 236);
  const stream = [...data, ...checkBytes(data, CHECK[v])].map((b) => b.toString(2).padStart(8, '0')).join('');

  const n = 21 + v * 4, base = Array.from({ length: n }, () => Array(n));
  const square = (r0, c0, size, on) => { for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) if (r0 + r >= 0 && r0 + r < n && c0 + c >= 0 && c0 + c < n) base[r0 + r][c0 + c] = Number(on(Math.max(Math.abs(r - (size >> 1)), Math.abs(c - (size >> 1))))); };
  for (const [r, c] of [[-1, -1], [-1, n - 8], [n - 8, -1]]) square(r, c, 9, (d) => d !== 2 && d !== 4);
  if (v) square(n - 9, n - 9, 5, (d) => d !== 1);
  for (let i = 8; i < n - 8; i++) base[6][i] = base[i][6] = 1 - (i % 2);
  // Reserve the format area; the real values follow per mask.
  for (let i = 0; i < 9; i++) { base[8][i] ??= 0; base[i][8] ??= 0; if (i < 8) { base[8][n - 1 - i] ??= 0; base[n - 1 - i][8] ??= 0; } }

  let best;
  MASKS.forEach((mask, id) => {
    const m = base.map((row) => [...row]);
    let at = 0;
    for (let right = n - 1, up = true; right > 0; right -= 2, up = !up) {
      if (right === 6) right--;
      for (let i = 0; i < n; i++) for (const c of [right, right - 1]) {
        const r = up ? n - 1 - i : i;
        if (base[r][c] === undefined) m[r][c] = Number(stream[at++] ?? 0) ^ Number(mask(r, c) === 0);
      }
    }
    let rest = (8 | id) << 10;
    for (let i = 14; i >= 10; i--) if (rest >> i & 1) rest ^= 0x537 << (i - 10);
    const format = ((8 | id) << 10 | rest) ^ 0x5412;
    for (let i = 0; i < 15; i++) {
      const bit = format >> i & 1;
      m[i < 6 ? i : i < 8 ? i + 1 : n - 15 + i][8] = bit;
      m[8][i < 8 ? n - 1 - i : i < 9 ? 7 : 14 - i] = bit;
    }
    m[n - 8][8] = 1;
    const score = penalty(m);
    if (!best || score < best.score) best = { m, score };
  });
  return best.m;
}

/** Draws the code for a terminal, two rows per line, always dark on white so that phones can read it. */
export function draw(m) {
  const n = m.length, dark = (r, c) => m[r]?.[c] === 1, lines = [];
  for (let r = -2; r < n + 2; r += 2) {
    let line = '';
    for (let c = -2; c < n + 2; c++) line += dark(r, c) ? (dark(r + 1, c) ? '█' : '▀') : dark(r + 1, c) ? '▄' : ' ';
    lines.push(`\x1b[30;107m${line}\x1b[0m`);
  }
  return lines.join('\n');
}
