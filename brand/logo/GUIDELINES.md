# Vesper logo guidelines

The Vesper mark is a friendly ghost drawn as one shape: a dome, a hem with three scallops, and two eyes cut out of the body. It is built on a 256-unit grid. Run `python3 brand/logo/src/build.py` from the repo root to rebuild the masters.

## Files

| Folder | Contents |
| --- | --- |
| `masters/` | Source SVGs: symbol, small-size symbol, horizontal and stacked lockups, wordmark (dark and light versions) |
| `symbol/` | One-colour (black, white, pumpkin), square, app icon, favicon, web icon set |
| `horizontal/`, `stacked/` | One-colour lockups (black, white, pumpkin), SVG and 1200 px PNG |
| `board.html`, `board/` | Presentation board with mockups |
| `preview.html` | Size, background and one-colour test sheet |

## Colour

| Role | Token | HEX | RGB |
| --- | --- | --- | --- |
| Symbol | `pumpkin` | `#F28C28` | 242 140 40 |
| Background | `night` | `#120E1F` | 18 14 31 |
| Wordmark on dark | `ink` | `#EEE8FA` | 238 232 250 |

Contrast: pumpkin on night is 7.72:1, pumpkin on dusk is 7.15:1, and ink on night is 15.84:1.

The primary use is the pumpkin symbol with the ink wordmark on `night` or `dusk`. Pumpkin on white is only 2.45:1. On light backgrounds, use the black or night one-colour version, not the pumpkin one.

## Lockups

- **Horizontal** is the default, for headers and the README. The wordmark cap height is 112 units against a 256-unit symbol.
- **Stacked** is for square spaces such as social cards and splash screens.
- **Symbol alone** is for app icons, favicons and avatars.
- **Wordmark alone** is for places where the ghost is already on screen.

Don't change the spacing, the size ratio between symbol and wordmark, or the order of the parts.

## Clear space and minimum size

- Keep clear space on every side equal to the eye height (42 units at the 256-unit master size, about 1/6 of the symbol height).
- The full symbol must be at least 32 px tall. Below that, use `vesper-symbol-small.svg`, which has bigger eyes and no highlights or mouth. The favicon set already uses it.
- The horizontal lockup must be at least 24 px tall.

## Typography

The wordmark is Fraunces at weight 600, converted to outlines. Fraunces is licensed under the SIL Open Font License, which allows logo use. Interface text stays in IBM Plex Sans.

## Don't

- Recolour the eyes, or fill them with white. They are holes, so the background shows through.
- Add outlines, shadows, gradients, glows or Halloween decorations.
- Stretch, rotate or tilt the mark.
- Place the pumpkin mark on orange, red or busy photos.
- Set "Vesper" in live text next to the symbol in place of the outlined wordmark.

## Web icons

Copy `symbol/favicon.ico`, `favicon.svg`, `apple-touch-icon.png`, `icon-192.png`, `icon-512.png`, `maskable-512.png` and `site.webmanifest` into `apps/web/public/`, then add the tags from `symbol/head-snippet.html` to `apps/web/index.html`.

## Open items

- Get a trademark search before public launch. Simple ghost marks are common.
- Reversed versions are not optically thinned.
