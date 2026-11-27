// Hand-drawn A4 fingering sheets (alto sax, flute, clarinet) for Creative Ranges Network.
// Uses @pepperhorn/fingering-components straight from the local repo.
// Run: node build.mjs  → writes <id>.html, then prints each to <id>.pdf with headless Chrome.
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
    tune: { keyScale: 0.8, stroke: 1.3, wobble: 1.5 } },
  { id: 'clarinet', layout: 'clarinet', data: 'clarinet', title: 'Clarinet', sub: 'B♭ clarinet · written pitch' },
  { id: 'trumpet', layout: 'trumpet', data: 'trumpet', title: 'Trumpet', sub: 'B♭ trumpet · written pitch' },
  { id: 'trombone', layout: 'trombone', data: 'trombone', title: 'Trombone', sub: 'tenor trombone · concert pitch', chart: 'Position Chart',
    captions: true, tagSize: 12,
    legend: '<span class="legend-item">number = slide position · 1 is closed, 7 is fully out</span>' },
];

// Printable area for the chart grid, in mm (A4 = 210 × 297).
const GRID_W = 190, GRID_H = 226, LABEL_H = 9, GAP_X = 2, GAP_Y = 4;

// Pick the column count that gives the biggest diagrams that still fit.
function fit(n, vw, vh, extra = 0) {
  let best = null;
  for (let c = 4; c <= 16; c++) {
    const r = Math.ceil(n / c);
    const wByW = (GRID_W - (c - 1) * GAP_X) / c;
    const wByH = ((GRID_H - (r - 1) * GAP_Y) / r - LABEL_H - extra) * (vw / vh);
    const w = Math.min(wByW, wByH);
    if (!best || w > best.w) best = { c, r, w };
  }
  return best;
}

// small line under a diagram: the data's note_text, else the alternate positions ("or pos. 6")
const CAP_H = 7;
const caption = (f) => f.note_text
  || (f.alternates?.length ? 'or pos. ' + f.alternates.map((a) => a.down.map((d) => d.replace(/^pos/, '')).join('+')).join(', ') : '');

const pretty = (s) => s.replace(/b\b/g, '♭').replace(/#/g, '♯');

// Slightly different wobble per diagram so they don't look stamped.
const filters = (scale) => [0, 1, 2, 3, 4].map((s) => `
  <filter id="rough${s}" x="-5%" y="-5%" width="110%" height="110%">
    <feTurbulence type="fractalNoise" baseFrequency="0.045" numOctaves="2" seed="${s * 7 + 3}" result="n"/>
    <feDisplacementMap in="SourceGraphic" in2="n" scale="${scale}" xChannelSelector="R" yChannelSelector="G"/>
  </filter>`).join('');

const TUNE = { keyScale: 1, stroke: 1.9, wobble: 2.6 };

function sheet({ id, layout: lid, data, title, sub, tune = {}, captions = false, legend, tagSize, chart = 'Fingering Chart' }) {
  const t = { ...TUNE, ...tune };
  const layout = J(`instruments/${lid}.json`);
  if (t.keyScale !== 1) for (const k of layout.keys) if (k.shape === 'circle' && k.r) k.r *= t.keyScale;
  // keys some fingering presses, e.g. trombone slide positions that are hidden ('na') until used
  const used = new Set(J(`fingerings/${data}.json`).fingerings.flatMap((f) => [...(f.down || []), ...(f.alternates || []).flatMap((a) => a.down || [])]));
  // crop to the keys that actually draw (hidden 'na' tone holes excluded), so diagrams print bigger
  const [bx, by, bw, bh] = contentBounds({ ...layout, keys: layout.keys.filter((k) => k.default !== 'na' || used.has(k.id)) });
  const pad = 4;
  layout.viewBox = [bx - pad, by - pad, bw + 2 * pad, bh + 2 * pad];
  const { fingerings } = J(`fingerings/${data}.json`);
  const [, , vw, vh] = layout.viewBox;
  const { c, w } = fit(fingerings.length, vw, vh, captions ? CAP_H : 0);

  const cells = fingerings.map((f, i) => {
    // renderFingering draws from 0,0 and ignores the viewBox origin, so set the cropped box here
    const svg = renderFingering(layout, f, { title: false })
      .replace(/viewBox="[^"]*"/, `viewBox="${layout.viewBox.join(' ')}"`)
      .replace(/<svg ([^>]*?)width="[^"]*"/, `<svg $1`)
      .replace('<svg ', `<svg class="diagram" style="filter:url(#rough${i % 5})${COLOUR ? `;--fc-ink:${colourFor(f.note)}` : ''}" `);
    const oct = f.octave != null ? `<sub>${f.octave}</sub>` : '';
    const label = COLOUR ? badge(f.note, f.octave) : `${pretty(f.note)}${oct}`;
    return `<figure class="cell"><figcaption class="note-name${COLOUR ? ' has-badge' : ''}">${label}</figcaption>${svg}`
      + (captions ? `<div class="note-text">${caption(f)}</div>` : '') + `</figure>`;
  }).join('');

  const html = `<!doctype html><html><head><meta charset="utf-8"><title>${title} ${chart.toLowerCase()}</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Poppins:wght@600;700;800&family=Patrick+Hand&display=swap" rel="stylesheet">
<style>
  @page { size: A4; margin: 0; }
  * { box-sizing: border-box; margin: 0; }
  html, body { background: #fff; }
  .page { width: 210mm; height: 297mm; padding: 10mm 10mm 8mm; display: flex; flex-direction: column;
          position: relative; overflow: hidden; }
  .page-frame { position: absolute; inset: 5mm; border: 0.7mm solid #111; border-radius: 6mm; filter: url(#rough2); }
  .sheet-header { display: flex; align-items: center; gap: 6mm; height: 40mm; position: relative; }
  .logo { width: 38mm; height: 38mm; }
  .titles { flex: 1; }
  .sheet-title { font-family: Poppins, sans-serif; font-weight: 800; font-size: 34pt; line-height: 1.05;
                 color: #fff; -webkit-text-stroke: 1.3mm #111; paint-order: stroke fill; letter-spacing: 0.5pt; }
  .sheet-kicker { font-family: Poppins, sans-serif; font-weight: 700; font-size: 15pt; color: #fff;
                  -webkit-text-stroke: 0.8mm #111; paint-order: stroke fill; }
  .sheet-sub { font-family: 'Patrick Hand', cursive; font-size: 14pt; color: #111; margin-top: 1mm; }
  .legend { display: flex; gap: 5mm; font-family: 'Patrick Hand', cursive; font-size: 12pt; margin: 1mm 0 3mm; }
  .legend-item { display: flex; align-items: center; gap: 1.5mm; }
  .legend svg { width: 5mm; height: 5mm; filter: url(#rough1); }
  .grid { display: grid; grid-template-columns: repeat(${c}, ${w.toFixed(2)}mm); column-gap: ${GAP_X}mm;
          row-gap: ${GAP_Y}mm; justify-content: center; align-content: start; flex: 1; }
  .diagram .fc-key[data-state="na"] { display: none; }  /* faint tone holes read as 'optional' here */
  .cell { display: flex; flex-direction: column; align-items: center; }
  .note-name { font-family: 'Patrick Hand', cursive; font-size: 17pt; line-height: ${LABEL_H}mm; height: ${LABEL_H}mm; color: #111; }
  .note-text { font-family: 'Patrick Hand', cursive; font-size: 8.5pt; line-height: 1.1; height: ${CAP_H}mm; color: #333;
               width: 0; min-width: 100%; text-align: center; overflow: hidden; padding-top: 0.6mm; }  /* wrap to the diagram, never widen the cell */
  .diagram .fc-tag { ${tagSize ? `font-size: ${tagSize}px;` : ''} }
  .note-name sub { font-family: Poppins, sans-serif; font-weight: 600; font-size: 9pt; vertical-align: -1pt; }
  .diagram { width: 100%; height: auto; display: block;
             --fc-ink: #111; --fc-line: #111; --fc-accent: #111; --fc-text: #111; --fc-key: #fff;
             --fc-paper: #fff; --fc-pearl: #fff; --fc-stroke: ${t.stroke}; --fc-font: 'Patrick Hand', cursive; }
  .sheet-footer { font-family: 'Patrick Hand', cursive; font-size: 11pt; text-align: center; color: #333; }
${COLOUR ? COLOUR_CSS : ''}
</style></head><body>
<svg width="0" height="0" style="position:absolute">${filters(t.wobble)}</svg>
<main class="page">
  <div class="page-frame"></div>
  <header class="sheet-header">
    <img class="logo" src="${logo}" alt="Creative Ranges Network">
    <div class="titles">
      <div class="sheet-title">${title}</div>
      <div class="sheet-kicker">${chart}</div>
      <div class="sheet-sub">${sub}</div>
    </div>
  </header>
  <div class="legend">${legend ?? `
    <span class="legend-item">${COLOUR ? wheel() : '<svg viewBox="0 0 20 20"><circle cx="10" cy="10" r="7.5" fill="#111" stroke="#111" stroke-width="2"/></svg>'}press${COLOUR ? ' (in the note\'s colour)' : ''}</span>
    <span class="legend-item"><svg viewBox="0 0 20 20"><circle cx="10" cy="10" r="7.5" fill="#fff" stroke="#111" stroke-width="2"/></svg>leave open</span>
    <span class="legend-item"><svg viewBox="0 0 20 20"><circle cx="10" cy="10" r="7.5" fill="#fff" stroke="#111" stroke-width="2" stroke-dasharray="3 2.2"/></svg>optional</span>`}
  </div>
  <section class="grid">${cells}</section>
  <footer class="sheet-footer">Creative Ranges Network</footer>
</main></body></html>`;
  writeFileSync(`${here}${id}${OUT}.html`, html);
  return { id, c, n: fingerings.length, w };
}

const chrome = `${homedir()}/.cache/ms-playwright/` + readdirSync(`${homedir()}/.cache/ms-playwright`)
  .filter((d) => /^chromium_headless_shell-\d+$/.test(d)).sort().pop()
  + '/chrome-headless-shell-linux64/chrome-headless-shell';

const only = process.argv.slice(2).filter((a) => !a.startsWith('--'));
for (const s of SHEETS.filter((s) => !only.length || only.includes(s.id))) {
  const r = sheet(s);
  execFileSync(chrome, ['--no-sandbox', '--disable-gpu', '--no-pdf-header-footer',
    '--run-all-compositor-stages-before-draw', '--virtual-time-budget=5000',
    `--print-to-pdf=${here}${r.id}${OUT}.pdf`, `file://${here}${r.id}${OUT}.html`], { stdio: 'ignore', timeout: 100000 });
  console.log(`${r.id}: ${r.n} notes, ${r.c} columns, ${r.w.toFixed(1)} mm wide → ${r.id}${OUT}.pdf`);
}
