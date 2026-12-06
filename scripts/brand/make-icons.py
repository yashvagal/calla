"""Generate the placeholder brand mark (our own design) for the scheduler.

Run from the repo root:  python3 scripts/brand/make-icons.py "Product Name" "#1F2937"
Rerun after the final name and color are chosen. Needs Pillow.
"""
import sys
from pathlib import Path
from PIL import Image, ImageDraw

name = sys.argv[1] if len(sys.argv) > 1 else "Scheduler"
ink = sys.argv[2] if len(sys.argv) > 2 else "#1F2937"
pub = Path("apps/web/public")
(pub / "brand").mkdir(parents=True, exist_ok=True)


def mark_svg(fg, bg):
    # Rounded tile with two slot bars and a booked dot.
    return f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" role="img" aria-label="{name}">
  <rect width="64" height="64" rx="16" fill="{bg}"/>
  <rect x="14" y="18" width="36" height="7" rx="3.5" fill="{fg}" opacity="0.45"/>
  <rect x="14" y="30" width="22" height="7" rx="3.5" fill="{fg}"/>
  <circle cx="44" cy="33.5" r="5.5" fill="{fg}"/>
  <rect x="14" y="42" width="30" height="7" rx="3.5" fill="{fg}" opacity="0.45"/>
</svg>
"""


def word_svg(color):
    width = 64 + 22 * len(name)
    return f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width} 64" role="img" aria-label="{name}">
  <g transform="scale(0.75) translate(0 10)">{mark_svg('#FFFFFF' if color != '#FFFFFF' else ink, color).split('>',1)[1].rsplit('</svg>',1)[0]}</g>
  <text x="60" y="42" font-family="Manrope, Inter, system-ui, sans-serif" font-size="30" font-weight="700" fill="{color}">{name}</text>
</svg>
"""


(pub / "brand/icon.svg").write_text(mark_svg("#FFFFFF", ink))
(pub / "brand/icon-white.svg").write_text(mark_svg(ink, "#FFFFFF"))
(pub / "brand/logo-word-black.svg").write_text(word_svg(ink))
(pub / "brand/logo-word-white.svg").write_text(word_svg("#FFFFFF"))


def mark_png(size):
    s = 4  # draw large, then downscale for smooth edges
    W = size * s
    img = Image.new("RGBA", (W, W), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    u = W / 64
    d.rounded_rectangle([0, 0, W - 1, W - 1], radius=16 * u, fill=ink)
    r, g, b = (int(ink[i:i + 2], 16) for i in (1, 3, 5))
    light = tuple(round(c + (255 - c) * 0.45) for c in (r, g, b)) + (255,)  # 45% white over the tile
    white = (255, 255, 255, 255)
    d.rounded_rectangle([14 * u, 18 * u, 50 * u, 25 * u], radius=3.5 * u, fill=light)
    d.rounded_rectangle([14 * u, 30 * u, 36 * u, 37 * u], radius=3.5 * u, fill=white)
    d.ellipse([38.5 * u, 28 * u, 49.5 * u, 39 * u], fill=white)
    d.rounded_rectangle([14 * u, 42 * u, 44 * u, 49 * u], radius=3.5 * u, fill=light)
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
    mark_png(size).save(pub / fname)
mark_png(64).save(pub / "favicon.ico", sizes=[(16, 16), (32, 32), (48, 48), (64, 64)])

manifest = pub / "site.webmanifest"
import json
m = json.loads(manifest.read_text())
m["name"] = name
m["short_name"] = name
m["description"] = f"{name}: online booking and scheduling."
manifest.write_text(json.dumps(m, indent=4) + "\n")
print("brand assets written for", name)
