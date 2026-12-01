"""Generate a crisp, watermark-free 3D geometric bar icon (1024x1024 supersampled),
8-layer Windows .ico, 256x256 PNG favicons, and matching vector logo.svg.
"""

from __future__ import annotations

import io
import struct
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent
S = 1024
ICON_SIZES = [(16, 16), (20, 20), (24, 24), (32, 32), (40, 40), (48, 48), (64, 64), (256, 256)]

LOGO_SVG = """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" fill="none">
  <!-- Right 3D Shadow Extrusion -->
  <polygon points="736,120 828,176 828,832 736,892" fill="#0F172A"/>
  <!-- Bottom 3D Shadow Extrusion -->
  <polygon points="154,792 316,792 344,820 184,820" fill="#0F172A"/>
  <polygon points="346,818 524,818 552,846 376,846" fill="#0F172A"/>
  <polygon points="528,856 762,856 828,832 556,884" fill="#0F172A"/>

  <!-- Bar 1 (Left, White Front Face) -->
  <rect x="138" y="476" width="184" height="316" rx="10" fill="#FFFFFF" stroke="#0F172A" stroke-width="32" stroke-linejoin="round"/>

  <!-- Bar 2 (Middle, Golden Yellow Front Face) -->
  <rect x="330" y="314" width="200" height="506" rx="10" fill="#FACC15" stroke="#0F172A" stroke-width="32" stroke-linejoin="round"/>

  <!-- Bar 3 (Right, Coral-Red Front Face + Cyan 3D Side Face) -->
  <polygon points="752,108 824,158 824,806 752,858" fill="#38BDF8" stroke="#0F172A" stroke-width="28" stroke-linejoin="round"/>
  <rect x="530" y="108" width="222" height="750" rx="10" fill="#F43F5E" stroke="#0F172A" stroke-width="32" stroke-linejoin="round"/>
</svg>
"""


def _render_master_1024() -> Image.Image:
    """Render clean watermark-free 3-bar 3D geometric chart icon on a 2048px canvas -> LANCZOS 1024px."""
    scale = 2
    cs = S * scale
    canvas = Image.new("RGBA", (cs, cs), (0, 0, 0, 0))
    draw = ImageDraw.Draw(canvas)

    def p(pts: list[tuple[float, float]]) -> list[tuple[float, float]]:
        return [(x * scale, y * scale) for x, y in pts]

    ink = (15, 23, 42, 255)        # #0F172A crisp obsidian ink
    cyan = (56, 189, 248, 255)     # #38BDF8 sky cyan 3D bevel
    coral = (244, 63, 94, 255)     # #F43F5E coral-red primary bar
    gold = (250, 204, 21, 255)     # #FACC15 golden middle bar
    white = (255, 255, 255, 255)   # #FFFFFF clean left bar
    sw = 32 * scale

    # Helper to draw crisp bordered rectangle with filled body & stroke
    def draw_outlined_box(x0: float, y0: float, x1: float, y1: float, fill: tuple[int, int, int, int]) -> None:
        # 3D bottom drop ledge shadow
        dx, dy = 26 * scale, 26 * scale
        draw.polygon(
            [
                (x0 * scale + dx * 0.4, y1 * scale),
                (x1 * scale, y1 * scale),
                (x1 * scale + dx, y1 * scale + dy),
                (x0 * scale + dx, y1 * scale + dy),
            ],
            fill=ink,
        )
        draw.rounded_rectangle(
            [x0 * scale, y0 * scale, x1 * scale, y1 * scale],
            radius=12 * scale,
            fill=fill,
            outline=ink,
            width=sw,
        )

    # Bar 3 back 3D dark depth + cyan bevel (tallest bar)
    b3_x0, b3_y0, b3_x1, b3_y1 = 526.0, 104.0, 748.0, 858.0
    bev_x = 824.0
    bev_dy = 48.0
    sh_dx, sh_dy = 38.0, 32.0
    # Unified dark 3D extrusion silhouette behind Bar 3 + cyan bevel (zero notches/gaps)
    draw.polygon(
        p([
            (b3_x1 - 12, b3_y0),
            (bev_x, b3_y0 + bev_dy),
            (bev_x + sh_dx, b3_y0 + bev_dy + sh_dy),
            (bev_x + sh_dx, b3_y1 - bev_dy + sh_dy),
            (b3_x1 + sh_dx, b3_y1 + sh_dy),
            (b3_x0 + sh_dx, b3_y1 + sh_dy),
            (b3_x0, b3_y1 - 8),
        ]),
        fill=ink,
    )
    # Cyan 3D right bevel cleanly inset inside the dark silhouette
    bev_pts = p([(b3_x1, b3_y0), (bev_x, b3_y0 + bev_dy), (bev_x, b3_y1 - bev_dy), (b3_x1, b3_y1)])
    draw.polygon(bev_pts, fill=cyan)
    for i in range(len(bev_pts) - 1):
        draw.line([bev_pts[i], bev_pts[i + 1]], fill=ink, width=26 * scale, joint="curve")
    draw.line([bev_pts[-1], bev_pts[0]], fill=ink, width=26 * scale)

    # Bar 1 (Left, White)
    draw_outlined_box(134.0, 474.0, 320.0, 792.0, white)

    # Bar 2 (Middle, Golden Yellow)
    draw_outlined_box(324.0, 312.0, 524.0, 820.0, gold)

    # Bar 3 Front Face (Coral-Red) drawn cleanly on top
    draw.rounded_rectangle(
        [b3_x0 * scale, b3_y0 * scale, b3_x1 * scale, b3_y1 * scale],
        radius=12 * scale,
        fill=coral,
        outline=ink,
        width=sw,
    )

    return canvas.resize((S, S), Image.Resampling.LANCZOS)


def _encode_bmp_icon_frame(im: Image.Image) -> bytes:
    """Encode an RGBA image as a Windows 32-bit BGRA DIB + 1-bit AND mask for .ico."""
    w, h = im.size
    rgba = np.array(im.convert("RGBA"), dtype=np.uint8)
    bgra = rgba[::-1, :, [2, 1, 0, 3]].tobytes()
    row_bytes = ((w + 31) // 32) * 4
    and_mask = b"\x00" * (row_bytes * h)
    bih = struct.pack(
        "<IIIHHIIIIII",
        40,
        w,
        h * 2,
        1,
        32,
        0,
        len(bgra),
        0,
        0,
        0,
        0,
    )
    return bih + bgra + and_mask


def save_windows_ico(master: Image.Image, out_path: Path) -> None:
    """Save 8-layer 32-bit RGBA Windows .ico (BMP 16..64 + PNG 256) with LANCZOS."""
    frames: list[tuple[tuple[int, int], bytes]] = []
    for sz in ICON_SIZES:
        resized = master.resize(sz, Image.Resampling.LANCZOS)
        if sz[0] >= 256:
            buf = io.BytesIO()
            resized.save(buf, format="PNG")
            frames.append((sz, buf.getvalue()))
        else:
            frames.append((sz, _encode_bmp_icon_frame(resized)))

    count = len(frames)
    header = struct.pack("<HHH", 0, 1, count)
    offset = 6 + count * 16
    entries = bytearray()
    payload = bytearray()

    for (w, h), blob in frames:
        bw = w if w < 256 else 0
        bh = h if h < 256 else 0
        entries.extend(struct.pack("<BBBBHHII", bw, bh, 0, 0, 1, 32, len(blob), offset))
        payload.extend(blob)
        offset += len(blob)

    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_bytes(header + bytes(entries) + bytes(payload))


def main() -> None:
    master = _render_master_1024()

    ico_path = ROOT / "assets" / "sixsigma.ico"
    save_windows_ico(master, ico_path)

    png_256 = master.resize((256, 256), Image.Resampling.LANCZOS)
    for target in (
        ROOT / "assets" / "sixsigma.png",
        ROOT / "frontend" / "public" / "favicon.png",
        ROOT / "frontend" / "public" / "sixsigma.png",
    ):
        target.parent.mkdir(parents=True, exist_ok=True)
        png_256.save(target, format="PNG")

    for svg_target in (
        ROOT / "frontend" / "public" / "logo.svg",
        ROOT / "frontend" / "public" / "sixsigma.svg",
    ):
        svg_target.parent.mkdir(parents=True, exist_ok=True)
        svg_target.write_text(LOGO_SVG, encoding="utf-8")

    print(f"Generated {ico_path} ({ico_path.stat().st_size:,} bytes) with 8 layers: {ICON_SIZES}")
    print(f"Generated 256x256 favicon + vector logo.svg in {ROOT / 'frontend' / 'public'}")


if __name__ == "__main__":
    main()
