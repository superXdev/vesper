"""Build the Vesper hackathon thumbnail (3:2) as an SVG with all text outlined, then render PNGs.

Run from the repo root:  /tmp/thumbvenv/bin/python brand/thumbnail/build.py
Needs: uharfbuzz, fonttools, brotli, cairosvg, and apps/web/node_modules (fonts).
"""
import io
import random
import re
from pathlib import Path

import cairosvg
import uharfbuzz as hb
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

ROOT = Path(__file__).resolve().parents[2]
OUT = Path(__file__).resolve().parent
NM = ROOT / "apps/web/node_modules"
W, H = 1500, 1000

C = dict(night="#120E1F", dusk="#1B1530", twilight="#241C3D", line="#3A2F5C", edge="#6B5E99",
         ink="#EEE8FA", mist="#B8AED6", fog="#9A8FBF", pumpkin="#F28C28", moss="#6EE7B7")


class Face:
    """A font (optionally pinned at variable-axis values) usable for shaping and outlining."""

    def __init__(self, path, axes=None):
        f = TTFont(path)
        if axes:
            f = instantiateVariableFont(f, axes)
        f.flavor = None
        buf = io.BytesIO()
        f.save(buf)
        self.tt = TTFont(io.BytesIO(buf.getvalue()))
        self.glyphs = self.tt.getGlyphSet()
        self.order = self.tt.getGlyphOrder()
        self.upem = self.tt["head"].unitsPerEm
        self.hb = hb.Font(hb.Face(buf.getvalue()))

    def run(self, text, size, tracking=0.0):
        """Shape text; return [(glyph_name, x_offset_px, y_offset_px, cluster)] and total advance in px."""
        b = hb.Buffer()
        b.add_str(text)
        b.guess_segment_properties()
        hb.shape(self.hb, b, {"kern": True, "liga": True})
        s = size / self.upem
        x, out = 0.0, []
        for info, pos in zip(b.glyph_infos, b.glyph_positions):
            out.append((self.order[info.codepoint], x + pos.x_offset * s, pos.y_offset * s, info.cluster))
            x += pos.x_advance * s + tracking
        return out, x - tracking

    def text(self, text, size, x, y, fill, tracking=0.0, spans=(), anchor="start"):
        """Outlined text as SVG <path>s. spans: [(substring, colour)] recoloured inside the line."""
        glyphs, width = self.run(text, size, tracking)
        if anchor == "end":
            x -= width
        elif anchor == "middle":
            x -= width / 2
        ranges = []
        for sub, colour in spans:
            i = text.index(sub)
            ranges.append((i, i + len(sub), colour))
        s = size / self.upem
        paths = {}
        for name, gx, gy, cluster in glyphs:
            colour = next((c for a, z, c in ranges if a <= cluster < z), fill)
            pen = paths.setdefault(colour, SVGPathPen(self.glyphs, ntos=lambda v: f"{v:.2f}".rstrip("0").rstrip(".")))
            self.glyphs[name].draw(TransformPen(pen, (s, 0, 0, -s, x + gx, y - gy)))
        svg = "".join(f'<path fill="{c}" d="{p.getCommands()}"/>' for c, p in paths.items() if p.getCommands())
        return svg, width


fraunces = NM / "@fontsource-variable/fraunces/files/fraunces-latin-full-normal.woff2"
display = Face(fraunces, {"opsz": 144, "wght": 600, "SOFT": 100, "WONK": 1})
sans = Face(NM / "@fontsource/ibm-plex-sans/files/ibm-plex-sans-latin-400-normal.woff2")
sans_md = Face(NM / "@fontsource/ibm-plex-sans/files/ibm-plex-sans-latin-500-normal.woff2")
mono = Face(NM / "@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-500-normal.woff2")

# The logo, reused exactly from the masters.
SYMBOL = re.search(r' d="([^"]+)"', (ROOT / "brand/logo/masters/vesper-symbol.svg").read_text()).group(1)
lockup_src = (ROOT / "brand/logo/masters/vesper-horizontal-dark.svg").read_text()
LOCKUP_W, LOCKUP_H = map(float, re.search(r'viewBox="0 0 ([\d.]+) ([\d.]+)"', lockup_src).groups())
LOCKUP_BODY = re.sub(r"<title[^>]*>.*?</title>", "", re.search(r"<svg[^>]*>(.*)</svg>", lockup_src, re.S).group(1)).replace('id="symbol" ', "")

parts = []
checks = {}  # element bounds for the layout check

# ---- Background ---------------------------------------------------------------------
parts.append(f"""<defs>
<radialGradient id="moon" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="{C['pumpkin']}" stop-opacity="0.30"/><stop offset="0.45" stop-color="{C['pumpkin']}" stop-opacity="0.10"/><stop offset="1" stop-color="{C['pumpkin']}" stop-opacity="0"/></radialGradient>
<radialGradient id="disc" cx="0.42" cy="0.38" r="0.62"><stop offset="0" stop-color="{C['twilight']}"/><stop offset="1" stop-color="{C['dusk']}"/></radialGradient>
<radialGradient id="fog" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="{C['fog']}" stop-opacity="0.16"/><stop offset="1" stop-color="{C['fog']}" stop-opacity="0"/></radialGradient>
<radialGradient id="shadow" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="#000" stop-opacity="0.55"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>
<linearGradient id="vignette" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{C['night']}" stop-opacity="0"/><stop offset="1" stop-color="#0B0814" stop-opacity="0.9"/></linearGradient>
</defs>
<rect width="{W}" height="{H}" fill="{C['night']}"/>""")

rng = random.Random(31)
stars = []
while len(stars) < 70:
    x, y = rng.uniform(20, W - 20), rng.uniform(20, 640)
    if x < 900 and 150 < y < 900:  # keep the text column clean
        continue
    stars.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{rng.choice([1, 1, 1.4, 1.8]):g}" fill="{C["ink"]}" opacity="{rng.uniform(0.18, 0.6):.2f}"/>')
parts.append("".join(stars))

GX, GY, GS = 1130, 470, 1.85  # ghost centre and scale (symbol is drawn in a 256 box)
parts.append(f'<circle cx="{GX}" cy="{GY - 20}" r="430" fill="url(#moon)"/>')
parts.append(f'<circle cx="{GX}" cy="{GY - 20}" r="250" fill="url(#disc)" stroke="{C["line"]}" stroke-width="1.5"/>')
for cx, cy, rx, ry in [(330, 980, 620, 120), (1120, 960, 700, 140), (760, 1010, 900, 110)]:
    parts.append(f'<ellipse cx="{cx}" cy="{cy}" rx="{rx}" ry="{ry}" fill="url(#fog)"/>')
parts.append(f'<rect width="{W}" height="{H}" fill="url(#vignette)"/>')

# ---- Ghost -------------------------------------------------------------------------
gx0, gy0 = GX - 128 * GS, GY - 128 * GS
parts.append(f'<ellipse cx="{GX}" cy="{gy0 + 250 * GS}" rx="{90 * GS:.0f}" ry="{12 * GS:.0f}" fill="url(#shadow)"/>')
parts.append(f'<path fill="{C["pumpkin"]}" fill-rule="evenodd" transform="translate({gx0:.1f} {gy0:.1f}) scale({GS})" d="{SYMBOL}"/>')
checks["ghost"] = (gx0 + 48 * GS, gy0 + 32 * GS, gx0 + 208 * GS, gy0 + 226.7 * GS)


# ---- Evidence chips around the ghost --------------------------------------------------
def chip(x, y, ref, label, ref_fill, dashed=False, dot=None):
    h, pad, size = 54, 20, 22
    rsvg, rw = mono.text(ref, size, 0, 0, ref_fill)
    lsvg, lw = sans_md.text(label, size, 0, 0, C["mist"] if not dashed else C["fog"])
    dot_w = 22 if dot else 0
    w = pad + dot_w + rw + 14 + lw + pad
    stroke = f'stroke="{C["edge"] if dashed else C["line"]}" stroke-width="2"' + (' stroke-dasharray="7 6"' if dashed else "")
    base = y + h / 2 + size * 0.36
    out = [f'<rect x="{x}" y="{y}" width="{w:.1f}" height="{h}" rx="12" fill="{C["dusk"]}" {stroke}/>']
    if dot:
        out.append(f'<circle cx="{x + pad + 6}" cy="{y + h / 2}" r="6" {dot}/>')
    out.append(f'<g transform="translate({x + pad + dot_w:.1f} {base:.1f})">{rsvg}</g>')
    out.append(f'<g transform="translate({x + pad + dot_w + rw + 14:.1f} {base:.1f})">{lsvg}</g>')
    return "".join(out), (x, y, x + w, y + h)


for key, args in {
    "chip_a3": (1110, 200, "A3", "40 comparison pages", C["pumpkin"]),
    "chip_gap": (900, 690, "Gap", "Agent-ready onboarding", C["moss"], False, f'fill="{C["moss"]}"'),
    "chip_nc": (1090, 780, "Not checked", "Paid ads", C["fog"], True, f'fill="none" stroke="{C["fog"]}" stroke-width="2"'),
}.items():
    svg, box = chip(*args)
    parts.append(svg)
    checks[key] = box

# ---- Text column --------------------------------------------------------------------
LX = 100
eyebrow, ew = mono.text("COMPETITOR RESEARCH · FROM PUBLIC EVIDENCE", 21, LX, 178, C["pumpkin"], tracking=2.2)
parts.append(eyebrow)
checks["eyebrow"] = (LX, 158, LX + ew, 182)

size, lead, top = 92, 100, 290
lines = [
    ("What’s the point", ()),
    ("of building if", ()),
    ("no one knows", (("no one knows", C["pumpkin"]),)),
    ("about it?", ()),
]
widest = 0
for i, (t, spans) in enumerate(lines):
    svg, w = display.text(t, size, LX, top + i * lead, C["ink"], spans=spans)
    parts.append(svg)
    widest = max(widest, w)
checks["headline"] = (LX, top - size * 0.78, LX + widest, top + (len(lines) - 1) * lead + size * 0.22)

sub_y = top + (len(lines) - 1) * lead + 82
sub_lines = ["Vesper shows how your competitors get", "customers, where the market is open,", "and what to test next."]
sw = 0
for i, t in enumerate(sub_lines):
    svg, w = sans.text(t, 31, LX, sub_y + i * 44, C["mist"])
    parts.append(svg)
    sw = max(sw, w)
checks["subline"] = (LX, sub_y - 24, LX + sw, sub_y + 2 * 44 + 8)

# ---- Footer -------------------------------------------------------------------------
lh = 58
lw = LOCKUP_W * lh / LOCKUP_H
parts.append(f'<g transform="translate({LX - 8} {H - 70 - lh}) scale({lh / LOCKUP_H:.5f})">{LOCKUP_BODY}</g>')
checks["lockup"] = (LX - 8, H - 70 - lh, LX - 8 + lw, H - 70)
foot, fw = mono.text("WEB · CLI · MCP", 20, W - 100, H - 92, C["fog"], tracking=2.4, anchor="end")
parts.append(foot)
checks["footer"] = (W - 100 - fw, H - 110, W - 100, H - 88)

svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}" role="img" aria-labelledby="t">'
       f'<title id="t">Vesper: What’s the point of building if no one knows about it?</title>{"".join(parts)}</svg>')
(OUT / "vesper-thumbnail.svg").write_text(svg)
for scale, name in [(1, "vesper-thumbnail-1500x1000.png"), (2, "vesper-thumbnail-3000x2000.png")]:
    cairosvg.svg2png(bytestring=svg.encode(), write_to=str(OUT / name), output_width=W * scale, output_height=H * scale)

# ---- Layout check: margins and overlaps ----------------------------------------------------
M = 60
for k, (x0, y0, x1, y1) in checks.items():
    if x0 < M or y0 < M or x1 > W - M or y1 > H - M:
        print(f"MARGIN  {k}: {tuple(round(v) for v in (x0, y0, x1, y1))}")
keys = list(checks)
for i, a in enumerate(keys):
    for b in keys[i + 1:]:
        A, B = checks[a], checks[b]
        if A[0] < B[2] and B[0] < A[2] and A[1] < B[3] and B[1] < A[3]:
            print(f"OVERLAP {a} x {b}")
print({k: tuple(round(v) for v in box) for k, box in checks.items()})
print("svg bytes:", len(svg))
