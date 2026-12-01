"""Generate crisp multi-resolution Six Sigma app icon (.ico, .png, .svg)."""

from __future__ import annotations

import math
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
ASSETS_DIR = ROOT / "assets"
PUBLIC_DIR = ROOT / "frontend" / "public"
ASSETS_DIR.mkdir(parents=True, exist_ok=True)
PUBLIC_DIR.mkdir(parents=True, exist_ok=True)


def render_icon_png(size: int = 512) -> Image.Image:
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    # Background rounded rectangle with smooth vertical/diagonal gradient
    pad = int(size * 0.04)
    radius = int(size * 0.20)
    bg = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    bg_draw = ImageDraw.Draw(bg)
    for y in range(pad, size - pad):
        t = (y - pad) / max(1, (size - 2 * pad))
        r = int(15 + t * (28 - 15))
        g = int(52 + t * (108 - 52))
        b = int(96 + t * (194 - 96))
        bg_draw.line([(pad, y), (size - pad, y)], fill=(r, g, b, 255))

    mask = Image.new("L", (size, size), 0)
    ImageDraw.Draw(mask).rounded_rectangle(
        [pad, pad, size - pad, size - pad], radius=radius, fill=255
    )
    img.paste(bg, (0, 0), mask)
    draw = ImageDraw.Draw(img)

    # Subtle inner border highlight
    draw.rounded_rectangle(
        [pad + 2, pad + 2, size - pad - 2, size - pad - 2],
        radius=radius - 2,
        outline=(255, 255, 255, 55),
        width=max(2, size // 128),
    )

    # Subtle horizontal control limit dashed lines (UCL / CL / LCL)
    left = int(size * 0.16)
    right = int(size * 0.84)
    for frac, color in [
        (0.27, (248, 113, 113, 175)),  # UCL red
        (0.54, (74, 222, 128, 175)),   # CL emerald
    ]:
        y_line = int(size * frac)
        step = max(8, size // 28)
        for x in range(left, right, step * 2):
            draw.line(
                [(x, y_line), (min(right, x + step), y_line)],
                fill=color,
                width=max(2, size // 96),
            )

    # Histogram bars in bottom half
    bar_bottom = int(size * 0.80)
    bar_heights = [0.16, 0.28, 0.42, 0.48, 0.34, 0.20]
    n_bars = len(bar_heights)
    total_w = right - left
    gap = int(size * 0.018)
    bw = (total_w - gap * (n_bars - 1)) // n_bars
    for i, hf in enumerate(bar_heights):
        bx0 = left + i * (bw + gap)
        bx1 = bx0 + bw
        by0 = int(bar_bottom - size * hf)
        draw.rounded_rectangle(
            [bx0, by0, bx1, bar_bottom],
            radius=max(3, size // 64),
            fill=(147, 197, 253, 145),
            outline=(191, 219, 254, 210),
            width=max(1, size // 160),
        )

    # Smooth Gaussian bell curve overlay in crisp white
    curve_pts = []
    steps = 80
    for s in range(steps + 1):
        u = s / steps
        x = left + u * (right - left)
        z = (u - 0.5) * 4.4
        gauss = math.exp(-0.5 * z * z)
        y = bar_bottom - gauss * (size * 0.50)
        curve_pts.append((x, y))
    draw.line(curve_pts, fill=(255, 255, 255, 250), width=max(4, size // 44), joint="curve")

    # Accent SPC data dot near peak
    px, py = curve_pts[len(curve_pts) // 2]
    r_dot = max(4, size // 34)
    draw.ellipse(
        [px - r_dot, py - r_dot, px + r_dot, py + r_dot],
        fill=(52, 211, 153, 255),
        outline=(255, 255, 255, 255),
        width=max(2, size // 96),
    )

    return img


def write_svg(path: Path) -> None:
    svg = """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#0f3460"/>
      <stop offset="100%" stop-color="#1c6cc2"/>
    </linearGradient>
  </defs>
  <rect x="2" y="2" width="60" height="60" rx="13" fill="url(#bg)" stroke="#ffffff33" stroke-width="1.5"/>
  <line x1="10" y1="18" x2="54" y2="18" stroke="#f87171" stroke-width="1.5" stroke-dasharray="3,2.5" opacity="0.85"/>
  <line x1="10" y1="35" x2="54" y2="35" stroke="#4ade80" stroke-width="1.5" stroke-dasharray="3,2.5" opacity="0.85"/>
  <rect x="11" y="41" width="6" height="10" rx="1.5" fill="#93c5fd" opacity="0.65"/>
  <rect x="18.5" y="34" width="6" height="17" rx="1.5" fill="#93c5fd" opacity="0.72"/>
  <rect x="26" y="26" width="6" height="25" rx="1.5" fill="#93c5fd" opacity="0.80"/>
  <rect x="33.5" y="22" width="6" height="29" rx="1.5" fill="#93c5fd" opacity="0.80"/>
  <rect x="41" y="30" width="6" height="21" rx="1.5" fill="#93c5fd" opacity="0.72"/>
  <rect x="48.5" y="39" width="5.5" height="12" rx="1.5" fill="#93c5fd" opacity="0.65"/>
  <path d="M10 50 C18 50, 22 19, 32 19 C42 19, 46 50, 54 50" fill="none" stroke="#ffffff" stroke-width="3" stroke-linecap="round"/>
  <circle cx="32" cy="19" r="3.4" fill="#34d399" stroke="#ffffff" stroke-width="1.5"/>
</svg>
"""
    path.write_text(svg, encoding="utf-8")


def main() -> None:
    img = render_icon_png(512)
    img.resize((256, 256), Image.Resampling.LANCZOS).save(ASSETS_DIR / "sixsigma.png")
    img.save(
        ASSETS_DIR / "sixsigma.ico",
        format="ICO",
        sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)],
    )
    write_svg(PUBLIC_DIR / "sixsigma.svg")
    print("Generated assets/sixsigma.ico, assets/sixsigma.png, frontend/public/sixsigma.svg")


if __name__ == "__main__":
    main()
