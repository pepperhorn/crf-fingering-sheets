// Guitar (or, with --uke, ukulele) fretboard fold card, same format as fold.mjs: A4 portrait holding two A5 landscape panels,
// the back printed upside down so it reads upright after folding on the middle and flipping like a page.
// Front: every note, open strings to the 12th fret. Back: natural notes only.
// Run: node guitar.mjs [--uke|--bass] [--colour] [--poster] → <guitar|ukulele|bass>-fold[-colour].pdf, or with --poster <…>-a1[-colour].pdf
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { homedir } from 'node:os';

const here = new URL('.', import.meta.url).pathname;
const COLOUR = process.argv.includes('--colour');   // CRF note colours, colour patch logo
// --poster: just the "every note" side as an A1 landscape poster (A1 is exactly 4× A5 each way),
// laid out at A5 and zoomed so the hand-drawn wobble is drawn at full poster resolution
const POSTER = process.argv.includes('--poster');
const OUT = (POSTER ? '-a1' : '-fold') + (COLOUR ? '-colour' : '');
const logo = 'data:image/png;base64,' + readFileSync(`${here}${COLOUR ? 'crn-logo-colour.png' : 'crn-logo.png'}`).toString('base64');
// CRF / Note·Tiles pitch-class colours, C … B
const CRF = ['#f86e6e', '#f58841', '#ffbc57', '#b8a334', '#fff56d', '#b3f888',
  '#93d154', '#6bc6a0', '#7ee8df', '#88a7f8', '#cc97e8', '#e277b1'];
// standard note-text style (white, 35% dark stroke painted under the fill), scaled from its 20px reference
const ink = (size) => COLOUR
  ? `fill="rgb(255, 255, 255)" font-family="Poppins, sans-serif" font-weight="600" font-size="${size}" stroke="rgba(0, 0, 0, 0.35)" stroke-width="${(size * 0.15).toFixed(2)}" paint-order="stroke"`
  : `font-size="${size}"`;

const SHARP = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
const FLAT = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B'];
// --uke: soprano/concert/tenor ukulele in standard re-entrant tuning (G C E A, high G)
const UKE = process.argv.includes('--uke');
// --bass: 4-string bass guitar in standard tuning (E A D G)
const BASS = process.argv.includes('--bass');
// strings top to bottom as in tab: highest-sounding first string on top
const INST = BASS
  ? { id: 'bass', title: 'Bass Guitar', tuning: 'E A D G', top: 17, gap: 19,
      strings: [{ name: 'G', pc: 7, w: 0.7 }, { name: 'D', pc: 2, w: 0.85 }, { name: 'A', pc: 9, w: 1.0 }, { name: 'E', pc: 4, w: 1.15 }] }
  : UKE
  ? { id: 'ukulele', title: 'Ukulele', tuning: 'G C E A (high G)', top: 17, gap: 19,
      strings: [{ name: 'A', pc: 9, w: 0.45 }, { name: 'E', pc: 4, w: 0.55 }, { name: 'C', pc: 0, w: 0.7 }, { name: 'G', pc: 7, w: 0.5 }] }
  : { id: 'guitar', title: 'Guitar', tuning: 'E A D G B E', top: 8, gap: 15.2,
      strings: [{ name: 'e', pc: 4, w: 0.35 }, { name: 'B', pc: 11, w: 0.42 }, { name: 'G', pc: 7, w: 0.5 },
        { name: 'D', pc: 2, w: 0.62 }, { name: 'A', pc: 9, w: 0.75 }, { name: 'E', pc: 4, w: 0.9 }] };
const STRINGS = INST.strings, LAST = STRINGS.length - 1;
const FRETS = 12, MARKERS = { 3: 1, 5: 1, 7: 1, 9: 1, 12: 2 };

// fretboard geometry, mm, inside the panel's grid area (192 × 104)
const W = 192, H = 104;
const NAME_X = 4, OPEN_X = 13, NUT = 21, FW = (W - NUT - 2) / FRETS;
const TOP = INST.top, GAP = INST.gap, R = 5.6;
const sy = (i) => TOP + i * GAP;
const fx = (n) => (n === 0 ? OPEN_X : NUT + (n - 0.5) * FW);

function board(naturalsOnly) {
  const out = [];
  // frets and nut
  for (let n = 1; n <= FRETS; n++) {
    const x = NUT + n * FW;
    out.push(`<line x1="${x}" y1="${sy(0)}" x2="${x}" y2="${sy(LAST)}" stroke="#111" stroke-width="${n === 12 ? 0.7 : 0.45}"/>`);
  }
  out.push(`<line x1="${NUT}" y1="${sy(0) - 0.6}" x2="${NUT}" y2="${sy(LAST) + 0.6}" stroke="#111" stroke-width="1.8" stroke-linecap="round"/>`);
  // strings
  STRINGS.forEach((s, i) => {
    out.push(`<line x1="${OPEN_X + R + 0.8}" y1="${sy(i)}" x2="${W - 2}" y2="${sy(i)}" stroke="#111" stroke-width="${s.w}"/>`);
    out.push(`<text class="string-name" x="${NAME_X}" y="${sy(i)}">${s.name}</text>`);
  });
  // notes
  STRINGS.forEach((s, i) => {
    for (let n = 0; n <= FRETS; n++) {
      const pc = (s.pc + n) % 12, natural = SHARP[pc].length === 1, x = fx(n), y = sy(i);
      if (natural) {
        out.push(`<circle cx="${x}" cy="${y}" r="${R}" fill="${COLOUR ? CRF[pc] : '#fff'}" stroke="#111" stroke-width="0.55"/>`
          + `<text class="note-nat" x="${x}" y="${y}" ${ink(COLOUR ? 5.6 : 6.2)}>${SHARP[pc]}</text>`);
      } else if (!naturalsOnly) {
        out.push(`<circle cx="${x}" cy="${y}" r="${R - 0.6}" fill="${COLOUR ? CRF[pc] : '#e6e6e6'}" stroke="#111" stroke-width="0.35"/>`
          + `<text class="note-acc" x="${x}" y="${y - 1.45}" ${ink(COLOUR ? 2.9 : 3.1)}>${SHARP[pc]}</text>`
          + `<text class="note-acc" x="${x}" y="${y + 1.75}" ${ink(COLOUR ? 2.9 : 3.1)}>${FLAT[pc]}</text>`);
      }
    }
  });
  // fret numbers and inlay markers underneath
  const ny = sy(LAST) + R + 5, my = ny + 4.6;
  for (let n = 0; n <= FRETS; n++) {
    out.push(`<text class="fret-num" x="${fx(n)}" y="${ny}">${n === 0 ? 'open' : n}</text>`);
    const m = MARKERS[n];
    if (m === 1) out.push(`<circle cx="${fx(n)}" cy="${my}" r="1.1" fill="#111"/>`);
    if (m === 2) out.push(`<circle cx="${fx(n) - 1.8}" cy="${my}" r="1.1" fill="#111"/><circle cx="${fx(n) + 1.8}" cy="${my}" r="1.1" fill="#111"/>`);
  }
  return `<svg class="fretboard" viewBox="0 0 ${W} ${H}" width="${W}mm" height="${H}mm">`
    + `<g style="filter:url(#rough)">${out.join('')}</g></svg>`;
}

const dot = (fill, r = 7.5, sw = 2) => `<svg viewBox="0 0 20 20"><circle cx="10" cy="10" r="${r}" fill="${fill}" stroke="#111" stroke-width="${sw}"/></svg>`;
const SIDES = [
  { k: 'front', range: 'every note · open to 12th fret', naturalsOnly: false,
    legend: COLOUR ? `<span class="legend-item">big dot = natural · small dot = sharp / flat</span>`
      : `<span class="legend-item">${dot('#fff')}natural note</span><span class="legend-item">${dot('#e6e6e6', 6.5, 1.4)}sharp / flat</span>`,
    side: 'front · every note' },
  { k: 'back', range: 'natural notes · open to 12th fret', naturalsOnly: true,
    legend: `<span class="legend-item">12th fret = open string an octave higher</span>`,
    side: 'back · natural notes' },
];

const panel = (s) => `
  <section class="panel panel-${s.k}">
    <div class="panel-frame"></div>
    <header class="panel-header">
      <img class="logo" src="${logo}" alt="Creative Ranges Network">
      <div class="titles">
        <div class="panel-title">${INST.title}</div>
        <div class="panel-sub">Fretboard chart · standard tuning ${INST.tuning}</div>
      </div>
      <div class="panel-meta">
        <div class="panel-range">${s.range}</div>
        <div class="legend">${s.legend}</div>
      </div>
    </header>
    <div class="grid">${board(s.naturalsOnly)}</div>
    <div class="panel-side">${s.side}</div>
  </section>`;

const html = `<!doctype html><html><head><meta charset="utf-8"><title>${INST.title} fretboard chart</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Poppins:wght@600;700;800&family=Patrick+Hand&display=swap" rel="stylesheet">
<style>
  @page { size: ${POSTER ? '841mm 594mm' : 'A4 portrait'}; margin: 0; }
  * { box-sizing: border-box; margin: 0; }
  html, body { background: #fff; }
  .sheet { width: 210mm; height: ${POSTER ? '148.5mm; zoom: 4' : '297mm'}; position: relative; overflow: hidden; }
  .panel { width: 210mm; height: 148.5mm; position: relative; padding: 9mm 9mm 7mm; display: flex; flex-direction: column; }
  /* the back is printed upside down: fold on the middle line, flip like a page, and it reads upright */
  .panel-back { transform: rotate(180deg); }
  .panel-frame { position: absolute; inset: 5mm; border: 0.6mm solid #111; border-radius: 5mm; filter: url(#rough-frame); }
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
  .legend svg { width: 4mm; height: 4mm; }
  .grid { flex: 1; display: flex; align-items: center; justify-content: center; position: relative; }
  .fretboard text { text-anchor: middle; dominant-baseline: central; }
  .fretboard .string-name, .fretboard .fret-num, ${COLOUR ? '.x' : '.fretboard .note-nat, .fretboard .note-acc'} { font-family: 'Patrick Hand', cursive; fill: #111; }
  .fretboard .string-name { font-size: 5.5px; }
  .fretboard .fret-num { font-size: 4.2px; fill: #333; }
  .panel-side { position: absolute; right: 9mm; bottom: 1.2mm; font-family: 'Patrick Hand', cursive; font-size: 8pt; color: #777; }
  .fold-tick { position: absolute; top: 148.5mm; width: 4mm; border-top: 0.3mm dashed #999; }
  .fold-tick.left { left: 0.5mm; } .fold-tick.right { right: 0.5mm; }
</style></head><body>
<svg width="0" height="0" style="position:absolute">
  <filter id="rough" x="-2%" y="-2%" width="104%" height="104%">
    <feTurbulence type="fractalNoise" baseFrequency="0.25" numOctaves="2" seed="5" result="n"/>
    <feDisplacementMap in="SourceGraphic" in2="n" scale="0.55" xChannelSelector="R" yChannelSelector="G"/>
  </filter>
  <filter id="rough-frame" x="-5%" y="-5%" width="110%" height="110%">
    <feTurbulence type="fractalNoise" baseFrequency="0.045" numOctaves="2" seed="17" result="n"/>
    <feDisplacementMap in="SourceGraphic" in2="n" scale="2.6" xChannelSelector="R" yChannelSelector="G"/>
  </filter>
</svg>
<main class="sheet">
  ${POSTER ? panel(SIDES[0]).replace(/<div class="panel-side">[^<]*<\/div>/, '')
    : SIDES.map(panel).join('') + '<div class="fold-tick left"></div><div class="fold-tick right"></div>'}
</main></body></html>`;

writeFileSync(`${here}${INST.id}${OUT}.html`, html);
const chrome = `${homedir()}/.cache/ms-playwright/` + readdirSync(`${homedir()}/.cache/ms-playwright`)
  .filter((d) => /^chromium_headless_shell-\d+$/.test(d)).sort().pop()
  + '/chrome-headless-shell-linux64/chrome-headless-shell';
execFileSync(chrome, ['--no-sandbox', '--disable-gpu', '--no-pdf-header-footer',
  '--run-all-compositor-stages-before-draw', '--virtual-time-budget=5000',
  `--print-to-pdf=${here}${INST.id}${OUT}.pdf`, `file://${here}${INST.id}${OUT}.html`], { stdio: 'ignore', timeout: 100000 });
console.log(`${INST.id}: ${FRETS} frets, fret width ${FW.toFixed(1)} mm, note dots ${(2 * R).toFixed(1)} mm → ${INST.id}${OUT}.pdf`);
