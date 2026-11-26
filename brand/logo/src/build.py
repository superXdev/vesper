"""Builds the Vesper logo masters (symbol, small cut, wordmark, lockups).

Run from the repo root: python3 brand/logo/src/build.py
Needs fontTools + brotli and the Fraunces variable font from apps/web/node_modules.
"""
from pathlib import Path
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.boundsPen import BoundsPen

ROOT = Path(__file__).resolve().parents[3]
OUT = ROOT / "brand/logo/masters"
OUT.mkdir(parents=True, exist_ok=True)
FONT = ROOT / "apps/web/node_modules/@fontsource-variable/fraunces/files/fraunces-latin-wght-normal.woff2"

PUMPKIN, NIGHT, INK = "#F28C28", "#120E1F", "#EEE8FA"

# Symbol on a 256 grid: dome r=80 centred (128,112), body to y=200, three
# scallops r=26.67 across the 160-wide hem. Eyes are holes (evenodd); the
# highlight dots sit inside the holes, so they fill again. One path, one colour.
BODY = ("M48 112 A80 80 0 0 1 208 112 V200 "
        "A26.67 26.67 0 0 1 154.67 200 A26.67 26.67 0 0 1 101.33 200 "
        "A26.67 26.67 0 0 1 48 200 Z")
def ellipse(cx, cy, rx, ry):
    return f"M{cx-rx} {cy} a{rx} {ry} 0 1 0 {2*rx} 0 a{rx} {ry} 0 1 0 {-2*rx} 0 Z"
def circle(cx, cy, r):
    return ellipse(cx, cy, r, r)

SYMBOL = " ".join([BODY,
    ellipse(100, 124, 15, 21), ellipse(156, 124, 15, 21),
    circle(106, 115, 5.5), circle(162, 115, 5.5),
    ellipse(128, 152, 7, 6)])
# Small cut (<= 32 px): bigger eyes, no highlights or mouth, deeper scallops.
SMALL = " ".join([
    "M44 112 A84 84 0 0 1 212 112 V196 "
    "A28 28 0 0 1 156 196 A28 28 0 0 1 100 196 A28 28 0 0 1 44 196 Z",
    ellipse(96, 128, 20, 26), ellipse(160, 128, 20, 26)])

def svg(w, h, body, title):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w:g} {h:g}" width="{w:g}" '
            f'height="{h:g}" role="img" aria-labelledby="t"><title id="t">{title}</title>{body}</svg>\n')
def sym_path(fill, d=SYMBOL, tf=""):
    t = f' transform="{tf}"' if tf else ""
    return f'<path id="symbol" fill="{fill}" fill-rule="evenodd"{t} d="{d}"/>'

# Wordmark: "Vesper" in Fraunces 600, converted to outlines.
font = TTFont(FONT)
font = instantiateVariableFont(font, {"wght": 600, **({"opsz": 72} if "opsz" in [a.axisTag for a in font["fvar"].axes] else {})})
gs, cmap, hmtx = font.getGlyphSet(), font.getBestCmap(), font["hmtx"]
upm = font["head"].unitsPerEm
def wordmark(text, cap_px, tracking=0.0):
    cap = font["OS/2"].sCapHeight or 0.7 * upm
    s = cap_px / cap
    pen = SVGPathPen(gs, ntos=lambda v: ("%.2f" % v).rstrip("0").rstrip("."))
    x = 0
    for ch in text:
        g = cmap[ord(ch)]
        gs[g].draw(TransformPen(pen, (s, 0, 0, -s, x, 0)))
        x += hmtx[g][0] * s + tracking * cap_px
    bp = BoundsPen(gs); x2 = 0
    for ch in text:
        g = cmap[ord(ch)]; gs[g].draw(TransformPen(bp, (s, 0, 0, -s, x2, 0))); x2 += hmtx[g][0] * s + tracking * cap_px
    xmin, ymin, xmax, ymax = bp.bounds
    return pen.getCommands(), (xmin, ymin, xmax, ymax)

CAP = 112
wm_d, (wx0, wy0, wx1, wy1) = wordmark("Vesper", CAP, 0.01)
wm_w = wx1 - wx0

def write(name, content):
    (OUT / name).write_text(content)

# Symbol masters
write("vesper-symbol.svg", svg(256, 256, sym_path(PUMPKIN), "Vesper"))
write("vesper-symbol-small.svg", svg(256, 256, sym_path(PUMPKIN, SMALL), "Vesper"))
write("vesper-symbol-ink.svg", svg(256, 256, sym_path(INK), "Vesper"))

# Horizontal lockup, height 256: symbol (256) + gap 40 + wordmark whose cap
# height (112) is centred on the ghost's eye line region (optically: baseline at 184).
def horizontal(sym_fill, wm_fill):
    gap, pad = 36, 0
    base = 186
    tx = 256 + gap - wx0
    trim = 40  # symbol carries 48 units of side padding; crop to ~8 to match the right edge
    w = 256 + gap + wm_w + 8 - trim
    body = sym_path(sym_fill, tf=f"translate({-trim} 0)") + f'<path id="wordmark" fill="{wm_fill}" transform="translate({tx - trim:.2f} {base})" d="{wm_d}"/>'
    return svg(round(w), 256, body, "Vesper")
write("vesper-horizontal-dark.svg", horizontal(PUMPKIN, INK))
write("vesper-horizontal-light.svg", horizontal(PUMPKIN, NIGHT))

# Stacked lockup: symbol 256 above, wordmark centred below.
def stacked(sym_fill, wm_fill):
    w = max(256, wm_w) + 16
    sx = (w - 256) / 2
    tx = (w - wm_w) / 2 - wx0
    base = 256 + 24 + CAP
    h = base + max(0, wy1) + 8
    body = sym_path(sym_fill, tf=f"translate({sx:.2f} 0)") + f'<path id="wordmark" fill="{wm_fill}" transform="translate({tx:.2f} {base})" d="{wm_d}"/>'
    return svg(round(w), round(h), body, "Vesper")
write("vesper-stacked-dark.svg", stacked(PUMPKIN, INK))
write("vesper-stacked-light.svg", stacked(PUMPKIN, NIGHT))

# Wordmark only
write("vesper-wordmark-dark.svg", svg(round(wm_w) + 8, round(wy1 - wy0) + 8,
      f'<path fill="{INK}" transform="translate({4 - wx0:.2f} {4 - wy0:.2f})" d="{wm_d}"/>', "Vesper"))
write("vesper-wordmark-light.svg", svg(round(wm_w) + 8, round(wy1 - wy0) + 8,
      f'<path fill="{NIGHT}" transform="translate({4 - wx0:.2f} {4 - wy0:.2f})" d="{wm_d}"/>', "Vesper"))
print("axes:", [a.axisTag for a in TTFont(FONT)["fvar"].axes], "wordmark bounds:", (wx0, wy0, wx1, wy1))
for f in sorted(OUT.iterdir()): print(f.relative_to(ROOT))
