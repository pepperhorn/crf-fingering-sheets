// Fold-and-laminate cards: one A4 portrait sheet per instrument holding two A5 landscape panels.
// Top half = front (low notes), bottom half = back (high notes), printed upside down so that after
// folding along the middle (print outwards) and flipping the card side to side like a page, the back
// reads the right way up. Laminate → double-sided A5 card.
// Run: node fold.mjs [alto-sax|flute|clarinet ...]  → <id>-fold.html / <id>-fold.pdf
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { homedir } from 'node:os';

const LIB = '/home/shaun/fingering-components';
const { renderFingering, contentBounds } = await import(`${LIB}/src/render.js`);
const { colourFor, badge, wheel, COLOUR_CSS } = await import('./colour.mjs');
const COLOUR = process.argv.includes('--colour');   // CRF note colours instead of black ink
const OUT = COLOUR ? '-colour' : '';
// colour sheets carry the colour patch logo, the black-and-white ones the line-art logo
const logo = 'data:image/png;base64,' + readFileSync(new URL(COLOUR ? 'crn-logo-colour.png' : 'crn-logo.png', import.meta.url)).toString('base64');
const J = (p) => JSON.parse(readFileSync(`${LIB}/${p}`, 'utf8'));
const here = new URL('.', import.meta.url).pathname;


const SHEETS = [
  { id: 'alto-sax', layout: 'saxophone', data: 'saxophone', title: 'Alto Saxophone', sub: 'E♭ alto · written pitch' },
  { id: 'flute', layout: 'flute', data: 'flute', title: 'Flute', sub: 'C flute · concert pitch',
    // flute cups sit ~5.7 units apart (sax ~11): shrink cups, thin the ink and calm the wobble so pressed cups don't merge
    tune: { keyScale: 0.8, stroke: 1.3, wobble: 1.5,
            // close most of the empty tube between the LH and RH groups (≈42 units → ≈16) so the card can print it bigger
            squeeze: { below: 120, by: 26 } },
    range: 'intermediate' },
  { id: 'clarinet', layout: 'clarinet', data: 'clarinet', title: 'Clarinet', sub: 'B♭ clarinet · written pitch',
    range: 'intermediate' },
  { id: 'trumpet', layout: 'trumpet', data: 'trumpet', title: 'Trumpet', sub: 'B♭ trumpet · written pitch' },
  { id: 'trombone', layout: 'trombone', data: 'trombone', title: 'Trombone', sub: 'tenor trombone · concert pitch', chart: 'Position Chart',
    captions: true, tagSize: 12,
    legend: '<span class="legend-item">number = slide position · 1 is closed, 7 is fully out</span>' },
];
const TUNE = { keyScale: 1, stroke: 1.9, wobble: 2.6 };

// One A5 landscape panel is 210 × 148.5 mm. Grid area inside the frame and header, in mm.
const GRID_W = 192, GRID_H = 104;
const LABEL_H = 7, LABEL_W = 13, GAP_X = 2.5, GAP_Y = 3;

/*
 * Best grid for n diagrams of a vw × vh (units) instrument: tries it upright (note name above) and on
 * its side (note name to the left), every column count, and keeps whichever prints the keys biggest.
 * Returns mm per diagram unit plus the grid shape.
 */
function fit(n, vw, vh, extra = 0) {
  let best = null;
  for (let c = 1; c <= 16; c++) {
    const r = Math.ceil(n / c);
    // upright: cell = label on top + diagram vw×vh
    const sUp = Math.min((GRID_W - (c - 1) * GAP_X) / c / vw, ((GRID_H - (r - 1) * GAP_Y) / r - LABEL_H - extra) / vh);
    // on its side: cell = label left + diagram vh×vw
    const sSide = Math.min(((GRID_W - (c - 1) * GAP_X) / c - LABEL_W) / vh, ((GRID_H - (r - 1) * GAP_Y) / r - extra) / vw);
    for (const [s, orient] of [[sUp, 'vertical'], [sSide, 'horizontal']]) {
      if (s > 0 && (!best || s > best.s)) best = { s, c, r, orient };
    }
  }
  return best;
}

// written pitch → semitone number, for range filtering ("Bb3", "C#6"; fingerings use note + octave)
const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const semi = (note, oct) => oct * 12 + PC[note[0]] + (note[1] === '#' ? 1 : note[1] === 'b' ? -1 : 0);
const parse = (s) => { const m = /^([A-G][#b]?)(-?\d+)$/.exec(s); return semi(m[1], +m[2]); };

// small line under a diagram: the data's note_text, else the alternate positions ("or pos. 6")
const CAP_H = 7;
const caption = (f) => f.note_text
  || (f.alternates?.length ? 'or pos. ' + f.alternates.map((a) => a.down.map((d) => d.replace(/^pos/, '')).join('+')).join(', ') : '');

const pretty = (s) => s.replace(/b\b/g, '♭').replace(/#/g, '♯');
const named = (f) => `${pretty(f.note)}${f.octave ?? ''}`;

const filters = (scale) => [0, 1, 2, 3, 4].map((s) => `
  <filter id="rough${s}" x="-5%" y="-5%" width="110%" height="110%">
    <feTurbulence type="fractalNoise" baseFrequency="0.045" numOctaves="2" seed="${s * 7 + 3}" result="n"/>
    <feDisplacementMap in="SourceGraphic" in2="n" scale="${scale}" xChannelSelector="R" yChannelSelector="G"/>
  </filter>`).join('');

const LEGEND = `
  <span class="legend-item">${COLOUR ? wheel() : '<svg viewBox="0 0 20 20"><circle cx="10" cy="10" r="7.5" fill="#111" stroke="#111" stroke-width="2"/></svg>'}press${COLOUR ? ' (in the note\'s colour)' : ''}</span>
  <span class="legend-item"><svg viewBox="0 0 20 20"><circle cx="10" cy="10" r="7.5" fill="#fff" stroke="#111" stroke-width="2"/></svg>leave open</span>
  <span class="legend-item"><svg viewBox="0 0 20 20"><circle cx="10" cy="10" r="7.5" fill="#fff" stroke="#111" stroke-width="2" stroke-dasharray="3 2.2"/></svg>optional</span>`;

function build({ id, layout: lid, data, title, sub, tune = {}, range, captions = false, legend, tagSize, chart = 'Fingering Chart' }) {
  const t = { ...TUNE, ...tune };
  const layout = J(`instruments/${lid}.json`);
  if (t.keyScale !== 1) for (const k of layout.keys) if (k.shape === 'circle' && k.r) k.r *= t.keyScale;
  if (t.squeeze) for (const k of layout.keys) if (k.y > t.squeeze.below) k.y -= t.squeeze.by;
  // keys some fingering presses, e.g. trombone slide positions that are hidden ('na') until used
  const used = new Set(J(`fingerings/${data}.json`).fingerings.flatMap((f) => [...(f.down || []), ...(f.alternates || []).flatMap((a) => a.down || [])]));
  const VW = layout.viewBox[2];

  // crop to the keys that draw (hidden 'na' tone holes excluded)
  const pad = 4;
  const [bx, by, bw, bh] = contentBounds({ ...layout, keys: layout.keys.filter((k) => k.default !== 'na' || used.has(k.id)) });
  const vw = bw + 2 * pad, vh = bh + 2 * pad;

  let { fingerings } = J(`fingerings/${data}.json`);
  if (range) {
    const band = layout.ranges[range], lo = parse(band.low), hi = parse(band.high);
    fingerings = fingerings.filter((f) => { const n = semi(f.note, f.octave); return n >= lo && n <= hi; });
  }
  const half = Math.ceil(fingerings.length / 2);
  const sides = [fingerings.slice(0, half), fingerings.slice(half)];
  const g = fit(half, vw, vh, captions ? CAP_H : 0);
  const side = g.orient === 'horizontal';
  // renderFingering draws upright from 0,0 (on its side: rotated about the full layout width VW),
  // so the crop box is set on the output svg in its own coordinates
  const box = side ? [by - pad, VW - bx - bw - pad, vh, vw] : [bx - pad, by - pad, vw, vh];
  const dW = (side ? vh : vw) * g.s, dH = (side ? vw : vh) * g.s;

  const cell = (f, i) => {
    const svg = renderFingering(layout, f, { title: false, orient: g.orient })
      .replace(/viewBox="[^"]*"/, `viewBox="${box.join(' ')}"`)
      .replace(/<svg ([^>]*?)width="[^"]*"/, `<svg $1`)
      .replace('<svg ', `<svg class="diagram" style="filter:url(#rough${i % 5})${COLOUR ? `;--fc-ink:${colourFor(f.note)}` : ''}" `);
    const oct = f.octave != null ? `<sub>${f.octave}</sub>` : '';
    const label = COLOUR ? badge(f.note, f.octave) : `${pretty(f.note)}${oct}`;
    return `<figure class="cell"><figcaption class="note-name${COLOUR ? ' has-badge' : ''}">${label}</figcaption>${svg}`
      + (captions ? `<div class="note-text">${caption(f)}</div>` : '') + `</figure>`;
  };

  const panel = (notes, k) => `
  <section class="panel panel-${k ? 'back' : 'front'}">
    <div class="panel-frame"></div>
    <header class="panel-header">
      <img class="logo" src="${logo}" alt="Creative Ranges Network">
      <div class="titles">
        <div class="panel-title">${title}</div>
        <div class="panel-sub">${chart[0] + chart.slice(1).toLowerCase()} · ${sub}</div>
      </div>
      <div class="panel-meta">
        <div class="panel-range">${named(notes[0])} – ${named(notes[notes.length - 1])}</div>
        <div class="legend">${legend ?? LEGEND}</div>
      </div>
    </header>
    <div class="grid">${notes.map((f, i) => cell(f, i + k * half)).join('')}</div>
    <div class="panel-side">${k ? 'back · higher notes' : 'front · lower notes'}</div>
  </section>`;

  const html = `<!doctype html><html><head><meta charset="utf-8"><title>${title} fold card</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Poppins:wght@600;700;800&family=Patrick+Hand&display=swap" rel="stylesheet">
<style>
  @page { size: A4 portrait; margin: 0; }
  * { box-sizing: border-box; margin: 0; }
  html, body { background: #fff; }
  .sheet { width: 210mm; height: 297mm; position: relative; overflow: hidden; }
  .panel { width: 210mm; height: 148.5mm; position: relative; padding: 9mm 9mm 7mm;
           display: flex; flex-direction: column; }
  /* the back is printed upside down: fold on the middle line, flip like a page, and it reads upright */
  .panel-back { transform: rotate(180deg); }
  .panel-frame { position: absolute; inset: 5mm; border: 0.6mm solid #111; border-radius: 5mm; filter: url(#rough2); }
  .panel-header { display: flex; align-items: center; gap: 4mm; height: 22mm; position: relative; }
  .logo { width: 21mm; height: 21mm; }
  .titles { flex: 1; }
  .panel-title { font-family: Poppins, sans-serif; font-weight: 800; font-size: 22pt; line-height: 1.05;
                 color: #fff; -webkit-text-stroke: 0.9mm #111; paint-order: stroke fill; letter-spacing: 0.4pt; }
  .panel-sub { font-family: 'Patrick Hand', cursive; font-size: 11.5pt; color: #111; }
  .panel-meta { display: flex; flex-direction: column; align-items: flex-end; gap: 1mm; }
  .panel-range { font-family: 'Patrick Hand', cursive; font-size: 13pt; color: #111; }
  .legend { display: flex; gap: 3.5mm; font-family: 'Patrick Hand', cursive; font-size: 10.5pt; }
  .legend-item { display: flex; align-items: center; gap: 1.2mm; }
  .legend svg { width: 4mm; height: 4mm; filter: url(#rough1); }
  .grid { display: grid; grid-template-columns: repeat(${g.c}, auto); column-gap: ${GAP_X}mm; row-gap: ${GAP_Y}mm;
          justify-content: center; align-content: center; flex: 1; position: relative; }
  .cell { display: flex; ${side ? 'flex-direction: row; align-items: center;' : 'flex-direction: column; align-items: center;'} }
  .note-name { font-family: 'Patrick Hand', cursive; font-size: 14pt; color: #111; white-space: nowrap;
               ${side ? `width: ${LABEL_W}mm; text-align: right; padding-right: 1.5mm;` : `height: ${LABEL_H}mm; line-height: ${LABEL_H}mm;`} }
  .note-text { font-family: 'Patrick Hand', cursive; font-size: 8.5pt; line-height: 1.1; height: ${CAP_H}mm; color: #333;
               width: 0; min-width: 100%; text-align: center; overflow: hidden; padding-top: 0.6mm; }  /* wrap to the diagram, never widen the cell */
  .diagram .fc-tag { ${tagSize ? `font-size: ${tagSize}px;` : ''} }
  .note-name sub { font-family: Poppins, sans-serif; font-weight: 600; font-size: 8.5pt; vertical-align: -1pt; }
  .diagram { width: ${dW.toFixed(2)}mm; height: ${dH.toFixed(2)}mm; display: block;
             --fc-ink: #111; --fc-line: #111; --fc-accent: #111; --fc-text: #111; --fc-key: #fff;
             --fc-paper: #fff; --fc-pearl: #fff; --fc-stroke: ${t.stroke}; --fc-font: 'Patrick Hand', cursive; }
  .diagram .fc-key[data-state="na"] { display: none; }  /* faint tone holes read as 'optional' here */
  .panel-side { position: absolute; right: 9mm; bottom: 1.2mm; font-family: 'Patrick Hand', cursive; font-size: 8pt; color: #777; }
  /* fold guide: short ticks at the edges only, so nothing prints across the fold */
  .fold-tick { position: absolute; top: 148.5mm; width: 4mm; border-top: 0.3mm dashed #999; }
  .fold-tick.left { left: 0.5mm; } .fold-tick.right { right: 0.5mm; }
${COLOUR ? COLOUR_CSS : ''}
</style></head><body>
<svg width="0" height="0" style="position:absolute">${filters(t.wobble)}</svg>
<main class="sheet">
  ${panel(sides[0], 0)}
  ${panel(sides[1], 1)}
  <div class="fold-tick left"></div><div class="fold-tick right"></div>
</main></body></html>`;
  writeFileSync(`${here}${id}-fold${OUT}.html`, html);

  // printed key size, for checking legibility
  const ks = layout.keys.filter((k) => /^((lh|rh)[123]|v[123])$/.test(k.id)).map((k) => 2 * (k.r ?? layout.defaults?.circle?.r ?? 9));
  return { id, n: fingerings.length, ...g, dW, dH, key: Math.min(...ks) * g.s };
}

const chrome = `${homedir()}/.cache/ms-playwright/` + readdirSync(`${homedir()}/.cache/ms-playwright`)
  .filter((d) => /^chromium_headless_shell-\d+$/.test(d)).sort().pop()
  + '/chrome-headless-shell-linux64/chrome-headless-shell';

const only = process.argv.slice(2).filter((a) => !a.startsWith('--'));
for (const s of SHEETS.filter((s) => !only.length || only.includes(s.id))) {
  const r = build(s);
  execFileSync(chrome, ['--no-sandbox', '--disable-gpu', '--no-pdf-header-footer',
    '--run-all-compositor-stages-before-draw', '--virtual-time-budget=5000',
    `--print-to-pdf=${here}${r.id}-fold${OUT}.pdf`, `file://${here}${r.id}-fold${OUT}.html`], { stdio: 'ignore', timeout: 100000 });
  console.log(`${r.id}: ${r.n} notes, ${r.orient}, ${r.c}×${r.r} per side, diagram ${r.dW.toFixed(1)}×${r.dH.toFixed(1)} mm,`
    + ` main keys ≈${r.key.toFixed(1)} mm → ${r.id}-fold${OUT}.pdf`);
}
