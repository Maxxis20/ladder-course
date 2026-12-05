#!/usr/bin/env python3
"""Draw the app icons (PNG, no dependencies). Usage: tools/icons.py   -> icons/icon-{180,192,512}.png"""
import os
import struct
import zlib

BG, FG = (0x3D, 0xDC, 0x84), (0x0B, 0x0F, 0x1A)
# the ladder glyph on a 28 x 28 grid: two rails, two rungs
SEGS = [(8, 5, 8, 23), (20, 5, 20, 23), (8, 10, 20, 10), (8, 18, 20, 18)]
HALF = 1.3      # half the stroke width, in grid units
SCALE = 0.74    # glyph size relative to the icon, leaves room for the rounded mask


def dist(px, py, x1, y1, x2, y2):
    dx, dy = x2 - x1, y2 - y1
    t = max(0.0, min(1.0, ((px - x1) * dx + (py - y1) * dy) / (dx * dx + dy * dy)))
    return ((px - x1 - t * dx) ** 2 + (py - y1 - t * dy) ** 2) ** 0.5


def png(n):
    k = n * SCALE / 28          # pixels per grid unit
    off = (n - 28 * k) / 2
    rows = []
    for y in range(n):
        row = bytearray([0])
        gy = (y + 0.5 - off) / k
        for x in range(n):
            gx = (x + 0.5 - off) / k
            d = min(dist(gx, gy, *s) for s in SEGS)
            a = max(0.0, min(1.0, 0.5 + (HALF - d) * k))    # coverage, one pixel wide edge
            row += bytes(round(b + (f - b) * a) for b, f in zip(BG, FG))
        rows.append(bytes(row))
    chunk = lambda t, d: struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d))
    return (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", n, n, 8, 2, 0, 0, 0))
            + chunk(b"IDAT", zlib.compress(b"".join(rows), 9)) + chunk(b"IEND", b""))


out = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "icons")
for size in (180, 192, 512):
    with open(os.path.join(out, f"icon-{size}.png"), "wb") as f:
        f.write(png(size))
    print(f"icons/icon-{size}.png")
