// Colour mode shared by build.mjs and fold.mjs (`--colour`): every note gets its CRF / Note·Tiles
// pitch-class colour (source of truth: tiles/src/notes.ts). Pressed keys fill with it, outlines stay ink,
// and the note name sits on a pill of the same colour in the standard note-text style.

const CRF = ['#f86e6e', '#f58841', '#ffbc57', '#b8a334', '#fff56d', '#b3f888',
  '#93d154', '#6bc6a0', '#7ee8df', '#88a7f8', '#cc97e8', '#e277b1']; // C … B
const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** CRF colour of a note name like "Bb", "C#", "E". Enharmonics share a colour. */
export function colourFor(note) {
  const acc = note[1] === '#' ? 1 : note[1] === 'b' ? -1 : 0;
  return CRF[(PC[note[0]] + acc + 12) % 12];
}

const pretty = (s) => s.replace(/b\b/g, '♭').replace(/#/g, '♯');

/** Note-name pill: CRF fill, white Poppins letters with the standard 35% dark stroke. */
export function badge(note, octave) {
  const name = pretty(note);
  const w = 16 + name.length * 13 + (octave != null ? 10 : 0);
  return `<svg class="note-badge" viewBox="0 0 ${w} 28" height="100%">`
    + `<rect x="0.75" y="0.75" width="${w - 1.5}" height="26.5" rx="13.25" fill="${colourFor(note)}" stroke="#111" stroke-width="1.5"/>`
    + `<text x="${w / 2}" y="14.5" text-anchor="middle" dominant-baseline="central" fill="rgb(255, 255, 255)" font-size="20"`
    + ` font-family="Poppins, sans-serif" font-weight="600" stroke="rgba(0, 0, 0, 0.35)" stroke-width="3" paint-order="stroke">`
    + `${name}${octave != null ? `<tspan font-size="13" dy="4">${octave}</tspan>` : ''}</text></svg>`;
}

/** Legend swatch for "press": a wheel of all twelve colours. */
export function wheel() {
  const seg = (i) => {
    const a0 = (i / 12) * 2 * Math.PI - Math.PI / 2, a1 = ((i + 1) / 12) * 2 * Math.PI - Math.PI / 2;
    const p = (a) => `${(10 + 7.5 * Math.cos(a)).toFixed(2)} ${(10 + 7.5 * Math.sin(a)).toFixed(2)}`;
    return `<path d="M10 10 L${p(a0)} A7.5 7.5 0 0 1 ${p(a1)} Z" fill="${CRF[i]}"/>`;
  };
  return `<svg viewBox="0 0 20 20">${CRF.map((_, i) => seg(i)).join('')}`
    + `<circle cx="10" cy="10" r="7.5" fill="none" stroke="#111" stroke-width="2"/></svg>`;
}

// Pressed and optional keys take the note colour as fill (via --fc-ink, set per diagram), but keep
// a dark outline so the light colours (E yellow, F green) still read against open white keys.
export const COLOUR_CSS = `
  .diagram .fc-key[data-state="closed"] *, .diagram .fc-key[data-state="optional"] *,
  .diagram .fc-key[data-state="half"] * { stroke: #111; }
  /* the inner rim ring (k.inner) vanishes on black ink but bullseyes a coloured key: drop it when pressed */
  .diagram .fc-key[data-state="closed"] circle[fill="none"]:last-of-type { display: none; }
  .note-name.has-badge { display: flex; align-items: center; justify-content: center; }
  .note-name .note-badge { display: block; height: 80%; width: auto; }`;
