import math
import os
import struct
import zlib

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_DIR = os.path.join(ROOT, "public", "icons")
os.makedirs(OUT_DIR, exist_ok=True)


def write_png(path, width, height, rgba_bytes):
    def chunk(tag, data):
        return (
            struct.pack("!I", len(data))
            + tag
            + data
            + struct.pack("!I", zlib.crc32(tag + data) & 0xFFFFFFFF)
        )

    raw = bytearray()
    stride = width * 4
    for y in range(height):
        raw.append(0)
        raw.extend(rgba_bytes[y * stride : (y + 1) * stride])

    ihdr = struct.pack("!IIBBBBB", width, height, 8, 6, 0, 0, 0)
    png = (
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", ihdr)
        + chunk(b"IDAT", zlib.compress(bytes(raw), 9))
        + chunk(b"IEND", b"")
    )
    with open(path, "wb") as f:
        f.write(png)


def point_in_poly(x, y, poly):
    inside = False
    n = len(poly)
    j = n - 1
    for i in range(n):
        xi, yi = poly[i]
        xj, yj = poly[j]
        if ((yi > y) != (yj > y)) and (x < (xj - xi) * (y - yi) / (yj - yi + 1e-12) + xi):
            inside = not inside
        j = i
    return inside


def render_icon(size, maskable=False):
    # Lightning bolt polygon in normalized [0, 1] coordinates
    bolt = [
        (0.55, 0.16),
        (0.28, 0.54),
        (0.49, 0.54),
        (0.42, 0.84),
        (0.73, 0.44),
        (0.52, 0.44),
    ]
    # Subtle outer ring for visual depth
    buf = bytearray(size * size * 4)

    # Colors: deep navy edge -> sky-to-indigo gradient badge
    c1 = (2, 132, 199)    # #0284c7
    c2 = (99, 102, 241)   # #6366f1
    bg = (9, 14, 28)      # #090e1c
    gold = (251, 191, 36) # #fbbf24

    pad = 0.0 if maskable else 0.06
    rad = 0.0 if maskable else 0.22

    for y in range(size):
        ny = (y + 0.5) / size
        for x in range(size):
            nx = (x + 0.5) / size

            # Rounded rectangle SDF
            rx = max(abs(nx - 0.5) - (0.5 - pad - rad), 0.0)
            ry = max(abs(ny - 0.5) - (0.5 - pad - rad), 0.0)
            dist = math.hypot(rx, ry) - rad

            if dist > 0.005 and not maskable:
                r, g, b, a = bg[0], bg[1], bg[2], 255
            else:
                t = max(0.0, min(1.0, (nx + ny) * 0.55))
                r = int(c1[0] * (1 - t) + c2[0] * t)
                g = int(c1[1] * (1 - t) + c2[1] * t)
                b = int(c1[2] * (1 - t) + c2[2] * t)
                a = 255

                # Subtle inner highlight circle
                cd = math.hypot(nx - 0.5, ny - 0.5)
                if 0.355 < cd < 0.385:
                    r = int(r * 0.72 + gold[0] * 0.28)
                    g = int(g * 0.72 + gold[1] * 0.28)
                    b = int(b * 0.72 + gold[2] * 0.28)

                # 2x2 supersampling for crisp bolt edges
                hits = 0
                for sx in (-0.25, 0.25):
                    for sy in (-0.25, 0.25):
                        if point_in_poly((x + 0.5 + sx) / size, (y + 0.5 + sy) / size, bolt):
                            hits += 1
                if hits > 0:
                    w = hits / 4.0
                    # Bright white with slight warm glow
                    r = int(r * (1 - w) + 255 * w)
                    g = int(g * (1 - w) + 255 * w)
                    b = int(b * (1 - w) + 255 * w)

            idx = (y * size + x) * 4
            buf[idx] = r
            buf[idx + 1] = g
            buf[idx + 2] = b
            buf[idx + 3] = a

    return buf


targets = [
    ("icon-192.png", 192, False),
    ("icon-512.png", 512, False),
    ("icon-maskable-512.png", 512, True),
    ("apple-touch-icon.png", 180, True),
]

for name, sz, maskable in targets:
    out = os.path.join(OUT_DIR, name)
    write_png(out, sz, sz, render_icon(sz, maskable=maskable))
    print(f"Generated {out} ({sz}x{sz})")
