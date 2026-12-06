"""Generate the Calla brand kit (our own mark, from calla.studiko.app) into apps/web/public/brands/calla.

scripts/start.sh copies that folder over apps/web/public when the container runs with BRAND=calla,
so the same image serves the Scheduler and Calla. Run from the repo root: python3 scripts/brand/make-calla.py
Needs Pillow.
"""
import json
from pathlib import Path

from PIL import Image, ImageDraw

NAME = "Calla"
BLUE = "#2B4BD8"
INK = "#16181D"
SOFT = "#C9D3F7"
RULE = "#E3E8FB"
out = Path("apps/web/public/brands/calla")
(out / "brand").mkdir(parents=True, exist_ok=True)


def mark_svg(tile, page, accent, soft, rule):
    # Calendar page on a rounded tile: two binder pegs, a header rule and a grid of days with one booked.
    return f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" role="img" aria-label="{NAME}">
  <rect width="48" height="48" rx="11" fill="{tile}"/>
  <rect x="10" y="12" width="28" height="26" rx="5" fill="{page}"/>
  <path d="M10 19h28" stroke="{rule}" stroke-width="2"/>
  <path d="M17 9v6M31 9v6" stroke="{page}" stroke-width="3" stroke-linecap="round"/>
  <circle cx="18" cy="26" r="2" fill="{soft}"/><circle cx="24" cy="26" r="2" fill="{soft}"/>
  <circle cx="30" cy="26" r="2" fill="{accent}"/>
  <circle cx="18" cy="32" r="2" fill="{soft}"/><circle cx="24" cy="32" r="2" fill="{soft}"/>
</svg>
"""


def inner(svg):
    return svg.split(">", 1)[1].rsplit("</svg>", 1)[0]


def word_svg(text_color):
    return f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 150 48" role="img" aria-label="{NAME}">
  <g>{inner(mark_svg(BLUE, "#FFFFFF", BLUE, SOFT, RULE))}</g>
  <text x="58" y="34" font-family="'Inter Tight', Inter, system-ui, sans-serif" font-size="29" font-weight="800" letter-spacing="-0.8" fill="{text_color}">{NAME}</text>
</svg>
"""


(out / "brand/icon.svg").write_text(mark_svg(BLUE, "#FFFFFF", BLUE, SOFT, RULE))
(out / "brand/icon-white.svg").write_text(mark_svg("#FFFFFF", BLUE, "#FFFFFF", "#8EA2EC", "#4C68E0"))
# The app shows logo-word-black on light screens and inverts it in dark mode (dark:invert), so the
# "black" file uses the ink color and the white file is for dark surfaces that don't invert.
(out / "brand/logo-word-black.svg").write_text(word_svg(INK))
(out / "brand/logo-word-white.svg").write_text(word_svg("#FFFFFF"))
(out / "favicon.svg").write_text(mark_svg(BLUE, "#FFFFFF", BLUE, SOFT, RULE))


def rgba(hex_color):
    return tuple(int(hex_color[i : i + 2], 16) for i in (1, 3, 5)) + (255,)


def mark_png(size):
    s = 4
    W = size * s
    u = W / 48
    img = Image.new("RGBA", (W, W), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle([0, 0, W - 1, W - 1], radius=11 * u, fill=rgba(BLUE))
    d.rounded_rectangle([10 * u, 12 * u, 38 * u, 38 * u], radius=5 * u, fill=(255, 255, 255, 255))
    d.rectangle([10 * u, 18 * u, 38 * u, 20 * u], fill=rgba(RULE))
    for x in (17, 31):
        d.rounded_rectangle([(x - 1.5) * u, 7.5 * u, (x + 1.5) * u, 16.5 * u], radius=1.5 * u, fill=(255, 255, 255, 255))
    for cx, cy, color in [(18, 26, SOFT), (24, 26, SOFT), (30, 26, BLUE), (18, 32, SOFT), (24, 32, SOFT)]:
        d.ellipse([(cx - 2) * u, (cy - 2) * u, (cx + 2) * u, (cy + 2) * u], fill=rgba(color))
    return img.resize((size, size), Image.LANCZOS)


for fname, size in [
    ("favicon-16x16.png", 16),
    ("favicon-32x32.png", 32),
    ("apple-touch-icon.png", 180),
    ("android-chrome-192x192.png", 192),
    ("android-chrome-256x256.png", 256),
    ("android-chrome-384x384.png", 384),
    ("android-chrome-512x512.png", 512),
    ("mstile-150x150.png", 150),
]:
    mark_png(size).save(out / fname)
mark_png(64).save(out / "favicon.ico", sizes=[(16, 16), (32, 32), (48, 48), (64, 64)])

manifest = json.loads(Path("apps/web/public/site.webmanifest").read_text())
manifest.update(
    {
        "name": NAME,
        "short_name": NAME,
        "description": "Calla: your booking page, priced per person.",
        "theme_color": BLUE,
        "background_color": "#FFFFFF",
    }
)
(out / "site.webmanifest").write_text(json.dumps(manifest, indent=4) + "\n")
print("Calla brand kit written to", out)
