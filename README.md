# CRF fingering sheets

Hand-drawn fingering and fretboard charts for Creative Ranges Network, in mono and in the CRF note colours.

| Instrument | A4 sheet | A5 fold card | A1 poster |
|---|---|---|---|
| Alto sax, flute, clarinet, trumpet, trombone | `<id>.pdf` | `<id>-fold.pdf` | — |
| Guitar, ukulele, 4-string bass | — | `<id>-fold.pdf` | `<id>-a1.pdf` |

Colour versions add `-colour` before `.pdf`.

**Fold cards:** print the A4 page, fold it in half and laminate it to get a double-sided A5 card. The back is printed upside down so it reads the right way up after folding.

## Building

The wind charts use [@pepperhorn/fingering-components](https://github.com/pepperhorn/fingering-components). Set `LIB` in `build.mjs` and `fold.mjs` to point at a checkout of it. Printing to PDF needs Playwright's headless Chromium (`npx playwright install chromium-headless-shell`).

```sh
node build.mjs [--colour] [alto-sax flute …]      # A4 sheets
node fold.mjs  [--colour] [alto-sax flute …]      # A5 fold cards
node guitar.mjs [--uke|--bass] [--colour] [--poster]  # fretboards
```
